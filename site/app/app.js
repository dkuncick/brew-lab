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
const APP_VERSION = '1.24.3';
// One line on what changed, shown once after an update. Written anew with each version (a test checks this).
const NEWS = { version: '1.24.3', text: 'Settings, Fridge link: the list of what is needed now starts with the fridge controller and links to its wiring drawings, 3D print files and firmware. The Home Assistant setup is now a download with short steps.' };

// ---------- Defaults ----------
const DEF_EQ = {
  name: 'Brewery',
  mashTun: '10 gal Igloo cooler with braided stainless hose', mashTunL: 10 * GAL, mashDeadL: 0.1 * GAL, sparge: 'Batch sparge',
  kettle: 'Keggle with valve, sight glass and thermometer; propane burner', kettleL: 15.5 * GAL, kettleLossL: 0.75 * GAL,
  boilOffLph: 1.25 * GAL, effPct: 72, absorbLpkg: 0.12 * GAL * LB, thicknessLpkg: 1.5 / 4 * GAL * LB, shrinkPct: 4,
  chiller: 'Immersion chiller', fermenter: '6.5 gal glass carboy', fermenterL: 6.5 * GAL, fermControl: 'Temperature-controlled fridge', flaskL: 2, stirPlate: true,
  batchL: 5 * GAL, boilMin: 60, packaging: 'Keg', waterSource: 'ro', caclPct: 100, roRate: '', strikeAdjC: 0,
  custom: { Ca: '', Mg: '', Na: '', Cl: '', SO4: '', alk: '', pH: '' }, notes: ''
};
const malt = (name, kind, L, ppg, extra = {}) => ({ id: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), name, kind, L, ppg, ...C.estimateMalt(kind, L), acidPct: kind === 'acid' ? 3 : 0, src: 'est', ...extra });
const DEF_MALTS = [
  malt('Pilsner malt', 'base', 1.6, 37), malt('Pale ale malt', 'base', 3, 37), malt('Vienna malt', 'base', 3.5, 36),
  malt('Munich light (Type I)', 'base', 6, 37), malt('Munich dark (Type II)', 'base', 9, 37), malt('Melanoidin malt', 'base', 27, 33),
  malt('Aromatic malt', 'base', 20, 36),
  malt('CaraMunich I', 'crystal', 34, 34), malt('CaraMunich II', 'crystal', 46, 34), malt('CaraMunich III', 'crystal', 57, 34),
  malt('Caramel 60', 'crystal', 60, 34), malt('Chocolate malt', 'roast', 350, 28), malt('Carafa Special II (dehusked)', 'roast', 425, 32),
  malt('Roasted barley', 'roast', 500, 25), malt('Acidulated malt (Sauermalz)', 'acid', 2, 33),
];
// Substitute notes seeded before 1.18.0. They had no source and are removed where unchanged; the
// cross-reference in grains.js (maltster sheets) replaces them. Notes edited by hand stay.
const OLD_SUBS = {
  'pilsner-malt': 'Pilsen malt, Pils 2-row', 'pale-ale-malt': 'Maris Otter, Golden Promise, UK pale',
  'vienna-malt': 'Vienna (Weyermann, Best, Briess)', 'munich-light-type-i-': 'Munich I, light Munich ~6 °L',
  'munich-dark-type-ii-': 'Munich II, dark Munich ~10 °L', 'melanoidin-malt': 'Aromatic malt (Dingemans, Briess)',
  'aromatic-malt': 'Melanoidin malt (Weyermann)', 'caramunich-i': 'Crystal / caramel 30–40 °L',
  'caramunich-ii': 'Crystal / caramel 40–50 °L', 'caramunich-iii': 'Crystal / caramel 60 °L',
  'caramel-60': 'CaraMunich III (~57 °L), crystal 60', 'chocolate-malt': 'Pale chocolate (lighter), Carafa I',
  'carafa-special-ii-dehusked-': 'Dehusked black malt (Blackprinz, Midnight Wheat)', 'roasted-barley': 'Black barley (darker)',
  'acidulated-malt-sauermalz-': 'Acid malt, Sauermalz',
};
const dropOldSubs = m => { if (m.subs === undefined || m.subs === OLD_SUBS[m.id]) m.subs = ''; };
DEF_MALTS.forEach(dropOldSubs);
// Targets of a batch without a style family; replaced by the family's values once a style is set.
const DEF_TARGET = { Ca: 50, Mg: '', Na: '', Cl: 60, SO4: 60 };
const STAGES = [
  ['water', 'Water (RO check)'], ['strike', 'Strike water'], ['mashin', 'Mash-in'], ['mash15', 'Mash, 10–15 min'], ['mashend', 'Mash, end'], ['sparge', 'Last runnings'],
  ['preboil', 'Pre-boil'], ['knockout', 'Knockout'], ['chill', 'Chilled wort'], ['ferm', 'Into fermenter'], ['fermcheck', 'Fermentation check'], ['final', 'Final'], ['other', 'Other'],
];
const QTYS = [['pH', 'pH'], ['sg', 'Gravity (SG)'], ['brix', 'Brix (raw)'], ['temp', 'Temperature'], ['vol', 'Volume'], ['tds', 'TDS'], ['acid', 'Acid added'], ['o2', 'Oxygenation time'], ['note', 'Note only']];
const YFORMS = [['dry', 'Dry'], ['liquid', 'Liquid'], ['slurry', 'Harvested slurry']];
const AIR = [['stir', 'Stir plate'], ['shake', 'Shaken regularly'], ['none', 'No agitation']];
const HOPUSE = ['Boil', 'Whirlpool', 'First wort', 'Dry hop'];
const STATUS = ['Planning', 'Brew day', 'Fermenting', 'Conditioning', 'On tap', 'Finished'];
// Section opened by default for each status.
const STATUS_VIEW = { 'Planning': 'recipe', 'Brew day': 'brewday', 'Fermenting': 'ferment', 'Conditioning': 'ferment', 'On tap': 'notebook', 'Finished': 'notebook' };
const defaultView = b => STATUS_VIEW[b?.status] || 'recipe';
const BATCH_VIEWS = ['recipe', 'water', 'yeast', 'shop', 'sheet', 'brewday', 'ferment', 'notebook'];
const stageName = id => (STAGES.find(s => s[0] === id) || ['', id])[1];

function newBatch(name = 'New batch') {
  return {
    id: uid(), name, style: '', date: localDate(), status: 'Planning', created: new Date().toISOString(),
    batchL: S.eq.batchL, boilMin: S.eq.boilMin, grains: [],
    water: { source: S.eq.waterSource || 'ro', tsrc: 'style', target: { ...DEF_TARGET }, enabled: ['gyp', 'cacl', 'eps', 'nacl'], mode: 'auto', manual: {}, split: 'volume', soda: 0, lime: 0, mashPH: 5.4, acid: 'lac88', acidPlan: null, trimPH: '' },
    hops: [], yeast: newYeast(), extras: [],
    shop: { have: {} },
    // sched: entries of the fermentation schedule (empty = default); sent: last Send to fridge. The hold temperature is yeast.fermC.
    ferm: { plan: [], readings: [], source: null, sched: newSched(), sent: null },
    mash: { tempC: 66.7, min: 60, grainC: 20, spargeC: 77 }, family: '',
    pack: { date: '', method: 'Keg', volL: '', co2: '', notes: '' }, brewday: { step: 0, timers: {}, fired: {}, hopsIn: {} },
    log: [], notes: '', tasting: '', schema: 1
  };
}
const newSched = () => ({ pitchC: '', rampH: '', restSG: '', restBrix: '', riseC: '', restH: '', crashC: '' });
function newYeast() { return { v: 3, name: '', lab: '', lot: '', form: '', kind: 'ale', strainId: '', mfgDate: '', bestBy: '', packs: 1, packType: 'other', packCellsB: 100, viabPct: '', rateId: 'auto', fermC: '', dry: { sachetG: 11.5, cellsPerG: 10, doseMin: '', doseMax: '', rehydC: '', method: 'rehydrate' }, slurry: { mL: '', harvested: '', concBpmL: 1, viabPct: '' }, starter: { use: false, steps: [], pitchTime: '18:00', crash: true }, log: { pitchC: '', pitchAt: '', activeAt: '', notes: '' } }; }
// form is empty until chosen: no pack, sachet or starter cards. strainId: a listed strain, 'other' (entered by hand) or empty.
const yName = y => (y.name || '').trim();
const packTypeOf = lab => /wyeast/i.test(lab) ? 'wy' : /white\s*labs/i.test(lab) ? 'pp' : 'other';
// A maker's pack rule is written for beer yeast; wild, wine and low-alcohol cultures use the cell count on the label.
const packTypeFor = x => x.group && x.group !== 'beer' ? 'other' : packTypeOf(x.lab);
const isFermentis = y => /fermentis/i.test(y.lab || '') || /^saf(ale|lager|brew)/i.test(y.name || '');
// Yeast records from before the Yeast page: keep values, add new fields, move starterL into a starter step.
// Records from before 1.16 (no v): old defaults without a source are cleared while the batch is still in planning.
function upgradeYeast(y, planning) {
  const d = newYeast(); y = y || {};
  const out = { ...d, ...y, dry: { ...d.dry, ...(y.dry || {}) }, slurry: { ...d.slurry, ...(y.slurry || {}) }, starter: { ...d.starter, ...(y.starter || {}) }, log: { ...d.log, ...(y.log || {}) } };
  if (+y.starterL > 0 && !(y.starter?.steps?.length)) { out.starter.use = true; out.starter.steps = [{ L: +y.starterL, sg: 1.037, air: 'stir' }]; }
  delete out.starterL;
  if (!y.v) {
    if (out.rateId === 'min') out.rateId = 'auto';
    out.packType = packTypeOf(out.lab);
    if (planning) {
      if (!isFermentis(out) && +out.dry.doseMin === 50 && +out.dry.doseMax === 80) Object.assign(out.dry, { doseMin: '', doseMax: '', rehydC: out.dry.rehydC === '25–29' ? '' : out.dry.rehydC });
      if (+out.slurry.viabPct === 90) out.slurry.viabPct = '';
    } else if (out.packType === 'pp') out.packType = 'other'; // brewed batches keep the pack count they were planned with
  }
  // Before 1.20.3 the form stayed on dry, or on the form of the last strain, with no strain set.
  if (!(y.v >= 3) && planning && !out.strainId && !yName(out) && !(out.lab || '').trim() && !(+out.slurry.mL > 0)) Object.assign(out, { form: '', packType: 'other' });
  out.v = 3;
  return out;
}
// Malts still on default values take the current defaults; measured values are never changed.
function refreshMalt(m) { if (m.src === 'est') Object.assign(m, C.estimateMalt(m.kind, m.L)); }
// Fill in fields added after a batch was first saved, so old files keep working.
function upgradeBatch(b) {
  b.hops ??= []; b.extras ??= []; b.shop ??= { have: {} }; b.shop.have ??= {};
  b.yeast = upgradeYeast(b.yeast, b.status === 'Planning'); delete b.yeast.ogOverride; // OG comes from the recipe only (1.10)
  b.ferm ??= { plan: [], readings: [], source: null };
  b.ferm.sched = { ...newSched(), ...(b.ferm.sched || {}) };
  b.log ??= []; b.grains ??= []; b.schema ??= 1;
  if (b.status === 'Planning') b.grains.forEach(refreshMalt); // brewed batches keep the values they were planned with
  b.mash = { tempC: 66.7, min: 60, grainC: 20, spargeC: 77, ...(b.mash || {}) };
  b.family ??= '';
  if (b.water) { b.water.tsrc ??= (b.water.done?.target || (b.water.preset && b.water.preset !== 'bal')) ? 'edited' : 'style'; delete b.water.preset; } // 1.14: targets follow the style unless edited
  b.pack = { date: '', method: 'Keg', volL: '', co2: '', notes: '', ...(b.pack || {}) };
  b.brewday = { step: 0, timers: {}, fired: {}, hopsIn: {}, ...(b.brewday || {}) };
  return b;
}

// ---------- State ----------
const S = { eq: structuredClone(DEF_EQ), malts: structuredClone(DEF_MALTS), settings: { units: 'us', ha: { url: '', beerEntity: '', fridgeEntity: '', setpointEntity: '' } }, batches: {}, damaged: [], cur: null, loaded: false };
let view = (location.hash || '').slice(1) || 'batches';
// Installation and data safety (safety.js).
const ENV = Safety.env(navigator.userAgent, { standalone: matchMedia('(display-mode: standalone)').matches || navigator.standalone === true, maxTouchPoints: navigator.maxTouchPoints });
let installEvt = null, persisted = null, riskHidden = false, installedNow = false, installHelp = false;
const APP_URL = location.origin + location.pathname.replace(/index\.html$/, '');
const cur = () => S.batches[S.cur] || null;

// ---------- Units ----------
const CONV = {
  vol: { us: ['gal', 1 / GAL, 2], si: ['L', 1, 1] },
  mass: { us: ['lb', LB, 2], si: ['kg', 1, 2] },
  rate: { us: ['gal/h', 1 / GAL, 2], si: ['L/h', 1, 1] },
  thick: { us: ['qt/lb', 4 / GAL / LB, 2], si: ['L/kg', 1, 2] },
  absorb: { us: ['gal/lb', 1 / GAL / LB, 3], si: ['L/kg', 1, 2] },
  dtemp: { us: ['°F', 9 / 5, 1], si: ['°C', 1, 1] }, // temperature difference
  ml: { us: ['mL', 1, 1], si: ['mL', 1, 1] }, g: { us: ['g', 1, 1], si: ['g', 1, 1] },
};
const us = () => S.settings.units !== 'si';
const sys = () => us() ? 'us' : 'si';
const unitOf = k => k === 'temp' || k === 'trange' ? (us() ? '°F' : '°C') : CONV[k] ? CONV[k][sys()][0] : '';
const eachNum = (t, f) => String(t).replace(/\d+(\.\d+)?/g, n => +f(+n).toFixed(1)); // for a range such as “25–29”
const toD = (k, x) => { if (k === 'trange') return us() ? eachNum(x ?? '', c => Math.round(c * 9 / 5 + 32)) : x; if (x === '' || x == null || !isFinite(x)) return ''; if (k === 'temp') return us() ? x * 9 / 5 + 32 : +x; return CONV[k] ? x * CONV[k][sys()][1] : +x; };
const fromD = (k, x) => { if (k === 'trange') return us() ? eachNum(x, f => (f - 32) * 5 / 9) : x; if (x === '' || !isFinite(x)) return ''; x = +x; if (k === 'temp') return us() ? (x - 32) * 5 / 9 : x; return CONV[k] ? x / CONV[k][sys()][1] : x; };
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
  if (path.startsWith('batches/') && S.batches[path.slice(8)]) freezeEq(S.batches[path.slice(8)]);
  clearTimeout(pend[path]);
  pend[path] = setTimeout(() => flush(path), 400);
}
function flush(path) {
  delete pend[path];
  const data = docFor(path), key = keyOf(path);
  S.damaged = S.damaged.filter(d => d.key !== key); // replaced by a good record
  if (data) { if (!Store.put(key, JSON.parse(JSON.stringify(data)))) toast('Device storage full. Export a backup and delete old batches.'); }
  else Store.remove(key);
  scheduleSync();
}
addEventListener('pagehide', () => { for (const p in pend) { clearTimeout(pend[p]); flush(p); } });

let syncT = null;
function scheduleSync(ms = 3000) { clearTimeout(syncT); syncT = setTimeout(() => runSync(false), ms); }
async function runSync(interactive) {
  try { await Drive.sync({ interactive, hooks: { csv: notebookCSV, keepConflictCopy, fault: recordFault } }); }
  catch (e) { toast(e.message || 'Sync failed'); }
}
function keepConflictCopy(key, data) {
  if (!data) return;
  const n = structuredClone(data); n.id = uid(); n.name = `${data.name} (conflict copy ${localDate()})`;
  Store.put('batch:' + n.id, n);
}
// Cloud icon for the data status: check = saved to Drive, arrows = syncing, ! = attention, slash = no Drive copy.
const CLOUD = '<path d="M7 18h10.5a4.5 4.5 0 0 0 .6-8.96A6 6 0 0 0 6.4 8.2 5 5 0 0 0 7 18z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>';
const CLOUD_MARK = {
  ok: '<path d="M9.2 13.2l2 2 3.8-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
  sync: '<path d="M9 12.5a3 3 0 0 1 5.2-1.6M15 13.5a3 3 0 0 1-5.2 1.6M14.6 9.6v1.6H13M9.4 16.4v-1.6H11" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>',
  alert: '<path d="M12 10v3.2M12 15.6v.1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  off: '<path d="M4 4l16 16" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
};
function cloudIcon() {
  const st = Drive.status.state, linked = Store.getLocal('linked', false);
  const k = st === 'busy' ? 'sync' : linked && st === 'ok' ? 'ok' : linked && (st === 'signin' || st === 'error') ? 'alert' : 'off';
  return `<svg class="cloud" viewBox="0 0 24 24" aria-hidden="true">${CLOUD}${CLOUD_MARK[k]}</svg>`;
}
const openDataCard = () => { go('settings'); setTimeout(() => $('#safetyCard')?.scrollIntoView({ block: 'start' }), 50); };
// Sidebar status: cloud icon plus (on wide screens) the status text; opens Data and sync.
function syncLabel() {
  const el = $('#sync'); if (!el) return;
  const st = Drive.status, lv = safetyLevel();
  let t = lv.label;
  if (lv.id === 'synced' && st.state === 'ok' && st.last) t += ' ' + new Date(st.last).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const act = { connect: 'Connect Google Drive', signin: 'Sign in', retry: 'Retry' }[lv.next];
  const tip = `${t}. ${lv.detail}${act ? ' ' + act + '.' : ''}${st.state === 'error' && st.msg ? ' (' + st.msg + ')' : ''}`;
  el.innerHTML = `<button id="syncBtn" class="${lv.id}" title="${esc(tip)}" aria-label="${esc(tip)}" ${st.state === 'busy' ? 'disabled' : ''}>${cloudIcon()}<span class="lab">${esc(t)}${act ? `<b>${esc(act)}</b>` : ''}</span></button>`;
  $('#syncBtn').onclick = openDataCard;
}
let deferRender = false;
Store.on(e => {
  if (e.type === 'status') syncLabel();
  if (e.type === 'remote') {
    readAll();
    if (e.notes?.length) toast(e.notes.join('. ') + '.');
    const a = document.activeElement;
    if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && $('#view').contains(a)) deferRender = true; else render();
  }
});
document.addEventListener('focusout', () => setTimeout(() => {
  const a = document.activeElement;
  if (deferRender && !(a && /INPUT|TEXTAREA|SELECT/.test(a.tagName))) { deferRender = false; render(); }
}, 0));
addEventListener('online', () => scheduleSync(500));
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') scheduleSync(500);
  else { for (const p of Object.keys(pend)) { clearTimeout(pend[p]); flush(p); } runSync(false); } // window hidden or closing: save and push now
});
// The Google token lasts about an hour. When it has expired and changes are waiting, the next mouse
// click renews it (Google closes its window by itself for an account that already granted access). Touch is
// left out: browsers block a window opened as a touch starts. There, sign-in is the button in Data and sync.
let renewAt = 0;
document.addEventListener('pointerdown', e => {
  if (e.pointerType !== 'mouse' || e.target.closest('#syncBtn,[data-act="connect"],[data-act="disconnect"]')) return;
  if (!Store.getLocal('linked', false) || Drive.tokenValid() || !Store.dirtyCount() || Date.now() - renewAt < 60000 || !Drive.clientId()) return;
  renewAt = Date.now(); runSync(true);
}, true);

// ---------- Damaged records ----------
// A record that the app cannot open is skipped and named, on loading, on restore and on sync. The stored copy is
// left as it is until removed. Returns what is wrong, or null.
function recordFault(key, doc) {
  const tmpl = key === 'equipment' ? DEF_EQ : key === 'malts' ? { list: [] } : key === 'settings' ? { units: '', ha: {} } : key.startsWith('batch:') ? newBatch() : null;
  if (!tmpl) return null;
  const bad = Records.check(key, doc, tmpl); if (bad) return `field “${bad}”`;
  if (key.startsWith('batch:')) try { const b = upgradeBatch(structuredClone(doc)); yeastCalc(b); notebookCSV(b); } catch (e) { return 'values cannot be calculated'; }
  return null;
}
const recordName = (key, doc) => key.startsWith('batch:') ? `batch “${typeof doc?.name === 'string' && doc.name ? doc.name : key.slice(6)}”` : { equipment: 'equipment profile', malts: 'malt library', settings: 'settings' }[key] || key;
function damagedCard() {
  if (!S.damaged.length || !['batches', 'settings'].includes(view)) return '';
  return `<section class="warn noprint" id="damaged" role="note" style="margin-bottom:18px"><b>Damaged record${S.damaged.length > 1 ? 's' : ''} skipped</b>
    ${S.damaged.map(d => `<p>${esc(d.name[0].toUpperCase() + d.name.slice(1))}: ${esc(d.why)}.${d.key.startsWith('batch:') ? '' : ' Default values are in use.'}</p><div class="row"><button data-act="saveDamaged" data-key="${esc(d.key)}">Download</button><button class="ghost" data-act="dropDamaged" data-key="${esc(d.key)}">Remove</button></div>`).join('')}
    <p class="soft" style="margin-top:8px">All other records are unaffected. Remove also deletes the copy in Google Drive.</p></section>`;
}

function readAll() {
  S.damaged = [];
  const good = k => { const d = Store.get(k); if (d == null) return null; const why = recordFault(k, d); if (why) S.damaged.push({ key: k, name: recordName(k, d), why }); return why ? null : d; };
  const eq = good('equipment'), ml = good('malts'), st = good('settings');
  S.eq = { ...structuredClone(DEF_EQ), ...(eq || {}) };
  S.malts = Array.isArray(ml?.list) ? ml.list : structuredClone(DEF_MALTS);
  S.malts.forEach(refreshMalt);
  S.malts.forEach(dropOldSubs);
  if (Array.isArray(ml?.list) && !S.malts.some(m => m.id === 'aromatic-malt')) S.malts.splice(S.malts.findIndex(m => m.id === 'melanoidin-malt') + 1 || S.malts.length, 0, structuredClone(DEF_MALTS.find(m => m.id === 'aromatic-malt')));
  S.settings = { units: 'us', ha: { url: '', beerEntity: '', fridgeEntity: '', setpointEntity: '' }, ...(st || {}) };
  S.batches = {};
  for (const k of Store.keys()) if (k.startsWith('batch:')) { const b = good(k); if (b) S.batches[b.id] = upgradeBatch(b); }
  if (!cur()) S.cur = Object.values(S.batches).sort((a, b) => (b.date || '').localeCompare(a.date || ''))[0]?.id || null;
}
function load() {
  moveOldFridgeLink();
  readAll();
  const c = Store.getLocal('cur', null); if (c && S.batches[c]) S.cur = c;
  S.loaded = true;
  checkPersist(!ENV.risk && ENV.browser !== 'firefox');
  syncLabel();
  runSync(false);
}

// ---------- Toast with undo ----------
let toastT = null;
const UNDO_MS = 10000; // undo window for deletions
// Row removal with undo: the row returns to the same position with the same values. Undo is an
// ordinary edit of the current batch, so Drive sync treats it like any other change.
function removeRow(b, get, i, label) {
  const id = b.id, x = get(b).splice(i, 1)[0]; if (!x) return;
  save('batches/' + id); render();
  toast(`Removed ${label(x)}`, () => { const bb = S.batches[id]; if (!bb) return; const a = get(bb); a.splice(Math.min(i, a.length), 0, x); save('batches/' + id); render(); });
}
const amt = (k, x) => +x > 0 ? ` (${fmtU(k, +x)})` : '';
function toast(msg, undo, label = 'Undo', sticky = false) {
  const el = $('#toast');
  el.innerHTML = `<div class="toast" role="status"><span>${esc(msg)}</span>${undo ? `<button id="undo">${esc(label)}</button>` : ''}</div>`;
  if (undo) $('#undo').onclick = () => { undo(); el.innerHTML = ''; };
  clearTimeout(toastT); if (!sticky) toastT = setTimeout(() => el.innerHTML = '', undo ? UNDO_MS : 7000);
}

// ---------- Calculation for the current batch ----------
// Equipment values a brewed batch keeps. While a batch is in planning it follows the Equipment page; on leaving
// planning it gets its own copy, so later edits and calibration do not change its predictions.
const EQ_KEYS = ['effPct', 'kettleLossL', 'boilOffLph', 'absorbLpkg', 'thicknessLpkg', 'shrinkPct', 'mashDeadL', 'strikeAdjC', 'caclPct', 'mashTunL', 'kettleL', 'custom'];
const eqOf = b => b.status !== 'Planning' && b.eq ? { ...S.eq, ...b.eq } : S.eq;
function freezeEq(b) {
  if (b.status === 'Planning') { delete b.eq; return false; }
  if (b.eq) return false;
  b.eq = structuredClone(Object.fromEntries(EQ_KEYS.map(k => [k, S.eq[k]])));
  return true;
}
// Before an equipment edit: batches brewed before 1.20.1 have no copy yet and get one now.
function freezeBrewed() { for (const b of Object.values(S.batches)) if (freezeEq(b)) save('batches/' + b.id); }
// The first brew-day reading or timer moves a batch out of planning.
function startBrewDay(b) { if (b.status === 'Planning') b.status = 'Brew day'; }
function source(b) {
  const s = b.water.source;
  if (s === 'custom') { const c = eqOf(b).custom || {}; return { Ca: +c.Ca || 0, Mg: +c.Mg || 0, Na: +c.Na || 0, Cl: +c.Cl || 0, SO4: +c.SO4 || 0, alk: +c.alk || 0, pH: +c.pH || 7 }; }
  return { Ca: 0, Mg: 0, Na: 0, Cl: 0, SO4: 0, alk: 0, pH: 7 };
}
// Mass fraction of CaCl₂·2H₂O in the product weighed (Equipment). Up to 1.33: anhydrous CaCl₂ counts as 132 %.
const saltPurity = b => { const p = +eqOf(b).caclPct; return { cacl: p > 0 && p <= 133 ? p / 100 : 1 }; };
// Targets follow the style family's mid-range until edited (1.14).
function syncTargets(b) {
  const w = b.water; if (w.tsrc !== 'style') return;
  const f = Styles.byId(b.family || Styles.guess(b.style)); if (!f) return;
  w.target = Styles.targets(f); w.mashPH = +Styles.mid(f.r.pH).toFixed(2);
}
function calc(b) {
  syncTargets(b);
  const eq = eqOf(b), w = b.water;
  const kg = b.grains.reduce((a, g) => a + (+g.kg || 0), 0);
  const v = C.volumes(eq, kg, +b.batchL || 0, +b.boilMin || 0);
  const grav = C.gravity(b.grains, +eq.effPct || 0, v);
  const src = source(b), pur = saltPurity(b);
  const salts = {};
  if (w.mode === 'auto') {
    const sol = C.solveSalts(w.target, src, w.enabled, v.total, pur);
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
  const ionsT = C.profile(src, salts, v.total, pur), ionsM = C.profile(src, mashS, v.mash, pur);
  const m = { grains: b.grains, V: v.mash, Ca: ionsM.Ca, Mg: ionsM.Mg, alk: src.alk, srcPH: src.pH, sodaMmol: salts.soda * 1000 / 84.007, limeMmol: salts.lime * 1000 / 74.093 };
  const acid = C.acidById(w.acid);
  const tgt = +w.mashPH || 5.4, tgtOk = C.targetOk(tgt);
  const out = { tgtOk, kg, v, grav, src, salts, mashS, spS, ionsT, ionsM, m, acid, tgt, ok: kg > 0 && v.mash > 0 };
  out.ibu = C.ibu(b.hops || [], v.postCold, kg > 0 ? (grav.pre + grav.og) / 2 : 1.050, +b.boilMin || 0);
  const mash = b.mash || { tempC: 66.7, grainC: 20 };
  out.strikeC = C.strikeTemp(+mash.tempC, +mash.grainC, +eq.thicknessLpkg, +eq.strikeAdjC || 0);
  out.familyId = b.family || Styles.guess(b.style); out.family = Styles.byId(out.familyId);
  if (out.ok) {
    out.dose = tgtOk ? C.doseFor(m, tgt, acid.kind) : { F: NaN, acidMmol: 0, sodaMmol: 0, limeMmol: 0 }; // no dose for a target outside the limits
    out.recMl = out.dose.acidMmol / acid.mmolPerUnit;
    out.planMl = !tgtOk ? 0 : w.acidPlan == null || w.acidPlan === '' ? Math.round(out.recMl * 10) / 10 : +w.acidPlan;
    out.planMmol = out.planMl * acid.mmolPerUnit;
    out.strikeMl = out.planMl > 0 ? Math.round(out.planMl * 0.75 * 10) / 10 : 0; // share in the strike water; the rest waits for the trim
    const inMash = latest(b, 'strike', 'acid')?.value ?? out.strikeMl;
    out.inMashMl = +inMash; out.pHs = C.predictPH(m, +inMash * acid.mmolPerUnit, acid.kind); // pH at the 10–15 min reading
    out.pH0 = C.predictPH(m, 0, acid.kind);
    out.pHg = C.predictPH({ ...m, Ca: src.Ca, Mg: src.Mg, sodaMmol: 0, limeMmol: 0 }, 0, acid.kind); // grist in source water only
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
// Step state for the Water page. Grist and source are derived; target, salts and acid are confirmed actions.
function waterDone(b, c) {
  const w = b.water, dn = w.done || {};
  const src = c.src, srcOk = w.source !== 'custom' || ['Ca', 'Mg', 'Na', 'Cl', 'SO4', 'alk'].some(k => +src[k] > 0);
  const target = w.tsrc === 'edited' || !!c.family;
  const salts = w.mode === 'auto' ? target : !!dn.salts || C.SALTS.some(s => +w.manual[s.id] > 0); // solved as soon as there is a target
  const o = { source: srcOk, target, grist: !!c.ok, salts, acid: !!c.ok && c.tgtOk };
  o.all = o.source && o.target && o.grist && o.salts && o.acid;
  return o;
}
// Shown in place of an acid dose when the target is outside the limits.
const targetNote = c => `<p class="bad">Target mash pH ${r(c.tgt, 2)} is outside ${C.TARGET_PH.map(x => x.toFixed(1)).join('–')}: no acid dose is calculated. Check the entry under Adjust targets on <a href="#water">Water</a>.</p>`;
const readings = (b, stage, qty) => b.log.filter(e => e.stage === stage && e.qty === qty && e.value !== '' && e.value != null).sort((a, c) => (a.t || '').localeCompare(c.t || '')); // oldest first
const latest = (b, stage, qty) => readings(b, stage, qty).at(-1);

// ---------- Pictures ----------
function glass(srm, cls = 'glass') {
  const col = srm ? C.srmColor(srm) : 'transparent';
  return `<svg class="${cls}" viewBox="0 0 100 130" aria-label="Predicted beer color"><defs><linearGradient id="gl${Math.round(srm * 10)}" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity=".25"/><stop offset=".35" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></linearGradient></defs>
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
  if (kind !== 'text' && kind !== 'trange' && v !== '' && v != null && isFinite(v)) v = +(+v).toFixed(opt.d ?? (CONV[kind] ? dp(kind) + (kind === 'mass' ? 1 : 1) : 3));
  const type = kind === 'text' || kind === 'trange' ? 'text' : 'number';
  return `<input id="f-${k.replace(/\./g, '-')}" data-k="${k}" data-kind="${kind}" type="${type}" ${type === 'number' ? `inputmode="decimal" step="${opt.step || 'any'}"` : ''} value="${esc(v ?? '')}" ${opt.ph ? `placeholder="${esc(opt.ph)}"` : ''} ${opt.cls ? `class="${opt.cls}"` : ''} ${opt.aria ? `aria-label="${esc(opt.aria)}"` : ''}>`;
}
const fld = (label, k, kind = 'num', opt = {}) => `<label class="${opt.wide ? 'wide' : ''}">${label}<span class="unit">${inp(k, kind, opt)}${(opt.u ?? unitOf(kind)) ? `<span>${opt.u ?? unitOf(kind)}</span>` : ''}</span></label>`;
const sel = (k, opts, cur, extra = '') => `<select id="f-${k.replace(/\./g, '-')}" data-k="${k}" data-kind="text" ${extra}>${opts.map(([v, t]) => `<option value="${esc(v)}" ${String(v) === String(cur) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;

document.addEventListener('input', e => {
  const el = e.target, k = el.dataset?.k; if (!k) return;
  const kind = el.dataset.kind || 'num', root = k.split('.')[0];
  let v = el.type === 'checkbox' ? el.checked : el.value;
  if (el.dataset.bool) v = v === 'true';
  if (kind !== 'text' && el.type !== 'checkbox') v = v === '' ? '' : fromD(kind, kind === 'trange' ? v : parseFloat(v));
  const rest = k.split('.').slice(1).join('.');
  if (!ROOTS[root]()) return;
  if (root === 'eq') freezeBrewed();
  setP(ROOTS[root](), rest, v);
  if (root === 'b') { const dn = (cur().water.done ??= {}); if ((rest.startsWith('water.target.') || rest === 'water.mashPH') && cur().water.tsrc !== 'edited') { const bb = cur(); bb.water.tsrc = 'edited'; toast('Targets edited for this batch', () => { bb.water.tsrc = 'style'; save('batches/' + bb.id); render(); }); } if (rest.startsWith('water.manual.')) dn.salts = true;
    const pl = cur().water.acidPlan; if (rest === 'water.acid' && pl != null && pl !== '') { const bb = cur(); bb.water.acidPlan = null; toast(`Planned dose of ${r(pl, 1)} mL cleared: it was for the other acid`, () => { bb.water.acidPlan = pl; save('batches/' + bb.id); render(); }); } }
  if (root === 'malts') { const i = +rest.split('.')[0]; const f = rest.split('.')[1]; if (['pHDI', 'b'].includes(f)) S.malts[i].src = 'measured';
    if (f === 'L' && S.malts[i].src === 'est') { refreshMalt(S.malts[i]); for (const q of ['pHDI', 'b']) { const x = $(`#f-malts-${i}-${q}`); if (x) x.value = S.malts[i][q]; } const t = $('#basis' + i); if (t) t.textContent = maltBasisText(S.malts[i]); } }
  save(DOCS[root]());
  if (el.tagName === 'SELECT' || el.dataset.rerender) render(); else refresh();
});

// ---------- Views ----------
const V = {};
// Plan tabs in order; each ends with a link to the next one.
const PLAN_NEXT = { recipe: ['water', 'Water'], water: ['yeast', 'Yeast'], yeast: ['shop', 'Shopping list'], shop: ['sheet', 'Brew sheet'], sheet: ['brewday', 'Brew day'] };
// Folded sections stay open across a re-render. Key: summary text plus its place among equal ones.
function openFolds(root) { const n = {}; return [...root.querySelectorAll('details')].map(d => { const t = d.querySelector('summary')?.textContent || ''; n[t] = (n[t] || 0) + 1; return [d, t + '|' + n[t]]; }); }
function keepFolds(root, draw) { const was = new Set(openFolds(root).filter(([d]) => d.open).map(([, k]) => k)); draw(); for (const [d, k] of openFolds(root)) if (was.has(k)) d.open = true; }
let drawn = null; // view on screen
// Phone: the tab bar scrolls sideways; the current tab is brought to its middle.
function showTab() { const n = $('#nav'), a = $('#nav a.on'); if (!a || n.scrollWidth <= n.clientWidth) return; const x = a.getBoundingClientRect(), y = n.getBoundingClientRect(); n.scrollLeft += x.left - y.left - (y.width - x.width) / 2; }
// A page that cannot be drawn says so; the other pages stay usable.
function render() {
  if (!S.loaded) return;
  try { draw(); }
  catch (e) {
    console.error(e); drawn = null;
    const b = BATCH_VIEWS.includes(view) ? cur() : null;
    $('#view').innerHTML = `<section class="card" id="pageError"><h1>Page not shown</h1><p>${b ? `The record of “${esc(b.name)}” contains a value this page cannot show.` : 'A stored record contains a value this page cannot show.'} Nothing was changed or deleted.</p><p class="soft">${esc(e.message)}</p><div class="row"><button data-act="exportAll">Export backup</button></div><p><a href="#batches">All batches</a> · <a href="#settings">Settings</a></p></section>`;
  }
}
function draw() {
  if (!V[view]) view = 'batches';
  const b = cur();
  if (BATCH_VIEWS.includes(view) && !b) view = 'batches';
  for (const a of document.querySelectorAll('#nav a')) { a.classList.toggle('on', a.dataset.v === view); a.classList.toggle('dis', !b && BATCH_VIEWS.includes(a.dataset.v)); }
  document.body.dataset.view = view;
  $('#curb').innerHTML = b ? `<span>Current batch</span><b>${esc(b.name)}</b><span>${esc(b.status)} · ${esc(b.date)}</span>` : '<span>No batch selected</span>';
  welcome();
  const nx = PLAN_NEXT[view];
  const put = () => { $('#view').innerHTML = riskBanner() + damagedCard() + V[view].html() + (nx && b ? `<div class="row nextrow noprint"><button class="pri" data-act="next" data-v="${nx[0]}">Next: ${nx[1]} →</button></div>` : ''); };
  if (drawn === view) keepFolds($('#view'), put); else { put(); showTab(); }
  drawn = view;
  if (newsDue()) $('#view').prepend(newsNote());
  syncLabel(); const ib = $('#install'); if (ib) ib.hidden = ENV.standalone;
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
  next(t) { location.hash = t.dataset.v; },
  newBatch() { const b = newBatch(); S.batches[b.id] = b; selectBatch(b.id); save('batches/' + b.id); go('recipe'); },
  example() {
    const b = newBatch('Altbier (example)'); b.style = 'Altbier';
    const pick = (id, kg) => ({ ...structuredClone(S.malts.find(m => m.id === id) || DEF_MALTS.find(m => m.id === id)), maltId: id, gid: uid(), kg });
    b.grains = [pick('pilsner-malt', 6 / LB), pick('munich-dark-type-ii-', 3.5 / LB), pick('caramunich-ii', 0.5 / LB), pick('carafa-special-ii-dehusked-', 0.125 / LB)];
    b.hops = [{ gid: uid(), name: 'Magnum', alpha: 12, g: 28, use: 'Boil', min: 60 }, { gid: uid(), name: 'Spalt', alpha: 4.5, g: 28, use: 'Boil', min: 15 }];
    b.yeast = { ...newYeast(), name: 'Wyeast 1007 German Ale', lab: 'Wyeast', form: 'liquid', kind: 'ale', strainId: 'wy1007', packType: 'wy', starter: { use: true, steps: [{ L: 1.5, sg: 1.037, air: 'stir' }], pitchTime: '18:00', crash: true } };
    b.extras = [{ gid: uid(), name: 'Whirlfloc', qty: 1, unit: 'tablet' }];
    S.batches[b.id] = b; selectBatch(b.id); save('batches/' + b.id); go('recipe');
  },
  open(t) { selectBatch(t.dataset.id); go(defaultView(cur())); },
  dupBatch(t, b) { const n = structuredClone(b); n.id = uid(); n.name = b.name + ' (copy)'; n.log = []; n.tasting = ''; n.status = 'Planning'; delete n.eq;
    const f = newBatch(); n.brewday = f.brewday; n.shop = f.shop; n.ferm = { ...n.ferm, readings: [], sent: null }; n.pack = { ...f.pack, method: b.pack.method };
    const y = newYeast(); Object.assign(n.yeast, { lot: '', mfgDate: '', bestBy: '', viabPct: '', log: y.log }); Object.assign(n.yeast.slurry, { mL: '', harvested: '', viabPct: '' });
    n.date = localDate(); n.created = new Date().toISOString(); S.batches[n.id] = n; selectBatch(n.id); save('batches/' + n.id); render(); toast('Batch copied; brew-day records left out'); },
  delBatch(t, b) {
    if (!confirm(`Delete “${b.name}”? Undo stays available for 10 seconds.`)) return;
    const key = 'batch:' + b.id, path = 'batches/' + b.id;
    clearTimeout(pend[path]); delete pend[path];
    const copy = structuredClone(b), m = Store.remove(key, UNDO_MS + 2000); // Drive copy kept until the undo window closes
    delete S.batches[b.id];
    selectBatch(Object.keys(S.batches)[0] || null); go('batches');
    setTimeout(() => scheduleSync(0), UNDO_MS + 2500);
    toast(`Deleted “${copy.name}”`, () => { S.batches[copy.id] = copy; Store.restore(key, JSON.parse(JSON.stringify(copy)), m); selectBatch(copy.id); render(); scheduleSync(); });
  },
  addGrain(t, b) { const m = S.malts[0]; b.grains.push({ ...structuredClone(m), maltId: m.id, gid: uid(), kg: 0 }); save('batches/' + b.id); render(); const ins = document.querySelectorAll('[data-k$=".kg"]'); ins[ins.length - 1]?.focus(); },
  delGrain(t, b) { removeRow(b, bb => bb.grains, +t.dataset.i, g => `${g.name}${amt('mass', g.kg)}`); },
  units(t) { S.settings.units = t.dataset.u; save('app/settings'); render(); },
  useStyle(t, b) {
    const c = calc(b); if (!c.family) return;
    const old = structuredClone(b.water.target), oldPH = b.water.mashPH, oldS = b.water.tsrc;
    b.water.tsrc = 'style'; syncTargets(b);
    save('batches/' + b.id); render();
    toast(`Targets reset to ${c.family.name}`, () => { b.water.target = old; b.water.mashPH = oldPH; b.water.tsrc = oldS; save('batches/' + b.id); render(); });
  },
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
  delLog(t, b) { const i = b.log.findIndex(e => e.id === t.dataset.id); if (i < 0) return; removeRow(b, bb => bb.log, i, e => `${stageName(e.stage)} entry${e.qty && e.qty !== 'note' ? ` (${(QTYS.find(q => q[0] === e.qty) || ['', e.qty])[1]} ${fmtLog(e)})` : ''}`); },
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
  bdGo(t, b) { b.brewday.step = +t.dataset.i; save('batches/' + b.id); render(); scrollTo(0, 0); },
  bdFinish(t, b) { if (['Planning', 'Brew day'].includes(b.status)) b.status = 'Fermenting'; save('batches/' + b.id); go('ferment'); toast('Brew day complete'); },
  bdAcid(t, b) { startBrewDay(b); const ml = +t.dataset.ml; upsertLog(b, bdId('strike', 'acid'), 'strike', 'acid', ml, C.acidById(b.water.acid).name); save('batches/' + b.id); render(); toast(`${r(ml, 1)} mL logged`); },
  setStatus(t, b) { b.status = t.dataset.s; save('batches/' + b.id); render(); },
  hopIn(t, b) { b.brewday.hopsIn[t.dataset.key] = t.checked; save('batches/' + b.id); },
  pitchNow(t, b) { b.yeast.log.pitchAt = localDT(); save('batches/' + b.id); render(); },
  tStart(t, b) {
    const key = t.dataset.t, tm = b.brewday.timers[key];
    if (tm && tm.pausedLeft != null) { tm.durMs = tm.pausedLeft; tm.startAt = Date.now(); tm.pausedLeft = null; }
    else { b.brewday.timers[key] = { startAt: Date.now(), durMs: (+t.dataset.min || 0) * 60000, pausedLeft: null }; for (const f in b.brewday.fired) if (f.startsWith(key + ':') || (key === 'boil' && f.startsWith('hop:'))) delete b.brewday.fired[f]; }
    startBrewDay(b); beep(); try { window.Notification?.permission === 'default' && Notification.requestPermission(); } catch (e) { }
    save('batches/' + b.id); render();
  },
  tPause(t, b) { const tm = b.brewday.timers[t.dataset.t]; if (tm) tm.pausedLeft = tLeft(tm); save('batches/' + b.id); render(); },
  tReset(t, b) { const key = t.dataset.t; delete b.brewday.timers[key]; for (const f in b.brewday.fired) if (f.startsWith(key + ':') || (key === 'boil' && f.startsWith('hop:'))) delete b.brewday.fired[f]; save('batches/' + b.id); render(); },
  fermAdd(t, b) { fermLog(b, 'fermcheck'); },
  fermFinal(t, b) { fermLog(b, 'final'); },
  applyCal(t, b) {
    const k = t.dataset.k, v = +t.dataset.v; if (!isFinite(v)) return;
    freezeBrewed(); const old = S.eq[k]; S.eq[k] = v; save('app/equipment'); render();
    toast('Equipment updated', () => { S.eq[k] = old; save('app/equipment'); render(); });
  },
  suggestStarter(t, b) {
    const k = yeastCalc(b);
    if (!k.need) { toast('Original gravity needed (recipe or entered).'); return; }
    const steps = k.enoughAsIs ? [] : Y.planStarter(k.src, k.need, S.eq.stirPlate === false ? 'shake' : 'stir', +S.eq.flaskL || 2);
    b.yeast.starter.steps = steps; b.yeast.starter.use = steps.length > 0; save('batches/' + b.id); render();
    toast(steps.length ? `Starter: ${steps.map(s => s.L + ' L').join(' + ')}` : 'No starter needed for this pitch.');
  },
  addStep(t, b) { const st = b.yeast.starter.steps; st.push({ L: st.length ? st[st.length - 1].L : 1, sg: 1.037, air: S.eq.stirPlate === false ? 'shake' : 'stir' }); b.yeast.starter.use = true; save('batches/' + b.id); render(); },
  delStep(t, b) { const i = +t.dataset.i; removeRow(b, bb => bb.yeast.starter.steps, i, x => `starter step ${i + 1}${amt('vol', x.L)}`); },
  addHop(t, b) { b.hops.push({ gid: uid(), name: '', alpha: '', g: '', use: 'Boil', min: 60 }); save('batches/' + b.id); render(); const ins = document.querySelectorAll('[data-k^="b.hops."][data-k$=".name"]'); ins[ins.length - 1]?.focus(); },
  delHop(t, b) { removeRow(b, bb => bb.hops, +t.dataset.i, h => `${h.name || 'hop'}${+h.g > 0 ? ` (${r(+h.g, 0)} g${h.use ? ', ' + h.use + (h.use === 'Boil' && h.min !== '' ? ' ' + h.min + ' min' : '') : ''})` : ''}`); },
  addExtra(t, b) { b.extras.push({ gid: uid(), name: '', qty: '', unit: '' }); save('batches/' + b.id); render(); const ins = document.querySelectorAll('[data-k^="b.extras."][data-k$=".name"]'); ins[ins.length - 1]?.focus(); },
  delExtra(t, b) { removeRow(b, bb => bb.extras, +t.dataset.i, x => `${x.name || 'item'}${x.qty !== '' && x.qty != null ? ` (${x.qty}${x.unit ? ' ' + x.unit : ''})` : ''}`); },
  have(t, b) { b.shop.have[t.dataset.key] = t.checked; save('batches/' + b.id); refresh(); },
  async copyShop(t, b) { try { await navigator.clipboard.writeText(shopText(b)); toast('Shopping list copied'); } catch (e) { toast('Copy failed. Use Print instead.'); } },
  printShop() { print(); },
  async install() {
    if (!installEvt) {
      if (welcomeMode()) { installHelp = true; welcome(); return; }
      go('settings'); setTimeout(() => { const d = $('#installSteps'); if (d) { d.open = true; d.scrollIntoView({ block: 'center' }); } }, 50); return;
    }
    installEvt.prompt(); const ch = await installEvt.userChoice.catch(() => null); installEvt = null;
    if (ch?.outcome === 'accepted') installedNow = true;
    render();
  },
  hideRisk() { riskHidden = true; render(); },
  continueBrowser() { sess.set('browser'); render(); },
  skipDrive() { sess.set('skipDrive'); render(); },
  closeNews() { Store.setLocal('newsSeen', APP_VERSION); $('.news')?.remove(); },
  async copyUrl() { try { await navigator.clipboard.writeText(APP_URL); toast('App address copied'); } catch (e) { toast(APP_URL); } },
  async connect() {
    try {
      await Drive.sync({ interactive: true, hooks: { csv: notebookCSV, keepConflictCopy, fault: recordFault } });
      if (Drive.status.state === 'ok') {
        // Drive search can lag behind recent uploads: look again shortly after connecting.
        setTimeout(() => runSync(false), 30000); setTimeout(() => runSync(false), 120000);
        const u = Store.getLocal('account', null), who = u?.emailAddress ? ` as ${u.emailAddress}` : '', n = Drive.status.pulled || 0, tot = Store.keys().filter(k => k.startsWith('batch:') && Store.meta(k)?.fileId).length;
        toast(n ? `Connected${who}. ${n} batch${n > 1 ? 'es' : ''} restored from Google Drive.` : `Connected${who}. ${tot} batch${tot === 1 ? '' : 'es'} in Google Drive, all on this device.`);
      }
    } catch (e) { toast(e.message || 'Could not connect'); }
    render();
  },
  syncNow() { runSync(true); },
  async disconnect(t) {
    t.disabled = true;
    const revoked = await Drive.signOut();
    syncLabel(); render();
    toast(revoked ? 'Disconnected, and Google access revoked for all devices. Data remains on this device and in Drive.'
      : 'Disconnected on this device. Google access was not revoked: it can be removed in the Google Account under Third-party connections (link in Settings).');
  },
  saveDamaged(t) { download(`brew-lab damaged ${t.dataset.key.replace(':', ' ')}.json`, JSON.stringify(Store.get(t.dataset.key), null, 2), 'application/json'); },
  dropDamaged(t) {
    const key = t.dataset.key, old = Store.get(key), name = recordName(key, old), m = Store.remove(key, UNDO_MS + 2000); readAll(); render(); setTimeout(() => scheduleSync(0), UNDO_MS + 2500);
    toast(`Removed the damaged ${name}`, () => { Store.restore(key, old, m); readAll(); render(); scheduleSync(); });
  },
  exportAll() {
    const all = { app: 'brew-lab', exported: new Date().toISOString(), docs: {} };
    for (const k of Store.keys()) if (k !== 'fridge') all.docs[k] = Store.get(k); // the fridge link is a secret
    download(`brew-lab backup ${localDate()}.json`, JSON.stringify(all, null, 2), 'application/json');
  },
  exportCSV(t, b) { download(`${b.date} ${b.name} notebook.csv`, notebookCSV(b), 'text/csv'); },
  importAll() { $('#importFile').click(); },
  resetEq() { freezeBrewed(); const old = structuredClone(S.eq); S.eq = { ...structuredClone(DEF_EQ), custom: old.custom }; save('app/equipment'); render(); toast('Equipment reset to defaults', () => { S.eq = old; save('app/equipment'); render(); }); },
};
let logEdited = false, lastLog = { stage: 'mash15', qty: 'pH' };
document.addEventListener('change', e => {
  const el = e.target;
  if (el.id === 'lt') logEdited = true;
  if (el.id === 'lq') { const q = el.value; const u = $('#lvu'); if (u) u.textContent = q === 'temp' ? unitOf('temp') : q === 'vol' ? unitOf('vol') : q === 'tds' ? 'ppm' : q === 'acid' ? 'mL' : q === 'brix' ? '°Bx' : ''; $('#lv').disabled = q === 'note'; }
  if (el.dataset?.act === 'grainPick') {
    const b = cur(), i = +el.dataset.i, m = S.malts.find(x => x.id === el.value); if (!m) return;
    b.grains[i] = { ...structuredClone(m), maltId: m.id, gid: b.grains[i].gid, kg: b.grains[i].kg }; save('batches/' + b.id); render();
  }
  if (el.dataset?.act === 'salt') { const b = cur(); const s = new Set(b.water.enabled); el.checked ? s.add(el.value) : s.delete(el.value); b.water.enabled = [...s]; save('batches/' + b.id); refresh(); }
  if (el.dataset?.act === 'kind') { const m = S.malts[+el.dataset.i]; m.kind = el.value; if (m.src === 'est') Object.assign(m, C.estimateMalt(m.kind, m.L)); if (m.kind === 'acid' && !m.acidPct) m.acidPct = 3; save('app/malts'); render(); }
});

const unitsBtn = () => `<div class="row" role="group" aria-label="Units"><button data-act="units" data-u="us" class="${us() ? 'sel' : ''}" aria-pressed="${us()}">US units</button><button data-act="units" data-u="si" class="${us() ? '' : 'sel'}" aria-pressed="${!us()}">Metric</button></div>`;

// ----- Search list: a text field with its result list (STYLE.md section 5) -----
// PICKERS[field id]: rows(q) → { html, start } (start = entry marked first), text() shown when closed, pick(value).
const PICKERS = {};
const pickField = (id, label, ph) => `<div class="wide pick"><label for="${id}">${label}</label><input id="${id}" type="text" role="combobox" aria-expanded="false" aria-controls="${id}List" aria-autocomplete="list" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="search" placeholder="${ph}" value="${esc(PICKERS[id].text())}"><ul id="${id}List" role="listbox" aria-label="${label}" hidden></ul></div>`;
const pickRow = (id, val, sel, html) => `<li role="option" id="${id}-${esc(val)}" data-pick="${esc(val)}" aria-selected="${sel}">${html}</li>`;
const pickList = el => $('#' + el.id + 'List');
function showPick(el, q) {
  const ul = pickList(el), { html, start } = PICKERS[el.id].rows(q);
  ul.innerHTML = html; ul.hidden = false; ul.scrollTop = 0; el.setAttribute('aria-expanded', 'true');
  markPick(el, start);
}
function markPick(el, i) {
  const ul = pickList(el), li = [...ul.querySelectorAll('[role=option]')]; if (!li.length) return el.removeAttribute('aria-activedescendant');
  i = Math.min(li.length - 1, Math.max(0, i));
  li.forEach((x, k) => x.classList.toggle('on', k === i));
  const x = li[i];
  if (x.offsetTop < ul.scrollTop) ul.scrollTop = x.offsetTop; else if (x.offsetTop + x.offsetHeight > ul.scrollTop + ul.clientHeight) ul.scrollTop = x.offsetTop + x.offsetHeight - ul.clientHeight;
  el.setAttribute('aria-activedescendant', x.id);
}
function closePick(el) {
  const ul = pickList(el); if (!ul || ul.hidden) return;
  ul.hidden = true; el.setAttribute('aria-expanded', 'false'); el.removeAttribute('aria-activedescendant'); el.value = PICKERS[el.id].text();
}
function choosePick(el, val) { closePick(el); el.blur(); PICKERS[el.id].pick(val); }
const openPick = el => { el.select(); showPick(el, ''); if (innerWidth <= 800) el.closest('.pick').scrollIntoView({ block: 'start' }); };
const isPick = el => Object.hasOwn(PICKERS, el.id || '');
document.addEventListener('focusin', e => { if (isPick(e.target)) openPick(e.target); });
document.addEventListener('focusout', e => { if (isPick(e.target)) closePick(e.target); });
document.addEventListener('input', e => { if (isPick(e.target)) showPick(e.target, e.target.value); });
document.addEventListener('mousedown', e => { if (e.target.closest('.pick ul')) e.preventDefault(); }); // keeps the field focused
document.addEventListener('click', e => {
  const li = e.target.closest('.pick [data-pick]'); if (li) return choosePick(li.closest('.pick').querySelector('input'), li.dataset.pick);
  if (isPick(e.target) && pickList(e.target).hidden) openPick(e.target);
});
document.addEventListener('keydown', e => {
  const el = e.target; if (!isPick(el)) return;
  const ul = pickList(el), li = [...ul.querySelectorAll('[role=option]')], i = li.findIndex(x => x.classList.contains('on'));
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); ul.hidden ? openPick(el) : markPick(el, i + (e.key === 'ArrowDown' ? 1 : -1)); }
  else if (e.key === 'Enter' && !ul.hidden) { e.preventDefault(); if (li[i]) choosePick(el, li[i].dataset.pick); }
  else if (e.key === 'Escape') closePick(el);
});

// ----- Yeast strain picker -----
const plain = t => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const GROUP_NAME = { wild: 'Wild and mixed cultures', wine: 'Wine, cider, mead and spirits', low: 'Low-alcohol yeast' };
const strainById = id => Y.STRAINS.find(x => x.id === id) || null;
const rangeP = a => a[0] == null ? `up to ${a[1]} %` : a[0] === a[1] ? `${a[0]} %` : `${a[0]}–${a[1]} %`;
const strainLine = x => [x.tempC ? rangeT(x.tempC) : 'no temperature given', x.att ? rangeP(x.att) : 'no attenuation given', GROUP_NAME[x.group]].filter(Boolean).join(' · ');
const findStrains = q => { const w = plain(q).split(/\s+/).filter(Boolean); return Y.STRAINS.filter(x => { const t = plain(`${x.name} ${x.lab} ${x.kind} ${GROUP_NAME[x.group] || ''}`); return w.every(k => t.includes(k)); }); };
const PICK_NONE = 'No strain', PICK_OTHER = 'Other (enter below)';
// Empty id with a name or a form: entered by hand before 'other' existed (1.20.3)
const pickId = y => strainById(y.strainId) ? y.strainId : y.strainId || yName(y) || y.form ? 'other' : '';
const pickText = b => ({ '': PICK_NONE, other: PICK_OTHER })[pickId(b.yeast)] ?? strainById(b.yeast.strainId).name;
PICKERS.strainQ = {
  text: () => pickText(cur()),
  rows(q) {
    const id = pickId(cur().yeast), hits = findStrains(q);
    return {
      html: pickRow('strainQ', '', !id, PICK_NONE) + pickRow('strainQ', 'other', id === 'other', PICK_OTHER) + hits.map(x => pickRow('strainQ', x.id, x.id === id, `<b>${esc(x.name)}</b><span>${strainLine(x)}</span>`)).join('')
        + (hits.length ? '' : '<li class="none" role="presentation">No strain in the list matches.</li>'),
      start: q ? (hits.length ? 2 : 0) : id === 'other' ? 1 : id ? hits.findIndex(x => x.id === id) + 2 : 0,
    };
  },
  pick: id => pickStrain(id),
};
const strainPicker = () => pickField('strainQ', 'Fill from list', 'Name, number or maker');
function pickStrain(id) {
  const b = cur(), x = strainById(id), old = b.yeast;
  if (id === pickId(old)) return;
  if (x) {
    Object.assign(old, { strainId: id, name: x.name, lab: x.lab, form: x.form, kind: x.kind, packType: packTypeFor(x) });
    Object.assign(old.dry, x.dose ? { doseMin: x.dose[0], doseMax: x.dose[1], rehydC: '25–29' } : { doseMin: '', doseMax: '', rehydC: '' });
  } else { // the strain goes with its pack, sachet, slurry and starter entries; temperature, rate, pitch time and log stay
    const d = newYeast();
    b.yeast = { ...d, strainId: id, fermC: old.fermC, rateId: old.rateId, log: old.log, starter: { ...d.starter, pitchTime: old.starter.pitchTime } };
    if (yName(old)) toast(`Cleared “${yName(old)}”`, () => { b.yeast = old; save('batches/' + b.id); render(); });
  }
  save('batches/' + b.id); render();
}

// ----- All batches -----
V.batches = {
  html() {
    const list = Object.values(S.batches).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    if (!list.length) return `<div class="head"><h1>Batches</h1></div>
      <div class="empty">${glass(9)}<h2>No batches on this device</h2>${Drive.clientId() && !Store.getLocal('linked', false)
        ? `<p class="soft">Batches saved to Google Drive earlier come back with one click. Otherwise start a new batch.</p>
      <div class="row"><button class="pri" data-act="connect">Restore from Google Drive</button><button data-act="newBatch">New batch</button><button data-act="example">Load example Altbier</button></div></div>`
        : `<p class="soft">A batch holds the grain bill, the water plan and all brew-day measurements.</p>
      <div class="row"><button class="pri" data-act="newBatch">New batch</button><button data-act="example">Load example Altbier</button></div></div>`}`;
    return `<div class="head"><h1>Batches</h1><button class="pri" data-act="newBatch">New batch</button></div>
    <div class="bcards">${list.map(b => { const c = calc(b), mp = latest(b, 'mash15', 'pH'); return `<button class="bcard ${b.id === S.cur ? 'on' : ''}" data-act="open" data-id="${esc(b.id)}">${glass(c.grav.srm)}<span><b>${esc(b.name)}</b><span class="soft">${esc(b.style || 'No style set')} · ${esc(b.date)}</span><br><span class="tag">${esc(b.status)}</span> <span class="soft num">${c.ok ? `OG ${r(c.grav.og, 3)} · pHₘ ${r(c.pHp, 2)}${mp ? ` → ${r(mp.value, 2)}` : ''}` : 'No grain bill yet'}</span></span></button>`; }).join('')}</div>`;
  }
};

// ----- Recipe (batch record) -----
V.recipe = {
  html() {
    const b = cur(), c = calc(b);
    return `<div class="head"><div><h1>Recipe</h1><p class="soft" style="margin:6px 0 0">Starting point for each batch: name and style, then grain bill, mash and hops. OG, color and IBU update live. Water and Yeast build on these values.</p></div></div>
    <div class="wstatus" id="rstatus" role="status"></div>
    <div class="hero"><div id="glassBox">${glass(c.grav.srm)}</div><div>
      <input class="title" data-k="b.name" data-kind="text" id="f-b-name" value="${esc(b.name)}" aria-label="Batch name">
      <div class="fields" style="margin-top:10px">
        <label>Style${inp('b.style', 'text', { ph: 'e.g. Altbier' })}</label>
        <label>Style family (water)<select id="f-b-family" data-k="b.family" data-kind="text"><option value="" ${!b.family ? 'selected' : ''}>From style name${Styles.guess(b.style) ? ': ' + esc(Styles.byId(Styles.guess(b.style)).name) : ''}</option>${Styles.FAMILIES.map(f => `<option value="${f.id}" ${f.id === b.family ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</select></label>
        <label>Brew date<input type="date" id="f-b-date" data-k="b.date" data-kind="text" value="${esc(b.date)}"></label>
        <label>Status${sel('b.status', STATUS.map(s => [s, s]), b.status)}</label>
      </div></div></div>
    <div class="g2">
      <section class="card"><div class="row" style="justify-content:space-between"><h2>Grain bill</h2><button data-act="addGrain">Add malt</button></div>
        <div class="kpis k3 top" id="gkpi"></div>
        ${b.grains.length ? `<div class="scroll"><table class="compact grains"><thead><tr><th>Malt</th><th class="n">Amount</th><th class="n">%</th><th class="n">Color</th><th></th></tr></thead><tbody>
        ${b.grains.map((g, i) => `<tr class="grow"><td><select data-act="grainPick" data-i="${i}" aria-label="Malt">${S.malts.some(m => m.id === g.maltId) ? '' : `<option>${esc(g.name)}</option>`}${S.malts.map(m => `<option value="${esc(m.id)}" ${m.id === g.maltId ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select></td>
          <td class="n"><span class="unit">${inp(`b.grains.${i}.kg`, 'mass', { aria: 'Amount' })}<span>${unitOf('mass')}</span></span></td>
          <td class="n" id="pct${i}"></td><td class="n nw cap" data-l="Color">${r(g.L, 0)} °L</td>
          <td><button class="x" data-act="delGrain" data-i="${i}" aria-label="Remove ${esc(g.name)}">×</button></td></tr>
          <tr class="subrow"><td colspan="5">${subsBlock(g)}</td></tr>`).join('')}
        </tbody></table></div><p class="soft" style="margin-top:8px">Malt values are copied into the batch when a malt is selected; later library edits do not change existing records. Values are edited in the Malt library. ${b.grains.length ? SUBS_RULE : ''}</p>`
        : `<p class="soft">No malts. Volumes, gravity and the water plan appear once a malt is added.</p>`}
      </section>
      <section class="card"><h2>Brew-day numbers</h2>
        <div class="fields" style="margin-bottom:14px">${fld('Into fermenter', 'b.batchL', 'vol')}${fld('Boil time', 'b.boilMin', 'num', { u: 'min' })}
          ${fld('Mash temperature', 'b.mash.tempC', 'temp', { d: 0 })}${fld('Mash time', 'b.mash.min', 'num', { u: 'min', d: 0 })}${fld('Grain temperature', 'b.mash.grainC', 'temp', { d: 0 })}${fld('Sparge water', 'b.mash.spargeC', 'temp', { d: 0 })}</div>
        <div class="kpis" id="rkpi"></div><div id="rwarn"></div>
        <p class="soft" style="margin-top:10px">${b.status === 'Planning' ? 'From the equipment profile: efficiency, boil-off, losses and grain absorption (Equipment page).' : 'Efficiency, boil-off, losses and grain absorption as on brew day; later Equipment edits do not change this batch. Status “Planning” returns it to the current values.'}</p>
      </section>
    </div>
    <section class="card" style="margin-top:18px"><div class="row" style="justify-content:space-between"><h2>Hops</h2><button data-act="addHop">Add hop</button></div>
        ${b.hops.length ? '<div class="kpis k2 top" id="hkpi"></div>' : ''}
        ${b.hops.length ? `<div class="chead chops" aria-hidden="true"><span>Hop<br>α-acid</span><span>Amount<br>Use</span><span>Time<br>IBU</span><span></span></div><div class="scroll"><table class="compact hops"><thead><tr><th>Hop</th><th class="n">α-acid</th><th class="n">Amount</th><th>Use</th><th class="n">Time</th><th class="n">IBU</th><th></th></tr></thead><tbody>
        ${b.hops.map((h, i) => `<tr><td>${inp(`b.hops.${i}.name`, 'text', { aria: 'Hop', ph: 'e.g. Spalt' })}</td>
          <td class="n"><span class="unit">${inp(`b.hops.${i}.alpha`, 'num', { d: 1, aria: 'Alpha acid' })}<span>%</span></span></td>
          <td class="n"><span class="unit">${inp(`b.hops.${i}.g`, 'num', { d: 0, aria: 'Grams' })}<span>g</span></span></td>
          <td>${sel(`b.hops.${i}.use`, HOPUSE.map(u => [u, u]), h.use, 'aria-label="Use"')}</td>
          <td class="n"><span class="unit">${inp(`b.hops.${i}.min`, 'num', { d: 0, aria: 'Minutes' })}<span>${h.use === 'Dry hop' ? 'days' : 'min'}</span></span></td>
          <td class="n cap" data-l="IBU" id="ibu${i}"></td>
          <td><button class="x" data-act="delHop" data-i="${i}" aria-label="Remove hop">×</button></td></tr>`).join('')}</tbody></table></div>`
        : `<p class="soft">No hops.</p>`}
      <p class="soft" id="ibuNote" style="margin-top:8px"></p>
    </section>
    <div class="g2" style="margin-top:18px">
      <section class="card"><h2>Yeast</h2><div class="fields">
        ${strainPicker()}
        <label class="wide">Strain${inp('b.yeast.name', 'text', { ph: 'e.g. SafAle S-04' })}</label>
        <label>Laboratory${inp('b.yeast.lab', 'text')}</label>
        <label>Form${sel('b.yeast.form', [['', 'Not chosen'], ...YFORMS], b.yeast.form)}</label>
        <label>Type${sel('b.yeast.kind', [['ale', 'Ale'], ['lager', 'Lager']], b.yeast.kind)}</label>
      </div><p class="soft" style="margin-top:8px" id="ysum"></p><p style="margin:8px 0 0"><a href="#yeast">Pitch rate and starter on Yeast</a></p>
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
    $('#gkpi').innerHTML = k('Original gravity', c.kg ? r(c.grav.og, 3) : '–') + k('Color', c.kg ? r(c.grav.srm, 0) + ' SRM' : '–') + k('Grain', fmtU('mass', c.kg));
    const hk = $('#hkpi'); if (hk) hk.innerHTML = k('Bitterness (Tinseth)', r(c.ibu.tinseth, 0) + ' IBU') + k('BU:GU', c.kg ? r(c.ibu.tinseth / ((c.grav.og - 1) * 1000), 2) : '–');
    $('#rkpi').innerHTML = k('Pre-boil gravity', c.kg ? r(c.grav.pre, 3) : '–')
      + k('Total water', fmtU('vol', c.v.total)) + k('Mash water', fmtU('vol', c.v.mash)) + k('Sparge water', fmtU('vol', c.v.sparge)) + k('Pre-boil (hot)', fmtU('vol', c.v.preHot))
      + k('Strike water', c.kg ? fmtU('temp', c.strikeC, 0) : '–');
    b.hops.forEach((h, i) => { const el = $('#ibu' + i); if (el) el.textContent = c.ibu.rows[i]?.tinseth ? r(c.ibu.rows[i].tinseth, 1) : '–'; });
    const ib = $('#ibuNote'); if (ib && b.hops.length) ib.textContent = `Tinseth ${r(c.ibu.tinseth, 0)} IBU (Rager ${r(c.ibu.rager, 0)} IBU, the formula used by BCS). Whirlpool and dry hops count as 0. BU:GU ${c.kg ? r(c.ibu.tinseth / ((c.grav.og - 1) * 1000), 2) : '–'}.`;
    $('#rwarn').innerHTML = c.warn.map(w => `<div class="warn">${esc(w)}</div>`).join('');
    const rs = $('#rstatus');
    if (rs) {
      const miss = [!(b.name || '').trim() || b.name.trim() === 'New batch' ? 'batch name' : null, !c.family ? 'style (Style family)' : null, !c.ok ? 'grain bill' : null, !b.hops.some(h => +h.g > 0) ? 'hops' : null, !yName(b.yeast) ? 'yeast strain' : !b.yeast.form ? 'yeast form' : null].filter(Boolean);
      rs.classList.toggle('ok', !miss.length);
      rs.innerHTML = miss.length ? `<b>Next: ${esc(miss[0])}.</b>${miss.length > 1 ? ` <span class="soft">Then: ${esc(miss.slice(1).join(', '))}.</span>` : ''}` : '<b>✓ Recipe complete.</b> Water is next.';
    }
    const ys = $('#ysum'); if (ys) ys.textContent = yeastSummary(b);
  }
};

// ----- Water -----
const IONLAB = { Ca: 'Ca²⁺', Mg: 'Mg²⁺', Na: 'Na⁺', Cl: 'Cl⁻', SO4: 'SO₄²⁻', HCO3: 'HCO₃⁻' };
V.water = {
  // Straight-line flow: each step shows ✓ when done; the status line names what is missing.
  html() {
    const b = cur(), w = b.water; syncTargets(b);
    const step = (n, title, body) => `<section class="card wstep" id="ws${n}"><h2><span class="sn">${n}</span><span class="st">${title}</span><span class="ck" id="ck${n}" aria-label="Not done"></span></h2>${body}</section>`;
    return `<div class="head"><div><h1>Water</h1><p class="soft" style="margin:6px 0 0"><b>${esc(b.name)}</b> · Six steps from source water to a weigh-out list. Values update as each step is filled in.</p></div></div>
    <div class="wstatus" id="wstatus" role="status"></div>
    ${step(1, 'Source water', `<p class="soft">Water the profile is built on. Default from Equipment; change when brewing with a different water.</p><div class="fields"><label>Source${sel('b.water.source', [['ro', 'RO water'], ['di', '18 MΩ·cm DI'], ['custom', 'Tap or custom (Equipment page)']], w.source)}</label></div><p class="soft" id="srcOut" style="margin-top:8px"></p>`)}
    ${step(2, 'Targets from the style', `<div id="styleOut"></div>
      <details style="margin-top:12px"><summary>Adjust targets (optional)</summary>
        <p class="soft" style="margin-top:10px">Raise SO₄²⁻ for a drier, firmer bitterness; raise Cl⁻ for a fuller, rounder malt character; keep both inside the ranges above. Mg²⁺ and Na⁺: blank by default, which adds no Epsom salt or table salt; a value allows them. Mash pH: 5.4 by default; keep inside 5.2–5.6. Edited targets are kept for this batch.</p>
        <div class="fields" style="margin-top:10px"><label>Target mash pH${inp('b.water.mashPH', 'num', { step: '0.01', d: 2 })}</label></div><p class="soft" style="margin-top:6px">Target mash pH sets the acid dose; default 5.4, accepted ${C.TARGET_PH.map(x => x.toFixed(1)).join('–')}.</p>
        <div class="fields" style="margin-top:12px">${C.IONS.map(k => fld(IONLAB[k], 'b.water.target.' + k, 'num', { u: 'mg/L', d: 0 })).join('')}</div>
        <div class="row" style="margin-top:12px"><button class="ghost" data-act="useStyle">Reset to style</button></div>
      </details>`)}
    ${step(3, 'Grist check', `<div id="gristOut"></div>`)}
    ${step(4, 'Salts', `<div id="saltCta"></div><div id="saltOut"></div>
      <details style="margin-top:12px"><summary>Salt options</summary>
        <p class="soft" style="margin-top:10px">Method: the solver picks the grams that best meet the targets (default); Manual takes fixed grams. Where salts go: split by volume (default) gives mash and sparge water the same profile; all in the mash puts all Ca²⁺ where it lowers mash pH. Allowed salts: all four by default; untick any not on hand. Epsom salt and table salt are used only when step 2 has a Mg²⁺ or Na⁺ target.</p>
        <p class="soft">Calcium chloride is weighed at ${r(saltPurity(b).cacl * 100, 0)} % CaCl₂·2H₂O (<a href="#equipment">Equipment</a>).</p>
        <div class="fields" style="margin-top:10px">
          <label>Method${sel('b.water.mode', [['auto', 'Solve for targets'], ['manual', 'Manual (grams)']], w.mode)}</label>
          <label>Where salts go${sel('b.water.split', [['volume', 'Split mash and sparge by volume'], ['mash', 'All in the mash']], w.split)}</label>
        </div>
        ${w.mode === 'auto' ? `<p style="margin:12px 0 4px" class="soft">Salts the solver may use:</p><div class="row">${C.SALTS.filter(s => !s.alkali).map(s => `<label class="row" style="flex-direction:row;gap:6px;color:var(--ink)"><input type="checkbox" data-act="salt" value="${s.id}" ${w.enabled.includes(s.id) ? 'checked' : ''} style="width:20px;min-height:20px">${esc(s.name)}</label>`).join('')}</div>`
        : `<div class="fields" style="margin-top:12px">${C.SALTS.filter(s => !s.alkali).map(s => fld(s.name, 'b.water.manual.' + s.id, 'num', { u: 'g', d: 1 })).join('')}</div>`}
        <p class="soft" style="margin-top:12px">Baking soda and slaked lime raise mash pH for very dark grists; default 0, proposed in step 5 when the grist alone falls below the target.</p><div class="fields" style="margin-top:8px">${fld('Baking soda (mash)', 'b.water.soda', 'num', { u: 'g', d: 1 })}${fld('Slaked lime (mash)', 'b.water.lime', 'num', { u: 'g', d: 1 })}</div>
      </details>`)}
    ${step(5, 'Acid', `<div class="gauge" id="gauge"></div><div id="ph-sum" class="kpis" style="margin-top:12px"></div>
      <div id="acidOut" style="margin-top:14px"></div>
      <details style="margin-top:12px"><summary>Acid options</summary>
        <p class="soft" style="margin-top:10px">Acid: lactic 88 % by default; change to match the acid on hand. Planned dose: blank uses the recommended dose; enter a value to add less now and trim after the mash pH reading.</p>
        <div class="fields" style="margin-top:10px"><label>Acid${sel('b.water.acid', C.ACIDS.map(a => [a.id, a.name]), w.acid)}</label>
        <label>Planned dose<span class="unit">${inp('b.water.acidPlan', 'num', { d: 1, ph: 'recommended' })}<span>mL</span></span></label></div>
      </details>`)}
    ${step(6, 'Weigh-out list', `<div id="weighOut"></div>`)}
    <details class="card" style="margin-top:18px;background:var(--panel);border-radius:14px;padding:6px 18px 14px"><summary>Method and equations</summary><p class="soft">Mash pH and acid model, eqs ${eqNo('bal')}–${eqNo('base')}. Nomenclature, assumptions and references: <a href="#method">Method and equations</a>.</p>${eqs('bal', 'zmalt', 'zw', 'ct', 'zsalt', 'zalk', 'za', 'dose', 'trim', 'base')}<h3>This batch</h3><div id="work"></div></details>`;
  },
  out() {
    const b = cur(), c = calc(b), w = b.water;
    const g = $('#gauge'); if (!g) return;
    const d = waterDone(b, c);
    // 1. Source
    const src = c.src;
    $('#srcOut').textContent = w.source === 'custom'
      ? (d.source ? `Ca²⁺ ${r(src.Ca, 0)}, Mg²⁺ ${r(src.Mg, 0)}, Na⁺ ${r(src.Na, 0)}, Cl⁻ ${r(src.Cl, 0)}, SO₄²⁻ ${r(src.SO4, 0)} mg/L; alkalinity ${r(src.alk, 0)} ppm as CaCO₃.` : 'No ion values yet: enter the water report on the Equipment page.')
      : `${w.source === 'di' ? 'DI' : 'RO'} water: all ions taken as 0 mg/L. Total ${fmtU('vol', c.v.total)} (mash ${fmtU('vol', c.v.mash)}, sparge ${fmtU('vol', c.v.sparge)}).`;
    // 2. Target
    V.water.style(b, c, d);
    // 3. Grist
    const gr = $('#gristOut');
    if (!c.ok) gr.innerHTML = `<p class="soft">Mash pH prediction requires a grain bill (Recipe).</p>`;
    else {
      const p0 = c.pHg, gap = p0 - c.tgt;
      gr.innerHTML = `<div class="kpis"><div class="kpi"><b class="num">${r(p0, 2)}</b><span>Grist in ${w.source === 'custom' ? 'source' : w.source === 'di' ? 'DI' : 'RO'} water, no salts or acid</span></div><div class="kpi"><b class="num">${r(c.tgt, 2)}</b><span>Target mash pH</span></div></div>
        <p style="margin-top:10px">${Math.abs(gap) < 0.03 ? 'Grist alone lands on the target.' : gap > 0 ? `Grist alone is ${r(gap, 2)} above the target: calcium from the salts and then acid bring it down.` : `Grist alone is ${r(-gap, 2)} below the target: dark or acidic malts; step 5 shows the alkali needed.`}</p>
        <p class="soft">${b.grains.length} malts, ${fmtU('mass', c.kg)}; mash water ${fmtU('vol', c.v.mash)}.</p>`;
    }
    // 4. Salts
    const rows = C.SALTS.filter(s => c.salts[s.id] > 0), t = w.target;
    $('#saltCta').innerHTML = w.mode === 'manual' ? (d.salts ? '' : '<p class="soft">Manual grams are entered under Salt options.</p>') : d.target ? '<p class="soft">Solved for the step 2 targets; updates with the recipe.</p>' : '<p class="soft">Salts appear once the targets are set (step 2).</p>';
    if (!d.salts) $('#saltOut').innerHTML = '';
    else {
      const res = C.IONS.map(k => { const v = c.ionsT[k] || 0; if (t[k] === '' || t[k] == null) return `<tr><td>${IONLAB[k]}</td><td class="n">–</td><td class="n">${r(v, 0)}</td><td></td></tr>`; const tg = +t[k] || 0, dv = Math.round(v) - Math.round(tg); return `<tr><td>${IONLAB[k]}</td><td class="n">${r(tg, 0)}</td><td class="n">${r(v, 0)}</td><td class="n ${Math.abs(dv) <= Math.max(5, tg * 0.1) ? 'good' : 'bad'}">${dv > 0 ? '+' : ''}${dv}</td></tr>`; }).join('');
      const ratT = +t.Cl > 0 ? +t.SO4 / +t.Cl : NaN, ratR = c.ionsT.Cl > 0 ? c.ionsT.SO4 / c.ionsT.Cl : NaN;
      $('#saltOut').innerHTML = `<div class="scroll"><table class="pm">${rows.length ? `<thead><tr><th>Salt</th><th class="n">Total</th><th class="n">Mash</th><th class="n">Sparge</th></tr></thead><tbody>${rows.map(s => `<tr><td>${esc(s.name)} <span class="soft">${s.formula}</span></td><td class="n"><b>${r(c.salts[s.id], 1)} g</b></td><td class="n">${r(c.mashS[s.id], 1)} g</td><td class="n">${r(c.spS[s.id], 1)} g</td></tr>`).join('')}</tbody>
        <tfoot><tr><td class="soft">Water</td><td class="n soft">${fmtU('vol', c.v.total)}</td><td class="n soft">${fmtU('vol', c.v.mash)}</td><td class="n soft">${fmtU('vol', c.v.sparge)}</td></tr></tfoot>` : `<tbody><tr><td class="soft">No salts needed for these targets.</td></tr></tbody>`}</table></div>
        <h3 style="margin-top:14px">Result versus target <span class="soft" style="font:500 var(--fs-small) Barlow">(all water, mg/L)</span></h3>
        <div class="scroll"><table class="pm"><thead><tr><th>Ion</th><th class="n">Target</th><th class="n">Result</th><th class="n">vs target</th></tr></thead><tbody>${res}
        <tr><td>SO₄²⁻ : Cl⁻</td><td class="n">${isFinite(ratT) ? r(ratT, 2) : '–'}</td><td class="n">${isFinite(ratR) ? r(ratR, 2) : '–'}</td><td></td></tr></tbody></table></div>
        <div id="ions" style="margin-top:12px"></div><p class="soft" id="ratio"></p>`;
      const fam = c.family, band = k => fam ? (fam.r[k] || Styles.CAPS[k]) : null;
      $('#ions').innerHTML = [...C.IONS, 'HCO3'].map(k => { const v = c.ionsT[k] || 0, tg = +t[k], bd = band(k); const mx = Math.max(v, tg || 0, bd ? bd[1] : 0, 1) * 1.15; const inB = bd && v >= bd[0] - 0.5 && v <= bd[1] + 0.5; return `<div class="ionrow"><b>${IONLAB[k]}</b><div class="track">${bd ? `<div class="band" style="left:${bd[0] / mx * 100}%;width:${(bd[1] - bd[0]) / mx * 100}%" title="Style range ${bd[0]}–${bd[1]} mg/L"></div>` : ''}<div class="fill ${bd ? (inB ? 'in' : 'out') : ''}" style="width:${v / mx * 100}%"></div>${tg ? `<div class="tgt" style="left:${tg / mx * 100}%"></div>` : ''}</div><span class="num">${r(v, 0)} ${tg ? `<span class="soft">/ ${r(tg, 0)}</span>` : ''} mg/L</span></div>`; }).join('');
      $('#ratio').textContent = `In the mash: Ca²⁺ ${r(c.ionsM.Ca, 0)} mg/L.${fam ? ' Shaded: style range; mark: target.' : ''}`;
    }
    // 5. Acid
    g.hidden = !c.ok;
    if (!c.ok) { g.innerHTML = ''; $('#ph-sum').innerHTML = ''; $('#acidOut').innerHTML = `<p class="soft">Requires a grain bill (step 3).</p>`; }
    else {
      const lo = 5.0, hi = 6.0, pos = x => Math.max(0, Math.min(100, (x - lo) / (hi - lo) * 100));
      const meas = latest(b, 'mash15', 'pH'), fr = c.family?.r.pH;
      let h = `<div class="bar"></div>` + (fr ? `<div class="phband" style="left:${pos(fr[0])}%;width:${pos(fr[1]) - pos(fr[0])}%" title="Style range"></div>` : '') + [5.0, 5.2, 5.4, 5.6, 5.8, 6.0].map(x => `<span class="tk" style="left:${pos(x)}%">${x.toFixed(1)}</span>`).join('');
      if (c.tgtOk) h += `<span class="mk up" style="left:${pos(c.tgt)}%">Target ${r(c.tgt, 2)}<i style="background:var(--hop)"></i></span>`;
      if (Math.abs(c.pH0 - c.pHp) > 0.005) { const close = Math.abs(c.pH0 - c.tgt) < 0.28; h += `<span class="mk up" style="left:${pos(c.pH0)}%;opacity:.6${close ? ';top:-14px' : ''}">No acid ${r(c.pH0, 2)}<i${close ? ' style="height:46px"' : ''}></i></span>`; }
      g.innerHTML = h;
      const k = (lab, v, cls = '') => `<div class="kpi"><b class="num ${cls}">${v}</b><span>${lab}</span></div>`;
      $('#ph-sum').innerHTML = k('With salts, no acid', r(c.pH0, 2)) + (!c.tgtOk ? '' : k(`With ${r(c.planMl, 1)} mL acid`, r(c.pHp, 2), Math.abs(c.pHp - c.tgt) < 0.05 ? 'good' : 'bad')) + k('Measured (latest)', meas ? r(meas.value, 2) : '–') + k('Residual alkalinity', `${r(c.RA * 50.04, 0)} ppm`);
      const ao = $('#acidOut'), spNote = w.source === 'custom' ? 'Sparge: source water with alkalinity needs acid to pH ≤ 6.0 before heating (dose by titration).' : `Sparge: ${w.source === 'di' ? 'DI' : 'RO'} water has no alkalinity, so the sparge needs no acid.`;
      if (!c.tgtOk) ao.innerHTML = targetNote(c);
      else if (c.dose.acidMmol > 0) {
        const now = c.strikeMl;
        ao.innerHTML = `<div class="call"><span class="soft">${esc(c.acid.name)} to reach pH ${r(c.tgt, 2)}</span><div class="big num">${r(c.recMl, 1)} mL</div><span class="soft">${r(c.dose.acidMmol, 1)} mmol</span></div>
          <p style="margin-top:10px">${r(now, 1)} mL in the strike water (75 %), ${r(c.planMl - now, 1)} mL held back for the trim at 10 to 15 min. Undershooting is easier to correct than overshooting.</p>
          <p class="soft">${spNote}</p>
          ${w.acidPlan != null && w.acidPlan !== '' && Math.abs(+w.acidPlan - c.recMl) > 0.05 ? `<p>Planned: ${r(c.planMl, 1)} mL (Acid options). <button class="ghost" data-act="useRec">Use ${r(c.recMl, 1)} mL</button></p>` : ''}`;
      } else {
        const sodaG = c.dose.sodaMmol * 84.007 / 1000, limeG = c.dose.limeMmol * 74.093 / 1000;
        ao.innerHTML = `<div class="call"><span class="soft">No acid: pH ${r(c.pH0, 2)} with salts is already below the target</span><div class="big num">${r(sodaG, 1)} g</div><span class="soft">baking soda in the mash, or ${r(limeG, 1)} g slaked lime</span></div>
          <p class="soft" style="margin-top:8px">${spNote}</p>
          ${+w.soda > 0 ? '' : `<div class="row" style="margin-top:10px"><button data-act="addSoda" data-g="${sodaG}">Add ${r(sodaG, 1)} g baking soda</button></div>`}`;
      }
    }
    // 6. Weigh-out
    const wo = $('#weighOut');
    if (!d.all) wo.innerHTML = `<p class="soft">The list appears when steps 1 to 5 are done.</p>`;
    else {
      const now = c.strikeMl;
      const lines = (S2, extra) => { const l = C.SALTS.filter(s => S2[s.id] > 0).map(s => `<li><b class="num">${r(S2[s.id], 1)} g</b> ${esc(s.name)}</li>`); return [...l, ...extra].join('') || '<li class="soft">Nothing to add</li>'; };
      wo.innerHTML = `<div class="g2"><div><h3>Mash: ${fmtU('vol', c.v.mash)} ${w.source === 'di' ? 'DI' : w.source === 'ro' ? 'RO' : ''} water</h3><ul class="weigh">${lines(c.mashS, now > 0 ? [`<li><b class="num">${r(now, 1)} mL</b> ${esc(c.acid.name)} in the strike water</li>`] : [])}</ul></div>
        <div><h3>Sparge: ${fmtU('vol', c.v.sparge)}</h3><ul class="weigh">${lines(c.spS, [])}</ul></div></div>
        ${c.planMl - now > 0.05 ? `<p>Held back: <b>${r(c.planMl - now, 1)} mL</b> ${esc(c.acid.name)} for the trim.</p>` : ''}
        <div class="call" style="margin-top:12px"><b>Measure mash pH at about 15 min</b> on a sample cooled to ${rangeT([20, 25])}, then record it in <a href="#brewday">Brew day</a>. The trim dose is calculated from that reading.</div>`;
    }
    // ✓ and status
    const names = ['Source water', 'Target profile', 'Grist check', 'Salts', 'Acid'];
    [d.source, d.target, d.grist, d.salts, d.acid, d.all].forEach((ok, i) => { const el = $('#ck' + (i + 1)); if (el) { el.textContent = ok ? '✓' : ''; el.setAttribute('aria-label', ok ? 'Done' : 'Not done'); el.closest('.wstep')?.classList.toggle('done', !!ok); } });
    const miss = [d.source, d.target, d.grist, d.salts, d.acid].map((ok, i) => ok ? null : `${names[i]} (step ${i + 1})`).filter(Boolean);
    const oor = miss.length ? [] : waterOutOfRange(c);
    const st = $('#wstatus'); st.classList.toggle('ok', !miss.length && !oor.length);
    const pre = [!c.family && !d.target ? 'style' : null, !c.ok ? 'grain bill' : null].filter(Boolean);
    if (pre.length) st.innerHTML = `<b>First: set ${pre.join(' and ')} on Recipe.</b> <a href="#recipe" style="margin-left:6px">Go to Recipe</a>`;
    else st.innerHTML = miss.length ? `<b>Next: ${esc(miss[0])}.</b>${miss.length > 1 ? ` <span class="soft">Then: ${esc(miss.slice(1).join(', '))}.</span>` : ''}` : oor.length ? `<b>Water plan complete; ${oor.length} value${oor.length > 1 ? 's' : ''} outside the ${esc(c.family.name)} range:</b> ${oor.join(', ')}. ${b.water.tsrc === 'edited' ? 'Targets edited in step 2.' : 'See steps 2 and 4.'}`
      : `<b>✓ Water plan complete.</b> ${c.family ? `All values inside the ${esc(c.family.name)} range. ` : ''}Weigh-out list in step 6.`;
    if (!c.ok) { $('#work').innerHTML = '<p class="soft">Requires a grain bill (step 3): the terms of the proton balance are evaluated at the predicted mash pH once malts are set on Recipe.</p>'; return; }
    // working
    const T = c.terms;
    $('#work').innerHTML = `<p>Terms at the predicted pH<sub>m</sub> = ${r(c.pHp, 3)}; positive <i>Z</i> = protons taken up.</p>
      <div class="scroll"><table class="pm"><thead><tr><th>Quantity</th><th class="n">Eq</th><th class="n">Value</th></tr></thead><tbody>
      <tr><td><i>Z</i><sub>malt</sub></td><td class="n">${eqNo('zmalt')}</td><td class="n">${r(T.Zmalt, 1)} mEq</td></tr>
      <tr><td><i>Z</i><sub>am</sub> (<i>n</i><sub>lac</sub> = ${r(T.lacMmol, 1)} mmol)</td><td class="n">${eqNo('za')}</td><td class="n">${r(T.Zamalt, 1)} mEq</td></tr>
      <tr><td><i>Z</i><sub>w</sub></td><td class="n">${eqNo('zw')}</td><td class="n">${r(T.Zh2o, 1)} mEq</td></tr>
      <tr><td><i>Z</i><sub>salt</sub></td><td class="n">${eqNo('zsalt')}</td><td class="n">${r(T.Zsalt, 1)} mEq</td></tr>
      <tr><td><i>Z</i><sub>alk</sub></td><td class="n">${eqNo('zalk')}</td><td class="n">${r(T.Zalk, 1)} mEq</td></tr>
      <tr><td><i>Z</i><sub>a</sub> (<i>n</i><sub>a</sub> = ${r(c.planMmol, 1)} mmol)</td><td class="n">${eqNo('za')}</td><td class="n">${r(-c.planMmol * C.acidFrac(c.acid.kind, c.pHp), 1)} mEq</td></tr>
      <tr><td><i>V</i><sub>m</sub></td><td class="n">${eqNo('vtot')}</td><td class="n">${r(c.v.mash, 2)} L</td></tr>
      <tr><td><i>β</i> at pH<sub>t</sub></td><td class="n">${eqNo('trim')}</td><td class="n">${r(c.beta, 1)} mEq pH<sup>−1</sup></td></tr>
      <tr><td><i>f</i><sub>a</sub> at pH<sub>t</sub>, ${esc(c.acid.name)}</td><td class="n">${eqNo('dose')}</td><td class="n">${r(c.fa, 3)}</td></tr>
      <tr><td>Acid strength</td><td class="n"></td><td class="n">${r(c.acid.mmolPerUnit, 2)} mmol mL<sup>−1</sup></td></tr>
      </tbody></table></div>
      <h3 style="margin-top:12px">Per malt (eq ${eqNo('zmalt')})</h3><div class="scroll"><table class="pm"><thead><tr><th>Malt</th><th class="n"><i>m</i><sub><i>i</i></sub> [kg]</th><th class="n"><i>b</i><sub><i>i</i></sub> [mEq kg<sup>−1</sup> pH<sup>−1</sup>]</th><th class="n">pH<sub><i>i</i></sub><sup>0</sup></th><th class="n"><i>Z</i><sub><i>i</i></sub> [mEq]</th></tr></thead><tbody>
      ${b.grains.map(g => `<tr><td>${esc(g.name)}${g.src === 'est' ? ' <span class="soft">(default)</span>' : ''}</td><td>${r(g.kg, 3)}</td><td>${r(g.b, 0)}</td><td>${r(g.pHDI, 2)}</td><td>${r((+g.kg || 0) * (+g.b || 0) * ((+g.pHDI || 0) - c.pHp), 1)}</td></tr>`).join('')}</tbody></table></div>`;
  }
};

// Planned values outside the style family's ranges, for the status line.
function waterOutOfRange(c) {
  const f = c.family; if (!f) return [];
  const ratio = c.ionsT.Cl > 0 ? c.ionsT.SO4 / c.ionsT.Cl : NaN;
  const chk = [['Ca²⁺', c.ionsT.Ca, f.r.Ca, 0], ['Cl⁻', c.ionsT.Cl, f.r.Cl, 0], ['SO₄²⁻', c.ionsT.SO4, f.r.SO4, 0], ['SO₄²⁻ : Cl⁻', ratio, f.r.ratio, 2], ['mash pH', c.ok ? c.pHp : NaN, f.r.pH, 2], ['Mg²⁺', c.ionsT.Mg, Styles.CAPS.Mg, 0], ['Na⁺', c.ionsT.Na, Styles.CAPS.Na, 0]];
  return chk.filter(([, v, rg]) => isFinite(v) && (v < rg[0] - 1e-9 || v > rg[1] + 1e-9)).map(([lab, v, rg, d]) => `${lab} ${r(v, d)} (${rg[0]}–${rg[1]})`);
}
V.water.style = (b, c, d = {}) => {
  const el = $('#styleOut'); if (!el) return;
  const f = c.family;
  const w = b.water, t = w.target, ed = w.tsrc === 'edited';
  const ttl = $('#ws2 .st'); if (ttl) ttl.textContent = ed ? 'Targets (edited)' : 'Targets from the style';
  if (!f) { el.innerHTML = `<p class="soft">No style family set on Recipe. Targets follow the family once set, or can be entered under Adjust targets.</p>`; return; }
  const ratio = c.ionsT.Cl > 0 ? c.ionsT.SO4 / c.ionsT.Cl : NaN;
  const row = (lab, rg, v, why, d = 0, tv = NaN) => { const ok = isFinite(v) ? v >= rg[0] - 1e-9 && v <= rg[1] + 1e-9 : null; return `<tr><td>${lab}</td><td class="n num">${rg[0]}–${rg[1]}</td><td class="n num">${isFinite(tv) ? r(tv, d) : '–'}</td><td class="n num ${ok == null ? '' : ok ? 'good' : 'bad'}">${isFinite(v) ? r(v, d) : '–'}</td><td class="soft txt">${esc(why)}</td></tr>`; };
  const fam = b.family ? 'the style family on Recipe' : `the style name${b.style ? ` “${esc(b.style)}”` : ''} on Recipe`;
  el.innerHTML = `<p>${ed ? `Targets edited for this batch; <b>${esc(f.name)}</b> ranges shown for comparison.` : `<b>${esc(f.name)}</b> mid-range, from ${fam}. No action needed unless a different balance is wanted.`} Ion ranges are Brew lab defaults; details: <a href="#method">Method</a>, section 7.</p>
    <div class="scroll"><table class="pm style"><thead><tr><th>Quantity</th><th class="n">Range</th><th class="n">Target</th><th class="n">Plan</th><th>Reason</th></tr></thead><tbody>
    ${row('Ca²⁺ [mg/L]', f.r.Ca, c.ionsT.Ca, f.why.Ca, 0, +t.Ca)}${row('Cl⁻ [mg/L]', f.r.Cl, c.ionsT.Cl, f.why.Cl, 0, +t.Cl)}${row('SO₄²⁻ [mg/L]', f.r.SO4, c.ionsT.SO4, f.why.SO4, 0, +t.SO4)}
    ${row('SO₄²⁻ : Cl⁻', f.r.ratio, ratio, f.why.ratio, 2, +t.Cl > 0 ? t.SO4 / t.Cl : NaN)}${row('Mash pH', f.r.pH, c.ok ? c.pHp : NaN, f.why.pH, 2, +w.mashPH || 5.4)}
    ${row('Mg²⁺ [mg/L]', Styles.CAPS.Mg, c.ionsT.Mg, Styles.CAPS_WHY.Mg, 0, +t.Mg || NaN)}${row('Na⁺ [mg/L]', Styles.CAPS.Na, c.ionsT.Na, Styles.CAPS_WHY.Na, 0, +t.Na || NaN)}
    </tbody></table></div>
    <p class="soft" style="margin-top:8px">Plan: result after steps 4 and 5. Ion ranges: Brew lab defaults, not a published table.</p>`;
};

// ----- Notebook -----
V.notebook = {
  html() {
    const b = cur();
    const sorted = [...b.log].sort((a, c) => (a.t || '').localeCompare(c.t || ''));
    return `<div class="head"><div><h1>Review</h1><p class="soft" style="margin:6px 0 0"><b>${esc(b.name)}</b> · Predicted against measured values, equipment calibration from the measurements, full log and tasting notes.</p></div></div>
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
    <section class="card" style="margin-top:18px"><h2>Equipment calibration</h2><p class="soft">Back-calculated from this batch's measured volumes and original gravity. Each value replaces the Equipment setting only when applied.</p><div id="calOut"></div></section>
    <section class="card" style="margin-top:18px"><div class="row" style="justify-content:space-between"><h2>Log</h2>${sorted.length ? '<button data-act="exportCSV">Download CSV</button>' : ''}</div>
      ${sorted.length ? `<div class="scroll"><table class="stack" id="log"><thead><tr><th>Time</th><th>Stage</th><th>What</th><th class="n">Value</th><th class="n">Sample</th><th>Note</th><th></th></tr></thead><tbody>
      ${sorted.map(e => `<tr><td class="num">${esc((e.t || '').replace('T', ' '))}</td><td>${esc(stageName(e.stage))}</td><td>${esc((QTYS.find(q => q[0] === e.qty) || ['', e.qty])[1])}</td><td class="n">${esc(fmtLog(e))}</td><td class="n">${e.sampleC !== '' && e.sampleC != null ? esc(fmtU('temp', e.sampleC, 0)) : ''}</td><td>${esc(e.note)}</td><td><button class="x" data-act="delLog" data-id="${esc(e.id)}" aria-label="Delete entry">×</button></td></tr>`).join('')}
      </tbody></table></div>` : `<p class="soft">No entries. Brew-day readings (mash pH, gravities, volumes, temperatures) are listed here.</p>`}
    </section>
    <section class="card" style="margin-top:18px"><h2>Tasting notes</h2><textarea id="f-b-tasting" data-k="b.tasting" data-kind="text" placeholder="Appearance, aroma, flavor, mouthfeel, changes for next batch…">${esc(b.tasting)}</textarea></section>`;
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
    const m15 = readings(b, 'mash15', 'pH');
    const og = L('knockout', 'sg')?.value, fgm = L('final', 'sg')?.value;
    const acidUsed = b.log.filter(e => e.qty === 'acid').reduce((a, e) => a + (+e.value || 0), 0);
    t.innerHTML = `<thead><tr><th>Quantity</th><th class="n">Predicted</th><th class="n">Measured</th><th class="n">Δ</th></tr></thead><tbody>
      ${row('Mash pH, 10–15 min', c.ok ? c.pHs : null, m15[0]?.value, 2, fp, 0.05)}${m15.length > 1 ? row('Mash pH, after the trim', c.ok ? c.tgt : null, m15.at(-1).value, 2, fp, 0.05) : ''}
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
    const co = $('#calOut'); if (!co) return;
    const meas = { og: +og || 0, postHotL: +L('knockout', 'vol')?.value || 0, preHotL: +L('preboil', 'vol')?.value || 0, fermL: +L('ferm', 'vol')?.value || 0 };
    const cal = C.calibrate(b.grains, meas, eqOf(b), +b.boilMin || 0);
    const rows = [
      ['effPct', 'Brewhouse efficiency', x => r(x, 1) + ' %', 'Original gravity and post-boil volume (or volume into fermenter)', 1],
      ['boilOffLph', 'Boil-off rate', x => fmtU('rate', x), 'Pre-boil and post-boil volumes, hot', null],
      ['kettleLossL', 'Kettle loss', x => fmtU('vol', x), 'Post-boil volume and volume into fermenter', null],
    ];
    co.innerHTML = `<div class="scroll"><table class="pm"><thead><tr><th>Setting</th><th class="n">Current</th><th class="n">From this batch</th><th>Needs</th><th></th></tr></thead><tbody>
      ${rows.map(([k, lab, f, need]) => { const v = cal[k], ok = v != null && isFinite(v) && v >= 0;
        return `<tr><td>${lab}</td><td class="n">${f(+S.eq[k])}</td><td class="n">${ok ? f(v) : '–'}</td><td class="soft txt">${need}</td><td>${ok && Math.abs(v - +S.eq[k]) > 1e-6 ? `<button data-act="applyCal" data-k="${k}" data-v="${+v.toFixed(4)}">Apply</button>` : ''}</td></tr>`; }).join('')}
      </tbody></table></div>`;
  }
};
function fmtLog(e) {
  if (e.qty === 'note' || e.value === '' || e.value == null) return '';
  if (e.qty === 'temp') return fmtU('temp', e.value, 1);
  if (e.qty === 'vol') return fmtU('vol', e.value);
  if (e.qty === 'sg') return r(e.value, 3);
  if (e.qty === 'brix') return r(e.value, 1) + ' °Bx';
  if (e.qty === 'pH') return r(e.value, 2);
  if (e.qty === 'tds') return r(e.value, 0) + ' ppm';
  if (e.qty === 'acid') return r(e.value, 1) + ' mL';
  return String(e.value);
}
// Notebook as CSV (written next to the batch in Drive, and used by Export). SI units, ISO-like local times.
function notebookCSV(b) {
  const q = v => { v = v == null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  const unit = { pH: '', sg: '', brix: 'degBx', temp: 'degC', vol: 'L', tds: 'ppm', acid: 'mL', note: '' };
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
  const og = ogPlan;
  const volL = +b.batchL || 0;
  const rateId = y.rateId === 'auto' ? Y.suggestRate(y.kind, og || 1.050) : y.rateId;
  const rate = Y.rateById(rateId);
  const P = og ? Y.plato(og) : null;
  const need = og ? Y.cellsNeeded(rate.r, volL, og) : null;
  const at = pitchDate(b), strain = Y.STRAINS.find(x => x.id === y.strainId) || null;
  const out = { og, ogPlan, volL, rate, rateId, P, need, at, strain, src: 0, viab: 1, st: null, makerPacks: null, stale: '' };
  out.t = Y.temps(strain, y.kind, y.fermC);
  out.sched = Y.schedule(out.t, b.ferm.sched, +latest(b, 'knockout', 'sg')?.value || og, strain?.att);
  out.t.pitch = out.sched.pitchC; // an entered pitch temperature counts everywhere, also for the maker's pack rule
  const m = +y.dry.sachetG || 11.5, cpg = +y.dry.cellsPerG || 10;
  out.dryDose = +y.dry.doseMin > 0; // a maker's g/hL dose decides; without one, the cell count does
  out.dry = Y.drySachets(volL || 1, m, out.dryDose ? +y.dry.doseMin : 0, +y.dry.doseMax || 0);
  if (!out.dryDose && need) { out.dry.n = Y.drySachetsCells(need, m, cpg, y.dry.method); out.dry.gPerHL = out.dry.n * m / (volL / 100); }
  if (y.form === 'dry') { out.viab = out.dryDose ? 1 : Y.DRY_SURVIVAL[y.dry.method] ?? 1; out.src = out.dry.n * m * cpg * out.viab; }
  else if (y.form === 'liquid') {
    const pk = Y.packById(y.packType), d = y[pk.date];
    out.pack = pk; out.packB = pk.id === 'other' ? +y.packCellsB || 100 : pk.cellsB;
    out.viabMeas = y.viabPct !== '' && y.viabPct != null;
    out.viab = out.viabMeas ? +y.viabPct / 100 : pk.viab;
    out.src = (+y.packs || 0) * out.packB * out.viab;
    out.days = d ? Y.daysBetween(d, at) : null;
    if (d && pk.date === 'bestBy' && out.days > 1) out.stale = 'past its best by date';
    if (d && pk.date === 'mfgDate' && out.days > Y.MAX_PACK_DAYS) out.stale = 'more than 6 months old';
    if (og && volL && !out.stale) out.makerPacks = pk.goodFor({ kind: y.kind, sg: og, volL, pitchC: out.t.pitch });
  }
  else if (y.form === 'slurry') { out.sl = Y.slurryCheck(y.slurry.mL, y.slurry.concBpmL, y.slurry.viabPct, y.slurry.harvested, at); out.viab = out.sl.viab; out.src = out.sl.cells; }
  out.useStarter = !!y.form && y.form !== 'dry' && y.starter.use && y.starter.steps.length > 0;
  if (out.useStarter) out.st = Y.runStarter(out.src, y.starter.steps);
  out.pitched = !y.form ? null : out.st ? out.st.cells : out.src;
  out.eff = P && volL && out.pitched != null ? out.pitched / (volL * P) : null; // 10⁶ cells/(mL·°P) = B/(L·°P)
  out.packsNoStarter = out.makerPacks ?? (need && out.packB ? Math.ceil(need / (out.packB * Math.max(out.viab, 0.01))) : null);
  out.enoughAsIs = !need || !y.form ? null : y.form === 'dry' ? true : out.makerPacks != null ? (+y.packs || 0) >= out.makerPacks : out.src >= need * 0.95 && !out.sl?.tooOld && !out.sl?.tooWeak;
  out.enough = out.useStarter && need ? out.pitched >= need * 0.95 : out.enoughAsIs;
  out.tl = out.useStarter ? Y.timeline(at, y.starter.steps, y.starter.crash ? 24 : 0) : [];
  const ko = latest(b, 'knockout', 'sg')?.value, fg = latest(b, 'final', 'sg')?.value;
  out.ogMeas = ko; out.fg = fg; out.aa = Y.apparentAttenuation(+ko || og, +fg);
  const la = y.log.pitchAt && y.log.activeAt ? (new Date(y.log.activeAt) - new Date(y.log.pitchAt)) / 3600000 : NaN;
  out.lagH = isFinite(la) && la >= 0 ? la : null;
  return out;
}
function yeastSummary(b) {
  const y = b.yeast, name = yName(y), lab = (y.lab || '').trim(); if (!name) return 'No strain selected.';
  if (!y.form) return `${name}: form not chosen.`;
  const k = yeastCalc(b);
  if (y.form === 'dry') return `${name}: ${k.dry.n} × ${r(y.dry.sachetG, 1)} g sachet${k.dry.n > 1 ? 's' : ''} (${r(k.dry.gPerHL, 0)} g/hL).`;
  if (k.makerPacks != null && !k.st) return `${name}: ${r(+y.packs || 0, 0)} pack${+y.packs === 1 ? '' : 's'}, no starter (${lab || 'the maker'} asks for ${k.makerPacks}).`;
  const st = k.st ? `, starter ${k.st.steps.map(s => r(s.L, 1) + ' L').join(' + ')}` : '';
  return `${name}: ${k.pitched ? r(k.pitched, 0) : '–'} B cells pitched${st}${k.need ? ` (${r(k.need, 0)} B needed)` : ''}.`;
}
const dtIn = (k, type, aria) => { const v = val(k, 'text') ?? ''; return `<input type="${type}" id="f-${k.replace(/\./g, '-')}" data-k="${k}" data-kind="text" value="${esc(v)}" ${aria ? `aria-label="${esc(aria)}"` : ''}>`; };
const waterName = b => ({ di: '18 MΩ·cm DI', custom: 'tap or custom' }[b.water?.source] || 'RO');
const fmtDT = d => d && !isNaN(d) ? d.toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '–';
const rehydC = y => y.dry.rehydC || (isFermentis(y) ? '25–29' : '35–41'); // Fermentis; otherwise Yeast p. 147
const rehydT = y => `${toD('trange', rehydC(y))} ${unitOf('temp')}`;
V.yeast = {
  html() {
    const b = cur(), y = b.yeast, f = y.form;
    return `<div class="head"><div><h1>Yeast</h1><p class="soft" style="margin:6px 0 0"><b>${esc(b.name)}</b> · Pitch rate, starter or rehydration. The yeast log is in Fermentation.</p></div></div>
    <div class="wstatus" id="ystatus" role="status"></div>
    <div class="g2">
      <section class="card"><h2>Pack in hand</h2>
        <p>${yName(y) ? `<b>${esc(yName(y))}</b>${(y.lab || '').trim() ? ` <span class="soft">(${esc(y.lab)})</span>` : ''} · ${esc((YFORMS.find(q => q[0] === f) || ['', 'form not chosen'])[1])} · ${y.kind === 'lager' ? 'Lager' : 'Ale'}` : '<span class="soft">No strain yet.</span>'} <a href="#recipe">${yName(y) ? 'Change on Recipe' : 'Set on Recipe'}</a></p>
        <div class="fields" style="margin-top:10px"><label>Lot${inp('b.yeast.lot', 'text')}</label>
        ${!f || f === 'slurry' ? '' : f === 'dry' || Y.packById(y.packType).date === 'bestBy' ? `<label>Best by date${dtIn('b.yeast.bestBy', 'date')}</label>` : `<label>Manufacture date${dtIn('b.yeast.mfgDate', 'date')}</label>`}</div>
        ${f === 'slurry' ? '<p class="soft" style="margin-top:8px">Slurry age comes from the harvest date in the slurry card below.</p>' : ''}
        <p class="soft" id="strainInfo" style="margin-top:10px"></p></section>
      <section class="card"><h2>Pitch rate</h2><div class="fields">
        <label>Pitch rate<select id="f-b-yeast-rateId" data-k="b.yeast.rateId" data-kind="text"><option value="auto" ${y.rateId === 'auto' ? 'selected' : ''}>Suggested for type and gravity</option>${Y.RATES.map(x => `<option value="${x.id}" ${x.id === y.rateId ? 'selected' : ''}>${esc(x.name)}: ${x.r}</option>`).join('')}</select></label>
      </div><div class="kpis" id="ykpi" style="margin-top:14px"></div></section>
    </div>
    <section class="card" style="margin-top:18px"><h2>Fermentation schedule</h2>
      <p class="soft">Sets the beer temperature from pitch to cold crash. Light italic values are defaults, used while a box is empty; the fermentation temperature is the one to check against the recipe.</p>
      <div class="fields" style="margin-top:10px">
        ${fld('Fermentation temperature', 'b.yeast.fermC', 'temp', { d: 1 })}${fld('Pitch temperature', 'b.ferm.sched.pitchC', 'temp', { d: 1 })}${fld('Ferment ramp time', 'b.ferm.sched.rampH', 'num', { d: 0, u: 'h' })}
        ${fld('Rest starts at gravity', 'b.ferm.sched.restSG', 'num', { d: 3, step: '0.001' })}${fld('Rest starts at Brix', 'b.ferm.sched.restBrix', 'num', { d: 1, u: '°Bx', ph: 'none' })}${fld('Rest rise, total', 'b.ferm.sched.riseC', 'dtemp', { d: 1 })}${fld('Rest ramp time', 'b.ferm.sched.restH', 'num', { d: 0, u: 'h' })}
        ${fld('Cold crash temperature', 'b.ferm.sched.crashC', 'temp', { d: 1 })}
      </div><div id="schedOut" style="margin-top:14px"></div></section>
    ${f === 'dry' ? `<div class="g2" style="margin-top:18px">
      <section class="card"><h2>Dry yeast</h2><div class="fields">
        ${fld('Sachet mass', 'b.yeast.dry.sachetG', 'num', { d: 1, u: 'g' })}${fld("Maker's dose, minimum", 'b.yeast.dry.doseMin', 'num', { d: 0, u: 'g/hL', ph: 'none' })}${fld("Maker's dose, maximum", 'b.yeast.dry.doseMax', 'num', { d: 0, u: 'g/hL', ph: 'none' })}${fld('Viable cells', 'b.yeast.dry.cellsPerG', 'num', { d: 0, u: 'B/g' })}
        <label>Pitching method${sel('b.yeast.dry.method', [['rehydrate', 'Rehydrated in water'], ['sprinkle', 'Sprinkled dry']], y.dry.method)}</label>
      </div><div id="dryOut" style="margin-top:12px"></div><p class="soft">The maker's dose sets the number of sachets. With no dose entered, the cells needed set it, and sprinkling dry counts half the cells. Dry yeast needs no starter.</p></section>
      <section class="card"><h2>Rehydration</h2><div class="fields">${fld('Water temperature', 'b.yeast.dry.rehydC', 'trange', { ph: toD('trange', rehydC(y)) })}</div><ol id="rehyd" class="steps"></ol></section>
    </div>` : ''}
    ${f === 'liquid' ? `<section class="card" style="margin-top:18px"><h2>Liquid yeast</h2><div class="fields">
        <label>Pack type${sel('b.yeast.packType', Y.PACKS.map(x => [x.id, x.name]), y.packType)}</label>${fld('Packs', 'b.yeast.packs', 'num', { d: 0, u: '' })}${y.packType === 'other' ? fld('Cells per pack', 'b.yeast.packCellsB', 'num', { d: 0, u: 'B' }) : ''}${fld('Viability, if measured', 'b.yeast.viabPct', 'num', { d: 0, u: '%', ph: r(Y.packById(y.packType).viab * 100, 0) })}
      </div><div id="liqOut" style="margin-top:12px"></div></section>` : ''}
    ${f === 'slurry' ? `<section class="card" style="margin-top:18px"><h2>Repitch from slurry</h2><div class="fields">
        ${fld('Slurry volume', 'b.yeast.slurry.mL', 'num', { d: 0, u: 'mL' })}<label>Harvest date${dtIn('b.yeast.slurry.harvested', 'date')}</label>
        ${fld('Yeast concentration', 'b.yeast.slurry.concBpmL', 'num', { d: 2, u: 'B/mL' })}${fld('Viability, if measured', 'b.yeast.slurry.viabPct', 'num', { d: 0, u: '%', ph: '90' })}
      </div><div id="slOut" style="margin-top:12px"></div><p class="soft">Use within 14 days of harvest, best within 3, and only at 90 % viability or more. Without a measurement the count uses 90 %. Harvested slurry holds about 0.8 to 2 B/mL; 1 B/mL is the default. A cell count with a hemocytometer replaces both.</p></section>` : ''}
    ${f && f !== 'dry' ? `<section class="card" style="margin-top:18px"><div class="row" style="justify-content:space-between"><h2>Starter</h2>
        <div class="row"><label class="row" style="flex-direction:row;gap:8px;color:var(--ink)"><input type="checkbox" data-k="b.yeast.starter.use" ${y.starter.use ? 'checked' : ''} style="width:20px;min-height:20px" data-rerender="1">Use a starter</label>
        <button data-act="suggestStarter">Suggest steps</button><button data-act="addStep">Add step</button></div></div>
      ${y.starter.steps.length ? `<div class="chead cst" aria-hidden="true"><span>#</span><span>Volume</span><span>Gravity</span><span></span></div><div class="scroll"><table class="compact st"><thead><tr><th>Step</th><th>Volume</th><th>Gravity</th><th>Aeration</th><th class="n">DME</th><th class="n">Inoculation</th><th class="n">Cells after</th><th></th></tr></thead><tbody>
        ${y.starter.steps.map((st, i) => `<tr><td>${i + 1}</td><td><span class="unit">${inp(`b.yeast.starter.steps.${i}.L`, 'num', { d: 2, aria: 'Volume' })}<span>L</span></span></td>
          <td>${inp(`b.yeast.starter.steps.${i}.sg`, 'num', { d: 3, step: '0.001', aria: 'Gravity' })}</td><td>${sel(`b.yeast.starter.steps.${i}.air`, AIR, st.air, 'aria-label="Aeration"')}</td>
          <td class="n cap" data-l="DME" id="sdme${i}"></td><td class="n cap" data-l="Inoculation" id="sinoc${i}"></td><td class="n cap" data-l="Cells after" id="send${i}"></td><td><button class="x" data-act="delStep" data-i="${i}" aria-label="Remove step">×</button></td></tr>`).join('')}
        </tbody></table></div>` : `<p class="soft">No starter steps. "Suggest steps" sizes the smallest starter that reaches the target count, using the flask and stir plate from the Equipment page.</p>`}
      <div id="stOut" style="margin-top:12px"></div>
      <h3 style="margin-top:16px">Preparation</h3><ol id="prep" class="steps"></ol>
      <h3 style="margin-top:16px">Timeline</h3><div class="fields" style="max-width:520px"><label>Pitch time on brew day${dtIn('b.yeast.starter.pitchTime', 'time')}</label>
        <label class="row" style="flex-direction:row;gap:8px;color:var(--ink);align-self:end;min-height:44px"><input type="checkbox" data-k="b.yeast.starter.crash" ${y.starter.crash ? 'checked' : ''} style="width:20px;min-height:20px">Cold crash 24 h and decant</label></div>
      <ol id="tl" class="steps"></ol>
    </section>` : ''}
    <div class="g2" style="margin-top:18px">
      <section class="card"><h2>Strain history</h2><div id="yhist"></div></section>
    </div>
    <details class="card" style="margin-top:18px;background:var(--panel);border-radius:14px;padding:6px 18px 14px"><summary>Method and equations</summary>
      <p class="soft">Yeast model, eqs ${eqNo('cells')}–${eqNo('aa')}. Nomenclature, assumptions and references: <a href="#method">Method and equations</a>.</p>
      ${eqs('cells', 'plato', 'viab', 'dme', 'grow', 'gx', 'dry', 'aa')}
      <h3>This batch</h3><div id="ywork"></div>
    </details>`;
  },
  out() {
    const b = cur(), y = b.yeast, k = yeastCalc(b), el = $('#ykpi'); if (!el) return;
    const kp = (lab, v, cls = '') => `<div class="kpi"><b class="num ${cls}">${v}</b><span>${lab}</span></div>`;
    const yw = $('#ywork');
    if (yw) {
      const y = b.yeast, row = (q, n, v) => `<tr><td>${q}</td><td class="n">${n ? eqNo(n) : ''}</td><td class="n">${v}</td></tr>`;
      yw.innerHTML = !k.og ? '<p class="soft">Requires a grain bill on Recipe: cells required follow from the original gravity (eqs ' + eqNo('cells') + ', ' + eqNo('plato') + ').</p>'
        : `<div class="scroll"><table class="pm"><thead><tr><th>Quantity</th><th class="n">Eq</th><th class="n">Value</th></tr></thead><tbody>
        ${row('<i>P</i> (OG ' + r(k.og, 3) + ')', 'plato', r(k.P, 1) + ' °P')}
        ${row('<i>r</i><sub>p</sub>', '', r(k.rate.r, 2) + ' × 10<sup>6</sup> cells mL<sup>−1</sup> °P<sup>−1</sup>')}
        ${row('<i>V</i><sub>f,L</sub>', '', r(k.volL, 1) + ' L')}
        ${row('<i>N</i>', 'cells', r(k.need, 0) + ' × 10<sup>9</sup> cells')}
        ${!y.form ? '' : y.form === 'dry' ? row('<i>n</i><sub>sachet</sub>', 'dry', String(k.dry.n)) : row('<i>ϕ</i>', '', r(k.viab, 2)) + row('<i>N</i><sub>0</sub>', 'viab', r(k.src, 0) + ' × 10<sup>9</sup> cells')}
        ${(k.st?.steps || []).map((st, i) => row(`Step ${i + 1}: <i>m</i><sub>DME</sub>, <i>c</i><sub>in</sub>, Δ<i>N</i>`, 'grow', `${r(st.dme, 0)} g, ${r(st.inoc, 0)} × 10<sup>9</sup> L<sup>−1</sup>, ${r(st.grow, 0)} × 10<sup>9</sup>`)).join('')}
        ${row('Cells pitched', '', k.pitched == null ? '–' : r(k.pitched, 0) + ' × 10<sup>9</sup> cells')}
        ${row('Effective pitch rate', 'cells', k.eff ? r(k.eff, 2) + ' × 10<sup>6</sup> cells mL<sup>−1</sup> °P<sup>−1</sup>' : '–')}
        </tbody></table></div>`;
    }
    const ok = k.enough, d = k.sched.def, ph = (key, v) => { const i = $('#f-b-' + key); if (i) i.placeholder = v; };
    ph('yeast-fermC', r(toD('temp', Y.temps(k.strain, y.kind, '').ferm), 0)); ph('ferm-sched-pitchC', r(toD('temp', d.pitchC), 0)); ph('ferm-sched-rampH', r(d.rampH, 0)); ph('ferm-sched-restSG', r(d.restSG, 3));
    ph('ferm-sched-riseC', r(toD('dtemp', d.riseC), 0)); ph('ferm-sched-restH', r(d.restH, 0)); ph('ferm-sched-crashC', r(toD('temp', d.crashC), 0));
    $('#schedOut').innerHTML = (k.strain ? '' : `<p class="soft">No strain from the list: the light italic temperatures are general ${y.kind} values, and the rest gravity has no default.</p>`) + schedTable(k.sched) + schedChart(k.sched) + sendRow(b, k.sched);
    el.innerHTML = kp('OG from recipe', k.og ? r(k.og, 3) : '–') + kp('Extract', k.P ? r(k.P, 1) + ' °P' : '–') + kp('Rate, 10⁶/(mL·°P)', r(k.rate.r, 2))
      + kp('Cells needed', k.need ? r(k.need, 0) + ' B' : '–') + kp('Cells pitched', k.pitched == null ? '–' : r(k.pitched, 0) + ' B', ok == null ? '' : ok ? 'good' : 'bad') + kp('Effective rate', k.eff ? r(k.eff, 2) : '–');
    const ys = $('#ystatus');
    if (ys) {
      const miss = !yName(y) ? null : [!y.form ? 'form on Recipe (dry, liquid or slurry)' : null, y.form === 'liquid' && k.days == null ? `${k.pack.date === 'bestBy' ? 'best by' : 'manufacture'} date (Pack in hand)` : null,
        k.stale && !k.useStarter ? `a starter or a fresh pack (this one is ${k.stale})` : null,
        k.sl?.tooOld ? `fresh yeast (slurry is ${r(Math.floor(k.sl.days), 0)} days old, limit ${Y.SLURRY_MAX_DAYS})` : null, k.sl?.tooWeak ? 'fresh yeast (slurry below 90 % viability)' : null, y.form === 'slurry' && !y.slurry.harvested ? 'harvest date (slurry card)' : null,
        k.enough === false && !k.stale && !k.sl?.tooOld && !k.sl?.tooWeak ? (y.form === 'slurry' ? 'more slurry or a starter (cells short)' : 'starter or more packs (cells short)') : null].filter(Boolean);
      ys.classList.toggle('ok', !!miss && !miss.length);
      ys.innerHTML = !yName(y) ? `<b>First: set the strain on Recipe.</b> <a href="#recipe" style="margin-left:6px">Go to Recipe</a>`
        : miss.length ? `<b>Next: ${esc(miss[0])}.</b>${miss.length > 1 ? ` <span class="soft">Then: ${esc(miss.slice(1).join(', '))}.</span>` : ''}` : '<b>✓ Yeast plan complete.</b>';
    }
    const si = $('#strainInfo');
    if (si) {
      const x = k.strain;
      si.innerHTML = !x ? (k.og ? '' : 'No grain bill yet: OG, cells needed and starter size follow from the recipe.')
        : `${esc(x.lab)}: ${[x.att ? `apparent attenuation ${rangeP(x.att)}` : 'apparent attenuation not given', x.tempC ? `fermentation ${rangeT(x.tempC)}` : `fermentation temperature not given (the general ${y.kind} value is used)`,
          x.url ? (x.floc ? `flocculation ${x.floc.toLowerCase().replace(' - ', ' to ')}` : 'flocculation not given') : '', x.url ? (x.alc ? `alcohol tolerance ${x.alc.toLowerCase().replace(/ ?- ?/, '–').replace('%', ' %')}` : 'alcohol tolerance not given') : '',
          x.dose ? `dose ${x.dose[0]}–${x.dose[1]} g/hL` : ''].filter(Boolean).join(', ')} (${x.url ? `<a href="${esc(x.url)}" target="_blank" rel="noopener">maker’s page</a>` : 'producer data'}).${x.group && x.group !== 'beer' ? ' The maker’s pack rule covers beer yeast only: the cell count on the label goes in Cells per pack.' : ''}`;
    }
    const dry = $('#dryOut');
    if (dry) {
      const d = k.dry;
      dry.innerHTML = `<div class="call"><span class="soft">Sachets for ${fmtU('vol', k.volL)}</span><div class="big num">${d.n} × ${r(y.dry.sachetG, 1)} g</div><span class="soft">${r(d.gPerHL, 0)} g/hL${k.dryDose ? ` (range ${r(d.minG, 1)}–${r(d.maxG, 1)} g for this volume)` : ''}, about ${r(k.src, 0)} B viable cells</span></div>
        ${k.dryDose && d.overMax ? `<div class="warn">Dose exceeds the maker's maximum.</div>` : ''}
        ${k.dryDose ? '' : k.need ? `<p class="soft" style="margin-top:8px">From the ${r(k.need, 0)} B cells needed${y.dry.method === 'sprinkle' ? '. Rehydrating first would need ' + Y.drySachetsCells(k.need, +y.dry.sachetG || 11.5, +y.dry.cellsPerG || 10, 'rehydrate') : ''}.</p>` : '<p class="soft" style="margin-top:8px">No maker\'s dose and no grain bill yet: one sachet shown.</p>'}`;
      const t = rehydT(y);
      $('#rehyd').innerHTML = [
        `Sanitize a small vessel. Boil and cool ${r(10 * k.dry.n * y.dry.sachetG, 0)} mL or more of water (at least 10 × the yeast mass) to ${esc(t)}.`,
        'Sprinkle the yeast evenly onto the surface. Do not stir.',
        'Rest 15 to 30 min.',
        'Stir gently to a cream.',
        `Pitch within 30 min; the temperature difference to the wort should be under ${fmtU('dtemp', 8, 0)}.`,
        isFermentis(y) ? 'Alternative, per Fermentis: sprinkle the dry yeast over the wort surface early in filling.' : 'Sprinkling dry onto the wort kills about half the cells, unless the maker states otherwise.',
      ].map(x => `<li>${x}</li>`).join('');
    }
    const lq = $('#liqOut');
    if (lq) lq.innerHTML = `<p>Viable cells: <b>${r(k.src, 0)} B</b> at ${r(k.viab * 100, 0)} % viability${k.viabMeas ? ' (measured)' : k.pack.id === 'pp' ? ' (White Labs, 6 months in the refrigerator)' : ' (no sourced loss rate, so age is not counted)'}.</p>
      ${k.stale ? `<div class="warn">This pack is ${k.stale}: a starter shows that it is alive and rebuilds the count.</div>` : ''}
      ${k.makerPacks != null ? `<p><b>${esc(k.pack.name)}: ${k.makerPacks} pack${k.makerPacks > 1 ? 's' : ''} for this batch, no starter needed.</b> <span class="soft">The maker's rule for its own pack decides. The general count of ${r(k.need, 0)} B is meant for repitched yeast.</span></p>`
        : k.need ? `<p class="soft">Without a starter: ${k.packsNoStarter} pack${k.packsNoStarter > 1 ? 's' : ''} for ${r(k.need, 0)} B.</p>` : ''}`;
    const sl = $('#slOut');
    if (sl) sl.innerHTML = `${k.sl.tooOld ? `<div class="warn">Slurry is ${r(Math.floor(k.sl.days), 0)} days old at pitch. Past ${Y.SLURRY_MAX_DAYS} days it is discarded.</div>` : ''}${k.sl.tooWeak ? '<div class="warn">Below 90 % viability: not for repitching.</div>' : ''}<p>Viability: <b>${r(k.viab * 100, 0)} %</b>${k.sl.measured ? '' : ' (not measured)'}. Viable cells: <b>${r(k.src, 0)} B</b>${k.need ? `; ${k.src >= k.need ? (k.enoughAsIs ? 'enough' : 'enough in number') : `short by ${r(k.need - k.src, 0)} B`}` : ''}.${k.need && k.src > 0 ? ` Slurry for the target: ${r(k.need / k.src * (+y.slurry.mL || 0), 0)} mL.` : ''}</p>`;
    if ($('#stOut')) {
      (k.st?.steps || runSteps(b)).forEach((st, i) => { const a = $('#sdme' + i), bb = $('#sinoc' + i), c = $('#send' + i); if (a) a.textContent = r(st.dme, 0) + ' g'; if (bb) bb.textContent = r(st.inoc, 0) + ' B/L'; if (c) c.textContent = r(st.end, 0) + ' B'; });
      $('#stOut').innerHTML = !y.starter.use ? '<p class="soft">Starter not in use.</p>' : k.st ? `<p>Starting cells ${r(k.src, 0)} B → <b>${r(k.st.cells, 0)} B</b> after ${k.st.steps.length} step${k.st.steps.length > 1 ? 's' : ''}; DME ${r(k.st.steps.reduce((a, s) => a + s.dme, 0), 0)} g in total.${k.st.steps.some(s => s.grow <= 0) ? ' <span class="bad">A step is too small for this many cells: no growth.</span>' : ''}</p>` : '';
      $('#prep').innerHTML = starterPrep(b, k);
      $('#tl').innerHTML = k.tl.map(e => `<li><b>${esc(fmtDT(e.at))}</b>: ${esc(e.label)}</li>`).join('') || '<li class="soft">No starter steps.</li>';
    }
    const lg = $('#ylog');
    if (lg) lg.innerHTML = kp('Lag time', k.lagH != null ? r(k.lagH, 1) + ' h' : '–') + kp('OG (measured)', k.ogMeas ? r(k.ogMeas, 3) : '–') + kp('FG', k.fg ? r(k.fg, 3) : '–')
      + kp('Apparent attenuation', isFinite(k.aa) ? r(k.aa, 0) + ' %' : '–', isFinite(k.aa) && k.strain?.att ? (k.aa >= k.strain.att[0] - 2 && k.aa <= k.strain.att[1] + 2 ? 'good' : 'bad') : '');
    const h = $('#yhist');
    if (h) {
      const name = (y.name || '').trim().toLowerCase();
      const rows = Object.values(S.batches).filter(x => name && (x.yeast?.name || '').trim().toLowerCase() === name).sort((a, c) => (a.date || '').localeCompare(c.date || '')).map(x => {
        const ko = latest(x, 'knockout', 'sg')?.value, fg = latest(x, 'final', 'sg')?.value, aa = Y.apparentAttenuation(+ko, +fg);
        const lag = x.yeast.log.pitchAt && x.yeast.log.activeAt ? (new Date(x.yeast.log.activeAt) - new Date(x.yeast.log.pitchAt)) / 3600000 : NaN;
        return { x, ko, fg, aa, lag };
      });
      const aas = rows.filter(q => isFinite(q.aa)).map(q => q.aa);
      h.innerHTML = !name ? '<p class="soft">No strain selected.</p>' : `<div class="scroll"><table class="pm"><thead><tr><th>Batch</th><th class="n">OG</th><th class="n">FG</th><th class="n">AA [%]</th><th class="n">Pitch</th><th class="n">Lag [h]</th></tr></thead><tbody>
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
  const src = y.form === 'liquid' ? `${r(+y.packs || 1, 0)} pack${(+y.packs || 1) > 1 ? 's' : ''} of ${esc(yName(y) || 'yeast')} (out of the refrigerator 2 to 3 h ahead to reach room temperature; swell the pack if it is a smack pack)` : `${r(+y.slurry.mL || 0, 0)} mL slurry (warmed to room temperature)`;
  const water = () => esc(waterName(b));
  const li = [];
  steps.forEach((st, i) => {
    const n = steps.length > 1 ? `Step ${i + 1}: ` : '';
    const mL = st.L * 1000;
    li.push(`${n}Weigh <b>${r(st.dme, 0)} g</b> light dry malt extract for <b>${r(st.L, 2)} L</b> at ${r(st.sg, 3)}. Mark ${r(st.L, 2)} L on the flask (or boil in a pot and transfer if the flask is not borosilicate).`);
    li.push(`Dissolve the DME in about ${r(mL * 1.1, 0)} mL ${water()} water (≈10 % extra for boil-off). Optional: yeast nutrient at the label rate, and 1 to 2 drops of antifoam (e.g. Fermcap-S) to prevent boil-over.`);
    li.push('Boil 15 min with a gentle boil, watching the first minutes for foam. Cover the mouth with aluminum foil for the last minutes of the boil.');
    li.push(`Cool in a water bath to ${rangeT([18, 22])} with the foil in place. Top up to the ${r(st.L, 2)} L mark with boiled, cooled water. Check gravity if needed (target ${r(st.sg, 3)}).`);
    li.push(`Sanitize the stir bar, pack or jar exterior, scissors and the foil edge. Aerate by swirling, then pitch ${i === 0 ? src : `the decanted slurry from step ${i}`}. Add the stir bar.`);
    li.push(`Grow ${air[st.air] || ''} at ${rangeT([18, 22])}, foil loosely over the mouth (no airlock), for about ${Yeast.STEP_HOURS[st.air] || 48} h, until the krausen falls and the yeast settles.`);
    if (i < steps.length - 1) li.push(`Refrigerate 12 to 24 h, decant the clear spent wort leaving the yeast cake, and continue with step ${i + 2}.`);
  });
  if (y.starter.crash) li.push('Cold crash: refrigerate about 24 h (24 to 48 h) so the yeast settles. On brew day, decant the spent starter wort, leaving 100 to 200 mL. Let the slurry warm toward wort temperature (1 to 2 h), swirl to suspend and pitch into the aerated wort.');
  const pct = steps[steps.length - 1].L / Math.max(+b.batchL, 0.1) * 100;
  li.push(pct > 5 ? `This starter is ${r(pct, 1)} % of the batch volume. Above 5 % the spent starter wort affects flavor, so settle and decant${y.starter.crash ? '' : ' (tick "Cold crash 24 h and decant")'}.`
    : `${y.starter.crash ? 'Alternative, pitch' : 'Pitch'} at high krausen: the whole active starter goes in 12 to 18 h after the last step begins, without crashing. This starter is ${r(pct, 1)} % of the batch volume, within the 5 % limit.`);
  return li.map(x => `<li>${x}</li>`).join('');
}
function runSteps(b) { return Y.runStarter(0, b.yeast.starter.steps).steps; }

// ----- Brew day helpers: notebook entries tied to a step input -----
const bdId = (stage, qty, tag = '') => `bd-${stage}-${qty}${tag}`;
function upsertLog(b, id, stage, qty, value, note = '') {
  const i = b.log.findIndex(e => e.id === id);
  if (value === '' || value == null || (typeof value === 'number' && !isFinite(value))) { if (i >= 0) b.log.splice(i, 1); return; }
  const e = { id, t: i >= 0 ? b.log[i].t : localDT(), stage, qty, value, sampleC: '', note };
  if (i >= 0) b.log[i] = { ...b.log[i], ...e }; else b.log.push(e);
}
const qKind = q => q === 'temp' ? 'temp' : q === 'vol' ? 'vol' : null;
function bdIn(b, stage, qty, label, opt = {}) {
  const id = bdId(stage, qty, opt.tag || ''), e = b.log.find(x => x.id === id), kind = qKind(qty);
  let v = e ? (kind ? toD(kind, e.value) : e.value) : '';
  if (v !== '' && isFinite(v)) v = +(+v).toFixed(opt.d ?? (qty === 'sg' ? 3 : qty === 'pH' ? 2 : 1));
  const u = opt.u ?? (kind ? unitOf(kind) : qty === 'acid' ? 'mL' : qty === 'tds' ? 'ppm' : qty === 'o2' ? 's' : '');
  return `<label>${label}<span class="unit"><input type="number" inputmode="decimal" step="any" data-bd="${id}" data-stage="${stage}" data-qty="${qty}" data-note="${esc(opt.note || '')}" value="${esc(v)}" ${opt.ph ? `placeholder="${esc(opt.ph)}"` : ''}>${u ? `<span>${u}</span>` : ''}</span></label>`;
}
document.addEventListener('change', e => {
  const el = e.target; if (!el.dataset?.bd) return;
  const b = cur(); if (!b) return;
  const q = el.dataset.qty, kind = qKind(q);
  const v = el.value === '' ? '' : kind ? fromD(kind, parseFloat(el.value)) : parseFloat(el.value);
  upsertLog(b, el.dataset.bd, el.dataset.stage, q, v, el.dataset.note || '');
  if (v !== '' && el.dataset.stage !== 'water') startBrewDay(b); // water can be measured days ahead
  save('batches/' + b.id);
  if (view !== 'brewday') { refresh(); return; }
  // Re-render the step (trim advice, step markers) and keep focus where it moved.
  setTimeout(() => {
    const a = document.activeElement, sel = a?.dataset?.bd ? `[data-bd="${a.dataset.bd}"]` : a?.id ? '#' + CSS.escape(a.id) : null;
    render(); if (sel) $(sel)?.focus();
  }, 0);
});

// ----- Timers (mash, boil) with hop alerts -----
const tLeft = t => !t ? null : t.pausedLeft != null ? t.pausedLeft : t.durMs - (Date.now() - t.startAt);
const fmtClock = ms => { const neg = ms < 0; ms = Math.abs(ms); const s = Math.round(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return `${neg ? '+' : ''}${h ? h + ':' + pad(m) : m}:${pad(x)}`; };
let audioCtx = null, wakeLock = null;
function beep() {
  try { audioCtx ??= new (window.AudioContext || window.webkitAudioContext)(); const o = audioCtx.createOscillator(), g = audioCtx.createGain(); o.frequency.value = 880; o.connect(g); g.connect(audioCtx.destination); g.gain.setValueAtTime(0.25, audioCtx.currentTime); o.start(); g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 1.2); o.stop(audioCtx.currentTime + 1.2); } catch (e) { }
}
function alarm(msg) {
  beep(); setTimeout(beep, 1400); navigator.vibrate?.([400, 150, 400, 150, 400]); toast(msg);
  try { if (window.Notification?.permission === 'granted') navigator.serviceWorker?.ready.then(r => r.showNotification('Brew lab', { body: msg, tag: 'brewlab-timer', icon: '../icons/icon-192.png' })).catch(() => new Notification('Brew lab', { body: msg })); } catch (e) { }
}
async function holdScreen(on) {
  try { if (on && !wakeLock && navigator.wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); } if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; } } catch (e) { }
}
// Hop additions for the boil timer: due when the remaining time reaches the addition time.
function boilEvents(b) {
  const bm = +b.boilMin || 0;
  return b.hops.map((h, i) => ({ h, i, key: 'hop:' + (h.gid || i), atMin: h.use === 'First wort' ? null : h.use === 'Boil' ? Math.min(+h.min || 0, bm) : null }))
    .filter(x => x.atMin != null).sort((a, c) => c.atMin - a.atMin);
}
setInterval(() => {
  const b = cur(); if (!b?.brewday) return;
  const T = b.brewday.timers, F = b.brewday.fired; let running = false, changed = false;
  for (const k of Object.keys(T)) {
    const left = tLeft(T[k]); if (T[k].pausedLeft == null) running = true;
    if (left <= 0 && !F[k + ':end']) { F[k + ':end'] = true; changed = true; alarm(k === 'boil' ? 'Boil complete: flame out.' : 'Mash time complete: start lautering.'); }
    if (k === 'boil' && T[k].pausedLeft == null) for (const ev of boilEvents(b)) if (ev.atMin < +b.boilMin && left <= ev.atMin * 60000 && !F[ev.key]) { F[ev.key] = true; changed = true; alarm(`Add ${r(ev.h.g, 0)} g ${ev.h.name || 'hops'} (${ev.atMin} min remaining).`); }
  }
  if (changed) save('batches/' + b.id);
  holdScreen(running);
  if (view === 'brewday') for (const el of document.querySelectorAll('[data-clock]')) { const t = T[el.dataset.clock]; el.textContent = t ? fmtClock(tLeft(t)) : fmtClock((+el.dataset.min || 0) * 60000); }
}, 1000);

// ----- Brew sheet (printable plan) -----
function hopWhen(h, bm) { return h.use === 'Dry hop' ? `dry hop, ${r(h.min, 0)} days` : h.use === 'Whirlpool' ? `whirlpool${+h.min ? ', ' + r(h.min, 0) + ' min' : ''}` : h.use === 'First wort' ? 'first wort' : +h.min >= bm ? 'start of boil' : `${r(h.min, 0)} min remaining`; }
V.sheet = {
  html() {
    const b = cur(), c = calc(b), k = yeastCalc(b), y = b.yeast, bm = +b.boilMin || 0;
    const now = c.ok ? c.strikeMl : 0;
    const salts = which => C.SALTS.filter(sl => (which === 'mash' ? c.mashS : c.spS)[sl.id] > 0).map(sl => `${esc(sl.name)} ${r((which === 'mash' ? c.mashS : c.spS)[sl.id], 1)} g`).join(', ') || 'none';
    const kv = (a, v) => `<tr><td>${a}</td><td class="num">${v}</td></tr>`;
    return `<div class="head"><div><h1>Brew sheet</h1><p class="soft" style="margin:6px 0 0"><b>${esc(b.name)}</b> · ${b.style ? esc(b.style) + ' · ' : ''}brew date ${esc(b.date)} · plan values only</p></div><div class="row noprint"><button data-act="printShop">Print</button></div></div>
    ${!c.ok ? '<div class="warn">No grain bill yet.</div>' : c.tgtOk ? '' : `<div class="warn">${targetNote(c)}</div>`}
    <div class="grid sheet">
      <section class="card"><h2>Targets</h2><table class="pm"><tbody>
        ${kv('Original gravity', c.ok ? r(c.grav.og, 3) : '–')}${kv('Pre-boil gravity', c.ok ? r(c.grav.pre, 3) : '–')}${kv('Pre-boil volume (hot)', fmtU('vol', c.v.preHot))}${kv('Post-boil volume (hot)', fmtU('vol', c.v.postHot))}${kv('Into fermenter', fmtU('vol', +b.batchL))}
        ${kv('Mash pH (target / predicted)', c.ok ? `${r(c.tgt, 2)} / ${r(c.pHp, 2)}` : '–')}${kv('Bitterness (Tinseth)', b.hops.length ? r(c.ibu.tinseth, 0) + ' IBU' : '–')}${kv('Color', c.ok ? r(c.grav.srm, 0) + ' SRM' : '–')}
      </tbody></table></section>
      <section class="card"><h2>Water</h2><table class="pm"><thead><tr><th>Vessel</th><th class="n">Volume</th><th>Additions</th></tr></thead><tbody>
        <tr><td>Mash (strike)</td><td class="num">${fmtU('vol', c.v.mash)}</td><td>${salts('mash')}${now ? `; ${esc(c.acid.name)} ${r(now, 1)} mL` : ''}</td></tr>
        <tr><td>Sparge</td><td class="num">${fmtU('vol', c.v.sparge)}</td><td>${salts('sparge')}</td></tr>
        <tr><td>Trim reserve</td><td></td><td>${now ? `${r(c.planMl - now, 1)} mL ${esc(c.acid.name)} at 10–15 min, if pH is high` : '–'}</td></tr>
        </tbody></table><p class="soft" style="margin-top:6px">Source: ${b.water.source === 'di' ? '18 MΩ·cm DI' : b.water.source === 'custom' ? 'custom profile' : 'RO'}; total ${fmtU('vol', c.v.total)}.</p></section>
      <section class="card"><h2>Mash</h2><table class="pm"><tbody>
        ${b.grains.map(g => kv(esc(g.name), fmtU('mass', +g.kg))).join('')}
        ${kv('Strike water temperature', c.ok ? fmtU('temp', c.strikeC, 0) : '–')}${kv('Mash temperature', fmtU('temp', +b.mash.tempC, 0))}${kv('Mash time', r(b.mash.min, 0) + ' min')}${kv('Sparge water temperature', fmtU('temp', +b.mash.spargeC, 0))}
      </tbody></table></section>
      <section class="card"><h2>Boil, ${r(bm, 0)} min</h2><table class="pm"><thead><tr><th>Addition</th><th class="n">Amount</th><th>When</th></tr></thead><tbody>
        ${[...b.hops].sort((a, c2) => (+c2.min || 0) - (+a.min || 0)).map(h => `<tr><td>${esc(h.name || 'Hop')} ${h.alpha ? `<span class="soft">${r(h.alpha, 1)}% α</span>` : ''}</td><td class="num">${r(h.g, 0)} g</td><td>${hopWhen(h, bm)}</td></tr>`).join('') || '<tr><td class="soft" colspan="3">No hops.</td></tr>'}
        ${b.extras.filter(x => x.name).map(x => `<tr><td>${esc(x.name)}</td><td class="num">${esc(`${x.qty ?? ''} ${x.unit || ''}`.trim())}</td><td></td></tr>`).join('')}
      </tbody></table></section>
      <section class="card"><h2>Yeast</h2><p>${esc(yeastSummary(b))}</p>
        ${y.form === 'dry' ? `<p class="soft">${y.dry.method === 'sprinkle' ? 'Sprinkle dry over the wort.' : `Rehydrate in ${r(10 * k.dry.n * y.dry.sachetG, 0)} mL water at ${esc(rehydT(y))}, 15–30 min.`}</p>` : ''}
        ${k.tl.length ? `<ol class="steps">${k.tl.map(e => `<li><b>${esc(fmtDT(e.at))}</b>: ${esc(e.label)}</li>`).join('')}</ol>` : ''}
        ${k.strain?.tempC ? `<p class="soft">Fermentation ${rangeT(k.strain.tempC)} (producer data).</p>` : ''}</section>
    </div>`;
  }
};

// ----- Brew day (guided) -----
const rangeT = x => x[0] === x[1] ? fmtU('temp', x[0], 0) : `${r(toD('temp', x[0]), 0)}–${r(toD('temp', x[1]), 0)} ${unitOf('temp')}`;
const pitchTarget = (b, k = yeastCalc(b)) => k.t.pitch;
// Optional check on the last of the runnings. Limits: Palmer & Kaminski, Water, ch. 7.
function runningsNote(b) {
  const ph = latest(b, 'sparge', 'pH')?.value, sg = latest(b, 'sparge', 'sg')?.value;
  const out = [ph >= 5.8 ? `pH ${r(ph, 2)} is not below 5.8` : '', sg > 0 && sg <= 1.008 ? `gravity ${r(sg, 3)} is not above 1.008` : ''].filter(Boolean);
  const head = `Last runnings, optional: sample the end of the sparge drain, cooled to ${rangeT([20, 25])}. Below pH 5.8 and above 1.008 avoids harsh husk flavors.`;
  if (out.length) return `<p class="soft">${head}</p><p class="bad">${out.join('; ')}: risk of harsh husk flavors. Less sparge water or a lower sparge pH changes this in the next brew.</p>`;
  return `<p class="soft">${head}</p>${ph > 0 || sg > 0 ? '<p class="good">Last runnings inside the limits.</p>' : ''}`;
}
function bdSteps(b) {
  const c = calc(b), k = yeastCalc(b), y = b.yeast, bm = +b.boilMin || 0;
  const now = c.ok ? c.strikeMl : 0;
  const saltList = which => { const src = which === 'mash' ? c.mashS : c.spS; const l = C.SALTS.filter(sl => src[sl.id] > 0); return l.length ? `<ul class="plain">${l.map(sl => `<li><b>${r(src[sl.id], 1)} g</b> ${esc(sl.name)}</li>`).join('')}</ul>` : '<p class="soft">No salts.</p>'; };
  const timer = (key, min, label) => { const t = b.brewday.timers[key]; const run = t && t.pausedLeft == null; return `<div class="timer"><span class="soft">${label}</span><b class="clock num" data-clock="${key}" data-min="${min}">${fmtClock(t ? tLeft(t) : min * 60000)}</b>
    <div class="row">${run ? `<button data-act="tPause" data-t="${key}">Pause</button>` : `<button class="pri" data-act="tStart" data-t="${key}" data-min="${min}">${t ? 'Resume' : 'Start'} ${min} min timer</button>`}${t ? `<button class="ghost" data-act="tReset" data-t="${key}">Reset</button>` : ''}</div></div>`; };
  const ph = latest(b, 'mash15', 'pH')?.value, ph1 = readings(b, 'mash15', 'pH')[0]?.value;
  const again = b.log.some(e => e.id === bdId('mash15', 'pH', '-trim')) || (c.ok && ph1 > 3 && ph1 < 8 && Math.abs(ph1 - c.tgt) >= 0.03);
  let trim = '';
  if (c.ok && !c.tgtOk) trim = targetNote(c);
  else if (c.ok && ph > 0) {
    const x = C.trimDose(+ph, c.pHs, c.tgt, c.beta, c.acid), held = c.planMl - now;
    if (x.kind === 'none') trim = `<div class="call"><div class="big">On target</div><span class="soft">No addition.</span></div>`;
    else if (x.kind === 'acid') trim = `<div class="call"><span class="soft">Trim: add</span><div class="big num">${r(x.ml, 1)} mL</div><span class="soft">${esc(c.acid.name)}. Stir, wait 5 min, re-measure. β = ${r(c.beta, 0)} mEq/pH.</span></div>`;
    else if (x.kind === 'soda') trim = `<div class="call"><span class="soft">${r(-x.d, 2)} below target. Optional:</span><div class="big num">${r(x.g, 1)} g</div><span class="soft">baking soda. Stir, wait 5 min, re-measure.</span></div>`;
    else trim = `<div class="warn"><b>Check the reading</b><p>pH ${r(+ph, 2)} is more than ${C.TRIM_MAX_DEV} from the predicted ${r(c.pHs, 2)}, so no dose is calculated. Check the meter calibration and the logged acid, then repeat the reading.</p>${ph > c.tgt && held > 0.05 && !(latest(b, 'mash15', 'acid')?.value > 0) ? `<p>If the repeat agrees: add the ${r(held, 1)} mL held back, stir, wait 5 min, re-measure.</p>` : ''}</div>`;
  }
  const ev = boilEvents(b), wp = b.hops.filter(h => h.use === 'Whirlpool'), fw = b.hops.filter(h => h.use === 'First wort');
  const hopRow = h => `<li><label class="chk"><input type="checkbox" data-act="hopIn" data-key="${esc('hop:' + (h.gid || b.hops.indexOf(h)))}" ${b.brewday.hopsIn['hop:' + (h.gid || b.hops.indexOf(h))] ? 'checked' : ''}><span><b>${r(h.g, 0)} g ${esc(h.name || 'hops')}</b> <span class="soft">${hopWhen(h, bm)}</span></span></label></li>`;
  const pitchT = pitchTarget(b, k), xs = b.extras.filter(x => x.name);
  return [
    { id: 'water', title: 'Measure water', body: `<p>Water (${waterName(b)}): <b>${fmtU('vol', c.v.total)}</b> in total.</p><p>Mash: <b>${fmtU('vol', c.v.mash)}</b>. Sparge: <b>${fmtU('vol', c.v.sparge)}</b>.</p>`, inputs: bdIn(b, 'water', 'tds', 'Water TDS', { ph: '0–10' }) },
    { id: 'strike', title: 'Heat strike water, add salts and acid', body: `<p>Heat <b>${fmtU('vol', c.v.mash)}</b> to <b>${c.ok ? fmtU('temp', c.strikeC, 0) : '–'}</b> (mash ${fmtU('temp', +b.mash.tempC, 0)}, grain ${fmtU('temp', +b.mash.grainC, 0)}).</p><h3>Mash salts</h3>${saltList('mash')}${now ? `<h3>Acid</h3><p><b>${r(now, 1)} mL</b> ${esc(c.acid.name)} (75 % of ${r(c.planMl, 1)} mL; ${r(c.planMl - now, 1)} mL held back).</p><div class="row"><button data-act="bdAcid" data-ml="${now}">Log ${r(now, 1)} mL added</button></div>` : c.ok && !c.tgtOk ? targetNote(c) : ''}`,
      inputs: bdIn(b, 'strike', 'temp', 'Strike water temperature') + bdIn(b, 'strike', 'acid', 'Acid added', { note: c.acid.name }) },
    { id: 'mashin', title: 'Mash in', body: `<p>Add <b>${fmtU('mass', c.kg)}</b> grain to the strike water while stirring; break up dough balls. Check the temperature after 5 min; target <b>${fmtU('temp', +b.mash.tempC, 0)}</b>. Close the lid.</p>${timer('mash', +b.mash.min || 60, 'Mash')}`, inputs: bdIn(b, 'mashin', 'temp', 'Mash temperature') },
    { id: 'mashph', title: 'Mash pH at 10–15 min', body: `<p>Take a sample, cool it to room temperature (${rangeT([20, 25])}), and read pH. Target <b>${r(c.tgt, 2)}</b>${c.ok ? `, predicted ${r(c.pHs, 2)} with ${r(c.inMashMl, 1)} mL acid in the strike water` : ''}.</p>${trim}`, inputs: bdIn(b, 'mash15', 'pH', 'Mash pH (cooled sample)') + bdIn(b, 'mash15', 'acid', 'Trim acid added (total)', { tag: '-trim', note: c.acid.name + ' (trim)' }) + (again ? bdIn(b, 'mash15', 'pH', 'Mash pH after the trim', { tag: '-trim', note: 'After the trim' }) : '') },
    { id: 'sparge', title: 'Lauter and batch sparge', body: `<ol class="steps"><li>At the end of the mash, vorlauf until clear and drain the first runnings into the kettle.</li><li>Add <b>${fmtU('vol', c.v.sparge)}</b> sparge water at <b>${fmtU('temp', +b.mash.spargeC, 0)}</b> with the sparge salts, stir well, rest 10 min.</li><li>Vorlauf and drain completely.</li></ol><h3>Sparge salts</h3>${saltList('sparge')}${fw.length ? `<h3>First wort hops</h3><ul class="plain">${fw.map(hopRow).join('')}</ul>` : ''}<p class="soft">Target pre-boil: ${fmtU('vol', c.v.preHot)} at ${c.ok ? r(c.grav.pre, 3) : '–'}.</p>${runningsNote(b)}`,
      inputs: bdIn(b, 'sparge', 'pH', 'Last runnings pH (optional)') + bdIn(b, 'sparge', 'sg', 'Last runnings gravity (optional)') + bdIn(b, 'preboil', 'vol', 'Pre-boil volume (hot)') + bdIn(b, 'preboil', 'sg', 'Pre-boil gravity', { ph: c.ok ? r(c.grav.pre, 3) : '' }) },
    { id: 'boil', title: `Boil, ${r(bm, 0)} min`, body: `${timer('boil', bm, 'Boil')}<h3>Hop additions</h3>${ev.length ? `<ul class="plain">${ev.map(x => hopRow(x.h)).join('')}</ul>` : '<p class="soft">No boil hops.</p>'}${xs.length ? `<h3>Other ingredients</h3><ul class="plain">${xs.map(x => `<li><label class="chk"><input type="checkbox" data-act="hopIn" data-key="${esc('extra:' + x.gid)}" ${b.brewday.hopsIn['extra:' + x.gid] ? 'checked' : ''}><span><b>${esc(`${x.qty ?? ''} ${x.unit || ''} ${x.name}`.trim())}</b></span></label></li>`).join('')}</ul><p class="soft">From Recipe. Timing as on each package; no alert sounds for these.</p>` : ''}<p class="soft">Alerts sound at each addition while the app is open; the screen is kept on during timers where supported.</p>`, inputs: '' },
    { id: 'knockout', title: 'Flame out', body: `<p>Measure the hot volume. Target <b>${fmtU('vol', c.v.postHot)}</b>.</p>${wp.length ? `<h3>Whirlpool hops</h3><ul class="plain">${wp.map(hopRow).join('')}</ul>` : ''}`, inputs: bdIn(b, 'knockout', 'vol', 'Post-boil volume (hot)') },
    { id: 'chill', title: 'Chill', body: `<p>Chill to <b>${fmtU('temp', pitchT, 0)}</b>${k.strain?.tempC ? ` (${esc(k.strain.name)}: ${rangeT(k.strain.tempC)})` : ''}. Transfer to the sanitized fermenter.</p>`, inputs: bdIn(b, 'chill', 'temp', 'Wort temperature') },
    { id: 'og', title: 'Original gravity and volume', body: `<p>Target OG <b>${c.ok ? r(c.grav.og, 3) : '–'}</b>, ${fmtU('vol', +b.batchL)} into the fermenter.</p>`, inputs: bdIn(b, 'knockout', 'sg', 'Original gravity', { ph: c.ok ? r(c.grav.og, 3) : '' }) + bdIn(b, 'ferm', 'vol', 'Volume into fermenter') },
    { id: 'o2', title: 'Oxygenate', body: `<p>Typical for ${fmtU('vol', +b.batchL)} of ale wort: pure O₂ through a 0.5 µm stone, about 60 s at 1 L/min; higher gravity or lager wort takes more. Shaking or splashing reaches lower dissolved O₂.</p>`, inputs: bdIn(b, 'chill', 'o2', 'Oxygen time') },
    { id: 'pitch', title: 'Pitch yeast', body: `<p>${esc(yeastSummary(b))}</p>${y.form === 'dry' ? `<p class="soft">${y.dry.method === 'sprinkle' ? 'Sprinkled dry over the wort.' : 'Rehydrated.'} Steps are on the Yeast page.</p>` : k.useStarter ? `<p class="soft">${y.starter.crash ? 'Decant the starter, leaving 100–200 mL, swirl and pitch.' : 'Swirl and pitch the whole starter.'}</p>` : ''}<div class="row"><button class="pri" data-act="pitchNow">Pitched now</button>${y.log.pitchAt ? `<span class="soft">Pitched ${esc(y.log.pitchAt.replace('T', ' '))}</span>` : ''}</div><h3 style="margin-top:16px">Fermentation schedule</h3>${schedTable(k.sched)}${sendRow(b, k.sched)}<p class="soft" style="margin-top:8px"><a href="#yeast">Change on Yeast</a></p>`,
      inputs: `<p class="soft wide">Target pitch temperature: <b>${fmtU('temp', pitchT, 0)}</b></p>` + fld('Pitch temperature (actual)', 'b.yeast.log.pitchC', 'temp', { d: 1 }) },
  ];
}
V.brewday = {
  html() {
    const b = cur(), steps = bdSteps(b), i = Math.max(0, Math.min(steps.length - 1, +b.brewday.step || 0)), st = steps[i];
    return `<div class="bd">
      <div class="head"><div><h1>Brew day</h1><p class="soft" style="margin:6px 0 0"><b>${esc(b.name)}</b> · step ${i + 1} of ${steps.length}</p></div>${b.status !== 'Brew day' && b.status === 'Planning' ? '<button data-act="setStatus" data-s="Brew day">Set status: Brew day</button>' : ''}</div>
      <nav class="pills" aria-label="Steps">${steps.map((x, j) => `<button class="${j === i ? 'on' : ''} ${b.log.some(e => e.id.startsWith('bd-') && x.inputs.includes(e.id)) ? 'done' : ''}" data-act="bdGo" data-i="${j}" title="${esc(x.title)}">${j + 1}</button>`).join('')}</nav>
      <section class="card bdstep"><h2>${esc(st.title)}</h2>${st.body}${st.inputs ? `<div class="fields" style="margin-top:14px">${st.inputs}</div>` : ''}</section>
      <div class="row bdnav">${i > 0 ? `<button data-act="bdGo" data-i="${i - 1}">← Back</button>` : ''}${i < steps.length - 1 ? `<button class="pri" data-act="bdGo" data-i="${i + 1}">Next: ${esc(steps[i + 1].title)} →</button>` : `<button class="pri" data-act="bdFinish">Finish brew day → Fermentation</button>`}</div>
    </div>`;
  }
};

// ----- Fermentation schedule and fridge link -----
// Edited on Yeast only; Brew day and Fermentation show the same table and Send button. Stage names match the Home Assistant card.
const schedT = c => us() ? +(Math.round(toD('temp', c) * 2) / 2).toFixed(1) : +r(c, 1); // to 0.5 °F, as sent to the fridge
const sameT = (a, c) => Math.abs(a - c) < 0.05;
// Chart of the schedule: target beer temperature against time. Ramps are to scale. The two holds end on readings, so
// their length is unknown: they are drawn dashed, at a fixed width, over a break in the time axis. The temperature
// axis fits pitch, hold and rest; the much colder crash sits below a break in that axis.
function schedChart(x) {
  if (Y.scheduleErrors(x).length) return '';
  const W = Math.round(Math.max(300, Math.min(680, innerWidth - (innerWidth > 800 ? 340 : 84)))), L = 34, R = 8, top = 24, low = 156, bot = 212, wide = W > 480;
  const h1 = sameT(x.pitchC, x.holdC) ? 0 : +x.rampH, h2 = sameT(x.riseC, 0) ? 0 : +x.restH;
  const hold1 = wide ? 120 : 74, hold2 = wide ? 130 : 92, cr = wide ? 70 : 44, k = h1 + h2 ? (W - L - R - hold1 - hold2 - cr) / (h1 + h2) : 0;
  const xs = [L]; for (const w of [h1 * k, hold1, h2 * k, hold2, cr]) xs.push(xs.at(-1) + w);
  const P = schedT(x.pitchC), H = schedT(x.holdC), D = schedT(x.restC), K = schedT(x.crashC), u = unitOf('temp');
  const min = Math.min(P, H, D), max = Math.max(P, H, D), q = [1, 2, 5, 10, 20].find(s => (max - min) / s <= 4) || 50;
  const lo = Math.floor(min / q) * q, hi = Math.max(lo + q, Math.ceil(max / q) * q), cut = K < lo, yK = bot - 12, y = t => low - (t - lo) / (hi - lo) * (low - top), f = n => n.toFixed(1);
  const line = (a, t, b, t2, cls = '') => `<line class="ln ${cls}" x1="${f(a)}" y1="${f(y(t))}" x2="${f(b)}" y2="${f(y(t2))}"/>`;
  const text = (a, b, t, cls = '', anchor = 'middle') => `<text class="${cls}" x="${f(a)}" y="${f(b)}" text-anchor="${anchor}">${t}</text>`;
  const lines = (a, ts) => ts.map((t, i) => text(a, bot + 38 + i * 17, t)).join('');
  const mid = i => (xs[i] + xs[i + 1]) / 2, brk = a => `<path class="bk" d="M${f(a - 5)} ${bot + 6}l5 -12M${f(a + 1)} ${bot + 6}l5 -12"/>`;
  const name = (i, t) => text(mid(i), bot + 20, t, 'v');
  const ybrk = a => `<path class="gap" d="M${f(a - 7)} 176l14 -6"/><path class="bk" d="M${f(a - 7)} 173l14 -6M${f(a - 7)} 179l14 -6"/>`;
  const ticks = []; for (let t = lo; t <= hi; t += q) ticks.push(t);
  const sg = x.restSG != null ? r(x.restSG, 3) : '', bx = x.restBrix ? `${r(x.restBrix, 1)} °Bx` : '', until = sg || bx ? ['until', sg || bx, sg && bx ? 'or ' + bx : ''] : ['until last', 'third of', 'fermentation'];
  const say = `Target beer temperature: ${P} ${u}, ${h1 ? `to ${H} ${u} over ${r(h1, 0)} h, ` : ''}hold ${until.filter(Boolean).join(' ')}, ${h2 ? `to ${D} ${u} over ${r(h2, 0)} h, ` : ''}hold until 3 equal readings and a diacetyl test, then ${K} ${u}.`;
  return `<figure class="sched"><figcaption>Target beer temperature [${u}] against time</figcaption>
    <svg viewBox="0 0 ${W} 292" style="max-width:${W}px" role="img" aria-label="${esc(say)}">
    ${ticks.map(t => `<line class="gr" x1="${L}" x2="${W - R}" y1="${f(y(t))}" y2="${f(y(t))}"/>${text(L - 6, y(t) + 5, t, '', 'end')}`).join('')}
    <line class="ax" x1="${L}" x2="${L}" y1="${top}" y2="${bot}"/><line class="ax" x1="${L}" x2="${W - R}" y1="${bot}" y2="${bot}"/>${[...new Set(xs.slice(0, 5).map(f))].map(a => `<line class="ax" x1="${a}" x2="${a}" y1="${bot}" y2="${bot + 5}"/>`).join('')}
    ${h1 ? line(xs[0], P, xs[1], H) + name(0, 'Ramp') + text(mid(0), bot + 38, r(h1, 0) + ' h') : ''}${line(xs[1], H, xs[2], H, 'hd')}${brk(mid(1))}
    ${h2 ? line(xs[2], H, xs[3], D) + name(2, 'Ramp') + text(mid(2), bot + 38, r(h2, 0) + ' h') : ''}${line(xs[3], D, xs[4], D, 'hd')}${brk(mid(3))}
    ${cut ? `<line class="ln" x1="${f(xs[4])}" x2="${f(xs[4])}" y1="${f(y(D))}" y2="${yK}"/><line class="ln" x1="${f(xs[4])}" x2="${f(xs[5])}" y1="${yK}" y2="${yK}"/>${ybrk(L)}${ybrk(xs[4])}` : line(xs[4], D, xs[4], K) + line(xs[4], K, xs[5], K)}
    ${text(xs[0] + (P <= H ? 12 : 4), y(P) + (P <= H ? 17 : -9), `Pitch ${P}`, 'v', 'start')}${text(mid(1), y(H) - 9, H, 'v')}${text(mid(3), y(D) - 9, D, 'v')}${text(mid(4) + (cut ? 3 : 0), (cut ? yK : y(K)) - 9, `${K} ${u}`, 'v')}
    ${lines(mid(1), until)}${lines(mid(3), ['until 3 equal', 'readings +', 'diacetyl test'])}${name(1, 'Ferment')}${name(3, 'Rest')}${name(4, 'Crash')}</svg>
    <p class="soft">Ramps to scale. Dashed: hold that ends on a reading, so its length is not known.${cut ? ' The crash is below a break in the temperature axis.' : ''} Plan only, no live fridge data.</p></figure>`;
}
function schedTable(x) {
  const tv = schedT, T = c => `<b class="nw">${tv(c)} ${unitOf('temp')}</b>`, same = sameT, H = h => `${r(h, 0)} h`;
  const start = [x.restSG != null ? `gravity ${r(x.restSG, 3)}` : '', x.restBrix ? `${r(x.restBrix, 1)} °Bx on the refractometer` : ''].filter(Boolean).join(' or ');
  return `<div class="scroll"><table><thead><tr><th>Stage</th><th>Beer temperature</th><th>Starts</th></tr></thead><tbody>
    <tr><td>Ferment</td><td>${same(x.pitchC, x.holdC) ? `hold ${T(x.holdC)}` : `${T(x.pitchC)} to ${T(x.holdC)} over ${H(x.rampH)}, then hold`}</td><td>at pitch</td></tr>
    <tr><td>Warm up (diacetyl rest)</td><td>${same(x.riseC, 0) ? `hold ${T(x.holdC)}` : `${T(x.holdC)} to ${T(x.restC)} over ${H(x.restH)}, then hold`}</td><td>${start ? 'at ' + start : 'in the last third of fermentation'}</td></tr>
    <tr><td>Cold crash</td><td>${T(x.crashC)}</td><td>after the same reading 3 days in a row and a clean diacetyl test</td></tr></tbody></table></div>`;
}
// The link is the document 'fridge': { home, away, id }, synced to the private Drive folder and left out of the
// exported backup. Which address to use is a choice of this device; with only one address saved, that one is used.
const FRIDGE_AT = { home: 'home address', away: 'Tailscale address' };
function fridgeLink() {
  const d = Store.get('fridge'); if (!d?.id) return null;
  const pick = Store.getLocal('fridgeAt', 'home'), at = d[pick] ? pick : d.home ? 'home' : 'away';
  return d[at] ? { base: d[at], id: d.id, at } : null;
}
// Up to 1.20 the link was kept on the device only. It moves into the document with an old date, so that a link
// already in Drive wins. Tailscale addresses are 100.64.0.0/10 or end in .ts.net.
function moveOldFridgeLink() {
  const o = Store.getLocal('fridge', null); if (!o?.id) return;
  if (!Store.get('fridge')) {
    const h = new URL(o.base).hostname, m = h.match(/^100\.(\d+)\./), at = h.endsWith('.ts.net') || (m && +m[1] >= 64 && +m[1] <= 127) ? 'away' : 'home';
    Store.put('fridge', { home: '', away: '', id: o.id, [at]: o.base }, '2000-01-01T00:00:00.000Z'); Store.setLocal('fridgeAt', at);
  }
  Store.setLocal('fridge', null);
}
const sentKey = x => new URLSearchParams(Y.fridgeParams(x)).toString();
function sendRow(b, x) {
  if (!fridgeLink()) return '<div class="row" style="margin-top:12px"><button disabled>Send to fridge</button><a href="#settings">Set up fridge link</a></div>';
  const at = b.ferm.sent?.at ? fmtDT(new Date(b.ferm.sent.at)) : '';
  const note = !at ? '' : b.ferm.sent.key === sentKey(x) ? `Last sent ${at}.` : `Changed since the last send on ${at}.`;
  return `<div class="row" style="margin-top:12px"><button data-act="sendFridge">Send to fridge</button>${note ? `<span class="soft">${esc(note)}</span>` : ''}</div>
    <p class="soft" style="margin-top:8px">Fills the number boxes in Home Assistant. The stage stays as it is and is picked there. A phone notification lists what arrived. Uses the ${FRIDGE_AT[fridgeLink().at]} (<a href="#settings">Settings</a>).</p>`;
}
// A plain link opened in a new tab: a page served over https may open an http address, but not fetch from it.
// "sent" lets Home Assistant ignore an old link when the browser reloads the tab later.
ACT.sendFridge = (t, b) => {
  const bad = Y.scheduleErrors(yeastCalc(b).sched);
  if (!fridgeLink()) return go('settings');
  if (bad.length) return toast(`Not sent. Check on Yeast: ${bad.join(', ')}.`);
  ask(`Replace the fridge’s numbers with “${b.name}”? The stage is not changed.`, 'Send', () => sendFridge(b));
};
// Question before an action that replaces something outside the app. The action runs inside the click on the
// button, so the browser still lets it open a tab. Cancel has the focus; Esc cancels.
function ask(msg, yes, fn) {
  const d = document.createElement('dialog');
  d.className = 'ask'; d.innerHTML = `<p>${esc(msg)}</p><div class="row"><button class="no" autofocus>Cancel</button><button class="pri yes">${esc(yes)}</button></div>`;
  d.querySelector('.no').onclick = () => d.close();
  d.querySelector('.yes').onclick = () => { d.close(); fn(); };
  d.onclose = () => d.remove();
  document.body.append(d); d.showModal();
}
function sendFridge(b) {
  const l = fridgeLink(), x = yeastCalc(b).sched;
  const a = document.createElement('a');
  a.href = `${l.base}/api/webhook/${l.id}?${new URLSearchParams({ ...Y.fridgeParams(x), name: b.name.slice(0, 60), sent: Math.floor(Date.now() / 1000) })}`;
  a.target = '_blank'; a.rel = 'noopener noreferrer';
  a.click();
  b.ferm.sent = { at: new Date().toISOString(), key: sentKey(x) };
  save('batches/' + b.id); render();
  toast('Fridge link opened. The phone notification confirms the numbers.');
}
ACT.saveFridge = () => {
  const d = { id: $('#haHook').value.trim() };
  for (const k of ['home', 'away']) {
    const v = $('#ha-' + k).value.trim(); d[k] = '';
    if (!v) continue;
    try { const u = new URL(/^[a-z]+:\/\//i.test(v) ? v : 'http://' + v); if (!/^https?:$/.test(u.protocol)) throw 0; d[k] = u.origin; } catch (e) { return toast(`The ${FRIDGE_AT[k]} is not a web address.`); }
  }
  if (!d.home && !d.away) return toast('One address is needed: home or Tailscale.');
  if (!/^[\w-]{16,}$/.test(d.id)) return toast('The webhook ID has at least 16 letters, digits, - or _.');
  Store.put('fridge', d); render(); scheduleSync(500);
  toast(Store.getLocal('linked', false) ? 'Fridge link saved.' : 'Fridge link saved on this device. It reaches Drive once Google Drive is connected.');
};
ACT.fridgeAt = t => { Store.setLocal('fridgeAt', t.dataset.at); render(); };
ACT.clearFridge = () => {
  const old = Store.get('fridge'), m = Store.remove('fridge', UNDO_MS + 2000); render(); setTimeout(() => scheduleSync(0), UNDO_MS + 2500);
  toast('Fridge link removed', () => { Store.restore('fridge', old, m); render(); scheduleSync(); });
};

// ----- Fermentation and packaging -----
// Records what is in the boxes; only the gravity can be the final gravity. The note goes with the first value.
function fermLog(b, stage) {
  const v = id => parseFloat($(id)?.value), sg = v('#fg-sg'), bx = v('#fg-bx'), tc = v('#fg-t'), final = stage === 'final';
  if (final ? !isFinite(sg) : ![sg, bx, tc].some(isFinite)) { $('#fg-sg')?.focus(); return; }
  if (isFinite(bx) && !(bx >= 0 && bx <= 40)) { $('#fg-bx').focus(); return toast('Brix is between 0 and 40.'); }
  let note = $('#fg-n')?.value || ''; const t = localDT();
  for (const [st, qty, value] of [[stage, 'sg', sg], ['fermcheck', 'brix', bx], ['fermcheck', 'temp', isFinite(tc) ? fromD('temp', tc) : NaN]])
    if (isFinite(value)) { b.log.push({ id: uid(), t, stage: st, qty, value, sampleC: '', note }); note = ''; }
  save('batches/' + b.id); render(); toast(final ? 'Final gravity recorded' : 'Reading recorded');
}
const BRIX_MARK = { rest: 'rest value reached', same: `same ${Y.BRIX_DAYS} days in a row` };
V.ferment = {
  html() {
    const b = cur(), y = b.yeast, k = yeastCalc(b);
    const ent = b.log.filter(e => ['fermcheck', 'final', 'ferm'].includes(e.stage)).sort((a, c) => (a.t || '').localeCompare(c.t || ''));
    const marks = Y.brixMarks(ent.filter(e => e.stage === 'fermcheck' && e.qty === 'brix'), k.sched.restBrix);
    return `<div class="head"><div><h1>Fermentation</h1><p class="soft" style="margin:6px 0 0"><b>${esc(b.name)}</b> · Schedule, yeast log, gravity readings and packaging.</p></div>
      <div class="row">${['Fermenting', 'Conditioning', 'On tap'].map(x => `<button class="${b.status === x ? 'sel' : ''}" aria-pressed="${b.status === x}" data-act="setStatus" data-s="${x}">${x}</button>`).join('')}</div></div>
    <section class="card" style="margin-bottom:18px"><h2>Fermentation schedule</h2>${schedTable(k.sched)}${schedChart(k.sched)}${sendRow(b, k.sched)}<p class="soft" style="margin-top:8px"><a href="#yeast">Change on Yeast</a></p></section>
    <div class="g2">
      <section class="card"><h2>Yeast log</h2><div class="fields">
        <p style="grid-column:1/-1">Pitch: target <b>${fmtU('temp', k.t.pitch, 0)}</b>, actual <b>${y.log.pitchC !== '' && y.log.pitchC != null ? esc(fmtU('temp', y.log.pitchC, 1)) : '–'}</b> <span class="soft">(entered on Brew day)</span></p>
        <label>Pitched at${dtIn('b.yeast.log.pitchAt', 'datetime-local')}</label><label>First visible activity${dtIn('b.yeast.log.activeAt', 'datetime-local')}</label>
        <label class="wide">Notes<input type="text" data-k="b.yeast.log.notes" data-kind="text" id="f-b-yeast-log-notes" value="${esc(y.log.notes)}" placeholder="Krausen height, blow-off, off-flavors, harvest"></label>
      </div><div class="kpis" id="ylog" style="margin-top:14px"></div><p class="soft" style="margin-top:8px">OG from the brew-day step; FG from the readings.</p></section>
      <section class="card"><h2>Readings</h2><div class="fields">
        <label>Gravity<input type="number" inputmode="decimal" step="0.001" id="fg-sg" placeholder="1.0xx"></label>
        <label>Brix<span class="unit"><input type="number" inputmode="decimal" step="0.1" min="0" max="40" id="fg-bx"><span>°Bx</span></span></label>
        <label>Temperature<span class="unit"><input type="number" inputmode="decimal" step="any" id="fg-t"><span>${unitOf('temp')}</span></span></label>
        <label class="wide">Note<input type="text" id="fg-n" placeholder="Optional"></label></div>
        <div class="row" style="margin-top:10px"><button class="pri" data-act="fermAdd">Record reading</button><button data-act="fermFinal">Record as final gravity</button></div>
        <p class="soft" style="margin-top:8px">Brix: refractometer value as read, not corrected for alcohol. Final gravity: hydrometer.</p>
        ${ent.length ? `<div class="scroll" style="margin-top:12px"><table class="pm"><thead><tr><th>Time</th><th>Reading</th><th></th></tr></thead><tbody>${ent.map(e => `<tr><td class="num nw">${esc((e.t || '').replace('T', ' '))}</td><td class="txt"><span class="nw">${esc(fmtLog(e))}</span>${e.stage === 'final' ? ' <b>Final</b>' : e.stage === 'ferm' ? ` <span class="soft">${esc(stageName(e.stage))}</span>` : ''}${(marks[e.id] || []).map(m => ` <span class="tag nw">${BRIX_MARK[m]}</span>`).join('')}${e.note ? ` <span class="soft">${esc(e.note)}</span>` : ''}</td><td><button class="x" data-act="delLog" data-id="${esc(e.id)}" aria-label="Delete entry">×</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="soft" style="margin-top:10px">No readings yet.</p>'}
      </section>
    </div>
    <section class="card" style="margin-top:18px"><h2>Packaging</h2><div class="fields">
      <label>Date${dtIn('b.pack.date', 'date')}</label><label>Method${inp('b.pack.method', 'text')}</label>${fld('Volume packaged', 'b.pack.volL', 'vol')}${fld('Carbonation', 'b.pack.co2', 'num', { d: 1, u: 'vol CO₂' })}
      <label class="wide">Notes<input type="text" data-k="b.pack.notes" data-kind="text" id="f-b-pack-notes" value="${esc(b.pack.notes)}" placeholder="Priming, pressure and temperature, clarity"></label></div></section>`;
  },
  out() {
    const b = cur(), k = yeastCalc(b), lg = $('#ylog'); if (!lg) return;
    const kp = (lab, v, cls = '') => `<div class="kpi"><b class="num ${cls}">${v}</b><span>${lab}</span></div>`;
    lg.innerHTML = kp('Lag time', k.lagH != null ? r(k.lagH, 1) + ' h' : '–') + kp('OG (measured)', k.ogMeas ? r(k.ogMeas, 3) : '–') + kp('FG', k.fg ? r(k.fg, 3) : '–')
      + kp('Apparent attenuation', isFinite(k.aa) ? r(k.aa, 0) + ' %' : '–', isFinite(k.aa) && k.strain?.att ? (k.aa >= k.strain.att[0] - 2 && k.aa <= k.strain.att[1] + 2 ? 'good' : 'bad') : '');
  }
};

// ----- Malt substitutes (grains.js) -----
const G = window.Grains;
const SUBS_RULE = `Substitutes share the malt type and have a mean sheet color within ±${r(G.BAND * 100, 0)} % of the malt being replaced, at least ±${G.BAND_MIN} °L (app setting). Δ is the mean sheet color minus that of the malt being replaced.`;
const lov = x => r(x, x < 10 ? 1 : 0);
const sheetL = p => p.lo == null ? `≤ ${lov(p.hi)}` : p.hi == null ? `≥ ${lov(p.lo)}` : p.lo === p.hi ? lov(p.lo) : `${lov(p.lo)}–${lov(p.hi)}`;
const diffL = d => { const t = lov(Math.abs(d)); return +t === 0 ? '0' : (d < 0 ? '−' : '+') + t; };
const extract = p => (p.typical ? '' : '≥ ') + r(p.ext, p.ext % 1 ? 1 : 0);
const subsTable = ps => `<div class="scroll"><table><thead><tr><th>Product</th>${ps[0]?.dL == null ? '' : '<th class="n" title="Sheet color minus recipe malt color">Δ [°L]</th>'}<th class="n">Color [°L]</th><th class="n">Extract [%]</th></tr></thead><tbody>
  ${ps.map(p => `<tr><td><a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.maker)} ${esc(p.name)}</a></td>${p.dL == null ? '' : `<td class="n nw">${diffL(p.dL)}</td>`}<td class="n nw">${sheetL(p)}</td><td class="n nw">${p.ext == null ? '–' : extract(p)}</td></tr>`).join('')}
  </tbody></table></div>`;
const ownNote = g => S.malts.find(m => m.id === g.maltId)?.subs || '';
// Lookup in the Malt library: one product in, the closest product of each other maltster out.
let subPick = null; // entry of G.LIST; kept until the app closes
const prodName = p => `${p.maker} ${p.name}`;
PICKERS.subQ = {
  text: () => subPick ? prodName(subPick) : '',
  rows(q) {
    const hits = G.search(q);
    return {
      html: hits.map(p => pickRow('subQ', G.LIST.indexOf(p), p === subPick, `<b>${esc(prodName(p))}</b><span>${sheetL(p)} °L · ${esc(G.TYPES[p.type])}</span>`)).join('') || '<li class="none" role="presentation">No product in the cross-reference matches.</li>',
      start: q ? 0 : hits.indexOf(subPick),
    };
  },
  pick(i) { subPick = G.LIST[+i]; $('#subQ').value = this.text(); $('#subOut').innerHTML = subResult(); },
};
function subResult() {
  const p = subPick; if (!p) return '';
  const ps = G.substitutesOf(p);
  return `<p class="soft" style="margin-top:10px">${esc(G.TYPES[p.type])} · ${sheetL(p)} °L${p.ext == null ? '' : ` · extract ${extract(p)} %`}</p>
    ${ps.length ? subsTable(ps) : '<p class="soft">No product of this type from another maltster is within the color band.</p>'}`;
}
function subsBlock(g) {
  const ps = G.subsFor(g), note = ownNote(g);
  const noteHtml = note ? `<p class="soft">Note: ${esc(note)}</p>` : '';
  if (!ps.length) return `<p class="soft">No substitute in the cross-reference.</p>${noteHtml}`;
  return `<details><summary>Substitutes (${ps.length})</summary>${subsTable(ps)}${noteHtml}</details>`;
}
// One line for the shopping list: the closest product of each maltster, color difference in brackets.
function subsLine(g) {
  const ps = G.nearest(g), note = ownNote(g);
  return [ps.length ? `Substitutes: ${ps.map(p => `${p.maker} ${p.name} (${diffL(p.dL)}\u00a0°L)`).join(', ')}` : '', note ? `Note: ${note}` : ''].filter(Boolean).join('. ');
}

// ----- Shopping list -----
// Built from the recipe and the water plan each time; nothing is stock-tracked.
const ceilTo = (x, step) => Math.ceil(x / step - 1e-9) * step;
function shopItems(b) {
  const c = calc(b), groups = [];
  const grains = {};
  for (const g of b.grains) { const k = g.maltId || g.name; grains[k] ??= { name: g.name, kg: 0, subs: subsLine(g), subsN: G.nearest(g).length }; grains[k].kg += +g.kg || 0; }
  const gl = Object.entries(grains).filter(([, g]) => g.kg > 0).map(([k, g]) => ({
    key: 'grain:' + k, name: g.name, amount: fmtU('mass', g.kg), subs: g.subs, subsN: g.subsN,
    note: us() ? `buy ${r(ceilTo(g.kg * LB, 0.25), 2)} lb` : `buy ${r(ceilTo(g.kg, 0.1), 1)} kg`,
  }));
  if (gl.length) groups.push({ title: 'Grain', items: gl });
  const hops = {};
  for (const h of b.hops) { if (!h.name && !h.g) continue; const k = `${(h.name || 'Hop').trim()}|${h.alpha || ''}`; hops[k] ??= { name: h.name || 'Hop', alpha: h.alpha, g: 0 }; hops[k].g += +h.g || 0; }
  const hl = Object.entries(hops).map(([k, h]) => ({ key: 'hop:' + k, name: h.name + (h.alpha ? ` (${r(h.alpha, 1)}% α)` : ''), amount: `${r(h.g, 0)} g`, note: `${r(h.g / 28.3495, 2)} oz` }));
  if (hl.length) groups.push({ title: 'Hops', items: hl });
  const y = b.yeast || {}, yl = [];
  const yc = yeastCalc(b);
  if (yName(y) && y.form === 'dry') yl.push({ key: 'yeast', name: y.name, amount: `${yc.dry.n} × ${r(+y.dry.sachetG, 1)} g sachet${yc.dry.n > 1 ? 's' : ''}`, note: `${r(yc.dry.gPerHL, 0)} g/hL` });
  else if (yName(y) && y.form === 'liquid') yl.push({ key: 'yeast', name: y.name, amount: `${r(+y.packs || 1, 0)} pack${(+y.packs || 1) > 1 ? 's' : ''}`, note: 'Keep cold; check the date on the pack' });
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
    return `<div class="head"><div><h1>Shopping list</h1><p class="soft" style="margin:6px 0 0"><b>${esc(b.name)}</b> · Derived from the recipe and the water plan. Items already in stock can be ticked off.</p></div>
      <div class="row noprint"><button data-act="copyShop">Copy as text</button><button data-act="printShop">Print</button></div></div>
      <div id="shopOut"></div>`;
  },
  out() {
    const b = cur(), el = $('#shopOut'); if (!el) return;
    const groups = shopItems(b);
    if (!groups.length) { el.innerHTML = `<div class="empty">${glass(6)}<h2>Empty list</h2><p class="soft">Add malts, hops and yeast on the Recipe page.</p><a href="#recipe">Go to Recipe</a></div>`; return; }
    const left = groups.reduce((a, g) => a + g.items.filter(it => !b.shop.have[it.key]).length, 0);
    keepFolds(el, () => { el.innerHTML = `<p class="soft noprint">${left ? `${left} item${left > 1 ? 's' : ''} to buy` : 'All items in stock.'}</p><div class="grid">${groups.map(g => `<section class="card shop"><h2>${esc(g.title)}</h2><ul>
      ${g.items.map(it => `<li class="${b.shop.have[it.key] ? 'got' : ''}"><label><input type="checkbox" data-act="have" data-key="${esc(it.key)}" ${b.shop.have[it.key] ? 'checked' : ''}><span><b>${esc(it.name)}</b><span class="soft">${esc(it.note)}</span></span><span class="num amt">${esc(it.amount)}</span></label>${it.subs ? `<details class="noprint"><summary>${it.subsN ? `Substitutes (${it.subsN})` : 'Note'}</summary><p class="soft">${esc(it.subs)}</p></details>` : ''}</li>`).join('')}
      </ul></section>`).join('')}</div>`; });
  }
};

// ----- Data safety and installation -----
async function checkPersist(ask) {
  // Chromium grants silently; Firefox would show a permission prompt, so it is not asked there.
  try { if (navigator.storage?.persisted) { persisted = await navigator.storage.persisted(); if (!persisted && ask) persisted = await navigator.storage.persist(); } } catch (e) { }
}
const safetyLevel = () => Safety.level(ENV, { linked: !!Store.getLocal('linked', false), syncState: Drive.status.state, hasClient: !!Drive.clientId() });
function riskBanner() {
  if (!ENV.risk || riskHidden || Store.getLocal('linked', false) || view === 'settings') return '';
  return `<div class="riskbar noprint" role="note"><div><b>Data in this browser may be erased.</b> ${ENV.browser === 'focus' ? 'Firefox Focus erases site data when it closes.' : 'Firefox can delete site data when it closes, depending on its settings.'} A Google Drive connection keeps a copy of every batch.</div>
    <div class="row">${Drive.clientId() ? '<button class="pri" data-act="connect">Connect Google Drive</button>' : ''}<button class="ghost" data-act="hideRisk" aria-label="Dismiss notice">Dismiss</button></div></div>`;
}
function dataCard() {
  const lv = safetyLevel(), id = Drive.clientId(), linked = Store.getLocal('linked', false), st = Drive.status;
  const btn = { connect: 'Connect Google Drive', signin: 'Sign in to Google Drive', retry: 'Retry sync' }[lv.next];
  return `<section class="card" id="safetyCard"><h2>Data and sync</h2>
    <p class="status ${lv.id}">${cloudIcon()}<b>${esc(lv.label)}</b></p>
    <p class="soft">${esc(lv.detail)}${linked && st.last ? ` Last sync ${esc(new Date(st.last).toLocaleString())}.` : ''}${linked && Store.getLocal('account', null)?.emailAddress ? ` Google account: ${esc(Store.getLocal('account').emailAddress)}.` : ''}</p>
    ${!id ? '<p>Drive sync is not configured in this build (googleClientId in config.js).</p>' : ''}
    <div class="row">${btn ? `<button class="pri" data-act="connect">${btn}</button>` : linked ? '<button data-act="syncNow">Sync now</button>' : ''}${linked ? '<button class="ghost" data-act="disconnect">Disconnect</button>' : ''}</div>
    <p class="soft" style="margin-top:10px">Drive copy: plain JSON and CSV files in the Brew lab folder; the app can see only files it created. Disconnect also revokes Google access, for all devices; it can be checked in the Google Account under <a href="https://myaccount.google.com/connections" target="_blank" rel="noopener">Third-party connections</a>.</p>
    ${ENV.standalone ? '' : `<details id="installSteps"><summary>Install steps for this browser</summary>
      <ol class="steps">${Safety.installSteps(ENV).map(x => `<li>${esc(x)}</li>`).join('')}</ol>
      <div class="row" style="margin-top:8px"><button data-act="copyUrl">Copy app address</button><span class="soft num">${esc(APP_URL)}</span></div></details>`}
  </section>`;
}

// ----- Welcome (first visit) -----
// In a browser tab: one install action for this browser. In the installed app with nothing on the
// device: one Connect Google Drive action. "Continue in browser" / "Start without Drive" last for the session.
const sess = { get: k => { try { return sessionStorage.getItem('brewlab:' + k); } catch (e) { return null; } }, set: k => { try { sessionStorage.setItem('brewlab:' + k, '1'); } catch (e) { } } };
function welcomeMode() {
  if (ENV.standalone) return !Store.getLocal('linked', false) && !Object.keys(S.batches || {}).length && Drive.clientId() && !sess.get('skipDrive') ? 'drive' : null;
  if (sess.get('browser')) return null;
  return installedNow ? 'installed' : 'install';
}
const SHARE_ICON = '<svg viewBox="0 0 24 24" class="ico" aria-label="Share"><path d="M12 3v12M8 7l4-4 4 4M6 11H5v10h14V11h-1" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
function welcome() {
  const el = $('#welcome'); if (!el) return;
  const mode = welcomeMode();
  document.body.classList.toggle('welcoming', !!mode);
  if (!mode) { el.hidden = true; el.innerHTML = ''; return; }
  const steps = Safety.installSteps(ENV), list = a => `<ol class="steps">${a.map(x => `<li>${x}</li>`).join('')}</ol>`;
  // Statements for a first-time visitor; each must stay true of the code and of privacy.html.
  const about = '<p>All-grain brewing calculator and brew log: recipe, water chemistry, yeast, brew day and fermentation.</p>',
    data = '<p class="soft"><b>Data:</b> brewing records are saved on this device, and in the user’s own Google Drive if connected. No ads or tracking. <a href="../privacy.html">Privacy policy</a></p>',
    installs = '<p class="soft"><b>Installing</b> adds a Brew lab icon that opens this web app in its own window, also offline. It requests no permissions; notifications are asked for later, when a brew day timer is first started, and can be declined.</p>';
  let body = '';
  if (mode === 'drive') body = `<p>Batches saved to Google Drive on other devices come back here; new batches are saved to Drive as well.</p>
    <button class="pri big" data-act="connect">Connect Google Drive</button>
    <button class="link" data-act="skipDrive">Start without Drive</button>`;
  else if (mode === 'installed') body = `<p><b>Brew lab is installed.</b> It opens from its icon on the home screen, desktop or app list.</p>
    <button class="link" data-act="continueBrowser">Continue in browser</button>`;
  else {
    const copy = `<button data-act="copyUrl">Copy app address</button>`;
    if (ENV.install === 'prompt') body = `${about}${installs}${data}
      <button class="pri big" data-act="install">Install Brew lab</button>
      ${installHelp ? `<div class="help"><p class="soft">The browser did not offer installation. If Brew lab is already installed, it opens from its icon. Otherwise:</p>${list(steps.map(esc))}</div>` : ''}`;
    else if (ENV.install === 'ios') body = `${about}${installs}${data}
      ${list([`Tap the Share button ${SHARE_ICON} in the Safari toolbar.`, 'Choose <b>Add to Home Screen</b>, then <b>Add</b>.'])}`;
    else body = `${about}${data}<p>${esc(steps[0])}</p>${steps[1] ? `<p>${esc(steps[1])}</p>` : ''}<p class="soft">Installation works in Chrome or Edge on Android, Windows and Mac, and in Safari on iPhone and iPad.</p>${copy}`;
    body += `<button class="link" data-act="continueBrowser">Continue in browser</button>`;
  }
  el.innerHTML = `<div class="wcard" role="dialog" aria-modal="true" aria-labelledby="wtitle">
    <svg viewBox="0 0 34 44" class="wpint" aria-hidden="true"><path d="M4 6h26l-3 34a3 3 0 0 1-3 3H10a3 3 0 0 1-3-3z" fill="#b04b00"/><path d="M3 4c3-3 7-1 9-2s6-2 8 0 6-1 9 1 2 5 1 6H4C2 8 1 6 3 4z" fill="#f6e7d8"/></svg>
    <h1 id="wtitle">Brew lab</h1>${body}</div>`;
  el.hidden = false;
}

// ----- Settings -----
V.settings = {
  html() {
    return `<div class="head"><div><h1>Settings</h1><p class="soft" style="margin:6px 0 0">Data, sync, backup and units.</p></div>${unitsBtn()}</div>
    <div class="grid">
      ${dataCard()}
      <section class="card"><h2>Backup</h2>
        <p>Full export (equipment, malt library, all batches and notebooks) as one JSON file, and restore from such a file.</p>
        <div class="row"><button data-act="exportAll">Export backup</button><button data-act="importAll">Restore from a backup</button><input type="file" id="importFile" accept="application/json,.json" hidden></div>
        <p class="soft" style="margin-top:10px">Restore replaces documents with the same key and keeps all others.</p>
      </section>
      <section class="card"><h2>Fridge link</h2>
        ${(() => {
          const d = Store.get('fridge') || {}, l = fridgeLink();
          const addr = (k, label, ph) => `<label class="wide">${label}<input type="text" inputmode="url" id="ha-${k}" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(d[k] || '')}" placeholder="${ph}"></label>`;
          return `<p>Lets Send to fridge load the fermentation schedule into Home Assistant. ${l ? '<b class="good">Set up.</b>' : 'Not set up.'}</p>
        <p class="soft">Optional; the rest of the app works without it. Needs, set up once:</p>
        <ul class="soft"><li>The fridge controller, an ESP32 running ESPHome, connected to Home Assistant: <a href="https://github.com/dkuncick/brew-lab/tree/main/firmware/fridge-controller#readme">wiring, print files and firmware</a></li><li>Home Assistant, controlling the fermentation fridge</li><li>Number boxes (helpers) for the schedule values and a receiving automation with a webhook, which fills them: <a href="https://github.com/dkuncick/brew-lab/tree/main/firmware/fridge-controller#home-assistant">download and setup steps</a></li><li>The Home Assistant phone app, for the notification that lists what arrived</li></ul>
        <div class="fields">${addr('home', 'Home address (on the home network)', 'http://192.168.…')}${addr('away', 'Tailscale address (home and away, needs Tailscale on the device)', 'http://100.…')}
        <label class="wide">Webhook ID (from the receiving automation)<input type="text" id="haHook" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(d.id || '')}"></label></div>
        <div class="row" style="margin-top:10px"><button data-act="saveFridge">Save link</button>${d.id ? '<button class="ghost" data-act="clearFridge">Remove link</button>' : ''}</div>
        ${l ? `<h3 style="margin-top:16px">Address used on this device</h3><div class="row" role="group" aria-label="Address used on this device">${Object.keys(FRIDGE_AT).map(k => `<button data-act="fridgeAt" data-at="${k}" class="${l.at === k ? 'sel' : ''}" aria-pressed="${l.at === k}" ${d[k] ? '' : 'disabled'}>${k === 'home' ? 'Home' : 'Tailscale'}</button>`).join('')}</div>` : ''}
        <p class="soft" style="margin-top:10px">Addresses and webhook ID sync through Google Drive and are left out of the backup file. The choice of address stays on this device; the default is home.</p>`;
        })()}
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
    if (all?.app !== 'brew-lab' || !all.docs || typeof all.docs !== 'object' || Array.isArray(all.docs)) throw new Error('bad');
    let n = 0; const bad = [];
    for (const [k, v] of Object.entries(all.docs)) if (/^(equipment|malts|settings|batch:[\w-]+)$/.test(k)) { if (recordFault(k, v)) bad.push(recordName(k, v)); else { Store.put(k, v); n++; } }
    readAll(); render(); scheduleSync(500);
    toast(`Restored ${n} document${n === 1 ? '' : 's'}.${bad.length ? ` Damaged and skipped: ${bad.join(', ')}.` : ''}`);
  } catch (err) { toast('Not restored: the file is damaged or is not a Brew lab backup. Nothing was changed.'); }
  e.target.value = '';
});

// ----- Equipment -----
V.equipment = {
  html() {
    const e = S.eq, sym = (name, x) => `<span>${name}, ${x}</span>`;
    return `<div class="head"><div><h1>Equipment</h1><p class="soft" style="margin:6px 0 0">Shared by all batches in planning; a brewed batch keeps the values of its brew day. A symbol marks an input to the equations on the <a href="#method">Method</a> page.</p></div>${unitsBtn()}</div>
    <div class="grid">
      <section class="card"><h2>Mash</h2><div class="fields">
        ${fld(sym('Brewhouse efficiency', '<i>η</i>'), 'eq.effPct', 'num', { u: '%' })}${fld(sym('Mash thickness', '<i>θ</i>'), 'eq.thicknessLpkg', 'thick')}
        ${fld(sym('Grain absorption', '<i>a</i>'), 'eq.absorbLpkg', 'absorb')}${fld(sym('Dead space', '<i>V</i><sub>d</sub>'), 'eq.mashDeadL', 'vol')}
        ${fld(sym('Strike temperature allowance', 'Δ<i>T</i><sub>tun</sub>'), 'eq.strikeAdjC', 'dtemp')}${fld('Mash tun capacity (fill check)', 'eq.mashTunL', 'vol')}
      </div></section>
      <section class="card"><h2>Boil</h2><div class="fields">
        ${fld(sym('Boil-off rate', '<i>r</i><sub>b</sub>'), 'eq.boilOffLph', 'rate')}${fld(sym('Kettle loss', '<i>V</i><sub>k</sub>'), 'eq.kettleLossL', 'vol')}
        ${fld(sym('Cooling shrinkage', '<i>s</i>'), 'eq.shrinkPct', 'num', { u: '%' })}${fld(sym('Default boil time', '<i>t</i><sub>b</sub>'), 'eq.boilMin', 'num', { u: 'min' })}
        ${fld('Kettle capacity (boil-over check)', 'eq.kettleL', 'vol')}
      </div></section>
      <section class="card"><h2>Fermentation and yeast</h2><div class="fields">
        ${fld(sym('Default batch size', '<i>V</i><sub>f</sub>'), 'eq.batchL', 'vol')}${fld('Starter flask, usable volume', 'eq.flaskL', 'num', { d: 1, u: 'L' })}
        <label>Stir plate${sel('eq.stirPlate', [['true', 'Yes'], ['false', 'No']], String(e.stirPlate !== false), 'data-bool="1"')}</label>
      </div><p class="soft" style="margin-top:10px">Default batch size and boil time are copied into each new batch. Flask volume and stir plate set the starter plan on Yeast (eqs ${eqNo('grow')}, ${eqNo('gx')}).</p></section>
      <section class="card"><h2>Water</h2><div class="fields">
        <label class="wide">Default source${sel('eq.waterSource', [['ro', 'RO water (home 5-stage)'], ['di', '18 MΩ·cm DI'], ['custom', 'Tap or custom profile']], e.waterSource)}</label></div>
        <h3 style="margin-top:14px">Tap or custom profile, <i>c</i><sub><i>k</i>,0</sub></h3><p class="soft">From a lab report. RO and DI are taken as zero ions. Used when a batch's source is "Tap or custom profile".</p>
        <div class="fields">${['Ca', 'Mg', 'Na', 'Cl', 'SO4'].map(k => fld(IONLAB[k], 'eq.custom.' + k, 'num', { u: 'mg/L' })).join('')}${fld(sym('Alkalinity', '<i>A</i>'), 'eq.custom.alk', 'num', { u: 'ppm CaCO₃' })}${fld(sym('pH', 'pH<sub>s</sub>'), 'eq.custom.pH', 'num')}</div>
        <h3 style="margin-top:14px">Calcium chloride</h3><p class="soft">Sets the grams weighed. Share of CaCl₂·2H₂O in the product; default 100 %. Food-grade product can be 75–80 %. A label that states anhydrous CaCl₂ is divided by 0.755 first: 77 % anhydrous is 102 % here.</p>
        <div class="fields">${fld(sym('Purity as CaCl₂·2H₂O', '<i>y</i>'), 'eq.caclPct', 'num', { u: '%', d: 0 })}</div>
      </section>
      <section class="card"><h2>Equipment description</h2><p class="soft">For reference only; not used in any calculation.</p><div class="fields">
      <label class="wide">Mash tun${inp('eq.mashTun', 'text')}</label><label>Lautering${sel('eq.sparge', [['Batch sparge', 'Batch sparge']], e.sparge)}</label>
      <label class="wide">Kettle${inp('eq.kettle', 'text')}</label><label class="wide">Chilling${inp('eq.chiller', 'text')}</label>
      <label class="wide">Fermenter${inp('eq.fermenter', 'text')}</label>${fld('Fermenter volume', 'eq.fermenterL', 'vol')}
      <label class="wide">Temperature control${inp('eq.fermControl', 'text')}</label><label>Packaging${inp('eq.packaging', 'text')}</label>
      <label class="wide">RO output rate${inp('eq.roRate', 'text', { ph: 'e.g. 0.5 gal/h' })}</label>
    </div>
    <label style="margin-top:12px;display:block">Notes<textarea id="f-eq-notes" data-k="eq.notes" data-kind="text" placeholder="Calibration notes, system quirks…">${esc(e.notes)}</textarea></label>
    <div class="row" style="margin-top:12px"><button class="ghost" data-act="resetEq">Reset to defaults</button></div></section>
    </div>`;
  }
};

// ----- Malt library -----
const KINDS = [['base', 'Base / kilned'], ['crystal', 'Crystal / caramel'], ['roast', 'Roasted'], ['acid', 'Acidulated'], ['adjunct', 'Adjunct']];
const maltBasisText = m => ({ table: 'Water, Table 9', near: 'Not in Table 9; nearest value', none: 'No source' }[C.maltBasis(m.kind, +m.L || 0)]);
V.malts = {
  html() {
    return `<div class="head"><div><h1>Malt library</h1><p class="soft" style="margin:6px 0 0">pHᵢ⁰ is the distilled-water mash pH; bᵢ the buffering capacity in mEq/(kg·pH). Defaults come from a published titration table by type and color; measured values replace them.</p></div><button class="pri" data-act="addMalt">Add malt</button></div>
    <section class="card"><div class="scroll"><table class="stack"><thead><tr><th>Name</th><th>Type</th><th>Color [°L]</th><th>Extract [ppg]</th><th>pHᵢ⁰</th><th>bᵢ</th><th>Lactic [%]</th><th>Substitute notes</th><th>Source</th><th></th></tr></thead><tbody>
    ${S.malts.map((m, i) => `<tr><td>${inp(`malts.${i}.name`, 'text', { aria: 'Name' })}</td>
      <td><select data-act="kind" data-i="${i}" aria-label="Type">${KINDS.map(([v, t]) => `<option value="${v}" ${v === m.kind ? 'selected' : ''}>${t}</option>`).join('')}</select></td>
      <td>${inp(`malts.${i}.L`, 'num', { d: 1, aria: 'Color' })}</td><td>${inp(`malts.${i}.ppg`, 'num', { d: 0, aria: 'Extract' })}</td>
      <td>${inp(`malts.${i}.pHDI`, 'num', { d: 2, step: '0.01', aria: 'pH DI' })}</td><td>${inp(`malts.${i}.b`, 'num', { d: 0, aria: 'Buffer' })}</td>
      <td>${m.kind === 'acid' ? inp(`malts.${i}.acidPct`, 'num', { d: 1, aria: 'Lactic acid percent' }) : ''}</td>
      <td>${inp(`malts.${i}.subs`, 'text', { aria: 'Substitute notes', cls: 'subs' })}</td>
      <td>${m.src === 'est' ? `<span class="soft" id="basis${i}">${maltBasisText(m)}</span>` : `<span class="tag">Measured</span> <button class="ghost" data-act="estMalt" data-i="${i}">Use default</button>`}</td>
      <td><button class="x" data-act="delMalt" data-i="${i}" aria-label="Remove ${esc(m.name)}">×</button></td></tr>`).join('')}
    </tbody></table></div>
    <p class="soft" style="margin-top:10px">For acidulated malt the lactic acid is counted separately and the malt itself is treated like a pale base malt. Default 3 %: Weyermann states 1 to 2 %, but titrations by Troester (315 and 358 mEq/kg to pH 5.7) correspond to about 3 %.</p></section>
    <section class="card"><h2>Maltster cross-reference</h2>
      ${pickField('subQ', 'Find a substitute', 'First letters of a malt')}
      <div id="subOut" role="status">${subResult()}</div>
      <p class="soft" style="margin-top:14px">${G.LIST.length} products from ${G.MAKERS.length} maltsters. Color and extract are copied from the linked sheets; a dash marks a value not given there. ${SUBS_RULE}</p>
      ${Object.entries(G.TYPES).map(([t, name]) => { const ps = G.LIST.filter(p => p.type === t).sort((a, b) => G.mid(a) - G.mid(b) || a.maker.localeCompare(b.maker)); return `<details><summary>${esc(name)} (${ps.length})</summary>${subsTable(ps)}</details>`; }).join('')}
    </section>`;
  }
};

// ----- Method -----
// ----- Method and equations (ACS style: numbered equations, italic variables, upright units, numbered references) -----
// One list of equations and references; the Method page, Water and Yeast all number from it.
const EQ_LIST = [
  // Volumes and gravity
  ['vpost', '<i>V</i><sub>post</sub> = (<i>V</i><sub>f</sub> + <i>V</i><sub>k</sub>) / (1 − <i>s</i>)'],
  ['vpre', '<i>V</i><sub>pre</sub> = <i>V</i><sub>post</sub> + <i>r</i><sub>b</sub><i>t</i><sub>b</sub>'],
  ['vtot', '<i>V</i><sub>tot</sub> = <i>V</i><sub>pre</sub> + <i>a m</i><sub>g</sub> + <i>V</i><sub>d</sub>,&nbsp; <i>V</i><sub>m</sub> = <i>θ m</i><sub>g</sub>,&nbsp; <i>V</i><sub>sp</sub> = <i>V</i><sub>tot</sub> − <i>V</i><sub>m</sub>'],
  ['og', 'OG = 1 + <i>η</i> Σ<sub><i>i</i></sub> <i>m</i><sub><i>i</i></sub><i>p</i><sub><i>i</i></sub> / [1000 (<i>V</i><sub>f</sub> + <i>V</i><sub>k</sub>)]'],
  ['srm', 'SRM = 1.4922 MCU<sup>0.6859</sup>,&nbsp; MCU = Σ<sub><i>i</i></sub> <i>m</i><sub><i>i</i></sub><i>L</i><sub><i>i</i></sub> / (<i>V</i><sub>f</sub> + <i>V</i><sub>k</sub>)'],
  // Bitterness
  ['tin', 'IBU = Σ<sub><i>j</i></sub> <i>U</i><sub><i>j</i></sub><i>α</i><sub><i>j</i></sub><i>m</i><sub>h,<i>j</i></sub> · 1000 / <i>V</i><sub>pc</sub>'],
  ['tinU', '<i>U</i><sub><i>j</i></sub> = 1.65 × 0.000125<sup>(<i>G</i><sub>b</sub> − 1)</sup> × (1 − e<sup>−0.04<i>t</i><sub><i>j</i></sub></sup>) / 4.15'],
  ['rag', 'IBU = Σ<sub><i>j</i></sub> <i>U</i><sub><i>j</i></sub><i>α</i><sub><i>j</i></sub><i>m</i><sub>h,<i>j</i></sub> · 1000 / [<i>V</i><sub>pc</sub>(1 + GA)]'],
  ['ragU', '<i>U</i><sub><i>j</i></sub> = 0.1811 + 0.1386 tanh[(<i>t</i><sub><i>j</i></sub> − 31.32) / 18.27],&nbsp; GA = max[0, (<i>G</i><sub>b</sub> − 1.050) / 0.2]'],
  // Mash pH
  ['bal', '<i>Z</i><sub>malt</sub> + <i>Z</i><sub>am</sub> + <i>Z</i><sub>w</sub> + <i>Z</i><sub>salt</sub> + <i>Z</i><sub>alk</sub> + <i>Z</i><sub>a</sub> = 0'],
  ['zmalt', '<i>Z</i><sub>malt</sub> = Σ<sub><i>i</i></sub> <i>m</i><sub><i>i</i></sub><i>b</i><sub><i>i</i></sub>(pH<sub><i>i</i></sub><sup>0</sup> − pH<sub>m</sub>)'],
  ['zw', '<i>Z</i><sub>w</sub> = <i>V</i><sub>m</sub><i>C</i><sub>T</sub>[<i>q</i>(pH<sub>m</sub>) − <i>q</i>(pH<sub>s</sub>)],&nbsp; <i>q</i> = −(<i>α</i><sub>1</sub> + 2<i>α</i><sub>2</sub>)'],
  ['ct', '<i>C</i><sub>T</sub> = (<i>A</i> − [OH<sup>−</sup>] + [H<sup>+</sup>]) / (<i>α</i><sub>1</sub> + 2<i>α</i><sub>2</sub>) at pH<sub>s</sub>'],
  ['zsalt', '<i>Z</i><sub>salt</sub> = −<i>V</i><sub>m</sub>([Ca<sup>2+</sup>] / 3.5 + [Mg<sup>2+</sup>] / 7)'],
  ['zalk', '<i>Z</i><sub>alk</sub> = <i>n</i><sub>soda</sub>[1 + <i>q</i>(pH<sub>m</sub>)] + 2<i>n</i><sub>lime</sub>'],
  ['za', '<i>Z</i><sub>a</sub> = −<i>n</i><sub>a</sub><i>f</i><sub>a</sub>(pH<sub>m</sub>),&nbsp; <i>Z</i><sub>am</sub> = −<i>n</i><sub>lac</sub><i>f</i><sub>lac</sub>(pH<sub>m</sub>)'],
  ['dose', '<i>n</i><sub>a</sub> = <i>F</i>(pH<sub>t</sub>) / <i>f</i><sub>a</sub>(pH<sub>t</sub>),&nbsp; <i>F</i> = Σ<i>Z</i> without added acid'],
  ['trim', 'Δ<i>n</i><sub>a</sub> = <i>β</i>(pH<sub>m,meas</sub> − pH<sub>t</sub>) / <i>f</i><sub>a</sub>,&nbsp; <i>β</i> = −∂<i>F</i>/∂pH<sub>m</sub>'],
  ['base', '<i>n</i><sub>soda</sub> = −<i>F</i> / [1 + <i>q</i>(pH<sub>t</sub>)],&nbsp; <i>n</i><sub>lime</sub> = −<i>F</i> / (2 − 2/3.5)'],
  // Salts
  ['ion', '<i>c</i><sub><i>k</i></sub> = <i>c</i><sub><i>k</i>,0</sub> + Σ<sub><i>l</i></sub> <i>φ</i><sub><i>kl</i></sub><i>y</i><sub><i>l</i></sub><i>w</i><sub><i>l</i></sub> / <i>V</i><sub>tot</sub>,&nbsp; <i>φ</i><sub><i>kl</i></sub> = 1000 <i>ν</i><sub><i>kl</i></sub><i>M</i><sub><i>k</i></sub> / <i>M</i><sub><i>l</i></sub>'],
  ['lsq', 'min<sub><i>w</i> ≥ 0</sub> Σ<sub><i>k</i></sub> [(<i>c</i><sub><i>k</i></sub> − <i>c</i><sub><i>k</i></sub><sup>*</sup>) / max(<i>c</i><sub><i>k</i></sub><sup>*</sup>, 10)]<sup>2</sup>'],
  // Strike water and calibration
  ['strike', '<i>T</i><sub>s</sub> = (0.2 / <i>θ</i><sub>q</sub>)(<i>T</i><sub>m</sub> − <i>T</i><sub>g</sub>) + <i>T</i><sub>m</sub> + Δ<i>T</i><sub>tun</sub>'],
  ['eff', '<i>η</i> = (OG − 1) · 1000 <i>V</i><sub>pc</sub> / Σ<sub><i>i</i></sub> <i>m</i><sub><i>i</i></sub><i>p</i><sub><i>i</i></sub>,&nbsp; <i>V</i><sub>pc</sub> = <i>V</i><sub>post,hot</sub>(1 − <i>s</i>)'],
  ['boil', '<i>r</i><sub>b</sub> = (<i>V</i><sub>pre,hot</sub> − <i>V</i><sub>post,hot</sub>) / <i>t</i><sub>b</sub>,&nbsp; <i>V</i><sub>k</sub> = <i>V</i><sub>post,hot</sub>(1 − <i>s</i>) − <i>V</i><sub>f</sub>'],
  // Yeast
  ['cells', '<i>N</i> = <i>r</i><sub>p</sub><i>V</i><sub>f,L</sub><i>P</i>'],
  ['plato', '<i>P</i> = −616.868 + 1111.14 SG − 630.272 SG<sup>2</sup> + 135.997 SG<sup>3</sup>'],
  ['viab', '<i>N</i><sub>0</sub> = <i>n</i><sub>p</sub><i>N</i><sub>p</sub><i>ϕ</i>&nbsp; (liquid),&nbsp; <i>N</i><sub>0</sub> = <i>V</i><sub>sl</sub><i>c</i><sub>sl</sub><i>ϕ</i>&nbsp; (slurry)'],
  ['dme', '<i>m</i><sub>DME</sub> = 100 <i>V</i><sub>s</sub>(SG<sub>s</sub> − 1) / 0.037'],
  ['grow', 'Δ<i>N</i> = <i>a</i><sub>s</sub><i>G</i>(<i>c</i><sub>in</sub>)<i>V</i><sub>s</sub>(SG<sub>s</sub> − 1) / 0.036,&nbsp; <i>c</i><sub>in</sub> = <i>N</i><sub>in</sub> / <i>V</i><sub>s</sub>&nbsp; (no agitation <i>a</i><sub>s</sub> = 1, shaken <i>a</i><sub>s</sub> = 2)'],
  ['gx', 'Δ<i>N</i> = <i>g</i>(<i>x</i>)<i>m</i><sub>DME</sub>,&nbsp; <i>x</i> = <i>N</i><sub>in</sub> / <i>m</i><sub>DME</sub>;&nbsp; <i>g</i> = 1.4 (<i>x</i> &lt; 1.4); 2.33 − 0.67<i>x</i> (1.4 ≤ <i>x</i> ≤ 3.5); 0 (<i>x</i> &gt; 3.5)&nbsp; (stir plate)'],
  ['dry', '<i>n</i><sub>sachet</sub> = ⌈<i>D</i><sub>min</sub><i>V</i><sub>f,L</sub> / (100 <i>m</i><sub>sachet</sub>)⌉&nbsp; (maker’s dose),&nbsp; <i>n</i><sub>sachet</sub> = ⌈<i>N</i> / (<i>c</i><sub>dry</sub><i>s</i><sub>dry</sub><i>m</i><sub>sachet</sub>)⌉&nbsp; (no dose)'],
  ['aa', 'AA = 100 (OG − FG) / (OG − 1)'],
];
const EQ = Object.fromEntries(EQ_LIST.map(([k, h], i) => [k, { n: i + 1, h }]));
const eqn = k => `<div class="eq"><span>${EQ[k].h}</span><span class="eqn">(${EQ[k].n})</span></div>`;
const eqs = (...ks) => ks.map(eqn).join('');
const eqNo = k => EQ[k].n;

// References, ACS style. Web sources carry the access date of the check.
const REF_LIST = [
  ['palmerWater', 'Palmer, J.; Kaminski, C. <i>Water: A Comprehensive Guide for Brewers</i>; Brewers Publications: Boulder, CO, 2013. Consulted: chapters 5 and 7; the other chapters by text search only.'],
  ['kolbach', 'Kolbach, P. Der Einfluss des Brauwassers auf das pH von Würze und Bier. <i>Monatsschrift für Brauerei</i> (Wissenschaftliche Beilage) <b>1953</b>, <i>6</i> (5), as cited in deLange (next reference). Original not consulted.'],
  ['delange', 'deLange, A. J. Alkalinity, Hardness, Residual Alkalinity and Malt Phosphate: Factors in the Establishment of Mash pH. <i>Cerevisia</i> <b>2004</b>, <i>29</i> (4). Consulted as galley proof: https://themodernbrewhouse.com/wp-content/uploads/2016/11/Final_galley.pdf (accessed 2027-01-01).'],
  ['troesterPH', 'Troester, K. The Effect of Brewing Water and Grist Composition on the pH of the Mash. braukaiser.com. http://braukaiser.com/documents/effect_of_water_and_grist_on_mash_pH.pdf (accessed 2026-12-20).'],
  ['crc', 'Dissociation Constants of Inorganic Acids and Bases, pp 8-40 to 8-41, and Dissociation Constants of Organic Acids and Bases, pp 8-42 to 8-51. Handbook tables posted by Colorado State University as CRC reference data; the pages do not state the edition. https://diverdi.colostate.edu/all_courses/CRC%20reference%20data/dissociation%20constants%20of%20inorganic%20acids%20and%20bases.pdf and https://diverdi.colostate.edu/all_courses/CRC%20reference%20data/dissociation%20constants%20of%20organic%20acids%20and%20bases.pdf (accessed 2027-01-01).'],
  ['palmerHTB', 'Palmer, J. <i>How to Brew</i>, online edition. Consulted: chapter 16, https://howtobrew.com/section-3/chapter-16/ and chapter 18, https://howtobrew.com/section-3/chapter-18/ (accessed 2027-01-01). The printed editions were not consulted.'],
  ['rager', 'Rager, J. Calculating Hop Bitterness in Beer. <i>Zymurgy</i>, Hops and Beer Special Issue, <b>1990</b>, as cited in Pyle, Norm Pyle’s Hops FAQ (listed below). Original not consulted.'],
  ['tinseth', 'Tinseth, G. Glenn’s Hop Utilization Numbers. https://realbeer.com/hops/research.html (accessed 2026-12-20).'],
  ['morey', 'Morey, D. A. Approximation of beer color from malt color units, as reposted in: Linton, M. Dan Morey on Beer Color Estimation. Brush Valley Brewer, Dec 8, 2009. https://brushvalleybrewer.marklinton.net/2009/12/08/dan-morey-on-beer-color-estimation/ (accessed 2026-12-20).'],
  ['whiteZ', 'White, C.; Zainasheff, J. <i>Yeast: The Practical Guide to Beer Fermentation</i>; Brewers Publications: Boulder, CO, 2010. Consulted: pp 75–85 and 94–171 only.'],
  ['wlCalc', 'White Labs. Calculator, PurePitch Next Generation HB. https://yeastman.com/calculator (accessed 2026-12-31).'],
  ['wlHome', 'White Labs. Reliable Pitch Rate for Reliable Fermentation (homebrew pouch label). https://blog.whitelabs.com/reliable-pitch-rate-for-reliable-fermentation (accessed 2026-12-31).'],
  ['wlViab', 'White Labs. PurePitch Next Generation for Home Brewers. https://www.whitelabs.com/Pure%20Pitch%20Next%20Generation%20For%20Home%20Brewers?id=83 (accessed 2026-12-31).'],
  ['wlRates', 'White Labs. Common Pitch Rate Mistakes and How to Avoid Them. https://blog.whitelabs.com/common-pitch-rate-mistakes-and-how-to-avoid-them (accessed 2026-12-31).'],
  ['wlLager', 'White Labs. Tips from the Pitch: Lagers. https://blog.whitelabs.com/tips-from-the-pitch-lagers (accessed 2026-12-31).'],
  ['wlStarter', 'White Labs. How to Make a Yeast Starter 101. https://blog.whitelabs.com/how-to-make-a-yeast-starter-101 (accessed 2026-12-31).'],
  ['wyRates', 'Wyeast Laboratories. Home Enthusiast: Pitch Rates. https://wyeastlab.com/resource/home-enthusiast-pitch-rates/ (accessed 2026-12-31).'],
  ['ferm04', 'Fermentis. SafAle S-04. https://fermentis.com/en/product/safale-s%E2%80%9104/ (accessed 2026-12-31).'],
  ['fermE2U', 'Fermentis. Brewing with E2U. https://fermentis.com/en/knowledge-center/expert-insights/beer/brewing-easy-2-use/ (accessed 2026-12-31).'],
  ['troesterGrow', 'Troester, K. Estimating Yeast Growth. braukaiser.com, Nov 3, 2012. http://braukaiser.com/blog/blog/2012/11/03/estimating-yeast-growth/ (accessed 2026-12-20).'],
  ['hopsFaq', 'Pyle, N. Norm Pyle’s Hops FAQ. https://realbeer.com/hops/FAQ.html (accessed 2026-12-24).'],
  ['riffe', 'Riffe, D. M.; Spencer, M. A Homebrewing Perspective on Mash pH III: Distilled-Water pH and Buffering Capacity of the Grist. 2018. http://sonsofalchemy.org/wp-content/uploads/2019/01/GristpHBuff.pdf (accessed 2026-12-24).'],
  ['dunweber', 'Dünweber, C. L. Bryggeberegninger. https://www.dunweber.com/docs/beer/brewcalc/ (accessed 2026-12-24).'],
  ['wlBank', 'White Labs. Yeast Bank, product pages of the listed strains. https://www.whitelabs.com/yeast-bank (accessed 2027-01-01).'],
  ['wyBank', 'Wyeast Laboratories. Yeast Cultures, product pages of the listed strains, mostly stored copies of Oct–Dec 2026. https://wyeastlab.com/yeast-cultures/ (accessed 2027-01-01).'],
];
const REF = Object.fromEntries(REF_LIST.map(([k], i) => [k, i + 1]));
const cite = (...ks) => `<sup>${ks.map(k => REF[k]).sort((a, b) => a - b).join(',')}</sup>`;

// Nomenclature: symbol, definition, unit
const NOM = [
  ['<i>A</i>', 'source water alkalinity (ppm as CaCO<sub>3</sub> ÷ 50.04)', 'mEq L<sup>−1</sup>'],
  ['<i>a</i>', 'grain absorption', 'gal lb<sup>−1</sup>'],
  ['<i>a</i><sub>s</sub>', 'growth factor for aeration of a starter', '–'],
  ['AA', 'apparent attenuation', '%'],
  ['<i>b</i><sub><i>i</i></sub>', 'buffering capacity of malt <i>i</i>', 'mEq kg<sup>−1</sup> pH<sup>−1</sup>'],
  ['<i>C</i><sub>T</sub>', 'total carbonate', 'mmol L<sup>−1</sup>'],
  ['<i>c</i><sub><i>k</i></sub>, <i>c</i><sub><i>k</i>,0</sub>, <i>c</i><sub><i>k</i></sub><sup>*</sup>', 'concentration of ion <i>k</i>: resulting, source, target', 'mg L<sup>−1</sup>'],
  ['<i>c</i><sub>dry</sub>', 'viable cells in dry yeast', '10<sup>9</sup> cells g<sup>−1</sup>'],
  ['<i>c</i><sub>in</sub>', 'inoculation of a starter step', '10<sup>9</sup> cells L<sup>−1</sup>'],
  ['<i>c</i><sub>sl</sub>', 'slurry cell concentration', '10<sup>9</sup> cells mL<sup>−1</sup>'],
  ['[Ca<sup>2+</sup>], [Mg<sup>2+</sup>]', 'mash-water concentrations', 'mEq L<sup>−1</sup>'],
  ['<i>D</i><sub>min</sub>', 'minimum dry yeast dose', 'g hL<sup>−1</sup>'],
  ['<i>F</i>', 'proton balance without added acid', 'mEq'],
  ['<i>f</i><sub>a</sub>, <i>f</i><sub>lac</sub>', 'protons released per mole of added acid, of lactic acid, at the given pH', '–'],
  ['<i>G</i><sub>b</sub>', 'boil gravity, mean of pre-boil gravity and OG', '–'],
  ['<i>G</i>(<i>c</i><sub>in</sub>)', 'cells grown per liter without agitation, interpolated', '10<sup>9</sup> cells L<sup>−1</sup>'],
  ['<i>g</i>(<i>x</i>)', 'cells grown per gram of dry malt extract on a stir plate', '10<sup>9</sup> cells g<sup>−1</sup>'],
  ['GA', 'Rager gravity adjustment', '–'],
  ['IBU', 'bitterness', 'mg L<sup>−1</sup> iso-α-acids'],
  ['<i>L</i><sub><i>i</i></sub>', 'color of malt <i>i</i>', '°L'],
  ['MCU', 'malt color units', '°L lb gal<sup>−1</sup>'],
  ['<i>M</i><sub><i>k</i></sub>, <i>M</i><sub><i>l</i></sub>', 'molar mass of ion <i>k</i>, of salt <i>l</i>', 'g mol<sup>−1</sup>'],
  ['<i>m</i><sub><i>i</i></sub>', `mass of malt <i>i</i> (kg in eq ${eqNo('zmalt')}; lb in eqs ${eqNo('og')}, ${eqNo('srm')}, ${eqNo('eff')})`, 'kg or lb'],
  ['<i>m</i><sub>g</sub>', 'grist mass', 'lb'],
  ['<i>m</i><sub>h,<i>j</i></sub>', 'mass of hop addition <i>j</i>', 'g'],
  ['<i>m</i><sub>DME</sub>', 'dry malt extract in a starter step', 'g'],
  ['<i>m</i><sub>sachet</sub>', 'dry yeast sachet mass', 'g'],
  ['<i>N</i>', 'cells required', '10<sup>9</sup> cells'],
  ['<i>N</i><sub>0</sub>, <i>N</i><sub>in</sub>, Δ<i>N</i>', 'viable cells at pitch into the starter, into a step; cells grown in a step', '10<sup>9</sup> cells'],
  ['<i>N</i><sub>p</sub>, <i>n</i><sub>p</sub>', 'cells per pack; number of packs', '10<sup>9</sup> cells; –'],
  ['<i>n</i><sub>a</sub>, <i>n</i><sub>lac</sub>', 'added acid; lactic acid in acidulated malt (<i>m w</i><sub>lac</sub> / 90.08 g mol<sup>−1</sup>)', 'mmol'],
  ['<i>n</i><sub>soda</sub>, <i>n</i><sub>lime</sub>', 'NaHCO<sub>3</sub> and Ca(OH)<sub>2</sub> in the mash', 'mmol'],
  ['<i>n</i><sub>sachet</sub>', 'number of dry yeast sachets', '–'],
  ['OG, FG, SG', 'original, final, specific gravity', '–'],
  ['<i>P</i>', 'extract', '°P'],
  ['pH<sub>m</sub>, pH<sub>t</sub>, pH<sub>s</sub>', 'mash pH at 25 °C, target mash pH, source water pH', '–'],
  ['pH<sub><i>i</i></sub><sup>0</sup>', 'distilled-water mash pH of malt <i>i</i>', '–'],
  ['<i>p</i><sub><i>i</i></sub>', 'extract potential of malt <i>i</i>', 'points gal lb<sup>−1</sup>'],
  ['<i>q</i>', 'charge per mole of carbonate', 'eq mol<sup>−1</sup>'],
  ['<i>r</i><sub>b</sub>, <i>t</i><sub>b</sub>', 'boil-off rate, boil time', 'gal h<sup>−1</sup>, h'],
  ['<i>r</i><sub>p</sub>', 'pitch rate', '10<sup>6</sup> cells mL<sup>−1</sup> °P<sup>−1</sup>'],
  ['<i>s</i>', 'cooling shrinkage', '–'],
  ['<i>s</i><sub>dry</sub>', 'share of dry yeast surviving the pitch: 1 rehydrated, 0.5 sprinkled dry', '–'],
  ['SRM', 'beer color', 'SRM'],
  ['<i>T</i><sub>s</sub>, <i>T</i><sub>m</sub>, <i>T</i><sub>g</sub>', 'strike water, target mash, grain temperature', '°F'],
  ['Δ<i>T</i><sub>tun</sub>', 'mash tun allowance (Equipment)', '°F'],
  ['<i>t</i><sub><i>j</i></sub>', 'boil time of hop addition <i>j</i>', 'min'],
  ['<i>U</i><sub><i>j</i></sub>', 'utilization of hop addition <i>j</i>', '–'],
  ['<i>V</i><sub>f</sub>, <i>V</i><sub>f,L</sub>', 'volume into the fermenter', 'gal; L'],
  ['<i>V</i><sub>k</sub>, <i>V</i><sub>d</sub>', 'kettle loss, mash tun dead space', 'gal'],
  ['<i>V</i><sub>pre</sub>, <i>V</i><sub>post</sub>', 'pre-boil and post-boil volume (hot)', 'gal'],
  ['<i>V</i><sub>pc</sub>', `post-boil volume, cooled (gal in eq ${eqNo('eff')}; L in eqs ${eqNo('tin')}, ${eqNo('rag')})`, 'gal or L'],
  ['<i>V</i><sub>tot</sub>, <i>V</i><sub>m</sub>, <i>V</i><sub>sp</sub>', `total, mash and sparge water (gal in eq ${eqNo('vtot')}; L in eqs ${eqNo('zw')}, ${eqNo('zsalt')}, ${eqNo('ion')})`, 'gal or L'],
  ['<i>V</i><sub>s</sub>, <i>V</i><sub>sl</sub>', 'starter volume; slurry volume', 'L; mL'],
  ['<i>w</i><sub><i>l</i></sub>', 'mass of salt <i>l</i> as weighed', 'g'],
  ['<i>w</i><sub>lac</sub>', 'lactic acid mass fraction of acidulated malt', '–'],
  ['<i>x</i>', 'inoculation per gram of dry malt extract', '10<sup>9</sup> cells g<sup>−1</sup>'],
  ['<i>y</i>, <i>y</i><sub><i>l</i></sub>', 'mass fraction of salt <i>l</i> in the product weighed (calcium chloride: Equipment; other salts: 1)', '–'],
  ['<i>Z</i><sub><i>j</i></sub>', 'protons taken up by component <i>j</i> (+ = taken up)', 'mEq'],
  ['<i>α</i><sub><i>j</i></sub>', 'α-acid mass fraction of hop addition <i>j</i>', '–'],
  ['<i>α</i><sub>1</sub>, <i>α</i><sub>2</sub>', 'fractions of <i>C</i><sub>T</sub> as HCO<sub>3</sub><sup>−</sup> and CO<sub>3</sub><sup>2−</sup>', '–'],
  ['<i>β</i>', 'mash buffer capacity', 'mEq pH<sup>−1</sup>'],
  ['<i>η</i>', 'brewhouse efficiency', '–'],
  ['<i>θ</i>, <i>θ</i><sub>q</sub>', 'mash thickness', 'gal lb<sup>−1</sup>; qt lb<sup>−1</sup>'],
  ['<i>ν</i><sub><i>kl</i></sub>', 'moles of ion <i>k</i> per mole of salt <i>l</i>', 'mol mol<sup>−1</sup>'],
  ['<i>ϕ</i>', 'viability', '–'],
  ['<i>φ</i><sub><i>kl</i></sub>', 'mass of ion <i>k</i> per gram of salt <i>l</i>', 'mg g<sup>−1</sup>'],
];

const ASSUMPTIONS = [
  `Mash pH refers to a sample cooled to 25 °C. Temperature effects on dissociation constants are neglected.`,
  `The mash is closed to CO<sub>2</sub> exchange. Carbonate constants: p<i>K</i><sub>1</sub> = 6.35, p<i>K</i><sub>2</sub> = 10.33 at 25 °C.${cite('crc')}`,
  `Each malt buffers linearly about its distilled-water mash pH (eq ${eqNo('zmalt')}). Default pH<sub><i>i</i></sub><sup>0</sup> and <i>b</i><sub><i>i</i></sub> are the means at each malt color in Table 9 (ch. 5, p. 87),${cite('palmerWater')} interpolated linearly between colors; outside the tabulated colors the nearest value is used, and adjuncts carry a working value without a source. Samples of one type differ: pale base malt spans 5.49–5.80 in the same chapter, so a mash pH reading decides;${cite('palmerWater', 'troesterPH', 'riffe')} measured values replace them.`,
  `Ca<sup>2+</sup> and Mg<sup>2+</sup> act through the empirical Kolbach factors 3.5 and 7 (eq ${eqNo('zsalt')}), taken from deLange, who cites Kolbach.${cite('kolbach', 'delange')} Kolbach measured wort; the mash tests of Troester gave 2.6–3.1 for calcium.${cite('troesterPH')}`,
  `Acid dissociation: lactic acid p<i>K</i><sub>a</sub> 3.86; phosphoric acid p<i>K</i><sub>a</sub> 2.15, 7.20, 12.35. Tabulated values differ by at most 0.03.${cite('crc')}`,
  `Ion concentrations from salts assume complete dissolution in the total water (eq ${eqNo('ion')}). Calcium chloride takes up water and food-grade product can hold 75–80 % CaCl<sub>2</sub>·2H<sub>2</sub>O (ch. 7, p. 151);${cite('palmerWater')} its purity is an Equipment input.`,
  `Gravity and volume relations (eqs ${eqNo('vpost')}–${eqNo('srm')}, ${eqNo('eff')}, ${eqNo('boil')}) use US customary units internally; stored values are SI and converted for display.`,
  `Grain heat capacity is taken as 0.2 qt of water per lb of grain (eq ${eqNo('strike')}), converted and rounded from the mass-ratio form 0.4/<i>R</i>.${cite('palmerHTB')}`,
  `Eq ${eqNo('ragU')} is a continuous fit to Rager’s tabulated utilization.${cite('rager')} Table and fit are both taken from the Hops FAQ, which does not name the author of the fit.${cite('hopsFaq')} Whirlpool and dry-hop additions contribute no IBU; first-wort additions count as the full boil.`,
  `Eq ${eqNo('plato')} is an empirical cubic fit, described as based on ASBC data for 0–20 °P with SG at 20 °C/20 °C;${cite('dunweber')} its primary source has not been traced.`,
  `Pitch rates: 0.75 (ale) and 1.5 (lager) × 10<sup>6</sup> cells mL<sup>−1</sup> °P<sup>−1</sup> (p. 122);${cite('whiteZ')} 1.5 for ale from 18 °P${cite('wlRates')} and 2.0 for lager above 15 °P.${cite('wlLager')} The book gives its rates for repitched yeast; fresh laboratory yeast can go up to 50 % lower (p. 122).`,
  `Strain values (attenuation, temperature, flocculation, alcohol tolerance) are copied from the product page of each strain;${cite('wlBank', 'wyBank')} a value absent there is shown as not given. Bacteria-only cultures are left out. The makers’ pack rules are applied to beer yeast only.`,
  `Liquid packs follow the maker’s own rule where it has one. White Labs pouch: one per 20 L, two at 61 °F and below or from 18 °P, three for both;${cite('wlHome')} 150.5 × 10<sup>9</sup> cells per pouch, rounding by volume and lowest rates as in the maker’s calculator;${cite('wlCalc')} 95 % viable after 6 months.${cite('wlViab')} Wyeast Activator: at least 100 × 10<sup>9</sup> cells, one per 19 L of ale below 1.060 at 65 °F or warmer.${cite('wyRates')} Other packs: 100 × 10<sup>9</sup> cells (p. 140).${cite('whiteZ')} No traced source gives a daily loss of viability, so none is applied. App settings: a batch up to 10 % over 19 L counts as one for Wyeast, and a pack dated more than 6 months back, or past its best by date, asks for a starter.`,
  `Dry yeast: the maker’s dose decides where there is one;${cite('ferm04')} Fermentis finds no difference between direct pitching and rehydration.${cite('fermE2U')} Otherwise the cells needed decide, at 10 × 10<sup>9</sup> viable cells g<sup>−1</sup> (app setting within 5–20, p. 124), and half are lost when sprinkled dry (p. 146).${cite('whiteZ')}`,
  `Slurry: 1 × 10<sup>9</sup> cells mL<sup>−1</sup> (app setting within 0.8–2, p. 124), used within 14 days (p. 161) and at 90 % viability or more (p. 165).${cite('whiteZ')} Without a measurement the limit of 90 % is used for the count.`,
  `Starter growth without agitation (eq ${eqNo('grow')}) interpolates Figure 5.5 (p. 140), measured from 100 × 10<sup>9</sup> cells at 1.036 and 70 °F; regular shaking about doubles the new cells (p. 136).${cite('whiteZ')} Scaling with inoculation per liter and with gravity, the constant value below 12.5 and the straight decline above 200 × 10<sup>9</sup> cells L<sup>−1</sup> are app settings. Stir plate growth (eq ${eqNo('gx')}) follows Troester;${cite('troesterGrow')} it is applied per gram of dry malt extract, where Troester uses grams of extract, so it reads about 5 % high. Dry malt extract: 100 g L<sup>−1</sup> for 1.037 (eq ${eqNo('dme')}).${cite('wlStarter')} Step times of 24 h (stir plate), 36 h (shaken) and 48 h (no agitation) are app settings within 24–48 h (p. 145).${cite('whiteZ')}`,
  `Pitch temperature: 2 °F below the fermentation temperature, within the 1–3 °F of p. 97,${cite('whiteZ')} but not below the maker’s range; Fermentis yeast is pitched at the fermentation temperature, as stated for S-04${cite('ferm04')} and applied to the other Fermentis strains. With no temperature entered, fermentation is 2 °F above the low end of the maker’s range (app setting; Fermentis: the low end), or 20 °C for ale and 10 °C for lager without a strain (p. 94).${cite('whiteZ')}`,
  `Fermentation schedule: pitch to fermentation temperature over 24 h (18–36 h), then a diacetyl rest 5 °F warmer (4–10 °F) reached over 48 h (1–2 days), starting in the last third of fermentation (last third to quarter); the ranges are from p. 97,${cite('whiteZ')} the values within them are app settings. The rest gravity leaves one third of the expected drop, from the measured original gravity where there is one and the middle of the maker’s attenuation range; it stays empty without a listed attenuation or below an original gravity of 1.020, taken as an unfinished grain bill (app setting). Cold crash at 35 °F is an app setting. The refractometer reading is an entry only: it has no default, because no conversion for fermenting beer has been checked against its source. Readings are logged as read; values equal to 0.1 °Bx count as the same when three days in a row are marked (app setting).`,
  `Ion ranges per style family are Brew lab defaults: working values, not a published table.`,
  `Malt substitutes match by malt type and sheet color, the middle of the printed range. The band of ±20 %, at least ±1 °L, is an app setting. Color and extract are the maltsters’ own figures, linked per product in the Malt library; flavor is not compared, and extract is for information because makers differ in grind and basis.`,
  `Limits against entry errors are app settings. Target mash pH: 5.0–5.8, which is 0.2 on either side of the range 5.2–5.6 (ch. 7).${cite('palmerWater')} Trim: no dose when the reading is more than 0.3 from the prediction, about the spread of pale base malt samples (5.49–5.80, ch. 5).${cite('palmerWater')}`,
  `Color and extract potential of the default malts, the default Equipment values and the split of the planned acid dose between strike water and trim are working values without a cited source.`,
];

V.method = {
  html() {
    const nomRows = NOM.map(([s, d, u]) => `<tr><td class="sym">${s}</td><td>${d}</td><td class="nw">${u}</td></tr>`).join('');
    return `<div class="head"><div><h1>Method and equations</h1><p class="soft" style="margin:6px 0 0">Models and assumptions behind the calculated values, with the sources consulted. Equation numbers match the sections on the Water and Yeast pages.</p></div></div>
    <div class="paper">
    <section class="card"><h2>1. Volumes and gravity</h2>
      <p>Water volumes follow from the volume into the fermenter, the losses and the boil-off; original gravity from the extract potential of the grist and the brewhouse efficiency;${cite('palmerHTB')} color from malt color units by Morey’s power law.${cite('morey')}</p>
      ${eqs('vpost', 'vpre', 'vtot', 'og', 'srm')}
    </section>
    <section class="card"><h2>2. Bitterness</h2>
      <p>The app reports Tinseth (eqs ${eqNo('tin')}, ${eqNo('tinU')}).${cite('tinseth')} Rager (eqs ${eqNo('rag')}, ${eqNo('ragU')})${cite('rager')} reads lower than Tinseth at boil times of about 10 to 20 min and higher from about 40 min, by about a third at 60 min and gravity 1.050; it is shown for comparison with older recipes.</p>
      ${eqs('tin', 'tinU', 'rag', 'ragU')}
    </section>
    <section class="card"><h2>3. Mash pH: proton balance</h2>
      <p>Each component takes up or releases protons as it moves from its reference state to the mash pH; the mash settles where the sum is zero (eq ${eqNo('bal')}).${cite('troesterPH', 'delange')} Eq ${eqNo('bal')} is solved for pH<sub>m</sub> by bisection on [3, 8]; every term is monotonic in pH<sub>m</sub>.</p>
      ${eqs('bal', 'zmalt', 'zw', 'ct', 'zsalt', 'zalk', 'za')}
      <h3>Acid dose and trim</h3>
      <p>The planned dose brings the balance to the target pH (eq ${eqNo('dose')}); a measured mash pH gives the trim through the buffer capacity (eq ${eqNo('trim')}). If <i>F</i>(pH<sub>t</sub>) &lt; 0 the mash is too acidic and a base is proposed instead (eq ${eqNo('base')}); the Ca<sup>2+</sup> from lime acts through <i>Z</i><sub>salt</sub>.</p>
      ${eqs('dose', 'trim', 'base')}
    </section>
    <section class="card"><h2>4. Salt additions</h2>
      <p>Resulting ion concentrations are linear in the salt masses (eq ${eqNo('ion')}). Salt masses minimize the relative squared deviation from the targets (eq ${eqNo('lsq')}), solved exactly by checking every subset of the allowed salts. An ion without a target is left out of the sum.</p>
      ${eqs('ion', 'lsq')}
      <div class="scroll"><table><thead><tr><th>Salt</th><th>φ [mg g<sup>−1</sup>]</th></tr></thead><tbody>${C.SALTS.map(s => `<tr><td>${esc(s.name)} <span class="soft">${s.formula}</span></td><td class="num">${Object.entries(s.phi).map(([k, v]) => `${IONLAB[k] || 'OH⁻'} ${r(v, 0)}`).join(', ')}</td></tr>`).join('')}</tbody></table></div>
    </section>
    <section class="card"><h2>5. Strike water and calibration</h2>
      <p>Strike temperature from a heat balance on grain and water (eq ${eqNo('strike')}).${cite('palmerHTB')} The Review page back-calculates efficiency, boil-off and kettle loss from measured volumes and gravity (eqs ${eqNo('eff')}, ${eqNo('boil')}); if the post-boil volume is missing, efficiency uses <i>V</i><sub>f</sub> + <i>V</i><sub>k</sub> from Equipment.</p>
      ${eqs('strike', 'eff', 'boil')}
    </section>
    <section class="card"><h2>6. Yeast</h2>
      <p>Cells required from pitch rate, volume and extract (eqs ${eqNo('cells')}, ${eqNo('plato')});${cite('whiteZ')} viable cells in packs or slurry (eq ${eqNo('viab')}); starter extract and growth (eqs ${eqNo('dme')}–${eqNo('gx')});${cite('whiteZ', 'troesterGrow')} dry yeast sachets from the maker’s dose or the cells required (eq ${eqNo('dry')}); apparent attenuation (eq ${eqNo('aa')}).</p>
      ${eqs('cells', 'plato', 'viab', 'dme', 'grow', 'gx', 'dry', 'aa')}
    </section>
    <section class="card"><h2>7. Style water guidance</h2>
      <p>Ranges per style family for the finished brewing water (mash plus sparge), shown as shaded bands behind the resulting-water bars. The ion ranges are Brew lab defaults, not a published table. The mash pH range 5.2–5.6 applies to all families (ch. 7);${cite('palmerWater')} the default target of 5.4 is its middle, an app setting. Sulfate accentuates dry, firm hop bitterness; chloride accentuates malt body and roundness; Ca<sup>2+</sup> of about 50 mg L<sup>−1</sup> or more supports mash enzymes, clarity, oxalate removal and flocculation. Targets follow the style at mid-range within the SO<sub>4</sub><sup>2−</sup>:Cl<sup>−</sup> range; Mg<sup>2+</sup> and Na<sup>+</sup> have no default target, so Epsom salt and table salt are added only when one is entered.</p>
      <div class="scroll"><table class="style"><thead><tr><th>Family</th><th>Examples</th><th class="n">Ca²⁺</th><th class="n">Cl⁻</th><th class="n">SO₄²⁻</th><th class="n">SO₄²⁻:Cl⁻</th><th class="n">Mash pH</th></tr></thead><tbody>
      ${Styles.FAMILIES.map(f => `<tr><td>${esc(f.name)}</td><td class="soft">${esc(f.examples)}</td>${['Ca', 'Cl', 'SO4'].map(k => `<td class="n num">${f.r[k][0]}–${f.r[k][1]}</td>`).join('')}<td class="n num">${f.r.ratio[0]}–${f.r.ratio[1]}</td><td class="n num">${f.r.pH[0].toFixed(1)}–${f.r.pH[1].toFixed(1)}</td></tr>`).join('')}
      </tbody></table></div>
      <p class="soft">Ions in mg L<sup>−1</sup>, ratio by mass, pH of a cooled mash sample. All families: Mg<sup>2+</sup> ${Styles.CAPS.Mg[0]}–${Styles.CAPS.Mg[1]} mg L<sup>−1</sup>, Na<sup>+</sup> ${Styles.CAPS.Na[0]}–${Styles.CAPS.Na[1]} mg L<sup>−1</sup>.</p>
    </section>
    <section class="card"><h2>Assumptions</h2><ol class="assume">${ASSUMPTIONS.map(a => `<li>${a}</li>`).join('')}</ol></section>
    <section class="card"><h2>Nomenclature</h2><div class="scroll"><table class="nomt"><thead><tr><th>Symbol</th><th>Definition</th><th>Unit</th></tr></thead><tbody>${nomRows}</tbody></table></div></section>
    <section class="card"><h2>References</h2><p class="soft">Articles and web pages were consulted for the values cited, not reviewed in full. Books state the parts consulted. “As cited in” marks a work known only through another source.</p><ol class="refs">${REF_LIST.map(([, t]) => `<li>${t.replace(/(https?:\/\/[^\s<]+?)(?=\s|\)?\s*\(accessed|$)/g, '<a href="$1" rel="noopener">$1</a>')}</li>`).join('')}</ol></section>
    </div>`;
  }
};

// ---------- Install (PWA) and offline ----------
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (welcomeMode() === 'install') welcome(); });
addEventListener('appinstalled', () => { installEvt = null; installedNow = true; render(); });
$('#install').onclick = () => ACT.install();
// Updates: a new worker installs in the background after any load. If it is ready within the first
// seconds after opening (nothing typed, no timer running), it is applied at once, so a plain reload
// brings the new version. Later, or mid-work, a banner stays until Reload is pressed.
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  const bootAt = Date.now();
  const busy = () => { const a = document.activeElement; return (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) || Object.values(cur()?.brewday?.timers || {}).some(t => t.pausedLeft == null && tLeft(t) > 0); };
  const apply = w => w.postMessage('skipWaiting');
  const offer = w => { if (Date.now() - bootAt < 15000 && !busy()) apply(w); else toast('New version of Brew lab available', () => apply(w), 'Reload', true); };
  navigator.serviceWorker.register('sw.js').then(reg => {
    if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w); });
    });
    const check = () => reg.update().catch(() => { });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
    setInterval(check, 60 * 60 * 1000);
  }).catch(() => { });
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloading) { reloading = true; location.reload(); } });
}

// ---------- Update note ----------
// Stays at the top of every page until closed. The version last acknowledged is kept on this device only.
// A new installation (no data yet) has nothing to compare with, so it starts without the note.
function newsNote() {
  const el = document.createElement('div');
  el.className = 'news noprint'; el.setAttribute('role', 'status');
  el.innerHTML = `<span><b>Updated to ${APP_VERSION}.</b> ${esc(NEWS.text)}</span><button data-act="closeNews">Close</button>`;
  return el;
}
const newsDue = () => Store.getLocal('newsSeen', null) !== APP_VERSION;

// ---------- Boot ----------
if (!Store.getLocal('newsSeen', null) && !Store.keys().length) Store.setLocal('newsSeen', APP_VERSION);
load(); render();
// Launch splash: name, purpose and a pulsing pint until tapped; the beer then fills and the app
// opens. Skipped when the app was in use within the last 30 min (removed by an inline script before
// first paint) and never shown over the install or Connect Drive screen.
(() => {
  const KEY = 'brewlab:lastActive';
  // Only real use counts: a reload without a tap or key press (such as an update) leaves it unchanged.
  let t = 0, used = false; const mark = () => { used = true; const n = Date.now(); if (n - t > 15000) { t = n; try { localStorage.setItem(KEY, String(n)); } catch { } } };
  addEventListener('pointerdown', mark, true); addEventListener('keydown', mark, true);
  document.addEventListener('visibilitychange', () => { if (used) { t = 0; mark(); } });
  const sp = $('#splash'); if (!sp) return;
  if (welcomeMode()) { sp.remove(); return; }
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let going = false;
  const go = () => {
    if (going) return; going = true;
    const out = () => { sp.classList.add('out'); setTimeout(() => sp.remove(), still ? 0 : 320); };
    if (still) return out();
    sp.classList.add('fill'); setTimeout(out, 600);
  };
  sp.addEventListener('click', go);
  const key = e => { if (!sp.isConnected) return removeEventListener('keydown', key); if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } };
  addEventListener('keydown', key);
})();
}
