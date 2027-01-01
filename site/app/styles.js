// Brew lab — water guidance by style family. Pure data plus helpers.
// Ion ranges are Brew lab defaults: working values, not taken from a published table.
// Mash pH range 5.2–5.6 for all families: Palmer & Kaminski, Water (Brewers Publications, 2013), ch. 7.
// The 5.4 target is the middle of that range, an app setting.
// Units: ions mg/L, ratio SO₄²⁻:Cl⁻ by mass, pH at room temperature.
(function (g) {
  'use strict';
  const PH = [5.2, 5.6], PH_WHY = 'Range for all beers, read on a sample cooled to room temperature. Target 5.4 is the middle; the meter reading decides.';
  const F = (id, name, examples, r, why) => ({ id, name, examples, r: { ...r, pH: PH }, why: { ...why, pH: PH_WHY } });
  const FAMILIES = [
    F('paleSoft', 'Pale lager, soft', 'Pilsner (Bohemian), Helles, light lager',
      { Ca: [20, 60], Cl: [20, 70], SO4: [10, 60], ratio: [0.3, 1.2] },
      { Ca: 'Low calcium is enough for enzymes and yeast and keeps the water soft.', Cl: 'Moderate chloride gives a rounded, bready pale malt.', SO4: 'Low sulfate keeps noble-hop bitterness fine instead of harsh.', ratio: 'Near or below 1 for a soft, malt-led finish.' }),
    F('paleBal', 'Pale, balanced', 'Kölsch, blonde ale, German Pils',
      { Ca: [50, 100], Cl: [50, 100], SO4: [50, 110], ratio: [0.8, 1.5] },
      { Ca: 'Ca²⁺ 50 mg/L or more supports mash enzymes, clarity and yeast flocculation.', Cl: 'Chloride and sulfate in similar amounts give a neutral balance.', SO4: 'Enough sulfate to keep the finish dry.', ratio: 'About 1: neither malt nor hops dominates.' }),
    F('paleHoppy', 'Pale, hoppy', 'Pale ale, IPA, hoppy lager',
      { Ca: [50, 150], Cl: [40, 100], SO4: [150, 350], ratio: [2, 5] },
      { Ca: 'Higher calcium accompanies the sulfate from gypsum and aids clarity.', Cl: 'Chloride kept moderate so the beer does not turn full and sweet.', SO4: 'Sulfate sharpens and lengthens hop bitterness and dries the finish.', ratio: 'Above 2 accentuates hops.' }),
    F('amberMalty', 'Amber, malty', 'Märzen, Vienna lager, Scottish ale, bock',
      { Ca: [50, 100], Cl: [60, 120], SO4: [30, 80], ratio: [0.4, 0.9] },
      { Ca: 'Ca²⁺ 50 mg/L or more for enzymes and yeast.', Cl: 'Chloride rounds and fills out melanoidin and caramel malt flavor.', SO4: 'Low sulfate avoids a dry, sharp edge on a malt-led beer.', ratio: 'Below 1 favors malt.' }),
    F('amberBitter', 'Amber, bitter', 'Altbier, ESB, bitter, amber ale',
      { Ca: [60, 120], Cl: [40, 70], SO4: [80, 150], ratio: [1.5, 2.5] },
      { Ca: 'Calcium at the upper end with gypsum supports a clean, dry fermentation.', Cl: 'Enough chloride to keep the malt from tasting thin.', SO4: 'Sulfate gives the firm, dry bitterness typical of the style.', ratio: '1.5 to 2.5: bitterness leads, malt stays present.' }),
    F('darkMalty', 'Dark, malty', 'Dunkel, Schwarzbier, doppelbock',
      { Ca: [50, 100], Cl: [60, 120], SO4: [30, 80], ratio: [0.4, 1.0] },
      { Ca: 'Ca²⁺ 50 mg/L or more for enzymes and yeast.', Cl: 'Chloride supports a smooth, full malt body.', SO4: 'Low sulfate keeps roast and hop bitterness from turning harsh.', ratio: 'Below 1 for a smooth, malt-forward dark beer.' }),
    F('darkRoast', 'Dark, roasty', 'Stout, porter',
      { Ca: [50, 100], Cl: [50, 100], SO4: [50, 120], ratio: [0.7, 1.5] },
      { Ca: 'Ca²⁺ 50 mg/L or more for enzymes and yeast.', Cl: 'Chloride for body and a rounded roast.', SO4: 'Some sulfate keeps a dry finish in stouts.', ratio: 'Around 1; drier stouts sit higher.' }),
  ];
  const CAPS = { Mg: [0, 20], Na: [0, 50] };
  const CAPS_WHY = { Mg: 'Limit set well below the level of about 80 mg/L where Mg²⁺ tastes sour or bitter; malt supplies enough for yeast.', Na: 'Limit set well below the level of about 150 mg/L where Na⁺ tastes salty; small amounts round malt.' };
  const byId = id => FAMILIES.find(f => f.id === id) || null;
  const mid = ([a, b]) => (a + b) / 2;
  // Mid-range targets for the salt solver. Mg²⁺ and Na⁺ stay blank (no addition) unless entered;
  // SO₄²⁻ and Cl⁻ are chosen inside both their own ranges and the ratio.
  function targets(f) {
    const ca = mid(f.r.Ca); let so4 = mid(f.r.SO4), cl = mid(f.r.Cl);
    const ratio = so4 / cl, [rlo, rhi] = f.r.ratio;
    if (ratio < rlo) so4 = Math.min(f.r.SO4[1], cl * rlo);
    if (ratio > rhi) cl = Math.min(f.r.Cl[1], so4 / rhi);
    return { Ca: Math.round(ca), Mg: '', Na: '', Cl: Math.round(cl), SO4: Math.round(so4) };
  }
  // Guess a family from a style name (used when a batch has none chosen).
  const KEYS = [
    [/stout|porter/i, 'darkRoast'], [/dunkel|schwarz|doppelbock|dark lager/i, 'darkMalty'],
    [/\balt|esb|bitter|amber ale|red ale/i, 'amberBitter'], [/m[äa]rzen|vienna|scottish|bock|oktoberfest|wee heavy/i, 'amberMalty'],
    [/ipa|pale ale|hoppy/i, 'paleHoppy'], [/k[öo]lsch|blonde|german pils/i, 'paleBal'], [/pils|helles|light lager|lager/i, 'paleSoft'],
  ];
  const guess = style => (KEYS.find(([re]) => re.test(style || '')) || [])[1] || '';
  g.Styles = { FAMILIES, CAPS, CAPS_WHY, byId, targets, guess, mid };
})(typeof window !== 'undefined' ? window : globalThis);
