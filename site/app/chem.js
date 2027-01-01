// Brewing chemistry engine. Pure functions, SI units inside:
// volume L, mass kg, concentration mg/L, amount mmol or mEq, temperature °C.
(function (g) {
  'use strict';

  const M = { Ca: 40.078, Mg: 24.305, Na: 22.990, Cl: 35.453, SO4: 96.06, HCO3: 61.017, OH: 17.007 };
  const IONS = ['Ca', 'Mg', 'Na', 'Cl', 'SO4'];
  const CHARGE = { Ca: 2, Mg: 2, Na: 1, Cl: 1, SO4: 2, HCO3: 1 };

  // Salts: molar mass and moles of each ion per mole of salt.
  const SALTS = [
    { id: 'gyp', name: 'Gypsum', formula: 'CaSO₄·2H₂O', mw: 172.17, nu: { Ca: 1, SO4: 1 } },
    { id: 'cacl', name: 'Calcium chloride', formula: 'CaCl₂·2H₂O', mw: 147.01, nu: { Ca: 1, Cl: 2 } },
    { id: 'eps', name: 'Epsom salt', formula: 'MgSO₄·7H₂O', mw: 246.47, nu: { Mg: 1, SO4: 1 } },
    { id: 'nacl', name: 'Table salt', formula: 'NaCl', mw: 58.44, nu: { Na: 1, Cl: 1 } },
    { id: 'soda', name: 'Baking soda', formula: 'NaHCO₃', mw: 84.007, nu: { Na: 1, HCO3: 1 }, alkali: true },
    { id: 'lime', name: 'Slaked lime', formula: 'Ca(OH)₂', mw: 74.093, nu: { Ca: 1, OH: 2 }, alkali: true },
  ];
  // φ: mg of ion per g of salt
  for (const s of SALTS) { s.phi = {}; for (const k in s.nu) s.phi[k] = 1000 * s.nu[k] * M[k] / s.mw; }
  const saltById = id => SALTS.find(s => s.id === id);

  // Acids. mmolPerUnit: per mL for liquids.
  const ACIDS = [
    { id: 'lac88', name: 'Lactic acid 88%', unit: 'mL', mmolPerUnit: 1.206 * 0.88 / 90.08 * 1000, kind: 'lactic' },
    { id: 'phos10', name: 'Phosphoric acid 10%', unit: 'mL', mmolPerUnit: 1.053 * 0.10 / 97.995 * 1000, kind: 'phosphoric' },
    { id: 'phos85', name: 'Phosphoric acid 85%', unit: 'mL', mmolPerUnit: 1.685 * 0.85 / 97.995 * 1000, kind: 'phosphoric' },
  ];
  const acidById = id => ACIDS.find(a => a.id === id) || ACIDS[0];

  const pK = { c1: 6.35, c2: 10.33, lac: 3.86, p1: 2.15, p2: 7.20, p3: 12.35 };

  // Carbonate: fractions and charge per mole of total carbonate
  function carb(pH) {
    const h = 10 ** -pH, k1 = 10 ** -pK.c1, k2 = 10 ** -pK.c2;
    const d = h * h + h * k1 + k1 * k2;
    const a1 = h * k1 / d, a2 = k1 * k2 / d;
    return { a0: h * h / d, a1, a2, q: -(a1 + 2 * a2) };
  }
  // dissociated fraction (protons released per mole) of an acid at pH
  function acidFrac(kind, pH) {
    if (kind === 'phosphoric') {
      const h = 10 ** -pH, k1 = 10 ** -pK.p1, k2 = 10 ** -pK.p2, k3 = 10 ** -pK.p3;
      const d = h ** 3 + h * h * k1 + h * k1 * k2 + k1 * k2 * k3;
      return (h * h * k1 + 2 * h * k1 * k2 + 3 * k1 * k2 * k3) / d;
    }
    return 1 / (1 + 10 ** (pK.lac - pH)); // lactic
  }

  // Total carbonate (mmol/L) from alkalinity (ppm as CaCO3) and pH
  function totalCarbonate(alkPpm, pH) {
    if (!(alkPpm > 0)) return 0;
    const alk = alkPpm / 50.04; // mEq/L
    const h = 10 ** -pH * 1000, oh = 10 ** (pH - 14) * 1000; // mmol/L
    const c = carb(pH);
    return Math.max(0, (alk - oh + h) / (-c.q));
  }

  // ---- Malt defaults by type and color (replace with measurements) ----
  // kind: base | crystal | roast | acid | adjunct
  // Means of the samples at each color in Palmer & Kaminski, Water (2013), ch. 5, Table 9, p. 87
  // (titrations by Troester and Bies et al.): [color °L, distilled-water pH, buffering mEq/(kg·pH)].
  // Between tabulated colors: linear interpolation. Beyond them: the nearest tabulated value.
  const MALT_TABLE = {
    base: [[2, 5.68, 40.3], [10, 5.53, 35.95]],
    crystal: [[20, 5.015, 33.6], [40, 4.765, 42.05], [60, 4.665, 47.4], [120, 4.71, 53.85]],
    roast: [[300, 4.55, 43.65], [500, 4.51, 42.45]],
  };
  // How a default was obtained. table: color inside the tabulated range; near: outside it, nearest value used;
  // none: type not in the table, working value without a source.
  function maltBasis(kind, L) {
    const t = MALT_TABLE[kind === 'acid' ? 'base' : kind];
    if (!t) return 'none';
    return kind !== 'acid' && L >= t[0][0] - 0.5 && L <= t[t.length - 1][0] + 0.5 ? 'table' : 'near';
  }
  function estimateMalt(kind, L) {
    L = +L || 0;
    if (kind === 'adjunct') return { pHDI: 6.00, b: 15 }; // not in the table, no source
    if (kind === 'acid') L = 2; // pale base malt; its lactic acid is counted separately
    const t = MALT_TABLE[kind] || MALT_TABLE.base;
    let i = 0; while (i < t.length - 2 && L > t[i + 1][0]) i++;
    const [La, pa, ba] = t[i], [Lb, pb, bb] = t[i + 1], x = Math.min(1, Math.max(0, (L - La) / (Lb - La)));
    return { pHDI: +(pa + (pb - pa) * x).toFixed(2), b: Math.round(ba + (bb - ba) * x) };
  }

  // ---- Water profile from source + salts ----
  // salts: {id: grams as weighed}, V: L. Returns mg/L of Ca Mg Na Cl SO4 HCO3.
  // purity: {id: mass fraction of the named salt in the product}; 1 when not given.
  const pureFrac = (purity, id) => purity?.[id] > 0 ? +purity[id] : 1;
  function profile(source, salts, V, purity) {
    const out = { Ca: +source.Ca || 0, Mg: +source.Mg || 0, Na: +source.Na || 0, Cl: +source.Cl || 0, SO4: +source.SO4 || 0, HCO3: 0 };
    if (!(V > 0)) return out;
    for (const s of SALTS) {
      const gr = +salts[s.id] || 0;
      if (!gr) continue;
      for (const k in s.phi) if (k in out) out[k] += s.phi[k] * gr * pureFrac(purity, s.id) / V;
    }
    return out;
  }
  // residual alkalinity, mEq/L
  function residualAlk(alkMeqL, Ca, Mg) { return alkMeqL - (Ca / M.Ca * 2) / 3.5 - (Mg / M.Mg * 2) / 7; }

  // ---- Salt solve: weighted non-negative least squares over subsets ----
  function solveLS(A, b) { // A: rows x cols; least squares via normal equations with tiny ridge
    const n = A[0].length, N = [], r = [];
    for (let i = 0; i < n; i++) { N.push(new Array(n).fill(0)); r.push(0); }
    for (let k = 0; k < A.length; k++) for (let i = 0; i < n; i++) {
      r[i] += A[k][i] * b[k];
      for (let j = 0; j < n; j++) N[i][j] += A[k][i] * A[k][j];
    }
    for (let i = 0; i < n; i++) N[i][i] += 1e-9;
    for (let i = 0; i < n; i++) { // Gauss-Jordan
      let p = i; for (let k = i + 1; k < n; k++) if (Math.abs(N[k][i]) > Math.abs(N[p][i])) p = k;
      [N[i], N[p]] = [N[p], N[i]]; [r[i], r[p]] = [r[p], r[i]];
      const d = N[i][i]; if (Math.abs(d) < 1e-14) return null;
      for (let j = 0; j < n; j++) N[i][j] /= d; r[i] /= d;
      for (let k = 0; k < n; k++) if (k !== i) { const f = N[k][i]; if (f) { for (let j = 0; j < n; j++) N[k][j] -= f * N[i][j]; r[k] -= f * r[i]; } }
    }
    return r;
  }
  // target: {Ca..SO4 mg/L}; source: same; enabled: [saltId]; V: L total. Returns {id: grams as weighed}.
  // Epsom salt and table salt are used only when a Mg²⁺ or Na⁺ target is set.
  function solveSalts(target, source, enabled, V, purity) {
    const needs = { eps: 'Mg', nacl: 'Na' };
    const ids = enabled.filter(id => { const s = saltById(id); return s && !s.alkali && (!needs[id] || +target[needs[id]] > 0); });
    const res = {}; for (const s of SALTS) res[s.id] = 0;
    if (!ids.length || !(V > 0)) return res;
    const rows = IONS.filter(k => target[k] !== '' && target[k] != null && !isNaN(+target[k]));
    const w = rows.map(k => 1 / Math.max(+target[k], 10));
    const Afull = rows.map((k, i) => ids.map(id => (saltById(id).phi[k] || 0) * pureFrac(purity, id) / V * w[i]));
    const bfull = rows.map((k, i) => ((+target[k]) - (+source[k] || 0)) * w[i]);
    let best = null, bestErr = Infinity;
    for (let mask = 1; mask < (1 << ids.length); mask++) {
      const cols = ids.map((_, j) => j).filter(j => mask & (1 << j));
      const A = Afull.map(r => cols.map(j => r[j]));
      const x = solveLS(A, bfull);
      if (!x || x.some(v => v < -1e-9)) continue;
      let err = 0;
      for (let k = 0; k < A.length; k++) { let s = 0; for (let j = 0; j < cols.length; j++) s += A[k][j] * x[j]; err += (s - bfull[k]) ** 2; }
      err += 1e-6 * cols.length; // prefer fewer salts on ties
      if (err < bestErr) { bestErr = err; best = { cols, x }; }
    }
    // zero additions if nothing helps
    const err0 = bfull.reduce((a, v) => a + v * v, 0);
    if (best && bestErr < err0) best.cols.forEach((j, i) => { res[ids[j]] = Math.max(0, best.x[i]); });
    return res;
  }

  // ---- Volumes (batch sparge) ----
  // eq: equipment in SI. grainKg, batchL, boilMin
  function volumes(eq, grainKg, batchL, boilMin) {
    const s = (+eq.shrinkPct || 0) / 100;
    const postCold = batchL + (+eq.kettleLossL || 0);
    const postHot = postCold / (1 - s);
    const boilOff = (+eq.boilOffLph || 0) * (boilMin / 60);
    const preHot = postHot + boilOff;
    const preCold = preHot * (1 - s);
    const absorbed = grainKg * (+eq.absorbLpkg || 0);
    const total = preHot + absorbed + (+eq.mashDeadL || 0);
    const mash = Math.min(total, grainKg * (+eq.thicknessLpkg || 0));
    const sparge = Math.max(0, total - mash);
    const mashFill = mash + grainKg * 0.67; // L, grain displacement ~0.67 L/kg
    return { postCold, postHot, boilOff, preHot, preCold, absorbed, total, mash, sparge, mashFill };
  }

  // ---- Gravity and color ----
  const KG_LB = 2.20462, L_GAL = 3.78541;
  function gravity(grains, effPct, v) {
    let pts = 0, mcu = 0;
    for (const gr of grains) {
      const lb = (+gr.kg || 0) * KG_LB;
      pts += lb * (+gr.ppg || 0);
      mcu += lb * (+gr.L || 0);
    }
    const ext = pts * (effPct / 100); // gravity points × gal
    const og = v.postCold > 0 ? 1 + ext / (v.postCold / L_GAL) / 1000 : 1;
    const pre = v.preCold > 0 ? 1 + ext / (v.preCold / L_GAL) / 1000 : 1;
    // Morey on batch (into fermenter) volume approximated by post-boil cold
    const srm = v.postCold > 0 ? 1.4922 * (mcu / (v.postCold / L_GAL)) ** 0.6859 : 0;
    return { og, pre, srm };
  }
  // SRM to sRGB (approximation of the standard color chart)
  function srmColor(srm) {
    const s = Math.max(1, Math.min(40, srm || 1));
    const stops = [[1, [255, 230, 153]], [2, [255, 216, 120]], [3, [255, 202, 90]], [4, [255, 191, 66]], [6, [251, 177, 35]], [8, [248, 166, 0]], [10, [229, 133, 0]], [13, [207, 105, 0]], [17, [176, 75, 0]], [20, [152, 56, 0]], [24, [120, 32, 0]], [29, [93, 19, 0]], [35, [74, 12, 0]], [40, [54, 8, 0]]];
    let i = 0; while (i < stops.length - 2 && s > stops[i + 1][0]) i++;
    const [a, ca] = stops[i], [b, cb] = stops[i + 1], t = (s - a) / (b - a);
    const c = ca.map((x, j) => Math.round(x + (cb[j] - x) * t));
    return `rgb(${c[0]},${c[1]},${c[2]})`;
  }

  // ---- Mash pH proton balance ----
  // m: { grains:[{kg,pHDI,b,kind,acidPct}], V (mash water L), Ca, Mg (mg/L in mash water),
  //      alk (source ppm as CaCO3), srcPH, sodaMmol, limeMmol (in mash) }
  // Returns Z terms (mEq, + = protons taken up) at pH, excluding added liquid acid.
  function terms(m, pH) {
    let Zmalt = 0, lacMmol = 0;
    for (const gr of m.grains) {
      const kg = +gr.kg || 0;
      Zmalt += kg * (+gr.b || 0) * ((+gr.pHDI || 0) - pH);
      if (gr.kind === 'acid') lacMmol += kg * (+gr.acidPct || 0) / 100 * 1e6 / 90.08; // kg → mg, ÷ mg/mmol
    }
    const Zamalt = -lacMmol * acidFrac('lactic', pH);
    const Ct = totalCarbonate(m.alk, m.srcPH);
    const Zh2o = Ct ? m.V * Ct * (carb(pH).q - carb(m.srcPH).q) : 0;
    const CaEq = (m.Ca || 0) / M.Ca * 2, MgEq = (m.Mg || 0) / M.Mg * 2; // mEq/L
    const Zsalt = -m.V * (CaEq / 3.5 + MgEq / 7);
    const Zalk = (m.sodaMmol || 0) * (1 + carb(pH).q) + 2 * (m.limeMmol || 0);
    return { Zmalt, Zamalt, lacMmol, Zh2o, Zsalt, Zalk, sum: Zmalt + Zamalt + Zh2o + Zsalt + Zalk };
  }
  // predicted pH with n mmol of acid kind added
  function predictPH(m, n, kind) {
    const f = pH => terms(m, pH).sum - (n || 0) * acidFrac(kind, pH);
    let lo = 3, hi = 8;
    if (f(lo) < 0) return lo; if (f(hi) > 0) return hi;
    for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (f(mid) > 0) lo = mid; else hi = mid; }
    return (lo + hi) / 2;
  }
  // buffer capacity of the whole mash at pH (mEq/pH), numerical
  function beta(m, pH, n, kind) {
    const f = p => terms(m, p).sum - (n || 0) * acidFrac(kind, p);
    const h = 0.01;
    return -(f(pH + h) - f(pH - h)) / (2 * h);
  }
  // dose to reach target. Returns {acidMmol, sodaMmol, limeMmol, F}
  function doseFor(m, target, kind) {
    const F = terms(m, target).sum;
    if (F >= 0) return { F, acidMmol: F / acidFrac(kind, target), sodaMmol: 0, limeMmol: 0 };
    return { F, acidMmol: 0, sodaMmol: -F / (1 + carb(target).q), limeMmol: -F / (2 - 2 / 3.5) };
  }

  // ---- Plausibility limits for the mash pH target and the trim ----
  // App settings. Target: 0.2 on either side of 5.2–5.6, the range for all beers in Palmer & Kaminski, Water (2013), ch. 7.
  // Reading: 0.3 from the prediction, about the spread of pale base malt samples in the same book (5.49–5.80, ch. 5).
  const TARGET_PH = [5.0, 5.8], TRIM_MAX_DEV = 0.3;
  const targetOk = pH => pH >= TARGET_PH[0] && pH <= TARGET_PH[1];
  // Trim after a mash pH reading. pred: predicted pH at the reading; beta: mEq/pH; acid: entry of ACIDS.
  // kind: 'target' or 'reading' = outside the limits, no dose; 'none' = on target; 'acid' with ml; 'soda' with g.
  function trimDose(meas, pred, target, beta, acid) {
    if (!targetOk(target)) return { kind: 'target' };
    if (!(Math.abs(meas - pred) <= TRIM_MAX_DEV + 1e-9)) return { kind: 'reading' };
    const d = meas - target;
    if (Math.abs(d) < 0.03) return { kind: 'none', d };
    if (d > 0) return { kind: 'acid', d, ml: beta * d / acidFrac(acid.kind, target) / acid.mmolPerUnit };
    return { kind: 'soda', d, g: beta * -d / (1 + carb(target).q) * 84.007 / 1000 };
  }

  // ---- Bitterness ----
  // hops: [{alpha %, g, use, min}], volL: post-boil volume [L], sgBoil: boil gravity, boilMin: boil length.
  // Tinseth: IBU = Σ U·α·m·1000/V, U = 1.65·0.000125^(G−1) · (1 − e^(−0.04 t)) / 4.15
  // Rager:   IBU = Σ U·α·m·1000/(V·(1 + GA)), U = 0.1811 + 0.1386·tanh((t − 31.32)/18.27), GA = max(0, (G − 1.050)/0.2)
  function hopTime(h, boilMin) { if (h.use === 'Dry hop' || h.use === 'Whirlpool') return 0; return h.use === 'First wort' ? boilMin : Math.min(+h.min || 0, boilMin); }
  function ibu(hops, volL, sgBoil, boilMin) {
    const rows = [];
    let tin = 0, rag = 0;
    for (const h of hops) {
      const a = (+h.alpha || 0) / 100, m = +h.g || 0, t = hopTime(h, boilMin);
      const uT = t > 0 ? 1.65 * Math.pow(0.000125, sgBoil - 1) * (1 - Math.exp(-0.04 * t)) / 4.15 : 0;
      const uR = t > 0 ? Math.max(0, 0.1811 + 0.1386 * Math.tanh((t - 31.32) / 18.27)) : 0;
      const ga = Math.max(0, (sgBoil - 1.050) / 0.2);
      const iT = volL > 0 ? uT * a * m * 1000 / volL : 0, iR = volL > 0 ? uR * a * m * 1000 / (volL * (1 + ga)) : 0;
      rows.push({ t, uT, uR, tinseth: iT, rager: iR }); tin += iT; rag += iR;
    }
    return { rows, tinseth: tin, rager: rag };
  }

  // ---- Strike water (Palmer) ----
  // T_s = (0.2 / r)·(T_m − T_g) + T_m in °F with r in qt/lb; returned in °C. adjC: mash tun allowance [°C].
  function strikeTemp(mashC, grainC, ratioLpkg, adjC = 0) {
    const F = c => c * 9 / 5 + 32, r = ratioLpkg / (0.946353 / 0.453592); // L/kg → qt/lb
    if (!(r > 0)) return NaN;
    const tf = (0.2 / r) * (F(mashC) - F(grainC)) + F(mashC);
    return (tf - 32) * 5 / 9 + (adjC || 0);
  }

  // ---- Back-calculation from brew-day measurements ----
  // grains [{kg, ppg}], m: {og, postHotL, preHotL, fermL}, eq: {shrinkPct}, boilMin. Volumes in L.
  function calibrate(grains, m, eq, boilMin) {
    const s = (+eq.shrinkPct || 0) / 100, out = {};
    const pts = grains.reduce((a, gr) => a + (+gr.kg || 0) * KG_LB * (+gr.ppg || 0), 0); // potential points·gal
    const postCold = m.postHotL > 0 ? m.postHotL * (1 - s) : (m.fermL > 0 && eq.kettleLossL >= 0 ? m.fermL + +eq.kettleLossL : NaN);
    if (m.og > 1 && postCold > 0 && pts > 0) out.effPct = (m.og - 1) * 1000 * (postCold / L_GAL) / pts * 100;
    if (m.preHotL > 0 && m.postHotL > 0 && boilMin > 0) out.boilOffLph = (m.preHotL - m.postHotL) / (boilMin / 60);
    if (m.postHotL > 0 && m.fermL > 0) out.kettleLossL = m.postHotL * (1 - s) - m.fermL;
    return out;
  }

  g.Chem = { M, IONS, CHARGE, SALTS, saltById, ACIDS, acidById, pK, carb, acidFrac, totalCarbonate, MALT_TABLE, maltBasis, estimateMalt, profile, residualAlk, solveSalts, volumes, gravity, srmColor, terms, predictPH, beta, doseFor, TARGET_PH, TRIM_MAX_DEV, targetOk, trimDose, ibu, strikeTemp, calibrate, KG_LB, L_GAL };
})(typeof window !== 'undefined' ? window : globalThis);
