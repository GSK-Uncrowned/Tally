// ---- Date helpers ----
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => { const t = new Date(d); t.setDate(t.getDate() + n); return t; };
const weekStart = d => { const t = parse(ymd(d)); return addDays(t, -((t.getDay() + 6) % 7)); }; // Monday
const short = d => d.toLocaleDateString(loc(), {month:'short', day:'numeric'});
const peso = n => {
  n = Math.round(n * 100) / 100;
  return 'Ã¢â€šÂ±' + (Number.isInteger(n) ? n.toLocaleString('en-PH') : n.toLocaleString('en-PH', {minimumFractionDigits: 2, maximumFractionDigits: 2}));
};
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const tr = k => I18N.t(k);
const loc = () => I18N.lang() === 'fil' ? 'fil-PH' : 'en-PH';
const DOW = () => ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map(d => tr('dow.' + d));
const cmp = e => e.qty * e.price;
const k = n => n >= 1000 ? (n / 1000).toFixed(n % 1000 ? 1 : 0) + 'k' : String(n);

async function sendMyEmail() {
  const response = await fetch('/api/send-email', {method: 'POST'});
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Email could not be sent.');
  return data;
}

// ---- Data layer (later: replace these two functions with Supabase calls) ----
const KEY = 'tally-entries-v2';
const RATE_KEY = 'tally-rates-v1';
const CATALOG_KEY = 'tally-catalog-v1';
function loadEntries() {
  try { const s = localStorage.getItem(KEY); if (s) return JSON.parse(s).filter(e => !e.demo).map(e => ({sewer:'', pay:0, ...e})); } catch (e) {}
  return [];
}
function saveEntries() { try { localStorage.setItem(KEY, JSON.stringify(entries)); } catch (e) {} }
function saveLocalSetup() {
  try { localStorage.setItem(RATE_KEY, JSON.stringify(rates)); localStorage.setItem(CATALOG_KEY, JSON.stringify(catalog)); } catch (e) {}
}
function deriveLocalRates() {
  const by = {};
  entries.forEach(e => {
    const key = rateKey(e.client, e.item, e.size);
    if (!key || by[key] || !(Number(e.price) >= 0) || !(Number(e.pay) >= 0)) return;
    by[key] = {supplier:e.client, item:e.item, size:e.size, price:Number(e.price), pay:Number(e.pay)};
  });
  rates = Object.values(by);
  catalog = {item: [], color: [], size: [], supplier: []};
  entries.forEach(e => {
    [['item', e.item], ['color', e.color], ['size', e.size], ['supplier', e.client]].forEach(([kind, value]) => {
      if (value && !catalog[kind].includes(value)) catalog[kind].push(value);
    });
  });
  try {
    const savedRates = JSON.parse(localStorage.getItem(RATE_KEY) || 'null');
    const savedCatalog = JSON.parse(localStorage.getItem(CATALOG_KEY) || 'null');
    if (Array.isArray(savedRates)) rates = savedRates;
    if (savedCatalog && typeof savedCatalog === 'object') Object.keys(catalog).forEach(k => {
      if (Array.isArray(savedCatalog[k])) catalog[k] = [...new Set([...catalog[k], ...savedCatalog[k]])];
    });
  } catch (e) {}
}

// ---- State ----
// Cloud mode turns on once config.js has real Supabase values; otherwise the app runs locally in the browser
const cloud = typeof SUPABASE_URL === 'string' && SUPABASE_URL.startsWith('https://') && !SUPABASE_URL.includes('YOUR');
const sb = cloud ? supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;
const authTest = ['localhost', '127.0.0.1'].includes(window.location.hostname) &&
  new URLSearchParams(window.location.search).has('auth-test');
let entries = [], me = null, people = [], organization = null, periods = {};
const profileNames = new Map();
let rates = [], catalog = {item: [], color: [], size: [], supplier: []};
let realtimeChannel = null, realtimeState = 'DISCONNECTED';
let demoMode = false, demoBackup = null;
let view = 'log', sel = null, month = new Date(), pendingDel = null, swWeek = weekStart(new Date()), swSel = null, spSel = null, logWeek = weekStart(new Date()), spWeek = weekStart(new Date());
let pendingInvite = new URLSearchParams(window.location.search).get('invite') || '';
const isOwner = () => me && me.role === 'owner';
const isSewer = () => me && me.role === 'sewer';
const remote = () => cloud && !demoMode;
let wizard = {step: 0, values: {}, date: ymd(new Date()), other: false};
month.setDate(1);

function rateKey(supplier, item, size) {
  return [supplier, item, size].map(v => String(v || '').trim().toLowerCase()).join('|');
}
function currentRate(e) {
  if (e.price !== undefined && e.price !== null && e.pay !== undefined && e.pay !== null) {
    return {price: Number(e.price) || 0, pay: Number(e.pay) || 0};
  }
  const r = rates.find(x => rateKey(x.supplier, x.item, x.size) === rateKey(e.client, e.item, e.size));
  return r ? {price: Number(r.price), pay: Number(r.pay)} : {price: Number(e.price) || 0, pay: Number(e.pay) || 0};
}
function enrichEntries() {
  entries.forEach(e => {
    const r = currentRate(e);
    e.price = Number(e.price) || r.price;
    e.pay = Number(e.pay) || r.pay;
  });
}
// ---- Finalized weeks (locked, with saved payslips) ----
const PKEY = 'tally-periods-v1';
const isLocked = d => !!periods[ymd(weekStart(parse(d)))];
function savePeriods() { try { localStorage.setItem(PKEY, JSON.stringify(periods)); } catch (e) {} }
async function loadPeriods() {
  if (demoMode) return;
  if (!cloud) { try { periods = JSON.parse(localStorage.getItem(PKEY) || '{}'); } catch (e) { periods = {}; } return; }
  const {data, error} = await sb.from('salary_periods').select('week_start, finalized_at, salary_statements(sewer_id, sewer_name, pieces, total, lines)').eq('organization_id', organization.id);
  periods = {};
  if (error) return; // the table may not exist yet: the app still works, weeks just can't be finalized
  (data || []).forEach(p => { periods[p.week_start] = {finalized_at: p.finalized_at, statements: p.salary_statements || []}; });
}
if (!cloud) loadPeriods();
function buildStatements(ws) {
  const a = ymd(ws), b = ymd(addDays(ws, 6)), by = {};
  entries.filter(e => e.date >= a && e.date <= b && e.sewer).forEach(e => {
    const k = e.sewer_id || e.sewer;
    const st = by[k] = by[k] || {sewer_id: e.sewer_id || null, sewer_name: e.sewer, pieces: 0, total: 0, rows: {}};
    const lk = [e.client, e.item, e.color, e.size, e.pay].join('|').toLowerCase();
    const l = st.rows[lk] = st.rows[lk] || {supplier: e.client, item: e.item, color: e.color, size: e.size, qty: 0, pay: e.pay};
    l.qty += e.qty; st.pieces += e.qty; st.total += e.qty * e.pay;
  });
  return Object.values(by).map(st => ({sewer_id: st.sewer_id, sewer_name: st.sewer_name, pieces: st.pieces, total: st.total,
    lines: Object.values(st.rows).sort((x, y) => textCmp(x.supplier, y.supplier) || textCmp(x.item, y.item))}));
}
async function finalizeWeek(ws) {
  const key = ymd(ws), statements = buildStatements(ws);
  if (remote()) {
    const {error} = await sb.rpc('finalize_week', {target_organization: organization.id, target_week: key, statements});
    if (error) { alert(tr('err.finalize') + error.message + '\n(If it mentions a missing function, run supabase-finalize.sql in Supabase first.)'); return false; }
    await loadPeriods();
  } else { periods[key] = {finalized_at: new Date().toISOString(), statements}; if (!demoMode) savePeriods(); }
  return true;
}
async function reopenWeek(ws) {
  const key = ymd(ws);
  if (remote()) {
    const {error} = await sb.rpc('reopen_week', {target_organization: organization.id, target_week: key});
    if (error) { alert(tr('err.reopen') + error.message); return false; }
    await loadPeriods();
  } else { delete periods[key]; if (!demoMode) savePeriods(); }
  return true;
}
const LOCKI = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
const DLI = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11M7 11l5 5 5-5M5 20h14"/></svg>';
const weekText = ws => short(ws) + ' Ã¢â‚¬â€œ ' + short(addDays(ws, 6));
function weekNav(act, s) {
  const cur = s >= weekStart(new Date()), p = periods[ymd(s)];
  const pill = p ? `<span class="wk-pill on">${LOCKI}Finalized Ã‚Â· ${short(new Date(p.finalized_at))}</span>` : `<span class="wk-pill">${cur ? tr('wk.inProgress') : tr('wk.notFinal')}</span>`;
  return `<div class="weekbar"><button class="wk-arr" data-act="${act}" data-d="-1" aria-label="${tr('aria.prev')}">Ã¢â‚¬Â¹</button>
    <div class="wl">${weekText(s)}<br>${pill}</div>
    <button class="wk-arr" data-act="${act}" data-d="1" aria-label="${tr('aria.next')}" ${cur ? 'disabled' : ''}>Ã¢â‚¬Âº</button></div>`;
}
function monthNav() {
  const current = new Date();
  const isCurrentMonth = month.getFullYear() === current.getFullYear() && month.getMonth() === current.getMonth();
  return `<div class="weekbar"><button class="wk-arr" data-act="mshift" data-d="-1" aria-label="${tr('aria.prevMonth')}">Ã¢â‚¬Â¹</button>
    <div class="wl">${month.toLocaleDateString(loc(), {month:'long', year:'numeric'})}</div>
    <button class="wk-arr" data-act="mshift" data-d="1" aria-label="${tr('aria.nextMonth')}" ${isCurrentMonth ? 'disabled' : ''}>Ã¢â‚¬Âº</button></div>`;
}
function catalogValues(kind) {
  const values = new Set(catalog[kind] || []);
  entries.forEach(e => {
    const field = kind === 'supplier' ? 'client' : kind;
    if (e[field]) values.add(e[field]);
  });
  return [...values].filter(Boolean).sort((a, b) => {
    const field = kind === 'supplier' ? 'client' : kind;
    const aEntries = entries.filter(e => e[field] === a);
    const bEntries = entries.filter(e => e[field] === b);
    if (aEntries.length !== bEntries.length) return bEntries.length - aEntries.length;
    const latest = list => list.reduce((date, e) => e.date > date ? e.date : date, '');
    const latestDiff = latest(bEntries).localeCompare(latest(aEntries));
    return latestDiff || String(a).localeCompare(String(b));
  });
}

const TRASH = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v6M14 11v6"/></svg>';
const WARN = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#d92d20" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l10 18H2L12 3zM12 10v5M12 18v.5"/></svg>';

const CHEV = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';

function initMeshBackground() {
  const canvas = $('mesh-background');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let points = [], width = 0, height = 0, frame = 0, last = 0;
  const resize = () => {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const count = Math.max(42, Math.min(128, Math.round(width * height / 12500)));
    points = Array.from({length: count}, () => {
      const x = Math.random() * width, y = Math.random() * height;
      return {
        x, y, homeX: x, homeY: y,
        driftX: 18 + Math.random() * 28, driftY: 18 + Math.random() * 28,
        phase: Math.random() * Math.PI * 2,
        speed: .0001 + Math.random() * .00006
      };
    });
    const cornerPoints = [
      [0, 0, 1, 1], [width, 0, -1, 1],
      [0, height, 1, -1], [width, height, -1, -1]
    ];
    cornerPoints.forEach(([x, y, dx, dy]) => {
      points.push({x, y, homeX: x, homeY: y, driftX: 0, driftY: 0, phase: 0, speed: 0, anchor: true});
      for (let i = 0; i < 3; i++) {
        const distance = 45 + Math.random() * 100;
        const pointX = x + dx * distance, pointY = y + dy * distance;
        points.push({
          x: pointX, y: pointY, homeX: pointX, homeY: pointY,
          driftX: 14 + Math.random() * 22, driftY: 14 + Math.random() * 22,
          phase: Math.random() * Math.PI * 2,
          speed: .0001 + Math.random() * .00006
        });
      }
    });
    draw();
  };
  const draw = (time = 0) => {
    last = time;
    ctx.clearRect(0, 0, width, height);
    const ink = getComputedStyle(document.documentElement).getPropertyValue('--ink').trim() || '#fff';
    for (const point of points) {
      if (!reducedMotion && !point.anchor) {
        point.x = Math.max(0, Math.min(width, point.homeX + Math.sin(time * point.speed + point.phase) * point.driftX));
        point.y = Math.max(0, Math.min(height, point.homeY + Math.cos(time * point.speed * .87 + point.phase) * point.driftY));
      }
    }
    for (let i = 0; i < points.length; i++) {
      for (let j = i + 1; j < points.length; j++) {
        const a = points[i], b = points[j], dx = a.x - b.x, dy = a.y - b.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        if (distance > 165) continue;
        ctx.strokeStyle = ink;
        ctx.globalAlpha = .5 * (1 - distance / 165);
        ctx.lineWidth = .75;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    if (!reducedMotion) frame = requestAnimationFrame(draw);
  };
  window.addEventListener('resize', resize, {passive: true});
  resize();
}
initMeshBackground();
I18N.ready.then(boot);
