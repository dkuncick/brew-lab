// Brew lab — yeast engine. Pure functions.
// Units: cells in 10⁹ (B), volume L, gravity as SG, extract in °P, mass g, time h.
// Sources are listed on the Method page (app.js REF_LIST): pitch rates from White Labs;
// cells per pack and storage from White Labs and Wyeast; starter growth from K. Troester; DME and step time from
// White Labs; dry yeast data from Fermentis.
(function (g) {
  'use strict';

  // Pitch-rate presets, 10⁶ cells per mL per °P
  const RATES = [
    { id: 'ale', r: 0.75, name: 'Ale' },
    { id: 'aleHG', r: 1.0, name: 'Ale, high gravity (≥ 1.060)' },
    { id: 'lager', r: 1.5, name: 'Lager' },
    { id: 'lagerHG', r: 2.0, name: 'Lager, high gravity (≥ 1.060)' },
  ];
  const rateById = id => RATES.find(x => x.id === id) || RATES[0];
  function suggestRate(kind, sg) {
    const hg = sg >= 1.060;
    return kind === 'lager' ? (hg ? 'lagerHG' : 'lager') : (hg ? 'aleHG' : 'ale');
  }

  // Common strains, producer data. att = apparent attenuation [%]; for dry yeast dose [g/hL], cellsPerG [10⁹/g,
  // stated as a minimum] and rehydC [°C]. re matches a strain typed by name.
  const STRAINS = [
    { id: 's04', name: 'SafAle S-04 (English ale)', lab: 'Fermentis', form: 'dry', kind: 'ale', att: [74, 82], dose: [50, 80], cellsPerG: 10, rehydC: [25, 29], tempC: [18, 26], re: /s-?04\b/i },
    { id: 'us05', name: 'SafAle US-05 (American ale)', lab: 'Fermentis', form: 'dry', kind: 'ale', att: [78, 82], dose: [50, 80], cellsPerG: 10, rehydC: [25, 29], tempC: [18, 26], re: /us-?05\b/i },
    { id: 'w3470', name: 'SafLager W-34/70', lab: 'Fermentis', form: 'dry', kind: 'lager', att: [80, 84], dose: [80, 120], cellsPerG: 6, rehydC: [15, 25], tempC: [12, 18], re: /34\s*\/\s*70/ },
    { id: 'wy1007', name: 'Wyeast 1007 German Ale', lab: 'Wyeast', form: 'liquid', kind: 'ale', att: [73, 77], tempC: [13, 20], re: /\b1007\b/ },
    { id: 'wy1728', name: 'Wyeast 1728 Scottish Ale', lab: 'Wyeast', form: 'liquid', kind: 'ale', att: [69, 73], tempC: [13, 24], re: /\b1728\b/ },
    { id: 'wlp004', name: 'WLP004 Irish Ale', lab: 'White Labs', form: 'liquid', kind: 'ale', att: [69, 74], tempC: [18.3, 20], re: /wlp\s*0?04\b/i }, // 65–68 °F
    { id: 'wlp036', name: 'WLP036 Düsseldorf Alt Ale', lab: 'White Labs', form: 'liquid', kind: 'ale', att: [65, 72], tempC: [18.3, 20.6], re: /wlp\s*0?36\b/i }, // 65–69 °F
  ];
  const strainFor = name => STRAINS.find(s => s.re.test(name || '')) || null;

  // Liquid yeast makers: cells per pack [10⁹] and shelf life. White Labs: 7.5·10⁶/mL in 20 L; 5 to 7 months from the QC date.
  const LABS = [
    { re: /white\s*labs|\bwlp/i, name: 'White Labs', packB: 150, shelfDays: 152 },
    { re: /wyeast/i, name: 'Wyeast', packB: 100 },
  ];
  const labFor = (lab, name) => LABS.find(x => x.re.test(lab || '')) || (lab ? null : LABS.find(x => x.re.test(name || ''))) || null;
  const SLURRY_B_ML = 1.2, SLURRY_MAX_DAYS = 14; // Wyeast: 40–60 % solids; use within two weeks

  // Specific gravity → °P (empirical cubic fit; primary source not traced)
  const plato = sg => -616.868 + 1111.14 * sg - 630.272 * sg * sg + 135.997 * sg * sg * sg;

  // Cells required [B] = r [10⁶/(mL·°P)] · V [mL] · P [°P] / 1000
  const cellsNeeded = (r, volL, sg) => r * volL * 1000 * plato(sg) / 1000;

  const DAY = 86400000;
  const daysBetween = (a, b) => (new Date(b) - new Date(a)) / DAY;
  // DME [g] for volume V [L] at gravity SG: 2.70 g per gravity point per liter (White Labs: 150 g in 1.5 L gives 1.037)
  const dmeFor = (volL, sg) => Math.max(0, (sg - 1) * 1000 * volL * 2.70);
  // Extract [g] in V [L] of wort at SG: wort mass 1000·SG·V [g] times P/100
  const extractFor = (volL, sg) => Math.max(0, 10 * sg * plato(sg) * volL);

  // Growth per gram of extract [B/g] at inoculation x [B/g] (Troester)
  function growthPerG(x, air) {
    if (x > 3.5) return 0;
    if (air === 'stir') return x < 1.4 ? 1.4 : Math.max(0, 2.33 - 0.67 * x);
    return 0.4;
  }
  const STEP_HOURS = { stir: 24, none: 48 }; // White Labs; app setting
  const SETTLE_H = 24; // refrigeration before decanting, 24 h or more (Craft Beer & Brewing)

  // Run stepped starters. steps: [{L, sg, air}]. Cells carried forward in full (decanted between steps).
  function runStarter(cells0, steps) {
    let cells = cells0; const out = [];
    for (const s of steps) {
      const L = +s.L || 0, sg = +s.sg || 1.037;
      const ext = extractFor(L, sg);
      const x = ext > 0 ? cells / ext : Infinity;
      const grow = ext > 0 ? growthPerG(x, s.air) * ext : 0;
      const end = cells + grow;
      out.push({ L, sg, air: s.air, dme: dmeFor(L, sg), ext, start: cells, inoc: x, grow, end, rateMpmL: L > 0 ? end / L : 0, hours: STEP_HOURS[s.air] || 48 });
      cells = end;
    }
    return { steps: out, cells };
  }

  // Smallest single starter (0.5 L steps) on the given aeration that reaches `need`; adds a second step if
  // one flask is too small. maxL = largest usable starter volume in the flask.
  function planStarter(cells0, need, air, maxL, sg = 1.037) {
    if (cells0 >= need || !(maxL >= 0.5)) return [];
    maxL = Math.floor(maxL * 2) / 2;
    for (let L = 0.5; L <= maxL + 1e-9; L += 0.5) {
      const r = runStarter(cells0, [{ L, sg, air }]);
      if (r.cells >= need) return [{ L, sg, air }];
    }
    for (let L1 = 0.5; L1 <= maxL + 1e-9; L1 += 0.5)
      for (let L2 = 0.5; L2 <= maxL + 1e-9; L2 += 0.5) {
        const steps = [{ L: L1, sg, air }, { L: L2, sg, air }];
        if (runStarter(cells0, steps).cells >= need) return steps;
      }
    return [{ L: maxL, sg, air }, { L: maxL, sg, air }, { L: maxL, sg, air }];
  }

  // Timeline back from the pitch time. Returns [{label, at: Date}], oldest first. Each step is refrigerated and
  // decanted before the next one.
  function timeline(pitchAt, steps, crashH = SETTLE_H) {
    const t = new Date(pitchAt); if (isNaN(t)) return [];
    const ev = [{ label: 'Decant and pitch', at: new Date(t) }];
    let cur = t.getTime();
    if (steps.length && crashH > 0) { cur -= crashH * 3600000; ev.push({ label: 'Cold crash the starter (refrigerator)', at: new Date(cur) }); }
    for (let i = steps.length - 1; i >= 0; i--) {
      if (i < steps.length - 1) { cur -= SETTLE_H * 3600000; ev.push({ label: `Refrigerate step ${i + 1}`, at: new Date(cur) }); }
      cur -= (STEP_HOURS[steps[i].air] || 48) * 3600000;
      ev.push({ label: steps.length > 1 ? `Start step ${i + 1}: ${steps[i].L} L at ${(+steps[i].sg).toFixed(3)}${i > 0 ? ' (decant step ' + i + ' first)' : ''}` : `Start the starter: ${steps[i].L} L at ${(+steps[i].sg).toFixed(3)}`, at: new Date(cur) });
    }
    return ev.reverse();
  }

  // Dry yeast: sachets from the manufacturer dose range. volL batch volume, m sachet mass [g].
  function drySachets(volL, m, doseMin, doseMax) {
    if (!(volL > 0 && m > 0 && doseMin > 0)) return null; // dose unknown
    const hL = volL / 100;
    const n = Math.max(1, Math.ceil((doseMin * hL) / m - 1e-9));
    return { n, gPerHL: n * m / hL, minG: doseMin * hL, maxG: doseMax > 0 ? doseMax * hL : NaN, overMax: doseMax > 0 && n * m / hL > doseMax + 1e-9 };
  }

  // Slurry cells [B] = V [mL] · c [B/mL] · measured viability; NaN without a viability
  function slurryCells(mL, concBpmL, viab) {
    const v = viab > 0 ? viab : NaN;
    return { cells: (+mL || 0) * (+concBpmL || 0) * v, viab: v };
  }

  const apparentAttenuation = (og, fg) => og > 1 && fg > 0 ? (og - fg) / (og - 1) * 100 : NaN;

  g.Yeast = { RATES, rateById, suggestRate, STRAINS, strainFor, LABS, labFor, SLURRY_B_ML, SLURRY_MAX_DAYS, SETTLE_H, plato, cellsNeeded, dmeFor, extractFor, growthPerG, runStarter, planStarter, timeline, drySachets, slurryCells, apparentAttenuation, STEP_HOURS, daysBetween };
})(typeof window !== 'undefined' ? window : globalThis);
