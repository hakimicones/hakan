(function () {
  const NAMES = { cn_new: 'الصين — أول طلب', cn_renew: 'الصين — تجديد', sa_tourism: 'السعودية سياحية', sa_umrah: 'عمرة', eg_guarantee: 'خطاب ضمان القاهرة', th: 'تايلاند', qa: 'قطر', ae: 'دبي' };
  const STATUS = { new: 'جديد', processing: 'قيد المعالجة', ready: 'جاهزة', delivered: 'مسلمة', rejected: 'مرفوضة' };
  const KIND = { passport: 'جواز', photo: 'صورة', old_visa: 'تأشيرة سابقة', other: 'وثيقة', work: 'سجل تجاري / شهادة عمل', receipt: '🧾 وصل الدفع' };
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const box = document.getElementById('visaList');
  const search = document.getElementById('visaSearch');
  let rows = [];

  function draw() {
    const q = search.value.trim().toLowerCase();
    const found = rows.filter((v) => !q || `${v.id} ${v.name} ${v.phone} ${NAMES[v.type]}`.toLowerCase().includes(q));
    box.innerHTML = found.map((v) => `<div class="card" style="margin-top:10px">
      <b dir="ltr">${esc(v.id)}</b> · ${esc(NAMES[v.type] || v.type)}
      <p>${esc(v.name)} · <a href="tel:${esc(v.phone)}" dir="ltr">${esc(v.phone)}</a> · ${esc(v.persons)} 👤</p>
      <p class="note">${esc(new Date(v.created).toLocaleString('fr-DZ'))}${v.travel ? ' · السفر ' + esc(v.travel) : ''}${v.notes ? '<br>' + esc(v.notes) : ''}</p>
      <p>${v.files.map((f) => `<a href="/api/admin/file/${esc(f.name)}" target="_blank" rel="noopener">${esc(f.label || KIND[f.kind])}</a>`).join(' · ')}</p>
      <p><b>${v.price ? esc(v.price) + ' دج — ' + (v.paid ? '✅ مدفوع' : '⏳ بانتظار الدفع') : ''}</b></p>
      ${v.price && !v.paid ? `<button type="button" class="small" data-paid="${esc(v.id)}">تم استلام المبلغ</button>` : ''}
      <p><label>${v.result ? '✅ التأشيرة مرفوعة — استبدالها' : '📤 رفع التأشيرة (PDF أو صورة)'}<input type="file" data-up="${esc(v.id)}" accept="image/jpeg,image/png,application/pdf"></label></p>
      <p><a href="https://wa.me/${esc(v.phone.replace(/\D/g, '').replace(/^0/, '213'))}?text=${encodeURIComponent(v.result ? `تأشيرتك جاهزة. حمّلها من موقعنا: التأشيرات ← تتبع الطلب، برقم ${v.id} ورقم هاتفك.` : `بخصوص طلب التأشيرة رقم ${v.id}`)}" target="_blank" rel="noopener">💬 WhatsApp</a></p>
      <select data-id="${esc(v.id)}">${Object.entries(STATUS).map(([k, n]) => `<option value="${k}" ${k === v.status ? 'selected' : ''}>${n}</option>`).join('')}</select>
    </div>`).join('') || '<p class="note">لا توجد طلبات.</p>';
    box.querySelectorAll('select').forEach((el) => {
      el.onchange = () => send({ id: el.dataset.id, status: el.value });
    });
    box.querySelectorAll('[data-up]').forEach((input) => {
      input.onchange = () => {
        const file = input.files[0];
        if (!file) return;
        if (file.size > 4000000) { $('visaMsg').textContent = 'الملف أكبر من 4 ميغا'; return; }
        const reader = new FileReader();
        reader.onload = async () => {
          const r = await post('/api/admin/visa-upload', { id: input.dataset.up, data: reader.result });
          $('visaMsg').textContent = r.ok ? '' : (await r.json()).error;
          load();
        };
        reader.readAsDataURL(file);
      };
    });
    box.querySelectorAll('[data-paid]').forEach((b) => {
      b.onclick = () => { if (confirm('هل تأكدت من وصول المبلغ؟')) send({ id: b.dataset.paid, paid: true }); };
    });
  }
  const $ = (id) => document.getElementById(id);
  const post = (url, body) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Admin': '1' }, body: JSON.stringify(body) });
  async function send(body) {
    const r = await post('/api/admin/visas', body);
    $('visaMsg').textContent = r.ok ? '' : (await r.json()).error;
    load();
  }
  let config = { pay: '', types: {} };
  function fill() {
    const c = config.types[$('vcType').value] || {};
    $('vcPrice').value = c.price || '';
    $('vcDuration').value = c.duration || '';
    $('vcDocs').value = (c.docs || []).map((d) => (d.required ? '* ' : '') + d.label).join('\n');
    $('vcRefund').value = c.refund || '';
    $('vcPay').value = config.pay || '';
    $('vcMsg').textContent = '';
    $('vcHide').textContent = (config.hidden || []).includes($('vcType').value) ? 'إظهار للزبون' : 'إخفاء عن الزبون';
  }
  function options() {
    const current = $('vcType').value;
    Object.entries(config.custom || {}).forEach(([id, c]) => { NAMES[id] = `${c.flag} ${c.ar}`; });
    $('vcType').innerHTML = Object.entries(NAMES).map(([k, n]) => `<option value="${k}">${esc(n)}${(config.hidden || []).includes(k) ? ' (مخفية)' : ''}</option>`).join('');
    if (current) $('vcType').value = current;
  }
  async function changeType(body) {
    const r = await post('/api/admin/visa-type', body);
    if (!r.ok) { $('vcMsg').textContent = (await r.json()).error; return false; }
    await loadConfig();
    $('vcMsg').textContent = 'تم الحفظ';
    return true;
  }
  $('vnAdd').onclick = async () => {
    if (await changeType({ add: true, ar: $('vnAr').value, fr: $('vnFr').value, flag: $('vnFlag').value })) {
      $('vnAr').value = $('vnFr').value = $('vnFlag').value = '';
      $('vcType').value = Object.keys(config.custom).pop();
      fill();
      $('vcMsg').textContent = 'تم الحفظ';
    }
  };
  $('vcHide').onclick = () => {
    const id = $('vcType').value;
    changeType({ id, hidden: !(config.hidden || []).includes(id) });
  };
  $('vcType').onchange = fill;
  $('vcSave').onclick = async () => {
    const docs = $('vcDocs').value.split('\n').map((l) => ({ required: l.trim().startsWith('*'), label: l.replace(/^\s*\*/, '').trim() }));
    const r = await post('/api/admin/visa-config', { type: $('vcType').value, price: $('vcPrice').value, duration: $('vcDuration').value, refund: $('vcRefund').value, pay: $('vcPay').value, docs });
    if (!r.ok) { $('vcMsg').textContent = (await r.json()).error; return; }
    await loadConfig();
    $('vcMsg').textContent = 'تم الحفظ';
  };
  async function loadConfig() {
    const r = await post('/api/visa-config', {});
    if (r.ok) { config = await r.json(); options(); fill(); draw(); }
  }
  document.querySelector('[data-tab="visas"]').addEventListener('click', loadConfig);
  async function load() {
    const r = await fetch('/api/admin/visas');
    if (r.ok) { rows = await r.json(); draw(); }
  }
  search.oninput = draw;
  document.querySelector('[data-tab="visas"]').addEventListener('click', load);
})();
