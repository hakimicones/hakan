// Stockage SQLite (module intégré node:sqlite, aucune dépendance externe).
'use strict';
const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

function openStore(dataDir) {
  fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  const file = path.join(dataDir, 'hakan.db');
  const db = new DatabaseSync(file);
  fs.chmodSync(file, 0o600);
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS orders (id TEXT PRIMARY KEY, status TEXT, created TEXT, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS docs (name TEXT PRIMARY KEY, data TEXT NOT NULL);`);

  const upsert = db.prepare(`INSERT INTO orders (id, status, created, data) VALUES (?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET status = excluded.status, created = excluded.created, data = excluded.data`);
  const remove = db.prepare('DELETE FROM orders WHERE id = ?');
  const getDocStmt = db.prepare('SELECT data FROM docs WHERE name = ?');
  const setDocStmt = db.prepare('INSERT INTO docs (name, data) VALUES (?, ?) ON CONFLICT(name) DO UPDATE SET data = excluded.data');

  let cache = new Map(); // id → JSON enregistré, pour n'écrire que les commandes modifiées

  function transaction(work) {
    db.exec('BEGIN IMMEDIATE');
    try {
      work();
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }

  function saveOrders(orders) {
    const next = new Map();
    transaction(() => {
      // Du plus ancien au plus récent : le rowid conserve l'ordre d'arrivée.
      for (let i = orders.length - 1; i >= 0; i -= 1) {
        const o = orders[i];
        const json = JSON.stringify(o);
        next.set(o.id, json);
        if (cache.get(o.id) !== json) upsert.run(o.id, o.status ?? null, o.created ?? null, json);
      }
      for (const id of cache.keys()) if (!next.has(id)) remove.run(id);
    });
    cache = next;
  }

  function loadOrders() {
    const rows = db.prepare('SELECT id, data FROM orders ORDER BY rowid DESC').all();
    cache = new Map(rows.map((r) => [r.id, r.data]));
    return rows.map((r) => JSON.parse(r.data));
  }

  const getDoc = (name) => {
    const row = getDocStmt.get(name);
    return row ? JSON.parse(row.data) : null;
  };
  const setDoc = (name, value) => setDocStmt.run(name, JSON.stringify(value));

  // Reprise unique des anciens fichiers JSON. Un fichier illisible arrête le démarrage.
  function importJson(name, apply) {
    const source = path.join(dataDir, `${name}.json`);
    if (!fs.existsSync(source)) return;
    if (getDoc(`migrated:${name}`)) return;
    const value = JSON.parse(fs.readFileSync(source, 'utf8'));
    apply(value);
    setDoc(`migrated:${name}`, new Date().toISOString());
    fs.renameSync(source, `${source}.migrated`);
  }
  importJson('orders', (list) => {
    if (!Array.isArray(list)) throw new Error('orders.json root is not an array');
    saveOrders(list);
  });
  importJson('settings', (v) => setDoc('settings', v));
  importJson('promos', (v) => setDoc('promos', v));

  // Copie quotidienne cohérente, sept jours conservés.
  function backup() {
    const dir = path.join(dataDir, 'backups');
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const target = path.join(dir, `hakan-${new Date().toISOString().slice(0, 10)}.db`);
    if (!fs.existsSync(target)) {
      db.prepare('VACUUM INTO ?').run(target);
      fs.chmodSync(target, 0o600);
    }
    fs.readdirSync(dir)
      .filter((f) => /^hakan-\d{4}-\d{2}-\d{2}\.db$/.test(f))
      .sort()
      .slice(0, -7)
      .forEach((f) => fs.rmSync(path.join(dir, f)));
  }

  return { loadOrders, saveOrders, getDoc, setDoc, backup, close: () => db.close() };
}

module.exports = { openStore };
