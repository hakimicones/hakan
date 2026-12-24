(function () {
  const TYPES = [
    ['cn_new', '🇨🇳', 'الصين — أول طلب', 'Chine — 1re demande', 'China — first application'],
    ['cn_renew', '🇨🇳', 'الصين — تجديد (رونوفالمون)', 'Chine — renouvellement', 'China — renewal'],
    ['sa_tourism', '🇸🇦', 'السعودية — سياحية', 'Arabie saoudite — tourisme', 'Saudi Arabia — tourism'],
    ['sa_umrah', '🕋', 'تأشيرة عمرة', 'Visa Omra', 'Umrah visa'],
    ['eg_guarantee', '🇪🇬', 'خطاب ضمان لدخول القاهرة', 'Lettre de garantie — Le Caire', 'Guarantee letter — Cairo'],
    ['th', '🇹🇭', 'تايلاند', 'Thaïlande', 'Thailand'],
    ['qa', '🇶🇦', 'قطر', 'Qatar', 'Qatar'],
    ['ae', '🇦🇪', 'دبي', 'Dubaï', 'Dubai'],
  ];
  const S = {
    ar: { title: 'التأشيرات', name: 'الاسم الكامل (كما في الجواز)', phone: 'رقم الهاتف', persons: 'عدد الأشخاص', travel: 'تاريخ السفر المتوقع', notes: 'ملاحظات', passport: 'صور جوازات السفر (إلزامية)', photo: 'الصور الشمسية', old_visa: 'التأشيرة السابقة', other: 'وثائق أخرى (اختيارية)', hint: 'JPG أو PNG أو PDF — 8 ملفات على الأكثر.', send: 'إرسال الطلب', back: '→ رجوع', done: 'وصلنا طلبك، سنتصل بك. رقم الطلب:' },
    fr: { title: 'Visas', name: 'Nom complet (comme sur le passeport)', phone: 'Téléphone', persons: 'Nombre de personnes', travel: 'Date de voyage prévue', notes: 'Remarques', passport: 'Copies des passeports (obligatoire)', photo: 'Photos d’identité', old_visa: 'Ancien visa', other: 'Autres documents (facultatif)', hint: 'JPG, PNG ou PDF — 8 fichiers au maximum.', send: 'Envoyer la demande', back: '← Retour', done: 'Demande reçue, nous vous appellerons. Référence :' },
  };
  Object.assign(S.ar, { price: 'السعر للشخص', duration: 'مدة المعالجة', refund: 'الاسترجاع', pay: 'طريقة الدفع (الملف يبدأ بعد الدفع)', receipt: 'وصل الدفع (إن دفعت بالتحويل)', total: 'المبلغ الواجب دفعه', dzd: 'دج' });
  Object.assign(S.fr, { price: 'Prix par personne', duration: 'Délai', refund: 'Remboursement', pay: 'Paiement (le dossier commence après paiement)', receipt: 'Reçu de paiement (si virement)', total: 'Montant à payer', dzd: 'DA' });
  S.ar.work = 'السجل التجاري أو شهادة عمل';
  S.fr.work = 'Registre de commerce ou attestation de travail';
  Object.assign(S.ar, { track: 'تتبع طلب التأشيرة', ref: 'رقم الطلب', check: 'عرض الحالة', get: 'تحميل التأشيرة', save: 'اضغط هنا لحفظ الملف', new: 'وصلنا طلبك', processing: 'قيد المعالجة', ready: 'جاهزة', delivered: 'تم تسليمها', rejected: 'مرفوضة', wait: 'بانتظار الدفع' });
  Object.assign(S.fr, { track: 'Suivre ma demande de visa', ref: 'Référence', check: 'Voir l’état', get: 'Télécharger le visa', save: 'Touchez ici pour enregistrer', new: 'Demande reçue', processing: 'En cours', ready: 'Prêt', delivered: 'Remis', rejected: 'Refusé', wait: 'En attente de paiement' });
  S.en = {"title": "Visas", "name": "Full name (as on passport)", "phone": "Phone", "persons": "Number of people", "travel": "Expected travel date", "notes": "Notes", "passport": "Passport copies (required)", "photo": "ID photos", "old_visa": "Previous visa", "other": "Other documents (optional)", "hint": "JPG, PNG or PDF — 8 files maximum.", "send": "Send request", "back": "← Back", "done": "Request received, we will call you. Reference:", "price": "Price per person", "duration": "Processing time", "refund": "Refund", "pay": "Payment (processing starts after payment)", "receipt": "Payment receipt (if transferred)", "total": "Amount to pay", "dzd": "DZD", "work": "Trade register or work certificate", "track": "Track my visa request", "ref": "Reference", "check": "Show status", "get": "Download visa", "save": "Tap here to save", "new": "Request received", "processing": "In progress", "ready": "Ready", "delivered": "Delivered", "rejected": "Refused", "wait": "Awaiting payment"};
  let tracking = false;
  let config = null;
  let loadedAt = 0;
  let total = 0;
  let chosen = null;
  let doneId = '';

  window.renderVisa = function (view, ctx) {
    const { esc, lang } = ctx;
    const s = S[lang];
    const col = { ar: 2, fr: 3, en: 4 }[lang];
    const again = () => window.renderVisa(view, ctx);
    if (tracking) {
      view.innerHTML = `<div><button type="button" class="small" id="vBack">${esc(s.back)}</button></div>
        <form class="card" id="tForm"><h2>${esc(s.track)}</h2>
        <label>${esc(s.ref)}<input id="tId" required dir="ltr"></label>
        <label>${esc(s.phone)}<input id="tPhone" type="tel" required dir="ltr"></label>
        <button type="submit" class="main" id="tGo">${esc(s.check)}</button><div id="tOut"></div></form>`;
      view.querySelector('#vBack').onclick = () => { tracking = false; again(); };
      const q = (id) => view.querySelector(id);
      q('#tForm').onsubmit = (e) => {
        e.preventDefault();
        ctx.withBusy(q('#tGo'), async () => {
          q('#tOut').textContent = '';
          const key = { id: q('#tId').value, phone: q('#tPhone').value };
          const r = await ctx.post('/api/visa-track', key);
          q('#tOut').innerHTML = `<p><b>${esc(s[r.price && !r.paid ? 'wait' : r.status])}</b></p>${r.file ? `<button type="button" id="tFile">${esc(s.get)}</button>` : ''}`;
          const btn = q('#tFile');
          if (btn) btn.onclick = () => ctx.withBusy(btn, async () => {
            const f = await ctx.post('/api/visa-file', key);
            btn.outerHTML = `<p><a href="${esc(f.data)}" download="${esc(f.name)}">${esc(s.save)}</a></p>`;
          });
        });
      };
      return;
    }
    const all = () => [...TYPES, ...Object.entries(config.custom || {}).map(([id, c]) => [id, c.flag, c.ar, c.fr, c.fr])];
    if (!chosen && !doneId && Date.now() - loadedAt > 3000) config = null;
    if (!config) {
      view.innerHTML = '<section class="card">…</section>';
      ctx.post('/api/visa-config', {}).then((c) => { config = c; loadedAt = Date.now(); again(); }).catch(() => { config = { pay: '', types: {} }; loadedAt = Date.now(); again(); });
      return;
    }
    if (doneId || chosen) {
      const conf = config.types[chosen] || { price: 0, docs: [] };
      const line = (k, v) => (v ? `<p style="white-space:pre-line"><b>${esc(s[k])}:</b> ${esc(v)}</p>` : '');
      const type = all().find((t) => t[0] === chosen);
      const file = (kind, req) => `<label>${esc(s[kind])}<input type="file" data-kind="${kind}" multiple accept="image/jpeg,image/png,application/pdf" ${req ? 'required' : ''}></label>`;
      view.innerHTML = `<div><button type="button" class="small" id="vBack">${esc(s.back)}</button></div>` + (doneId
        ? `<section class="card"><p>${esc(s.done)} <b dir="ltr">${esc(doneId)}</b></p>${total ? line('total', `${total} ${s.dzd}`) + line('pay', config.pay) : ''}</section>`
        : `<form class="card" id="vForm"><h2>${esc(type[1])} ${esc(type[col])}</h2>
          ${line('price', conf.price ? `${conf.price} ${s.dzd}` : '')}${line('duration', conf.duration)}${line('refund', conf.refund)}${conf.price ? line('pay', config.pay) : ''}
          <label>${esc(s.name)}<input id="vName" required maxlength="80"></label>
          <label>${esc(s.phone)}<input id="vPhone" type="tel" required maxlength="24" dir="ltr"></label>
          <label>${esc(s.persons)}<input id="vPersons" type="number" min="1" max="9" value="1"></label>
          <label>${esc(s.travel)}<input id="vTravel" type="date"></label>
          ${file('passport', true)}${file('photo')}${chosen === 'cn_renew' ? file('old_visa') : ''}${conf.docs.map((d, i) => `<label>${esc(d.label)}${d.required ? ' *' : ''}<input type="file" data-kind="doc${i}" accept="image/jpeg,image/png,application/pdf" ${d.required ? 'required' : ''}></label>`).join('')}
          ${chosen === 'cn_renew' ? file('work') : chosen === 'cn_new' ? '' : file('other')}${conf.price ? file('receipt') : ''}
          <p class="note">${esc(s.hint)}</p>
          <label>${esc(s.notes)}<input id="vNotes" maxlength="500"></label>
          <button type="submit" class="main" id="vSend">${esc(s.send)}</button></form>`);
      view.querySelector('#vBack').onclick = () => { chosen = null; doneId = ''; again(); };
      const form = view.querySelector('#vForm');
      if (form) form.onsubmit = (e) => {
        e.preventDefault();
        const val = (id) => form.querySelector(id).value;
        ctx.withBusy(form.querySelector('#vSend'), async () => {
          const files = [];
          for (const input of form.querySelectorAll('[data-kind]')) {
            for (const f of input.files) files.push({ kind: input.dataset.kind, data: await ctx.readFile(f) });
          }
          const r = await ctx.post('/api/visa', { type: chosen, name: val('#vName'), phone: val('#vPhone'), persons: val('#vPersons'), travel: val('#vTravel'), notes: val('#vNotes'), files });
          doneId = r.id;
          total = r.price;
          again();
        });
      };
      return;
    }
    view.innerHTML = `<section class="card"><h2>${esc(s.title)}</h2><button type="button" class="main" id="vTrack" style="width:100%;margin-bottom:12px">${esc(s.track)}</button>${all().filter((t) => !(config.hidden || []).includes(t[0])).map((t) => `<button type="button" class="small" data-visa="${t[0]}" style="width:100%;min-height:48px;margin-bottom:8px">${esc(t[1])} ${esc(t[col])}</button>`).join('')}</section>`;
    view.querySelector('#vTrack').onclick = () => { tracking = true; again(); };
    view.querySelectorAll('[data-visa]').forEach((b) => { b.onclick = () => { chosen = b.dataset.visa; config = null; again(); window.scrollTo(0, 0); }; });
  };
})();
