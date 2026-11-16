// ---- Log ----
function dayLabel(s) {
  const t = ymd(new Date());
  if (s === t) return tr('wiz.today');
  if (s === ymd(addDays(new Date(), -1))) return tr('day.yesterday');
  return parse(s).toLocaleDateString(loc(), {weekday:'short', month:'short', day:'numeric'});
}
function entryPanel(e, del, noClient) {
  const r = currentRate(e);
  const missing = !rates.some(x => rateKey(x.supplier, x.item, x.size) === rateKey(e.client, e.item, e.size));
  del = del && !isLocked(e.date);
  const w = del && pendingDel == e.id;
  return `<div class="panel ${w ? 'warn' : ''}">
    <div class="main"><div class="title"><strong>${esc(noClient ? e.item : e.client)}</strong>${e.sewer ? `<span class="tag">by ${esc(e.sewer)}</span>` : ''}</div>
      <div class="muted">${noClient ? '' : esc(e.item) + ', '}${esc(e.color)}, ${esc(e.size)}</div></div>
    <div class="r"><strong>${missing ? tr('rate.needed') : peso(e.qty * r.price)}</strong><div class="muted">${e.qty} Ã— ${missing ? 'â€”' : peso(r.price)}</div></div>
    ${del ? `<button class="trash" data-act="ask" data-id="${e.id}" aria-label="${tr('aria.delete')}">${TRASH}</button>` : ''}
    ${w ? `<div class="confirm" role="alert"><p>${WARN}<span>${tr('entry.deleteAsk')}</span></p>
      <button class="btn" data-act="keep">${tr('entry.keep')}</button>
      <button class="danger" data-act="del" data-id="${e.id}">${tr('entry.delete')}</button></div>` : ''}
  </div>`;
}
function weekLabel(ws) {
  const diff = Math.round((weekStart(new Date()) - ws) / 604800000);
  if (diff === 0) return tr('wk.this');
  if (diff === 1) return tr('wk.last');
  if (diff === -1) return tr('wk.next');
  return short(ws) + ' ' + tr('word.to') + ' ' + short(addDays(ws, 6));
}
function logView() {
  const s = logWeek, a = ymd(s), b = ymd(addDays(s, 6));
  const list = entries.filter(e => e.date >= a && e.date <= b).sort((x, y) => y.date.localeCompare(x.date) || y.id - x.id);
  let out = `<h1 class="page-title">${tr('nav.log')}</h1>${weekNav('lw', s)}` +
    (periods[a] ? '<p class="muted fin-note" style="text-align:left;margin:0 0 4px">' + tr('log.locked') + '</p>' : ''), last = '';
  list.forEach(e => {
    if (e.date !== last) { out += `<div class="day">${dayLabel(e.date)}</div>`; last = e.date; }
    out += entryPanel(e, canDelete());
  });
  if (!list.length) out += '<p class="empty">' + tr('log.none') + '</p>';
  return out + '<button class="fab" data-act="add">' + tr('log.add') + '</button>';
}

function myLogView() {
  const previous = entries;
  entries = entries.filter(e => e.sewer_id === me.id || e.created_by === me.id);
  const output = logView().replace('<h1 class="page-title">' + tr('nav.log') + '</h1>', '<h1 class="page-title">' + tr('nav.myLogs') + '</h1>');
  entries = previous;
  return output;
}

function mySalaryView() {
  const s = swWeek, a = ymd(s), b = ymd(addDays(s, 6));
  const list = entries.filter(e => e.sewer_id === me.id && e.date >= a && e.date <= b);
  const total = list.reduce((sum, e) => sum + e.qty * e.pay, 0);
  const pieces = list.reduce((sum, e) => sum + e.qty, 0);
  const bySupplier = group(list, 'client');
  const detail = Object.keys(bySupplier).sort().map(supplier => {
    const rows = bySupplier[supplier].slice().sort((x, y) => y.date.localeCompare(x.date) || y.id - x.id);
    return `<div class="grp"><div class="sup-head"><strong>${esc(supplier)}</strong><span>${peso(rows.reduce((sum, e) => sum + e.qty * e.pay, 0))}</span></div><div class="kids">` +
      rows.map(e => `<div class="slog"><div><div>${esc(e.item)}</div><div class="muted">${esc(e.color)}, ${esc(e.size)}, ${dayLabel(e.date)}</div></div>
        <div class="r"><strong>${peso(e.qty * e.pay)}</strong><div class="muted">${e.qty.toLocaleString()} ${tr('unit.pcs')} Ã— ${peso(e.pay)}</div></div></div>`).join('') + '</div></div>';
  }).join('');
  const p = periods[a], st = p && (p.statements || []).find(x => x.sewer_id === me.id);
  const foot = st ? `<button class="fin-btn" data-act="slip" data-self="1">${DLI}${tr('btn.dlSlip')}</button>`
    : p ? '' : '<p class="muted fin-note">' + tr('fin.inProgressMine') + '</p>';
  const bar = foot ? '<div class="fin-bar">' + foot + '</div>' : '';
  return `<h1 class="page-title">${tr('view.mySalary')}</h1>${weekNav('sw', s)}
    <div class="tot-l">${tr('tot.yourPay')}</div><div class="tot-v">${peso(total)}</div><p class="muted" style="margin:0">${pieces.toLocaleString()} ${tr('unit.pieces')}</p>
    ${detail || '<p class="empty">' + tr('log.noneMine') + '</p>'}${bar}`;
}

function myFinanceView() {
  const list = entries.filter(e => e.sewer_id === me.id);
  const byDay = {};
  list.forEach(e => byDay[e.date] = (byDay[e.date] || 0) + e.qty * e.pay);
  const y = month.getFullYear(), m = month.getMonth(), days = new Date(y, m + 1, 0).getDate();
  let cells = '<div class="cal-label">Wk</div>' + DOW().map(d => `<div class="dow">${d}</div>`).join('');
  const first = new Date(y, m, 1), last = new Date(y, m, days);
  let monthTotal = 0;
  for (let ws = weekStart(first); ws <= last; ws = addDays(ws, 7)) {
    const wk = ymd(ws), wsel = sel && sel.t === 'week' && sel.d === wk;
    cells += `<button class="wbtn ${wsel ? 'on' : ''}" data-act="week" data-d="${wk}" title="${tr('aria.seeWeek')}" aria-label="${tr('fin.weekOf')} ${short(ws)}">${CHEV}</button>`;
    for (let i = 0; i < 7; i++) {
      const dt = addDays(ws, i), key = ymd(dt);
      if (dt.getMonth() !== m) { cells += '<div class="cell off"></div>'; continue; }
      const value = byDay[key] || 0;
      monthTotal += value;
      cells += `<button class="cell ${value ? 'has' : ''} ${wsel ? 'wsel' : ''} ${sel && sel.t === 'day' && sel.d === key ? 'dsel' : ''}" data-act="day" data-d="${key}"><span>${dt.getDate()}</span><b>${value ? k(value) : ''}</b></button>`;
    }
  }
  const detail = myFinanceDetail(list);
  return `<h1 class="page-title">${tr('view.myFinance')}</h1>${monthNav()}
    <div class="stats"><div class="stat"><span class="muted">${tr('fin.yourEarnings')}</span><b>${peso(monthTotal)}</b></div></div>
    <div class="cal" style="margin-top:20px">${cells}</div><div id="detail">${detail}</div>`;
}

function myFinanceDetail(list) {
  if (!sel) return '<p class="empty">' + tr('fin.tapMine') + '</p>';
  const week = sel.t === 'week', start = parse(sel.d), end = ymd(addDays(start, 6));
  const rows = week ? list.filter(e => e.date >= sel.d && e.date <= end) : list.filter(e => e.date === sel.d);
  const total = rows.reduce((sum, e) => sum + e.qty * e.pay, 0);
  const pieces = rows.reduce((sum, e) => sum + e.qty, 0);
  const title = week ? `Week of ${short(start)} to ${short(addDays(start, 6))}` :
    start.toLocaleDateString(loc(), {weekday:'long', month:'long', day:'numeric'});
  const grouped = group(rows, 'client');
  const logs = Object.keys(grouped).sort().map(supplier => `<div class="grp"><div class="sup-head"><strong>${esc(supplier)}</strong></div><div class="kids">` +
    grouped[supplier].slice().sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id).map(e =>
      `<div class="slog"><div><div>${esc(e.item)}</div><div class="muted">${esc(e.color)}, ${esc(e.size)}, ${dayLabel(e.date)}</div></div>
      <div class="r"><strong>${peso(e.qty * e.pay)}</strong><div class="muted">${e.qty.toLocaleString()} ${tr('unit.pcs')} Ã— ${peso(e.pay)}</div></div></div>`).join('') +
    '</div></div>').join('');
  return `<h2 style="margin-top:32px;font-size:1.2rem">${title}</h2>
    <div class="stats"><div class="stat"><span class="muted">${tr('fin.earnings')}</span><b>${peso(total)}</b></div><div class="stat"><span class="muted">${tr('unit.piecesCap')}</span><b>${pieces.toLocaleString()}</b></div></div>
    ${logs || `<p class="empty">Nothing was logged ${week ? 'this week' : 'this day'}.</p>`}`;
}

// ---- Finance ----
function sewerBlock(list) {
  const pay = {};
  list.forEach(e => {
    if (!e.sewer) return;
    const p = pay[e.sewer] = pay[e.sewer] || {qty:0, amt:0};
    p.qty += e.qty; p.amt += e.qty * e.pay;
  });
  const names = Object.keys(pay).sort();
  return {
    paid: names.reduce((s, n) => s + pay[n].amt, 0),
    html: names.map(n => `<div class="panel"><div class="main"><strong>${esc(n)}</strong><div class="muted">${pay[n].qty.toLocaleString()} ${tr('unit.pieces')}</div></div>
      <div class="r"><strong>${peso(pay[n].amt)}</strong><div class="muted">${tr('sal.lower')}</div></div></div>`).join('') || '<p class="muted">' + tr('sal.noSewers') + '</p>'
  };
}
function stats(income, pay) {
  const cell = (l, v) => `<div class="stat"><span class="muted">${l}</span><b>${peso(v)}</b></div>`;
  return `<div class="stats">${cell('Income', income)}${cell('Sewers', pay)}${cell('Profit', income - pay)}</div>`;
}
function supplierTree(list, inner) {
  const by = group(list, 'client');
  return Object.keys(by).sort().map(c => `<div class="grp"><div class="sup-head"><strong>${esc(c)}</strong><span>${peso(by[c].reduce((t, x) => t + cmp(x), 0))}</span></div><div class="kids">${inner(by[c])}</div></div>`).join('');
}
function detailView() {
  if (!sel) return '<p class="empty">' + tr('fin.tapWeek') + '</p>';
  const week = sel.t === 'week', s = parse(sel.d), end = ymd(addDays(s, 6));
  const list = week ? entries.filter(e => e.date >= sel.d && e.date <= end) : entries.filter(e => e.date === sel.d);
  const title = week ? `${tr('fin.weekOf')} ${short(s)} ${tr('word.to')} ${short(addDays(s, 6))}` : s.toLocaleDateString(loc(), {weekday:'long', month:'long', day:'numeric'});
  const income = list.reduce((a, e) => a + cmp(e), 0), sw = sewerBlock(list);
  return `<h2 style="margin-top:32px;font-size:1.2rem">${title}</h2>${stats(income, sw.paid)}` +
    (supplierTree(list, week ? sewerTree : l => l.map(e => entryPanel(e, false, true)).join(''))
      || `<p class="empty">Nothing ${week ? 'was sewn this week' : 'was logged this day'}.</p>`);
}
function financeView() {
  const y = month.getFullYear(), m = month.getMonth(), days = new Date(y, m + 1, 0).getDate();
  const byDay = {};
  entries.forEach(e => byDay[e.date] = (byDay[e.date] || 0) + cmp(e));
  const payDay = {};
  entries.forEach(e => payDay[e.date] = (payDay[e.date] || 0) + e.qty * e.pay);
  const weekTotal = ws => { let t = 0; for (let i = 0; i < 7; i++) t += byDay[ymd(addDays(ws, i))] || 0; return t; };
  let cells = '<div class="cal-label">Wk</div>' + DOW().map(d => `<div class="dow">${d}</div>`).join('');
  let monthTotal = 0, monthPay = 0;
  const first = new Date(y, m, 1), last = new Date(y, m, days);
  for (let ws = weekStart(first); ws <= last; ws = addDays(ws, 7)) {
    const wk = ymd(ws), wsel = sel && sel.t === 'week' && sel.d === wk;
    cells += `<button class="wbtn ${wsel ? 'on' : ''}" data-act="week" data-d="${wk}" title="${tr('aria.seeWeek')}" aria-label="${tr('fin.weekOf')} ${short(ws)}">${CHEV}</button>`;
    for (let i = 0; i < 7; i++) {
      const dt = addDays(ws, i), key = ymd(dt);
      if (dt.getMonth() !== m) { cells += '<div class="cell off"></div>'; continue; }
      const v = byDay[key] || 0; monthTotal += v; monthPay += payDay[key] || 0;
      cells += `<button class="cell ${v ? 'has' : ''} ${wsel ? 'wsel' : ''} ${sel && sel.t === 'day' && sel.d === key ? 'dsel' : ''}" data-act="day" data-d="${key}"><span>${dt.getDate()}</span><b>${v ? k(v) : ''}</b></button>`;
    }
  }
  return `<h1 class="page-title">${tr('nav.finance')}</h1>
    ${monthNav()}
    ${stats(monthTotal, monthPay)}
    <div class="cal" style="margin-top:20px">${cells}</div>
    <div id="detail">${detailView()}</div>`;
}

// ---- Salary ----
function miniCard(act, name, big, small, on) {
  return `<button class="mini ${on ? 'on' : ''}" data-act="${act}" data-n="${esc(name)}">
    <span class="top"><span class="avatar sm">${esc(name[0].toUpperCase())}</span><span>${esc(name)}</span></span>
    <strong>${big}</strong><span class="muted">${small}</span></button>`;
}
function group(list, f) {
  const by = {};
  list.forEach(x => (by[x[f]] = by[x[f]] || []).push(x));
  return by;
}
function sewersView() {
  const s = swWeek, a = ymd(s), b = ymd(addDays(s, 6));
  const by = group(entries.filter(x => x.date >= a && x.date <= b && x.sewer), 'sewer');
  const p = periods[a], names = Object.keys(by).sort();
  const total = n => by[n].reduce((t, x) => t + x.qty * x.pay, 0), pcs = n => by[n].reduce((t, x) => t + x.qty, 0);
  const grand = names.reduce((t, n) => t + total(n), 0);
  let bar = '';
  if (p) bar = `<button class="fin-btn" data-act="sum">${DLI}${tr('btn.dlAll')}</button><button class="fin-btn ghost" data-act="reopen-open">${tr('fin.reopenWeek')}</button><p class="muted fin-note">${tr('fin.entriesLocked')}</p>`;
  else if (names.length) bar = `<button class="fin-btn" data-act="fin-open">${tr('fin.finalizeWeek')}</button>`;
  return `<h1 class="page-title">${tr('nav.salary')}</h1>${weekNav('sw', s)}
    <div class="tot-l">${tr('tot.sewerPay')}</div><div class="tot-v">${peso(grand)}</div>
    <div class="mini-grid">${names.map(n => miniCard('sewer', n, peso(total(n)), pcs(n).toLocaleString() + ' ' + tr('unit.pieces'), false)).join('')}</div>` +
    (names.length ? '' : '<p class="empty">' + tr('sal.noneWeek') + '</p>') + (bar ? `<div class="fin-bar">${bar}</div>` : '');
}
// The receipt: tap a sewer or supplier card to see everything for that week in a scrollable popup
function openReceipt(kind, n) {
  const ws = kind === 'sewer' ? swWeek : spWeek, a = ymd(ws), b = ymd(addDays(ws, 6));
  let rows, body, total, foot = '';
  if (kind === 'sewer') {
    rows = entries.filter(x => x.date >= a && x.date <= b && x.sewer === n);
    total = rows.reduce((t, x) => t + x.qty * x.pay, 0);
    const sup = group(rows, 'client');
    body = Object.keys(sup).sort().map(c => {
      const l = sup[c].sort((x, y) => y.date.localeCompare(x.date) || y.id - x.id);
      return `<div class="grp"><div class="sup-head"><strong>${esc(c)}</strong><span>${peso(l.reduce((t, x) => t + x.qty * x.pay, 0))}</span></div><div class="kids">` +
        l.map(x => `<div class="slog"><div><div>${esc(x.item)}</div><div class="muted">${esc(x.color)}, ${esc(x.size)}, ${dayLabel(x.date)}</div></div>
          <div class="r"><strong>${peso(x.qty * x.pay)}</strong><div class="muted">${x.qty} ${tr('unit.pcs')} Ã— ${peso(x.pay)}</div></div></div>`).join('') + '</div></div>';
    }).join('');
    foot = periods[a] ? `<button class="fin-btn" data-act="slip" data-n="${esc(n)}">${DLI}${tr('btn.dlSlip')}</button>`
      : '<p class="muted fin-note">' + tr('fin.notFinalSlip') + '</p>';
  } else {
    rows = entries.filter(x => x.date >= a && x.date <= b && x.client === n);
    total = rows.reduce((t, x) => t + cmp(x), 0);
    body = sewerTree(rows);
    foot = periods[a] ? `<button class="fin-btn" data-act="sup-slip" data-n="${esc(n)}">${DLI}${tr('btn.dlStmt')}</button>`
      : '<p class="muted fin-note">' + tr('fin.notFinalStmt') + '</p>';
  }
  const pieces = rows.reduce((t, x) => t + x.qty, 0);
  $('receipt-dlg').innerHTML = `<button class="onboarding-close" data-act="receipt-close" aria-label="${tr('aria.close')}">&times;</button>
    <div class="rc-head"><div class="rc-brand">Tally</div><div class="rc-name">${esc(n)}</div><div class="muted">${weekText(ws)} Â· ${pieces.toLocaleString()} ${tr('unit.pieces')}</div></div>
    <div class="rc-body">${body || '<p class="empty">' + tr('fin.nothingWeek') + '</p>'}</div>
    <div class="rc-foot"><div class="rc-total"><span>${kind === 'sewer' ? tr('fin.totalPay') : tr('fin.total')}</span><span>${peso(total)}</span></div>${foot}</div>`;
  $('receipt-dlg').showModal();
}
function openFinalizeSheet() {
  const s = swWeek, a = ymd(s), b = ymd(addDays(s, 6));
  const list = entries.filter(x => x.date >= a && x.date <= b && x.sewer), by = group(list, 'sewer');
  const names = Object.keys(by).sort(), tot = n => by[n].reduce((t, x) => t + x.qty * x.pay, 0);
  const missing = list.filter(e => !rates.some(x => rateKey(x.supplier, x.item, x.size) === rateKey(e.client, e.item, e.size))).length;
  $('fin-dlg').innerHTML = `<button class="onboarding-close" data-act="fin-close" aria-label="${tr('aria.close')}">&times;</button><div class="fin-grab"></div><h2>${tr('fin.finalizeTitle').replace('{week}', weekText(s))}</h2><p class="muted">${tr('fin.payPer')}</p>` +
    `<div class="fin-scroll">${names.map(n => `<div class="fin-row"><span>${esc(n)}</span><span>${peso(tot(n))}</span></div>`).join('')}</div>` +
    `<div class="fin-row fin-total"><span>${tr('fin.total')}</span><span>${peso(names.reduce((t, n) => t + tot(n), 0))}</span></div>` +
    (missing ? `<div class="fin-warn">${tr(missing === 1 ? 'fin.missing1' : 'fin.missingN').replace('{n}', missing)}</div>` : '') +
    `<p class="muted">${tr('fin.afterNote')}</p>
    <div class="fin-actions"><button class="btn" data-act="fin-close">${tr('common.cancel')}</button><button class="primary" data-act="fin-go">${tr('fin.finalize')}</button></div>`;
  $('fin-dlg').showModal();
  if (window.TUTORIAL) TUTORIAL.event('fin-open'); // TUTORIAL
}
function openReopenSheet() {
  $('fin-dlg').innerHTML = `<button class="onboarding-close" data-act="fin-close" aria-label="${tr('aria.close')}">&times;</button><div class="fin-grab"></div><h2>${tr('fin.reopenTitle').replace('{week}', weekText(swWeek))}</h2>
    <p class="muted">${tr('fin.reopenNote')}</p>
    <div class="fin-actions"><button class="btn" data-act="fin-close">${tr('common.cancel')}</button><button class="primary" data-act="reopen-go">${tr('fin.reopen')}</button></div>`;
  $('fin-dlg').showModal();
}
async function runSheet(act, label, fn) {
  const btn = $('fin-dlg').querySelector(`[data-act="${act}"]`);
  btn.disabled = true; btn.textContent = label;
  if (await fn(swWeek)) { if (window.TUTORIAL) TUTORIAL.event('fin-done'); /* TUTORIAL */ $('fin-dlg').close(); render(); } else { btn.disabled = false; btn.textContent = label.replace('â€¦', '').replace('Finalizing', 'Finalize').replace('Reopening', 'Reopen'); }
}

// ---- Payslip images ----
function statementSection(st, withHead) {
  const by = {};
  (st.lines || []).forEach(l => (by[l.supplier] = by[l.supplier] || []).push(l));
  return {head: withHead ? {name: st.sewer_name, total: peso(Number(st.total)), sub: Number(st.pieces).toLocaleString() + ' ' + tr('unit.pieces')} : null,
    groups: Object.keys(by).sort(textCmp).map(sup => ({s: sup, rows: by[sup].map(l => ({a: l.item,
      b: [l.color, l.size].filter(v => v && v !== 'Any').join(', ') + (l.color === 'Any' && l.size === 'Any' ? '' : ' Â· ') + Number(l.qty).toLocaleString() + ' Ã— ' + peso(Number(l.pay)),
      c: peso(Number(l.qty) * Number(l.pay))}))}))};
}
async function drawSheet(o) {
  await Promise.all(['54px "Gochi Hand"', '700 20px "DM Sans"', '600 20px "DM Sans"', '400 20px "DM Sans"'].map(f => document.fonts.load(f)));
  const Wd = 720, P = 44, F = f => f + ' "DM Sans",sans-serif';
  let h = 300;
  o.sections.forEach((s, sectionIndex) => {
    if (s.head) h += 110 + (sectionIndex ? 44 : 0);
    s.groups.forEach((g, groupIndex) => { h += 56 + g.rows.length * 84 + (groupIndex ? 28 : 0); });
    h += 24;
  });
  h += 230;
  const c = document.createElement('canvas'); c.width = Wd; c.height = h;
  const x = c.getContext('2d');
  const fit = (t, w) => { while (t.length > 1 && x.measureText(t).width > w) t = t.slice(0, -2) + 'â€¦'; return t; };
  x.fillStyle = '#fff'; x.fillRect(0, 0, Wd, h);
  x.strokeStyle = '#111'; x.lineCap = 'round'; x.lineWidth = 6;
  [[10, 11, 10.9, 38], [19, 10, 18.3, 39.5], [28, 12.5, 28.8, 37], [37, 10, 36.8, 38.5], [2.5, 37, 45.5, 12]].forEach(l => {
    x.beginPath(); x.moveTo(P + l[0] * 1.6, P - 8 + l[1] * 1.6); x.lineTo(P + l[2] * 1.6, P - 8 + l[3] * 1.6); x.stroke();
  });
  x.fillStyle = '#111'; x.textBaseline = 'middle'; x.font = '54px "Gochi Hand",cursive';
  x.fillText('Tally', P + 96, P - 8 + 39.6 + 2); // vertically centred on the logo marks
  x.textBaseline = 'alphabetic';
  x.fillStyle = '#6b6b6b'; x.font = F('600 22px'); x.fillText(o.title.toUpperCase(), P, 160);
  x.fillStyle = '#111'; x.font = F('700 54px'); x.fillText(fit(o.name, Wd - 2 * P), P, 222);
  x.fillStyle = '#6b6b6b'; x.font = F('400 26px'); x.fillText(o.sub, P, 266);
  let y = 300;
  o.sections.forEach((s, sectionIndex) => {
    if (s.head && sectionIndex) {
      y += 20;
      x.strokeStyle = '#111'; x.lineWidth = 3; x.setLineDash([]);
      x.beginPath(); x.moveTo(P, y); x.lineTo(Wd - P, y); x.stroke();
      y += 24;
    }
    if (s.head) {
      y += 44; x.fillStyle = '#111'; x.font = F('700 34px'); x.fillText(fit(s.head.name, 380), P, y);
      x.textAlign = 'right'; x.fillText(s.head.total, Wd - P, y); x.textAlign = 'left';
      y += 36; x.fillStyle = '#6b6b6b'; x.font = F('400 22px'); x.fillText(s.head.sub, P, y); y += 30;
    }
    s.groups.forEach((g, groupIndex) => {
      if (groupIndex) {
        y += 12;
        x.strokeStyle = '#b8b8b8'; x.lineWidth = 2; x.setLineDash([]);
        x.beginPath(); x.moveTo(P, y); x.lineTo(P + (Wd - 2 * P) * .52, y); x.stroke();
        y += 16;
      }
      y += 40; x.fillStyle = '#6b6b6b'; x.font = F('600 20px'); x.fillText(g.s.toUpperCase(), P, y); y += 16;
      g.rows.forEach(r => {
        y += 34; x.fillStyle = '#111'; x.font = F('600 28px'); x.fillText(fit(r.a, Wd - 2 * P - 190), P, y);
        x.textAlign = 'right'; x.fillText(r.c, Wd - P, y); x.textAlign = 'left';
        y += 34; x.fillStyle = '#6b6b6b'; x.font = F('400 22px'); x.fillText(fit(r.b, Wd - 2 * P), P, y); y += 16;
      });
    });
    if (s.head) { x.fillStyle = '#e6e6e6'; x.fillRect(P, y + 4, Wd - 2 * P, 2); }
    y += 24;
  });
  y += 30; x.fillStyle = '#111'; x.fillRect(P, y, Wd - 2 * P, 3); y += 60;
  x.font = F('600 30px'); x.fillText(o.totalLabel || tr('fin.totalPay'), P, y);
  x.textAlign = 'right'; x.font = F('700 46px'); x.fillText(o.total, Wd - P, y); x.textAlign = 'left';
  y += 70; x.fillStyle = '#6b6b6b'; x.font = F('400 22px'); x.fillText(o.foot, P, y);
  return c;
}
function saveCanvas(c, name) {
  c.toBlob(b => {
    const u = URL.createObjectURL(b), l = document.createElement('a');
    l.href = u; l.download = name; document.body.appendChild(l); l.click(); l.remove();
    setTimeout(() => URL.revokeObjectURL(u), 4000);
  }, 'image/png');
}
const finDate = p => new Date(p.finalized_at).toLocaleDateString(loc(), {month:'short', day:'numeric', year:'numeric'});
async function downloadSlip(d) {
  const key = ymd(swWeek), p = periods[key];
  const st = p && (p.statements || []).find(x => d.self ? x.sewer_id === me.id : x.sewer_name === d.n);
  if (!st) { alert(tr('err.noSlip')); return; }
  const c = await drawSheet({title: tr('sheet.payslip'), name: st.sewer_name, sub: weekText(swWeek) + ', ' + addDays(swWeek, 6).getFullYear(),
    sections: [statementSection(st, false)], total: peso(Number(st.total)), foot: tr('sheet.finalizedOn') + finDate(p)});
  saveCanvas(c, `Tally-payslip-${st.sewer_name.replace(/\s+/g, '-')}-${key}.png`);
}
async function downloadSupplierSlip(d) {
  const key = ymd(spWeek), p = periods[key];
  if (!p) { alert(tr('err.noStmt')); return; }
  const a = key, b = ymd(addDays(spWeek, 6));
  const rows = entries.filter(x => x.date >= a && x.date <= b && x.client === d.n);
  if (!rows.length) { alert(tr('err.noSupRows')); return; }
  // One line per item/color/size/price, item first and bold like the sewer payslip. Sewer names and sewer pay stay out of it.
  const by = {};
  rows.forEach(e => {
    const k = [e.item, e.color, e.size, e.price].join('|').toLowerCase();
    const r = by[k] = by[k] || {item: e.item, color: e.color, size: e.size, price: e.price, qty: 0};
    r.qty += e.qty;
  });
  const groups = [{s: d.n, rows: Object.values(by).sort((x, y) => textCmp(x.item, y.item) || textCmp(x.color, y.color) || sizeRank(x.size) - sizeRank(y.size)).map(r => ({
    a: r.item,
    b: [r.color, r.size].filter(v => v && v !== 'Any').join(', ') + (r.color === 'Any' && r.size === 'Any' ? '' : ' Â· ') + r.qty.toLocaleString() + ' Ã— ' + peso(r.price),
    c: peso(r.qty * r.price)}))}];
  const total = rows.reduce((t, x) => t + cmp(x), 0), pieces = rows.reduce((t, x) => t + x.qty, 0);
  const c = await drawSheet({title: tr('sheet.statement'), name: d.n, sub: weekText(spWeek) + ', ' + addDays(spWeek, 6).getFullYear() + ' Â· ' + pieces.toLocaleString() + ' ' + tr('unit.pieces'),
    sections: [{head: null, groups}], totalLabel: tr('fin.total'), total: peso(total), foot: tr('sheet.finalizedOn') + finDate(p)});
  saveCanvas(c, `Tally-statement-${d.n.replace(/\s+/g, '-')}-${key}.png`);
}
async function summaryCanvas() {
  const key = ymd(swWeek), p = periods[key];
  if (!p) return null;
  const sts = (p.statements || []).slice().sort((x, y) => textCmp(x.sewer_name, y.sewer_name));
  const c = await drawSheet({title: tr('sheet.weeklyReport'), name: (organization && organization.name) || tr('sheet.allSewers'), sub: weekText(swWeek) + ', ' + addDays(swWeek, 6).getFullYear(),
    sections: sts.map(st => statementSection(st, true)), totalLabel: tr('tot.sewerPay'), total: peso(sts.reduce((t, st) => t + Number(st.total), 0)), foot: tr('sheet.finalizedOn') + finDate(p)});
  return c;
}
async function downloadSummary() {
  const c = await summaryCanvas();
  if (c) saveCanvas(c, `Tally-salary-report-${ymd(swWeek)}.png`);
}

// ---- Suppliers (the people the cloth comes from) ----
const textCmp = (a, b) => a.localeCompare(b, undefined, {sensitivity: 'base'});
const sizeRank = z => { const i = ['xs', 'small', 'medium', 'large', 'xl', 'xxl'].indexOf(z.toLowerCase()); return i < 0 ? 9 : i; };
// Groups one supplier's entries per sewer, then lists items sorted by name (same names end up together)
function sewerTree(list) {
  const by = group(list, 'sewer');
  return Object.keys(by).sort((a, b) => (!a - !b) || textCmp(a, b)).map(n => {
    const rows = {};
    by[n].forEach(e => {
      const k = [e.item, e.color, e.size, e.price].join('|').toLowerCase();
      const r = rows[k] = rows[k] || {item:e.item, color:e.color, size:e.size, price:e.price, qty:0};
      r.qty += e.qty;
    });
    const l = Object.values(rows).sort((a, b) => textCmp(a.item, b.item) || textCmp(a.color, b.color) || sizeRank(a.size) - sizeRank(b.size));
    const total = l.reduce((t, r) => t + r.qty * r.price, 0);
    return `<div class="grp sm"><div class="sup-head"><strong>${esc(n || tr('sal.noSewerName'))}</strong><span>${peso(total)}</span></div><div class="kids">` +
      l.map(r => `<div class="slog"><div><div>${esc(r.item)}</div><div class="muted">${esc(r.color)}, ${esc(r.size)}</div></div>
        <div class="r"><strong>${peso(r.qty * r.price)}</strong><div class="muted">${r.qty.toLocaleString()} Ã— ${peso(r.price)}</div></div></div>`).join('') + '</div></div>';
  }).join('');
}
function suppliersView() {
  const a = ymd(spWeek), b = ymd(addDays(spWeek, 6));
  const by = group(entries.filter(x => x.date >= a && x.date <= b && x.client), 'client');
  const names = Object.keys(by).sort();
  const total = n => by[n].reduce((t, x) => t + cmp(x), 0), pcs = n => by[n].reduce((t, x) => t + x.qty, 0);
  const grand = names.reduce((t, n) => t + total(n), 0);
  return `<h1 class="page-title">${tr('nav.suppliers')}</h1>${weekNav('sp', spWeek)}
    <div class="tot-l">${tr('tot.fromSuppliers')}</div><div class="tot-v">${peso(grand)}</div>
    <div class="mini-grid">${names.map(n => miniCard('supplier', n, peso(total(n)), pcs(n).toLocaleString() + ' ' + tr('unit.pieces'), false)).join('')}</div>` +
    (names.length ? '' : '<p class="empty">' + tr('sup.none') + '</p>');
}

// ---- Render + events ----
function setupView() {
  const combos = {};
  entries.forEach(e => {
    if (!e.client || !e.item || !e.size) return;
    const key = rateKey(e.client, e.item, e.size);
    combos[key] = combos[key] || {supplier:e.client, item:e.item, size:e.size};
  });
  const missing = Object.values(combos).filter(c => !rates.some(r => rateKey(r.supplier, r.item, r.size) === rateKey(c.supplier, c.item, c.size)));
  const rateRows = rates.slice().sort((a, b) => rateKey(a.supplier, a.item, a.size).localeCompare(rateKey(b.supplier, b.item, b.size)));
  const cards = (kind, label) => `<section class="setup-section"><div class="bar"><h2>${label}</h2><button class="btn" data-act="catalog-add" data-kind="${kind}">${tr('common.add')}</button></div>
    <div class="option-list">${catalogValues(kind).map(v => `<span class="option-chip">${esc(v)}</span>`).join('') || '<span class="muted">' + tr('setup.noValues') + '</span>'}</div></section>`;
  return `<h1 class="page-title">${tr('nav.setup')}</h1>
    <p class="muted">${tr('setup.manage')}</p>
    <section class="setup-section"><div class="bar"><h2>${tr('setup.needs')} <span class="tag">${missing.length}</span></h2></div>
      ${missing.length ? missing.map(c => `<div class="rate-card missing"><div><strong>${esc(c.supplier)}</strong><div class="muted">${esc(c.item)} Â· ${esc(c.size)}</div></div><button class="primary" data-act="rate-edit" data-supplier="${esc(c.supplier)}" data-item="${esc(c.item)}" data-size="${esc(c.size)}">${tr('setup.setRate')}</button></div>`).join('') : '<p class="empty">' + tr('setup.allSet') + '</p>'}
    </section>
    <section class="setup-section"><div class="bar"><h2>${tr('setup.priceTitle')}</h2><button class="btn" data-act="rate-add">${tr('setup.addRate')}</button></div>
      ${rateRows.length ? rateRows.map(r => `<div class="rate-card"><div><strong>${esc(r.supplier)}</strong><div class="muted">${esc(r.item)} Â· ${esc(r.size)}</div></div><div class="r"><strong>${peso(r.price)}</strong><div class="muted">${tr('rate.payShort')} ${peso(r.pay)}</div></div><button class="btn" data-act="rate-edit" data-supplier="${esc(r.supplier)}" data-item="${esc(r.item)}" data-size="${esc(r.size)}">${tr('common.edit')}</button></div>`).join('') : '<p class="empty">' + tr('setup.noRates') + '</p>'}
    </section>${cards('item', tr('setup.items'))}${cards('size', tr('setup.sizes'))}${cards('color', tr('setup.colors'))}${cards('supplier', tr('setup.suppliers'))}`;
}
let settingsFrom = 'log', settingsSection = 'general';
const SETTINGS_SECTIONS = ['general', 'profile', 'workspace', 'help'];
const ico = p => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const SET_ICO = {
  settings: ico('<circle cx="12" cy="12" r="3"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4"/>'),
  general: ico('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'),
  profile: ico('<circle cx="12" cy="8" r="3.5"/><path d="M5 20c0-3.6 3.1-6 7-6s7 2.4 7 6"/>'),
  workspace: ico('<path d="M4 20V9l8-5 8 5v11"/><path d="M9 20v-6h6v6"/>'),
  help: ico('<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7"/><circle cx="12" cy="17" r=".6" fill="currentColor"/>'),
  logout: ico('<path d="M10 4H5v16h5"/><path d="M15 8l4 4-4 4M19 12H9"/>'),
  invite: ico('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.4 2.9-5.5 6.5-5.5s6.5 2.1 6.5 5.5"/><path d="M19 8v6M16 11h6"/>'),
  demo: ico('<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>'),
  play: ico('<circle cx="12" cy="12" r="9"/><path d="M10 8.5l5.5 3.5-5.5 3.5z" fill="currentColor"/>'),
  practice: ico('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>'),
  tour: ico('<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>'),
  check: ico('<path d="M5 12.5l4.5 4.5L19 7.5"/>')
};
const TALLY_MARK = '<svg viewBox="0 7 48 35" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" aria-hidden="true"><line x1="10" y1="11" x2="10.9" y2="38"/><line x1="19" y1="10" x2="18.3" y2="39.5"/><line x1="28" y1="12.5" x2="28.8" y2="37"/><line x1="37" y1="10" x2="36.8" y2="38.5"/><line x1="2.5" y1="37" x2="45.5" y2="12" stroke-width="3.2"/></svg>';
function settingsRow(label, hint, ctrl, stack) {
  return `<div class="set-row${stack ? ' stack' : ''}"><div class="set-text"><strong>${esc(label)}</strong>${hint ? `<span class="muted">${esc(hint)}</span>` : ''}</div><div class="set-ctrl">${ctrl}</div></div>`;
}
// A whole tappable row: icon badge, title, hint and a chevron (no separate button that repeats the title)
function settingsAction(icon, title, hint, act, tone) {
  return `<button class="set-action${tone ? ' ' + tone : ''}" data-act="${act}"><span class="act-ico">${SET_ICO[icon]}</span><span class="act-text"><strong>${esc(title)}</strong>${hint ? `<span class="muted">${esc(hint)}</span>` : ''}</span><span class="act-go" aria-hidden="true">â€º</span></button>`;
}
function settingsView() {
  const t = I18N.t, owner = isOwner();
  if (!SETTINGS_SECTIONS.includes(settingsSection)) settingsSection = 'general';
  const sec = settingsSection, role = owner ? t('role.owner') : t('role.sewer');
  const tile = (act, v, on, main, extra) => `<button class="set-tile${on ? ' on' : ''}" data-act="${act}" data-v="${v}" aria-pressed="${on}">${extra || ''}<span class="tile-main">${esc(main)}</span><span class="tile-check" aria-hidden="true">âœ“</span></button>`;
  let body = '';
  if (sec === 'general') {
    const lang = I18N.lang(), size = I18N.textSize();
    body = `<div class="set-group">
      ${settingsRow(t('settings.language'), t('set.lang.hint'), `<div class="set-tiles">${tile('set-lang', 'en', lang === 'en', 'English', '<span class="tile-badge">EN</span>')}${tile('set-lang', 'fil', lang === 'fil', 'Filipino', '<span class="tile-badge">FIL</span>')}</div>`, true)}
      ${settingsRow(t('settings.textSize'), t('set.size.hint'), `<div class="set-tiles">${tile('set-textsize', 'normal', size === 'normal', t('settings.size.normal'), '<span class="tile-aa">Aa</span>')}${tile('set-textsize', 'large', size === 'large', t('settings.size.large'), '<span class="tile-aa big">Aa</span>')}</div>`, true)}
    </div>`;
  } else if (sec === 'profile') {
    const initial = esc((me.name || '?').trim().charAt(0).toUpperCase());
    body = `<div class="set-card profile-card"><span class="avatar-lg">${initial}</span><div><strong class="pc-name">${esc(me.name || '')}</strong><span class="badge">${esc(role)}</span></div></div>
    ${demoMode ? '' : `<div class="set-group">${settingsRow(t('settings.name'), t('set.name.hint'), `<div class="settings-row"><input class="in" id="set-name" aria-label="${esc(t('settings.name'))}" maxlength="80" autocomplete="name" value="${esc(me.name || '')}"><button class="btn-accent" data-act="set-name">${SET_ICO.check}<span>${esc(t('settings.name.save'))}</span></button></div><p class="muted settings-status" id="set-name-status" role="status"></p>`, true)}</div>`}
    <div class="set-group">${demoMode
      ? settingsAction('workspace', t('menu.demoExit'), '', 'demo-exit')
      : settingsAction('logout', t('menu.logout'), t('set.logout.hint'), 'logout', 'danger')}</div>`;
  } else if (sec === 'workspace') {
    body = `<div class="set-card org-card"><span class="org-ico">${SET_ICO.workspace}</span><div class="org-text"><span class="muted set-kicker">${esc(t('settings.org'))}</span><strong class="org-name">${esc((organization && organization.name) || '')}</strong><span class="badge">${esc(role)}</span></div></div>
    ${owner && !demoMode ? `<div class="set-group">${settingsAction('invite', t('settings.invite'), t('set.invite.hint'), 'invite')}${settingsAction('demo', t('settings.demo'), t('set.demo.hint'), 'demo-data')}</div>` : ''}`;
  } else {
    body = `<div class="set-group">${settingsAction('play', t('settings.tutorial.replay'), t('set.tutorial.hint'), 'tutorial-start')}</div>
    <div class="set-card about-card"><span class="about-logo">${TALLY_MARK}</span><div><strong>Tally</strong><span class="muted">${esc(t('settings.about.text'))}</span></div></div>`;
  }
  return `<div class="set-page"><button class="btn settings-back" data-act="settings-back">â† ${esc(t('common.back'))}</button>
    <div class="set-head"><span class="set-head-ico">${SET_ICO[sec]}</span><div><p class="set-kicker muted">${esc(t('settings.title'))}</p><h1 class="page-title set-title">${esc(t('set.nav.' + sec))}</h1><p class="muted set-sub">${esc(t('set.sub.' + sec))}</p></div></div>
    ${body}</div>`;
}
// While Settings is open the sidebar (bottom bar on phones) lists the Settings sections, and the Tally logo is the exit.
function renderSettingsNav() {
  const app = document.querySelector('.app'), nav = document.querySelector('nav');
  if (!app || !nav) return;
  const on = view === 'settings';
  app.classList.toggle('settings-mode', on);
  const brand = nav.querySelector('.brand');
  if (brand) { ['role', 'tabindex', 'aria-label'].forEach(a => brand.removeAttribute(a)); delete brand.dataset.back; }
  let g = nav.querySelector('.settings-nav');
  if (!g) { g = document.createElement('div'); g.className = 'settings-nav'; nav.appendChild(g); }
  if (!on) { g.innerHTML = ''; return; }
  g.innerHTML = SETTINGS_SECTIONS.map(k => `<button data-act="settings-section" data-v="${k}"${settingsSection === k ? ' aria-current="page"' : ''}>${SET_ICO[k]}<span>${esc(tr('set.nav.' + k))}</span></button>`).join('')
    + (demoMode ? '' : `<button class="settings-logout" data-act="logout">${SET_ICO.logout}<span>${esc(tr('menu.logout'))}</span></button>`);
}
document.addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target && e.target.matches && e.target.matches('nav .brand[role="button"]')) { e.preventDefault(); e.target.click(); }
});
async function saveSettingsName() {
  const t = I18N.t, input = $('set-name'), status = $('set-name-status');
  if (!input || !status) return;
  const name = input.value.trim().replace(/\s+/g, ' ');
  if (name.length < 2) { input.classList.add('invalid'); status.textContent = t('settings.name.short'); return; }
  input.classList.remove('invalid');
  if (name !== me.name) {
    if (cloud) {
      const r = await sb.from('profiles').update({name}).eq('id', me.id).select('id');
      if (r.error || !r.data || !r.data.length) {
        const f = await sb.rpc('set_profile_name', {new_name: name});
        if (f.error) { status.textContent = t('settings.name.fail') + f.error.message; return; }
      }
    }
    me.name = name;
    if (profileNames && profileNames.set) profileNames.set(me.id, name);
    if (Array.isArray(people)) people.forEach(x => { if (x.id === me.id) x.name = name; });
    renderTopbar();
  }
  status.textContent = t('settings.name.saved');
}
const views = {settings: settingsView, log: logView, sewers: sewersView, suppliers: suppliersView, finance: financeView, setup: setupView, 'my-log': myLogView, 'my-finance': myFinanceView, 'my-salary': mySalaryView};
function renderTopbar() {
  const topbar = $('topbar');
  if (!me) { topbar.hidden = true; topbar.innerHTML = ''; return; }
  topbar.hidden = false;
  const t = I18N.t;
  const realtimeLive = realtimeState === 'SUBSCRIBED';
  topbar.innerHTML = `<span class="live-status ${demoMode ? 'demo-status' : (realtimeLive ? 'live' : '')}" role="status" title="${demoMode ? tr('status.demo') : (realtimeLive ? tr('status.live') : tr('status.reconnecting'))}">
      <span class="live-dot" aria-hidden="true"></span><span class="live-label">${demoMode ? 'Demo' : (cloud ? (realtimeLive ? 'Live' : 'Syncing') : 'Local')}</span>
    </span><details class="profile-menu">
    <summary><span class="avatar">${esc(me.name[0].toUpperCase())}</span><span class="profile-name">${esc(me.name)}</span></summary>
    <div class="profile-popover">
      <strong>${esc(me.name)} <span class="muted">Â· ${isOwner() ? t('role.owner') : t('role.sewer')}</span></strong>
      <button class="menu-btn" data-act="settings"><span class="menu-ico">${SET_ICO.settings}</span><span>${esc(t('menu.settings'))}</span></button>
      ${demoMode ? `<button class="menu-btn" data-act="demo-exit"><span class="menu-ico">${SET_ICO.demo}</span><span>${esc(t('menu.demoExit'))}</span></button>` : `<button class="menu-btn" data-act="logout"><span class="menu-ico">${SET_ICO.logout}</span><span>${esc(t('menu.logout'))}</span></button>`}
    </div>
  </details>`;
}
