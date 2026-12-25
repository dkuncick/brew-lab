// Brew lab — yeast engine. Pure functions.
// Units: cells in 10⁹ (B), volume L, gravity as SG, extract in °P, mass g, time h.
// Sources: pitch rates and liquid viability as used by Mr Malty / Brewer's Friend (0.7 %/day, 100 B per pack);
// starter growth after K. Troester (braukaiser.com) for stir plate and no agitation; shaken value and DME factor from BrewUnited;
// dry yeast dose from the manufacturer's data sheet (Fermentis: 50–80 g/hL for ales).
(function (g) {
  'use strict';

  // Pitch-rate presets, 10⁶ cells per mL per °P
  const RATES = [
    { id: 'min', r: 0.35, name: 'Manufacturer minimum (fresh ale yeast)' },
    { id: 'ale', r: 0.75, name: 'Ale' },
    { id: 'aleHG', r: 1.0, name: 'Ale, high gravity (≥ 1.060)' },
    { id: 'lager', r: 1.5, name: 'Lager' },
    { id: 'lagerHG', r: 2.0, name: 'Lager, high gravity (≥ 1.060)' },
  ];
  const rateById = id => RATES.find(x => x.id === id) || RATES[1];
  function suggestRate(kind, sg) {
    const hg = sg >= 1.060;
    return kind === 'lager' ? (hg ? 'lagerHG' : 'lager') : (hg ? 'aleHG' : 'ale');
  }

  // Common strains. att = apparent attenuation range [%] from the producer; dose [g/hL] for dry yeast.
  const STRAINS = [
    { id: 's04', name: 'SafAle S-04 (English ale)', lab: 'Fermentis', form: 'dry', kind: 'ale', att: [74, 82], dose: [50, 80], tempC: [18, 26] },
    { id: 'us05', name: 'SafAle US-05 (American ale)', lab: 'Fermentis', form: 'dry', kind: 'ale', att: [78, 82], dose: [50, 80], tempC: [18, 26] },
    { id: 'w3470', name: 'SafLager W-34/70', lab: 'Fermentis', form: 'dry', kind: 'lager', att: [80, 84], dose: [80, 120], tempC: [12, 18] },
    { id: 'wy1007', name: 'Wyeast 1007 German Ale', lab: 'Wyeast', form: 'liquid', kind: 'ale', att: [73, 77], tempC: [13, 20] },
    { id: 'wy1728', name: 'Wyeast 1728 Scottish Ale', lab: 'Wyeast', form: 'liquid', kind: 'ale', att: [69, 73], tempC: [13, 24] },
  ];

  // Specific gravity → °P (ASBC polynomial)
  const plato = sg => -616.868 + 1111.14 * sg - 630.272 * sg * sg + 135.997 * sg * sg * sg;

  // Cells required [B] = r [10⁶/(mL·°P)] · V [mL] · P [°P] / 1000
  const cellsNeeded = (r, volL, sg) => r * volL * 1000 * plato(sg) / 1000;

  const DAY = 86400000;
  const daysBetween = (a, b) => (new Date(b) - new Date(a)) / DAY;
  // Liquid yeast viability [–], linear loss 0.7 %/day from the manufacture date
  const viability = (mfgDate, atDate, lossPerDay = 0.007) => {
    if (!mfgDate) return 1;
    const d = daysBetween(mfgDate, atDate || new Date());
    if (!isFinite(d)) return 1;
    return Math.max(0, Math.min(1, 1 - lossPerDay * Math.max(0, d)));
  };

  // Starter extract / DME [g] for volume V [L] at gravity SG: 2.72715 g per gravity point per liter
  const dmeFor = (volL, sg) => Math.max(0, (sg - 1) * 1000 * volL * 2.72715);

  // Growth per gram of extract [B/g] at inoculation x [B/g] (Troester)
  function growthPerG(x, air) {
    if (x > 3.5) return 0;
    if (air === 'stir') return x < 1.4 ? 1.4 : Math.max(0, 2.33 - 0.67 * x);
    if (air === 'shake') return 0.62;
    return 0.4;
  }
  const STEP_HOURS = { stir: 24, shake: 36, none: 48 };

  // Run stepped starters. steps: [{L, sg, air}]. Cells carried forward in full (decanted between steps).
  function runStarter(cells0, steps) {
    let cells = cells0; const out = [];
    for (const s of steps) {
      const L = +s.L || 0, sg = +s.sg || 1.037;
      const ext = dmeFor(L, sg);
      const x = ext > 0 ? cells / ext : Infinity;
      const grow = ext > 0 ? growthPerG(x, s.air) * ext : 0;
      const end = cells + grow;
      out.push({ L, sg, air: s.air, dme: ext, start: cells, inoc: x, grow, end, rateMpmL: L > 0 ? end / L : 0, hours: STEP_HOURS[s.air] || 48 });
      cells = end;
    }
    return { steps: out, cells };
  }

  // Smallest single starter (0.5 L steps) on the given aeration that reaches `need`; adds a second step if
  // one flask is too small. maxL = largest usable starter volume in the flask.
  function planStarter(cells0, need, air, maxL = 2, sg = 1.037) {
    if (cells0 >= need) return [];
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

  // Timeline back from the pitch time. Returns [{label, at: Date}], oldest first.
  function timeline(pitchAt, steps, crashH = 24) {
    const t = new Date(pitchAt); if (isNaN(t)) return [];
    const ev = [{ label: 'Decant and pitch', at: new Date(t) }];
    let cur = t.getTime();
    if (steps.length && crashH > 0) { cur -= crashH * 3600000; ev.push({ label: 'Cold crash the starter (refrigerator)', at: new Date(cur) }); }
    for (let i = steps.length - 1; i >= 0; i--) {
      cur -= (STEP_HOURS[steps[i].air] || 48) * 3600000;
      ev.push({ label: steps.length > 1 ? `Start step ${i + 1}: ${steps[i].L} L at ${(+steps[i].sg).toFixed(3)}${i > 0 ? ' (decant step ' + i + ' first)' : ''}` : `Start the starter: ${steps[i].L} L at ${(+steps[i].sg).toFixed(3)}`, at: new Date(cur) });
    }
    return ev.reverse();
  }

  // Dry yeast: sachets from the manufacturer dose range. volL batch volume, m sachet mass [g].
  function drySachets(volL, m, doseMin, doseMax) {
    const hL = volL / 100;
    const n = Math.max(1, Math.ceil((doseMin * hL) / m - 1e-9));
    return { n, gPerHL: n * m / hL, minG: doseMin * hL, maxG: doseMax * hL, overMax: n * m / hL > doseMax + 1e-9 };
  }

  // Slurry cells [B] = V [mL] · c [B/mL] · viability at harvest · (1 − 0.007·days since harvest)
  function slurryCells(mL, concBpmL, viabHarvest, harvested, atDate) {
    const v = (viabHarvest ?? 0.9) * viability(harvested, atDate);
    return { cells: (+mL || 0) * (+concBpmL || 0) * v, viab: v };
  }

  const apparentAttenuation = (og, fg) => og > 1 && fg > 0 ? (og - fg) / (og - 1) * 100 : NaN;

  g.Yeast = { RATES, rateById, suggestRate, STRAINS, plato, cellsNeeded, viability, dmeFor, growthPerG, runStarter, planStarter, timeline, drySachets, slurryCells, apparentAttenuation, STEP_HOURS, daysBetween };
})(typeof window !== 'undefined' ? window : globalThis);
