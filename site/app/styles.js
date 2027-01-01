// Brew lab — water targets by beer color and balance. Pure data plus helpers.
// Ion targets: J. Palmer's table of salt additions to distilled or RO water (BYO Water Bootcamp, 2023), by beer color
// (pale, amber, dark) and balance (hoppy, balanced, malty). Gypsum and CaCl₂ in g/gal: hoppy 1 and 0.5, balanced 0.75
// and 0.75, malty 0.5 and 1. His amber and dark rows add baking soda (0.5 and 1 g/gal) for mash pH; the app sizes
// alkali from its mash pH prediction instead. German pale lagers have no row; that target was built for the
// app: sulfate 50 mg/L (Palmer's upper limit for them), chloride 50 mg/L (low end of his recommended range) and the
// calcium those two salts bring, 50 mg/L. Mash pH ranges by color: Palmer, Brewing
// Water Treatments (BYO NanoCon 2020). Units: ions mg/L, pH of a cooled sample.
(function (g) {
  'use strict';
  const PH = { pale: [5.2, 5.4], amber: [5.3, 5.5], dark: [5.4, 5.6] };
  const T = {
    hoppy: { Ca: 98, Mg: 0, Na: 0, Cl: 64, SO4: 147 },
    balanced: { Ca: 100, Mg: 0, Na: 0, Cl: 96, SO4: 111 },
    malty: { Ca: 103, Mg: 0, Na: 0, Cl: 127, SO4: 74 },
    lager: { Ca: 50, Mg: 0, Na: 0, Cl: 50, SO4: 50 },
  };
  const F = (id, name, color, bal, examples) => ({ id, name, color, bal, examples, t: T[bal], pH: PH[color] });
  // Examples and the name matching below are the app's own classification, not Palmer's.
  const FAMILIES = [
    F('paleLager', 'Pale German lager', 'pale', 'lager', 'Pilsner, Helles'),
    F('paleHoppy', 'Pale, hoppy', 'pale', 'hoppy', 'Pale ale, IPA'),
    F('paleBal', 'Pale, balanced', 'pale', 'balanced', 'Kölsch, blonde ale'),
    F('paleMalty', 'Pale, malty', 'pale', 'malty', 'Helles bock'),
    F('amberHoppy', 'Amber, hoppy', 'amber', 'hoppy', 'Altbier, ESB, bitter'),
    F('amberBal', 'Amber, balanced', 'amber', 'balanced', 'Amber ale, red ale'),
    F('amberMalty', 'Amber, malty', 'amber', 'malty', 'Märzen, Vienna lager, Scottish ale'),
    F('darkHoppy', 'Dark, hoppy', 'dark', 'hoppy', 'Black IPA'),
    F('darkBal', 'Dark, balanced', 'dark', 'balanced', 'Stout, porter'),
    F('darkMalty', 'Dark, malty', 'dark', 'malty', 'Dunkel, Schwarzbier, doppelbock'),
  ];
  const WHY = {
    Ca: 'For mash enzymes, clarity and yeast; Palmer: at least 50 mg/L in the wort.',
    Cl: 'More chloride: fuller, maltier.',
    SO4: 'More sulfate: drier, hoppier.',
    ratio: 'Higher: drier and hoppier. Lower: fuller and maltier.',
  };
  // Limits for the whole brewing water (Palmer)
  const CAPS = { Mg: [0, 40], Na: [0, 100] };
  const CAPS_WHY = { Mg: 'Recommended up to 40 mg/L; above 80 mg/L sour or bitter.', Na: 'Recommended below 100 mg/L; above 150 mg/L salty.' };
  const OLD_IDS = { paleSoft: 'paleLager', amberBitter: 'amberHoppy', darkRoast: 'darkBal' }; // names before 1.15
  const byId = id => FAMILIES.find(f => f.id === (OLD_IDS[id] || id)) || null;
  const mid = ([a, b]) => (a + b) / 2;
  const targets = f => ({ ...f.t });
  // App setting: a planned ion value agrees with its target within 5 mg/L or 10 %, whichever is larger.
  const tol = t => Math.max(5, 0.1 * t);
  // Guess a family from a style name (used when a batch has none chosen).
  const KEYS = [
    [/black ipa/i, 'darkHoppy'], [/stout|porter/i, 'darkBal'], [/dunkel|schwarz|doppelbock|dark lager/i, 'darkMalty'],
    [/\balt|esb|bitter/i, 'amberHoppy'], [/amber ale|red ale|irish red/i, 'amberBal'], [/helles bock|maibock/i, 'paleMalty'],
    [/m[äa]rzen|vienna|scottish|bock|oktoberfest|wee heavy/i, 'amberMalty'],
    [/ipa|pale ale|hoppy/i, 'paleHoppy'], [/k[öo]lsch|blonde/i, 'paleBal'], [/pils|helles|light lager|lager/i, 'paleLager'],
  ];
  const guess = style => (KEYS.find(([re]) => re.test(style || '')) || [])[1] || '';
  g.Styles = { FAMILIES, WHY, CAPS, CAPS_WHY, OLD_IDS, byId, targets, tol, guess, mid };
})(typeof window !== 'undefined' ? window : globalThis);
