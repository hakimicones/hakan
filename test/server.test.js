// Server unit & HTTP integration tests (offline, uses a fake Volz client).
// Run with: node test/server.test.js

'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createApp, normalizePhone, normalizeName, ageOnDate, addMonths, parseConfig } = require('../server');

// 1. Unit tests: parseConfig validation
{
  const validEnv = {
    VOLZ_PARTNER_ID: 'PID',
    VOLZ_SECRET: 'SEC',
    ADMIN_PASSWORD: 'super-secret-password',
  };
  assert.doesNotThrow(() => parseConfig(validEnv));
  assert.throws(() => parseConfig({ ...validEnv, MARKUP_DZD: '500 DA' }), /MARKUP_DZD/);
  assert.throws(() => parseConfig({ ...validEnv, MARKUP_DZD: '-10' }), /MARKUP_DZD/);
  assert.throws(() => parseConfig({ ...validEnv, SCAN_RETENTION_DAYS: '0' }), /SCAN_RETENTION_DAYS/);
  assert.throws(() => parseConfig({ ...validEnv, SCAN_RETENTION_DAYS: 'abc' }), /SCAN_RETENTION_DAYS/);
  assert.throws(() => parseConfig({ ...validEnv, VOLZ_BASE_URL: 'ftp://bad.example' }), /VOLZ_BASE_URL/);
  assert.throws(() => parseConfig({ ...validEnv, ADMIN_PASSWORD: 'short' }), /10 characters/);
}

// 2. Unit tests: phone and name normalization
{
  assert.strictEqual(normalizePhone('0550 12 34 56'), '+213550123456');
  assert.strictEqual(normalizePhone('0550-12.34.56'), '+213550123456');
  assert.strictEqual(normalizePhone('00213550123456'), '+213550123456');
  assert.strictEqual(normalizePhone('213550123456'), '+213550123456');
  assert.strictEqual(normalizePhone('+213 0550 12 34 56'), '+213550123456');
  assert.strictEqual(normalizePhone('+213(0)550123456'), '+213550123456');
  assert.strictEqual(normalizePhone('٠٥٥٠١٢٣٤٥٦'), '+213550123456');
  assert.strictEqual(normalizeName('  Karim   Ben   Ali  '), 'Karim Ben Ali');
}

// 3. Unit tests: timezone-safe age & end-of-month addMonths
{
  // Must read local calendar date (2027-03-01), not UTC-shifted (2027-02-28).
  assert.strictEqual(ageOnDate('2025-03-01', '2027-03-01T00:30:00+01:00'), 2);
  assert.strictEqual(ageOnDate('2025-03-02', '2027-03-01T00:30:00+01:00'), 1);
  assert.strictEqual(ageOnDate('2015-03-01', '2027-03-01T00:15:00+01:00'), 12);
  assert.strictEqual(addMonths('2027-08-31', 6), '2028-02-29'); // leap year
  assert.strictEqual(addMonths('2026-08-31', 6), '2027-02-28'); // non-leap year
  assert.strictEqual(addMonths('2027-01-15', 6), '2027-07-15');
}

// 4. Integration tests against real HTTP server with fake Volz client
async function runIntegration() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hakan-test-'));
  let mockCurrency = 'DZD';
  let mockCost = 40000;
  let mockSearchId = 'SEARCH-1';
  let mockIncludeMalformed = false;
  let mockDocRequired = false;
  let uploadSlots = 3;
  let uploadCalls = 0;
  let lastBookPayload = null;

  const tinyPngDataUrl =
    'data:image/png;base64,' +
    Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex').toString('base64');

  const fakeVolz = {
    availability: async () => ({
      ref: 'REF-SEARCH',
      json: {
        ...(mockSearchId ? { uuid: mockSearchId } : {}),
        dictionaries: { carriers: { AH: 'Air Algerie' } },
        data: [
          ...(mockIncludeMalformed
            ? [{ id: 999, price: { grandTotal: '30000', currency: 'DZD' }, itineraries: [{ segments: [{}] }] }]
            : []),
          {
            id: 101,
            price: { grandTotal: String(mockCost), currency: mockCurrency },
            itineraries: [
              {
                segments: [
                  {
                    departure: { iataCode: 'ALG', at: '2027-06-10T08:00:00+01:00' },
                    arrival: { iataCode: 'IST', at: '2027-06-10T13:00:00+03:00' },
                    carrierCode: 'AH',
                    flightNumber: '3010',
                  },
                ],
              },
            ],
          },
        ],
      },
    }),
    price: async () => ({
      ref: 'REF-PRICE',
      json: {
        flight_key: 'FK-101',
        data: {
          flightOffers: [
            {
              price: { grandTotal: String(mockCost), currency: mockCurrency },
              documentMediaRequired: mockDocRequired,
              instantTicketingRequired: false,
              lastTicketingDate: '2027-06-01T23:59:00Z',
            },
          ],
        },
      },
    }),
    uploadDocument: async () => {
      uploadCalls += 1;
      uploadSlots = Math.max(0, uploadSlots - 1);
      return { json: { uuid: `MEDIA-${uploadCalls}` }, ref: 'REF-UP' };
    },
    book: async (payload) => {
      lastBookPayload = payload;
      return { json: { id: 'VOLZ-999', pnr: 'ABC123' }, ref: 'REF-BOOK' };
    },
    calendar: async () => ({
      json: { data: [{ departure_date: '2027-06-10', price: { grandTotal: '35000', currency: 'DZD' } }] },
      ref: 'REF-CAL',
    }),
    canBook: () => {},
    canUpload: () => {},
    uploadSlotsLeft: () => uploadSlots,
    uploadRetryAfterSec: () => (uploadSlots > 0 ? 0 : 45),
    canUploadCount: (n) => {
      if (n > uploadSlots) throw Object.assign(new Error('429'), { status: 429 });
    },
  };

  const app = createApp(
    {
      VOLZ_PARTNER_ID: 'PID',
      VOLZ_SECRET: 'SEC',
      ADMIN_PASSWORD: 'test-admin-password',
      MARKUP_DZD: '2000',
      VOLZ_PAYMENT_METHOD: 'WALLET',
      VOLZ_IMMEDIATE_PROCESSING: 'true',
      VOLZ_CITY_ID: '16',
      OPTION_ON_ORDER: '0',
      DATA_DIR: tmpDir,
      PORT: '0',
      HOST: '127.0.0.1',
    },
    { volzClient: fakeVolz }
  );

  await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${app.server.address().port}`;
  const adminAuth = 'Basic ' + Buffer.from('admin:test-admin-password').toString('base64');
  const adminAuthLower = 'basic ' + Buffer.from('admin:test-admin-password').toString('base64');

  try {
    // Health check
    const healthRes = await fetch(baseUrl + '/health');
    assert.strictEqual(healthRes.status, 200);
    assert.deepStrictEqual(await healthRes.json(), { ok: true, bookingConfigured: true });

    // Public pages & ETag caching
    const homeRes = await fetch(baseUrl + '/');
    assert.strictEqual(homeRes.status, 200);
    const cssRes = await fetch(baseUrl + '/style.css');
    assert.strictEqual(cssRes.status, 200);
    const etag = cssRes.headers.get('etag');
    assert.ok(etag);
    const css304 = await fetch(baseUrl + '/style.css', { headers: { 'If-None-Match': etag } });
    assert.strictEqual(css304.status, 304);

    // Admin auth (401 without, 200 with lowercase 'basic ')
    assert.strictEqual((await fetch(baseUrl + '/admin')).status, 401);
    assert.strictEqual((await fetch(baseUrl + '/admin', { headers: { Authorization: adminAuthLower } })).status, 200);

    // Missing searchId returns 502 instead of silently returning broken offers
    mockSearchId = '';
    const noSidRes = await fetch(baseUrl + '/api/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'OW', adults: 1, legs: [{ from: 'ALG', to: 'IST', date: '2027-06-10' }] }),
    });
    assert.strictEqual(noSidRes.status, 502);
    mockSearchId = 'SEARCH-1';

    // Strict adults validation
    const badPaxRes = await fetch(baseUrl + '/api/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'OW', adults: 99, legs: [{ from: 'ALG', to: 'IST', date: '2027-06-10' }] }),
    });
    assert.strictEqual(badPaxRes.status, 400);

    // Non-DZD currency returns 502 instead of silently showing empty results
    mockCurrency = 'EUR';
    const eurSearch = await fetch(baseUrl + '/api/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'OW', adults: 1, legs: [{ from: 'ALG', to: 'IST', date: '2027-06-10' }] }),
    });
    assert.strictEqual(eurSearch.status, 502);

    // Normal search skips malformed segments cleanly
    mockCurrency = 'DZD';
    mockIncludeMalformed = true;
    const searchRes = await fetch(baseUrl + '/api/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'OW', adults: 1, legs: [{ from: 'ALG', to: 'IST', date: '2027-06-10' }] }),
    });
    assert.strictEqual(searchRes.status, 200);
    const flights = await searchRes.json();
    assert.strictEqual(flights.length, 1);
    assert.strictEqual(flights[0].price, 42000);
    mockIncludeMalformed = false;

    const priceRes = await fetch(baseUrl + '/api/price', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key: flights[0].key }),
    });
    assert.strictEqual(priceRes.status, 200);
    const priceInfo = await priceRes.json();
    assert.strictEqual(priceInfo.price, 42000);

    // Marge par compagnie : AH à 5000 au lieu de 2000 (marge générale)
    const setRes = await fetch(baseUrl + '/api/admin/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Admin': '1', Authorization: adminAuth },
      body: JSON.stringify({ def: 2000, air: { AH: 5000 } }),
    });
    assert.strictEqual(setRes.status, 200);
    const search2 = await (await fetch(baseUrl + '/api/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'OW', adults: 1, legs: [{ from: 'ALG', to: 'IST', date: '2027-06-10' }] }),
    })).json();
    assert.strictEqual(search2[0].price, 45000);
    const price2 = await (await fetch(baseUrl + '/api/price', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key: search2[0].key }),
    })).json();
    assert.strictEqual(price2.price, 45000);
    // Marge par voyageur : 2 adultes + 1 enfant = 3 x 5000 (AH) en plus du coût
    const search3 = await (await fetch(baseUrl + '/api/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'OW', adults: 2, children: 1, legs: [{ from: 'ALG', to: 'IST', date: '2027-06-10' }] }),
    })).json();
    assert.strictEqual(search3[0].price, 40000 + 3 * 5000);
    // Bébé : non compté par défaut
    const search4 = await (await fetch(baseUrl + '/api/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'OW', adults: 1, infants: 1, legs: [{ from: 'ALG', to: 'IST', date: '2027-06-10' }] }),
    })).json();
    assert.strictEqual(search4[0].price, 40000 + 5000);
    const badSet = await fetch(baseUrl + '/api/admin/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Admin': '1', Authorization: adminAuth },
      body: JSON.stringify({ def: -5, air: {} }),
    });
    assert.strictEqual(badSet.status, 400);
    // Remise de la marge à l'état initial pour la suite des tests
    await fetch(baseUrl + '/api/admin/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Admin': '1', Authorization: adminAuth },
      body: JSON.stringify({ def: 2000, air: {} }),
    });

    // Corps de commande trop gros (> 40 Mo) : refusé avant d'être gardé en mémoire
    const hugeRes = await fetch(baseUrl + '/api/order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ x: 'a'.repeat(45_000_000) }),
    });
    assert.strictEqual(hugeRes.status, 413);
    // Invalid gender rejected with 400
    const badGender = await fetch(baseUrl + '/api/order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        key: flights[0].key,
        expected_price: 42000,
        confirm_names: true,
        email: 'client@example.com',
        phone: '0550 12 34 56',
        municipality: 'Bab El Oued',
        address: 'Alger Centre',
        travelers: [
          {
            first_name: 'Karim',
            last_name: "M'Barek",
            date_of_birth: '1990-05-10',
            gender: 'UNKNOWN',
            number: 'AB123456',
            expiry_date: '2027-09-01',
          },
        ],
      }),
    });
    assert.strictEqual(badGender.status, 400);

    // Order with apostrophe in last name, custom nationality FR, unnormalized phone, and passport expiring < 6 months
    const orderRes = await fetch(baseUrl + '/api/order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        key: flights[0].key,
        expected_price: 42000,
        confirm_names: true,
        email: 'client@example.com',
        phone: '0550 12 34 56',
        municipality: 'Bab El Oued',
        address: 'Alger Centre',
        travelers: [
          {
            first_name: '  Karim   Ben  ',
            last_name: "M'Barek",
            date_of_birth: '1990-05-10',
            gender: 'MALE',
            nationality: 'fr',
            number: 'AB123456',
            expiry_date: '2027-09-01',
          },
        ],
      }),
    });
    assert.strictEqual(orderRes.status, 200);
    const created = await orderRes.json();
    assert.strictEqual(created.price, 42000);
    assert.strictEqual(created.passportExpiringSoon, true);

    // Track with different Algerian phone format
    const trackRes = await fetch(baseUrl + '/api/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: created.id, phone: '+213 0550 12 34 56' }),
    });
    assert.strictEqual(trackRes.status, 200);
    const tracked = await trackRes.json();
    assert.strictEqual(tracked.status, 'received');

    // Submit customer request
    const reqRes = await fetch(baseUrl + '/api/request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: created.id, phone: '213550123456', type: 'change', note: 'Move by 2 days' }),
    });
    assert.strictEqual(reqRes.status, 200);

    // Admin list with filter & X-Total-Count
    const listRes = await fetch(baseUrl + '/api/admin/orders?open_requests=1&q=karim', {
      headers: { Authorization: adminAuth },
    });
    assert.strictEqual(listRes.status, 200);
    assert.strictEqual(listRes.headers.get('x-total-count'), '1');
    const ordersList = await listRes.json();
    assert.strictEqual(ordersList[0].id, created.id);
    assert.strictEqual(ordersList[0].travelers[0].first_name, 'Karim Ben');
    assert.strictEqual(ordersList[0].travelers[0].nationality, 'FR');

    // Prototype pollution defense on request_done
    const protoRes = await fetch(baseUrl + '/api/admin/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: adminAuth, 'X-Admin': '1' },
      body: JSON.stringify({ id: created.id, action: 'request_done', i: '__proto__' }),
    });
    assert.strictEqual(protoRes.status, 400);
    assert.strictEqual(({}).done, undefined);
    assert.strictEqual(Array.prototype.done, undefined);

    const admin = async (extra) =>
      (await fetch(baseUrl + '/api/admin/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: adminAuth, 'X-Admin': '1' },
        body: JSON.stringify({ id: created.id, i: 0, ...extra }),
      })).status;
    const customer = (url, extra) =>
      fetch(baseUrl + url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: created.id, phone: '213550123456', ...extra }),
      });

    assert.strictEqual(await admin({ action: 'request_done' }), 409);
    assert.strictEqual(await admin({ action: 'quote', amount: 5000, terms: 'Frais de changement' }), 200);
    assert.strictEqual(await admin({ action: 'settle', method: 'cash' }), 409);
    const quoted = await (await customer('/api/track', {})).json();
    const quoteAt = quoted.requests[0].quote.at;
    assert.strictEqual((await customer('/api/request-answer', { i: 0, accept: true, quote_at: 'old' })).status, 409);
    assert.strictEqual((await customer('/api/request-answer', { i: 0, accept: true, quote_at: quoteAt })).status, 200);
    assert.strictEqual(await admin({ action: 'request_done' }), 409);
    assert.strictEqual(await admin({ action: 'settle', method: 'cash' }), 200);

    // Valid request_done
    const doneRes = await fetch(baseUrl + '/api/admin/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: adminAuth, 'X-Admin': '1' },
      body: JSON.stringify({ id: created.id, action: 'request_done', i: 0 }),
    });
    assert.strictEqual(doneRes.status, 200);

    // Void : uniquement le jour de l'émission
    const order = app.getOrders().find((o) => o.id === created.id);
    const statusBefore = order.status;
    order.status = 'booked';
    order.issuedAt = new Date(Date.now() - 2 * 86_400_000).toISOString();
    assert.strictEqual(await admin({ action: 'void', confirm: true, reason: 'x' }), 409);
    order.issuedAt = new Date().toISOString();
    assert.strictEqual(await admin({ action: 'void' }), 400);
    assert.strictEqual(await admin({ action: 'void', confirm: true, reason: 'non payé' }), 200);
    assert.strictEqual(order.status, 'cancelled');
    order.status = statusBefore;
    delete order.issuedAt;
    delete order.voided;

    // Billet émis avant paiement
    order.status = 'option';
    delete order.paidAt;
    const historyBefore = order.history;
    order.history = [];
    assert.strictEqual(await admin({ action: 'issued', confirm: true }), 400);
    assert.strictEqual(await admin({ action: 'issued', confirm: true, phone_confirmed: true }), 200);
    assert.strictEqual(order.unpaid, true);
    assert.strictEqual(await admin({ action: 'collected' }), 200);
    assert.strictEqual(order.unpaid, false);
    order.status = 'check';
    assert.strictEqual(await admin({ action: 'record_pnr', pnr: 'ABC123', issued: false }), 200);
    assert.strictEqual(order.status, 'option_paid');
    Object.assign(order, { status: statusBefore, history: historyBefore });
    delete order.pnr;
    delete order.paidAt;
    delete order.issuedAt;

    // Admin late passport scan upload
    const upRes = await fetch(baseUrl + '/api/admin/upload-scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: adminAuth, 'X-Admin': '1' },
      body: JSON.stringify({ id: created.id, i: 0, scan: tinyPngDataUrl }),
    });
    assert.strictEqual(upRes.status, 200);
    const upData = await upRes.json();
    assert.ok(upData.scan.endsWith('.png'));

    // Mark paid
    const paidRes = await fetch(baseUrl + '/api/admin/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: adminAuth, 'X-Admin': '1' },
      body: JSON.stringify({ id: created.id, action: 'paid' }),
    });
    assert.strictEqual(paidRes.status, 200);

    // Simulate Volz price rise -> returns 409 with newCost -> admin accepts -> rec.price & platform_total updated!
    mockCost = 45000;
    const bookFail = await fetch(baseUrl + '/api/admin/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: adminAuth, 'X-Admin': '1' },
      body: JSON.stringify({ id: created.id, action: 'book' }),
    });
    assert.strictEqual(bookFail.status, 409);
    const failData = await bookFail.json();
    assert.strictEqual(failData.newCost, 45000);

    const bookOk = await fetch(baseUrl + '/api/admin/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: adminAuth, 'X-Admin': '1' },
      body: JSON.stringify({ id: created.id, action: 'book', accept: 45000 }),
    });
    assert.strictEqual(bookOk.status, 200);
    assert.strictEqual(lastBookPayload.platform_total, 47000);
    assert.strictEqual(lastBookPayload.contact.municipality, undefined);
    assert.strictEqual(lastBookPayload.travelers[0].document.nationality, 'FR');
    assert.strictEqual(app.getOrders()[0].price, 47000);
    assert.strictEqual(app.getOrders()[0].originalPrice, 42000);
    assert.strictEqual(app.getOrders()[0].pnr, 'ABC123');

    // Track exposes originalPrice after price rise
    const trackAfter = await fetch(baseUrl + '/api/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: created.id, phone: '0550123456' }),
    });
    const trackedAfter = await trackAfter.json();
    assert.strictEqual(trackedAfter.price, 47000);
    assert.strictEqual(trackedAfter.originalPrice, 42000);

    // 4-traveler order with documentMediaRequired=true succeeds across 2 upload batches (3 + 1)
    mockDocRequired = true;
    mockCost = 40000;
    uploadSlots = 3;
    uploadCalls = 0;
    const famSearch = await fetch(baseUrl + '/api/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'OW', adults: 4, legs: [{ from: 'ALG', to: 'IST', date: '2027-06-10' }] }),
    });
    const famFlights = await famSearch.json();
    const famOrder = await fetch(baseUrl + '/api/order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        key: famFlights[0].key,
        expected_price: 48000,
        confirm_names: true,
        email: 'fam@example.com',
        phone: '0551123456',
        municipality: 'Hydra',
        address: 'Alger',
        travelers: [1, 2, 3, 4].map((n) => ({
          first_name: 'Member',
          last_name: 'DZ',
          date_of_birth: '1990-01-01',
          gender: 'MALE',
          number: `P12345${n}`,
          expiry_date: '2030-01-01',
          scan: tinyPngDataUrl,
        })),
      }),
    });
    assert.strictEqual(famOrder.status, 200);
    const famCreated = await famOrder.json();
    await fetch(baseUrl + '/api/admin/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: adminAuth, 'X-Admin': '1' },
      body: JSON.stringify({ id: famCreated.id, action: 'paid' }),
    });
    const batch1 = await fetch(baseUrl + '/api/admin/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: adminAuth, 'X-Admin': '1' },
      body: JSON.stringify({ id: famCreated.id, action: 'book' }),
    });
    assert.strictEqual(batch1.status, 429);
    assert.strictEqual(batch1.headers.get('retry-after'), '45');
    const b1Data = await batch1.json();
    assert.strictEqual(b1Data.uploadedCount, 3);
    assert.strictEqual(b1Data.remainingUploads, 1);

    // Simulate quota reset after 60s and retry booking -> finishes remaining 1 scan & books!
    uploadSlots = 3;
    const batch2 = await fetch(baseUrl + '/api/admin/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: adminAuth, 'X-Admin': '1' },
      body: JSON.stringify({ id: famCreated.id, action: 'book' }),
    });
    assert.strictEqual(batch2.status, 200);
    assert.strictEqual(uploadCalls, 4);

    // Admin calendar endpoint
    const calRes = await fetch(baseUrl + '/api/admin/calendar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: adminAuth, 'X-Admin': '1' },
      body: JSON.stringify({
        trip_type: 'OW',
        destinations: [{ origin: 'ALG', destination: 'IST', departure_date: '2027-06-10' }],
      }),
    });
    assert.strictEqual(calRes.status, 200);

    // Persistence & audit trail
    const saved = JSON.parse(fs.readFileSync(path.join(tmpDir, 'orders.json'), 'utf8'));
    assert.strictEqual(saved.length, 2);
    assert.ok(saved[0].history.length >= 3);

    // Admin brute-force lockout returns 429 on 10th wrong attempt
    const wrongAuth = 'Basic ' + Buffer.from('admin:wrong-password').toString('base64');
    let lastStatus = 0;
    for (let i = 0; i < 11; i++) {
      const r = await fetch(baseUrl + '/api/admin/orders', { headers: { Authorization: wrongAuth } });
      lastStatus = r.status;
    }
    assert.strictEqual(lastStatus, 429);
    // Le bon mot de passe doit aussi être refusé pendant le verrou
    const lockedGood = await fetch(baseUrl + '/api/admin/orders', { headers: { Authorization: adminAuth } });
    assert.strictEqual(lockedGood.status, 429);

    console.log('server.test.js : OK');
  } finally {
    app.closeTimers();
    app.server.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

runIntegration().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
