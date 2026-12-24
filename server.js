// Hakan Travel & Tourism — Flight booking server connected to the Volz B2B API.
// Zero external dependencies (Node.js 20.6+).

'use strict';

const { openStore } = require('./db');
const { createVisaService } = require('./visa');
const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { createClient } = require('./volz');

const MAGIC_BYTES = {
  'image/jpeg': 'ffd8ff',
  'image/png': '89504e470d0a1a0a',
  'application/pdf': '25504446',
};

const MIME_TYPES = {
  html: 'text/html; charset=utf-8',
  css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  pdf: 'application/pdf',
};

const PUBLIC_FILES = {
  '/': 'index.html',
  '/admin': 'admin.html',
  '/style.css': 'style.css',
  '/logo.png': 'logo.png',
  '/i18n.js': 'i18n.js',
  '/visa.js': 'visa.js',
  '/visa-admin.js': 'visa-admin.js',
  '/airports.js': 'airports.js',
};

const PUBLIC_STATUS = {
  new: 'received',
  option: 'received',
  check: 'received',
  booking: 'received',
  paid: 'confirmed',
  option_paid: 'confirmed',
  booked: 'issued',
  cancelled: 'cancelled',
};

const REQUEST_LABELS = {
  change: 'تغيير تاريخ',
  cancel: 'إلغاء',
  refund: 'استرجاع',
  other: 'آخر',
};

const NAME_RE = /^[A-Za-z](?:[A-Za-z' -]*[A-Za-z])?$/;
const NATIONALITY_RE = /^[A-Z]{2}$/;
const PASSPORT_RE = /^[A-Z0-9]{5,20}$/;
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const ALGERIA_PHONE_RE = /^\+213[5-7]\d{8}$/;
const OFFER_TTL_MS = 3_600_000; // 1 hour
const PRICE_CACHE_MS = 300_000; // 5 minutes
const MAX_OFFERS = 5000;

const CSP_HTML =
  "default-src 'self'; script-src 'self' 'unsafe-inline'; " +
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
  "font-src https://fonts.gstatic.com; img-src 'self' data:; " +
  "connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";

const VISITOR_LIMITS = {
  '/api/search': [8, 60_000],
  '/api/calendar': [6, 60_000],
  '/api/promo': [6, 60_000],
  '/api/price': [4, 60_000],
  '/api/track': [10, 60_000],
  '/api/request': [10, 3_600_000],
  '/api/request-answer': [10, 3_600_000],
  '/api/visa': [10, 3_600_000],
  '/api/visa-track': [10, 60_000],
  '/api/visa-file': [10, 60_000],
  '/api/visa-config': [30, 60_000],
  '/api/order': [20, 3_600_000], // Limits raw attempts (incl. invalid/huge bodies) against DoS
};

const fail = (status, message) => Object.assign(new Error(message), { status });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const roundMoney = (value) => Math.round(Number(value) * 100) / 100;

function normalizeName(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

function toAsciiDigits(value) {
  return String(value || '')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

function normalizePhone(input) {
  let cleaned = toAsciiDigits(input).replace(/[\s().-]/g, '');
  if (!cleaned) return '';

  if (cleaned.startsWith('00213')) {
    cleaned = '+213' + cleaned.slice(5);
  } else if (cleaned.startsWith('213') && cleaned.length >= 12) {
    cleaned = '+213' + cleaned.slice(3);
  } else if (cleaned.startsWith('0') && cleaned.length === 10) {
    cleaned = '+213' + cleaned.slice(1);
  }

  // Handle common user inputs like "+213 0550 00 00 00" or "+213(0)550000000"
  if (cleaned.startsWith('+2130') && cleaned.length === 14) {
    cleaned = '+213' + cleaned.slice(5);
  }

  return cleaned;
}

// Extract local calendar date YYYY-MM-DD directly to avoid UTC offset shifting by +/-1 day.
function extractCalendarDate(isoString) {
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(String(isoString || '').trim());
  return match ? match[1] : '';
}

function ageOnDate(dobStr, flightDateOrIso) {
  const dobPart = extractCalendarDate(dobStr);
  const whenPart = extractCalendarDate(flightDateOrIso);
  if (!dobPart || !whenPart) return NaN;

  const [dy, dm, dd] = dobPart.split('-').map(Number);
  const [wy, wm, wd] = whenPart.split('-').map(Number);

  let age = wy - dy;
  if (wm < dm || (wm === dm && wd < dd)) {
    age -= 1;
  }
  return age;
}

function addMonths(dateStr, months) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const totalMonths = y * 12 + (m - 1) + months;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = totalMonths % 12;
  const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(d, lastDay);
  return new Date(Date.UTC(targetYear, targetMonth, clampedDay)).toISOString().slice(0, 10);
}

function todayAlgeria() {
  // Algeria is UTC+1 year-round (no DST).
  return new Date(Date.now() + 3_600_000).toISOString().slice(0, 10);
}

// Date d'émission du billet (heure d'Alger) : le void n'est possible que ce jour-là.
function issueDay(orderRec) {
  const entry = [...(orderRec.history || [])]
    .reverse()
    .find((h) => h.action === 'ticket_issued' || h.action === 'ticket_issued_manual');
  const at = orderRec.issuedAt || entry?.at;
  return at ? new Date(Date.parse(at) + 3_600_000).toISOString().slice(0, 10) : '';
}

function isPaid(orderRec) {
  return Boolean(orderRec.paidAt) || (orderRec.history || []).some((h) => h.action === 'marked_paid');
}

function validateAirportCode(value) {
  const normalized = String(value || '').trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(normalized)) {
    throw fail(400, 'رمز مطار غير صحيح: ' + normalized);
  }
  return normalized;
}

function validateDate(value) {
  const strVal = String(value || '').trim();
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(strVal) ||
    Number.isNaN(Date.parse(strVal + 'T00:00:00Z')) ||
    new Date(strVal + 'T00:00:00Z').toISOString().slice(0, 10) !== strVal
  ) {
    throw fail(400, 'تاريخ غير صحيح');
  }
  return strVal;
}

function validateString(value, maxLen = 80) {
  const cleaned = String(value ?? '').trim();
  if (!cleaned || cleaned.length > maxLen) {
    throw fail(400, 'خانة ناقصة أو طويلة');
  }
  return cleaned;
}

function parseIntInRange(value, min, max, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(num)));
}

function parseStrictInt(value, min, max, fallback, errMsg) {
  if (value === undefined || value === null || value === '') return fallback;
  const num = Number(value);
  if (!Number.isInteger(num) || num < min || num > max) {
    throw fail(400, errMsg);
  }
  return num;
}

function parseConfig(env) {
  const required = ['VOLZ_PARTNER_ID', 'VOLZ_SECRET', 'ADMIN_PASSWORD'];
  for (const key of required) {
    if (!env[key]) {
      throw new Error(`Missing required environment variable: ${key}`);
    }
  }

  if (env.ADMIN_PASSWORD.length < 10) {
    throw new Error('ADMIN_PASSWORD must be at least 10 characters long');
  }

  const baseUrlRaw = env.VOLZ_BASE_URL || 'https://api.b2b.dev.volz.app/v1/';
  let parsedBase;
  try {
    parsedBase = new URL(baseUrlRaw);
  } catch {
    throw new Error(`Invalid VOLZ_BASE_URL: ${baseUrlRaw}`);
  }
  if (!['http:', 'https:'].includes(parsedBase.protocol)) {
    throw new Error(`VOLZ_BASE_URL must use http or https: ${baseUrlRaw}`);
  }
  const baseUrl = parsedBase.href.replace(/\/*$/, '/');

  const enumChecks = [
    ['VOLZ_IMMEDIATE_PROCESSING', ['true', 'false']],
    ['OPTION_ON_ORDER', ['0', '1']],
    ['TRUST_PROXY', ['0', '1']],
  ];
  for (const [key, allowed] of enumChecks) {
    if (env[key] && !allowed.includes(env[key])) {
      throw new Error(`${key} must be one of: ${allowed.join(', ')}`);
    }
  }

  const markupRaw = env.MARKUP_DZD === undefined || env.MARKUP_DZD === '' ? '0' : env.MARKUP_DZD;
  const markup = Number(markupRaw);
  if (!Number.isFinite(markup) || markup < 0) {
    throw new Error(`MARKUP_DZD must be a finite number >= 0 (got "${markupRaw}")`);
  }

  const retentionRaw =
    env.SCAN_RETENTION_DAYS === undefined || env.SCAN_RETENTION_DAYS === ''
      ? '30'
      : env.SCAN_RETENTION_DAYS;
  const retentionDays = Number(retentionRaw);
  if (!Number.isInteger(retentionDays) || retentionDays < 1) {
    throw new Error(`SCAN_RETENTION_DAYS must be an integer >= 1 (got "${retentionRaw}")`);
  }

  const portRaw = env.PORT === undefined || env.PORT === '' ? '3000' : env.PORT;
  const port = Number(portRaw);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`PORT must be an integer between 0 and 65535 (got "${portRaw}")`);
  }

  const hourRaw = env.VOID_REMINDER_HOUR || '20';
  const voidHour = Number(hourRaw);
  if (!Number.isInteger(voidHour) || voidHour < 0 || voidHour > 23) {
    throw new Error(`VOID_REMINDER_HOUR must be an integer between 0 and 23 (got "${hourRaw}")`);
  }

  return {
    baseUrl,
    voidHour,
    partnerId: env.VOLZ_PARTNER_ID,
    secret: env.VOLZ_SECRET,
    adminPassword: env.ADMIN_PASSWORD,
    markup: roundMoney(markup),
    dataDir: env.DATA_DIR || path.join(__dirname, 'data'),
    searchIdField: env.SEARCH_ID_FIELD || 'uuid',
    paymentMethod: env.VOLZ_PAYMENT_METHOD || '',
    immediateProcessing: env.VOLZ_IMMEDIATE_PROCESSING || '',
    cityId: env.VOLZ_CITY_ID || '',
    infantType: env.VOLZ_INFANT_TYPE || '',
    optionOnOrder: env.OPTION_ON_ORDER !== '0',
    trustProxy: env.TRUST_PROXY === '1',
    retentionDays,
    telegramToken: env.TELEGRAM_BOT_TOKEN || '',
    telegramChatId: env.TELEGRAM_CHAT_ID || '',
    host: env.HOST || '127.0.0.1',
    port,
    adminPort: Number(env.ADMIN_PORT) || 0,
  };
}

function createApp(env = process.env, options = {}) {
  const cfg = parseConfig(env);
  const filesDir = path.join(cfg.dataDir, 'files');
  const store = openStore(cfg.dataDir);

  // Réglages de marge : marge générale + marge par compagnie (code IATA à 2 caractères).
  // Si le vol combine plusieurs compagnies, la marge la plus élevée s'applique.
  const calendarCache = new Map();
  let settings = { def: cfg.markup, air: {}, airlines: {}, infants: false };
  try {
    const raw = store.getDoc('settings');
    if (raw) {
      settings = {
        def: Number.isFinite(Number(raw.def)) && Number(raw.def) >= 0 ? Number(raw.def) : cfg.markup,
        air: raw.air && typeof raw.air === 'object' ? raw.air : {},
        airlines: raw.airlines && typeof raw.airlines === 'object' ? raw.airlines : {},
        infants: raw.infants === true,
      };
    }
  } catch (err) {
    console.error('Réglages illisibles, marge par défaut utilisée:', err.message);
  }
  const saveSettings = () => store.setDoc('settings', settings);
  // Marge par voyageur : adultes + enfants (+ bébés si l'option « infants » est activée).
  function paxCount(o) {
    const n = (Number(o?.adults) || 1) + (Number(o?.children) || 0) + (settings.infants ? Number(o?.infants) || 0 : 0);
    return Math.max(1, n);
  }
  function markupFor(itineraries, pax = 1) {
    return roundMoney(perTravelerMarkup(itineraries) * pax);
  }
  function perTravelerMarkup(itineraries) {
    const codes = [...new Set((itineraries || []).flat().map((seg) => seg && seg.code))].filter(Boolean);
    if (!codes.length) return roundMoney(settings.def);
    return roundMoney(Math.max(...codes.map((c) => Number(settings.air[c] ?? settings.def))));
  }
  // Codes promo : la remise est prélevée sur la marge, jamais sous le coût Volz.
  const promos = store.getDoc('promos') || {};
  const savePromos = () => store.setDoc('promos', promos);
  const visas = createVisaService({
    store,
    filesDir,
    fail,
    saveFile: (data) => savePassportScan(data),
    text: validateString,
    phone: normalizePhone,
    notify: (msg) => notifyTelegram(msg),
  });
  const promoUses = (code) => orders.filter((o) => o.promo?.code === code && o.status !== 'cancelled').length;
  function promoDiscount(rawCode, markup, price) {
    const code = String(rawCode || '').trim().toUpperCase();
    const p = Object.hasOwn(promos, code) ? promos[code] : null;
    const today = new Date(Date.now() + 3_600_000).toISOString().slice(0, 10);
    if (!p || !p.active || (p.expires && p.expires < today) || promoUses(code) >= p.maxUses) {
      throw fail(400, 'كود التخفيض غير صالح أو منتهي');
    }
    const wanted = p.type === 'percent' ? (price * p.value) / 100 : p.value;
    const discount = Math.floor(Math.min(wanted, markup));
    if (!(discount > 0)) throw fail(400, 'لا يمكن تطبيق التخفيض على هذه الرحلة');
    return { code, discount };
  }
  const publicDir = path.join(__dirname, 'public');

  fs.mkdirSync(filesDir, { recursive: true, mode: 0o700 });

  const orders = store.loadOrders();
  const saveOrders = () => store.saveOrders(orders);

  store.backup();
  const backupTimer = setInterval(() => {
    try {
      store.backup();
    } catch (err) {
      console.error('Sauvegarde impossible:', err.message);
    }
  }, 6 * 3_600_000).unref();

  function addAudit(orderRec, action, detail) {
    orderRec.history = orderRec.history || [];
    orderRec.history.push({
      action,
      at: new Date().toISOString(),
      ...(detail ? { detail } : {}),
    });
    if (orderRec.history.length > 50) {
      orderRec.history = orderRec.history.slice(-50);
    }
  }

  // Orders interrupted mid-booking on restart require manual verification in Volz dashboard.
  let recoveredCount = 0;
  for (const ord of orders) {
    if (ord.status === 'booking') {
      ord.status = 'check';
      addAudit(ord, 'restart_recovery', 'booking → check');
      recoveredCount += 1;
    }
  }
  if (recoveredCount > 0) saveOrders();

  const volz =
    options.volzClient ||
    createClient({
      base: cfg.baseUrl,
      partnerId: cfg.partnerId,
      secret: cfg.secret,
      fail,
    });

  // In-memory offer cache: prices always originate from the server, never the browser.
  const offers = new Map();
  function pruneOffers() {
    const now = Date.now();
    for (const [key, value] of offers) {
      if (now - value.at > OFFER_TTL_MS || offers.size > MAX_OFFERS) {
        offers.delete(key);
      } else if (offers.size <= MAX_OFFERS) {
        // Insertion order guarantees older entries come first.
        break;
      }
    }
  }

  function putOffer(data) {
    const key = crypto.randomUUID();
    offers.set(key, { ...data, at: Date.now() });
    if (offers.size > MAX_OFFERS) {
      pruneOffers();
    }
    return key;
  }

  function getOffer(key) {
    const offer = offers.get(key);
    if (!offer || Date.now() - offer.at > OFFER_TTL_MS) {
      offers.delete(key);
      throw fail(410, 'انتهت صلاحية العرض، أعد البحث');
    }
    return offer;
  }

  let warnedCurrency = false;
  function extractAmount(priceObj) {
    const value = Number(priceObj?.grandTotal ?? priceObj?.total);
    if (!Number.isFinite(value) || value <= 0) {
      throw fail(502, 'لم يرجع المزود سعراً');
    }
    if (priceObj.currency !== 'DZD') {
      if (!warnedCurrency) {
        warnedCurrency = true;
        console.error(
          `Volz returned currency "${priceObj.currency}"; update extractAmount() before going live.`
        );
      }
      const err = fail(502, 'العملة ليست بالدينار: ' + priceObj.currency);
      err.currencyMismatch = true;
      throw err;
    }
    return roundMoney(value);
  }

  function generateOrderId() {
    for (let attempt = 0; attempt < 20; attempt++) {
      const id = 'R' + crypto.randomBytes(4).toString('hex').toUpperCase();
      if (!orders.some((ord) => ord.id === id)) return id;
    }
    return 'R' + crypto.randomBytes(6).toString('hex').toUpperCase();
  }

  function savePassportScan(dataUrl) {
    const match = /^data:(image\/jpeg|image\/png|application\/pdf);base64,([A-Za-z0-9+/=]+)$/.exec(
      dataUrl || ''
    );
    if (!match) throw fail(400, 'الملف يجب أن يكون JPG أو PNG أو PDF');

    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length > 4_000_000) throw fail(400, 'الملف أكبر من 4 ميغا');
    if (!buffer.toString('hex', 0, 8).startsWith(MAGIC_BYTES[match[1]])) {
      throw fail(400, 'محتوى الملف لا يطابق نوعه');
    }

    const ext = match[1].split('/')[1];
    const filename = `${crypto.randomUUID()}.${ext}`;
    fs.writeFileSync(path.join(filesDir, filename), buffer, { mode: 0o600 });
    return filename;
  }

  function deleteScansFiles(orderRec) {
    let changed = false;
    for (const traveler of orderRec.travelers) {
      if (traveler.scan) {
        fs.rmSync(path.join(filesDir, traveler.scan), { force: true });
        traveler.scan = null;
        changed = true;
      }
    }
    return changed;
  }

  function removeScans(orderRec) {
    deleteScansFiles(orderRec);
    saveOrders();
  }

  function notifyTelegram(text) {
    if (!cfg.telegramToken || !cfg.telegramChatId) return;
    const url = `https://api.telegram.org/bot${cfg.telegramToken}/sendMessage`;
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: cfg.telegramChatId, text: String(text).slice(0, 4000) }),
      signal: AbortSignal.timeout(15_000),
    })
      .then((res) => {
        if (!res.ok) console.error('Telegram API error:', res.status);
      })
      .catch((err) => console.error('Telegram error:', err.message));
  }

  function routeSummary(orderRec) {
    const legs = orderRec.flight.itineraries
      .map((itin) => `${itin[0].from}→${itin.at(-1).to}`)
      .join(' | ');
    return `${legs} ${extractCalendarDate(orderRec.flight.itineraries[0][0].dep)}`;
  }

  function findCustomerOrder(body) {
    const id = String(body?.id || '').trim().toUpperCase();
    const phone = normalizePhone(body?.phone);
    const rec = orders.find((x) => x.id === id);
    if (!rec || rec.contact.phone_number !== phone) {
      throw fail(404, 'لم نجد طلباً بهذه البيانات');
    }
    return rec;
  }

  async function searchFlights(body) {
    const type = ['OW', 'RT', 'MC'].includes(body.type) ? body.type : 'OW';
    const rawLegs = Array.isArray(body.legs) ? body.legs : [];
    const legs = rawLegs.slice(0, type === 'MC' ? 4 : 1);
    if (!legs.length) throw fail(400, 'لا توجد وجهة');

    const destinations = legs.map((leg) => ({
      origin: validateAirportCode(leg?.from),
      destination: validateAirportCode(leg?.to),
      departure_date: validateDate(leg?.date),
      ...(type === 'RT' ? { return_date: validateDate(body.ret) } : {}),
    }));

    const today = todayAlgeria();
    destinations.forEach((dest, idx) => {
      if (dest.origin === dest.destination) {
        throw fail(400, 'اختر مدينتين مختلفتين في كل رحلة');
      }
      if (dest.departure_date < today) {
        throw fail(400, 'تاريخ الذهاب في الماضي');
      }
      if (
        (dest.return_date && dest.return_date < dest.departure_date) ||
        (idx > 0 && dest.departure_date < destinations[idx - 1].departure_date)
      ) {
        throw fail(400, 'تواريخ الرحلات يجب أن تكون بالترتيب');
      }
    });

    if (type === 'MC' && destinations.length < 2) {
      throw fail(400, 'أضف وجهتين على الأقل');
    }

    const adults = parseStrictInt(body.adults, 1, 9, 1, 'عدد المسافرين غير صحيح');
    const children = parseStrictInt(body.children, 0, 8, 0, 'عدد المسافرين غير صحيح');
    const infants = parseStrictInt(body.infants, 0, adults, 0, 'عدد المسافرين غير صحيح');
    if (adults + children > 9) {
      throw fail(400, 'الحد الأقصى 9 مقاعد');
    }

    // Keep 'fr' for Volz upstream until Arabic Accept-Language support is confirmed on staging.
    const language = 'fr';
    const { json, ref } = await volz.availability(
      {
        trip_type: type,
        destinations,
        adults,
        children,
        seated_infants: 0,
        held_infants: infants,
        cabin: 'ECONOMY',
        one_way_offers: false,
        sort: 'price',
        desc: false,
        page: 1,
        per_page: 20,
      },
      { language }
    );

    const searchId = json[cfg.searchIdField];
    const rawOffers = Array.isArray(json.data) ? json.data : [];
    if (rawOffers.length > 0 && !searchId) {
      console.error(
        `Volz availability response is missing "${cfg.searchIdField}". Check SEARCH_ID_FIELD (e.g. uuid vs search_code).`
      );
      throw fail(502, 'لم يرجع المزود معرف البحث');
    }
    const results = [];
    let currencyError = null;

    for (const flight of rawOffers) {
      if (!flight || typeof flight !== 'object') continue;
      let price;
      try {
        price = roundMoney(extractAmount(flight.price));
      } catch (err) {
        if (err.currencyMismatch) currencyError = err;
        continue;
      }

      const rawItins = Array.isArray(flight.itineraries) ? flight.itineraries : [];
      if (!rawItins.length) continue;

      let malformed = false;
      const itineraries = rawItins.map((itin) => {
        const segs = Array.isArray(itin?.segments) ? itin.segments : [];
        if (!segs.length) malformed = true;
        return segs.map((seg) => {
          if (!seg?.departure?.iataCode || !seg?.arrival?.iataCode || !seg.departure.at || !seg.arrival.at) {
            malformed = true;
            return null;
          }
          return {
            from: seg.departure.iataCode,
            to: seg.arrival.iataCode,
            dep: seg.departure.at,
            arr: seg.arrival.at,
            flight: (seg.carrierCode || '') + (seg.flightNumber || ''),
            code: seg.carrierCode || '',
            carrier: json.dictionaries?.carriers?.[seg.carrierCode] || seg.carrier || seg.carrierCode || '',
          };
        });
      });
      if (malformed) continue;

      const airlines = [
        ...new Map(
          itineraries
            .flat()
            .filter((seg) => seg.code)
            .map((seg) => [seg.code, { code: seg.code, name: seg.carrier }])
        ).values(),
      ];

      price = roundMoney(price + markupFor(itineraries, paxCount({ adults, children, infants })));
      for (const a of airlines) {
        if (a.name && /^[A-Z0-9]{2}$/.test(a.code) && settings.airlines[a.code] !== a.name) {
          settings.airlines[a.code] = String(a.name).slice(0, 60);
          try {
            saveSettings();
          } catch (err) {
            console.error('Échec sauvegarde noms de compagnies:', err.message);
          }
        }
      }
      results.push({
        key: putOffer({ flightId: flight.id, searchId, ref, adults, children, infants, itineraries }),
        price,
        itineraries,
        airlines,
      });
    }

    if (rawOffers.length > 0 && results.length === 0 && currencyError) {
      throw currencyError;
    }

    return results;
  }

  async function repriceOffer(offer) {
    const flightIdStr = String(offer.flightId);
    const flightId = /^\d{1,15}$/.test(flightIdStr) ? Number(flightIdStr) : offer.flightId;
    const { json, ref } = await volz.price(
      { flight_id: flightId, search_uuid: offer.searchId },
      offer.ref
    );
    const flightOffer = json.data?.flightOffers?.[0];
    if (!flightOffer || !json.flight_key) {
      throw fail(502, 'تعذر تأكيد السعر');
    }
    return {
      cost: extractAmount(flightOffer.price),
      flightKey: json.flight_key,
      docRequired: !!flightOffer.documentMediaRequired,
      instant: !!flightOffer.instantTicketingRequired,
      deadline: flightOffer.lastTicketingDate || null,
      ref,
    };
  }

  let inFlightBookings = 0;

  async function bookOrder(rec, acceptCost, isOption, freshPrice, phoneConfirmed) {
    const beforePayment = !isOption && phoneConfirmed === true && rec.status === 'new';
    const expectedFrom = isOption || beforePayment ? 'new' : 'paid';
    const priceBefore = { price: rec.price, originalPrice: rec.originalPrice };
    if (rec.status !== expectedFrom) {
      throw fail(409, isOption ? 'الحجز الأولي للطلبات الجديدة فقط' : 'سجّل استلام المبلغ أولاً');
    }
    if (!cfg.paymentMethod || !cfg.cityId || (!isOption && !cfg.immediateProcessing)) {
      throw fail(
        409,
        'الحجز معطل: اضبط VOLZ_PAYMENT_METHOD و VOLZ_CITY_ID و VOLZ_IMMEDIATE_PROCESSING'
      );
    }
    if (rec.travelers.some((t) => t.type === 'INFANT') && !cfg.infantType) {
      throw fail(409, 'حجز الرضيع معطل: اضبط VOLZ_INFANT_TYPE بالقيمة التي يؤكدها Volz');
    }

    rec.status = 'booking';
    saveOrders();
    inFlightBookings += 1;

    let sent = false;
    try {
      const p = freshPrice || (await repriceOffer(rec.flight));

      if (isOption && p.instant) {
        throw fail(409, 'هذه الرحلة تشترط الإصدار الفوري ولا تقبل option');
      }

      const newTotal = roundMoney(p.cost + (rec.markup ?? markupFor(rec.flight.itineraries, paxCount(rec.flight))));
      if (newTotal > rec.price) {
        if (acceptCost !== p.cost) {
          const err = fail(409, `ارتفع السعر: تكلفتك الآن ${p.cost} دج`);
          err.newCost = p.cost;
          throw err;
        }
        // Admin explicitly accepted the higher cost: keep stored order price and platform_total aligned.
        rec.originalPrice = rec.originalPrice ?? rec.price;
        rec.price = newTotal;
        addAudit(rec, 'price_accepted', `${rec.originalPrice} → ${rec.price} (cost ${p.cost})`);
      }

      if (p.docRequired && rec.travelers.some((t) => !t.scan && !t.media_uuid)) {
        throw fail(409, 'المزود يطلب صورة الجواز لهذه الرحلة، اطلبها من الزبون وأعد الطلب');
      }

      // Upload passport scans incrementally so orders with 4+ travelers succeed across
      // Volz's 3-uploads/minute quota instead of deadlocking forever with HTTP 429.
      const pendingUploads = p.docRequired ? rec.travelers.filter((t) => t.scan && !t.media_uuid) : [];
      if (pendingUploads.length > 0) {
        let uploadedCount = 0;
        const totalPending = pendingUploads.length;
        for (const traveler of pendingUploads) {
          const slotsLeft =
            typeof volz.uploadSlotsLeft === 'function' ? volz.uploadSlotsLeft() : totalPending;
          if (slotsLeft <= 0) {
            const retryAfter =
              typeof volz.uploadRetryAfterSec === 'function'
                ? Math.max(1, volz.uploadRetryAfterSec())
                : 60;
            const err = fail(
              429,
              uploadedCount > 0
                ? `تم رفع ${uploadedCount} من ${totalPending} صور جواز. انتظر ${retryAfter} ثانية ثم أعد المحاولة لإكمال الحجز`
                : `تم بلوغ حد رفع الجوازات. انتظر ${retryAfter} ثانية ثم أعد المحاولة`
            );
            err.retryAfterSec = retryAfter;
            err.uploadedCount = uploadedCount;
            err.remainingUploads = totalPending - uploadedCount;
            throw err;
          }

          const mimeType = traveler.scan.endsWith('.pdf')
            ? 'application/pdf'
            : 'image/' + traveler.scan.split('.').pop();
          const fileBytes = await fs.promises.readFile(path.join(filesDir, traveler.scan));
          const form = new FormData();
          form.append('document', new Blob([fileBytes], { type: mimeType }), traveler.scan);

          const uploadRes = await volz.uploadDocument(form, p.ref);
          const mediaUuid = uploadRes?.json?.uuid;
          if (!mediaUuid || typeof mediaUuid !== 'string') {
            throw fail(502, 'لم يرجع المزود معرف صورة الجواز');
          }
          traveler.media_uuid = mediaUuid;
          uploadedCount += 1;
          saveOrders();
        }
      }

      // Check booking quota right before committing the booking request.
      volz.canBook();

      // Send only Volz-expected contact fields (keep `municipality` local for COD delivery).
      const payload = {
        payment_method: cfg.paymentMethod,
        immediate_processing: isOption ? false : cfg.immediateProcessing === 'true',
        contact: {
          email: rec.contact.email,
          phone_number: rec.contact.phone_number,
          city_id: cfg.cityId,
          can_contact_whatsapp: true,
        },
        travelers: rec.travelers.map((t) => ({
          first_name: t.first_name,
          last_name: t.last_name,
          date_of_birth: t.date_of_birth,
          type: t.type === 'INFANT' ? cfg.infantType : t.type,
          gender: t.gender,
          document: {
            document_type: 'PASSPORT',
            number: t.number,
            expiry_date: t.expiry_date,
            nationality: t.nationality || 'DZ',
            holder: true,
            ...(t.media_uuid ? { media_uuid: t.media_uuid } : {}),
          },
        })),
        flight_key: p.flightKey,
        platform_total: rec.price,
        volz_request_ref: p.ref,
      };

      // Validate payload serialization before flagging `sent = true`.
      JSON.stringify(payload);
      sent = true;

      const { json } = await volz.book(payload, p.ref);
      if (!json.id && !json.pnr) {
        throw fail(502, 'رد غير مفهوم من المزود');
      }

      const issued = !isOption && payload.immediate_processing;
      Object.assign(rec, {
        status: issued ? 'booked' : isOption || beforePayment ? 'option' : 'option_paid',
        ...(issued ? { unpaid: !isPaid(rec) } : {}),
        note: undefined,
        volzId: json.id,
        pnr: json.pnr,
        deadline: p.deadline,
        paymentOrder: json.payment_order || null,
        costAtBooking: p.cost,
        ...(issued ? { issuedAt: new Date().toISOString() } : {}),
      });
      addAudit(
        rec,
        isOption ? 'option_created' : issued ? 'ticket_issued' : 'option_paid_created',
        rec.pnr || String(rec.volzId || '')
      );

      try {
        saveOrders();
        if (issued) removeScans(rec);
      } catch (postErr) {
        console.error('Post-booking save error for', rec.id, postErr);
      }
    } catch (err) {
      const unknownOutcome = sent && !(err.upstream >= 400 && err.upstream < 500);
      rec.status = unknownOutcome ? 'check' : expectedFrom;
      // Échec certain : le client ne doit pas garder le prix augmenté.
      if (!unknownOutcome) Object.assign(rec, priceBefore);
      addAudit(rec, unknownOutcome ? 'booking_unknown' : 'booking_failed', err.message);
      try {
        saveOrders();
      } catch (saveErr) {
        console.error('Failed to persist rollback state for', rec.id, saveErr);
      }
      if (unknownOutcome) {
        throw fail(502, 'نتيجة الحجز غير معروفة. تحقق من لوحة Volz قبل أي محاولة جديدة');
      }
      throw err;
    } finally {
      inFlightBookings -= 1;
    }
  }

  async function createOrder(body) {
    const offer = getOffer(body.key);
    if (offer.busy) {
      throw fail(409, 'جارٍ معالجة طلبك، انتظر لحظات');
    }
    if (offer.orderId) {
      const existing = orders.find((x) => x.id === offer.orderId);
      if (existing) {
        return {
          id: existing.id,
          price: existing.price,
          option: existing.status === 'option',
          passportExpiringSoon: !!existing.passportExpiringSoon,
        };
      }
    }

    offer.busy = true;
    try {
      const address = validateString(body.address, 200);
      const expectedCount = offer.adults + offer.children + offer.infants;
      if (!Array.isArray(body.travelers) || body.travelers.length !== expectedCount) {
        throw fail(400, 'عدد المسافرين غير مطابق');
      }

      const firstDepDate = extractCalendarDate(offer.itineraries[0][0].dep);
      const lastDepDate = extractCalendarDate(offer.itineraries.at(-1)[0].dep);
      const lastArrDate = extractCalendarDate(offer.itineraries.at(-1).at(-1).arr);
      const sixMonthsAfterEnd = addMonths(lastArrDate, 6);
      let passportExpiringSoon = false;

      // Validate all traveler data BEFORE calling Volz to avoid wasting API quota.
      const travelers = body.travelers.map((t, index) => {
        const type =
          index < offer.adults
            ? 'ADULT'
            : index < offer.adults + offer.children
              ? 'CHILD'
              : 'INFANT';

        const gender = t?.gender;
        if (gender !== 'MALE' && gender !== 'FEMALE') {
          throw fail(400, 'الجنس غير صحيح');
        }

        const nationalityRaw =
          t?.nationality === undefined || t?.nationality === null || String(t.nationality).trim() === ''
            ? 'DZ'
            : String(t.nationality).trim().toUpperCase();
        if (!NATIONALITY_RE.test(nationalityRaw)) {
          throw fail(400, 'رمز الجنسية غير صحيح');
        }

        const rec = {
          first_name: validateString(normalizeName(t?.first_name), 40),
          last_name: validateString(normalizeName(t?.last_name), 40),
          date_of_birth: validateDate(t?.date_of_birth),
          type,
          gender,
          nationality: nationalityRaw,
          number: validateString(t?.number, 20).toUpperCase(),
          expiry_date: validateDate(t?.expiry_date),
          scan: null,
          _raw: t?.scan,
        };

        if (!NAME_RE.test(rec.first_name) || !NAME_RE.test(rec.last_name)) {
          throw fail(400, 'الاسم واللقب بالحروف اللاتينية فقط');
        }
        if (!PASSPORT_RE.test(rec.number)) {
          throw fail(400, 'رقم جواز السفر غير صحيح');
        }

        const ageAtFirst = ageOnDate(rec.date_of_birth, firstDepDate);
        const ageAtLast = ageOnDate(rec.date_of_birth, lastDepDate);
        if (ageAtFirst > 120) {
          throw fail(400, 'تاريخ ميلاد ' + rec.first_name + ' لا يطابق فئة المسافر');
        }
        const validAge =
          type === 'INFANT'
            ? ageAtFirst >= 0 && ageAtLast < 2
            : type === 'CHILD'
              ? ageAtFirst >= 2 && ageAtLast < 12
              : ageAtFirst >= 12;

        if (!validAge) {
          throw fail(400, 'تاريخ ميلاد ' + rec.first_name + ' لا يطابق فئة المسافر');
        }

        // Strict calendar-date comparison (immune to timezone offsets).
        if (rec.expiry_date <= lastArrDate) {
          throw fail(400, 'جواز السفر ينتهي قبل تاريخ الرحلة');
        }
        if (rec.expiry_date < sixMonthsAfterEnd) {
          passportExpiringSoon = true;
        }

        return rec;
      });

      if (body.confirm_names !== true) {
        throw fail(400, 'يجب تأكيد أن الأسماء مطابقة لجوازات السفر');
      }

      const email = validateString(body.email, 100);
      if (!EMAIL_RE.test(email)) {
        throw fail(400, 'البريد الإلكتروني غير صحيح');
      }

      const phone = normalizePhone(validateString(body.phone, 24));
      if (!ALGERIA_PHONE_RE.test(phone)) {
        throw fail(400, 'رقم الهاتف يبدأ بـ 05 أو 06 أو 07 ويتكون من 10 أرقام');
      }

      const municipality = validateString(body.municipality, 80);

      // Anti-abus : champ piège rempli par les robots, et plafond de commandes non traitées par téléphone.
      if (body.website) throw fail(400, 'طلب غير صحيح');
      const openForPhone = orders.filter(
        (o) =>
          o.contact.phone_number === phone &&
          ['new', 'option', 'check'].includes(o.status) &&
          Date.now() - Date.parse(o.created) < 86_400_000
      );
      if (openForPhone.length >= 3) {
        throw fail(429, 'لديك 3 طلبات قيد المعالجة، سنتصل بك');
      }

      if (travelers.some((t) => typeof t._raw === 'string' && t._raw.length > 6_500_000)) {
        throw fail(400, 'الملف أكبر من 4 ميغا');
      }

      let priced =
        offer.priced && Date.now() - offer.priced.at < PRICE_CACHE_MS ? offer.priced : null;
      if (!priced) {
        priced = { ...(await repriceOffer(offer)), at: Date.now() };
        offer.priced = priced;
      }

      let markup = markupFor(offer.itineraries, paxCount(offer));
      let price = roundMoney(priced.cost + markup);
      if (roundMoney(body.expected_price) !== price) {
        const err = fail(409, `تغير السعر إلى ${price} دج. راجعه ثم أرسل الطلب من جديد`);
        err.newPrice = price;
        throw err;
      }
      const promo = body.promo ? promoDiscount(body.promo, markup, price) : null;
      if (promo) {
        markup = roundMoney(markup - promo.discount);
        price = roundMoney(price - promo.discount);
      }

      const savedFiles = [];
      try {
        for (const traveler of travelers) {
          if (priced.docRequired || traveler._raw) {
            traveler.scan = savePassportScan(traveler._raw);
            savedFiles.push(traveler.scan);
          }
          delete traveler._raw;
        }
      } catch (err) {
        for (const filename of savedFiles) {
          fs.rmSync(path.join(filesDir, filename), { force: true });
        }
        throw err;
      }

      const rec = {
        id: generateOrderId(),
        created: new Date().toISOString(),
        status: 'new',
        pay: 'cod',
        price,
        markup,
        ...(promo ? { promo } : {}),
        address,
        contact: { email, phone_number: phone, municipality },
        travelers,
        passportExpiringSoon,
        namesConfirmed: new Date().toISOString(),
        flight: {
          flightId: offer.flightId,
          searchId: offer.searchId,
          ref: offer.ref,
          itineraries: offer.itineraries,
        },
        history: [{ action: 'order_created', at: new Date().toISOString(), detail: `${price} DZD` }],
      };

      try {
        orders.unshift(rec);
        saveOrders();
      } catch (err) {
        orders.shift();
        for (const filename of savedFiles) {
          fs.rmSync(path.join(filesDir, filename), { force: true });
        }
        throw err;
      }

      if (cfg.optionOnOrder && !priced.instant && cfg.paymentMethod && cfg.cityId) {
        try {
          await bookOrder(rec, undefined, true, priced);
        } catch (err) {
          rec.note = err.upstreamDetail ? `${err.message} — ${err.upstreamDetail}` : err.message;
          try {
            saveOrders();
          } catch (saveErr) {
            console.error('Failed saving option note for', rec.id, saveErr);
          }
          console.error('Auto-option failed for', rec.id, rec.note);
        }
      }

      offer.orderId = rec.id;

      notifyTelegram(
        `طلب جديد ${rec.id}\n${routeSummary(rec)}\n${rec.price} دج\n${rec.contact.phone_number}\n` +
          (rec.status === 'option'
            ? 'option جاهز'
            : rec.note
              ? 'تحقق: ' + rec.note
              : 'بدون option')
      );

      return {
        id: rec.id,
        price: rec.price,
        option: rec.status === 'option',
        passportExpiringSoon,
      };
    } finally {
      offer.busy = false;
    }
  }

  // Per-visitor in-memory rate limiting.
  const rateBuckets = new Map();
  function ipOf(req) {
    if (cfg.trustProxy) {
      const xff = String(req.headers['x-forwarded-for'] || '');
      const last = xff.split(',').pop().trim();
      if (last) return last;
    }
    return req.socket.remoteAddress || 'unknown';
  }

  function recentHits(key, windowMs) {
    const now = Date.now();
    if (!rateBuckets.has(key) && rateBuckets.size >= 20_000) {
      rateBuckets.delete(rateBuckets.keys().next().value);
    }
    const filtered = (rateBuckets.get(key) || []).filter((ts) => now - ts < windowMs);
    rateBuckets.set(key, filtered);
    return filtered;
  }

  function enforceLimit(key, max, windowMs) {
    const bucket = recentHits(key, windowMs);
    if (bucket.length >= max) {
      throw fail(429, 'محاولات كثيرة، انتظر قليلاً');
    }
    bucket.push(Date.now());
  }

  function isAdmin(req) {
    const authHeader = String(req.headers.authorization || '');
    const match = /^Basic\s+(.+)$/i.exec(authHeader);
    if (!match) return false;
    const provided = Buffer.from(match[1], 'base64').toString('utf8');
    const providedHash = crypto.createHash('sha256').update(provided).digest();
    const expectedHash = crypto
      .createHash('sha256')
      .update(`admin:${cfg.adminPassword}`)
      .digest();
    return crypto.timingSafeEqual(providedHash, expectedHash);
  }

  function readJsonBody(req, maxBytes, idleMs = 30_000, totalMs = 180_000) {
    const declaredLength = Number(req.headers['content-length']);
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      req.resume();
      return Promise.reject(fail(413, 'الطلب كبير جداً'));
    }

    return new Promise((resolve, reject) => {
      let total = 0;
      const chunks = [];
      let aborted = false;

      const stop = () => {
        aborted = true;
        reject(fail(408, 'انقطع الإرسال، أعد المحاولة'));
        setImmediate(() => req.destroy());
      };
      let idle = setTimeout(stop, idleMs);
      const total_ = setTimeout(stop, totalMs);
      const clear = () => {
        clearTimeout(idle);
        clearTimeout(total_);
      };
      req.on('close', clear);
      req.on('end', clear);

      req.on('data', (chunk) => {
        if (aborted) return;
        clearTimeout(idle);
        idle = setTimeout(stop, idleMs);
        total += chunk.length;
        if (total > maxBytes) {
          aborted = true;
          req.resume();
          reject(fail(413, 'الطلب كبير جداً'));
          return;
        }
        chunks.push(chunk);
      });

      req.on('error', (err) => {
        if (!aborted) reject(err);
      });

      req.on('end', () => {
        if (aborted) return;
        try {
          const raw = Buffer.concat(chunks).toString('utf8').trim();
          resolve(raw ? JSON.parse(raw) : {});
        } catch {
          reject(fail(400, 'طلب غير صحيح'));
        }
      });
    });
  }

  // Static file cache in memory (invalidated automatically if file mtime changes).
  const staticCache = new Map();
  function readPublicFile(filename) {
    const fullPath = path.join(publicDir, filename);
    const stat = fs.statSync(fullPath);
    const cached = staticCache.get(filename);
    if (cached && cached.mtimeMs === stat.mtimeMs) {
      return cached;
    }
    const content = fs.readFileSync(fullPath);
    const etag = '"' + crypto.createHash('sha1').update(content).digest('hex').slice(0, 16) + '"';
    const entry = { content, mtimeMs: stat.mtimeMs, etag };
    staticCache.set(filename, entry);
    return entry;
  }

  // Cleanup orphaned and expired passport scan files in a single save().
  function purgeScans() {
    try {
      const referenced = new Set();
      for (const ord of orders) {
        for (const traveler of ord.travelers) {
          if (traveler.scan) referenced.add(traveler.scan);
        }
      }
      visas.purge(cfg.retentionDays);
      visas.fileNames().forEach((name) => referenced.add(name));
      for (const file of fs.readdirSync(filesDir)) {
        if (!referenced.has(file)) {
          fs.rmSync(path.join(filesDir, file), { force: true });
        }
      }

      const maxAgeMs = cfg.retentionDays * 86_400_000;
      let dirty = false;
      for (const ord of orders) {
        if (Date.now() - Date.parse(ord.created) > maxAgeMs && ord.travelers.some((t) => t.scan)) {
          if (deleteScansFiles(ord)) {
            addAudit(ord, 'scans_purged', `older than ${cfg.retentionDays}d`);
            dirty = true;
          }
        }
      }
      if (dirty) saveOrders();
    } catch (err) {
      console.error('Purge error:', err);
    }
  }

  function unpaidToday() {
    const today = todayAlgeria();
    return orders.filter((o) => o.status === 'booked' && o.unpaid && issueDay(o) === today);
  }

  // Rappel chaque heure à partir de VOID_REMINDER_HOUR (20 h par défaut, heure d'Alger) tant qu'un billet du jour reste impayé.
  let lastReminder = '';
  function remindUnpaid() {
    const now = new Date(Date.now() + 3_600_000);
    const slot = now.toISOString().slice(0, 13);
    const list = unpaidToday();
    if (now.getUTCHours() < cfg.voidHour || slot === lastReminder || !list.length) return;
    lastReminder = slot;
    notifyTelegram(
      `⚠️ راجع تطبيق Yalidine الآن. تذاكر غير مدفوعة، آخر أجل للـVoid منتصف الليل:\n` +
        list.map((o) => `${o.id} · ${o.pnr || ''} · ${o.price} دج · ${o.contact.phone_number}`).join('\n')
    );
  }
  const reminderTimer = setInterval(remindUnpaid, 600_000).unref();

  purgeScans();
  const purgeTimer = setInterval(purgeScans, 86_400_000).unref();
  const bucketTimer = setInterval(() => {
    const now = Date.now();
    for (const [key, arr] of rateBuckets) {
      if (!arr.some((ts) => now - ts < 3_600_000)) {
        rateBuckets.delete(key);
      }
    }
  }, 3_600_000).unref();
  const offerTimer = setInterval(pruneOffers, 600_000).unref();

  function sendResponse(res, status, body, contentType = 'application/json; charset=utf-8', extraHeaders = {}) {
    const headers = {
      'Content-Type': contentType,
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
      'Cache-Control': 'no-store',
      ...(cfg.trustProxy ? { 'Strict-Transport-Security': 'max-age=31536000' } : {}),
      ...extraHeaders,
    };
    res.writeHead(status, headers);
    res.end(Buffer.isBuffer(body) || typeof body === 'string' ? body : JSON.stringify(body));
  }

  const activeUploads = new Set();

  // ADMIN_PORT défini : l'administration n'est servie que sur son propre port.
  const handle = (side) => async (req, res) => {
    let isAdminRoute = false;
    try {
      const urlObj = new URL(req.url, 'http://localhost');
      const pathname = urlObj.pathname;
      isAdminRoute = pathname === '/admin' || pathname.startsWith('/api/admin');
      const shared = ['/api/search', '/style.css', '/logo.png', '/airports.js', '/i18n.js', '/visa-admin.js', '/api/visa-config', '/health'].includes(pathname);
      if (side === 'public' && isAdminRoute) return sendResponse(res, 404, { error: 'غير موجود' });
      if (side === 'admin' && !isAdminRoute && !shared) return sendResponse(res, 404, { error: 'غير موجود' });

      if (isAdminRoute) {
        const loginKey = 'login ' + ipOf(req);
        // Verrou vérifié AVANT le contrôle du mot de passe : sinon le bon mot de passe passe malgré le verrou.
        if (req.headers.authorization && recentHits(loginKey, 900_000).length >= 10) {
          return sendResponse(res, 429, { error: 'محاولات كثيرة، انتظر قليلاً' }, undefined, {
            'Retry-After': '900',
          });
        }
        if (!isAdmin(req)) {
          if (req.headers.authorization) {
            const attempts = recentHits(loginKey, 900_000);
            attempts.push(Date.now());
            if (attempts.length >= 5) {
              await sleep(Math.min(3000, (attempts.length - 4) * 500));
            }
          }
          return sendResponse(res, 401, { error: 'غير مصرح' }, undefined, {
            'WWW-Authenticate': 'Basic realm="admin"',
          });
        }
        if (req.method === 'POST' && req.headers['x-admin'] !== '1') {
          return sendResponse(res, 403, { error: 'مرفوض' });
        }
      }

      if (req.method === 'GET') {
        if (pathname === '/health') {
          return sendResponse(res, 200, {
            ok: true,
            bookingConfigured: Boolean(cfg.paymentMethod && cfg.cityId && cfg.immediateProcessing),
          });
        }

        if (pathname === '/api/admin/settings') {
          return sendResponse(res, 200, settings);
        }

        if (pathname === '/api/admin/visas') {
          return sendResponse(res, 200, visas.all());
        }
        if (pathname === '/api/admin/promos') {
          return sendResponse(res, 200, Object.entries(promos).map(([code, p]) => ({ code, ...p, uses: promoUses(code) })));
        }

        if (pathname === '/api/admin/orders') {
          const queryText = String(urlObj.searchParams.get('q') || '').trim().toLowerCase();
          const statusFilter = String(urlObj.searchParams.get('status') || '').trim();
          const hasOpenRequests = urlObj.searchParams.get('open_requests') === '1';

          let filtered = orders;
          // Filtre par date de commande (heure d'Algérie, UTC+1).
          const from = urlObj.searchParams.get('from') || '';
          const to = urlObj.searchParams.get('to') || '';
          if (from || to) {
            filtered = filtered.filter((ord) => {
              const day = new Date(Date.parse(ord.created) + 3_600_000).toISOString().slice(0, 10);
              return (!from || day >= from) && (!to || day <= to);
            });
          }
          if (urlObj.searchParams.get('unpaid') === '1') {
            filtered = filtered.filter((ord) => ord.status === 'booked' && ord.unpaid);
          }
          if (statusFilter) {
            filtered = filtered.filter((ord) => ord.status === statusFilter);
          }
          if (hasOpenRequests) {
            filtered = filtered.filter((ord) => (ord.requests || []).some((r) => !r.done));
          }
          if (queryText) {
            filtered = filtered.filter((ord) => {
              const haystack = [
                ord.id,
                ord.pnr,
                ord.volzId,
                ord.contact?.phone_number,
                ord.contact?.email,
                ord.contact?.municipality,
                ...(ord.travelers || []).map((t) => `${t.first_name} ${t.last_name} ${t.number}`),
              ]
                .filter(Boolean)
                .join(' ')
                .toLowerCase();
              return haystack.includes(queryText);
            });
          }

          const limit = parseIntInRange(urlObj.searchParams.get('limit'), 1, 500, 100);
          const offset = parseIntInRange(urlObj.searchParams.get('offset'), 0, 1_000_000, 0);
          const page = filtered.slice(offset, offset + limit);

          const today = todayAlgeria();
          const view = page.map((ord) =>
            ord.status === 'booked' ? { ...ord, canVoid: issueDay(ord) === today } : ord
          );

          return sendResponse(res, 200, view, undefined, {
            'X-Total-Count': String(filtered.length),
            'X-Unpaid-Today': String(unpaidToday().length),
            'X-Void-Hour': String(cfg.voidHour),
          });
        }

        const fileMatch = /^\/api\/admin\/file\/([0-9a-f-]+\.(jpeg|png|pdf))$/.exec(pathname);
        if (fileMatch) {
          const filePath = path.join(filesDir, fileMatch[1]);
          let content;
          try {
            content = await fs.promises.readFile(filePath);
          } catch (err) {
            if (err && err.code === 'ENOENT') throw fail(404, 'الملف غير موجود');
            throw err;
          }
          return sendResponse(res, 200, content, MIME_TYPES[fileMatch[2]], {
            'Content-Security-Policy': "default-src 'none'; sandbox",
            'Content-Disposition': 'inline',
          });
        }

        const publicFile = PUBLIC_FILES[pathname];
        if (publicFile) {
          const ext = publicFile.split('.').pop();
          const isHtml = ext === 'html';
          const asset = readPublicFile(publicFile);

          if (!isHtml && req.headers['if-none-match'] === asset.etag) {
            res.writeHead(304, { ETag: asset.etag });
            return res.end();
          }

          return sendResponse(
            res,
            200,
            asset.content,
            MIME_TYPES[ext],
            isHtml
              ? { 'Content-Security-Policy': CSP_HTML }
              : {
                  'Cache-Control': 'public, max-age=3600',
                  ETag: asset.etag,
                }
          );
        }
      }

      if (req.method === 'POST') {
        if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) {
          throw fail(415, 'JSON فقط');
        }
        if (VISITOR_LIMITS[pathname]) {
          enforceLimit(`${pathname} ${ipOf(req)}`, ...VISITOR_LIMITS[pathname]);
        }

        const isOrder = pathname === '/api/order' || pathname === '/api/visa';
        const isScanUpload = pathname === '/api/admin/upload-scan' || pathname === '/api/admin/visa-upload';
        // Les photos sont réduites côté client (max 2000 px) ; seuls les PDF restent lourds (4 Mo, ~5,33 Mo en base64).
        // 40 Mo couvrent 9 voyageurs avec des scans normaux. 100 Mo permettaient de saturer la mémoire du serveur.
        const maxBodySize = isOrder ? 40_000_000 : isScanUpload ? 7_000_000 : 100_000;

        let body;
        if (isOrder) {
          const ip = ipOf(req);
          if (activeUploads.size >= 3 || activeUploads.has(ip)) {
            throw fail(429, 'طلبات كثيرة، أعد المحاولة بعد دقيقة');
          }
          activeUploads.add(ip);
          try {
            body = await readJsonBody(req, maxBodySize);
          } finally {
            activeUploads.delete(ip);
          }
        } else {
          body = await readJsonBody(req, maxBodySize);
        }

        if (!body || typeof body !== 'object' || Array.isArray(body)) {
          throw fail(400, 'طلب غير صحيح');
        }

        if (pathname === '/api/search') {
          return sendResponse(res, 200, await searchFlights(body));
        }

        if (pathname === '/api/calendar') {
          const type = body.type === 'RT' ? 'RT' : 'OW';
          const leg = body.legs?.[0] || {};
          const dest = {
            origin: validateAirportCode(leg.from),
            destination: validateAirportCode(leg.to),
            departure_date: validateDate(leg.date),
            ...(type === 'RT' ? { return_date: validateDate(body.ret) } : {}),
          };
          // Cache 30 min : le quota Volz du calendrier est très faible.
          const key = JSON.stringify([type, dest]);
          let hit = calendarCache.get(key);
          if (!hit || Date.now() - hit.at > 1_800_000) {
            const { json } = await volz.calendar({ trip_type: type, destinations: [dest], cabin: 'ECONOMY', page: 1, per_page: 31 });
            hit = { at: Date.now(), items: Array.isArray(json.data) ? json.data : [] };
            if (calendarCache.size >= 200) calendarCache.clear();
            calendarCache.set(key, hit);
          }
          // Prix de vente uniquement (1 adulte) : le coût n'est jamais envoyé au client.
          const days = hit.items.flatMap((it) => {
            const date = String(it.departure_date || it.date || '').slice(0, 10);
            const cost = Number(it.price?.grandTotal ?? it.price?.total);
            if (!date || !(cost > 0) || it.price?.currency !== 'DZD') return [];
            const carrier = String(it.carrier || it.airline || '');
            const code = settings.airlines[carrier] ? carrier : Object.keys(settings.airlines).find((c) => settings.airlines[c] === carrier);
            const margin = Number(settings.air[code] ?? settings.def);
            return [{ date, ret: String(it.return_date || '').slice(0, 10), price: roundMoney(cost + margin) }];
          });
          return sendResponse(res, 200, days);
        }

        if (pathname === '/api/price') {
          const offer = getOffer(body.key);
          const fresh =
            !body.refresh && offer.priced && Date.now() - offer.priced.at < PRICE_CACHE_MS;
          const priced = fresh ? offer.priced : { ...(await repriceOffer(offer)), at: Date.now() };
          offer.priced = priced;
          return sendResponse(res, 200, {
            price: roundMoney(priced.cost + markupFor(offer.itineraries, paxCount(offer))),
            docRequired: priced.docRequired,
            adults: offer.adults,
            children: offer.children,
            infants: offer.infants,
          });
        }

        if (pathname === '/api/visa-track') {
          return sendResponse(res, 200, visas.track(body));
        }
        if (pathname === '/api/visa-file') {
          return sendResponse(res, 200, visas.download(body));
        }
        if (pathname === '/api/admin/visa-type') {
          return sendResponse(res, 200, visas.setType(body));
        }
        if (pathname === '/api/admin/visa-upload') {
          return sendResponse(res, 200, visas.upload(body));
        }
        if (pathname === '/api/visa-config') {
          return sendResponse(res, 200, visas.config());
        }
        if (pathname === '/api/admin/visa-config') {
          return sendResponse(res, 200, visas.setConfig(body));
        }
        if (pathname === '/api/visa') {
          return sendResponse(res, 200, visas.submit(body));
        }
        if (pathname === '/api/admin/visas') {
          return sendResponse(res, 200, visas.setStatus(body));
        }

        if (pathname === '/api/promo') {
          const offer = getOffer(body.key);
          if (!offer.priced) throw fail(409, 'أعد اختيار الرحلة');
          const markup = markupFor(offer.itineraries, paxCount(offer));
          return sendResponse(res, 200, promoDiscount(body.code, markup, roundMoney(offer.priced.cost + markup)));
        }

        if (pathname === '/api/order') {
          const acceptedKey = `order-ok ${ipOf(req)}`;
          if (recentHits(acceptedKey, 3_600_000).length >= 10) {
            throw fail(429, 'محاولات كثيرة، انتظر قليلاً');
          }
          const result = await createOrder(body);
          recentHits(acceptedKey, 3_600_000).push(Date.now());
          return sendResponse(res, 200, result);
        }

        if (pathname === '/api/track') {
          const rec = findCustomerOrder(body);
          return sendResponse(res, 200, {
            id: rec.id,
            status: PUBLIC_STATUS[rec.status] || 'received',
            price: rec.price,
            ...(rec.originalPrice && rec.originalPrice !== rec.price
              ? { originalPrice: rec.originalPrice }
              : {}),
            created: rec.created,
            itineraries: rec.flight.itineraries.map((itin) =>
              itin.map((seg) => ({
                from: seg.from,
                to: seg.to,
                dep: seg.dep,
                arr: seg.arr,
                flight: seg.flight,
                carrier: seg.carrier,
              }))
            ),
            requests: (rec.requests || []).map((r) => ({
              type: r.type,
              note: r.note || '',
              at: r.at,
              done: !!r.done,
              quote: r.quote || null,
              accepted: r.accepted || null,
              settled: r.settled ? { at: r.settled.at, method: r.settled.method } : null,
              rejected: r.rejected || null,
            })),
          });
        }

        if (pathname === '/api/request') {
          const rec = findCustomerOrder(body);
          if (!['change', 'cancel', 'refund', 'other'].includes(body.type)) {
            throw fail(400, 'نوع الطلب غير صحيح');
          }
          const note = String(body.note || '').trim().slice(0, 500);
          if (body.type === 'other' && !note) {
            throw fail(400, 'اكتب ملاحظتك');
          }
          rec.requests = rec.requests || [];
          if (rec.requests.filter((r) => !r.done).length >= 5) {
            throw fail(429, 'لديك طلبات مفتوحة كثيرة، سنتصل بك');
          }
          rec.requests.push({
            type: body.type,
            note,
            at: new Date().toISOString(),
            done: false,
          });
          addAudit(rec, 'customer_request', body.type);
          saveOrders();

          notifyTelegram(
            `طلب ${REQUEST_LABELS[body.type]} للطلب ${rec.id}\n${routeSummary(rec)}\n${rec.contact.phone_number}` +
              (note ? `\n${note}` : '')
          );
          return sendResponse(res, 200, { ok: true });
        }

        // Réponse du client (accord ou refus) au devis fixé par l'agence.
        if (pathname === '/api/request-answer') {
          const rec = findCustomerOrder(body);
          const item = Number.isInteger(body.i) && body.i >= 0 ? rec.requests?.[body.i] : undefined;
          if (!item || item.done || !item.quote || item.accepted) {
            throw fail(409, 'لا يوجد عرض ينتظر موافقتك');
          }
          if (body.quote_at !== item.quote.at) {
            throw fail(409, 'تغير العرض، حدّث الصفحة وراجعه');
          }
          if (typeof body.accept !== 'boolean') throw fail(400, 'طلب غير صحيح');
          if (body.accept) {
            item.accepted = new Date().toISOString();
          } else {
            item.done = true;
            item.rejected = 'رفض الزبون العرض';
          }
          const verdict = body.accept ? 'quote_accepted' : 'quote_declined';
          addAudit(rec, verdict, `#${body.i} ${item.type} ${item.quote.amount} DZD`);
          saveOrders();
          notifyTelegram(`${body.accept ? 'وافق' : 'رفض'} الزبون على عرض ${REQUEST_LABELS[item.type]} للطلب ${rec.id}`);
          return sendResponse(res, 200, { ok: true });
        }

        if (pathname === '/api/admin/upload-scan') {
          const rec = orders.find((x) => x.id === body.id);
          if (!rec) throw fail(404, 'الطلب غير موجود');
          if (['booked', 'cancelled', 'booking'].includes(rec.status)) {
            throw fail(409, 'لا يمكن تعديل صور الجواز في هذه الحالة');
          }
          const idx = body.i;
          if (!Number.isInteger(idx) || idx < 0 || idx >= rec.travelers.length) {
            throw fail(400, 'رقم المسافر غير صحيح');
          }
          const filename = savePassportScan(body.scan);
          const traveler = rec.travelers[idx];
          const prevScan = traveler.scan;
          traveler.scan = filename;
          delete traveler.media_uuid;
          addAudit(rec, 'scan_uploaded', `traveler #${idx + 1}`);
          try {
            saveOrders();
          } catch (err) {
            traveler.scan = prevScan;
            fs.rmSync(path.join(filesDir, filename), { force: true });
            throw err;
          }
          if (prevScan) {
            fs.rmSync(path.join(filesDir, prevScan), { force: true });
          }
          return sendResponse(res, 200, { ok: true, scan: filename });
        }

        if (pathname === '/api/admin/calendar') {
          const type = ['OW', 'RT', 'MC'].includes(body.trip_type) ? body.trip_type : 'OW';
          const rawDests = Array.isArray(body.destinations) ? body.destinations : [];
          const destinations = rawDests.slice(0, type === 'MC' ? 4 : 1).map((dest) => ({
            origin: validateAirportCode(dest?.origin),
            destination: validateAirportCode(dest?.destination),
            departure_date: validateDate(dest?.departure_date),
            ...(type === 'RT' ? { return_date: validateDate(dest?.return_date) } : {}),
          }));
          if (!destinations.length) throw fail(400, 'لا توجد وجهة');

          const result = await volz.calendar({
            trip_type: type,
            destinations,
            cabin: 'ECONOMY',
            page: parseIntInRange(body.page, 1, 100, 1),
            per_page: parseIntInRange(body.per_page, 1, 50, 20),
          });
          return sendResponse(res, 200, result.json);
        }

        if (pathname === '/api/admin/promos') {
          const code = String(body.code || '').trim().toUpperCase();
          if (!/^[A-Z0-9]{3,20}$/.test(code)) throw fail(400, 'الكود من 3 إلى 20 حرفاً لاتينياً أو رقماً');
          if (body.toggle === true) {
            if (!Object.hasOwn(promos, code)) throw fail(404, 'الكود غير موجود');
            promos[code].active = !promos[code].active;
          } else {
            const type = body.type === 'percent' ? 'percent' : 'fixed';
            const value = Number(body.value);
            const maxUses = Math.floor(Number(body.maxUses));
            if (!(value > 0) || value > (type === 'percent' ? 100 : 500000)) throw fail(400, 'قيمة التخفيض غير صالحة');
            if (!(maxUses >= 1)) throw fail(400, 'حدد عدد الاستعمالات');
            const expires = body.expires ? validateDate(body.expires) : '';
            promos[code] = { type, value, maxUses, expires, active: true };
          }
          savePromos();
          return sendResponse(res, 200, { ok: true });
        }

        if (pathname === '/api/admin/settings') {
          const num = (v) => {
            const n = Number(v);
            if (!Number.isFinite(n) || n < 0 || n > 500000) throw fail(400, 'الهامش رقم بين 0 و 500000');
            return Math.round(n);
          };
          const air = {};
          for (const [code, v] of Object.entries(body.air || {})) {
            if (v === null || v === '') continue;
            const key = String(code).toUpperCase();
            if (!/^[A-Z0-9]{2}$/.test(key)) throw fail(400, 'رمز الشركة من حرفين: ' + code);
            air[key] = num(v);
          }
          if (Object.keys(air).length > 100) throw fail(400, 'عدد الشركات كبير');
          const names = { ...settings.airlines };
          for (const [code, nm] of Object.entries(body.names || {})) {
            const key = String(code).toUpperCase();
            if (/^[A-Z0-9]{2}$/.test(key) && typeof nm === 'string' && nm.trim()) {
              names[key] = nm.trim().slice(0, 60);
            }
          }
          settings = { def: num(body.def), air, airlines: names, infants: body.infants === true };
          saveSettings();
          return sendResponse(res, 200, settings);
        }

        if (pathname === '/api/admin/action') {
          const rec = orders.find((x) => x.id === body.id);
          if (!rec) throw fail(404, 'الطلب غير موجود');

          if (body.action === 'paid' && rec.status === 'new') {
            rec.status = 'paid';
            rec.paidAt = new Date().toISOString();
            addAudit(rec, 'marked_paid', 'new → paid');
            saveOrders();
          } else if (body.action === 'paid' && rec.status === 'option') {
            rec.status = 'option_paid';
            rec.paidAt = new Date().toISOString();
            addAudit(rec, 'marked_paid', 'option → option_paid');
            saveOrders();
          } else if (body.action === 'reset' && rec.status === 'check') {
            rec.status = isPaid(rec) ? 'paid' : 'new';
            rec.note = undefined;
            addAudit(rec, 'reset_from_check', `check → ${rec.status}`);
            saveOrders();
          } else if (body.action === 'option') {
            await bookOrder(rec, body.accept, true);
          } else if (body.action === 'record_pnr' && rec.status === 'check') {
            // La réservation existe bien chez Volz : on l'enregistre à la main.
            const pnr = String(body.pnr || '').trim().toUpperCase();
            if (!/^[A-Z0-9]{5,8}$/.test(pnr) || typeof body.issued !== 'boolean') {
              throw fail(400, 'أدخل PNR صحيحاً');
            }
            const attempt = [...(rec.history || [])].reverse().find((h) => h.action === 'booking_unknown');
            rec.pnr = pnr;
            rec.note = undefined;
            rec.status = body.issued ? 'booked' : isPaid(rec) ? 'option_paid' : 'option';
            if (body.issued) {
              rec.issuedAt = attempt?.at || new Date().toISOString();
              rec.unpaid = !isPaid(rec);
            }
            addAudit(rec, 'pnr_recorded', `${pnr} → ${rec.status}`);
            saveOrders();
            if (body.issued) removeScans(rec);
          } else if (body.action === 'collected' && rec.status === 'booked' && rec.unpaid) {
            rec.unpaid = false;
            rec.paidAt = new Date().toISOString();
            addAudit(rec, 'payment_collected');
            saveOrders();
          } else if (body.action === 'issued' && ['option', 'option_paid'].includes(rec.status)) {
            if (body.confirm !== true) throw fail(400, 'يجب تأكيد إصدار التذكرة في Volz أولاً');
            if (rec.status === 'option' && body.phone_confirmed !== true) {
              throw fail(400, 'أكد الاتصال بالزبون أولاً');
            }
            addAudit(rec, 'ticket_issued_manual', `${rec.status} → booked`);
            rec.status = 'booked';
            rec.issuedAt = new Date().toISOString();
            rec.unpaid = !isPaid(rec);
            removeScans(rec);
          } else if (body.action === 'void' && rec.status === 'booked') {
            if (issueDay(rec) !== todayAlgeria()) {
              throw fail(409, 'انتهى أجل الـVoid (منتصف ليل يوم الإصدار). استعمل مسار الاسترجاع');
            }
            const reason = String(body.reason || '').trim().slice(0, 300);
            if (body.confirm !== true || !reason) throw fail(400, 'نفّذ الـVoid في Volz أولاً واذكر السبب');
            rec.status = 'cancelled';
            rec.voided = { at: new Date().toISOString(), reason };
            rec.unpaid = false;
            for (const item of rec.requests || []) {
              if (!item.done) Object.assign(item, { done: true, rejected: 'أُلغيت التذكرة (Void)' });
            }
            addAudit(rec, 'ticket_voided', reason);
            saveOrders();
          } else if (
            body.action === 'cancel' &&
            ['new', 'paid', 'option', 'option_paid', 'check'].includes(rec.status)
          ) {
            const prev = rec.status;
            rec.status = 'cancelled';
            addAudit(rec, 'cancelled', `${prev} → cancelled`);
            if (rec.pnr || rec.volzId) {
              rec.holdToCancel = true;
              addAudit(rec, 'volz_hold_pending_cancel', 'ألغِ الـoption يدوياً في لوحة Volz');
              notifyTelegram(`⚠️ ألغِ الـoption في لوحة Volz للطلب ${rec.id} (PNR: ${rec.pnr || rec.volzId})`);
            }
            removeScans(rec);
          } else if (body.action === 'hold_cancelled' && rec.holdToCancel) {
            rec.holdToCancel = false;
            addAudit(rec, 'volz_hold_cancelled_manual', 'تأكيد المدير');
            saveOrders();
          } else if (['request_done', 'quote', 'settle', 'reject'].includes(body.action)) {
            const idx = body.i;
            if (
              !Array.isArray(rec.requests) ||
              !Number.isInteger(idx) ||
              idx < 0 ||
              idx >= rec.requests.length
            ) {
              throw fail(400, 'رقم الطلب الفرعي غير صحيح');
            }
            const item = rec.requests[idx];
            const priced = item.type !== 'other';
            const amount = item.quote?.amount;
            const now = new Date().toISOString();
            if (item.done) throw fail(409, 'هذا الطلب مغلق');

            if (body.action === 'quote') {
              const value = body.amount;
              const terms = String(body.terms || '').trim().slice(0, 1000);
              if (!priced || item.settled) throw fail(409, 'إجراء غير ممكن');
              if (!Number.isInteger(value) || value < 0 || value > 10_000_000 || !terms) {
                throw fail(400, 'أدخل مبلغاً صحيحاً وشروط العملية');
              }
              item.quote = { amount: value, terms, at: now };
              delete item.accepted; // Un nouveau devis exige un nouvel accord.
              addAudit(rec, 'quote_set', `#${idx} ${value} DZD`);
            } else if (body.action === 'settle') {
              const method = String(body.method || '').trim().slice(0, 100);
              if (!item.accepted || item.settled || !amount) throw fail(409, 'يجب موافقة الزبون أولاً');
              if (!method) throw fail(400, 'اذكر طريقة الدفع');
              item.settled = { at: now, method };
              addAudit(rec, item.type === 'change' ? 'fee_received' : 'refund_paid', `#${idx} ${amount} DZD — ${method}`);
            } else if (body.action === 'reject') {
              const reason = String(body.reason || '').trim().slice(0, 300);
              if (item.settled) throw fail(409, 'تم تسجيل الدفع، لا يمكن الرفض');
              if (!reason) throw fail(400, 'اذكر سبب الرفض');
              item.done = true;
              item.rejected = reason;
              addAudit(rec, 'request_rejected', `#${idx} ${reason}`);
            } else {
              if (priced && (!item.accepted || (amount > 0 && !item.settled))) {
                throw fail(409, 'لا يغلق الطلب قبل موافقة الزبون وتسجيل الدفع');
              }
              if (rec.status === 'booking') throw fail(409, 'الحجز جارٍ، انتظر');
              item.done = true;
              addAudit(rec, 'request_done', `#${idx} ${item.type}`);
              if (item.type === 'cancel' || item.type === 'refund') {
                addAudit(rec, 'cancelled', `${rec.status} → cancelled`);
                rec.status = 'cancelled';
                rec.holdToCancel = false;
                deleteScansFiles(rec);
              }
            }
            saveOrders();
          } else if (body.action === 'book') {
            await bookOrder(rec, body.accept, false, undefined, body.phone_confirmed);
          } else {
            throw fail(409, 'إجراء غير ممكن');
          }
          return sendResponse(res, 200, { ok: true });
        }
      }

      return sendResponse(res, 404, { error: 'غير موجود' });
    } catch (err) {
      if (!err.status) console.error('Unhandled request error:', err);
      const payload = {
        error: err.status ? err.message : 'خطأ في الخادم',
        ...(err.newCost !== undefined ? { newCost: err.newCost } : {}),
        ...(err.newPrice !== undefined ? { newPrice: err.newPrice } : {}),
        ...(err.retryAfterSec !== undefined ? { retryAfterSec: err.retryAfterSec } : {}),
        ...(err.uploadedCount !== undefined ? { uploadedCount: err.uploadedCount } : {}),
        ...(err.remainingUploads !== undefined ? { remainingUploads: err.remainingUploads } : {}),
        ...(isAdminRoute && err.upstreamDetail ? { detail: err.upstreamDetail } : {}),
      };
      const extraHeaders =
        err.status === 429 && err.retryAfterSec ? { 'Retry-After': String(err.retryAfterSec) } : {};
      return sendResponse(res, err.status || 500, payload, undefined, extraHeaders);
    }
  };

  const server = http.createServer(handle(cfg.adminPort ? 'public' : 'all'));
  const adminServer = cfg.adminPort ? http.createServer(handle('admin')) : null;
  for (const s of [server, adminServer].filter(Boolean)) {
    s.requestTimeout = 240_000;
    s.headersTimeout = 20_000;
  }

  return {
    server,
    adminServer,
    cfg,
    getOrders: () => orders,
    getInFlightBookings: () => inFlightBookings,
    closeTimers: () => {
      clearInterval(purgeTimer);
      clearInterval(bucketTimer);
      clearInterval(offerTimer);
      clearInterval(reminderTimer);
      clearInterval(backupTimer);
    },
  };
}

if (require.main === module) {
  process.on('unhandledRejection', (err) => console.error('unhandledRejection:', err));

  let app;
  try {
    app = createApp(process.env);
  } catch (err) {
    console.error('Startup error:', err.message);
    process.exit(1);
  }

  let shuttingDown = false;
  function gracefulShutdown(signal) {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`Received ${signal}, shutting down gracefully...`);
    app.closeTimers();
    app.adminServer?.close();
    app.server.close(() => {
      const deadline = Date.now() + 30_000;
      const waitBookings = () => {
        if (app.getInFlightBookings() === 0 || Date.now() >= deadline) {
          process.exit(0);
          return;
        }
        setTimeout(waitBookings, 250);
      };
      waitBookings();
    });
    setTimeout(() => process.exit(1), 35_000).unref();
  }

  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));

  // L'administration reste locale (accès par VPN ou tunnel SSH).
  app.adminServer?.listen(app.cfg.adminPort, '127.0.0.1', () => {
    console.log(`Admin: http://127.0.0.1:${app.cfg.adminPort}/admin`);
  });

  app.server.listen(app.cfg.port, app.cfg.host, () => {
    console.log(`http://${app.cfg.host}:${app.cfg.port} → ${app.cfg.baseUrl}`);
  });
}

module.exports = {
  createApp,
  normalizePhone,
  normalizeName,
  ageOnDate,
  addMonths,
  extractCalendarDate,
  parseConfig,
};
