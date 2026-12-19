// Brew lab — app shell and views. Runs entirely in the browser; data in store.js, Drive sync in drive.js.
{
'use strict';
const C = window.Chem;
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const r = (x, d = 1) => (x == null || !isFinite(x)) ? '' : (+x).toFixed(d);
const pad = n => String(n).padStart(2, '0');
const localDate = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const localDT = (d = new Date()) => `${localDate(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const GAL = 3.78541, LB = 2.20462;
const APP_VERSION = '1.1.0';

// ---------- Defaults ----------
const DEF_EQ = {
  name: 'Brewery',
  mashTun: '10 gal Igloo cooler with braided stainless hose', mashTunL: 10 * GAL, mashDeadL: 0.1 * GAL, sparge: 'Batch sparge',
  kettle: 'Keggle with valve, sight glass and thermometer; propane burner', kettleL: 15.5 * GAL, kettleLossL: 0.75 * GAL,
  boilOffLph: 1.25 * GAL, effPct: 72, absorbLpkg: 0.12 * GAL * LB, thicknessLpkg: 1.5 / 4 * GAL * LB, shrinkPct: 4,
  chiller: 'Immersion chiller', fermenter: '6.5 gal glass carboy', fermenterL: 6.5 * GAL, fermControl: 'Temperature-controlled fridge', flaskL: 2, stirPlate: true,
  batchL: 5 * GAL, boilMin: 60, packaging: 'Keg', waterSource: 'ro', roRate: '',
  custom: { Ca: '', Mg: '', Na: '', Cl: '', SO4: '', alk: '', pH: '' }, notes: ''
};
const malt = (name, kind, L, ppg, extra = {}) => ({ id: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), name, kind, L, ppg, ...C.estimateMalt(kind, L), acidPct: kind === 'acid' ? 3 : 0, src: 'est', ...extra });
const DEF_MALTS = [
  malt('Pilsner malt', 'base', 1.6, 37), malt('Pale ale malt', 'base', 3, 37), malt('Vienna malt', 'base', 3.5, 36),
  malt('Munich light (Type I)', 'base', 6, 37), malt('Munich dark (Type II)', 'base', 9, 37), malt('Melanoidin malt', 'base', 27, 33),
  malt('CaraMunich I', 'crystal', 34, 34), malt('CaraMunich II', 'crystal', 46, 34), malt('CaraMunich III', 'crystal', 57, 34),
  malt('Caramel 60', 'crystal', 60, 34), malt('Chocolate malt', 'roast', 350, 28), malt('Carafa Special II (dehusked)', 'roast', 425, 32),
  malt('Roasted barley', 'roast', 500, 25), malt('Acidulated malt (Sauermalz)', 'acid', 2, 33),
];
const PRESETS = [
  { id: 'dunkel', name: 'Dunkel / Schwarzbier', t: { Ca: 50, Mg: 5, Na: 10, Cl: 70, SO4: 40 } },
  { id: 'bock', name: 'Bock / Doppelbock', t: { Ca: 50, Mg: 5, Na: 10, Cl: 75, SO4: 30 } },
  { id: 'alt', name: 'Altbier', t: { Ca: 60, Mg: 5, Na: 10, Cl: 50, SO4: 75 } },
  { id: 'scot', name: 'Scottish ale', t: { Ca: 50, Mg: 5, Na: 25, Cl: 70, SO4: 35 } },
  { id: 'bal', name: 'Balanced', t: { Ca: 50, Mg: 5, Na: 10, Cl: 60, SO4: 60 } },
  { id: 'soft', name: 'Soft lager', t: { Ca: 20, Mg: 3, Na: 5, Cl: 20, SO4: 20 } },
];
const STAGES = [
  ['water', 'Water (RO check)'], ['mash15', 'Mash, 10–15 min'], ['mashend', 'Mash, end'], ['sparge', 'Late runnings'],
  ['preboil', 'Pre-boil'], ['knockout', 'Knockout'], ['ferm', 'Into fermenter'], ['fermcheck', 'Fermentation check'], ['final', 'Final'], ['other', 'Other'],
];
const QTYS = [['pH', 'pH'], ['sg', 'Gravity (SG)'], ['temp', 'Temperature'], ['vol', 'Volume'], ['tds', 'TDS'], ['acid', 'Acid added'], ['note', 'Note only']];
const YFORMS = [['dry', 'Dry'], ['liquid', 'Liquid'], ['slurry', 'Harvested slurry']];
const AIR = [['stir', 'Stir plate'], ['shake', 'Shaken regularly'], ['none', 'No agitation']];
const HOPUSE = ['Boil', 'Whirlpool', 'First wort', 'Dry hop'];
const STATUS = ['Planning', 'Brew day', 'Fermenting', 'Conditioning', 'On tap', 'Finished'];
const stageName = id => (STAGES.find(s => s[0] === id) || ['', id])[1];

function newBatch(name = 'New batch') {
  return {
    id: uid(), name, style: '', date: localDate(), status: 'Planning', created: new Date().toISOString(),
    batchL: S.eq.batchL, boilMin: S.eq.boilMin, grains: [],
    water: { source: S.eq.waterSource || 'ro', preset: 'bal', target: { ...PRESETS[4].t }, enabled: ['gyp', 'cacl', 'eps', 'nacl'], mode: 'auto', manual: {}, split: 'volume', soda: 0, lime: 0, mashPH: 5.4, acid: 'lac88', acidPlan: null, trimPH: '' },
    hops: [], yeast: newYeast(), extras: [],
    shop: { have: {} },
    // Reserved for the fridge link (later phase): fermentation plan and readings archived from Home Assistant.
    ferm: { plan: [], readings: [], source: null },
    log: [], notes: '', tasting: '', schema: 1
  };
}
function newYeast() { return { name: '', lab: '', lot: '', form: 'dry', kind: 'ale', strainId: '', mfgDate: '', packs: 1, packCellsB: 100, rateId: 'auto', ogOverride: '', dry: { sachetG: 11.5, cellsPerG: 10, doseMin: 50, doseMax: 80, rehydC: '25–29' }, slurry: { mL: '', harvested: '', concBpmL: 1, viabPct: 90 }, starter: { use: false, steps: [], pitchTime: '18:00', crash: true }, log: { pitchC: '', pitchAt: '', activeAt: '', notes: '' } }; }
// Yeast records from before the Yeast page: keep values, add new fields, move starterL into a starter step.
function upgradeYeast(y) {
  const d = newYeast(); y = y || {};
  const out = { ...d, ...y, dry: { ...d.dry, ...(y.dry || {}) }, slurry: { ...d.slurry, ...(y.slurry || {}) }, starter: { ...d.starter, ...(y.starter || {}) }, log: { ...d.log, ...(y.log || {}) } };
  if (+y.starterL > 0 && !(y.starter?.steps?.length)) { out.starter.use = true; out.starter.steps = [{ L: +y.starterL, sg: 1.037, air: 'stir' }]; }
  delete out.starterL;
  return out;
}
// Fill in fields added after a batch was first saved, so old files keep working.
function upgradeBatch(b) {
  b.hops ??= []; b.extras ??= []; b.shop ??= { have: {} }; b.shop.have ??= {};
  b.yeast = upgradeYeast(b.yeast);
  b.ferm ??= { plan: [], readings: [], source: null };
  b.log ??= []; b.grains ??= []; b.schema ??= 1;
  return b;
}

// ---------- State ----------
const S = { eq: structuredClone(DEF_EQ), malts: structuredClone(DEF_MALTS), settings: { units: 'us', ha: { url: '', beerEntity: '', fridgeEntity: '', setpointEntity: '' } }, batches: {}, cur: null, loaded: false };
let view = (location.hash || '').slice(1) || 'batches';
const cur = () => S.batches[S.cur] || null;

// ---------- Units ----------
const CONV = {
  vol: { us: ['gal', 1 / GAL, 2], si: ['L', 1, 1] },
  mass: { us: ['lb', LB, 2], si: ['kg', 1, 2] },
  rate: { us: ['gal/h', 1 / GAL, 2], si: ['L/h', 1, 1] },
  thick: { us: ['qt/lb', 4 / GAL / LB, 2], si: ['L/kg', 1, 2] },
  absorb: { us: ['gal/lb', 1 / GAL / LB, 3], si: ['L/kg', 1, 2] },
  ml: { us: ['mL', 1, 1], si: ['mL', 1, 1] }, g: { us: ['g', 1, 1], si: ['g', 1, 1] },
};
const us = () => S.settings.units !== 'si';
const sys = () => us() ? 'us' : 'si';
const unitOf = k => k === 'temp' ? (us() ? '°F' : '°C') : CONV[k] ? CONV[k][sys()][0] : '';
const toD = (k, x) => { if (x === '' || x == null || !isFinite(x)) return ''; if (k === 'temp') return us() ? x * 9 / 5 + 32 : +x; return CONV[k] ? x * CONV[k][sys()][1] : +x; };
const fromD = (k, x) => { if (x === '' || !isFinite(x)) return ''; x = +x; if (k === 'temp') return us() ? (x - 32) * 5 / 9 : x; return CONV[k] ? x / CONV[k][sys()][1] : x; };
const dp = k => CONV[k] ? CONV[k][sys()][2] : 1;
const fmtU = (k, x, d) => x === '' || x == null || !isFinite(x) ? '–' : `${r(toD(k, x), d ?? dp(k))} ${unitOf(k)}`;

// ---------- Storage ----------
// The app works on S.*; save(path) writes the document to this device at once (store.js)
// and schedules a Drive sync (drive.js). Paths: app/equipment, app/malts, app/settings, batches/<id>.
const pend = {};
const keyOf = path => path.startsWith('batches/') ? 'batch:' + path.slice(8) : path.slice(4);
function docFor(path) {
  if (path === 'app/equipment') return S.eq;
  if (path === 'app/malts') return { list: S.malts };
  if (path === 'app/settings') return S.settings;
  return S.batches[path.split('/')[1]];
}
function save(path) {
  if (!S.loaded) return;
  clearTimeout(pend[path]);
  pend[path] = setTimeout(() => flush(path), 400);
}
function flush(path) {
  delete pend[path];
  const data = docFor(path), key = keyOf(path);
  if (data) { if (!Store.put(key, JSON.parse(JSON.stringify(data)))) toast('Device storage full. Export a backup and delete old batches.'); }
  else Store.remove(key);
  scheduleSync();
}
addEventListener('pagehide', () => { for (const p in pend) { clearTimeout(pend[p]); flush(p); } });

let syncT = null;
function scheduleSync(ms = 3000) { clearTimeout(syncT); syncT = setTimeout(() => runSync(false), ms); }
async function runSync(interactive) {
  try { await Drive.sync({ interactive, hooks: { csv: notebookCSV, keepConflictCopy } }); }
  catch (e) { toast(e.message || 'Sync failed'); }
}
function keepConflictCopy(key, data) {
  if (!data) return;
  const n = structuredClone(data); n.id = uid(); n.name = `${data.name} (conflict copy ${localDate()})`;
  Store.put('batch:' + n.id, n);
}
function syncLabel(st) {
  const el = $('#sync'); if (!el) return;
  const last = Drive.status.last ? new Date(Drive.status.last) : null;
  const pending = Store.dirtyCount();
  let t = st.msg || 'Not connected to Drive';
  if (st.state === 'ok' && last) t = `Synced with Drive ${last.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
  if (st.state !== 'ok' && st.state !== 'busy' && pending && st.state !== 'off') t += ` · ${pending} change${pending > 1 ? 's' : ''} waiting`;
  el.innerHTML = `<button id="syncBtn" class="${st.state}" title="${esc(t)}" aria-label="${esc(t)}" ${st.state === 'busy' ? 'disabled' : ''}><span class="sdot"></span>${esc(t)}</button>`;
  $('#syncBtn').onclick = () => Drive.clientId() && S.loaded ? runSync(true) : go('settings');
}
let deferRender = false;
Store.on(e => {
  if (e.type === 'status') syncLabel(e.status);
  if (e.type === 'remote') {
    readAll();
    for (const n of e.notes || []) toast(n);
    const a = document.activeElement;
    if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && $('#view').contains(a)) deferRender = true; else render();
  }
});
document.addEventListener('focusout', () => setTimeout(() => {
  const a = document.activeElement;
  if (deferRender && !(a && /INPUT|TEXTAREA|SELECT/.test(a.tagName))) { deferRender = false; render(); }
}, 0));
addEventListener('online', () => scheduleSync(500));
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') scheduleSync(500); });

function readAll() {
  const eq = Store.get('equipment'), ml = Store.get('malts'), st = Store.get('settings');
  S.eq = { ...structuredClone(DEF_EQ), ...(eq || {}) };
  S.malts = Array.isArray(ml?.list) ? ml.list : structuredClone(DEF_MALTS);
  S.settings = { units: 'us', ha: { url: '', beerEntity: '', fridgeEntity: '', setpointEntity: '' }, ...(st || {}) };
  S.batches = {};
  for (const k of Store.keys()) if (k.startsWith('batch:')) { const b = Store.get(k); if (b) S.batches[b.id] = upgradeBatch(b); }
  if (!cur()) S.cur = Object.values(S.batches).sort((a, b) => (b.date || '').localeCompare(a.date || ''))[0]?.id || null;
}
function load() {
  readAll();
  const c = Store.getLocal('cur', null); if (c && S.batches[c]) S.cur = c;
  S.loaded = true;
  Store.persist();
  syncLabel(Drive.status);
  runSync(false);
}

// ---------- Toast with undo ----------
let toastT = null;
function toast(msg, undo, label = 'Undo') {
  const el = $('#toast');
  el.innerHTML = `<div class="toast" role="status"><span>${esc(msg)}</span>${undo ? `<button id="undo">${esc(label)}</button>` : ''}</div>`;
  if (undo) $('#undo').onclick = () => { undo(); el.innerHTML = ''; };
  clearTimeout(toastT); toastT = setTimeout(() => el.innerHTML = '', 7000);
}

// ---------- Calculation for the current batch ----------
function source(b) {
  const s = b.water.source;
  if (s === 'custom') { const c = S.eq.custom || {}; return { Ca: +c.Ca || 0, Mg: +c.Mg || 0, Na: +c.Na || 0, Cl: +c.Cl || 0, SO4: +c.SO4 || 0, alk: +c.alk || 0, pH: +c.pH || 7 }; }
  return { Ca: 0, Mg: 0, Na: 0, Cl: 0, SO4: 0, alk: 0, pH: 7 };
}
function calc(b) {
  const eq = S.eq, w = b.water;
  const kg = b.grains.reduce((a, g) => a + (+g.kg || 0), 0);
  const v = C.volumes(eq, kg, +b.batchL || 0, +b.boilMin || 0);
  const grav = C.gravity(b.grains, +eq.effPct || 0, v);
  const src = source(b);
  const salts = {};
  if (w.mode === 'auto') {
    const sol = C.solveSalts(w.target, src, w.enabled, v.total);
    for (const k in sol) salts[k] = Math.round(sol[k] * 10) / 10;
  } else for (const s of C.SALTS) if (!s.alkali) salts[s.id] = +w.manual[s.id] || 0;
  salts.soda = +w.soda || 0; salts.lime = +w.lime || 0;
  const share = w.split === 'mash' ? 1 : (v.total > 0 ? v.mash / v.total : 1);
  const mashS = {}, spS = {};
  for (const s of C.SALTS) {
    const gr = salts[s.id] || 0;
    if (s.alkali) { mashS[s.id] = gr; spS[s.id] = 0; continue; }
    mashS[s.id] = gr * share; spS[s.id] = gr - mashS[s.id];
  }
  const ionsT = C.profile(src, salts, v.total), ionsM = C.profile(src, mashS, v.mash);
  const m = { grains: b.grains, V: v.mash, Ca: ionsM.Ca, Mg: ionsM.Mg, alk: src.alk, srcPH: src.pH, sodaMmol: salts.soda * 1000 / 84.007, limeMmol: salts.lime * 1000 / 74.093 };
  const acid = C.acidById(w.acid);
  const tgt = +w.mashPH || 5.4;
  const out = { kg, v, grav, src, salts, mashS, spS, ionsT, ionsM, m, acid, tgt, ok: kg > 0 && v.mash > 0 };
  if (out.ok) {
    out.dose = C.doseFor(m, tgt, acid.kind);
    out.recMl = out.dose.acidMmol / acid.mmolPerUnit;
    out.planMl = w.acidPlan == null || w.acidPlan === '' ? Math.round(out.recMl * 10) / 10 : +w.acidPlan;
    out.planMmol = out.planMl * acid.mmolPerUnit;
    out.pH0 = C.predictPH(m, 0, acid.kind);
    out.pHp = C.predictPH(m, out.planMmol, acid.kind);
    out.fa = C.acidFrac(acid.kind, tgt);
    out.beta = C.beta(m, tgt, out.planMmol, acid.kind);
    out.terms = C.terms(m, out.pHp);
    out.alkMeq = src.alk / 50.04 + salts.soda * 1000 / 84.007 / v.total + 2 * salts.lime * 1000 / 74.093 / v.total;
    out.RA = C.residualAlk(out.alkMeq, ionsT.Ca, ionsT.Mg);
  }
  out.warn = [];
  if (v.mashFill > (+eq.mashTunL || Infinity)) out.warn.push(`The mash needs about ${fmtU('vol', v.mashFill)} of space, more than the ${fmtU('vol', +eq.mashTunL)} mash tun.`);
  if (v.preHot > (+eq.kettleL || Infinity) * 0.85) out.warn.push(`Pre-boil volume ${fmtU('vol', v.preHot)} is above 85% of the ${fmtU('vol', +eq.kettleL)} kettle. Boil-over risk.`);
  return out;
}
const latest = (b, stage, qty) => b.log.filter(e => e.stage === stage && e.qty === qty && e.value !== '' && e.value != null).sort((a, c) => (c.t || '').localeCompare(a.t || ''))[0];

// ---------- Pictures ----------
function glass(srm, cls = 'glass') {
  const col = srm ? C.srmColor(srm) : 'transparent';
  return `<svg class="${cls}" viewBox="0 0 100 130" aria-label="Predicted beer colour"><defs><linearGradient id="gl${Math.round(srm * 10)}" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity=".25"/><stop offset=".35" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></linearGradient></defs>
  <ellipse cx="50" cy="126" rx="34" ry="4" fill="#000" opacity=".18"/>
  <path d="M14 22h72l-7 96a6 6 0 0 1-6 6H27a6 6 0 0 1-6-6z" fill="${col}"/>
  <path d="M14 22h72l-7 96a6 6 0 0 1-6 6H27a6 6 0 0 1-6-6z" fill="url(#gl${Math.round(srm * 10)})"/>
  <path d="M11 20c3-12 15-10 20-14s15-6 22-2 12 0 19 2 15 6 16 14c-1 5-4 7-8 7H18c-5 0-8-3-7-7z" fill="#fbf3e6"/>
  <path d="M14 22h72l-7 96a6 6 0 0 1-6 6H27a6 6 0 0 1-6-6z" fill="none" stroke="currentColor" stroke-opacity=".35" stroke-width="2"/></svg>`;
}

// ---------- Field helpers ----------
const getP = (o, p) => p.split('.').reduce((a, k) => a?.[k], o);
function setP(o, p, v) { const ks = p.split('.'); const last = ks.pop(); const t = ks.reduce((a, k) => a[k], o); t[last] = v; }
const ROOTS = { eq: () => S.eq, b: () => cur(), malts: () => S.malts, set: () => S.settings };
const DOCS = { eq: () => 'app/equipment', b: () => 'batches/' + S.cur, malts: () => 'app/malts', set: () => 'app/settings' };
function val(k, kind) { const [root, ...rest] = k.split('.'); const v = getP(ROOTS[root](), rest.join('.')); return kind && kind !== 'num' && kind !== 'text' ? toD(kind, v) : v; }
function inp(k, kind = 'num', opt = {}) {
  let v = val(k, kind);
  if (kind !== 'text' && v !== '' && v != null && isFinite(v)) v = +(+v).toFixed(opt.d ?? (CONV[kind] ? dp(kind) + (kind === 'mass' ? 1 : 1) : 3));
  const type = kind === 'text' ? 'text' : 'number';
  return `<input id="f-${k.replace(/\./g, '-')}" data-k="${k}" data-kind="${kind}" type="${type}" ${type === 'number' ? `inputmode="decimal" step="${opt.step || 'any'}"` : ''} value="${esc(v ?? '')}" ${opt.ph ? `placeholder="${esc(opt.ph)}"` : ''} ${opt.cls ? `class="${opt.cls}"` : ''} ${opt.aria ? `aria-label="${esc(opt.aria)}"` : ''}>`;
}
const fld = (label, k, kind = 'num', opt = {}) => `<label class="${opt.wide ? 'wide' : ''}">${label}<span class="unit">${inp(k, kind, opt)}${(opt.u ?? unitOf(kind)) ? `<span>${opt.u ?? unitOf(kind)}</span>` : ''}</span></label>`;
const sel = (k, opts, cur, extra = '') => `<select id="f-${k.replace(/\./g, '-')}" data-k="${k}" data-kind="text" ${extra}>${opts.map(([v, t]) => `<option value="${esc(v)}" ${String(v) === String(cur) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;

document.addEventListener('input', e => {
  const el = e.target, k = el.dataset?.k; if (!k) return;
  const kind = el.dataset.kind || 'num', root = k.split('.')[0];
  let v = el.type === 'checkbox' ? el.checked : el.value;
  if (el.dataset.bool) v = v === 'true';
  if (kind !== 'text' && el.type !== 'checkbox') v = v === '' ? '' : fromD(kind, parseFloat(v));
  const rest = k.split('.').slice(1).join('.');
  if (!ROOTS[root]()) return;
  setP(ROOTS[root](), rest, v);
  if (root === 'malts') { const i = +rest.split('.')[0]; const f = rest.split('.')[1]; if (['pHDI', 'b'].includes(f)) S.malts[i].src = 'measured'; }
  save(DOCS[root]());
  if (el.tagName === 'SELECT' || el.dataset.rerender) render(); else refresh();
});

// ---------- Views ----------
const V = {};
function render() {
  if (!S.loaded) return;
  if (!V[view]) view = 'batches';
  const b = cur();
  if (['recipe', 'water', 'yeast', 'notebook', 'shop'].includes(view) && !b) view = 'batches';
  for (const a of document.querySelectorAll('#nav a')) { a.classList.toggle('on', a.dataset.v === view); a.classList.toggle('dis', !b && ['recipe', 'water', 'yeast', 'notebook', 'shop'].includes(a.dataset.v)); }
  $('#curb').innerHTML = b ? `<span>Current batch</span><b>${esc(b.name)}</b><span>${esc(b.status)} · ${esc(b.date)}</span>` : '<span>No batch selected</span>';
  $('#view').innerHTML = V[view].html();
  V[view].after?.();
  refresh();
}
function refresh() { V[view]?.out?.(); const b = cur(); if (b) { const h = $('#curb b'); if (h) h.textContent = b.name; } }
addEventListener('hashchange', () => { view = location.hash.slice(1) || 'batches'; render(); scrollTo(0, 0); });
function go(v) { if (location.hash.slice(1) === v) { view = v; render(); } else location.hash = v; }
function selectBatch(id) { S.cur = id; Store.setLocal('cur', id); }

document.addEventListener('click', e => {
  const t = e.target.closest('[data-act]'); if (!t) return;
  const a = t.dataset.act, b = cur();
  ACT[a]?.(t, b);
});
const ACT = {
  newBatch() { const b = newBatch(); S.batches[b.id] = b; selectBatch(b.id); save('batches/' + b.id); go('recipe'); },
  example() {
    const b = newBatch('Altbier (example)'); b.style = 'Altbier';
    const pick = (id, kg) => ({ ...structuredClone(S.malts.find(m => m.id === id) || DEF_MALTS.find(m => m.id === id)), maltId: id, gid: uid(), kg });
    b.grains = [pick('pilsner-malt', 6 / LB), pick('munich-dark-type-ii-', 3.5 / LB), pick('caramunich-ii', 0.5 / LB), pick('carafa-special-ii-dehusked-', 0.125 / LB)];
    b.water.preset = 'alt'; b.water.target = { ...PRESETS[2].t };
    b.hops = [{ gid: uid(), name: 'Magnum', alpha: 12, g: 28, use: 'Boil', min: 60 }, { gid: uid(), name: 'Spalt', alpha: 4.5, g: 28, use: 'Boil', min: 15 }];
    b.yeast = { ...newYeast(), name: 'Wyeast 1007 German Ale', lab: 'Wyeast', form: 'liquid', kind: 'ale', strainId: 'wy1007', starter: { use: true, steps: [{ L: 1.5, sg: 1.037, air: 'stir' }], pitchTime: '18:00', crash: true } };
    b.extras = [{ gid: uid(), name: 'Whirlfloc', qty: 1, unit: 'tablet' }];
    S.batches[b.id] = b; selectBatch(b.id); save('batches/' + b.id); go('recipe');
  },
  open(t) { selectBatch(t.dataset.id); go('recipe'); },
  dupBatch(t, b) { const n = structuredClone(b); n.id = uid(); n.name = b.name + ' (copy)'; n.log = []; n.tasting = ''; n.status = 'Planning'; n.date = localDate(); n.created = new Date().toISOString(); S.batches[n.id] = n; selectBatch(n.id); save('batches/' + n.id); render(); toast('Batch copied with an empty notebook'); },
  delBatch(t, b) {
    const copy = structuredClone(b); delete S.batches[b.id]; save('batches/' + b.id);
    selectBatch(Object.keys(S.batches)[0] || null); go('batches');
    toast(`Deleted “${copy.name}”`, () => { S.batches[copy.id] = copy; save('batches/' + copy.id); selectBatch(copy.id); render(); });
  },
  addGrain(t, b) { const m = S.malts[0]; b.grains.push({ ...structuredClone(m), maltId: m.id, gid: uid(), kg: 0 }); save('batches/' + b.id); render(); const ins = document.querySelectorAll('[data-k$=".kg"]'); ins[ins.length - 1]?.focus(); },
  delGrain(t, b) { const i = +t.dataset.i; const g = b.grains.splice(i, 1)[0]; save('batches/' + b.id); render(); toast(`Removed ${g.name}`, () => { b.grains.splice(i, 0, g); save('batches/' + b.id); render(); }); },
  units(t) { S.settings.units = t.dataset.u; save('app/settings'); render(); },
  useRec(t, b) { b.water.acidPlan = null; save('batches/' + b.id); render(); },
  addSoda(t, b) { b.water.soda = Math.round(+t.dataset.g * 10) / 10; save('batches/' + b.id); render(); },
  addLog(t, b) {
    const g = id => $('#' + id)?.value ?? '';
    const qty = g('lq'), kind = qty === 'temp' ? 'temp' : qty === 'vol' ? 'vol' : null;
    let value = g('lv'); if (value !== '') value = kind ? fromD(kind, parseFloat(value)) : parseFloat(value);
    const sc = g('ls');
    const entry = { id: uid(), t: logEdited ? g('lt') : localDT(), stage: g('lstage'), qty, value: qty === 'note' ? '' : value, sampleC: sc === '' ? '' : fromD('temp', parseFloat(sc)), note: g('ln') };
    if (qty !== 'note' && value === '') { $('#lv').focus(); return; }
    b.log.push(entry); logEdited = false; lastLog = { stage: entry.stage, qty }; save('batches/' + b.id); render(); toast('Entry recorded');
  },
  delLog(t, b) { const i = b.log.findIndex(e => e.id === t.dataset.id); const e = b.log.splice(i, 1)[0]; save('batches/' + b.id); render(); toast('Entry deleted', () => { b.log.push(e); save('batches/' + b.id); render(); }); },
  recordTrim(t, b) {
    const c = calc(b), meas = +b.water.trimPH; if (!isFinite(meas) || !meas) return;
    b.log.push({ id: uid(), t: localDT(), stage: 'mash15', qty: 'pH', value: meas, sampleC: '', note: 'From brew-day trim' });
    save('batches/' + b.id); toast('Mash pH saved to the notebook'); render();
  },
  recordAcid(t, b) {
    const ml = +t.dataset.ml; if (!(ml > 0)) return;
    b.log.push({ id: uid(), t: localDT(), stage: t.dataset.stage || 'mash15', qty: 'acid', value: ml, sampleC: '', note: C.acidById(b.water.acid).name });
    save('batches/' + b.id); toast('Acid addition saved to the notebook'); render();
  },
  addMalt() { S.malts.push({ id: uid(), name: 'New malt', kind: 'base', L: 3, ppg: 36, ...C.estimateMalt('base', 3), acidPct: 0, src: 'est' }); save('app/malts'); render(); const ins = document.querySelectorAll('[data-k^="malts."][data-k$=".name"]'); ins[ins.length - 1]?.select(); },
  delMalt(t) { const i = +t.dataset.i; const m = S.malts.splice(i, 1)[0]; save('app/malts'); render(); toast(`Removed ${m.name}`, () => { S.malts.splice(i, 0, m); save('app/malts'); render(); }); },
  estMalt(t) { const m = S.malts[+t.dataset.i]; Object.assign(m, C.estimateMalt(m.kind, m.L), { src: 'est' }); save('app/malts'); render(); },
  suggestStarter(t, b) {
    const k = yeastCalc(b);
    if (!k.need) { toast('Original gravity needed (recipe or entered).'); return; }
    const steps = Y.planStarter(k.src, k.need, S.eq.stirPlate === false ? 'shake' : 'stir', +S.eq.flaskL || 2);
    b.yeast.starter.steps = steps; b.yeast.starter.use = steps.length > 0; save('batches/' + b.id); render();
    toast(steps.length ? `Starter: ${steps.map(s => s.L + ' L').join(' + ')}` : 'No starter needed for this pitch.');
  },
  addStep(t, b) { const st = b.yeast.starter.steps; st.push({ L: st.length ? st[st.length - 1].L : 1, sg: 1.037, air: S.eq.stirPlate === false ? 'shake' : 'stir' }); b.yeast.starter.use = true; save('batches/' + b.id); render(); },
  delStep(t, b) { const i = +t.dataset.i; const x = b.yeast.starter.steps.splice(i, 1)[0]; save('batches/' + b.id); render(); toast('Step removed', () => { b.yeast.starter.steps.splice(i, 0, x); save('batches/' + b.id); render(); }); },
  addHop(t, b) { b.hops.push({ gid: uid(), name: '', alpha: '', g: '', use: 'Boil', min: 60 }); save('batches/' + b.id); render(); const ins = document.querySelectorAll('[data-k^="b.hops."][data-k$=".name"]'); ins[ins.length - 1]?.focus(); },
  delHop(t, b) { const i = +t.dataset.i; const h = b.hops.splice(i, 1)[0]; save('batches/' + b.id); render(); toast(`Removed ${h.name || 'hop'}`, () => { b.hops.splice(i, 0, h); save('batches/' + b.id); render(); }); },
  addExtra(t, b) { b.extras.push({ gid: uid(), name: '', qty: '', unit: '' }); save('batches/' + b.id); render(); const ins = document.querySelectorAll('[data-k^="b.extras."][data-k$=".name"]'); ins[ins.length - 1]?.focus(); },
  delExtra(t, b) { const i = +t.dataset.i; const x = b.extras.splice(i, 1)[0]; save('batches/' + b.id); render(); toast(`Removed ${x.name || 'item'}`, () => { b.extras.splice(i, 0, x); save('batches/' + b.id); render(); }); },
  have(t, b) { b.shop.have[t.dataset.key] = t.checked; save('batches/' + b.id); refresh(); },
  async copyShop(t, b) { try { await navigator.clipboard.writeText(shopText(b)); toast('Shopping list copied'); } catch (e) { toast('Copy failed. Use Print instead.'); } },
  printShop() { print(); },
  async connect() { try { await Drive.sync({ interactive: true, hooks: { csv: notebookCSV, keepConflictCopy } }); if (Drive.status.state === 'ok') toast('Connected. Batches are in the Brew lab folder in Drive.'); } catch (e) { toast(e.message || 'Could not connect'); } render(); },
  syncNow() { runSync(true); },
  disconnect() { Drive.signOut(); syncLabel({ state: 'off', msg: 'Not connected to Drive' }); render(); toast('Disconnected. Data remains on this device and in Drive.'); },
  saveClientId() { const v = ($('#clientId')?.value || '').trim(); if (v && !/^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$/.test(v)) { toast('Invalid Google client ID (expected suffix .apps.googleusercontent.com).'); return; } Store.setLocal('clientId', v); render(); toast(v ? 'Client ID saved on this device' : 'Client ID cleared'); },
  exportAll() {
    const all = { app: 'brew-lab', exported: new Date().toISOString(), docs: {} };
    for (const k of Store.keys()) all.docs[k] = Store.get(k);
    download(`brew-lab backup ${localDate()}.json`, JSON.stringify(all, null, 2), 'application/json');
  },
  exportCSV(t, b) { download(`${b.date} ${b.name} notebook.csv`, notebookCSV(b), 'text/csv'); },
  importAll() { $('#importFile').click(); },
  resetEq() { const old = structuredClone(S.eq); S.eq = { ...structuredClone(DEF_EQ), custom: old.custom }; save('app/equipment'); render(); toast('Equipment reset to defaults', () => { S.eq = old; save('app/equipment'); render(); }); },
};
let logEdited = false, lastLog = { stage: 'mash15', qty: 'pH' };
document.addEventListener('change', e => {
  const el = e.target;
  if (el.id === 'lt') logEdited = true;
  if (el.id === 'lq') { const q = el.value; const u = $('#lvu'); if (u) u.textContent = q === 'temp' ? unitOf('temp') : q === 'vol' ? unitOf('vol') : q === 'tds' ? 'ppm' : q === 'acid' ? 'mL' : ''; $('#lv').disabled = q === 'note'; }
  if (el.dataset?.act === 'grainPick') {
    const b = cur(), i = +el.dataset.i, m = S.malts.find(x => x.id === el.value); if (!m) return;
    b.grains[i] = { ...structuredClone(m), maltId: m.id, gid: b.grains[i].gid, kg: b.grains[i].kg }; save('batches/' + b.id); render();
  }
  if (el.dataset?.act === 'strainPick') {
    const b = cur(), x = Y.STRAINS.find(q => q.id === el.value); b.yeast.strainId = el.value;
    if (x) { Object.assign(b.yeast, { name: x.name, lab: x.lab, form: x.form, kind: x.kind }); if (x.dose) Object.assign(b.yeast.dry, { doseMin: x.dose[0], doseMax: x.dose[1] }); }
    save('batches/' + b.id); render();
  }
  if (el.dataset?.act === 'salt') { const b = cur(); const s = new Set(b.water.enabled); el.checked ? s.add(el.value) : s.delete(el.value); b.water.enabled = [...s]; save('batches/' + b.id); refresh(); }
  if (el.dataset?.act === 'preset') { const b = cur(), p = PRESETS.find(x => x.id === el.value); b.water.preset = el.value; if (p) b.water.target = { ...p.t }; save('batches/' + b.id); render(); }
  if (el.dataset?.act === 'kind') { const m = S.malts[+el.dataset.i]; m.kind = el.value; if (m.src === 'est') Object.assign(m, C.estimateMalt(m.kind, m.L)); if (m.kind === 'acid' && !m.acidPct) m.acidPct = 3; save('app/malts'); render(); }
});

const unitsBtn = () => `<div class="row" role="group" aria-label="Units"><button data-act="units" data-u="us" class="${us() ? 'pri' : ''}">US units</button><button data-act="units" data-u="si" class="${us() ? '' : 'pri'}">Metric</button></div>`;

// ----- All batches -----
V.batches = {
  html() {
    const list = Object.values(S.batches).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    if (!list.length) return `<div class="head"><h1>Batches</h1></div>
      <div class="empty">${glass(9)}<h2>No batches yet</h2><p class="soft">A batch holds the grain bill, the water plan and all brew-day measurements.</p>
      <div class="row"><button class="pri" data-act="newBatch">New batch</button><button data-act="example">Load example Altbier</button></div></div>`;
    return `<div class="head"><h1>Batches</h1><button class="pri" data-act="newBatch">New batch</button></div>
    <div class="bcards">${list.map(b => { const c = calc(b), mp = latest(b, 'mash15', 'pH'); return `<button class="bcard ${b.id === S.cur ? 'on' : ''}" data-act="open" data-id="${esc(b.id)}">${glass(c.grav.srm)}<span><b>${esc(b.name)}</b><span class="soft">${esc(b.style || 'No style set')} · ${esc(b.date)}</span><br><span class="tag">${esc(b.status)}</span> <span class="soft num">${c.ok ? `OG ${r(c.grav.og, 3)} · pHₘ ${r(c.pHp, 2)}${mp ? ` → ${r(mp.value, 2)}` : ''}` : 'No grain bill yet'}</span></span></button>`; }).join('')}</div>`;
  }
};

// ----- Recipe (batch record) -----
V.recipe = {
  html() {
    const b = cur(), c = calc(b);
    return `<div class="hero"><div id="glassBox">${glass(c.grav.srm)}</div><div>
      <input class="title" data-k="b.name" data-kind="text" id="f-b-name" value="${esc(b.name)}" aria-label="Batch name">
      <div class="fields" style="margin-top:10px">
        <label>Style${inp('b.style', 'text', { ph: 'e.g. Altbier' })}</label>
        <label>Brew date<input type="date" id="f-b-date" data-k="b.date" data-kind="text" value="${esc(b.date)}"></label>
        <label>Status${sel('b.status', STATUS.map(s => [s, s]), b.status)}</label>
      </div></div></div>
    <div class="g2">
      <section class="card"><div class="row" style="justify-content:space-between"><h2>Grain bill</h2><button data-act="addGrain">Add malt</button></div>
        ${b.grains.length ? `<div class="scroll"><table><thead><tr><th>Malt</th><th class="n">Amount</th><th class="n">%</th><th class="n">Colour</th><th></th></tr></thead><tbody>
        ${b.grains.map((g, i) => `<tr><td><select data-act="grainPick" data-i="${i}" aria-label="Malt">${S.malts.some(m => m.id === g.maltId) ? '' : `<option>${esc(g.name)}</option>`}${S.malts.map(m => `<option value="${esc(m.id)}" ${m.id === g.maltId ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select></td>
          <td class="n"><span class="unit">${inp(`b.grains.${i}.kg`, 'mass', { aria: 'Amount' })}<span>${unitOf('mass')}</span></span></td>
          <td class="n" id="pct${i}"></td><td class="n nw">${r(g.L, 0)} °L</td>
          <td><button class="x" data-act="delGrain" data-i="${i}" aria-label="Remove ${esc(g.name)}">×</button></td></tr>`).join('')}
        </tbody></table></div><p class="soft" style="margin-top:8px">Malt values are copied into the batch when a malt is selected; later library edits do not change existing records. Values are edited in the Malt library.</p>`
        : `<p class="soft">No malts. Volumes, gravity and the water plan appear once a malt is added.</p>`}
      </section>
      <section class="card"><h2>Brew-day numbers</h2>
        <div class="fields" style="margin-bottom:14px">${fld('Into fermenter', 'b.batchL', 'vol')}${fld('Boil time', 'b.boilMin', 'num', { u: 'min' })}</div>
        <div class="kpis" id="rkpi"></div><div id="rwarn"></div>
        <p class="soft" style="margin-top:10px">From the equipment profile: efficiency, boil-off, losses and grain absorption (Equipment page).</p>
      </section>
    </div>
    <section class="card" style="margin-top:18px"><div class="row" style="justify-content:space-between"><h2>Hops</h2><button data-act="addHop">Add hop</button></div>
        ${b.hops.length ? `<div class="scroll"><table class="stack hops"><thead><tr><th>Hop</th><th class="n">α-acid</th><th class="n">Amount</th><th>Use</th><th class="n">Time</th><th></th></tr></thead><tbody>
        ${b.hops.map((h, i) => `<tr><td>${inp(`b.hops.${i}.name`, 'text', { aria: 'Hop', ph: 'e.g. Spalt' })}</td>
          <td class="n"><span class="unit">${inp(`b.hops.${i}.alpha`, 'num', { d: 1, aria: 'Alpha acid' })}<span>%</span></span></td>
          <td class="n"><span class="unit">${inp(`b.hops.${i}.g`, 'num', { d: 0, aria: 'Grams' })}<span>g</span></span></td>
          <td>${sel(`b.hops.${i}.use`, HOPUSE.map(u => [u, u]), h.use, 'aria-label="Use"')}</td>
          <td class="n"><span class="unit">${inp(`b.hops.${i}.min`, 'num', { d: 0, aria: 'Minutes' })}<span>${h.use === 'Dry hop' ? 'days' : 'min'}</span></span></td>
          <td><button class="x" data-act="delHop" data-i="${i}" aria-label="Remove hop">×</button></td></tr>`).join('')}</tbody></table></div>`
        : `<p class="soft">No hops.</p>`}
    </section>
    <div class="g2" style="margin-top:18px">
      <section class="card"><h2>Yeast</h2><div class="fields">
        <label class="wide">Strain${inp('b.yeast.name', 'text', { ph: 'e.g. SafAle S-04' })}</label>
        <label>Form${sel('b.yeast.form', YFORMS, b.yeast.form)}</label>
        <label>Type${sel('b.yeast.kind', [['ale', 'Ale'], ['lager', 'Lager']], b.yeast.kind)}</label>
      </div><p class="soft" style="margin-top:8px" id="ysum"></p><div class="row"><a class="btnlink" href="#yeast">Pitch rate, starter and yeast log</a></div>
      </section>
      <section class="card"><div class="row" style="justify-content:space-between"><h2>Other ingredients</h2><button data-act="addExtra">Add item</button></div>
        ${b.extras.length ? `<table><tbody>${b.extras.map((x, i) => `<tr><td>${inp(`b.extras.${i}.name`, 'text', { aria: 'Item', ph: 'e.g. Whirlfloc' })}</td><td class="n" style="width:110px">${inp(`b.extras.${i}.qty`, 'num', { d: 1, aria: 'Quantity' })}</td><td style="width:90px">${inp(`b.extras.${i}.unit`, 'text', { aria: 'Unit', ph: 'unit' })}</td><td style="width:44px"><button class="x" data-act="delExtra" data-i="${i}" aria-label="Remove item">×</button></td></tr>`).join('')}</tbody></table>` : `<p class="soft">Finings, nutrients, spices, etc.</p>`}
      </section>
    </div>
    <section class="card" style="margin-top:18px"><h2>Notes</h2><textarea id="f-b-notes" data-k="b.notes" data-kind="text" placeholder="Recipe intent, mash schedule, fermentation plan…">${esc(b.notes)}</textarea></section>
    <div class="row" style="margin-top:18px"><button data-act="dupBatch">Copy as a new batch</button><button class="ghost" data-act="delBatch">Delete this batch</button></div>`;
  },
  out() {
    const b = cur(), c = calc(b);
    $('#glassBox').innerHTML = glass(c.grav.srm);
    b.grains.forEach((g, i) => { const el = $('#pct' + i); if (el) el.textContent = c.kg ? r(100 * (+g.kg || 0) / c.kg, 0) + '%' : ''; });
    const k = (lab, v) => `<div class="kpi"><b class="num">${v}</b><span>${lab}</span></div>`;
    $('#rkpi').innerHTML = k('Grain', fmtU('mass', c.kg)) + k('Original gravity', c.kg ? r(c.grav.og, 3) : '–') + k('Pre-boil gravity', c.kg ? r(c.grav.pre, 3) : '–') + k('Colour', c.kg ? r(c.grav.srm, 0) + ' SRM' : '–')
      + k('Total water', fmtU('vol', c.v.total)) + k('Mash water', fmtU('vol', c.v.mash)) + k('Sparge water', fmtU('vol', c.v.sparge)) + k('Pre-boil (hot)', fmtU('vol', c.v.preHot));
    $('#rwarn').innerHTML = c.warn.map(w => `<div class="warn">${esc(w)}</div>`).join('');
    const ys = $('#ysum'); if (ys) ys.textContent = yeastSummary(b);
  }
};

// ----- Water -----
const IONLAB = { Ca: 'Ca²⁺', Mg: 'Mg²⁺', Na: 'Na⁺', Cl: 'Cl⁻', SO4: 'SO₄²⁻', HCO3: 'HCO₃⁻' };
V.water = {
  html() {
    const b = cur(), w = b.water;
    return `<div class="head"><div><h1>Water for ${esc(b.name)}</h1><p class="soft" style="margin:6px 0 0">Salt additions, predicted mash pH and acid dose for the target pH.</p></div></div>
    <section class="card" style="margin-bottom:18px"><div class="row" style="justify-content:space-between;align-items:flex-start">
      <div><h2>Mash pH</h2><p class="soft">At room temperature (20–25 °C sample).</p></div>
      <label style="width:150px">Target pHₘ${inp('b.water.mashPH', 'num', { step: '0.01', d: 2 })}</label></div>
      <div class="gauge" id="gauge"></div><div id="ph-sum" class="kpis" style="margin-top:12px"></div></section>
    <div class="g2">
      <section class="card"><h2>Ion targets</h2>
        <div class="fields">
          <label>Source water${sel('b.water.source', [['ro', 'RO water'], ['di', '18 MΩ·cm DI'], ['custom', 'Tap or custom (Equipment page)']], w.source)}</label>
          <label>Starting point<select id="f-preset" data-act="preset">${PRESETS.map(p => `<option value="${p.id}" ${p.id === w.preset ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}<option value="custom" ${w.preset === 'custom' ? 'selected' : ''}>Custom</option></select></label>
        </div>
        <div class="fields" style="margin-top:12px">${C.IONS.map(k => fld(IONLAB[k], 'b.water.target.' + k, 'num', { u: 'mg/L', d: 0 })).join('')}</div>
        <p class="soft" style="margin-top:8px">Starting points are brewing heuristics from historical water and the literature, not derivations. Calibrate against notebook data.</p>
        <h3 style="margin-top:16px">Resulting water <span class="soft" style="font:500 14px Barlow">(all water; green tick = target)</span></h3><div id="ions"></div><div id="ratio" class="soft"></div>
      </section>
      <section class="card"><h2>Salt additions</h2>
        <div class="fields">
          <label>Method${sel('b.water.mode', [['auto', 'Solve for targets'], ['manual', 'Manual (grams)']], w.mode)}</label>
          <label>Where salts go${sel('b.water.split', [['volume', 'Split mash and sparge by volume'], ['mash', 'All in the mash']], w.split)}</label>
        </div>
        ${w.mode === 'auto' ? `<p style="margin:12px 0 4px" class="soft">Salts the solver may use:</p><div class="row">${C.SALTS.filter(s => !s.alkali).map(s => `<label class="row" style="flex-direction:row;gap:6px;color:var(--ink)"><input type="checkbox" data-act="salt" value="${s.id}" ${w.enabled.includes(s.id) ? 'checked' : ''} style="width:20px;min-height:20px">${esc(s.name)}</label>`).join('')}</div>`
        : `<div class="fields" style="margin-top:12px">${C.SALTS.filter(s => !s.alkali).map(s => fld(s.name, 'b.water.manual.' + s.id, 'num', { u: 'g', d: 1 })).join('')}</div>`}
        <div class="fields" style="margin-top:12px">${fld('Baking soda (mash)', 'b.water.soda', 'num', { u: 'g', d: 1 })}${fld('Slaked lime (mash)', 'b.water.lime', 'num', { u: 'g', d: 1 })}</div>
        <div class="scroll" style="margin-top:14px"><table id="salts"></table></div>
      </section>
    </div>
    <div class="g2" style="margin-top:18px">
      <section class="card"><h2>Acid</h2>
        <div class="fields"><label>Acid${sel('b.water.acid', C.ACIDS.map(a => [a.id, a.name]), w.acid)}</label>
        <label>Planned dose<span class="unit">${inp('b.water.acidPlan', 'num', { d: 1, ph: 'recommended' })}<span>mL</span></span></label></div>
        <div id="acidOut" style="margin-top:12px"></div>
      </section>
      <section class="card"><h2>Brew-day trim</h2><p class="soft">Cooled mash sample, 10 to 15 min after mash-in.</p>
        <label style="max-width:220px">Measured pHₘ${inp('b.water.trimPH', 'num', { step: '0.01', d: 2 })}</label>
        <div id="trimOut" style="margin-top:12px"></div>
      </section>
    </div>
    <details class="card" style="margin-top:18px;background:var(--panel);border-radius:14px;padding:6px 18px 14px"><summary>Show the working</summary><div id="work"></div></details>`;
  },
  out() {
    const b = cur(), c = calc(b), w = b.water;
    const g = $('#gauge'); if (!g) return;
    if (!c.ok) {
      g.innerHTML = ''; $('#ph-sum').innerHTML = `<p class="soft">Mash pH prediction requires a grain bill (Recipe page).</p>`;
    } else {
      const lo = 5.0, hi = 6.0, pos = x => Math.max(0, Math.min(100, (x - lo) / (hi - lo) * 100));
      const meas = latest(b, 'mash15', 'pH');
      let h = `<div class="bar"></div>` + [5.0, 5.2, 5.4, 5.6, 5.8, 6.0].map(x => `<span class="tk" style="left:${pos(x)}%">${x.toFixed(1)}</span>`).join('');
      h += `<span class="mk up" style="left:${pos(c.tgt)}%">Target ${r(c.tgt, 2)}<i style="background:var(--hop)"></i></span>`;
      if (Math.abs(c.pH0 - c.pHp) > 0.005) { const close = Math.abs(c.pH0 - c.tgt) < 0.28; h += `<span class="mk up" style="left:${pos(c.pH0)}%;opacity:.6${close ? ';top:-14px' : ''}">No acid ${r(c.pH0, 2)}<i${close ? ' style="height:46px"' : ''}></i></span>`; }
      g.innerHTML = h;
      const k = (lab, v, cls = '') => `<div class="kpi"><b class="num ${cls}">${v}</b><span>${lab}</span></div>`;
      $('#ph-sum').innerHTML = k('Predicted, no acid', r(c.pH0, 2)) + k(`Predicted with ${r(c.planMl, 1)} mL`, r(c.pHp, 2), Math.abs(c.pHp - c.tgt) < 0.05 ? 'good' : 'bad') + k('Measured (latest)', meas ? r(meas.value, 2) : '–') + k('Residual alkalinity', `${r(c.RA * 50.04, 0)} ppm`);
    }
    // ions
    const t = w.target;
    $('#ions').innerHTML = [...C.IONS, 'HCO3'].map(k => { const v = c.ionsT[k] || 0, tg = +t[k]; const mx = Math.max(v, tg || 0, 1) * 1.25; return `<div class="ionrow"><b>${IONLAB[k]}</b><div class="track"><div class="fill" style="width:${v / mx * 100}%"></div>${tg ? `<div class="tgt" style="left:${tg / mx * 100}%"></div>` : ''}</div><span class="num">${r(v, 0)} ${tg ? `<span class="soft">/ ${r(tg, 0)}</span>` : ''} mg/L</span></div>`; }).join('');
    $('#ratio').textContent = `SO₄²⁻ : Cl⁻ = ${c.ionsT.Cl > 0 ? r(c.ionsT.SO4 / c.ionsT.Cl, 2) : '–'} (mass ratio). In the mash: Ca²⁺ ${r(c.ionsM.Ca, 0)} mg/L.`;
    // salts table
    const rows = C.SALTS.filter(s => c.salts[s.id] > 0);
    $('#salts').innerHTML = rows.length ? `<thead><tr><th>Salt</th><th class="n">Total</th><th class="n">Mash</th><th class="n">Sparge</th></tr></thead><tbody>${rows.map(s => `<tr><td>${esc(s.name)} <span class="soft">${s.formula}</span></td><td class="n"><b>${r(c.salts[s.id], 1)} g</b></td><td class="n">${r(c.mashS[s.id], 1)} g</td><td class="n">${r(c.spS[s.id], 1)} g</td></tr>`).join('')}</tbody>
      <tfoot><tr><td class="soft">Water</td><td class="n soft">${fmtU('vol', c.v.total)}</td><td class="n soft">${fmtU('vol', c.v.mash)}</td><td class="n soft">${fmtU('vol', c.v.sparge)}</td></tr></tfoot>` : `<tbody><tr><td class="soft">No salts needed for these targets.</td></tr></tbody>`;
    // acid
    if (!c.ok) { $('#acidOut').innerHTML = ''; $('#trimOut').innerHTML = ''; $('#work').innerHTML = ''; return; }
    const ao = $('#acidOut');
    if (c.dose.acidMmol > 0) {
      const now = Math.round(c.planMl * 0.75 * 10) / 10;
      ao.innerHTML = `<div class="call"><span class="soft">Recommended to reach ${r(c.tgt, 2)}</span><div class="big num">${r(c.recMl, 1)} mL</div><span class="soft">${r(c.dose.acidMmol, 1)} mmol ${esc(c.acid.name)}</span></div>
      ${w.acidPlan != null && w.acidPlan !== '' ? `<p style="margin-top:10px">Planned: ${r(c.planMl, 1)} mL. <button class="ghost" data-act="useRec">Use recommended dose</button></p>` : ''}
      <p style="margin-top:10px"><b>Brew day:</b> add <b>${r(now, 1)} mL</b> to the strike water (75%) and hold back <b>${r(c.planMl - now, 1)} mL</b> for the trim. Undershooting the dose is easier to correct than overshooting.</p>
      <div class="row"><button data-act="recordAcid" data-ml="${now}" data-stage="mash15">Log ${r(now, 1)} mL added</button></div>
      <p class="soft" style="margin-top:8px">RO sparge water requires no acid.</p>`;
    } else {
      const sodaG = c.dose.sodaMmol * 84.007 / 1000, limeG = c.dose.limeMmol * 74.093 / 1000;
      ao.innerHTML = `<div class="call"><span class="soft">No acid required. Predicted pHₘ ${r(c.pH0, 2)} is below target.</span><div class="big num">${r(sodaG, 1)} g</div><span class="soft">baking soda in the mash, or ${r(limeG, 1)} g slaked lime</span></div>
        <div class="row" style="margin-top:10px"><button data-act="addSoda" data-g="${sodaG}">Add ${r(sodaG, 1)} g baking soda to the plan</button></div>`;
    }
    // trim
    const meas = +w.trimPH, to = $('#trimOut');
    if (!(meas > 3 && meas < 8)) to.innerHTML = `<p class="soft">Enter the measured pH. The trim uses the mash buffer capacity β = ${r(c.beta, 0)} mEq/pH.</p>`;
    else {
      const d = meas - c.tgt;
      if (Math.abs(d) < 0.02) to.innerHTML = `<div class="call"><div class="big">On target</div><span class="soft">No addition needed.</span></div>`;
      else if (d > 0) { const n = c.beta * d / c.fa, ml = n / c.acid.mmolPerUnit; to.innerHTML = `<div class="call"><span class="soft">Add</span><div class="big num">${r(ml, 1)} mL</div><span class="soft">${esc(c.acid.name)} (${r(n, 1)} mmol). Stir, wait 5 min, re-measure.</span></div>`; }
      else { const n = c.beta * -d / (1 + C.carb(c.tgt).q), gr = n * 84.007 / 1000; to.innerHTML = `<div class="call"><span class="soft">Reading is ${r(-d, 2)} below target. Optional correction:</span><div class="big num">${r(gr, 1)} g</div><span class="soft">baking soda. Stir, wait 5 min, re-measure.</span></div>`; }
      to.innerHTML += `<div class="row" style="margin-top:10px"><button data-act="recordTrim">Save reading to notebook</button>${d > 0.02 ? `<button data-act="recordAcid" data-ml="${r(c.beta * d / c.fa / c.acid.mmolPerUnit, 1)}" data-stage="mash15">Log trim addition</button>` : ''}</div>`;
    }
    // working
    const T = c.terms;
    $('#work').innerHTML = `<p>Proton balance at the predicted pHₘ = ${r(c.pHp, 3)}. Positive Z means protons taken up [mEq].</p>
      <div class="scroll"><table class="pm"><tbody>
      <tr><td>Z<sub>malt</sub> = Σ mᵢ·bᵢ·(pHᵢ⁰ − pHₘ)</td><td>${r(T.Zmalt, 1)} mEq</td></tr>
      <tr><td>Z<sub>acid malt</sub> = −n<sub>lac</sub>·f<sub>a</sub> (n<sub>lac</sub> = ${r(T.lacMmol, 1)} mmol)</td><td>${r(T.Zamalt, 1)} mEq</td></tr>
      <tr><td>Z<sub>H₂O</sub> = V·C<sub>T</sub>·[q(pHₘ) − q(pH<sub>s</sub>)]</td><td>${r(T.Zh2o, 1)} mEq</td></tr>
      <tr><td>Z<sub>salt</sub> = −V·([Ca²⁺]/3.5 + [Mg²⁺]/7)</td><td>${r(T.Zsalt, 1)} mEq</td></tr>
      <tr><td>Z<sub>alk</sub> (baking soda, lime)</td><td>${r(T.Zalk, 1)} mEq</td></tr>
      <tr><td>Z<sub>a</sub> = −n<sub>a</sub>·f<sub>a</sub>(pHₘ) (n<sub>a</sub> = ${r(c.planMmol, 1)} mmol)</td><td>${r(-c.planMmol * C.acidFrac(c.acid.kind, c.pHp), 1)} mEq</td></tr>
      <tr><td>Mash water V</td><td>${r(c.v.mash, 2)} L</td></tr>
      <tr><td>β = −∂(ΣZ)/∂pHₘ at target</td><td>${r(c.beta, 1)} mEq/pH</td></tr>
      <tr><td>f<sub>a</sub> at target, ${esc(c.acid.name)}</td><td>${r(c.fa, 3)}</td></tr>
      <tr><td>Acid strength</td><td>${r(c.acid.mmolPerUnit, 2)} mmol/mL</td></tr>
      </tbody></table></div>
      <h3 style="margin-top:12px">Per malt</h3><div class="scroll"><table class="pm"><thead><tr><th>Malt</th><th class="n">mᵢ [kg]</th><th class="n">bᵢ [mEq/(kg·pH)]</th><th class="n">pHᵢ⁰</th><th class="n">Zᵢ [mEq]</th></tr></thead><tbody>
      ${b.grains.map(g => `<tr><td>${esc(g.name)}${g.src === 'est' ? ' <span class="soft">(estimate)</span>' : ''}</td><td>${r(g.kg, 3)}</td><td>${r(g.b, 0)}</td><td>${r(g.pHDI, 2)}</td><td>${r((+g.kg || 0) * (+g.b || 0) * ((+g.pHDI || 0) - c.pHp), 1)}</td></tr>`).join('')}</tbody></table></div>
      <p class="soft">Full nomenclature and derivation on the Method page.</p>`;
  }
};

// ----- Notebook -----
V.notebook = {
  html() {
    const b = cur();
    const sorted = [...b.log].sort((a, c) => (a.t || '').localeCompare(c.t || ''));
    return `<div class="head"><div><h1>Notebook: ${esc(b.name)}</h1><p class="soft" style="margin:6px 0 0">Readings compared with predicted values.</p></div></div>
    <div class="g2">
      <section class="card"><h2>Record a measurement</h2>
        <div class="fields">
          <label>Stage<select id="lstage">${STAGES.map(([v, t]) => `<option value="${v}" ${v === lastLog.stage ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
          <label>What<select id="lq">${QTYS.map(([v, t]) => `<option value="${v}" ${v === lastLog.qty ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
          <label>Value<span class="unit"><input id="lv" type="number" inputmode="decimal" step="any"><span id="lvu"></span></span></label>
          <label>Sample temp<span class="unit"><input id="ls" type="number" inputmode="decimal" step="any"><span>${unitOf('temp')}</span></span></label>
          <label>Time<input id="lt" type="datetime-local" value="${localDT()}"></label>
          <label class="wide">Note<input id="ln" type="text" placeholder="Optional"></label>
        </div>
        <div class="row" style="margin-top:12px"><button class="pri" data-act="addLog">Record</button><span class="soft">Timestamp is taken at Record unless edited.</span></div>
      </section>
      <section class="card"><h2>Predicted vs measured</h2><div class="scroll"><table class="pm" id="pvm"></table></div></section>
    </div>
    <section class="card" style="margin-top:18px"><div class="row" style="justify-content:space-between"><h2>Log</h2>${sorted.length ? '<button data-act="exportCSV">Download CSV</button>' : ''}</div>
      ${sorted.length ? `<div class="scroll"><table class="stack" id="log"><thead><tr><th>Time</th><th>Stage</th><th>What</th><th class="n">Value</th><th class="n">Sample</th><th>Note</th><th></th></tr></thead><tbody>
      ${sorted.map(e => `<tr><td class="num">${esc((e.t || '').replace('T', ' '))}</td><td>${esc(stageName(e.stage))}</td><td>${esc((QTYS.find(q => q[0] === e.qty) || ['', e.qty])[1])}</td><td class="n">${esc(fmtLog(e))}</td><td class="n">${e.sampleC !== '' && e.sampleC != null ? esc(fmtU('temp', e.sampleC, 0)) : ''}</td><td>${esc(e.note)}</td><td><button class="x" data-act="delLog" data-id="${esc(e.id)}" aria-label="Delete entry">×</button></td></tr>`).join('')}
      </tbody></table></div>` : `<p class="soft">No entries. Brew-day readings (mash pH, gravities, volumes, temperatures) are listed here.</p>`}
    </section>
    <section class="card" style="margin-top:18px"><h2>Tasting notes</h2><textarea id="f-b-tasting" data-k="b.tasting" data-kind="text" placeholder="Appearance, aroma, flavour, mouthfeel, changes for next batch…">${esc(b.tasting)}</textarea></section>`;
  },
  after() { const q = $('#lq'); if (q) q.dispatchEvent(new Event('change', { bubbles: true })); },
  out() {
    const b = cur(), c = calc(b), t = $('#pvm'); if (!t) return;
    const L = (s, q) => latest(b, s, q);
    const row = (lab, pred, meas, d, fmt, tol) => {
      const has = meas != null && meas !== '' && isFinite(meas);
      const del = has && pred != null && isFinite(pred) ? meas - pred : null;
      return `<tr><td>${lab}</td><td>${pred != null && isFinite(pred) ? fmt(pred) : '–'}</td><td>${has ? fmt(meas) : '–'}</td><td class="${del == null ? '' : Math.abs(del) <= tol + 1e-9 ? 'good' : 'bad'}">${del == null ? '' : (del > 0 ? '+' : '') + r(fmt === fV ? toD('vol', del) : del, d)}</td></tr>`;
    };
    const fV = x => fmtU('vol', x), fp = x => r(x, 2), fg = x => r(x, 3);
    const og = L('knockout', 'sg')?.value, fgm = L('final', 'sg')?.value;
    const acidUsed = b.log.filter(e => e.qty === 'acid').reduce((a, e) => a + (+e.value || 0), 0);
    t.innerHTML = `<thead><tr><th>Quantity</th><th class="n">Predicted</th><th class="n">Measured</th><th class="n">Δ</th></tr></thead><tbody>
      ${row('Mash pH, 10–15 min', c.ok ? c.pHp : null, L('mash15', 'pH')?.value, 2, fp, 0.05)}
      ${row('Mash pH, end', c.ok ? c.pHp : null, L('mashend', 'pH')?.value, 2, fp, 0.08)}
      ${row('Pre-boil volume (hot)', c.v.preHot, L('preboil', 'vol')?.value, dp('vol'), fV, 0.5)}
      ${row('Pre-boil gravity', c.ok ? c.grav.pre : null, L('preboil', 'sg')?.value, 3, fg, 0.003)}
      ${row('Post-boil volume (hot)', c.v.postHot, L('knockout', 'vol')?.value, dp('vol'), fV, 0.5)}
      ${row('Original gravity', c.ok ? c.grav.og : null, og, 3, fg, 0.003)}
      ${row('Into fermenter', +b.batchL, L('ferm', 'vol')?.value, dp('vol'), fV, 0.5)}
      ${row('Final gravity', null, fgm, 3, fg, 0)}
      ${row('Final beer pH', null, L('final', 'pH')?.value, 2, fp, 0)}
      <tr><td>Acid used (logged)</td><td>${c.ok && c.dose.acidMmol > 0 ? r(c.recMl, 1) + ' mL' : '–'}</td><td>${acidUsed ? r(acidUsed, 1) + ' mL' : '–'}</td><td></td></tr>
      ${og && fgm ? `<tr><td>ABV, apparent attenuation</td><td></td><td>${r((og - fgm) * 131.25, 1)}%, ${r((og - fgm) / (og - 1) * 100, 0)}%</td><td></td></tr>` : ''}
      </tbody>`;
  }
};
function fmtLog(e) {
  if (e.qty === 'note' || e.value === '' || e.value == null) return '';
  if (e.qty === 'temp') return fmtU('temp', e.value, 1);
  if (e.qty === 'vol') return fmtU('vol', e.value);
  if (e.qty === 'sg') return r(e.value, 3);
  if (e.qty === 'pH') return r(e.value, 2);
  if (e.qty === 'tds') return r(e.value, 0) + ' ppm';
  if (e.qty === 'acid') return r(e.value, 1) + ' mL';
  return String(e.value);
}
// Notebook as CSV (written next to the batch in Drive, and used by Export). SI units, ISO-like local times.
function notebookCSV(b) {
  const q = v => { v = v == null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  const unit = { pH: '', sg: '', temp: 'degC', vol: 'L', tds: 'ppm', acid: 'mL', note: '' };
  const rows = [['time', 'stage', 'quantity', 'value', 'unit', 'sample_temp_degC', 'note']];
  for (const e of [...(b.log || [])].sort((a, c) => (a.t || '').localeCompare(c.t || '')))
    rows.push([e.t, stageName(e.stage), e.qty, e.value === '' || e.value == null ? '' : +(+e.value).toFixed(5), unit[e.qty] ?? '', e.sampleC === '' || e.sampleC == null ? '' : +(+e.sampleC).toFixed(2), e.note]);
  return rows.map(r => r.map(q).join(',')).join('\r\n') + '\r\n';
}

// ----- Yeast -----
const Y = window.Yeast;
const pitchDate = b => { const t = b.yeast.starter?.pitchTime || '18:00'; return new Date(`${b.date || localDate()}T${t}`); };
function yeastCalc(b) {
  const y = b.yeast, c = calc(b);
  const ogPlan = c.ok ? c.grav.og : null;
  const og = +y.ogOverride > 1 ? +y.ogOverride : ogPlan;
  const volL = +b.batchL || 0;
  const rateId = y.rateId === 'auto' ? Y.suggestRate(y.kind, og || 1.050) : y.rateId;
  const rate = Y.rateById(rateId);
  const P = og ? Y.plato(og) : null;
  const need = og ? Y.cellsNeeded(rate.r, volL, og) : null;
  const at = pitchDate(b);
  const out = { og, ogPlan, ogSrc: +y.ogOverride > 1 ? 'entered' : 'recipe', volL, rate, rateId, P, need, at, src: 0, viab: 1, st: null };
  out.dry = Y.drySachets(volL || 1, +y.dry.sachetG || 11.5, +y.dry.doseMin || 50, +y.dry.doseMax || 80);
  if (y.form === 'dry') { out.viab = 1; out.src = out.dry.n * (+y.dry.sachetG || 0) * (+y.dry.cellsPerG || 0); }
  else if (y.form === 'liquid') { out.viab = Y.viability(y.mfgDate, at); out.src = (+y.packs || 0) * (+y.packCellsB || 100) * out.viab; }
  else { const sc = Y.slurryCells(y.slurry.mL, y.slurry.concBpmL, (+y.slurry.viabPct || 0) / 100, y.slurry.harvested, at); out.viab = sc.viab; out.src = sc.cells; }
  out.useStarter = y.form !== 'dry' && y.starter.use && y.starter.steps.length > 0;
  if (out.useStarter) out.st = Y.runStarter(out.src, y.starter.steps);
  out.pitched = out.st ? out.st.cells : out.src;
  out.eff = P && volL ? out.pitched / (volL * P) : null; // 10⁶ cells/(mL·°P) = B/(L·°P)
  out.packsNoStarter = need ? Math.ceil(need / ((+y.packCellsB || 100) * Math.max(out.viab, 0.01))) : null;
  out.tl = out.useStarter ? Y.timeline(at, y.starter.steps, y.starter.crash ? 24 : 0) : [];
  const ko = latest(b, 'knockout', 'sg')?.value, fg = latest(b, 'final', 'sg')?.value;
  out.ogMeas = ko; out.fg = fg; out.aa = Y.apparentAttenuation(+ko || og, +fg);
  const la = y.log.pitchAt && y.log.activeAt ? (new Date(y.log.activeAt) - new Date(y.log.pitchAt)) / 3600000 : NaN;
  out.lagH = isFinite(la) && la >= 0 ? la : null;
  out.strain = Y.STRAINS.find(x => x.id === y.strainId) || null;
  return out;
}
function yeastSummary(b) {
  const y = b.yeast; if (!y.name) return 'No strain selected.';
  const k = yeastCalc(b);
  if (y.form === 'dry') return `${y.name}: ${k.dry.n} × ${r(y.dry.sachetG, 1)} g sachet${k.dry.n > 1 ? 's' : ''} (${r(k.dry.gPerHL, 0)} g/hL).`;
  const st = k.st ? `, starter ${k.st.steps.map(s => r(s.L, 1) + ' L').join(' + ')}` : '';
  return `${y.name}: ${k.pitched ? r(k.pitched, 0) : '–'} B cells pitched${st}${k.need ? ` (${r(k.need, 0)} B needed)` : ''}.`;
}
const dtIn = (k, type, aria) => { const v = val(k, 'text') ?? ''; return `<input type="${type}" id="f-${k.replace(/\./g, '-')}" data-k="${k}" data-kind="text" value="${esc(v)}" ${aria ? `aria-label="${esc(aria)}"` : ''}>`; };
const fmtDT = d => d && !isNaN(d) ? d.toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '–';
V.yeast = {
  html() {
    const b = cur(), y = b.yeast, f = y.form;
    return `<div class="head"><div><h1>Yeast for ${esc(b.name)}</h1><p class="soft" style="margin:6px 0 0">Pitch rate, starter or rehydration, and the fermentation record.</p></div></div>
    <div class="g2">
      <section class="card"><h2>Strain</h2><div class="fields">
        <label class="wide">Fill from list<select data-act="strainPick" aria-label="Strain list"><option value="">Other (enter below)</option>${Y.STRAINS.map(x => `<option value="${x.id}" ${x.id === y.strainId ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
        <label class="wide">Strain${inp('b.yeast.name', 'text', { ph: 'e.g. SafAle S-04' })}</label>
        <label>Laboratory${inp('b.yeast.lab', 'text')}</label><label>Lot${inp('b.yeast.lot', 'text')}</label>
        <label>Form${sel('b.yeast.form', YFORMS, f)}</label><label>Type${sel('b.yeast.kind', [['ale', 'Ale'], ['lager', 'Lager']], y.kind)}</label>
        ${f !== 'slurry' ? `<label>Manufacture date${dtIn('b.yeast.mfgDate', 'date')}</label>` : ''}
      </div><p class="soft" id="strainInfo" style="margin-top:10px"></p></section>
      <section class="card"><h2>Pitch rate</h2><div class="fields">
        ${fld('Original gravity', 'b.yeast.ogOverride', 'num', { d: 3, step: '0.001', u: 'SG', ph: 'from recipe' })}
        <label>Pitch rate<select id="f-b-yeast-rateId" data-k="b.yeast.rateId" data-kind="text"><option value="auto" ${y.rateId === 'auto' ? 'selected' : ''}>Suggested for type and gravity</option>${Y.RATES.map(x => `<option value="${x.id}" ${x.id === y.rateId ? 'selected' : ''}>${esc(x.name)}: ${x.r}</option>`).join('')}</select></label>
      </div><div class="kpis" id="ykpi" style="margin-top:14px"></div></section>
    </div>
    ${f === 'dry' ? `<div class="g2" style="margin-top:18px">
      <section class="card"><h2>Dry yeast</h2><div class="fields">
        ${fld('Sachet mass', 'b.yeast.dry.sachetG', 'num', { d: 1, u: 'g' })}${fld('Dose, minimum', 'b.yeast.dry.doseMin', 'num', { d: 0, u: 'g/hL' })}${fld('Dose, maximum', 'b.yeast.dry.doseMax', 'num', { d: 0, u: 'g/hL' })}${fld('Viable cells', 'b.yeast.dry.cellsPerG', 'num', { d: 0, u: 'B/g' })}
      </div><div id="dryOut" style="margin-top:12px"></div><p class="soft">Dose range from the manufacturer's data sheet. Dry yeast needs no starter.</p></section>
      <section class="card"><h2>Rehydration</h2><div class="fields">${fld('Water temperature', 'b.yeast.dry.rehydC', 'text', { u: '°C' })}</div><ol id="rehyd" class="steps"></ol></section>
    </div>` : ''}
    ${f === 'liquid' ? `<section class="card" style="margin-top:18px"><h2>Liquid yeast</h2><div class="fields">
        ${fld('Packs', 'b.yeast.packs', 'num', { d: 0, u: '' })}${fld('Cells per pack at manufacture', 'b.yeast.packCellsB', 'num', { d: 0, u: 'B' })}
      </div><div id="liqOut" style="margin-top:12px"></div></section>` : ''}
    ${f === 'slurry' ? `<section class="card" style="margin-top:18px"><h2>Repitch from slurry</h2><div class="fields">
        ${fld('Slurry volume', 'b.yeast.slurry.mL', 'num', { d: 0, u: 'mL' })}<label>Harvest date${dtIn('b.yeast.slurry.harvested', 'date')}</label>
        ${fld('Yeast concentration', 'b.yeast.slurry.concBpmL', 'num', { d: 2, u: 'B/mL' })}${fld('Viability at harvest', 'b.yeast.slurry.viabPct', 'num', { d: 0, u: '%' })}
      </div><div id="slOut" style="margin-top:12px"></div><p class="soft">Thick, settled slurry is about 1 B/mL; estimates range up to about 5 B/mL. A cell count with a hemocytometer replaces the estimate.</p></section>` : ''}
    ${f !== 'dry' ? `<section class="card" style="margin-top:18px"><div class="row" style="justify-content:space-between"><h2>Starter</h2>
        <div class="row"><label class="row" style="flex-direction:row;gap:8px;color:var(--ink)"><input type="checkbox" data-k="b.yeast.starter.use" ${y.starter.use ? 'checked' : ''} style="width:20px;min-height:20px" data-rerender="1">Use a starter</label>
        <button data-act="suggestStarter">Suggest steps</button><button data-act="addStep">Add step</button></div></div>
      ${y.starter.steps.length ? `<div class="scroll"><table class="stack"><thead><tr><th>Step</th><th>Volume</th><th>Gravity</th><th>Aeration</th><th class="n">DME</th><th class="n">Inoculation</th><th class="n">Cells after</th><th></th></tr></thead><tbody>
        ${y.starter.steps.map((st, i) => `<tr><td>${i + 1}</td><td><span class="unit">${inp(`b.yeast.starter.steps.${i}.L`, 'num', { d: 2, aria: 'Volume' })}<span>L</span></span></td>
          <td>${inp(`b.yeast.starter.steps.${i}.sg`, 'num', { d: 3, step: '0.001', aria: 'Gravity' })}</td><td>${sel(`b.yeast.starter.steps.${i}.air`, AIR, st.air, 'aria-label="Aeration"')}</td>
          <td class="n" id="sdme${i}"></td><td class="n" id="sinoc${i}"></td><td class="n" id="send${i}"></td><td><button class="x" data-act="delStep" data-i="${i}" aria-label="Remove step">×</button></td></tr>`).join('')}
        </tbody></table></div>` : `<p class="soft">No starter steps. "Suggest steps" sizes the smallest starter that reaches the target count, using the flask and stir plate from the Equipment page.</p>`}
      <div id="stOut" style="margin-top:12px"></div>
      <h3 style="margin-top:16px">Preparation</h3><ol id="prep" class="steps"></ol>
      <h3 style="margin-top:16px">Timeline</h3><div class="fields" style="max-width:520px"><label>Pitch time on brew day${dtIn('b.yeast.starter.pitchTime', 'time')}</label>
        <label class="row" style="flex-direction:row;gap:8px;color:var(--ink);align-self:end;min-height:44px"><input type="checkbox" data-k="b.yeast.starter.crash" ${y.starter.crash ? 'checked' : ''} style="width:20px;min-height:20px">Cold crash 24 h and decant</label></div>
      <ol id="tl" class="steps"></ol>
    </section>` : ''}
    <div class="g2" style="margin-top:18px">
      <section class="card"><h2>Yeast log</h2><div class="fields">
        ${fld('Pitch temperature', 'b.yeast.log.pitchC', 'temp', { d: 1 })}
        <label>Pitched at${dtIn('b.yeast.log.pitchAt', 'datetime-local')}</label><label>First visible activity${dtIn('b.yeast.log.activeAt', 'datetime-local')}</label>
        <label class="wide">Notes<input type="text" data-k="b.yeast.log.notes" data-kind="text" id="f-b-yeast-log-notes" value="${esc(y.log.notes)}" placeholder="Krausen height, blow-off, off-flavours, harvest"></label>
      </div><div class="kpis" id="ylog" style="margin-top:14px"></div><p class="soft" style="margin-top:8px">Gravities come from the notebook (Knockout and Final, Gravity).</p></section>
      <section class="card"><h2>Strain history</h2><div id="yhist"></div></section>
    </div>
    <details class="card" style="margin-top:18px;background:var(--panel);border-radius:14px;padding:6px 18px 14px"><summary>Method and equations</summary>
      <div class="eq">N = r · V · P / 1000</div>
      <div class="eq">P = −616.868 + 1111.14·SG − 630.272·SG² + 135.997·SG³</div>
      <div class="eq">φ = max(0, 1 − k<sub>v</sub>·t),&nbsp; N<sub>0</sub> = n<sub>p</sub> · N<sub>p</sub> · φ</div>
      <div class="eq">m<sub>DME</sub> = 2.727 · (SG<sub>s</sub> − 1)·1000 · V<sub>s</sub></div>
      <div class="eq">x = N<sub>in</sub> / m<sub>DME</sub>,&nbsp; ΔN = g(x) · m<sub>DME</sub></div>
      <div class="eq">g<sub>stir</sub>(x) = 1.4 for x &lt; 1.4;&nbsp; 2.33 − 0.67·x for 1.4 ≤ x ≤ 3.5;&nbsp; 0 above;&nbsp; g<sub>shake</sub> = 0.62;&nbsp; g<sub>none</sub> = 0.4 (x ≤ 3.5)</div>
      <div class="eq">n<sub>sachet</sub> = ⌈D<sub>min</sub> · V / (100 · m<sub>sachet</sub>)⌉,&nbsp; AA = (OG − FG) / (OG − 1) · 100</div>
      <dl class="nom">
        <dt>N</dt><dd>cells required [10⁹ cells, B]</dd><dt>r</dt><dd>pitch rate [10⁶ cells/(mL·°P)]</dd><dt>V</dt><dd>wort volume into the fermenter [L]</dd>
        <dt>P</dt><dd>original extract [°P]</dd><dt>SG</dt><dd>original specific gravity [–]</dd>
        <dt>φ</dt><dd>viability [–]</dd><dt>k<sub>v</sub></dt><dd>viability loss, 0.007 [1/day]</dd><dt>t</dt><dd>days since manufacture or harvest [day]</dd>
        <dt>n<sub>p</sub>, N<sub>p</sub></dt><dd>packs [–]; cells per pack at manufacture [B]</dd><dt>N<sub>0</sub>, N<sub>in</sub></dt><dd>viable cells pitched into the starter, into a step [B]</dd>
        <dt>m<sub>DME</sub></dt><dd>dry malt extract in a starter step [g]</dd><dt>SG<sub>s</sub>, V<sub>s</sub></dt><dd>starter gravity [–]; starter volume [L]</dd>
        <dt>x</dt><dd>inoculation [B/g extract]</dd><dt>g(x)</dt><dd>new cells per gram of extract [B/g]</dd><dt>ΔN</dt><dd>cells grown in a step [B]</dd>
        <dt>D<sub>min</sub></dt><dd>minimum dry yeast dose [g/hL]</dd><dt>m<sub>sachet</sub></dt><dd>sachet mass [g]</dd><dt>AA</dt><dd>apparent attenuation [%]</dd><dt>OG, FG</dt><dd>original and final specific gravity [–]</dd>
      </dl>
      <p class="soft">Pitch rates and the 0.7 %/day viability loss follow Mr Malty and Brewer's Friend; growth per gram of extract follows K. Troester (braukaiser.com). Step times assumed: stir plate 24 h, shaken 36 h, no agitation 48 h. Results carry about ±15 % uncertainty.</p>
    </details>`;
  },
  out() {
    const b = cur(), y = b.yeast, k = yeastCalc(b), el = $('#ykpi'); if (!el) return;
    const kp = (lab, v, cls = '') => `<div class="kpi"><b class="num ${cls}">${v}</b><span>${lab}</span></div>`;
    const ok = k.need ? k.pitched >= k.need * 0.95 : null;
    el.innerHTML = kp(`OG (${k.ogSrc})`, k.og ? r(k.og, 3) : '–') + kp('Extract', k.P ? r(k.P, 1) + ' °P' : '–') + kp('Rate, 10⁶/(mL·°P)', r(k.rate.r, 2))
      + kp('Cells needed', k.need ? r(k.need, 0) + ' B' : '–') + kp('Cells pitched', r(k.pitched, 0) + ' B', ok == null ? '' : ok ? 'good' : 'bad') + kp('Effective rate', k.eff ? r(k.eff, 2) : '–');
    const si = $('#strainInfo');
    if (si) si.textContent = k.strain ? `${k.strain.lab}: apparent attenuation ${k.strain.att[0]}–${k.strain.att[1]} %, fermentation ${k.strain.tempC[0]}–${k.strain.tempC[1]} °C${k.strain.dose ? `, dose ${k.strain.dose[0]}–${k.strain.dose[1]} g/hL` : ''} (producer data).` : (k.og ? '' : 'No grain bill yet: original gravity can be entered here for planning.');
    const dry = $('#dryOut');
    if (dry) {
      const d = k.dry;
      dry.innerHTML = `<div class="call"><span class="soft">Sachets for ${fmtU('vol', k.volL)}</span><div class="big num">${d.n} × ${r(y.dry.sachetG, 1)} g</div><span class="soft">${r(d.gPerHL, 0)} g/hL (range ${r(d.minG, 1)}–${r(d.maxG, 1)} g for this volume), about ${r(k.src, 0)} B cells</span></div>
        ${d.overMax ? `<div class="warn">Dose exceeds the manufacturer's maximum.</div>` : ''}
        ${k.need && k.src < k.need * 0.95 ? `<p class="soft" style="margin-top:8px">The cell-count model asks for ${r(k.need, 0)} B, about ${Math.ceil(k.need / (y.dry.sachetG * y.dry.cellsPerG))} sachets at ${r(y.dry.cellsPerG, 0)} B/g. The manufacturer's g/hL range is the basis for dry yeast; cells per gram vary by product and lot.</p>` : ''}`;
      const t = y.dry.rehydC || '25–29';
      $('#rehyd').innerHTML = [
        `Sanitise a small vessel. Boil and cool ${r(10 * k.dry.n * y.dry.sachetG, 0)} mL or more of water (at least 10 × the yeast mass) to ${esc(t)} °C.`,
        'Sprinkle the yeast evenly onto the surface. Do not stir.',
        'Rest 15 to 30 min.',
        'Stir gently to a cream.',
        'Pitch within 30 min; the temperature difference to the wort should be under 10 °C.',
        `Alternative per the manufacturer: direct pitch by sprinkling the dry yeast over the wort surface early in filling.`,
      ].map(x => `<li>${x}</li>`).join('');
    }
    const lq = $('#liqOut');
    if (lq) lq.innerHTML = `<p>Viability at pitch: <b>${r(k.viab * 100, 0)} %</b>${y.mfgDate ? ` (${r(Math.max(0, Y.daysBetween(y.mfgDate, k.at)), 0)} days after manufacture)` : ' (no manufacture date: 100 % assumed)'}. Viable cells: <b>${r(k.src, 0)} B</b>.</p>
      ${k.need ? `<p class="soft">Without a starter: ${k.packsNoStarter} pack${k.packsNoStarter > 1 ? 's' : ''} for ${r(k.need, 0)} B.</p>` : ''}`;
    const sl = $('#slOut');
    if (sl) sl.innerHTML = `<p>Viability at pitch: <b>${r(k.viab * 100, 0)} %</b>. Viable cells: <b>${r(k.src, 0)} B</b>${k.need ? `; ${k.src >= k.need ? 'enough' : `short by ${r(k.need - k.src, 0)} B`}` : ''}.${k.need && k.src > 0 ? ` Slurry for the target: ${r(k.need / k.src * (+y.slurry.mL || 0), 0)} mL.` : ''}</p>`;
    if ($('#stOut')) {
      (k.st?.steps || runSteps(b)).forEach((st, i) => { const a = $('#sdme' + i), bb = $('#sinoc' + i), c = $('#send' + i); if (a) a.textContent = r(st.dme, 0) + ' g'; if (bb) bb.textContent = r(st.inoc, 2) + ' B/g'; if (c) c.textContent = r(st.end, 0) + ' B'; });
      $('#stOut').innerHTML = !y.starter.use ? '<p class="soft">Starter not in use.</p>' : k.st ? `<p>Starting cells ${r(k.src, 0)} B → <b>${r(k.st.cells, 0)} B</b> after ${k.st.steps.length} step${k.st.steps.length > 1 ? 's' : ''}; DME ${r(k.st.steps.reduce((a, s) => a + s.dme, 0), 0)} g in total.${k.st.steps.some(s => s.inoc > 3.5) ? ' <span class="bad">A step is above 3.5 B/g: no growth.</span>' : ''}</p>` : '';
      $('#prep').innerHTML = starterPrep(b, k);
      $('#tl').innerHTML = k.tl.map(e => `<li><b>${esc(fmtDT(e.at))}</b>: ${esc(e.label)}</li>`).join('') || '<li class="soft">No starter steps.</li>';
    }
    const lg = $('#ylog');
    if (lg) lg.innerHTML = kp('Lag time', k.lagH != null ? r(k.lagH, 1) + ' h' : '–') + kp('OG (measured)', k.ogMeas ? r(k.ogMeas, 3) : '–') + kp('FG', k.fg ? r(k.fg, 3) : '–')
      + kp('Apparent attenuation', isFinite(k.aa) ? r(k.aa, 0) + ' %' : '–', isFinite(k.aa) && k.strain ? (k.aa >= k.strain.att[0] - 2 && k.aa <= k.strain.att[1] + 2 ? 'good' : 'bad') : '');
    const h = $('#yhist');
    if (h) {
      const name = (y.name || '').trim().toLowerCase();
      const rows = Object.values(S.batches).filter(x => name && (x.yeast?.name || '').trim().toLowerCase() === name).sort((a, c) => (a.date || '').localeCompare(c.date || '')).map(x => {
        const ko = latest(x, 'knockout', 'sg')?.value, fg = latest(x, 'final', 'sg')?.value, aa = Y.apparentAttenuation(+ko, +fg);
        const lag = x.yeast.log.pitchAt && x.yeast.log.activeAt ? (new Date(x.yeast.log.activeAt) - new Date(x.yeast.log.pitchAt)) / 3600000 : NaN;
        return { x, ko, fg, aa, lag };
      });
      const aas = rows.filter(q => isFinite(q.aa)).map(q => q.aa);
      h.innerHTML = !name ? '<p class="soft">No strain selected.</p>' : `<div class="scroll"><table class="pm"><thead><tr><th>Batch</th><th>OG</th><th>FG</th><th>AA [%]</th><th>Pitch</th><th>Lag [h]</th></tr></thead><tbody>
        ${rows.map(q => `<tr><td>${esc(q.x.name)} <span class="soft">${esc(q.x.date)}</span></td><td>${q.ko ? r(q.ko, 3) : '–'}</td><td>${q.fg ? r(q.fg, 3) : '–'}</td><td>${isFinite(q.aa) ? r(q.aa, 0) : '–'}</td><td>${q.x.yeast.log.pitchC !== '' && q.x.yeast.log.pitchC != null ? esc(fmtU('temp', q.x.yeast.log.pitchC, 0)) : '–'}</td><td>${isFinite(q.lag) ? r(q.lag, 1) : '–'}</td></tr>`).join('')}
        </tbody></table></div><p class="soft" style="margin-top:8px">${aas.length ? `Mean apparent attenuation ${r(aas.reduce((a, v) => a + v, 0) / aas.length, 1)} % over ${aas.length} batch${aas.length > 1 ? 'es' : ''}.` : 'No completed batches with measured OG and FG yet.'} These values are kept for the per-strain attenuation fit.</p>`;
    }
  }
};
// Starter preparation procedure, scaled to the planned steps.
function starterPrep(b, k) {
  const y = b.yeast, steps = k.st?.steps || [];
  if (!y.starter.use || !steps.length) return '<li class="soft">No starter planned.</li>';
  const air = { stir: 'on the stir plate', shake: 'with shaking whenever passing (every few hours)', none: 'without agitation' };
  const src = y.form === 'liquid' ? `${r(+y.packs || 1, 0)} pack${(+y.packs || 1) > 1 ? 's' : ''} of ${esc(y.name || 'yeast')} (out of the refrigerator 2 to 3 h ahead to reach room temperature; swell the pack if it is a smack pack)` : `${r(+y.slurry.mL || 0, 0)} mL slurry (warmed to room temperature)`;
  const water = () => esc(b.water?.source === 'di' ? '18 MΩ·cm DI' : 'RO');
  const li = [];
  steps.forEach((st, i) => {
    const n = steps.length > 1 ? `Step ${i + 1}: ` : '';
    const mL = st.L * 1000;
    li.push(`${n}Weigh <b>${r(st.dme, 0)} g</b> light dry malt extract for <b>${r(st.L, 2)} L</b> at ${r(st.sg, 3)}. Mark ${r(st.L, 2)} L on the flask (or boil in a pot and transfer if the flask is not borosilicate).`);
    li.push(`Dissolve the DME in about ${r(mL * 1.1, 0)} mL ${water()} water (≈10 % extra for boil-off). Optional: yeast nutrient at the label rate, and 1 to 2 drops of antifoam (e.g. Fermcap-S) to prevent boil-over.`);
    li.push('Boil 10 to 15 min with a gentle boil, watching the first minutes for foam. Cover the mouth with aluminium foil for the last minutes of the boil.');
    li.push(`Cool in a water bath to 18 to 22 °C with the foil in place. Top up to the ${r(st.L, 2)} L mark with boiled, cooled water. Check gravity if needed (target ${r(st.sg, 3)}).`);
    li.push(`Sanitise the stir bar, pack or jar exterior, scissors and the foil edge. Aerate by swirling, then pitch ${i === 0 ? src : `the decanted slurry from step ${i}`}. Add the stir bar.`);
    li.push(`Grow ${air[st.air] || ''} at 18 to 22 °C, foil loosely over the mouth (no airlock), for about ${Yeast.STEP_HOURS[st.air] || 48} h, until the krausen falls and the yeast settles.`);
    if (i < steps.length - 1) li.push(`Refrigerate 12 to 24 h, decant the clear spent wort leaving the yeast cake, and continue with step ${i + 2}.`);
  });
  if (y.starter.crash) li.push('Cold crash: refrigerate about 24 h (24 to 48 h) so the yeast settles. On brew day, decant the spent starter wort, leaving 100 to 200 mL. Let the slurry warm toward wort temperature (1 to 2 h), swirl to suspend and pitch into the aerated wort.');
  li.push(`${y.starter.crash ? 'Alternative, pitch' : 'Pitch'} at high krausen: pitch the whole active starter 12 to 18 h after the last step begins, without crashing. Spent starter wort goes into the beer, so this suits starters up to about 5 to 10 % of the batch volume (here ${r(steps[steps.length - 1].L / Math.max(+b.batchL, 0.1) * 100, 0)} %).`);
  return li.map(x => `<li>${x}</li>`).join('');
}
function runSteps(b) { return Y.runStarter(0, b.yeast.starter.steps).steps; }

// ----- Shopping list -----
// Built from the recipe and the water plan each time; nothing is stock-tracked.
const ceilTo = (x, step) => Math.ceil(x / step - 1e-9) * step;
function shopItems(b) {
  const c = calc(b), groups = [];
  const grains = {};
  for (const g of b.grains) { const k = g.maltId || g.name; grains[k] ??= { name: g.name, kg: 0 }; grains[k].kg += +g.kg || 0; }
  const gl = Object.entries(grains).filter(([, g]) => g.kg > 0).map(([k, g]) => ({
    key: 'grain:' + k, name: g.name, amount: fmtU('mass', g.kg),
    note: us() ? `buy ${r(ceilTo(g.kg * LB, 0.25), 2)} lb` : `buy ${r(ceilTo(g.kg, 0.1), 1)} kg`,
  }));
  if (gl.length) groups.push({ title: 'Grain', items: gl });
  const hops = {};
  for (const h of b.hops) { if (!h.name && !h.g) continue; const k = `${(h.name || 'Hop').trim()}|${h.alpha || ''}`; hops[k] ??= { name: h.name || 'Hop', alpha: h.alpha, g: 0 }; hops[k].g += +h.g || 0; }
  const hl = Object.entries(hops).map(([k, h]) => ({ key: 'hop:' + k, name: h.name + (h.alpha ? ` (${r(h.alpha, 1)}% α)` : ''), amount: `${r(h.g, 0)} g`, note: `${r(h.g / 28.3495, 2)} oz` }));
  if (hl.length) groups.push({ title: 'Hops', items: hl });
  const y = b.yeast || {}, yl = [];
  const yc = yeastCalc(b);
  if (y.name && y.form === 'dry') yl.push({ key: 'yeast', name: y.name, amount: `${yc.dry.n} × ${r(+y.dry.sachetG, 1)} g sachet${yc.dry.n > 1 ? 's' : ''}`, note: `${r(yc.dry.gPerHL, 0)} g/hL` });
  else if (y.name && y.form === 'liquid') yl.push({ key: 'yeast', name: y.name, amount: `${r(+y.packs || 1, 0)} pack${(+y.packs || 1) > 1 ? 's' : ''}`, note: 'Keep cold; check the manufacture date' });
  if (yc.st && yc.st.steps.length) yl.push({ key: 'dme', name: 'Dry malt extract (starter)', amount: `${r(yc.st.steps.reduce((a, s) => a + s.dme, 0), 0)} g`, note: yc.st.steps.map(s => `${r(s.L, 1)} L at ${r(s.sg, 3)}`).join(', ') });
  if (yl.length) groups.push({ title: 'Yeast', items: yl });
  const wl = [];
  if (c.kg > 0) wl.push({ key: 'water', name: b.water.source === 'di' ? '18 MΩ·cm DI water' : b.water.source === 'custom' ? 'Brewing water' : 'RO water', amount: fmtU('vol', c.v.total), note: `mash ${fmtU('vol', c.v.mash)}, sparge ${fmtU('vol', c.v.sparge)}` });
  if (c.kg > 0) for (const sl of C.SALTS) if (c.salts[sl.id] > 0) wl.push({ key: 'salt:' + sl.id, name: `${sl.name} (${sl.formula})`, amount: `${r(c.salts[sl.id], 1)} g`, note: sl.alkali ? 'mash only' : `mash ${r(c.mashS[sl.id], 1)} g, sparge ${r(c.spS[sl.id], 1)} g` });
  if (c.ok && c.planMl > 0) wl.push({ key: 'acid', name: c.acid.name, amount: `${r(c.planMl, 1)} mL`, note: 'plus a little extra for the brew-day trim' });
  if (wl.length) groups.push({ title: 'Water and pH', items: wl });
  const xl = b.extras.filter(x => x.name).map(x => ({ key: 'extra:' + x.gid, name: x.name, amount: `${x.qty === '' || x.qty == null ? '' : r(x.qty, x.qty % 1 ? 1 : 0)} ${x.unit || ''}`.trim(), note: '' }));
  if (xl.length) groups.push({ title: 'Other', items: xl });
  return groups;
}
function shopText(b) {
  const lines = [`Shopping list: ${b.name} (${b.date})`];
  for (const g of shopItems(b)) {
    lines.push('', g.title.toUpperCase());
    for (const it of g.items) if (!b.shop.have[it.key]) lines.push(`[ ] ${it.name}: ${it.amount}${it.note ? ` (${it.note})` : ''}`);
  }
  return lines.join('\n');
}
V.shop = {
  html() {
    const b = cur();
    return `<div class="head"><div><h1>Shopping list</h1><p class="soft" style="margin:6px 0 0">${esc(b.name)}: derived from the recipe and the water plan. Items already in stock can be ticked off.</p></div>
      <div class="row noprint"><button data-act="copyShop">Copy as text</button><button data-act="printShop">Print</button></div></div>
      <div id="shopOut"></div>`;
  },
  out() {
    const b = cur(), el = $('#shopOut'); if (!el) return;
    const groups = shopItems(b);
    if (!groups.length) { el.innerHTML = `<div class="empty">${glass(6)}<h2>Empty list</h2><p class="soft">Add malts, hops and yeast on the Recipe page.</p><button class="pri" onclick="location.hash='recipe'">Open recipe</button></div>`; return; }
    const left = groups.reduce((a, g) => a + g.items.filter(it => !b.shop.have[it.key]).length, 0);
    el.innerHTML = `<p class="soft noprint">${left ? `${left} item${left > 1 ? 's' : ''} to buy` : 'All items in stock.'}</p><div class="grid">${groups.map(g => `<section class="card shop"><h2>${esc(g.title)}</h2><ul>
      ${g.items.map(it => `<li class="${b.shop.have[it.key] ? 'got' : ''}"><label><input type="checkbox" data-act="have" data-key="${esc(it.key)}" ${b.shop.have[it.key] ? 'checked' : ''}><span><b>${esc(it.name)}</b><span class="soft">${esc(it.note)}</span></span><span class="num amt">${esc(it.amount)}</span></label></li>`).join('')}
      </ul></section>`).join('')}</div>`;
  }
};

// ----- Settings -----
V.settings = {
  html() {
    const id = Drive.clientId(), linked = Store.getLocal('linked', false), fromCfg = !!window.BREWLAB_CONFIG?.googleClientId && !Store.getLocal('clientId', '');
    const st = Drive.status, last = st.last ? new Date(st.last).toLocaleString() : 'never';
    return `<div class="head"><div><h1>Settings</h1><p class="soft" style="margin:6px 0 0">Data is stored on this device and in Google Drive.</p></div>${unitsBtn()}</div>
    <div class="grid">
      <section class="card"><h2>Google Drive</h2>
        ${!id ? `<p>Sync between devices requires a Google OAuth client ID (public, not a secret).</p>`
        : linked ? `<p><span class="tag">Connected</span> Files are in the <b>Brew lab</b> folder in Drive. Last sync: ${esc(last)}.</p>
          <p class="soft">The app can see only the files it created (drive.file scope). The Google token expires after about one hour; the sync button then requests a new sign-in.</p>
          <div class="row"><button class="pri" data-act="syncNow">Sync now</button><button class="ghost" data-act="disconnect">Disconnect</button></div>`
        : `<p>Stores batches in Google Drive as plain JSON and CSV files, readable without the app.</p><div class="row"><button class="pri" data-act="connect">Connect Google Drive</button></div>`}
        <details ${id ? '' : 'open'}><summary>Google client ID</summary>
          <p class="soft">${fromCfg ? 'Set for all devices in config.js. A value entered here overrides it on this device.' : 'Stored on this device only.'}</p>
          <label>Client ID<input id="clientId" type="text" spellcheck="false" autocomplete="off" value="${esc(Store.getLocal('clientId', ''))}" placeholder="${esc(fromCfg ? id : '1234…apps.googleusercontent.com')}"></label>
          <div class="row" style="margin-top:10px"><button data-act="saveClientId">Save</button></div>
        </details>
      </section>
      <section class="card"><h2>Backup</h2>
        <p>Full export (equipment, malt library, all batches and notebooks) as one JSON file, and restore from such a file.</p>
        <div class="row"><button data-act="exportAll">Export backup</button><button data-act="importAll">Restore from a backup</button><input type="file" id="importFile" accept="application/json,.json" hidden></div>
        <p class="soft" style="margin-top:10px">Restore replaces documents with the same key and keeps all others.</p>
      </section>
      <section class="card"><h2>Fridge link</h2>
        <p class="soft">Coming in a later phase: live beer and fridge temperatures and setpoints from Home Assistant, over the Tailscale HTTPS address. Each batch already has a place to archive its fermentation readings.</p>
      </section>
      <section class="card"><h2>About</h2>
        <p>Brew lab ${APP_VERSION}. Works offline once installed. <a href="../">Home</a> · <a href="../privacy.html">Privacy</a> · <a href="https://github.com/dkuncick/brew-lab">Source</a></p>
        <p class="soft">This device: ${Store.keys().length} document${Store.keys().length === 1 ? '' : 's'}; ${Store.dirtyCount()} waiting to sync.</p>
      </section>
    </div>`;
  }
};
function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name.replace(/[\\/:*?"<>|]+/g, ' '); document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
document.addEventListener('change', async e => {
  if (e.target.id !== 'importFile') return;
  const f = e.target.files?.[0]; if (!f) return;
  try {
    const all = JSON.parse(await f.text());
    if (all?.app !== 'brew-lab' || typeof all.docs !== 'object') throw new Error('bad');
    let n = 0;
    for (const [k, v] of Object.entries(all.docs)) if (/^(equipment|malts|settings|batch:[\w-]+)$/.test(k) && v && typeof v === 'object') { Store.put(k, v); n++; }
    readAll(); render(); scheduleSync(500); toast(`Restored ${n} document${n === 1 ? '' : 's'}`);
  } catch (err) { toast('Not a Brew lab backup file.'); }
  e.target.value = '';
});

// ----- Equipment -----
V.equipment = {
  html() {
    const e = S.eq;
    return `<div class="head"><div><h1>Equipment</h1><p class="soft" style="margin:6px 0 0">Shared by all batches. Defaults are to be calibrated from notebook data.</p></div>${unitsBtn()}</div>
    <div class="grid">
      <section class="card"><h2>Mash</h2><div class="fields">
        <label class="wide">Mash tun${inp('eq.mashTun', 'text')}</label>${fld('Capacity', 'eq.mashTunL', 'vol')}${fld('Dead space', 'eq.mashDeadL', 'vol')}
        <label>Lautering${sel('eq.sparge', [['Batch sparge', 'Batch sparge']], e.sparge)}</label>
        ${fld('Mash thickness', 'eq.thicknessLpkg', 'thick')}${fld('Grain absorption', 'eq.absorbLpkg', 'absorb')}${fld('Brewhouse efficiency', 'eq.effPct', 'num', { u: '%' })}
      </div></section>
      <section class="card"><h2>Boil</h2><div class="fields">
        <label class="wide">Kettle${inp('eq.kettle', 'text')}</label>${fld('Capacity', 'eq.kettleL', 'vol')}${fld('Kettle loss', 'eq.kettleLossL', 'vol')}
        ${fld('Boil-off rate', 'eq.boilOffLph', 'rate')}${fld('Cooling shrinkage', 'eq.shrinkPct', 'num', { u: '%' })}${fld('Default boil', 'eq.boilMin', 'num', { u: 'min' })}
        <label class="wide">Chilling${inp('eq.chiller', 'text')}</label>
      </div></section>
      <section class="card"><h2>Fermentation and packaging</h2><div class="fields">
        <label class="wide">Fermenter${inp('eq.fermenter', 'text')}</label>${fld('Fermenter volume', 'eq.fermenterL', 'vol')}${fld('Default batch size', 'eq.batchL', 'vol')}
        <label class="wide">Temperature control${inp('eq.fermControl', 'text')}</label>${fld('Starter flask, usable volume', 'eq.flaskL', 'num', { d: 1, u: 'L' })}
        <label>Stir plate${sel('eq.stirPlate', [['true', 'Yes'], ['false', 'No']], String(e.stirPlate !== false), 'data-bool="1"')}</label><label>Packaging${inp('eq.packaging', 'text')}</label>
      </div></section>
      <section class="card"><h2>Water</h2><div class="fields">
        <label class="wide">Default source${sel('eq.waterSource', [['ro', 'RO water (home 5-stage)'], ['di', '18 MΩ·cm DI'], ['custom', 'Tap or custom profile']], e.waterSource)}</label>
        <label class="wide">RO output rate${inp('eq.roRate', 'text', { ph: 'e.g. 0.5 gal/h' })}</label></div>
        <h3 style="margin-top:14px">Tap or custom profile</h3><p class="soft">From a lab report. RO and DI are taken as zero ions.</p>
        <div class="fields">${['Ca', 'Mg', 'Na', 'Cl', 'SO4'].map(k => fld(IONLAB[k], 'eq.custom.' + k, 'num', { u: 'mg/L' })).join('')}${fld('Alkalinity', 'eq.custom.alk', 'num', { u: 'ppm CaCO₃' })}${fld('pH', 'eq.custom.pH', 'num')}</div>
      </section>
    </div>
    <section class="card" style="margin-top:18px"><h2>Notes</h2><textarea id="f-eq-notes" data-k="eq.notes" data-kind="text" placeholder="Calibration notes, system quirks…">${esc(e.notes)}</textarea>
    <div class="row" style="margin-top:12px"><button class="ghost" data-act="resetEq">Reset to defaults</button></div></section>`;
  }
};

// ----- Malt library -----
const KINDS = [['base', 'Base / kilned'], ['crystal', 'Crystal / caramel'], ['roast', 'Roasted'], ['acid', 'Acidulated'], ['adjunct', 'Adjunct']];
V.malts = {
  html() {
    return `<div class="head"><div><h1>Malt library</h1><p class="soft" style="margin:6px 0 0">pHᵢ⁰ is the distilled-water mash pH; bᵢ the buffering capacity in mEq/(kg·pH). Estimates are derived from type and colour; measured values replace them.</p></div><button class="pri" data-act="addMalt">Add malt</button></div>
    <section class="card"><div class="scroll"><table class="stack"><thead><tr><th>Name</th><th>Type</th><th>Colour [°L]</th><th>Extract [ppg]</th><th>pHᵢ⁰</th><th>bᵢ</th><th>Lactic [%]</th><th>Source</th><th></th></tr></thead><tbody>
    ${S.malts.map((m, i) => `<tr><td>${inp(`malts.${i}.name`, 'text', { aria: 'Name' })}</td>
      <td><select data-act="kind" data-i="${i}" aria-label="Type">${KINDS.map(([v, t]) => `<option value="${v}" ${v === m.kind ? 'selected' : ''}>${t}</option>`).join('')}</select></td>
      <td>${inp(`malts.${i}.L`, 'num', { d: 1, aria: 'Colour' })}</td><td>${inp(`malts.${i}.ppg`, 'num', { d: 0, aria: 'Extract' })}</td>
      <td>${inp(`malts.${i}.pHDI`, 'num', { d: 2, step: '0.01', aria: 'pH DI' })}</td><td>${inp(`malts.${i}.b`, 'num', { d: 0, aria: 'Buffer' })}</td>
      <td>${m.kind === 'acid' ? inp(`malts.${i}.acidPct`, 'num', { d: 1, aria: 'Lactic acid percent' }) : ''}</td>
      <td>${m.src === 'est' ? '<span class="soft">Estimate</span>' : `<span class="tag">Measured</span> <button class="ghost" data-act="estMalt" data-i="${i}">Re-estimate</button>`}</td>
      <td><button class="x" data-act="delMalt" data-i="${i}" aria-label="Remove ${esc(m.name)}">×</button></td></tr>`).join('')}
    </tbody></table></div>
    <p class="soft" style="margin-top:10px">For acidulated malt the lactic acid is counted separately and the malt itself is treated like a pale base malt. Use the maltster's specification (typically 2 to 4%).</p></section>`;
  }
};

// ----- Method -----
V.method = {
  html() {
    return `<div class="head"><h1>Method and equations</h1></div>
    <div class="g2">
    <section class="card"><h2>Mash pH: proton balance</h2>
      <p>Each component takes up or releases protons as it moves from its reference state to the mash pH. The mash settles where the sum is zero.</p>
      <div class="eq">Z<sub>malt</sub> + Z<sub>acid malt</sub> + Z<sub>H₂O</sub> + Z<sub>salt</sub> + Z<sub>alk</sub> + Z<sub>a</sub> = 0</div>
      <div class="eq">Z<sub>malt</sub> = Σ<sub>i</sub> m<sub>i</sub> b<sub>i</sub> (pH<sub>i</sub><sup>0</sup> − pH<sub>m</sub>)</div>
      <div class="eq">Z<sub>H₂O</sub> = V C<sub>T</sub> [q(pH<sub>m</sub>) − q(pH<sub>s</sub>)],&nbsp; q = −(α<sub>1</sub> + 2α<sub>2</sub>)</div>
      <div class="eq">C<sub>T</sub> = (Alk − [OH⁻] + [H⁺]) / (α<sub>1</sub> + 2α<sub>2</sub>) at pH<sub>s</sub></div>
      <div class="eq">Z<sub>salt</sub> = −V ([Ca²⁺]/3.5 + [Mg²⁺]/7)</div>
      <div class="eq">Z<sub>alk</sub> = n<sub>soda</sub> [1 + q(pH<sub>m</sub>)] + 2 n<sub>lime</sub></div>
      <div class="eq">Z<sub>a</sub> = −n<sub>a</sub> f<sub>a</sub>(pH<sub>m</sub>),&nbsp; Z<sub>acid malt</sub> = −n<sub>lac</sub> f<sub>lac</sub>(pH<sub>m</sub>)</div>
      <p>Solved for pH<sub>m</sub> by bisection on [3, 8]; every term is monotonic in pH<sub>m</sub>.</p>
      <h3>Acid dose and trim</h3>
      <div class="eq">n<sub>a</sub> = F(pH<sub>t</sub>) / f<sub>a</sub>(pH<sub>t</sub>),&nbsp; F = ΣZ without added acid</div>
      <div class="eq">Δn<sub>a</sub> = β (pH<sub>m,meas</sub> − pH<sub>t</sub>) / f<sub>a</sub>,&nbsp; β = −∂F/∂pH<sub>m</sub></div>
      <p>If F(pH<sub>t</sub>) &lt; 0 the mash is too acidic: baking soda n = −F / [1 + q(pH<sub>t</sub>)], or slaked lime n = −F / (2 − 2/3.5), since lime's own Ca²⁺ acts through Z<sub>salt</sub>.</p>
    </section>
    <section class="card"><h2>Nomenclature</h2><dl class="nom">
      <dt>pH<sub>m</sub></dt><dd>mash pH at 25 °C [–]</dd><dt>pH<sub>t</sub></dt><dd>target mash pH [–]</dd>
      <dt>Z<sub>j</sub></dt><dd>protons taken up by component j, + = taken up [mEq]</dd>
      <dt>m<sub>i</sub></dt><dd>mass of malt i [kg]</dd><dt>b<sub>i</sub></dt><dd>buffering capacity of malt i [mEq/(kg·pH)]</dd>
      <dt>pH<sub>i</sub><sup>0</sup></dt><dd>distilled-water mash pH of malt i [–]</dd><dt>V</dt><dd>mash water volume [L]</dd>
      <dt>pH<sub>s</sub></dt><dd>source water pH [–]</dd><dt>Alk</dt><dd>source alkalinity [mEq/L] (ppm as CaCO₃ ÷ 50.04)</dd>
      <dt>C<sub>T</sub></dt><dd>total carbonate [mmol/L]</dd><dt>α<sub>1</sub>, α<sub>2</sub></dt><dd>fractions of C<sub>T</sub> as HCO₃⁻ and CO₃²⁻ [–]; pK<sub>1</sub> = 6.35, pK<sub>2</sub> = 10.33 at 25 °C</dd>
      <dt>q</dt><dd>charge per mole of carbonate [eq/mol]</dd><dt>[Ca²⁺], [Mg²⁺]</dt><dd>mash-water concentrations [mEq/L]</dd>
      <dt>n<sub>a</sub></dt><dd>added acid [mmol]</dd><dt>f<sub>a</sub></dt><dd>protons released per mole of acid at pH<sub>m</sub> [–]; lactic pK<sub>a</sub> 3.86; phosphoric pK<sub>a</sub> 2.15, 7.20, 12.35</dd>
      <dt>n<sub>lac</sub></dt><dd>lactic acid in acidulated malt [mmol] = m · w<sub>lac</sub> / 90.08 g/mol</dd>
      <dt>n<sub>soda</sub>, n<sub>lime</sub></dt><dd>NaHCO₃ and Ca(OH)₂ in the mash [mmol]</dd><dt>β</dt><dd>mash buffer capacity [mEq/pH]</dd>
    </dl>
    <h3 style="margin-top:16px">Salt solve</h3>
      <div class="eq">c<sub>k</sub> = c<sub>k,0</sub> + Σ<sub>j</sub> φ<sub>kj</sub> w<sub>j</sub> / V<sub>tot</sub>,&nbsp; φ<sub>kj</sub> = 1000 ν<sub>kj</sub> M<sub>k</sub> / M<sub>j</sub></div>
      <p>Minimise Σ<sub>k</sub> [(c<sub>k</sub> − c<sub>k</sub><sup>*</sup>) / max(c<sub>k</sub><sup>*</sup>, 10)]² over w ≥ 0, solved exactly by checking every subset of the allowed salts. c<sub>k</sub> [mg/L], w<sub>j</sub> [g], V<sub>tot</sub> [L], φ<sub>kj</sub> [mg/g], ν<sub>kj</sub> [mol/mol], M [g/mol].</p>
      <div class="scroll"><table><thead><tr><th>Salt</th><th>φ [mg/g]</th></tr></thead><tbody>${C.SALTS.map(s => `<tr><td>${esc(s.name)} <span class="soft">${s.formula}</span></td><td class="num">${Object.entries(s.phi).map(([k, v]) => `${IONLAB[k] || 'OH⁻'} ${r(v, 0)}`).join(', ')}</td></tr>`).join('')}</tbody></table></div>
    </section></div>
    <section class="card" style="margin-top:18px"><h2>Volumes and gravity</h2>
      <div class="eq">V<sub>post</sub> = (V<sub>ferm</sub> + V<sub>loss</sub>) / (1 − s),&nbsp; V<sub>pre</sub> = V<sub>post</sub> + r<sub>b</sub> t<sub>b</sub></div>
      <div class="eq">V<sub>tot</sub> = V<sub>pre</sub> + a m<sub>g</sub> + V<sub>dead</sub>,&nbsp; V<sub>mash</sub> = θ m<sub>g</sub>,&nbsp; V<sub>sparge</sub> = V<sub>tot</sub> − V<sub>mash</sub></div>
      <div class="eq">OG = 1 + η Σ(m<sub>i</sub> p<sub>i</sub>) / [1000 (V<sub>ferm</sub> + V<sub>loss</sub>)],&nbsp; SRM = 1.4922 MCU<sup>0.6859</sup></div>
      <dl class="nom"><dt>V<sub>ferm</sub>, V<sub>loss</sub></dt><dd>volume into fermenter, kettle loss [gal]</dd><dt>s</dt><dd>cooling shrinkage [–]</dd><dt>r<sub>b</sub>, t<sub>b</sub></dt><dd>boil-off rate [gal/h], boil time [h]</dd>
      <dt>a</dt><dd>grain absorption [gal/lb]</dd><dt>m<sub>g</sub></dt><dd>grist mass [lb]</dd><dt>V<sub>dead</sub></dt><dd>mash tun dead space [gal]</dd><dt>θ</dt><dd>mash thickness [gal/lb]</dd>
      <dt>η</dt><dd>brewhouse efficiency [–]</dd><dt>p<sub>i</sub></dt><dd>malt extract potential [gravity points·gal/lb]</dd><dt>MCU</dt><dd>Σ m<sub>i</sub> L<sub>i</sub> / V<sub>ferm</sub> [°L·lb/gal]</dd></dl>
      <p class="soft">Volumes and gravity use US units internally for the gravity formula; the app stores everything in SI and converts for display.</p>
    </section>
    <section class="card" style="margin-top:18px"><h2>Sources and limits</h2>
      <p>Malt pH<sub>i</sub><sup>0</sup> and b<sub>i</sub> defaults are colour-based estimates in the range of Kai Troester's titrations (<a href="https://braukaiser.com">braukaiser.com</a>); measured values for the actual malts are more accurate. Ion targets follow Palmer and Kaminski, <i>Water</i> (Brewers Publications, 2013) and common style ranges. Kolbach's factors 3.5 and 7 are empirical. The model treats the mash as closed to CO₂ and ignores temperature effects on pK; that is why every reading is taken on a cooled sample.</p>
    </section>`;
  }
};

// ---------- Install (PWA) and offline ----------
let installEvt = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; const b = $('#install'); if (b) b.hidden = false; });
addEventListener('appinstalled', () => { installEvt = null; const b = $('#install'); if (b) b.hidden = true; toast('Brew lab installed'); });
$('#install').onclick = async () => { if (!installEvt) return; installEvt.prompt(); await installEvt.userChoice; installEvt = null; $('#install').hidden = true; };
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js').then(reg => {
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => {
        if (w.state === 'installed' && navigator.serviceWorker.controller) toast('New version of Brew lab available', () => { w.postMessage('skipWaiting'); }, 'Reload');
      });
    });
  }).catch(() => { });
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloading) { reloading = true; location.reload(); } });
}

// ---------- Boot ----------
load(); render();
}
