// Bitterness, strike temperature, calibration back-calculation and style families.
const test = require('node:test');
const assert = require('node:assert');
require('../site/app/chem.js');
require('../site/app/styles.js');
const C = globalThis.Chem, S = globalThis.Styles;
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);

test('Tinseth and Rager for a two-addition boil', () => {
  // 21 L cooled post-boil, boil gravity 1.048, 60 min boil.
  const hops = [{ alpha: 12, g: 28, use: 'Boil', min: 60 }, { alpha: 4.5, g: 28, use: 'Boil', min: 15 }];
  const r = C.ibu(hops, 21, 1.048, 60);
  // Tinseth 60 min: U = 1.65·0.000125^0.048·(1−e^−2.4)/4.15
  const u60 = 1.65 * Math.pow(0.000125, 0.048) * (1 - Math.exp(-2.4)) / 4.15;
  near(r.rows[0].uT, u60, 1e-12, 'Tinseth U(60)');
  near(r.rows[0].tinseth, u60 * 0.12 * 28 * 1000 / 21, 1e-9, 'Tinseth IBU(60)');
  near(r.rows[0].uR, 0.1811 + 0.1386 * Math.tanh((60 - 31.32) / 18.27), 1e-12, 'Rager U(60)');
  assert.ok(r.rager > r.tinseth, 'Rager reads higher than Tinseth here');
});

test('whirlpool and dry hops add no boil IBU; first wort counts as full boil', () => {
  const base = { alpha: 10, g: 20 };
  const r = C.ibu([{ ...base, use: 'Whirlpool', min: 20 }, { ...base, use: 'Dry hop', min: 4 }, { ...base, use: 'First wort', min: 0 }, { ...base, use: 'Boil', min: 90 }], 20, 1.050, 90);
  assert.strictEqual(r.rows[0].tinseth, 0); assert.strictEqual(r.rows[1].tinseth, 0);
  near(r.rows[2].tinseth, r.rows[3].tinseth, 1e-12, 'first wort = full boil');
});

test('Rager gravity adjustment above 1.050 only', () => {
  const h = [{ alpha: 10, g: 30, use: 'Boil', min: 60 }];
  near(C.ibu(h, 20, 1.050, 60).rager, C.ibu(h, 20, 1.040, 60).rager, 1e-12, 'no GA below 1.050');
  near(C.ibu(h, 20, 1.090, 60).rager, C.ibu(h, 20, 1.050, 60).rager / 1.2, 1e-9, 'GA = 0.2 at 1.090');
});

test('Palmer strike temperature: 152 °F mash, 68 °F grain, 1.5 qt/lb → 163.2 °F', () => {
  const F = c => c * 9 / 5 + 32, Cc = f => (f - 32) * 5 / 9;
  const LpkgPerQtLb = 0.946353 / 0.453592;
  near(F(C.strikeTemp(Cc(152), Cc(68), 1.5 * LpkgPerQtLb)), 152 + 0.2 / 1.5 * 84, 1e-9, 'strike');
  near(C.strikeTemp(Cc(152), Cc(68), 1.5 * LpkgPerQtLb, 1) - C.strikeTemp(Cc(152), Cc(68), 1.5 * LpkgPerQtLb), 1, 1e-12, 'allowance adds');
});

test('calibration recovers the equipment that generated a batch', () => {
  const eq = { effPct: 70, boilOffLph: 4.5, kettleLossL: 2.5, shrinkPct: 4, absorbLpkg: 1, mashDeadL: 0.4, thicknessLpkg: 3.1 };
  const grains = [{ kg: 4, ppg: 37 }, { kg: 0.5, ppg: 34 }];
  const v = C.volumes(eq, 4.5, 19, 60), g = C.gravity(grains, eq.effPct, v);
  const cal = C.calibrate(grains, { og: g.og, postHotL: v.postHot, preHotL: v.preHot, fermL: 19 }, eq, 60);
  near(cal.effPct, 70, 1e-6, 'efficiency');
  near(cal.boilOffLph, 4.5, 1e-9, 'boil-off');
  near(cal.kettleLossL, 2.5, 1e-9, 'kettle loss');
});

test('style families: ranges ordered, targets inside ranges, style names mapped', () => {
  for (const f of S.FAMILIES) {
    for (const k of ['Ca', 'Cl', 'SO4', 'ratio', 'pH']) assert.ok(f.r[k][0] < f.r[k][1], `${f.id} ${k}`);
    for (const k of ['Ca', 'Cl', 'SO4', 'ratio', 'pH']) assert.ok(f.why[k], `${f.id} reason ${k}`);
    const t = S.targets(f);
    for (const k of ['Ca', 'Cl', 'SO4']) assert.ok(t[k] >= f.r[k][0] && t[k] <= f.r[k][1], `${f.id} target ${k}`);
    assert.deepStrictEqual(f.r.pH, [5.2, 5.6]); assert.strictEqual(+S.mid(f.r.pH).toFixed(2), 5.4);
    assert.ok(t.Mg === '' && t.Na === '', `${f.id}: no default Mg²⁺ or Na⁺ target`);
    // Gypsum and calcium chloride alone keep every ion inside the family's range.
    const p = C.profile({}, C.solveSalts(t, {}, ['gyp', 'cacl', 'eps', 'nacl'], 28.4), 28.4);
    for (const k of ['Ca', 'Cl', 'SO4']) assert.ok(p[k] >= f.r[k][0] && p[k] <= f.r[k][1], `${f.id} result ${k} ${p[k]}`);
    const ratio = t.SO4 / t.Cl;
    assert.ok(ratio >= f.r.ratio[0] - 0.05 && ratio <= f.r.ratio[1] + 0.05, `${f.id} ratio ${ratio}`);
  }
  assert.strictEqual(S.guess('Düsseldorf Altbier'), 'amberBitter');
  assert.strictEqual(S.guess('Dry Irish Stout'), 'darkRoast');
  assert.strictEqual(S.guess('Munich Dunkel'), 'darkMalty');
  assert.strictEqual(S.guess('American Pale Ale'), 'paleHoppy');
  assert.strictEqual(S.guess(''), '');
});
