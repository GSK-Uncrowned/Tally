// ---- Cloud (Supabase) ----
const canDelete = () => isOwner();
let authMode = 'login';
let nameConfirmedFor = null;
function showOnboarding() {
  hideLoading();
  $('onboarding').hidden = false;
  $('onboarding-status').textContent = '';
  if (nameConfirmedFor === me.id) showOnboardingChoices(); else showNameStep();
}
// First step for every new account: confirm the name teammates will see (Google names are not always real names)
function showNameStep() {
  $('onboarding-title').textContent = tr('onb.nameQ');
  document.querySelector('.onboarding-panel').classList.add('name-mode');
  $('onboarding-content').innerHTML = `<div class="onboarding-form">
    <input class="in" id="profile-name-in" aria-label="${tr('auth.name')}" placeholder="${tr('onb.nameLabel')}" autocomplete="name" maxlength="80" value="${esc(me.name || '')}">
    <button class="primary" data-act="name-submit">${tr('common.continue')}</button>
  </div>`;
  $('profile-name-in').focus();
}
async function saveName() {
  const input = $('profile-name-in'), name = input.value.trim().replace(/\s+/g, ' ');
  if (name.length < 2) { input.classList.add('invalid'); $('onboarding-status').textContent = tr('settings.name.short'); return; }
  input.classList.remove('invalid');
  $('onboarding-status').textContent = '';
  if (name !== me.name) {
    let ok = false;
    const r = await sb.from('profiles').update({name}).eq('id', me.id).select('id');
    if (!r.error && r.data && r.data.length) ok = true;
    else {
      const f = await sb.rpc('set_profile_name', {new_name: name});
      if (!f.error) ok = true; else $('onboarding-status').textContent = tr('settings.name.fail') + f.error.message;
    }
    if (!ok) return;
    me.name = name;
  }
  nameConfirmedFor = me.id;
  showOnboardingChoices();
}
function showOnboardingChoices() {
  $('onboarding-title').textContent = tr('onb.title');
  document.querySelector('.onboarding-panel').classList.remove('name-mode');
  $('onboarding-content').innerHTML = `<div class="onboarding-actions">
    <button class="onboarding-card create-card" data-act="create-org"><span class="onboarding-icon">ï¼‹</span><span><strong>${tr('onb.create')}</strong></span><span class="onboarding-arrow">â†’</span></button>
    <button class="onboarding-card join-card" data-act="join-org"><span class="onboarding-icon">âŒ</span><span><strong>${tr('onb.join')}</strong></span><span class="onboarding-arrow">â†’</span></button>
  </div>`;
  if (pendingInvite) showJoinOrganization();
}
function hideOnboarding() {
  $('onboarding').hidden = true;
  const panel = document.querySelector('.onboarding-panel');
  const x = panel.querySelector('.onboarding-close');
  panel.classList.remove('invite-mode', 'name-mode');
  x.dataset.act = 'onboarding-exit';
  x.setAttribute('aria-label', tr('onb.exit'));
  $('onboarding-title').textContent = tr('onb.title');
}
async function exitOnboarding() {
  if (cloud) await sb.auth.signOut();
  me = null;
  organization = null;
  entries = [];
  people = [];
  profileNames.clear();
  hideOnboarding();
  setAuthMode('login');
  showAuth();
}
function showCreateOrganization() {
  $('onboarding-content').innerHTML = `<div class="onboarding-form">
    <label class="required" for="organization-name">${tr('onb.orgName')}</label>
    <input class="in" id="organization-name" placeholder="${tr('onb.orgPh')}" maxlength="120" autofocus>
    <button class="primary" data-act="create-submit">${tr('onb.createBtn')}</button>
    <button class="textbtn" data-act="onboarding-back">${tr('common.back')}</button>
  </div>`;
}
async function createOrganization() {
  const name = $('organization-name').value.trim();
  if (!name) {
    $('organization-name').classList.add('invalid');
    $('onboarding-status').textContent = tr('onb.errName');
    return;
  }
  $('onboarding-status').textContent = '';
  showBusy(tr('onb.creating'));
  const {data, error} = await sb.rpc('create_organization', {organization_name: name.trim()});
  if (error) { hideBusy(); $('onboarding-status').textContent = error.message; return; }
  organization = data;
  await enter();
}
function showJoinOrganization() {
  $('onboarding-content').innerHTML = `<div class="onboarding-form">
    <label class="required" for="join-token">${tr('onb.codeLabel')}</label>
    <input class="in invite-code-input" id="join-token" inputmode="numeric" maxlength="7" placeholder="000-000" value="${esc(pendingInvite)}">
    <button class="primary" data-act="join-submit">${tr('onb.joinBtn')}</button>
    <button class="btn" data-act="scan-invite">${tr('onb.scan')}</button>
    <button class="textbtn" data-act="onboarding-back">${tr('common.back')}</button>
  </div>`;
}
async function stopScanner() {
  const s = window.tallyQrScanner;
  window.tallyQrScanner = null;
  if (!s) return;
  try { await s.stop(); } catch (e) {}
  try { s.clear(); } catch (e) {}
}
let scanTimer = null;
function closeScanner() {
  clearTimeout(scanTimer);
  $('scan-modal').hidden = true;
  document.querySelector('.scan-panel').classList.remove('done');
  stopScanner();
}
function scanSuccess() {
  stopScanner();
  document.querySelector('.scan-panel').classList.add('done');
  clearTimeout(scanTimer);
  scanTimer = setTimeout(() => { closeScanner(); joinOrganization(); }, 1900);
}
function scanInvite() {
  if (typeof Html5Qrcode !== 'function') {
    $('onboarding-status').textContent = tr('onb.qrNo');
    return;
  }
  $('scan-status').textContent = '';
  $('scan-modal').hidden = false;
  const scanner = new Html5Qrcode('qr-reader');
  window.tallyQrScanner = scanner;
  scanner.start(
    {facingMode: 'environment'},
    {fps: 10, qrbox: 200, aspectRatio: 1},
    text => {
      if (window.tallyQrScanner !== scanner) return;
      const digits = text.replace(/\D/g, '').slice(-6);
      if (digits.length !== 6) {
        $('scan-status').textContent = tr('onb.qrBad');
        return;
      }
      $('join-token').value = `${digits.slice(0, 3)}-${digits.slice(3)}`;
      scanSuccess();
    },
    () => {}
  ).catch(error => {
    closeScanner();
    $('onboarding-status').textContent = tr('onb.camera');
    console.error('Could not start QR scanner:', error);
  });
}
let joinCooldownTimer = null;
function startJoinCooldown(seconds) {
  clearInterval(joinCooldownTimer);
  const btn = document.querySelector('[data-act="join-submit"]');
  const status = $('onboarding-status');
  let left = Math.ceil(seconds);
  const tick = () => {
    if (left <= 0) {
      clearInterval(joinCooldownTimer);
      if (btn) btn.disabled = false;
      status.textContent = '';
      return;
    }
    const m = Math.floor(left / 60), s = String(left % 60).padStart(2, '0');
    status.textContent = `Too many wrong codes. Try again in ${m}:${s}.`;
    if (btn) btn.disabled = true;
    left--;
  };
  tick();
  joinCooldownTimer = setInterval(tick, 1000);
}

async function joinOrganization() {
  const input = $('join-token'), status = $('onboarding-status');
  const token = input.value.replace(/\D/g, '');
  input.classList.remove('invalid');
  if (!/^\d{6}$/.test(token)) {
    input.classList.add('invalid');
    status.textContent = tr('onb.sixDigits');
    return;
  }
  status.textContent = '';
  showBusy(tr('onb.joining'));
  const {data, error} = await sb.rpc('accept_organization_invite', {raw_token: token});
  if (error) { hideBusy(); status.textContent = error.message; return; }
  if (!data || !data.ok) {
    hideBusy();
    if (data && data.reason === 'locked') { startJoinCooldown(data.retry_after); return; }
    input.classList.add('invalid');
    input.focus();
    if (data && data.retry_after) startJoinCooldown(data.retry_after);
    else status.textContent = `That code is invalid or expired. ${data ? data.attempts_left : 0} tries left before a cooldown.`;
    return;
  }
  organization = data.organization;
  pendingInvite = '';
  await enter();
}
let inviteCache = null, inviting = false;
function openInviteModal() {
  const panel = document.querySelector('.onboarding-panel');
  const x = panel.querySelector('.onboarding-close');
  panel.classList.add('invite-mode');
  x.dataset.act = 'onboarding-close'; // in this view the corner X only closes the modal (the normal one signs out)
  x.setAttribute('aria-label', 'Close');
  $('onboarding-title').textContent = tr('inv.title');
  $('onboarding-status').textContent = '';
  $('onboarding-content').innerHTML = '<div class="invite-code-display"><span>' + tr('inv.code') + '</span><div class="invite-qr invite-wait">' + loaderHTML('Tally', true) + '</div><strong>Â·Â·Â·</strong></div>';
  $('onboarding').hidden = false;
}
function showInvite(token, expiresAt) {
  const displayCode = `${token.slice(0, 3)}-${token.slice(3)}`;
  const until = new Date(expiresAt).toLocaleString([], {weekday: 'short', hour: 'numeric', minute: '2-digit'});
  navigator.clipboard && navigator.clipboard.writeText(displayCode).catch(() => {});
  $('onboarding-content').innerHTML = `<div class="invite-code-display"><span>${tr('inv.code')}</span><div class="invite-qr" id="invite-qr"></div><strong>${esc(displayCode)}</strong><small>Scan this QR code or share the six-digit code. Valid until ${until}.</small></div>`;
  if (typeof QRCode === 'function') {
    new QRCode($('invite-qr'), {text: token, width: 180, height: 180});
  }
}
async function createInvite() {
  if (!organization || !organization.id) {
    $('onboarding-status').textContent = tr('err.orgNotLoaded');
    $('onboarding').hidden = false;
    return;
  }
  if (inviting) return;
  openInviteModal(); // open right away, fill in the code when it arrives
  if (inviteCache && inviteCache.org === organization.id && new Date(inviteCache.expires) > new Date()) {
    showInvite(inviteCache.token, inviteCache.expires); // same code for 24 hours, no need to ask Supabase again
    return;
  }
  inviting = true;
  try {
    const {data, error} = await sb.rpc('create_organization_invite', {target_organization: organization.id});
    if (error || !data || !data[0] || !data[0].invite_token) {
      hideOnboarding();
      alert(tr('err.invite') + (error ? error.message : 'Supabase returned no invite token.'));
      return;
    }
    inviteCache = {org: organization.id, token: data[0].invite_token, expires: data[0].expires_at};
    showInvite(inviteCache.token, inviteCache.expires);
  } finally {
    inviting = false;
  }
}
function showAuth(msg) {
  hideLoading();
  document.body.classList.add('auth-screen');
  $('topbar').hidden = true;
  $('auth').hidden = false;
  $('confirm-modal').hidden = true;
  $('a-err').textContent = msg || '';
}
function showAuthError(message, ids = []) {
  showAuth(message);
  ids.forEach(id => $(id).classList.add('invalid'));
  const box = document.querySelector('.authbox');
  box.classList.remove('shake');
  void box.offsetWidth;
  box.classList.add('shake');
}
function hideAuth() {
  hideLoading();
  document.body.classList.remove('auth-screen');
  $('auth').hidden = true;
}
function setAuthMode(m) {
  authMode = m;
  hideConfirmation();
  $('a-title').textContent = m === 'signup' ? tr('auth.createTitle') : tr('auth.welcome');
  $('a-go').textContent = m === 'signup' ? tr('auth.signup') : tr('auth.login');
  $('a-switch').innerHTML = m === 'signup' ? tr('auth.switchToLogin') : tr('auth.switchToSignup');
  $('a-sub').textContent = m === 'signup' ? tr('auth.createTitle') : tr('auth.loginSub');
  $('a-err').textContent = '';
}
function confirmationRedirectUrl() {
  return window.location.origin + window.location.pathname;
}
function showConfirmation(email) {
  const panel = document.querySelector('.confirm-panel');
  panel.classList.remove('loading');
  $('confirm-icon').textContent = 'âœ‰';
  $('confirm-title').textContent = tr('auth.checkEmail');
  $('confirm-message').innerHTML = tr('auth.confirmMsg');
  $('confirm-email').textContent = email;
  $('confirm-actions').hidden = false;
  document.querySelector('[data-act="auth-test-confirm"]').hidden = !authTest;
  $('confirm-status').textContent = '';
  $('confirm-modal').hidden = false;
  $('a-err').textContent = '';
}
function showConfirmationLoading(email) {
  const panel = document.querySelector('.confirm-panel');
  panel.classList.add('loading');
  $('confirm-icon').innerHTML = loaderHTML('Tally', true);
  $('confirm-title').textContent = tr('auth.creating');
  $('confirm-message').textContent = tr('auth.settingUp').replace('{email}', email);
  $('confirm-actions').hidden = true;
  $('confirm-status').textContent = '';
  $('confirm-modal').hidden = false;
}
function hideConfirmation() {
  const panel = document.querySelector('.confirm-panel');
  panel.classList.remove('loading');
  $('confirm-actions').hidden = false;
  document.querySelector('[data-act="auth-test-confirm"]').hidden = true;
  $('confirm-modal').hidden = true;
}
function enterAuthTestWorkspace() {
  hideConfirmation();
  document.body.classList.remove('auth-screen');
  $('auth').hidden = true;
  me = {id: 'auth-test-user', name: 'Test user', role: 'owner'};
  organization = {id: 'auth-test-org', name: 'Test organization'};
  entries = [];
  deriveLocalRates();
  view = 'log';
  render();
}
async function resendConfirmation() {
  const email = $('confirm-email').textContent.trim();
  if (!email) return;
  if (authTest) {
    $('confirm-status').textContent = 'Test mode: no email was sent.';
    return;
  }
  const button = document.querySelector('[data-act="auth-resend"]');
  button.disabled = true;
  $('confirm-status').textContent = 'Sendingâ€¦';
  const {error} = await sb.auth.resend({type: 'signup', email, options: {emailRedirectTo: confirmationRedirectUrl()}});
  button.disabled = false;
  $('confirm-status').textContent = error ? error.message : tr('auth.resent');
}
async function fetchAllEntries() {
  const PAGE = 1000; // Supabase returns at most 1000 rows per request, so load in pages
  let all = [];
  for (let from = 0; ; from += PAGE) {
    const {data, error} = await sb.from('entries')
      .select('id, organization_id, created_by, date, item, color, size, qty, client, price, pay, sewer_id, profiles(name)')
      .eq('organization_id', organization.id)
      .order('date', {ascending: false})
      .order('id', {ascending: false})
      .range(from, from + PAGE - 1);
    if (error) return {error};
    all = all.concat(data);
    if (data.length < PAGE) break;
  }
  return {data: all};
}
async function refresh() {
  const {data, error} = await fetchAllEntries();
  if (error) { alert(tr('err.loadEntries') + error.message); return; }
  profileNames.clear();
  data.forEach(r => {
    if (r.sewer_id && r.profiles && r.profiles.name) profileNames.set(r.sewer_id, r.profiles.name);
  });
  entries = data.map(entryFromRow);
  const [rateRes, catalogRes] = await Promise.all([
    sb.from('tally_rates').select('supplier, item, size, price, pay').eq('organization_id', organization.id),
    sb.from('tally_catalog_values').select('kind, value').eq('organization_id', organization.id).order('value')
  ]);
  if (rateRes.error) { alert(tr('err.loadRates') + rateRes.error.message); return; }
  if (catalogRes.error) { alert(tr('err.loadCatalog') + catalogRes.error.message); return; }
  rates = rateRes.data || [];
  catalog = {item: [], color: [], size: [], supplier: []};
  (catalogRes.data || []).forEach(x => { if (catalog[x.kind]) catalog[x.kind].push(x.value); });
  enrichEntries();
  await loadPeriods();
}
function entryFromRow(r) {
  return {id: r.id, organization_id:r.organization_id, created_by:r.created_by, sewer_id:r.sewer_id, date: r.date, item: r.item, color: r.color, size: r.size, qty: r.qty, client: r.client,
    price: Number(r.price), pay: Number(r.pay),
    sewer: r.profiles ? r.profiles.name : (r.sewer_id === me.id ? me.name : profileNames.get(r.sewer_id) || 'Unknown sewer')};
}
async function loadRealtimeProfile(sewerId) {
  if (!sewerId || profileNames.has(sewerId)) return profileNames.get(sewerId) || 'Unknown sewer';
  const {data, error} = await sb.from('profiles').select('name').eq('id', sewerId).single();
  if (error) {
    console.error('Could not load the sewer profile for a realtime entry:', error);
    return 'Unknown sewer';
  }
  profileNames.set(sewerId, data.name);
  return data.name;
}
async function applyRealtimeEntry(payload) {
  if (demoMode) return;
  const row = payload.eventType === 'DELETE' ? payload.old : payload.new;
  if (!row) return;
  const index = entries.findIndex(e => String(e.id) === String(row.id));
  if (payload.eventType === 'DELETE') {
    if (index >= 0) entries.splice(index, 1);
  } else {
    const next = entryFromRow(row);
    if (index >= 0) entries[index] = {...entries[index], ...next};
    else entries.push(next);
    if (row.sewer_id && !profileNames.has(row.sewer_id)) {
      next.sewer = await loadRealtimeProfile(row.sewer_id);
      const currentIndex = entries.findIndex(e => String(e.id) === String(row.id));
      if (currentIndex >= 0) entries[currentIndex].sewer = next.sewer;
    }
  }
  entries.sort((a, b) => b.date.localeCompare(a.date) || Number(b.id) - Number(a.id));
  render();
}
function applyRealtimeRate(payload) {
  if (demoMode) return;
  const row = payload.eventType === 'DELETE' ? payload.old : payload.new;
  if (!row) return;
  const key = rateKey(row.supplier, row.item, row.size);
  const index = rates.findIndex(r => rateKey(r.supplier, r.item, r.size) === key);
  if (payload.eventType === 'DELETE') {
    if (index >= 0) rates.splice(index, 1);
  } else {
    const next = {supplier: row.supplier, item: row.item, size: row.size, price: Number(row.price), pay: Number(row.pay)};
    if (index >= 0) rates[index] = next; else rates.push(next);
  }
  enrichEntries();
  render();
}
function applyRealtimeCatalog(payload) {
  if (demoMode) return;
  const row = payload.eventType === 'DELETE' ? payload.old : payload.new;
  if (!row || !catalog[row.kind]) return;
  if (payload.eventType === 'DELETE') {
    catalog[row.kind] = catalog[row.kind].filter(value => value !== row.value);
  } else if (!catalog[row.kind].includes(row.value)) {
    catalog[row.kind].push(row.value);
  }
  render();
}
function subscribeRealtime() {
  if (!cloud || !me) return;
  if (realtimeChannel) sb.removeChannel(realtimeChannel);
  realtimeState = 'CONNECTING';
  realtimeChannel = sb.channel(`tally:${me.id}`)
    .on('postgres_changes', {event: '*', schema: 'public', table: 'entries'}, applyRealtimeEntry)
    .on('postgres_changes', {event: '*', schema: 'public', table: 'tally_rates'}, applyRealtimeRate)
    .on('postgres_changes', {event: '*', schema: 'public', table: 'tally_catalog_values'}, applyRealtimeCatalog)
    .on('postgres_changes', {event: '*', schema: 'public', table: 'salary_periods'}, async () => { if (!demoMode) { await loadPeriods(); render(); } })
    .subscribe(status => {
      realtimeState = status;
      renderTopbar();
      if (!demoMode && (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT')) refresh();
    });
}
async function unsubscribeRealtime() {
  if (realtimeChannel) await sb.removeChannel(realtimeChannel);
  realtimeChannel = null;
  realtimeState = 'DISCONNECTED';
}
async function enter() {
  const word = $('busy').hidden ? '' : busyText; // keep "Creating/Joining organization" on screen while the app loads
  hideAuth();
  renderLoading(word);
  const {data: u} = await sb.auth.getUser();
  if (!u || !u.user || !u.user.id) {
    showAuth(tr('err.session'));
    return;
  }
  const {data: p, error} = await sb.from('profiles').select('id, name, role, organization_id, active').eq('id', u.user.id).single();
  if (error || !p || p.active === false) {
    await sb.auth.signOut();
    showAuth('Could not load your profile. Make sure your Supabase profiles table and signup trigger are configured.');
    return;
  }
  if (!p.organization_id || !p.role) {
    me = p;
    hideAuth();
    showOnboarding();
    return;
  }
  const {data: org, error: orgError} = await sb.from('organizations').select('id, name, created_by').eq('id', p.organization_id).single();
  if (orgError || !org) {
    showAuth(tr('err.orgLoad'));
    return;
  }
  if (!org.id) {
    showAuth(tr('err.orgIncomplete'));
    return;
  }
  organization = org;
  me = p;
  const {data: memberRows} = await sb.from('profiles').select('id, name, role, active').eq('organization_id', organization.id).eq('active', true);
  people = memberRows || [p];
  profileNames.set(p.id, p.name);
  await refresh();
  subscribeRealtime();
  hideAuth(); hideOnboarding(); view = isOwner() ? 'log' : 'my-log'; render();
  if (window.TUTORIAL) TUTORIAL.autoStart({id: me.id, role: me.role, demo: demoMode}); // TUTORIAL
}
async function authGo() {
  const email = $('a-email').value.trim(), password = $('a-pass').value;
  const authFields = ['a-email', 'a-pass'];
  if (!validateRequired(authFields)) return;
  if (!email || password.length < 6) {
    if (password.length < 6) $('a-pass').classList.add('invalid');
    $('a-err').textContent = authMode === 'signup' ? tr('auth.errSignup') : tr('auth.errLogin'); return;
  }
  if (authTest) {
    if (authMode === 'signup') {
      showConfirmationLoading(email);
      window.setTimeout(() => showConfirmation(email), 900);
    } else {
      enterAuthTestWorkspace();
    }
    return;
  }
  try {
    if (authMode === 'signup') showConfirmationLoading(email);
    const res = authMode === 'signup'
      ? await sb.auth.signUp({email, password, options: {emailRedirectTo: confirmationRedirectUrl()}})
      : await sb.auth.signInWithPassword({email, password});
    if (res.error) {
      const fields = authMode === 'login' ? ['a-email', 'a-pass'] : ['a-email'];
      showAuthError(res.error.message, fields);
      return;
    }
    if (!res.data.session) { showAuth(); showConfirmation(email); return; }
    renderLoading();
    await enter();
  } catch (e) {
    hideConfirmation();
    showAuth(tr('err.connect'));
  }
}
async function authGoogle() {
  if (authTest) {
    showConfirmationLoading('your Google account');
    window.setTimeout(enterAuthTestWorkspace, 900);
    return;
  }
  $('a-err').textContent = '';
  $('a-go').disabled = true;
  document.querySelector('[data-act="auth-google"]').disabled = true;
  const {error} = await sb.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: window.location.origin + window.location.pathname,
      queryParams: {prompt: 'select_account'}
    }
  });
  if (error) {
    $('a-go').disabled = false;
    document.querySelector('[data-act="auth-google"]').disabled = false;
    $('a-err').textContent = error.message;
  }
}
async function logout() {
  if (demoMode) { exitDemoData(); return; }
  if (!cloud) {
    me = null; entries = []; people = []; profileNames.clear(); organization = null;
    showAuth(); renderTopbar(); return;
  }
  await unsubscribeRealtime();
  await sb.auth.signOut();
  me = null; entries = []; people = []; profileNames.clear(); organization = null;
  setAuthMode('login'); showAuth(); renderTopbar();
}
async function removeEntry(id) {
  if (String(id).startsWith('tmp-')) return; // still saving, nothing to delete yet
  const removed = entries.find(e => e.id == id);
  if (!removed) return;
  if (isLocked(removed.date)) { alert(tr('err.deleteLocked')); return; }

  entries = entries.filter(e => e.id != id);
  pendingDel = null;
  render();

  if (!remote()) { if (!demoMode) saveEntries(); return; }

  const {data, error} = await sb.from('entries').delete().eq('id', id).select();
  if (error || !data || data.length === 0) {
    alert(error
      ? tr('err.delEntry') + error.message
      : tr('err.delPerm'));
    await refresh(); // resync with the real data instead of guessing
    render();
  }
}
async function boot() {
  if (authTest) { showAuth(); return; }
  if (!cloud) { me = {id: 'local-user', name: 'Local owner', role: 'owner'}; organization = {id: 'local-org', name: 'Local workspace'}; entries = loadEntries(); deriveLocalRates(); hideLoading(); render(); if (window.TUTORIAL) TUTORIAL.autoStart({id: me.id, role: me.role, demo: demoMode}); return; } // TUTORIAL
  renderLoading();
  try {
    const {data, error} = await withTimeout(sb.auth.getSession(), 8000, 'Supabase took too long to respond.');
    if (error) {
      if (/invalid api key/i.test(error.message || '')) {
        throw new Error('Supabase rejected the publishable API key in config.js. Replace it with the current key from Project Settings > API.');
      }
      throw error;
    }
    if (data.session) {
      await withTimeout(enter(), 12000, tr('err.workspaceLate'));
    } else {
      showAuth();
    }
  } catch (error) {
    console.error('Tally startup failed:', error);
    showAuth(error.message || tr('err.startup'));
  }
}
