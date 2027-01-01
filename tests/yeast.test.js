// Run with: node --test tests/yeast.test.js
const test = require('node:test');
const assert = require('node:assert');
require('../site/app/yeast.js');
const Y = globalThis.Yeast;
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: got ${a}, expected ${b} ± ${tol}`);
const V5 = 5 * 3.78541;

test('°P from SG', () => { near(Y.plato(1.060), 14.74, 0.02, 'P(1.060)'); near(Y.plato(1.040), 10.0, 0.05, 'P(1.040)'); });

test('S-04 extract stout, OG 1.060, 5 gal: cells and sachets', () => {
  assert.strictEqual(Y.suggestRate('ale', 1.060), 'aleHG');
  near(Y.cellsNeeded(1.0, V5, 1.060), 279, 1, 'cells needed [B]');
  const d = Y.drySachets(V5, 11.5, 50, 80);
  assert.strictEqual(d.n, 1); near(d.gPerHL, 60.8, 0.1, 'g/hL'); assert.ok(!d.overMax);
});

test('liquid yeast: cells per pack by maker', () => {
  const wl = Y.labFor('White Labs', ''), wy = Y.labFor('Wyeast', '');
  assert.strictEqual(wl.packB, 150); assert.strictEqual(wy.packB, 100);
  assert.strictEqual(Y.labFor('', 'WLP036 Alt').name, 'White Labs'); assert.strictEqual(Y.labFor('Imperial', 'A01'), null);
});

test('starter: DME and Troester stir-plate growth', () => {
  near(Y.dmeFor(1.5, 1.037), 150, 0.2, 'White Labs: 150 g DME in 1.5 L at 1.037');
  near(Y.extractFor(1, 1.037), 1037 * Y.plato(1.037) / 100, 1e-9, 'extract in 1 L [g]');
  near(Y.extractFor(1, 1.037), 96.1, 0.2, 'extract in 1 L at 1.037 [g]');
  const r = Y.runStarter(79, [{ L: 1.5, sg: 1.037, air: 'stir' }]);
  near(r.steps[0].grow, 1.4 * 1.5 * 96.1, 0.5, 'growth at x < 1.4 B/g');
  near(Y.growthPerG(2, 'stir'), 0.99, 1e-9, 'g(2) stir'); assert.strictEqual(Y.growthPerG(4, 'stir'), 0);
  const plan = Y.planStarter(79, 279, 'stir', 2);
  assert.deepStrictEqual(plan.map(s => s.L), [1.5]);
  assert.deepStrictEqual(Y.planStarter(79, 279, 'stir', ''), [], 'no flask size, no plan');
});

test('timeline counts back from the pitch time', () => {
  const tl = Y.timeline('2026-12-26T18:00', [{ L: 1, sg: 1.037, air: 'stir' }, { L: 2, sg: 1.037, air: 'none' }], 24);
  const h = tl.map(e => (new Date('2026-12-26T18:00') - e.at) / 3600000);
  assert.deepStrictEqual(h, [120, 96, 72, 24, 0]);
});

test('slurry cells and attenuation', () => {
  near(Y.slurryCells(200, 1.2, 0.9).cells, 216, 1e-6, 'slurry cells');
  assert.ok(Number.isNaN(Y.slurryCells(200, 1.2, 0).cells), 'no count without a measured viability');
  assert.strictEqual(Y.drySachets(V5, 11.5, NaN, NaN), null, 'no sachets without a dose');
  near(Y.apparentAttenuation(1.060, 1.015), 75, 1e-9, 'AA');
});
