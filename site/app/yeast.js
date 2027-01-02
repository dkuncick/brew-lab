// Brew lab — yeast engine. Pure functions.
// Units: cells in 10⁹ (B), volume L, gravity as SG, extract in °P, mass g, time h.
// Sources: White & Zainasheff, Yeast (2010), cited below as Y with the page; makers' pages for their own packs;
// K. Troester (braukaiser.com) for stir-plate growth. Values marked "app setting" are choices without a source.
(function (g) {
  'use strict';

  // Pitch-rate presets, 10⁶ cells per mL per °P. Ale 0.75, lager 1.5, and 1.0 as an often quoted value: Y p. 122.
  // Strong ale and strong lager, with the °P limits below: White Labs.
  const RATES = [
    { id: 'ale', r: 0.75, name: 'Ale' },
    { id: 'aleHG', r: 1.0, name: 'Ale, raised' },
    { id: 'aleStrong', r: 1.5, name: 'Strong ale (18 °P and up)' },
    { id: 'lager', r: 1.5, name: 'Lager' },
    { id: 'lagerHG', r: 2.0, name: 'Strong lager (above 15 °P)' },
  ];
  const rateById = id => RATES.find(x => x.id === id) || RATES[0];
  function suggestRate(kind, sg) {
    const P = plato(sg);
    return kind === 'lager' ? (P > 15 ? 'lagerHG' : 'lager') : (P >= 18 ? 'aleStrong' : 'ale');
  }

  // Strains entered by hand: Fermentis, and the liquid strains that existing batches refer to. The other White Labs and
  // Wyeast strains come from strains.js; for an id in both, the values here stay. att = apparent attenuation range [%] from the producer; dose [g/hL] for dry yeast.
  const KEPT = [
    { id: 's04', name: 'SafAle S-04 (English ale)', lab: 'Fermentis', form: 'dry', kind: 'ale', att: [74, 82], dose: [50, 80], tempC: [18, 26] },
    { id: 'us05', name: 'SafAle US-05 (American ale)', lab: 'Fermentis', form: 'dry', kind: 'ale', att: [78, 82], dose: [50, 80], tempC: [18, 26] },
    { id: 'w3470', name: 'SafLager W-34/70', lab: 'Fermentis', form: 'dry', kind: 'lager', att: [80, 84], dose: [80, 120], tempC: [12, 18] },
    { id: 'wlp004', name: 'White Labs WLP004 Irish Ale', lab: 'White Labs', form: 'liquid', kind: 'ale', att: [69, 74], tempC: [18.3, 20] },
    { id: 'wlp028', name: 'White Labs WLP028 Edinburgh Scottish Ale', lab: 'White Labs', form: 'liquid', kind: 'ale', att: [70, 75], tempC: [18.3, 21.1] },
    { id: 'wlp036', name: 'White Labs WLP036 Düsseldorf Alt Ale', lab: 'White Labs', form: 'liquid', kind: 'ale', att: [65, 72], tempC: [18.3, 20.6] },
    { id: 'wlp833', name: 'White Labs WLP833 German Bock Lager', lab: 'White Labs', form: 'liquid', kind: 'lager', att: [70, 76], tempC: [8.9, 12.8] },
    { id: 'wy1007', name: 'Wyeast 1007 German Ale', lab: 'Wyeast', form: 'liquid', kind: 'ale', att: [73, 77], tempC: [13, 20] },
    { id: 'wy1728', name: 'Wyeast 1728 Scottish Ale', lab: 'Wyeast', form: 'liquid', kind: 'ale', att: [69, 73], tempC: [13, 24] },
  ];
  const listed = g.StrainData || [];
  const STRAINS = [
    ...KEPT.filter(x => x.form === 'dry'),
    ...listed.map(x => ({ ...x, ...KEPT.find(k => k.id === x.id) })),
  ];

  // Specific gravity → °P (cubic as given by Dünweber, described there as based on ASBC data; original not traced)
  const plato = sg => -616.868 + 1111.14 * sg - 630.272 * sg * sg + 135.997 * sg * sg * sg;

  // Cells required [B] = r [10⁶/(mL·°P)] · V [mL] · P [°P] / 1000
  const cellsNeeded = (r, volL, sg) => r * volL * 1000 * plato(sg) / 1000;

  const DAY = 86400000;
  const daysBetween = (a, b) => (new Date(b) - new Date(a)) / DAY;

  // Liquid packs. cellsB = viable cells in one pack [B]. goodFor(ctx) = packs for the batch by the maker's own rule,
  // or null when the maker gives none and the cell count decides. ctx: { kind, sg, volL, pitchC }.
  // White Labs: label and calculator (yeastman.com). One pouch (150.5 B) per 20 L; two at 61 °F and below or from 18 °P;
  // three for both. Volume rounds to the nearest pouch, then pouches are added up to the calculator's lowest rate.
  // Wyeast: at least 100 B; one pack for 19 L of ale below 1.060 pitched at 65 °F or warmer.
  // Other packs: about 100 B (Y p. 140).
  const GAL5 = 5 * 3.785412;
  const batches5 = volL => Math.max(1, Math.ceil(volL / GAL5 - 0.1)); // up to 10 % over 5 gal still counts as one (app setting)
  const C61F = 16.11, C65F = 18.3;
  const WL_MIN = [0.37, 0.64, 0.96]; // 10⁶ cells/(mL·°P) for one, two, three pouches per 20 L
  function pouches({ volL, sg, pitchC }) {
    const P = plato(sg), temp = pitchC <= C61F + 0.01 ? 2 : 1, min = WL_MIN[temp - 1 + (P >= 18)];
    let n = Math.max(1, Math.round(volL / 20 * temp));
    while (150.5 * n / volL / P < min) n++;
    return n;
  }
  const PACKS = [
    { id: 'pp', name: 'White Labs PurePitch Next Generation', cellsB: 150.5, viab: 0.95, date: 'bestBy', goodFor: pouches },
    { id: 'wy', name: 'Wyeast Activator', cellsB: 100, viab: 1, date: 'mfgDate',
      goodFor: c => c.kind === 'ale' && c.sg < 1.060 && c.pitchC >= C65F - 0.05 ? batches5(c.volL) : null },
    { id: 'other', name: 'Other liquid pack', cellsB: 100, viab: 1, date: 'mfgDate', goodFor: () => null },
  ];
  const packById = id => PACKS.find(x => x.id === id) || PACKS[2];
  const MAX_PACK_DAYS = 183; // Wyeast's 6-month warranty, used for every pack dated by manufacture
  const SLURRY_MAX_DAYS = 14, SLURRY_MIN_VIAB = 0.9; // Y pp. 161, 165

  // Pitch and fermentation temperature [°C]. Pitch 1–3 °F below the fermentation temperature (Y p. 97; 2 °F taken),
  // not below the maker's range. Fermentis: pitch at or above the fermentation temperature.
  // No entry: fermentation 2 °F above the low end of the maker's range (app setting; Fermentis: at the low end);
  // never above the maker's range; without a strain or a maker's range 20 °C ale, 10 °C lager (Y p. 94).
  const F2 = 2 / 1.8;
  function temps(strain, kind, fermC) {
    const atFerm = strain?.lab === 'Fermentis', [low, high] = strain?.tempC || [null, null];
    const set = fermC !== '' && fermC != null && isFinite(fermC);
    const ferm = set ? +fermC : low == null ? (kind === 'lager' ? 10 : 20) : Math.min(high, low + (atFerm ? 0 : F2));
    const pitch = atFerm ? ferm : low == null ? ferm - F2 : Math.min(ferm, Math.max(low, ferm - F2));
    return { ferm, pitch, set };
  }

  // Starter extract: 100 g of DME per liter for 1.037 (White Labs: 150 g in 1.5 L; Y p. 133: 1 g per 10 mL)
  const dmeFor = (volL, sg) => Math.max(0, 100 * volL * (sg - 1) / 0.037);

  // Growth without agitation [B per L of starter] against inoculation [B/L], at 1.036 and 70 °F (Y p. 140, Fig. 5.5).
  // Linear between points; the nearest value below 12.5; the last slope continued to zero above 200 (app settings).
  const UNSTIRRED = [[12.5, 37.5], [25, 44], [50, 52.5], [200 / 3, 54], [100, 52], [125, 47.5], [200, 24]];
  function growthUnstirred(c) {
    const t = UNSTIRRED;
    if (c <= t[0][0]) return t[0][1];
    let i = t.findIndex(q => c <= q[0]); if (i < 0) i = t.length - 1;
    const [x0, y0] = t[i - 1], [x1, y1] = t[i];
    return Math.max(0, y0 + (y1 - y0) * (c - x0) / (x1 - x0));
  }
  // Stir plate: growth per gram of extract [B/g] at inoculation x [B/g] (Troester)
  const growthStir = x => x > 3.5 ? 0 : x < 1.4 ? 1.4 : Math.max(0, 2.33 - 0.67 * x);
  // Cells grown [B] in one step. Regular shaking about doubles the growth without agitation (Y p. 136).
  function growth(cells, L, sg, air) {
    const ext = dmeFor(L, sg); if (!(ext > 0)) return 0;
    if (air === 'stir') return growthStir(cells / ext) * ext;
    return growthUnstirred(cells / L) * L * (sg - 1) / 0.036 * (air === 'shake' ? 2 : 1);
  }
  // Within 24–48 h (Y p. 145); the split by aeration is an app setting
  const STEP_HOURS = { stir: 24, shake: 36, none: 48 };

  // Run stepped starters. steps: [{L, sg, air}]. Cells carried forward in full (decanted between steps).
  function runStarter(cells0, steps) {
    let cells = cells0; const out = [];
    for (const s of steps) {
      const L = +s.L || 0, sg = +s.sg || 1.037;
      const ext = dmeFor(L, sg);
      const grow = growth(cells, L, sg, s.air);
      const end = cells + grow;
      out.push({ L, sg, air: s.air, dme: ext, start: cells, inoc: L > 0 ? cells / L : Infinity, grow, end, rateMpmL: L > 0 ? end / L : 0, hours: STEP_HOURS[s.air] || 48 });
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

  // Dry yeast with a maker's dose: sachets for the minimum dose. volL batch volume, m sachet mass [g].
  function drySachets(volL, m, doseMin, doseMax) {
    const hL = volL / 100;
    const n = Math.max(1, Math.ceil((doseMin * hL) / m - 1e-9));
    return { n, gPerHL: n * m / hL, minG: doseMin * hL, maxG: doseMax * hL, overMax: doseMax > 0 && n * m / hL > doseMax + 1e-9 };
  }
  // Dry yeast without a maker's dose: sachets from the cells needed (Y p. 124).
  // Sprinkled dry onto the wort, about half the cells survive (Y p. 146).
  const DRY_SURVIVAL = { rehydrate: 1, sprinkle: 0.5 };
  const drySachetsCells = (need, m, cellsPerG, method) => Math.max(1, Math.ceil(need / (m * cellsPerG * (DRY_SURVIVAL[method] ?? 1)) - 1e-9));

  // Slurry: viable cells [B] = V [mL] · c [B/mL] · viability. Without a measurement the reuse limit, 90 %, is taken:
  // slurry fit for reuse holds at least that.
  function slurryCheck(mL, concBpmL, viabPct, harvested, atDate) {
    const measured = viabPct !== '' && viabPct != null && isFinite(viabPct);
    const viab = measured ? +viabPct / 100 : SLURRY_MIN_VIAB;
    const days = harvested ? Math.max(0, daysBetween(harvested, atDate)) : null;
    return { cells: (+mL || 0) * (+concBpmL || 0) * viab, viab, measured, days, tooOld: days != null && Math.floor(days) > SLURRY_MAX_DAYS, tooWeak: viab < SLURRY_MIN_VIAB };
  }

  // Fermentation schedule [°C, h]. s: entries of the batch; an empty entry takes the default. Y p. 97: rise from pitch to
  // fermentation temperature over 18–36 h (24 h taken), then +4–10 °F (5 °F taken) over 1–2 days (48 h taken) in the last
  // third to quarter of fermentation (start of the last third taken). Cold crash 35 °F: app setting.
  // Expected FG: middle of the maker's attenuation range. og may be null; then the rest gravity stays empty.
  const SCHED_DEF = { rampH: 24, riseC: 5 / 1.8, restH: 48, crashC: 3 / 1.8 };
  const entry = v => v !== '' && v != null && isFinite(v) ? +v : null;
  // Below MIN_OG the grain bill is taken as unfinished (app setting): no default.
  const MIN_OG = 1.020;
  function restStartSG(og, att) {
    if (!(og >= MIN_OG) || !att) return null;
    const a = (att[0] == null ? att[1] : (att[0] + att[1]) / 2) / 100, drop = (og - 1) * a;
    return Math.round((og - drop * 2 / 3) * 1000) / 1000;
  }
  function schedule(t, s, og, att) {
    const d = { ...SCHED_DEF, pitchC: t.pitch, restSG: restStartSG(og, att), restBrix: null }, v = k => entry(s?.[k]) ?? d[k];
    const out = { holdC: t.ferm, def: d };
    for (const k in d) out[k] = v(k);
    out.restC = out.holdC + out.riseC;
    return out;
  }
  // Limits: 32–90 °F is what the fridge automation accepts; times up to 100 h are what its boxes hold.
  function scheduleErrors(x) {
    const T = c => { const f = c * 1.8 + 32; return f >= 31.95 && f <= 90.05; }, H = h => h > 0 && h <= 100;
    return [T(x.pitchC) ? '' : 'pitch temperature', T(x.holdC) ? '' : 'fermentation temperature', H(x.rampH) ? '' : 'ferment ramp time',
      x.riseC >= 0 && T(x.restC) ? '' : 'rest rise', H(x.restH) ? '' : 'rest ramp time', T(x.crashC) ? '' : 'cold crash temperature',
      x.restSG == null || (x.restSG > 1 && x.restSG < 1.2) ? '' : 'rest start gravity', x.restBrix == null || (x.restBrix >= 0 && x.restBrix <= 40) ? '' : 'rest start Brix'].filter(Boolean);
  }
  // The numbers as the fridge boxes take them: °F to the nearest 0.5 (the automation's step), h, SG, °Bx. An empty reminder value goes out as 0.
  function fridgeParams(x) {
    const f1 = v => String(+(+v).toFixed(1)), F = c => f1(Math.round((c * 1.8 + 32) * 2) / 2);
    return { pitch: F(x.pitchC), hold: F(x.holdC), ramp: f1(x.rampH), rise: f1(x.riseC * 1.8), rest: f1(x.restH), crash: F(x.crashC), sg: x.restSG == null ? '0' : (+x.restSG).toFixed(3), brix: x.restBrix == null ? '0' : f1(x.restBrix) };
  }

  // Refractometer log: the first raw reading at or below the rest value, and each reading that completes three days in a
  // row with the same value. Equal to 0.1 °Bx counts as the same (app setting). A changed value or a day without a reading restarts the count.
  const BRIX_DAYS = 3;
  function brixMarks(log, rest) {
    const day = t => Math.round(Date.parse(String(t).slice(0, 10) + 'T00:00Z') / DAY), x10 = v => Math.round(v * 10), out = {};
    const l = log.filter(e => entry(e.value) != null && isFinite(day(e.t))).sort((a, c) => a.t.localeCompare(c.t));
    let start = null, prev = null, done = false, hit = !(rest > 0);
    for (const e of l) {
      const d = day(e.t), m = [];
      if (!prev || x10(e.value) !== x10(prev.value) || d - day(prev.t) > 1) { start = d; done = false; }
      if (!hit && x10(e.value) <= x10(rest)) { hit = true; m.push('rest'); }
      if (!done && d - start >= BRIX_DAYS - 1) { done = true; m.push('same'); }
      if (m.length) out[e.id] = m;
      prev = e;
    }
    return out;
  }

  const apparentAttenuation = (og, fg) => og > 1 && fg > 0 ? (og - fg) / (og - 1) * 100 : NaN;

  g.Yeast = { RATES, rateById, suggestRate, STRAINS, PACKS, packById, MAX_PACK_DAYS, SLURRY_MAX_DAYS, UNSTIRRED, temps, plato, cellsNeeded, dmeFor, growthUnstirred, growthStir, growth, runStarter, planStarter, timeline, drySachets, drySachetsCells, DRY_SURVIVAL, slurryCheck, schedule, scheduleErrors, fridgeParams, BRIX_DAYS, brixMarks, apparentAttenuation, STEP_HOURS, daysBetween };
})(typeof window !== 'undefined' ? window : globalThis);
