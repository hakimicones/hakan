// نسخة تجريبية: الكود الحقيقي نفسه، مع Volz وهمي. لا يوجد أي حجز أو دفع حقيقي.
'use strict';
const path = require('path');
const crypto = require('crypto');
const { createApp } = require('./server');

const FLIGHTS = {
  1: { code: 'AH', name: 'Air Algérie', total: 45000, hour: '08', scan: false },
  2: { code: 'TK', name: 'Turkish Airlines', total: 62000, hour: '13', scan: false },
  3: { code: 'AF', name: 'Air France', total: 71000, hour: '18', scan: true },
};
const costs = new Map(); // search id → coût par offre (selon le nombre de voyageurs)
const reply = (json) => ({ json, ref: 'demo-ref' });
const random = (n) => crypto.randomBytes(n).toString('hex').toUpperCase().slice(0, n);

const volzClient = {
  async availability(body) {
    const uuid = crypto.randomUUID();
    const seats = body.adults + body.children + body.held_infants * 0.1;
    const legs = body.destinations.flatMap((d) => [
      [d.origin, d.destination, d.departure_date],
      ...(d.return_date ? [[d.destination, d.origin, d.return_date]] : []),
    ]);
    costs.set(uuid, Object.fromEntries(Object.entries(FLIGHTS).map(([id, f]) => [id, Math.round(f.total * seats * legs.length / 2)])));
    return reply({
      uuid,
      dictionaries: { carriers: Object.fromEntries(Object.values(FLIGHTS).map((f) => [f.code, f.name])) },
      data: Object.entries(FLIGHTS).map(([id, f]) => ({
        id: Number(id),
        price: { grandTotal: costs.get(uuid)[id], currency: 'DZD' },
        itineraries: legs.map(([from, to, date], i) => ({
          segments: [{
            carrierCode: f.code,
            flightNumber: String(100 + Number(id) * 10 + i),
            departure: { iataCode: from, at: `${date}T${f.hour}:00:00` },
            arrival: { iataCode: to, at: `${date}T${f.hour}:55:00` },
          }],
        })),
      })),
    });
  },
  async price({ flight_id: id, search_uuid: uuid }) {
    return reply({
      flight_key: 'demo-key',
      data: { flightOffers: [{
        price: { grandTotal: costs.get(uuid)[id], currency: 'DZD' },
        documentMediaRequired: FLIGHTS[id].scan,
        instantTicketingRequired: false,
        lastTicketingDate: new Date(Date.now() + 86_400_000).toISOString(),
      }] },
    });
  },
  async uploadDocument() { return reply({ uuid: crypto.randomUUID() }); },
  async book() { return reply({ id: 'DEMO-' + random(6), pnr: random(6) }); },
  async calendar(body) {
    const d = body.destinations[0];
    return reply({ data: [{ departure_date: d.departure_date, return_date: d.return_date, price: { grandTotal: 45000, currency: 'DZD' }, carrier: 'Air Algérie' }] });
  },
  canBook() {},
  uploadSlotsLeft: () => 3,
  uploadRetryAfterSec: () => 0,
};

const app = createApp(
  {
    VOLZ_PARTNER_ID: 'demo', VOLZ_SECRET: 'demo', ADMIN_PASSWORD: 'demo-admin-123',
    DATA_DIR: path.join(__dirname, 'demo-data'),
    VOLZ_PAYMENT_METHOD: 'demo', VOLZ_CITY_ID: '16', VOLZ_IMMEDIATE_PROCESSING: 'true', VOLZ_INFANT_TYPE: 'INFANT',
  },
  { volzClient }
);
const port = Number(process.env.PORT) || 3001;
app.server.listen(port, '127.0.0.1', () => {
  console.log(`نسخة تجريبية\nالزبون:  http://localhost:${port}\nالإدارة: http://localhost:${port}/admin\nالمستخدم: admin   كلمة المرور: demo-admin-123`);
});
