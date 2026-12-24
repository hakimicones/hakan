// Demandes de visa : dépôt client, suivi par l'administration.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const TYPES = { cn_new: 'China - first', cn_renew: 'China - renewal', sa_tourism: 'Saudi tourism', sa_umrah: 'Umrah', eg_guarantee: 'Cairo guarantee letter', th: 'Thailand', qa: 'Qatar', ae: 'Dubai' };
const STATUSES = ['new', 'processing', 'ready', 'delivered', 'rejected'];
const KINDS = ['passport', 'photo', 'old_visa', 'work', 'other', 'receipt'];

function createVisaService({ store, filesDir, saveFile, fail, text, phone: normalize, notify }) {
  const list = store.getDoc('visas') || [];
  const save = () => store.setDoc('visas', list);
  // Prix, pièces et conditions : saisis par l'administration (vides par défaut).
  const config = store.getDoc('visaConfig') || { pay: '', types: {} };
  const clip = (v, n) => String(v ?? '').trim().slice(0, n);

  config.custom ||= {};
  config.hidden ||= [];
  const known = (id) => Object.hasOwn(TYPES, id) || Object.hasOwn(config.custom, id);

  // Ajout d'un visa ou masquage (les anciennes demandes sont conservées).
  function setType(body) {
    if (body.add === true) {
      const ar = clip(body.ar, 60);
      if (!ar) throw fail(400, 'اكتب اسم التأشيرة');
      if (Object.keys(config.custom).length >= 40) throw fail(400, 'بلغت الحد الأقصى للتأشيرات');
      const id = 'x' + crypto.randomBytes(4).toString('hex');
      config.custom[id] = { ar, fr: clip(body.fr, 60) || ar, flag: clip(body.flag, 8) || '🛂' };
    } else {
      if (!known(body.id)) throw fail(404, 'التأشيرة غير موجودة');
      config.hidden = config.hidden.filter((x) => x !== body.id);
      if (body.hidden === true) config.hidden.push(body.id);
    }
    store.setDoc('visaConfig', config);
    return { ok: true };
  }

  function setConfig(body) {
    if (!known(body.type)) throw fail(400, 'اختر نوع التأشيرة');
    const price = Number(body.price || 0);
    if (!(price >= 0 && price <= 10_000_000)) throw fail(400, 'السعر غير صالح');
    const docs = (Array.isArray(body.docs) ? body.docs : [])
      .map((d) => ({ label: clip(d?.label, 100), required: d?.required === true }))
      .filter((d) => d.label)
      .slice(0, 8);
    config.types[body.type] = { price, duration: clip(body.duration, 80), refund: clip(body.refund, 500), docs };
    config.pay = clip(body.pay, 800);
    store.setDoc('visaConfig', config);
    return { ok: true };
  }
  const erase = (files) => files.forEach((f) => fs.rmSync(path.join(filesDir, f.name), { force: true }));

  function submit(body) {
    if (body.website) throw fail(400, 'طلب غير صحيح');
    if (!known(body.type) || config.hidden.includes(body.type)) throw fail(400, 'اختر نوع التأشيرة');
    const name = text(body.name, 80);
    const phone = normalize(text(body.phone, 24));
    if (!phone) throw fail(400, 'رقم الهاتف غير صحيح');
    if (list.filter((v) => v.phone === phone && v.status === 'new').length >= 3) {
      throw fail(429, 'لديك 3 طلبات قيد المعالجة، سنتصل بك');
    }
    const files = Array.isArray(body.files) ? body.files : [];
    const conf = config.types[body.type] || { price: 0, docs: [] };
    const has = (kind) => files.some((f) => f?.kind === kind);
    if (!has('passport')) throw fail(400, 'أرفق صورة جواز السفر');
    if (conf.docs.some((d, i) => d.required && !has(`doc${i}`))) throw fail(400, 'أرفق الوثائق الإجبارية');
    if (files.length > 12) throw fail(400, '12 ملفاً على الأكثر');
    const saved = [];
    try {
      for (const f of files) {
        const doc = /^doc(\d)$/.exec(f?.kind || '');
        const label = doc ? conf.docs[doc[1]]?.label : undefined;
        if (!KINDS.includes(f?.kind) && !label) throw fail(400, 'طلب غير صحيح');
        saved.push({ kind: f.kind, ...(label ? { label } : {}), name: saveFile(f.data) });
      }
      const rec = {
        id: 'V' + crypto.randomBytes(4).toString('hex').toUpperCase(),
        type: body.type,
        name,
        phone,
        persons: Math.min(9, Math.max(1, Math.floor(Number(body.persons)) || 1)),
        travel: /^\d{4}-\d{2}-\d{2}$/.test(body.travel) ? body.travel : '',
        notes: String(body.notes || '').trim().slice(0, 500),
        files: saved,
        price: conf.price * Math.min(9, Math.max(1, Math.floor(Number(body.persons)) || 1)),
        paid: false,
        status: 'new',
        created: new Date().toISOString(),
      };
      list.unshift(rec);
      try {
        save();
      } catch (err) {
        list.shift();
        throw err;
      }
      notify(`🛂 ${rec.id} · ${TYPES[rec.type] || config.custom[rec.type]?.ar} · ${rec.phone}`);
      return { id: rec.id, price: rec.price };
    } catch (err) {
      erase(saved);
      throw err;
    }
  }

  function setStatus(body) {
    const rec = list.find((v) => v.id === body.id);
    if (!rec) throw fail(404, 'الطلب غير موجود');
    if (body.paid === true) {
      rec.paid = true;
      rec.paidAt = new Date().toISOString();
    } else {
      if (!STATUSES.includes(body.status)) throw fail(400, 'حالة غير صحيحة');
      if (rec.price > 0 && !rec.paid && ['processing', 'ready', 'delivered'].includes(body.status)) {
        throw fail(409, 'لم يُسجَّل استلام المبلغ بعد');
      }
      rec.status = body.status;
    }
    rec.updated = new Date().toISOString();
    save();
    return { ok: true };
  }

  // Les fichiers sont supprimés après la durée de conservation, une fois le dossier clos.
  function purge(days) {
    let dirty = false;
    for (const v of list) {
      const closed = ['delivered', 'rejected'].includes(v.status);
      if (closed && (v.files.length || v.result) && Date.now() - Date.parse(v.updated) > days * 86_400_000) {
        erase(v.files);
        v.files = [];
        if (v.result) erase([{ name: v.result }]);
        v.result = null;
        dirty = true;
      }
    }
    if (dirty) save();
  }

  const fileNames = () => list.flatMap((v) => [...v.files.map((f) => f.name), ...(v.result ? [v.result] : [])]);
  const paidOk = (v) => !(v.price > 0) || v.paid;

  // Dépôt du visa délivré par l'administration.
  function upload(body) {
    const rec = list.find((v) => v.id === body.id);
    if (!rec) throw fail(404, 'الطلب غير موجود');
    if (!paidOk(rec)) throw fail(409, 'لم يُسجَّل استلام المبلغ بعد');
    const name = saveFile(body.data);
    if (rec.result) erase([{ name: rec.result }]);
    Object.assign(rec, { result: name, status: 'ready', updated: new Date().toISOString() });
    save();
    return { ok: true };
  }

  // Le client doit donner la référence ET son téléphone.
  function find(body) {
    const id = clip(body.id, 20).toUpperCase();
    const phone = normalize(clip(body.phone, 24));
    const rec = list.find((v) => v.id === id && v.phone === phone);
    if (!rec) throw fail(404, 'لم نجد طلباً بهذه البيانات');
    return rec;
  }
  const downloadable = (v) => Boolean(v.result) && paidOk(v) && ['ready', 'delivered'].includes(v.status);
  function track(body) {
    const v = find(body);
    return { id: v.id, status: v.status, price: v.price || 0, paid: Boolean(v.paid), file: downloadable(v) };
  }
  function download(body) {
    const v = find(body);
    if (!downloadable(v)) throw fail(404, 'الملف غير متوفر');
    const ext = v.result.split('.').pop();
    const mime = ext === 'pdf' ? 'application/pdf' : `image/${ext}`;
    const bytes = fs.readFileSync(path.join(filesDir, v.result));
    return { name: `visa-${v.id}.${ext}`, data: `data:${mime};base64,${bytes.toString('base64')}` };
  }
  return { submit, setType, upload, track, download, setStatus, setConfig, config: () => config, purge, fileNames, all: () => list };
}

module.exports = { createVisaService };
