// Test de l'API Volz sur l'environnement de TEST (staging). À lancer sur une machine ayant Node >= 20.6 :
//   node --env-file=.env test/staging.js                 (lecture seule : recherche, prix, calendrier)
//   node --env-file=.env test/staging.js --book          (crée en plus UNE option factice sur le staging)
// Options : --from ALG --to IST --date 2027-03-10 --return 2027-03-20 --type RT|OW   |   --infants 1 (ajoute un bébé)
//           --legs ALG-IST:2027-03-10,IST-PAR:2027-03-15   (multi-destinations, 2 à 4 trajets)
// Le script écrit « staging-report.json » : la STRUCTURE des réponses (noms de champs, types, quelques valeurs courtes).
// Il n'écrit jamais la clé secrète, la signature ni les en-têtes. Relire le rapport avant de le partager.
const fs=require('fs'),path=require('path');
const {createClient}=require('../volz.js');
const E=process.env, args=process.argv.slice(2);
const opt=(k,d)=>{const i=args.indexOf('--'+k);return i>=0&&args[i+1]&&!args[i+1].startsWith('--')?args[i+1]:d};
const BASE=(E.VOLZ_BASE_URL||'https://api.b2b.dev.volz.app/v1/');
if(!E.VOLZ_PARTNER_ID||!E.VOLZ_SECRET){console.error('VOLZ_PARTNER_ID et VOLZ_SECRET manquent dans .env');process.exit(1)}
// Garde-fou : ce script ne doit jamais tourner sur la production.
let host='';try{host=new URL(BASE).hostname}catch{}
if(!host.split('.').some(p=>['dev','staging','stage','sandbox','test','localhost','127'].includes(p))){console.error('Arrêt : VOLZ_BASE_URL ne ressemble pas à un environnement de test ('+BASE+')');process.exit(1)}
const isDate=d=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&!isNaN(Date.parse(d));
const legsArg=opt('legs'), type0=legsArg?'MC':opt('type','OW'), from0=opt('from','ALG'), to0=opt('to','IST');
const infants=Math.max(0,Math.min(1,parseInt(opt('infants','0'),10)||0));   // 1 adulte + 1 bébé au plus dans ce test
const legs=legsArg?legsArg.split(',').map(x=>{const m=/^([A-Z]{3})-([A-Z]{3}):(\d{4}-\d{2}-\d{2})$/.exec(x);return m&&isDate(m[3])&&m[1]!==m[2]?{origin:m[1],destination:m[2],departure_date:m[3]}:null}):null;
const legsBad=legs&&(legs.length<2||legs.length>4||legs.some(l=>!l)||legs.some((l,i)=>i&&l.departure_date<legs[i-1].departure_date));
if(legsBad||!['OW','RT','MC'].includes(type0)||!/^[A-Z]{3}$/.test(from0)||!/^[A-Z]{3}$/.test(to0)||from0===to0||(opt('date')&&!isDate(opt('date')))||(opt('return')&&!isDate(opt('return')))){
  console.error('Arguments invalides. Exemple : --type RT --from ALG --to IST --date 2027-03-10 --return 2027-03-20 (codes IATA en majuscules, type OW ou RT ; --legs : 2 à 4 trajets dans l’ordre des dates)');process.exit(1)}
const fail=(status,message)=>Object.assign(new Error(message),{status});
const V=createClient({base:BASE,partnerId:E.VOLZ_PARTNER_ID,secret:E.VOLZ_SECRET,fail});

// Résume une réponse : clés, types, et pour les listes seulement le premier élément. Les valeurs sont courtes et masquées si personnelles.
function shape(v,depth=0){
  if(v===null)return 'null';
  if(Array.isArray(v))return v.length?{['[liste de '+v.length+']']:shape(v[0],depth+1)}:'[liste vide]';
  if(typeof v==='object')return depth>7?'{…}':Object.fromEntries(Object.entries(v).map(([k,x])=>[k,/token|secret|signature|authorization|password|key$/i.test(k)&&typeof x==='string'&&k!=='flight_key'?'string (masquée)':shape(x,depth+1)]));
  if(typeof v==='string'){
    if(/@/.test(v)||/^https?:/i.test(v)||/^\+?\d[\d\s-]{7,}$/.test(v))return 'string (masquée)';
    return 'string: '+(v.length>28?v.slice(0,28)+'…':v);
  }
  return typeof v+': '+v;
}
const report={date:new Date().toISOString(),base:BASE,steps:{},checks:[]};
const check=(name,ok,detail)=>{report.checks.push({name,ok,detail});console.log((ok?'  OK   ':'  ??   ')+name+(detail?' — '+detail:''))};
async function step(name,fn){
  console.log('\n== '+name);
  report.steps[name]={ok:true};
  try{return await fn()}
  catch(e){Object.assign(report.steps[name],{ok:false,error:String(e.message).slice(0,300),upstream:e.upstream});console.log('  ÉCHEC: '+e.message+(e.upstream?' (HTTP '+e.upstream+')':''));return null}
}

(async()=>{
  const type=type0, from=from0, to=to0;
  const in30=new Date(Date.now()+30*864e5).toISOString().slice(0,10), in40=new Date(Date.now()+40*864e5).toISOString().slice(0,10);
  const dest={origin:from,destination:to,departure_date:opt('date',in30),...(type==='RT'?{return_date:opt('return',in40)}:{})};
  const destinations=type==='MC'?legs:[dest];

  // 1. Recherche
  const av=await step('1. flight/availability',async()=>{
    const r=await V.availability({trip_type:type,destinations,adults:1,children:0,seated_infants:0,held_infants:infants,cabin:'ECONOMY',one_way_offers:false,sort:'price',desc:false,page:1,per_page:5});
    report.steps['1. flight/availability'].shape=shape(r.json);return r;
  });
  let offer,searchId;
  if(av){
    const j=av.json, idField=[E.SEARCH_ID_FIELD,'uuid','search_uuid','search_code','searchId','search_id'].find(k=>k&&j[k]);
    searchId=idField?j[idField]:undefined;
    check('Identifiant de recherche trouvé',!!idField,idField?'champ « '+idField+' » (le code lit « uuid » par défaut ; sinon renseigner SEARCH_ID_FIELD dans .env)':'aucun des noms attendus : voir le rapport');
    offer=(j.data||[])[0];
    check('Liste d\'offres dans « data »',Array.isArray(j.data)&&j.data.length>0,j.data?j.data.length+' offre(s)':'absente');
    if(offer){
      const pr=offer.price;
      check('Prix : montant présent et devise DZD',!!(pr&&Number(pr.grandTotal||pr.total)>0&&pr.currency==='DZD'),'devise : '+(pr?.currency||'inconnue')+' (le code n\'accepte que DZD : sinon adapter amount() dans server.js)');
      check('Segments avec iataCode / carrierCode',!!offer.itineraries?.[0]?.segments?.[0]?.departure?.iataCode);
    }
  }

  // 2. Prix (confirmation)
  let priced;
  if(offer&&searchId){
    priced=await step('2. flight/price',async()=>{
      const id=/^\d+$/.test(String(offer.id))?Number(offer.id):offer.id;
      const r=await V.price({flight_id:id,search_uuid:searchId},av.ref);   // même enchaînement que server.js : la référence de la recherche est renvoyée
      report.steps['2. flight/price'].shape=shape(r.json);return r;
    });
    if(priced){
      const o=priced.json.data?.flightOffers?.[0];
      check('flight_key renvoyé',!!priced.json.flight_key);
      check('Offre confirmée dans data.flightOffers[0]',!!o);
      if(o){
        check('lastTicketingDate présent',!!o.lastTicketingDate,String(o.lastTicketingDate||'absent'));
        check('documentMediaRequired présent',o.documentMediaRequired!==undefined,String(o.documentMediaRequired));
        check('instantTicketingRequired présent',o.instantTicketingRequired!==undefined,String(o.instantTicketingRequired));
      }
    }
  }else console.log('\n(prix ignoré : pas d\'offre ou pas d\'identifiant de recherche)');

  // 3. Calendrier des prix
  if(type==='MC')console.log('\n(calendrier ignoré en multi-destinations, comme dans server.js)');
  else await step('3. flight/calendar',async()=>{
    const r=await V.calendar({trip_type:type,destinations:[dest],cabin:'ECONOMY',page:1,per_page:10});
    report.steps['3. flight/calendar'].shape=shape(r.json);
    const list=Array.isArray(r.json?.data)?r.json.data:Array.isArray(r.json)?r.json:null;
    check('Calendrier : liste trouvée (data ou racine)',!!list,list?list.length+' élément(s) — comparer avec parseCalendar() dans server.js':'forme différente : adapter parseCalendar()');
    return r;
  });

  // 4. Option factice (uniquement avec --book)
  if(args.includes('--book')){
    if(!priced){console.log('\n(--book ignoré : le prix n\'a pas pu être confirmé)')}
    else if(!E.VOLZ_PAYMENT_METHOD||!E.VOLZ_CITY_ID){console.log('\n(--book ignoré : VOLZ_PAYMENT_METHOD et VOLZ_CITY_ID manquent dans .env)')}
    else if(infants&&!E.VOLZ_INFANT_TYPE){console.log('\n(--book ignoré : avec --infants, VOLZ_INFANT_TYPE doit contenir la valeur « bébé » confirmée par Volz)')}
    else if(priced.json.data?.flightOffers?.[0]?.instantTicketingRequired){console.log('\n(--book ignoré : cette offre exige l\'émission immédiate, donc pas d\'option ; choisir une autre date ou route)')}
    else if(priced.json.data?.flightOffers?.[0]?.documentMediaRequired){console.log('\n(--book ignoré : cette offre exige un scan de passeport ; choisir une autre offre)')}
    else await step('4. flight/book (option factice)',async()=>{
      const body={payment_method:E.VOLZ_PAYMENT_METHOD,immediate_processing:false,
        contact:{email:'test@example.com',phone_number:'+213550000000',municipality:'Alger',city_id:E.VOLZ_CITY_ID,can_contact_whatsapp:true},
        travelers:[{first_name:'TEST',last_name:'TEST',date_of_birth:'1990-01-01',type:'ADULT',gender:'MALE',document:{document_type:'PASSPORT',number:'TEST12345',expiry_date:'2032-01-01',nationality:'DZ',holder:true}},
          ...(infants?[{first_name:'BEBE',last_name:'TEST',date_of_birth:new Date(Date.now()-300*864e5).toISOString().slice(0,10),type:E.VOLZ_INFANT_TYPE,gender:'MALE',document:{document_type:'PASSPORT',number:'TEST12346',expiry_date:'2032-01-01',nationality:'DZ',holder:true}}]:[])],
        flight_key:priced.json.flight_key,platform_total:Number(priced.json.data?.flightOffers?.[0]?.price?.grandTotal||priced.json.data?.flightOffers?.[0]?.price?.total)||0,volz_request_ref:priced.ref};
      const r=await V.book(body,priced.ref);
      report.steps['4. flight/book (option factice)'].shape=shape(r.json);
      check('Réponse de réservation avec id ou pnr',!!(r.json.id||r.json.pnr),'À annuler ensuite dans le tableau de bord Volz (staging)');
      return r;
    });
  }else console.log('\n(étape 4 non lancée : ajouter --book pour créer une option factice sur le staging)');

  fs.writeFileSync(path.join(__dirname,'..','staging-report.json'),JSON.stringify(report,null,2));
  const bad=Object.values(report.steps).some(x=>!x.ok)||report.checks.some(c=>!c.ok);
  console.log('\nRapport écrit : staging-report.json (aucune clé ni signature). Le relire avant de le partager.');
  if(bad)console.log('Résultat : des points sont à vérifier (lignes « ?? » ou « ÉCHEC »).');
  process.exitCode=bad?1:0;
})().catch(e=>{console.error('Erreur inattendue :',e.message);process.exit(1)});
