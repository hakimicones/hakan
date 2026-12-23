// Tests de la couche Volz (sans réseau) : `node test/volz.test.js`
const assert=require('assert'), crypto=require('crypto'), http=require('http');
const {createClient,sortedQuery,sign}=require('../volz');
const fail=(status,message)=>Object.assign(new Error(message),{status});

// 1. Tri de la query : par nom puis par valeur, encodage stable
assert.strictEqual(sortedQuery({b:'2',a:'1',c:['y','x']}),'a=1&b=2&c=x&c=y');
assert.strictEqual(sortedQuery({q:'a b&c',z:undefined}),'q=a%20b%26c');
assert.strictEqual(sortedQuery({}),'');

// 2. Signature : valeur calculée indépendamment
const exp='sha256='+crypto.createHmac('sha256','sek').update('GET\n/v1/flight/calendar\na=1&b=2\n1700000000').digest('hex');
assert.strictEqual(sign('sek','GET','/v1/flight/calendar','a=1&b=2','1700000000'),exp);

// 3. Requêtes réelles vers un faux serveur local : en-têtes, signature, query, limites
const seen=[];
const srv=http.createServer((req,res)=>{let b='';req.on('data',d=>b+=d);req.on('end',()=>{seen.push({m:req.method,u:req.url,h:req.headers,b});
  res.setHeader('Volz-Request-Ref','REF1');res.setHeader('Content-Type','application/json');res.end('{"ok":1}')})});
srv.listen(0,'127.0.0.1',async()=>{
  try{
    const c=createClient({base:`http://127.0.0.1:${srv.address().port}/v1`,partnerId:'PID',secret:'sek',fail});
    const r=await c.calendar({trip_type:'OW',destinations:[{origin:'ALG',destination:'IST',departure_date:'2027-03-01'}]});
    const s=seen[0];assert.strictEqual(s.m,'POST');assert.strictEqual(s.u,'/v1/flight/calendar');assert.strictEqual(r.ref,'REF1');
    assert.strictEqual(s.h['x-partner-id'],'PID');assert.strictEqual(JSON.parse(s.b).trip_type,'OW');
    assert.strictEqual(s.h['x-signature'],sign('sek','POST','/v1/flight/calendar','',s.h['x-timestamp']));
    // une route GET avec query reste signée avec la query triée (utile si Volz en ajoute une)
    await c.price({flight_id:1,search_uuid:'u'},'REF1');
    const p=seen[1];assert.strictEqual(p.m,'POST');assert.strictEqual(p.h['volz-request-ref'],'REF1');assert.strictEqual(p.h['content-type'],'application/json');
    assert.strictEqual(p.h['x-signature'],sign('sek','POST','/v1/flight/price','',p.h['x-timestamp']));
    // limite de débit : book = 3/minute, la 4e est refusée avant tout envoi
    c.canBook();for(let i=0;i<3;i++)await c.book({x:i});
    await assert.rejects(()=>c.book({x:9}),e=>e.status===429);
    assert.throws(()=>c.canBook(),e=>e.status===429);
    assert.strictEqual(seen.filter(x=>x.u.includes('/book')).length,3);
    // upload-document slot helpers : 3/minute
    assert.strictEqual(c.uploadSlotsLeft(),3);
    assert.strictEqual(c.uploadRetryAfterSec(),0);
    for(let i=0;i<3;i++)await c.uploadDocument(new FormData(),'REF1');
    assert.strictEqual(c.uploadSlotsLeft(),0);
    assert.ok(c.uploadRetryAfterSec()>=1 && c.uploadRetryAfterSec()<=60);
    console.log('volz.test.js : OK');
  }catch(e){console.error(e);process.exitCode=1}finally{srv.close()}
});
