// Airport autocomplete dataset and widget.
// Format per line: IATA_CODE,Arabic name,French name,optional space-separated search aliases (English/alternate Arabic spellings)
'use strict';

const AIRPORTS = `ALG,الجزائر,Alger,algiers houari boumediene
ORN,وهران,Oran,ahmed ben bella
CZL,قسنطينة,Constantine,mohamed boudiaf
AAE,عنابة,Annaba,rabah bitat
TLM,تلمسان,Tlemcen,zenata
BJA,بجاية,Béjaïa,bejaia soummam
QSF,سطيف,Sétif,setif ain arnat
BLJ,باتنة,Batna,mostefa ben boulaid
BSK,بسكرة,Biskra
TEE,تبسة,Tébessa,tebessa
GJL,جيجل,Jijel,ferhat abbas
CFK,الشلف,Chlef,ech cheliff
TID,تيارت,Tiaret
MUW,معسكر,Mascara,ghriss
OGX,ورقلة,Ouargla
HME,حاسي مسعود,Hassi Messaoud
TGR,تقرت,Touggourt
ELU,الوادي,El Oued,guemar
GHA,غرداية,Ghardaïa,ghardaia noumerate
ELG,المنيعة,El Meniaa,el golea القليعة
LOO,الأغواط,Laghouat
CBH,بشار,Béchar,bechar
TIN,تندوف,Tindouf
AZR,أدرار,Adrar
TMX,تيميمون,Timimoun
INZ,عين صالح,In Salah,ain salah
TMR,تمنراست,Tamanrasset
DJG,جانت,Djanet
VVZ,إيليزي,Illizi
IAM,إن أمناس,In Amenas,in amenas
EBH,البيض,El Bayadh
BMW,برج باجي مختار,Bordj Badji Mokhtar
INF,عين قزام,In Guezzam,ain guezzam
MZW,المشرية,Mécheria,mecheria
BFW,سيدي بلعباس,Sidi Bel Abbès,sidi bel abbes
BUJ,بوسعادة,Bou Saâda,bou saada
JED,جدة,Djeddah,jeddah king abdulaziz
MED,المدينة المنورة,Médine,medina madinah
RUH,الرياض,Riyad,riyadh
DMM,الدمام,Dammam
TIF,الطائف,Taëf,taif
AHB,أبها,Abha
ELQ,القصيم,Gassim,qassim buraidah
TUU,تبوك,Tabuk
GIZ,جازان,Jizan,gizan
DXB,دبي,Dubaï,dubai
DWC,دبي آل مكتوم,Dubaï Al Maktoum,dubai world central
SHJ,الشارقة,Charjah,sharjah
AUH,أبوظبي,Abou Dabi,abu dhabi
DOH,الدوحة,Doha,hamad qatar
KWI,الكويت,Koweït,kuwait
BAH,البحرين,Bahreïn,bahrain manama
MCT,مسقط,Mascate,muscat
SLL,صلالة,Salalah
AMM,عمّان,Amman,queen alia
BEY,بيروت,Beyrouth,beirut
DAM,دمشق,Damas,damascus
BGW,بغداد,Bagdad,baghdad
EBL,أربيل,Erbil
BSR,البصرة,Bassora,basra
NJF,النجف,Nadjaf,najaf
CAI,القاهرة,Le Caire,cairo
HBE,الإسكندرية,Alexandrie,alexandria borg el arab
SSH,شرم الشيخ,Charm el-Cheikh,sharm el sheikh
HRG,الغردقة,Hurghada
LXR,الأقصر,Louxor,luxor
ASW,أسوان,Assouan,aswan
SPX,سفنكس القاهرة,Le Caire Sphinx,cairo sphinx
TUN,تونس,Tunis,carthage
MIR,المنستير,Monastir
DJE,جربة,Djerba
SFA,صفاقس,Sfax
NBE,النفيضة الحمامات,Enfidha,hammamet
TOE,توزر,Tozeur
CMN,الدار البيضاء,Casablanca,mohammed v
RAK,مراكش,Marrakech,marrakesh
AGA,أكادير,Agadir
FEZ,فاس,Fès,fes
TNG,طنجة,Tanger,tangier
RBA,الرباط,Rabat
OUD,وجدة,Oujda
NKC,نواكشوط,Nouakchott
MJI,طرابلس معيتيقة,Tripoli Mitiga,tripoli
BEN,بنغازي,Benghazi
MRA,مصراتة,Misrata
IST,إسطنبول,Istanbul,اسطنبول istanbul new
SAW,إسطنبول صبيحة,Istanbul Sabiha,اسطنبول صبيحة sabiha gokcen
AYT,أنطاليا,Antalya,انطاليا
ESB,أنقرة,Ankara,انقرة
ADB,إزمير,Izmir,ازمير
TZX,طرابزون,Trabzon
BJV,بودروم,Bodrum
DLM,دالامان,Dalaman
ADA,أضنة,Adana
GZT,غازي عنتاب,Gaziantep
ASR,قيصرية,Kayseri
KYA,قونية,Konya
CDG,باريس شارل ديغول,Paris Charles de Gaulle,paris roissy
ORY,باريس أورلي,Paris Orly,paris
BVA,باريس بوفيه,Paris Beauvais,beauvais
MRS,مرسيليا,Marseille,مارسيليا
LYS,ليون,Lyon
TLS,تولوز,Toulouse
NCE,نيس,Nice
LIL,ليل,Lille
BOD,بوردو,Bordeaux
NTE,نانت,Nantes
MPL,مونبلييه,Montpellier
MLH,بازل ميلوز,Bâle Mulhouse,bale mulhouse basel euroairport
BSL,بازل,Bâle,basel
SXB,ستراسبورغ,Strasbourg
RNS,رين,Rennes
BES,بريست,Brest
BIQ,بياريتز,Biarritz
PGF,بيربينيان,Perpignan
AJA,أجاكسيو,Ajaccio
BIA,باستيا,Bastia
FSC,فيغاري,Figari
LHR,لندن هيثرو,Londres Heathrow,london
LGW,لندن غاتويك,Londres Gatwick,london
STN,لندن ستانستد,Londres Stansted,london
LTN,لندن لوتن,Londres Luton,london
MAN,مانشستر,Manchester
BHX,برمنغهام,Birmingham
EDI,إدنبرة,Édimbourg,edinburgh
GLA,غلاسكو,Glasgow
BRS,بريستول,Bristol
MAD,مدريد,Madrid,barajas
BCN,برشلونة,Barcelone,barcelona el prat
ALC,أليكانتي,Alicante
VLC,فالنسيا,Valence,valencia
PMI,بالما مايوركا,Palma de Majorque,palma mallorca
AGP,مالقة,Malaga
SVQ,إشبيلية,Séville,seville
BIO,بلباو,Bilbao
IBZ,إيبيزا,Ibiza
TFS,تينيريفي جنوب,Tenerife Sud,tenerife
LPA,غران كناريا,Gran Canaria,las palmas
LIS,لشبونة,Lisbonne,lisbon
OPO,بورتو,Porto
FAO,فارو,Faro
FCO,روما فيوميتشينو,Rome Fiumicino,rome
CIA,روما تشامبينو,Rome Ciampino,rome
MXP,ميلانو مالبينسا,Milan Malpensa,milan ميلان
LIN,ميلانو ليناتي,Milan Linate,milan ميلان
BGY,ميلانو بيرغامو,Milan Bergame,bergamo ميلان
VCE,البندقية,Venise,venice
NAP,نابولي,Naples
BLQ,بولونيا,Bologne,bologna
TRN,تورينو,Turin
PSA,بيزا,Pise,pisa
FLR,فلورنسا,Florence
CTA,كاتانيا,Catane,catania
PMO,باليرمو,Palerme,palermo
BRI,باري,Bari
VRN,فيرونا,Vérone,verona
FRA,فرانكفورت,Francfort,frankfurt
MUC,ميونخ,Munich,ميونيخ
BER,برلين,Berlin
DUS,دوسلدورف,Düsseldorf,dusseldorf
HAM,هامبورغ,Hambourg,hamburg
CGN,كولونيا,Cologne,koln bonn
STR,شتوتغارت,Stuttgart
HAJ,هانوفر,Hanovre,hanover
NUE,نورنبرغ,Nuremberg
BRU,بروكسل,Bruxelles,brussels
CRL,بروكسل شارلروا,Charleroi,brussels
AMS,أمستردام,Amsterdam,schiphol
EIN,آيندهوفن,Eindhoven
RTM,روتردام,Rotterdam
LUX,لوكسمبورغ,Luxembourg
GVA,جنيف,Genève,geneva
ZRH,زيورخ,Zurich
VIE,فيينا,Vienne,vienna
ATH,أثينا,Athènes,athens
SKG,سالونيك,Thessalonique,thessaloniki
HER,هيراكليون كريت,Héraklion,crete heraklion
RHO,رودس,Rhodes
LCA,لارنكا,Larnaca,cyprus
PFO,بافوس,Paphos
MLA,مالطا,Malte,malta
PRG,براغ,Prague
WAW,وارسو,Varsovie,warsaw
KRK,كراكوف,Cracovie,krakow
GDN,غدانسك,Gdansk
BUD,بودابست,Budapest
OTP,بوخارست,Bucarest,bucharest
SOF,صوفيا,Sofia
BEG,بلغراد,Belgrade
ZAG,زغرب,Zagreb
LJU,ليوبليانا,Ljubljana
SJJ,سراييفو,Sarajevo
TIA,تيرانا,Tirana
SKP,سكوبيي,Skopje
BTS,براتيسلافا,Bratislava
KIV,كيشيناو,Chisinau
CPH,كوبنهاغن,Copenhague,copenhagen
BLL,بيلوند,Billund
ARN,ستوكهولم,Stockholm,arlanda
GOT,غوتنبرغ,Göteborg,gothenburg
OSL,أوسلو,Oslo
BGO,برغن,Bergen
HEL,هلسنكي,Helsinki
DUB,دبلن,Dublin
KEF,ريكيافيك,Reykjavik,iceland
SVO,موسكو شيريميتيفو,Moscou Sheremetyevo,moscow
DME,موسكو دوموديدوفو,Moscou Domodedovo,moscow
VKO,موسكو فنوكوفو,Moscou Vnoukovo,moscow
LED,سانت بطرسبرغ,Saint-Pétersbourg,st petersburg
KZN,قازان,Kazan
AER,سوتشي,Sotchi,sochi
GYD,باكو,Bakou,baku heydar aliyev
TBS,تبليسي,Tbilissi,tbilisi
EVN,يريفان,Erevan,yerevan
TAS,طشقند,Tachkent,tashkent
ALA,ألماتي,Almaty
NQZ,أستانا,Astana,nur sultan astana
CAN,غوانزو,Canton Guangzhou,جوانزو غوانجو كوانزو guangzhou baiyun canton
YIW,إيوو,Yiwu,أيوو ايو ييوو yiwu
SZX,شينزين,Shenzhen,شينزن شنزن
PEK,بكين العاصمة,Pékin Capitale,beijing capital
PKX,بكين داشينغ,Pékin Daxing,beijing daxing
PVG,شنغهاي بودونغ,Shanghai Pudong,شانغهاي shanghai
SHA,شنغهاي هونغكياو,Shanghai Hongqiao,شانغهاي shanghai
HGH,هانغتشو,Hangzhou,هانغجو
CTU,تشنغدو شوانغليو,Chengdu Shuangliu,chengdu
TFU,تشنغدو تيانفو,Chengdu Tianfu,chengdu
CKG,تشونغتشينغ,Chongqing
XIY,شيآن,Xi'an,xian
WUH,ووهان,Wuhan
NKG,نانجينغ,Nanjing
KMG,كونمينغ,Kunming
TAO,تشينغداو,Qingdao
XMN,شيامن,Xiamen
CGO,تشنغتشو,Zhengzhou
CSX,تشانغشا,Changsha
HKG,هونغ كونغ,Hong Kong,hongkong
MFM,ماكاو,Macao,macau
TPE,تايبيه,Taipei,taiwan
NRT,طوكيو ناريتا,Tokyo Narita,tokyo
HND,طوكيو هانيدا,Tokyo Haneda,tokyo
KIX,أوساكا كانساي,Osaka Kansai,osaka
ICN,سيول إنشون,Séoul Incheon,seoul
GMP,سيول غيمبو,Séoul Gimpo,seoul
PUS,بوسان,Busan
MLE,المالديف ماليه,Malé Maldives,maldives male
CMB,كولومبو,Colombo,sri lanka
BKK,بانكوك سوفارنابومي,Bangkok,thailand
DMK,بانكوك دون مويانغ,Bangkok Don Mueang,thailand
HKT,بوكيت,Phuket,phuket
CNX,تشيانغ ماي,Chiang Mai
KUL,كوالالمبور,Kuala Lumpur,malaysia
PEN,بينانغ,Penang
SIN,سنغافورة,Singapour,singapore شانغي
CGK,جاكرتا,Jakarta,indonesia
SUB,سورابايا,Surabaya
DPS,بالي دينباسار,Bali,denpasar
MNL,مانيلا,Manille,manila philippines
HAN,هانوي,Hanoï,hanoi vietnam
SGN,هو تشي منه,Hô Chi Minh,saigon vietnam
DEL,نيودلهي,New Delhi,delhi india
BOM,مومباي,Bombay,mumbai india
BLR,بنغالور,Bangalore,bengaluru
MAA,تشيناي,Chennai
HYD,حيدر أباد,Hyderabad
CCU,كولكاتا,Kolkata
ISB,إسلام أباد,Islamabad,pakistan
LHE,لاهور,Lahore,pakistan
KHI,كراتشي,Karachi,pakistan
DKR,داكار,Dakar,dss senegal
DSS,داكار بليز دياغن,Dakar Blaise Diagne,senegal
BKO,باماكو,Bamako,mali
NIM,نيامي,Niamey,niger
ABJ,أبيدجان,Abidjan,ivory coast
ACC,أكرا,Accra,ghana
LOS,لاغوس,Lagos,nigeria
ABV,أبوجا,Abuja,nigeria
CKY,كوناكري,Conakry,guinea
FNA,فريتاون,Freetown
OUA,واغادوغو,Ouagadougou
LFW,لومي,Lomé,lome
COO,كوتونو,Cotonou
DLA,دوالا,Douala,cameroon
NSI,ياوندي,Yaoundé,yaounde
LBV,ليبرفيل,Libreville,gabon
FIH,كينشاسا,Kinshasa
BZV,برازافيل,Brazzaville
ADD,أديس أبابا,Addis-Abeba,addis ababa ethiopia
NBO,نيروبي,Nairobi,kenya
EBB,عنتيبي كمبالا,Entebbe,kampala uganda
KGL,كيغالي,Kigali,rwanda
DAR,دار السلام,Dar es Salaam,tanzania
ZNZ,زنجبار,Zanzibar
JNB,جوهانسبرغ,Johannesburg,south africa
CPT,كيب تاون,Le Cap,cape town
DUR,ديربان,Durban
MRU,موريشيوس,Maurice,mauritius
SEZ,سيشل,Seychelles
TNR,أنتاناناريفو,Antananarivo,madagascar
LAD,لواندا,Luanda
YUL,مونتريال,Montréal,montreal trudeau
YYZ,تورونتو,Toronto,pearson
YVR,فانكوفر,Vancouver
YYC,كالغاري,Calgary
YOW,أوتاوا,Ottawa
YQB,كيبيك,Québec,quebec
YEG,إدمونتون,Edmonton
YHZ,هاليفاكس,Halifax
JFK,نيويورك جون كينيدي,New York JFK,nyc
EWR,نيويورك نيوارك,Newark,new york nyc
LGA,نيويورك لاغوارديا,LaGuardia,new york nyc
IAD,واشنطن دولس,Washington Dulles,washington
BOS,بوسطن,Boston
MIA,ميامي,Miami
MCO,أورلاندو,Orlando
ATL,أتلانتا,Atlanta
ORD,شيكاغو,Chicago,ohare
DFW,دالاس,Dallas
IAH,هيوستن,Houston
LAX,لوس أنجلوس,Los Angeles
SFO,سان فرانسيسكو,San Francisco
SEA,سياتل,Seattle
LAS,لاس فيغاس,Las Vegas
DTW,ديترويت,Detroit
PHL,فيلادلفيا,Philadelphia
DEN,دنفر,Denver
MEX,مكسيكو سيتي,Mexico City
CUN,كانكون,Cancún,cancun
PTY,بنما,Panama
HAV,هافانا,La Havane,havana
GRU,ساو باولو,São Paulo,sao paulo
GIG,ريو دي جانيرو,Rio de Janeiro
EZE,بوينس آيرس,Buenos Aires
BOG,بوغوتا,Bogotá,bogota
SCL,سانتياغو,Santiago
LIM,ليما,Lima
SYD,سيدني,Sydney,australia
MEL,ملبورن,Melbourne,australia
BNE,بريسبان,Brisbane,australia
PER,بيرث,Perth,australia
AKL,أوكلاند,Auckland,new zealand`
  .split('\n')
  .filter(Boolean)
  .map((line) => line.split(','));

function apEscape(value) {
  return String(value ?? '').replace(/[&<>"]/g, (ch) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch])
  );
}

function apNorm(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f\u064b-\u065f]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .trim();
}

function apCurrentLang() {
  if (['fr', 'en'].includes(document.documentElement.lang)) return document.documentElement.lang;
  if (document.documentElement.lang === 'ar') return 'ar';
  try {
    return ['fr', 'en'].includes(localStorage.getItem('lang')) ? localStorage.getItem('lang') : 'ar';
  } catch {
    return 'ar';
  }
}

function apLabel(code) {
  const entry = AIRPORTS.find((item) => item[0] === code);
  if (!entry) return code;
  const label = apCurrentLang() === 'ar' ? entry[1] : entry[2];
  return `${label} (${code})`;
}

// Accepts: dropdown label "City (ALG)", full Arabic/French/alias name, or ANY 3-letter IATA code.
function apCode(value) {
  const str = String(value || '').trim();
  const parenMatch = /\(([A-Za-z]{3})\)\s*$/.exec(str);
  if (parenMatch) return parenMatch[1].toUpperCase();

  const normalized = apNorm(str);
  if (!normalized) return '';

  const found = AIRPORTS.find((item) => {
    if (apNorm(item[0]) === normalized) return true;
    if (apNorm(item[1]) === normalized || apNorm(item[2]) === normalized) return true;
    return false;
  });
  if (found) return found[0];

  return /^[a-z]{3}$/.test(normalized) ? normalized.toUpperCase() : '';
}

function apRefreshInputs() {
  document.querySelectorAll('input.ap').forEach((input) => {
    const code = apCode(input.value);
    if (code) input.value = apLabel(code);
  });
}

(function initAirportAutocomplete() {
  if (typeof document === 'undefined') return;

  const box = document.createElement('div');
  box.className = 'ap-dropdown';
  box.setAttribute('role', 'listbox');
  box.hidden = true;
  document.body.appendChild(box);

  let activeInput = null;
  let activeList = [];
  let activeIndex = -1;

  function positionBox() {
    if (!activeInput || box.hidden) return;
    const rect = activeInput.getBoundingClientRect();
    box.style.top = `${rect.bottom + 2}px`;
    box.style.left = `${rect.left}px`;
    box.style.width = `${rect.width}px`;
    box.dir = document.documentElement.dir || 'rtl';
  }

  function hideBox() {
    box.hidden = true;
    activeIndex = -1;
    activeList = [];
  }

  function highlight(index) {
    activeIndex = index;
    box.querySelectorAll('.ap-item').forEach((el, idx) => {
      el.classList.toggle('active', idx === activeIndex);
      if (idx === activeIndex) {
        el.scrollIntoView({ block: 'nearest' });
      }
    });
  }

  function selectCode(code) {
    if (!activeInput) return;
    activeInput.value = apLabel(code);
    activeInput.dispatchEvent(new Event('change', { bubbles: true }));
    hideBox();
  }

  function showForInput(input, showAll) {
    activeInput = input;
    const raw = String(input.value || '').trim();
    const needle = showAll ? '' : apNorm(raw);

    const matches = AIRPORTS.filter((item) => {
      if (!needle) return true;
      return apNorm(item.join(' ')).includes(needle);
    });

    // Prioritize exact IATA code matches BEFORE slicing so typing e.g. "can" always puts CAN first.
    if (needle.length === 3) {
      matches.sort((a, b) => (apNorm(b[0]) === needle ? 1 : 0) - (apNorm(a[0]) === needle ? 1 : 0));
    }
    const limited = matches.slice(0, needle ? 12 : 40);

    const lang = apCurrentLang();
    const rows = limited.map((item) => ({
      code: item[0],
      label: lang === 'ar' ? item[1] : item[2],
    }));

    // Allow selecting ANY valid 3-letter IATA code even if not in the local list.
    if (needle && /^[a-z]{3}$/.test(needle)) {
      const upper = needle.toUpperCase();
      if (!rows.some((r) => r.code === upper)) {
        rows.push({
          code: upper,
          label: lang === 'fr' ? `Utiliser le code IATA : ${upper}` : `استخدام رمز المطار مباشرة: ${upper}`,
        });
      }
    }

    activeList = rows;
    if (!activeList.length) {
      hideBox();
      return;
    }

    box.innerHTML = activeList
      .map(
        (item, idx) =>
          `<div class="ap-item" role="option" data-c="${apEscape(item.code)}" data-idx="${idx}">` +
          `<span>${apEscape(item.label)}</span>` +
          `<b dir="ltr">${apEscape(item.code)}</b></div>`
      )
      .join('');

    activeIndex = -1;
    box.hidden = false;
    positionBox();
  }

  document.addEventListener('focusin', (e) => {
    if (e.target && e.target.classList && e.target.classList.contains('ap')) {
      showForInput(e.target, true);
    } else {
      hideBox();
    }
  });

  document.addEventListener('input', (e) => {
    if (e.target && e.target.classList && e.target.classList.contains('ap')) {
      showForInput(e.target, false);
    }
  });

  document.addEventListener('keydown', (e) => {
    if (!activeInput || box.hidden || e.target !== activeInput) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      highlight((activeIndex + 1) % activeList.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      highlight((activeIndex - 1 + activeList.length) % activeList.length);
    } else if (e.key === 'Enter' && activeIndex >= 0 && activeList[activeIndex]) {
      e.preventDefault();
      selectCode(activeList[activeIndex].code);
    } else if (e.key === 'Escape') {
      hideBox();
    }
  });

  document.addEventListener('focusout', (e) => {
    if (e.target === activeInput) hideBox();
  });

  window.addEventListener('scroll', positionBox, { passive: true });
  window.addEventListener('resize', positionBox, { passive: true });

  box.addEventListener('mousedown', (e) => e.preventDefault());
  box.addEventListener('click', (e) => {
    const item = e.target.closest('[data-c]');
    if (item) selectCode(item.dataset.c);
  });
})();
