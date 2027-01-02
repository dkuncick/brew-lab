// Run with: node --test tests/yeast.test.js
const test = require('node:test');
const assert = require('node:assert');
require('../site/app/strains.js');
require('../site/app/yeast.js');
const Y = globalThis.Yeast;
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: got ${a}, expected ${b} ± ${tol}`);
const V5 = 5 * 3.78541;

test('strain list: unique, sourced, hand-entered values kept', () => {
  const L = Y.STRAINS, s = id => L.find(x => x.id === id);
  assert.strictEqual(new Set(L.map(x => x.id)).size, L.length, 'ids unique');
  assert.strictEqual(L.filter(x => x.lab === 'White Labs').length, 179);
  assert.strictEqual(L.filter(x => x.lab === 'Wyeast').length, 87);
  for (const x of L.filter(x => x.lab !== 'Fermentis')) assert.match(x.url, /^https:\/\/(www\.whitelabs\.com\/yeast-single\?id=\d+&type=YEAST|wyeastlab\.com\/product\/[\w-]+\/)$/, x.id);
  for (const x of L) for (const a of [x.att, x.tempC]) if (a) assert.ok(a.length === 2 && (a[0] === null || a[0] <= a[1]), x.id);
  assert.deepStrictEqual([s('wlp004').name, s('wlp004').tempC, s('wy1007').tempC, s('wy1728').att], ['White Labs WLP004 Irish Ale', [18.3, 20], [13, 20], [69, 73]]);
  assert.strictEqual(s('wlp019').tempC, null, 'page without a temperature stays empty');
  near(Y.temps(s('wlp019'), 'ale', '').ferm, 20, 1e-9, 'no maker range: as without a strain');
  near(Y.temps(s('wlp059'), 'ale', '').ferm, 22.8, 1e-9, 'single temperature is not exceeded');
});

test('°P from SG', () => { near(Y.plato(1.060), 14.74, 0.02, 'P(1.060)'); near(Y.plato(1.040), 10.0, 0.05, 'P(1.040)'); });

test('pitch rates: 0.75 ale, 1.5 lager, steps only at the White Labs limits', () => {
  assert.strictEqual(Y.suggestRate('ale', 1.060), 'ale');
  assert.strictEqual(Y.suggestRate('ale', 1.075), 'aleStrong');
  assert.strictEqual(Y.suggestRate('lager', 1.060), 'lager');
  assert.strictEqual(Y.suggestRate('lager', 1.063), 'lagerHG');
  near(Y.cellsNeeded(0.75, 20, 1.0484), 180, 1, '20 L at 12 °P [B]');
});

test('dry yeast: maker dose, or cells needed with the sprinkle loss', () => {
  const d = Y.drySachets(V5, 11.5, 50, 80);
  assert.strictEqual(d.n, 1); near(d.gPerHL, 60.8, 0.1, 'g/hL'); assert.ok(!d.overMax);
  assert.strictEqual(Y.drySachetsCells(180, 11.5, 10, 'rehydrate'), 2);
  assert.strictEqual(Y.drySachetsCells(180, 11.5, 10, 'sprinkle'), 4);
});

test('liquid packs follow the maker rule', () => {
  const pp = c => Y.packById('pp').goodFor({ kind: 'ale', sg: 1.050, volL: V5, pitchC: 18.3, ...c });
  assert.deepStrictEqual([pp({}), pp({ pitchC: 10 }), pp({ sg: 1.075 }), pp({ sg: 1.075, pitchC: 10 }), pp({ volL: 2 * V5 }), pp({ volL: 24 }), pp({ pitchC: 16.11 }), pp({ pitchC: 16.7 })], [1, 2, 2, 3, 2, 1, 2, 1]);
  const wy = c => Y.packById('wy').goodFor({ kind: 'ale', sg: 1.050, volL: V5, pitchC: 18.3, ...c });
  assert.deepStrictEqual([wy({}), wy({ sg: 1.060 }), wy({ pitchC: 13 }), wy({ kind: 'lager' })], [1, null, null, null]);
  assert.strictEqual(Y.packById('other').goodFor({}), null);
});

test('pitch temperature: 2 °F below fermentation, inside the maker range', () => {
  const s = id => Y.STRAINS.find(x => x.id === id);
  near(Y.temps(s('wy1007'), 'ale', 18).pitch, 18 - 2 / 1.8, 1e-9, '1007 at 18 °C');
  near(Y.temps(s('wlp004'), 'ale', 18.33).pitch, 18.3, 1e-9, 'WLP004 at 65 °F stays in range');
  near(Y.temps(s('wlp004'), 'ale', '').ferm, 18.3 + 2 / 1.8, 1e-9, 'WLP004 default');
  assert.deepStrictEqual(Y.temps(s('s04'), 'ale', ''), { ferm: 18, pitch: 18, set: false });
  near(Y.temps(null, 'lager', '').pitch, 10 - 2 / 1.8, 1e-9, 'no strain, lager');
});

test('starter: extract, growth by aeration, smallest plan', () => {
  near(Y.dmeFor(1.5, 1.037), 150, 1e-9, 'DME for 1.5 L at 1.037 [g]');
  const end = (L, air) => Y.runStarter(100, [{ L, sg: 1.036, air }]).cells;
  near(end(1, 'none'), 152, 0.5, '1 L, no agitation'); near(end(2, 'none'), 205, 0.5, '2 L, no agitation');
  near(end(1, 'shake'), 204, 0.5, '1 L, shaken: twice the new cells');
  near(Y.runStarter(79, [{ L: 1.5, sg: 1.037, air: 'stir' }]).steps[0].grow, 210, 0.1, 'stir, x < 1.4 B/g');
  near(Y.growthStir(2), 0.99, 1e-9, 'g(2) stir'); assert.strictEqual(Y.growthStir(4), 0);
  assert.strictEqual(Y.growthUnstirred(400), 0);
  assert.deepStrictEqual(Y.planStarter(79, 279, 'stir', 2).map(s => s.L), [1.5]);
  assert.deepStrictEqual(Y.planStarter(300, 279, 'stir', 2), []);
});

test('timeline counts back from the pitch time', () => {
  const tl = Y.timeline('2026-12-26T18:00', [{ L: 1, sg: 1.037, air: 'stir' }, { L: 2, sg: 1.037, air: 'none' }], 24);
  const h = tl.map(e => (new Date('2026-12-26T18:00') - e.at) / 3600000);
  assert.deepStrictEqual(h, [96, 72, 24, 0]);
});

test('slurry: 14 days and 90 % viability', () => {
  const s = Y.slurryCheck(200, 1, '', '2026-12-16', '2026-12-26');
  near(s.cells, 180, 1e-9, 'no measurement: 90 %'); assert.ok(!s.tooOld && !s.tooWeak && !s.measured);
  assert.ok(Y.slurryCheck(200, 1, '', '2026-12-10', '2026-12-26').tooOld);
  assert.ok(Y.slurryCheck(200, 1, 85, '2026-12-16', '2026-12-26').tooWeak);
});

test('apparent attenuation', () => near(Y.apparentAttenuation(1.060, 1.015), 75, 1e-9, 'AA'));

test('fermentation schedule: defaults, rest gravity, entries and fridge numbers', () => {
  const F = f => (f - 32) / 1.8, wlp004 = Y.STRAINS.find(x => x.id === 'wlp004');
  const t = Y.temps(wlp004, 'ale', F(65)), d = Y.schedule(t, {}, 1.050, wlp004.att);
  // Mean attenuation 71.5 %: FG 1.01425, one third of the drop left at 1.0262
  assert.deepStrictEqual(Y.fridgeParams(d), { pitch: '65', hold: '65', ramp: '24', rise: '5', rest: '48', crash: '35', sg: '1.026', brix: '0' });
  assert.deepStrictEqual(Y.scheduleErrors(d), []);
  const s = Y.schedule(Y.temps(null, 'ale', F(66)), { pitchC: F(63), rampH: 36, restSG: 1.02, restBrix: 9.1, riseC: 0, restH: 24, crashC: F(38) }, null, null);
  assert.deepStrictEqual(Y.fridgeParams(s), { pitch: '63', hold: '66', ramp: '36', rise: '0', rest: '24', crash: '38', sg: '1.020', brix: '9.1' });
  assert.strictEqual(Y.schedule(t, {}, null, wlp004.att).restSG, null, 'no original gravity: no default');
  assert.strictEqual(Y.schedule(t, {}, 1.002, wlp004.att).restSG, null, 'unfinished grain bill: no default');
  assert.strictEqual(Y.fridgeParams(Y.schedule(t, {}, 1.002, wlp004.att)).sg, '0');
  assert.ok(Y.schedule(t, {}, 1.020, wlp004.att).restSG > 1);
  assert.strictEqual(Y.schedule(t, {}, 1.05, [null, 75]).restSG, 1.025, 'attenuation given as a maximum only');
  for (const [e, name] of [[{ pitchC: F(20) }, 'pitch temperature'], [{ riseC: 30 }, 'rest rise'], [{ riseC: -1 }, 'rest rise'], [{ rampH: 0 }, 'ferment ramp time'], [{ crashC: F(31) }, 'cold crash temperature'], [{ restSG: 1026 }, 'rest start gravity']])
    assert.deepStrictEqual(Y.scheduleErrors(Y.schedule(t, e, 1.05, null)), [name]);
});

test('Brix log: rest value and three equal days', () => {
  const L = a => a.map(([t, value], i) => ({ id: i, t, value })), m = (a, rest) => Y.brixMarks(L(a), rest);
  assert.deepStrictEqual(m([['2027-01-03T09:00', 12], ['2027-01-04T09:00', 9.1], ['2027-01-05T09:00', 8.9]], 9.1), { 1: ['rest'] }, 'first at or below');
  assert.deepStrictEqual(m([['2027-01-03T09:00', 5]], null), {}, 'no rest value: no mark');
  const run = [['2027-01-30T22:00', 7.2], ['2027-01-31T06:00', 7.2], ['2027-02-01T20:00', 7.2], ['2027-02-02T09:00', 7.2]];
  assert.deepStrictEqual(m(run, null), { 2: ['same'] }, 'marked once, across a month end and uneven hours');
  assert.deepStrictEqual(m(run, 7.2), { 0: ['rest'], 2: ['same'] });
  assert.deepStrictEqual(m([...run].reverse(), null), { 1: ['same'] }, 'entry order does not matter');
  assert.deepStrictEqual(m([['2027-01-03T08:00', 7], ['2027-01-03T12:00', 7], ['2027-01-03T18:00', 7]], null), {}, 'three readings on one day');
  assert.deepStrictEqual(m([['2027-01-03T08:00', 7], ['2027-01-04T08:00', 7], ['2027-01-06T08:00', 7]], null), {}, 'skipped day');
  assert.deepStrictEqual(m([['2027-01-03T08:00', 7], ['2027-01-04T08:00', 7], ['2027-01-04T20:00', 6.9], ['2027-01-05T08:00', 7]], null), {}, 'changed value');
  assert.deepStrictEqual(m([['', 7], ['2027-01-04T08:00', ''], ['2027-01-05T08:00', 7]], null), {}, 'incomplete entries');
});
