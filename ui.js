function loaderHTML(label, small) {
  return `<div class="tl${small ? ' sm' : ''}" aria-hidden="true">
    <svg viewBox="0 7 48 35">
      <line class="tl-l m0" x1="10" y1="11" x2="10.9" y2="38" pathLength="1"/>
      <line class="tl-l m1" x1="19" y1="10" x2="18.3" y2="39.5" pathLength="1"/>
      <line class="tl-l m2" x1="28" y1="12.5" x2="28.8" y2="37" pathLength="1"/>
      <line class="tl-l m3" x1="37" y1="10" x2="36.8" y2="38.5" pathLength="1"/>
      <line class="tl-l sl" x1="2.5" y1="37" x2="45.5" y2="12" pathLength="1"/>
    </svg>
    <span class="tl-word${label.length > 8 ? ' long' : ''}">${esc(label)}</span>
  </div>`;
}
let busyText = '';
function showBusy(text) {
  const b = $('busy');
  if (busyText !== (text || '') || !b.firstChild) { // same loader already drawn: keep it, so the animation doesn't restart
    b.innerHTML = loaderHTML(text || 'Tally');
    busyText = text || '';
  }
  b.setAttribute('aria-label', text || 'Loading Tally');
  b.hidden = false;
}
function hideBusy() { $('busy').hidden = true; }
function renderLoading(text) {
  document.body.classList.add('loading-screen');
  showBusy(text);
  $('main').innerHTML = '';
}
function hideLoading() {
  document.body.classList.remove('loading-screen');
  hideBusy();
}
function withTimeout(promise, milliseconds, message) {
  let timer;
  const timeout = new Promise((resolve, reject) => {
    timer = window.setTimeout(() => reject(new Error(message)), milliseconds);
  });
  return Promise.race([promise, timeout]).finally(() => window.clearTimeout(timer));
}
function render() {
  I18N.apply();
  if (isOwner() && ['my-log', 'my-finance', 'my-salary'].includes(view)) view = 'log';
  if (isSewer() && !['my-log', 'my-finance', 'my-salary', 'settings'].includes(view)) view = 'my-log';
  const nextView = view;
  document.getElementById('main').innerHTML = views[nextView]();
  renderTopbar();
  document.querySelectorAll('nav [data-view]').forEach(b => {
    const ownerOnly = ['log', 'sewers', 'suppliers', 'finance', 'setup'].includes(b.dataset.view);
    const sewerOnly = ['my-log', 'my-finance', 'my-salary'].includes(b.dataset.view);
    b.hidden = (ownerOnly && !isOwner()) || (sewerOnly && !isSewer());
    if (b.dataset.view === nextView) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  const shortOwnerNav = isOwner() && I18N.lang() === 'fil' && window.matchMedia('(max-width: 700px)').matches;
  document.querySelectorAll('nav [data-nav-en]').forEach(b => {
    if (shortOwnerNav) b.textContent = b.dataset.navEn;
    else b.textContent = tr(b.dataset.i18n);
  });
  renderSettingsNav();
  if (window.TUTORIAL) TUTORIAL.event('render', {view: nextView, section: settingsSection, lang: I18N.lang(), size: I18N.textSize()}); // TUTORIAL
  if (window.TUTORIAL) TUTORIAL.visit(nextView); // TUTORIAL
}
const $ = id => document.getElementById(id);
showBusy('');
const WIZARD_STEPS = [
  {key: 'client', get label() { return tr('wiz.client'); }, kind: 'supplier'},
  {key: 'item', get label() { return tr('wiz.item'); }, kind: 'item'},
  {key: 'color', get label() { return tr('wiz.color'); }, kind: 'color'},
  {key: 'size', get label() { return tr('wiz.size'); }, kind: 'size'},
  {key: 'qty', get label() { return tr('wiz.qtyQ'); }, kind: 'quantity'}
];
function wizardOptions(kind) {
  if (wizard.practice && window.TUTORIAL && TUTORIAL.quickEntry()) {
    const quickValues = TUTORIAL.quickEntryValues(kind);
    return quickValues.length ? quickValues : catalogValues(kind);
  }
  return catalogValues(kind);
}
function openDialog(practice) {
  if (practice === undefined) practice = !!(window.TUTORIAL && TUTORIAL.interceptAdd()); // TUTORIAL
  wizard = {step: 0, values: {}, date: ymd(new Date()), other: false, practice: !!practice};
  $('err').textContent = '';
  renderWizard();
  $('dlg').showModal();
}
function renderWizard() {
  const s = WIZARD_STEPS[wizard.step], values = wizardOptions(s.kind);
  const selected = wizard.values[s.key];
  const cards = values.map(v => `<button class="choice-card ${selected === v ? 'selected' : ''}" data-act="wizard-choice" data-key="${s.key}" data-value="${esc(v)}">${esc(v)}</button>`).join('');
  const other = `<button class="choice-card other ${wizard.other ? 'selected' : ''}" data-act="wizard-other" data-key="${s.key}"><span class="other-icon">ï¼‹</span>${tr('wiz.other')}</button>`;
  const custom = wizard.other ? `<input class="in wizard-other-input" id="wizard-other-input" placeholder="${tr('wiz.new_' + s.key)}" value="${esc(selected || '')}" autofocus>` : '';
  const qty = s.kind === 'quantity' ? `<input class="in wizard-quantity" id="wizard-quantity" type="number" min="1" inputmode="numeric" placeholder="${tr('wiz.qty')}" value="${esc(selected || '')}" autofocus>` : '';
  $('wizard').innerHTML = `<button type="button" class="wizard-close" data-act="close-wizard" aria-label="${tr('wiz.close')}">&times;</button>
    <div class="wizard-progress"><span>${tr('wiz.step').replace('{n}', wizard.step + 1).replace('{total}', WIZARD_STEPS.length)}</span><span>${wizard.date === ymd(new Date()) ? tr('wiz.today') : wizard.date}</span></div>
    ${wizard.practice ? `<p class="practice-note">${tr('tut.practiceNote')}</p>` : ''}<h2 class="wizard-title">${s.label}</h2><div class="choice-grid">${s.kind === 'quantity' ? qty : cards + other}</div>
    ${custom}<button class="textbtn date-toggle" data-act="wizard-date">${tr('wiz.usingToday')}</button>`;
  $('dlg').querySelector('[data-act="wizard-back"]').hidden = wizard.step === 0;
  const next = $('dlg').querySelector('[data-act="wizard-next"]');
  next.textContent = wizard.step === WIZARD_STEPS.length - 1 ? tr('wiz.save') : tr('common.continue');
  next.hidden = s.kind !== 'quantity' && !wizard.other;
  if (window.TUTORIAL) TUTORIAL.event('wizard', {step: wizard.step, other: wizard.other, values: wizard.values}); // TUTORIAL
}
function wizardValue() {
  const s = WIZARD_STEPS[wizard.step];
  if (s.kind === 'quantity') return $('wizard-quantity').value.trim();
  if (wizard.other) return $('wizard-other-input').value.trim();
  return wizard.values[s.key] || '';
}
function wizardNext() {
  const s = WIZARD_STEPS[wizard.step], value = wizardValue();
  if (!value || (s.kind === 'quantity' && !(Number(value) > 0))) {
    $('err').textContent = s.kind === 'quantity' ? tr('wiz.errQty') : tr('wiz.errChoose');
    return;
  }
  wizard.values[s.key] = s.kind === 'quantity' ? Number(value) : value;
  wizard.other = false;
  if (wizard.step < WIZARD_STEPS.length - 1) { wizard.step++; renderWizard(); return; }
  if (wizard.practice) { $('dlg').close(); if (window.TUTORIAL) TUTORIAL.event('practice-done'); return; } // TUTORIAL: practice never saves
  saveEntry();
}
function wizardBack() {
  if (wizard.step > 0) { wizard.step--; wizard.other = false; renderWizard(); }
}
function validateRequired(ids) {
  let first = null;
  ids.forEach(id => {
    const field = $(id);
    const invalid = !field.value.trim() || !field.checkValidity();
    field.classList.toggle('invalid', invalid);
    if (invalid && !first) first = field;
  });
  if (first) {
    first.focus();
    return false;
  }
  return true;
}
let saving = false;
async function saveEntry() {
  if (saving) return;
  saving = true;
  try {
    const v = wizard.values, e = {date: wizard.date, item: v.item, color: v.color || 'Any', size: v.size || 'Any',
      client: v.client || 'Unknown', sewer: demoMode ? me.name : (remote() ? me.name : ''), qty: Number(v.qty)};
    const r = currentRate(e);
    e.price = r.price; e.pay = r.pay;
    if (isLocked(e.date)) { $('err').textContent = tr('err.weekFinal'); return; }

    if (!remote()) {
      e.id = Date.now(); entries.push(e);
      [['item', e.item], ['color', e.color], ['size', e.size], ['supplier', e.client]].forEach(([kind, value]) => {
        if (!catalog[kind].includes(value)) catalog[kind].push(value);
      });
      if (!demoMode) { saveEntries(); saveLocalSetup(); }
      logWeek = weekStart(parse(e.date)); $('dlg').close(); render();
      return;
    }

    const sewerId = isOwner() && v.sewer_id ? v.sewer_id : me.id;
    const sw = people.find(p => p.id === sewerId);
    const tmp = {...e, id: 'tmp-' + Date.now(), sewer_id: sewerId, sewer: sw ? sw.name : me.name};

    // show it and close the modal right away
    entries.push(tmp);
    logWeek = weekStart(parse(e.date));
    $('dlg').close(); render();

    const {error} = await sb.from('entries').insert({organization_id: organization.id, created_by: me.id, date: e.date, item: e.item,
      color: e.color, size: e.size, client: e.client, qty: e.qty, price: e.price, pay: e.pay, sewer_id: sewerId});
    if (error) {
      entries = entries.filter(x => x.id !== tmp.id);
      render();
      alert(tr('err.saveEntry') + error.message);
      return;
    }

    const additions = [['item', e.item], ['color', e.color], ['size', e.size], ['supplier', e.client]]
      .filter(([kind, value]) => !catalog[kind].includes(value))
      .map(([kind, value]) => ({kind, value, organization_id: organization.id, created_by: me.id}));
    if (additions.length) {
      const {error: catalogError} = await sb.from('tally_catalog_values').upsert(additions, {onConflict:'organization_id,kind,value'});
      if (catalogError) console.warn('Catalog not updated:', catalogError.message); // entry is saved, so don't treat as failure
    }

    entries = entries.filter(x => x.id !== tmp.id);
    await refresh();
    render();
  } finally {
    saving = false;
  }
}

document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-act],[data-view]');
  if (!b) return;
  const d = b.dataset;
  if (d.act !== 'ask') pendingDel = null;
  if (d.view) {
    if (view === d.view) return;
    view = d.view;
    sel = null;
    swSel = null;
    spSel = null;
    pendingDel = null;
  }
  else if (d.act === 'add') { openDialog(); return; }
  else if (d.act === 'cancel' || d.act === 'close-wizard') { $('dlg').close(); return; }
  else if (d.act === 'wizard-choice') {
    wizard.values[d.key] = d.value;
    wizard.other = false;
    if (d.key === 'client') {
      delete wizard.values.item;
      delete wizard.values.color;
      delete wizard.values.size;
    }
    wizardNext();
    return;
  }
  else if (d.act === 'wizard-other') { wizard.other = true; renderWizard(); return; }
  else if (d.act === 'wizard-next') { wizardNext(); return; }
  else if (d.act === 'wizard-back') { wizardBack(); return; }
  else if (d.act === 'wizard-date') {
    const date = prompt(tr('wiz.datePrompt'), wizard.date);
    if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) { wizard.date = date; renderWizard(); }
    return;
  }
  else if (d.act === 'save') { saveEntry(); return; }
  else if (d.act === 'rate-add') { addRateFlow(); return; }
  else if (d.act === 'rate-edit') { openRateDialog(d.supplier, d.item, d.size); return; }
  else if (d.act === 'rate-cancel') { $('rate-dlg').close(); return; }
  else if (d.act === 'fin-open') { openFinalizeSheet(); return; }
  else if (d.act === 'reopen-open') { openReopenSheet(); return; }
  else if (d.act === 'fin-close') { $('fin-dlg').close(); return; }
  else if (d.act === 'fin-go') { runSheet('fin-go', 'Finalizingâ€¦', finalizeWeek); return; }
  else if (d.act === 'reopen-go') { runSheet('reopen-go', 'Reopeningâ€¦', reopenWeek); return; }
  else if (d.act === 'slip') { if (window.TUTORIAL && TUTORIAL.interceptDownload()) return; /* TUTORIAL */ downloadSlip(d); return; }
  else if (d.act === 'sup-slip') { downloadSupplierSlip(d); return; }
  else if (d.act === 'sum') { if (window.TUTORIAL && TUTORIAL.interceptDownload()) return; /* TUTORIAL */ downloadSummary(); return; }
  else if (d.act === 'rate-save') { saveRate(); return; }
  else if (d.act === 'catalog-add') { addCatalogValue(d.kind); return; }
  else if (d.act === 'ask') pendingDel = d.id;
  else if (d.act === 'del') { removeEntry(d.id); return; }
  else if (d.act === 'auth-go') { authGo(); return; }
  else if (d.act === 'auth-google') { authGoogle(); return; }
  else if (d.act === 'auth-resend') { resendConfirmation(); return; }
  else if (d.act === 'auth-back') { hideConfirmation(); setAuthMode('login'); return; }
  else if (d.act === 'auth-test-confirm') { enterAuthTestWorkspace(); return; }
  else if (d.act === 'create-org') { showCreateOrganization(); return; }
  else if (d.act === 'create-submit') { createOrganization(); return; }
  else if (d.act === 'join-org') { showJoinOrganization(); return; }
  else if (d.act === 'join-submit') { joinOrganization(); return; }
  else if (d.act === 'scan-invite') { scanInvite(); return; }
  else if (d.act === 'scan-close') { closeScanner(); return; }
  else if (d.act === 'onboarding-back') { showOnboarding(); return; }
  else if (d.act === 'name-submit') { saveName(); return; }
  else if (d.act === 'onboarding-exit') { exitOnboarding(); return; }
  else if (d.act === 'onboarding-close') { hideOnboarding(); return; }
  else if (d.act === 'invite') { createInvite(); return; }
  else if (d.act === 'demo-data') { tryDemoData(); return; }
  else if (d.act === 'demo-exit') { exitDemoData(); return; }
  else if (d.act === 'auth-mode') { setAuthMode(authMode === 'login' ? 'signup' : 'login'); return; }
  else if (d.act === 'logout') { logout(); return; }
  else if (d.act === 'settings-back') { view = settingsFrom || 'log'; sel = null; swSel = null; spSel = null; pendingDel = null; }
  else if (d.act === 'settings-section') { settingsSection = d.v; }
  else if (d.act === 'brand') { if (view !== 'settings') return; view = settingsFrom || 'log'; sel = null; swSel = null; spSel = null; pendingDel = null; }
  else if (d.act === 'settings') { if (view !== 'settings') settingsFrom = view; view = 'settings'; settingsSection = 'general'; sel = null; swSel = null; spSel = null; pendingDel = null; }
  else if (d.act === 'set-lang') { I18N.setLang(d.v); }
  else if (d.act === 'set-textsize') { I18N.setTextSize(d.v); }
  else if (d.act === 'set-name') { saveSettingsName(); return; }
  else if (d.act === 'tutorial-start') { if (window.TUTORIAL) TUTORIAL.start('main'); return; } // TUTORIAL
  else if (d.act === 'week' || d.act === 'day') {
    const t = d.act, same = sel && sel.t === t && sel.d === d.d;
    sel = same ? null : {t, d: d.d};
    if (window.TUTORIAL) TUTORIAL.event('select', {t}); // TUTORIAL
  }
  else if (d.act === 'lw') logWeek = addDays(logWeek, 7 * Number(d.d));
  else if (d.act === 'sw') swWeek = addDays(swWeek, 7 * Number(d.d));
  else if (d.act === 'sewer') { openReceipt('sewer', d.n); if (window.TUTORIAL) TUTORIAL.event('receipt'); /* TUTORIAL */ return; }
  else if (d.act === 'receipt-close') { $('receipt-dlg').close(); return; }
  else if (d.act === 'supplier') { openReceipt('supplier', d.n); if (window.TUTORIAL) TUTORIAL.event('receipt'); /* TUTORIAL */ return; }
  else if (d.act === 'sp') spWeek = addDays(spWeek, 7 * Number(d.d));
  else if (d.act === 'mshift') { month = new Date(month.getFullYear(), month.getMonth() + Number(d.d), 1); sel = null; }
  render();
});
document.addEventListener('input', ev => {
  if (ev.target.matches('.in')) ev.target.classList.remove('invalid');
  if (ev.target.id === 'join-token') {
    const digits = ev.target.value.replace(/\D/g, '').slice(0, 6);
    ev.target.value = digits.length > 3 ? `${digits.slice(0, 3)}-${digits.slice(3)}` : digits;
  }
});
document.addEventListener('keydown', ev => {
  if (ev.key !== 'Enter' || ev.target.tagName !== 'INPUT') return;
  if (ev.target.closest('#auth')) {
    ev.preventDefault();
    authGo();
  } else if (ev.target.id === 'profile-name-in') {
    ev.preventDefault();
    saveName();
  } else if (ev.target.closest('#dlg')) {
    ev.preventDefault();
    wizardNext();
  } else if (ev.target.closest('#rate-dlg')) {
    ev.preventDefault();
    saveRate();
  }
});
let editingRate = null;
function openRateDialog(supplier = '', item = '', size = '') {
  editingRate = {supplier, item, size};
  const r = rates.find(x => rateKey(x.supplier, x.item, x.size) === rateKey(supplier, item, size));
  $('rate-context').textContent = `${supplier || 'Supplier'} Â· ${item || 'Item'} Â· ${size || 'Size'}`;
  $('r-price').value = r ? r.price : '';
  $('r-pay').value = r ? r.pay : '';
  $('rate-err').textContent = '';
  $('rate-dlg').showModal();
  if (window.TUTORIAL) TUTORIAL.event('rate-open'); // TUTORIAL
}
function addRateFlow() {
  const supplier = prompt(tr('prompt.supplier'));
  if (!supplier || !supplier.trim()) return;
  const item = prompt(tr('prompt.item'));
  if (!item || !item.trim()) return;
  const size = prompt(tr('prompt.size'));
  if (!size || !size.trim()) return;
  openRateDialog(supplier.trim(), item.trim(), size.trim());
}
async function saveRate() {
  const price = Number($('r-price').value), pay = Number($('r-pay').value);
  if (!editingRate || !(price >= 0) || !(pay >= 0) || $('r-price').value === '' || $('r-pay').value === '') {
    $('rate-err').textContent = tr('rate.errBoth'); return;
  }
  const r = {...editingRate, price, pay};
  const existing = rates.findIndex(x => rateKey(x.supplier, x.item, x.size) === rateKey(r.supplier, r.item, r.size));
  const previousRate = existing >= 0 ? {...rates[existing]} : null;
  if (existing >= 0) rates[existing] = {...rates[existing], ...r}; else rates.push(r);
  const start = ymd(weekStart(new Date()));
  const inCurrentWeek = e => e.date >= start && e.date <= ymd(addDays(parse(start), 6)) &&
    rateKey(e.client, e.item, e.size) === rateKey(r.supplier, r.item, r.size);
  const affected = entries.filter(e => inCurrentWeek(e) && !isLocked(e.date));
  const previousEntries = affected.map(e => ({e, price:e.price, pay:e.pay}));
  affected.forEach(e => { e.price = price; e.pay = pay; });
  if (remote()) {
    const {error} = await sb.from('tally_rates').upsert({organization_id:organization.id, supplier:r.supplier, item:r.item, size:r.size, price, pay, created_by:me.id},
      {onConflict:'organization_id,supplier,item,size'});
    if (error) {
      if (previousRate) rates[existing] = previousRate; else rates.splice(rates.length - 1, 1);
      previousEntries.forEach(x => { x.e.price = x.price; x.e.pay = x.pay; });
      $('rate-err').textContent = error.message; return;
    }
    if (affected.length) {
      const ids = affected.map(e => e.id);
      const {error: updateError} = await sb.from('entries').update({price, pay}).in('id', ids);
      if (updateError) {
        if (previousRate) rates[existing] = previousRate; else rates.splice(rates.length - 1, 1);
        previousEntries.forEach(x => { x.e.price = x.price; x.e.pay = x.pay; });
        $('rate-err').textContent = updateError.message; return;
      }
    }
  } else if (!demoMode) { saveEntries(); saveLocalSetup(); }
  if (window.TUTORIAL) TUTORIAL.event('rate-saved'); // TUTORIAL
  $('rate-dlg').close(); render();
}
async function addCatalogValue(kind) {
  const label = kind === 'supplier' ? 'supplier' : kind;
  const value = prompt(`Add a new ${label}:`);
  if (!value || !value.trim()) return;
  const clean = value.trim();
  if (!catalog[kind].some(v => v.toLowerCase() === clean.toLowerCase())) catalog[kind].push(clean);
  if (remote()) {
    const {error} = await sb.from('tally_catalog_values').insert({organization_id:organization.id, kind, value:clean, created_by:me.id});
    if (error && error.code !== '23505') { alert(tr('err.addOption') + error.message); return; }
  } else if (!demoMode) saveLocalSetup();
  render();
}
