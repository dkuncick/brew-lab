// Run with: node --test tests/
// Checks the chemistry engine against the worked examples used when the app was designed.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
require('../site/app/chem.js');
const C = globalThis.Chem;
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: got ${a}, expected ${b} ± ${tol}`);

test('Märzen worked example: 15 L RO mash, 2 g CaCl₂·2H₂O + 1 g gypsum', () => {
  const grains = [
    { kg: 1.0, b: 40, pHDI: 5.75 }, // Pilsner
    { kg: 1.5, b: 45, pHDI: 5.65 }, // Vienna
    { kg: 2.5, b: 50, pHDI: 5.55 }, // Munich
    { kg: 0.25, b: 60, pHDI: 5.00 }, // CaraMunich
  ];
  const ions = C.profile({}, { cacl: 2, gyp: 1 }, 15);
  near(ions.Ca, 51.9, 0.1, 'Ca²⁺ [mg/L]');
  const m = { grains, V: 15, Ca: ions.Ca, Mg: 0, alk: 0, srcPH: 7 };
  near(C.predictPH(m, 0, 'lactic'), 5.53, 0.005, 'pHₘ without acid');
  near(C.beta(m, 5.4, 0, 'lactic'), 247.5, 0.05, 'β [mEq/pH]');
  const d = C.doseFor(m, 5.4, 'lactic');
  const mL = d.acidMmol / C.acidById('lac88').mmolPerUnit;
  assert.strictEqual(mL.toFixed(1), '2.8', `lactic 88% dose: ${mL} mL`);
  near(C.predictPH(m, d.acidMmol, 'lactic'), 5.40, 0.002, 'pHₘ with the dose');
});

test('RO build per US gallon: 0.5 g CaCl₂·2H₂O + 0.25 g gypsum', () => {
  const p = C.profile({}, { cacl: 0.5, gyp: 0.25 }, C.L_GAL);
  near(p.Ca, 51, 1, 'Ca²⁺'); near(p.Cl, 64, 1, 'Cl⁻'); near(p.SO4, 37, 1, 'SO₄²⁻');
});

test('salt solve reproduces an exactly reachable target', () => {
  const V = 28.4;
  const target = C.profile({}, { cacl: 3.75, gyp: 1.9 }, V);
  const sol = C.solveSalts({ Ca: target.Ca, Cl: target.Cl, SO4: target.SO4, Mg: '', Na: '' }, {}, ['gyp', 'cacl', 'eps', 'nacl'], V);
  near(sol.cacl, 3.75, 0.01, 'CaCl₂ [g]'); near(sol.gyp, 1.9, 0.01, 'gypsum [g]');
  assert.ok(sol.eps < 1e-6 && sol.nacl < 1e-6, 'no unneeded salts');
});

test('acidulated malt: lactic acid content and its effect on mash pH', () => {
  // 1 kg at 3 % lactic acid = 30 g / 90.08 g/mol = 333.0 mmol
  const sauer = { kg: 1, b: 40, pHDI: 5.75, kind: 'acid', acidPct: 3 };
  const t = C.terms({ grains: [sauer], V: 0, alk: 0 }, 5.7);
  near(t.lacMmol, 333.04, 0.01, 'lactic acid [mmol]');
  // Acidity to pH 5.7; Troester (2009) titrated 315 and 358 mEq/kg
  assert.ok(-t.sum > 315 && -t.sum < 358, `acidity to pH 5.7: ${-t.sum} mEq/kg`);
  // The lactic acid in the malt acts like the same amount added as liquid acid
  const base = { kg: 4.85, b: 40, pHDI: 5.75 }, m = { V: 15, Ca: 0, Mg: 0, alk: 0, srcPH: 7 };
  const inMalt = C.predictPH({ ...m, grains: [base, { ...sauer, kg: 0.15 }] }, 0, 'lactic');
  const asLiquid = C.predictPH({ ...m, grains: [base, { ...sauer, kg: 0.15, acidPct: 0 }] }, 0.15 * 30000 / 90.08, 'lactic');
  near(inMalt, asLiquid, 1e-9, 'pHₘ, acid in malt vs liquid');
  assert.ok(inMalt < 5.55, `3 % acidulated malt lowers pHₘ: ${inMalt}`);
});

test('malt defaults: Water Table 9 means, interpolated between colors, held beyond them', () => {
  const e = (k, L) => C.estimateMalt(k, L);
  assert.deepStrictEqual(e('base', 2), { pHDI: 5.68, b: 40 });
  assert.deepStrictEqual(e('base', 10), { pHDI: 5.53, b: 36 });
  assert.deepStrictEqual(e('base', 27), e('base', 10), 'darker kilned malts: nearest value');
  assert.deepStrictEqual(e('crystal', 60), { pHDI: 4.67, b: 47 });
  assert.deepStrictEqual(e('crystal', 10), e('crystal', 20));
  near(e('crystal', 50).pHDI, (4.765 + 4.665) / 2, 0.006, 'caramel 50 °L');
  assert.deepStrictEqual(e('roast', 500), { pHDI: 4.51, b: 42 });
  assert.deepStrictEqual(e('acid', 2), e('base', 2));
  assert.strictEqual(C.maltBasis('base', 1.6), 'table'); assert.strictEqual(C.maltBasis('base', 27), 'near');
  assert.strictEqual(C.maltBasis('roast', 350), 'table'); assert.strictEqual(C.maltBasis('adjunct', 2), 'none');
});

test('calcium chloride purity: same ions, more grams', () => {
  const t = { Ca: 60, Mg: '', Na: '', Cl: 60, SO4: 60 }, on = ['gyp', 'cacl', 'eps', 'nacl'], V = 28.4;
  const pure = C.solveSalts(t, {}, on, V), p77 = C.solveSalts(t, {}, on, V, { cacl: 0.77 });
  near(p77.cacl, pure.cacl / 0.77, 1e-6, 'CaCl₂ weighed [g]'); near(p77.gyp, pure.gyp, 1e-6, 'gypsum [g]');
  const a = C.profile({}, pure, V), b = C.profile({}, p77, V, { cacl: 0.77 });
  near(a.Ca, b.Ca, 1e-6, 'Ca²⁺'); near(a.Cl, b.Cl, 1e-6, 'Cl⁻');
});

test('Epsom salt and table salt need a Mg²⁺ or Na⁺ target', () => {
  const on = ['gyp', 'cacl', 'eps', 'nacl'], t = { Ca: 50, Cl: 90, SO4: 120 };
  for (const x of ['', 0]) { const s = C.solveSalts({ ...t, Mg: x, Na: x }, {}, on, 28.4); assert.strictEqual(s.eps, 0); assert.strictEqual(s.nacl, 0); }
  const s = C.solveSalts({ ...t, Mg: 10, Na: 10 }, {}, on, 28.4); assert.ok(s.eps > 0 && s.nacl > 0);
});

test('service worker cache version follows the app version', () => {
  const app = fs.readFileSync(path.join(__dirname, '../site/app/app.js'), 'utf8');
  const sw = fs.readFileSync(path.join(__dirname, '../site/app/sw.js'), 'utf8');
  const v = app.match(/APP_VERSION = '([^']+)'/)[1];
  assert.ok(sw.includes(`const VERSION = 'brewlab-${v}'`), 'bump VERSION in sw.js together with APP_VERSION in app.js');
  assert.strictEqual(app.match(/NEWS = \{ version: '([^']+)'/)[1], v, 'write a new NEWS line in app.js for each version');
});
