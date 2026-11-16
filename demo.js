function tryDemoData() {
  if (demoMode) return;
  demoBackup = {me, organization, entries, people, periods, rates, catalog, view, profileNames: new Map(profileNames)};
  const owner = {id: 'demo-owner', name: 'Demo Owner', role: 'owner', active: true};
  const sewers = [
    {id: 'demo-sewer-1', name: 'Unot', role: 'sewer', active: true},
    {id: 'demo-sewer-2', name: 'Lawrence', role: 'sewer', active: true},
    {id: 'demo-sewer-3', name: 'Tarik', role: 'sewer', active: true},
    {id: 'demo-sewer-4', name: 'Princess', role: 'sewer', active: true},
    {id: 'demo-sewer-5', name: 'Ana', role: 'sewer', active: true}
  ];
  demoMode = true;
  me = owner;
  people = [owner, ...sewers];
  organization = {id: 'demo-organization', name: 'Tally Demo Workspace'};
  periods = {};
  profileNames.clear();
  people.forEach(person => profileNames.set(person.id, person.name));
  const suppliers = ['Marvin', 'Jenny', 'Ronald', 'John', 'Grace'];
  const items = ['Dress', 'Blouse', 'Pants', 'Skirt', 'Uniform', 'Curtains', 'Pillowcase'];
  const colors = ['Black', 'Navy', 'Cream', 'Sage', 'Rose', 'Denim', 'Mustard'];
  const sizes = ['XS', 'Small', 'Medium', 'Large', 'XL', 'XXL'];
  const demo = [];
  const start = weekStart(addDays(new Date(), -84));
  for (let i = 0; i < 180; i++) {
    const day = addDays(start, (i * 11) % 91);
    const supplier = suppliers[i % suppliers.length];
    const item = items[(i * 3) % items.length];
    const sewer = sewers[(i + Math.floor(i / sewers.length)) % sewers.length]; // shifts each round so every supplier works with several sewers
    demo.push({
      id: `demo-${i}`, demo: true, date: ymd(day), item,
      color: colors[(i * 5) % colors.length], size: sizes[(i * 7) % sizes.length],
      client: supplier, qty: 2 + ((i * 17) % 29),
      price: 85 + ((i * 23) % 116), pay: 18 + ((i * 7) % 28),
      sewer: sewer.name, sewer_id: sewer.id, created_by: owner.id
    });
  }
  entries = demo;
  rates = [];
  catalog = {item: [], color: [], size: [], supplier: []};
  demo.forEach(e => {
    const key = rateKey(e.client, e.item, e.size);
    if (!rates.some(rate => rateKey(rate.supplier, rate.item, rate.size) === key)) {
      rates.push({supplier: e.client, item: e.item, size: e.size, price: e.price, pay: e.pay});
    }
    [['item', e.item], ['color', e.color], ['size', e.size], ['supplier', e.client]].forEach(([kind, value]) => {
      if (!catalog[kind].includes(value)) catalog[kind].push(value);
    });
  });
  logWeek = weekStart(new Date()); swWeek = weekStart(new Date()); spWeek = weekStart(new Date());
  render();
}
function exitDemoData() {
  if (!demoMode || !demoBackup) return;
  ({me, organization, entries, people, periods, rates, catalog, view} = demoBackup);
  profileNames.clear();
  demoBackup.profileNames.forEach((name, id) => profileNames.set(id, name));
  demoBackup = null;
  demoMode = false;
  render();
}
async function slipPreviewForMe() { // TUTORIAL: the payslip picture, for the download demo
  const p = periods[ymd(swWeek)], st = p && (p.statements || []).find(x => x.sewer_id === me.id);
  if (!st) return null;
  const c = await drawSheet({title: tr('sheet.payslip'), name: st.sewer_name, sub: weekText(swWeek) + ', ' + addDays(swWeek, 6).getFullYear(),
    sections: [statementSection(st, false)], total: peso(Number(st.total)), foot: tr('sheet.finalizedOn') + finDate(p)});
  return c.toDataURL('image/png');
}
let demoUiSaved = null; // TUTORIAL: month / week / selection to put back when a lesson's demo ends
const keepUi = () => { if (!demoUiSaved) demoUiSaved = {month, swWeek, sel}; };
window.TallyDemo = {
  enter: () => { keepUi(); tryDemoData(); },
  enterSewer: v => { keepUi(); tryDemoData(); me = people.find(x => x.role === 'sewer') || me; view = v; render(); },   // demo data, seen as one of the demo sewers
  exit: () => { exitDemoData(); if (demoUiSaved) { ({month, swWeek, sel} = demoUiSaved); demoUiSaved = null; render(); } }, active: () => demoMode, hasEntries: () => entries.length > 0,
  dropRate: () => { if (demoMode && rates.length) { rates.shift(); render(); } },
  prepareMonth: () => {   // show the latest month that has demo data (a sewer may have nothing in the first days of this month)
    if (!demoMode) return;
    const days = entries.filter(e => me.role !== 'sewer' || e.sewer_id === me.id).map(e => e.date).sort();
    if (!days.length) return;
    const d = parse(days[days.length - 1]);
    month = new Date(d.getFullYear(), d.getMonth(), 1); sel = null;
    render();
  },
  prepareSlip: () => {   // close the latest week this demo sewer worked, so a payslip exists to download
    if (!demoMode) return;
    const days = entries.filter(e => e.sewer_id === me.id).map(e => e.date).sort();
    if (!days.length) return;
    swWeek = weekStart(parse(days[days.length - 1]));
    periods[ymd(swWeek)] = {finalized_at: new Date().toISOString(), statements: buildStatements(swWeek)};
    render();
  },
  summaryPreview: async () => { const c = await summaryCanvas(); return c ? c.toDataURL('image/png') : null; },
  slipPreview: slipPreviewForMe
}; // TUTORIAL: lets tab lessons borrow the demo data
