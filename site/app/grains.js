// Malt cross-reference: products by maltster, with color and extract as printed on the maker's own
// sheet or page. Nothing here is estimated: a value absent from the sheet is null ("not given").
// Row: [name, type, color low °L, color high °L, extract %, page]. One color number on the sheet gives
// low = high; a sheet that prints only an upper (lower) limit has null for the other end.
// Extract is the maker's minimum, except Briess and Crisp, which print a typical value. Makers differ in
// grind and basis, so extract is shown for information and is not used in the match.
(function (g) {
  const B = 'https://brewingwithbriess.com/products/', W = 'https://www.weyermann.de/', F = 'https://www.fawcett-maltsters.co.uk/uploads/2/0/2/6/20260333/spec_table_asbc.pdf',
    BM = 'https://bestmalz.de/wp-content/uploads/2023/09/BESTMALZ_Malzbroschuere_Malt_Catalog_EN.pdf', CM = 'https://www.castlemalting.com/MaltInfo/?CHATEAU-',
    D = 'https://www.dingemansmout.be/malt/', S = 'https://www.simpsonsmalt.co.uk/our-malts/',
    CR = 'https://crispmalt.com/wp-content/uploads/2022/03/2022_MASTER_SPEC_TABLES_ASBC.pdf';
  const TYPES = {
    pils: 'Pilsner, lager and 2-row', pale: 'Pale ale', vienna: 'Vienna', munich: 'Munich', aromatic: 'Melanoidin and aromatic', dextrin: 'Dextrin',
    crystal: 'Crystal and caramel', biscuit: 'Amber and biscuit', brown: 'Brown', coffee: 'Coffee', roast: 'Chocolate and black malt', dehusked: 'Dehusked or huskless roast',
    barley: 'Roasted barley', wheat: 'Wheat malt', carawheat: 'Crystal wheat', rye: 'Rye malt', cararye: 'Crystal rye', oat: 'Oat malt', acid: 'Acidulated',
  };
  const MAKERS = {
    Briess: [
      ['Pilsen Malt', 'pils', 1.5, 1.5, 81, B + 'base-malts/'], ['Synergy Select Pilsen Malt', 'pils', 1.8, 1.8, 83, B + 'base-malts/'], ['Brewers Malt', 'pils', 2.1, 2.1, 81, B + 'base-malts/'],
      ['Pale Ale Malt', 'pale', 3.5, 3.5, 80, B + 'base-malts/'], ['Goldpils Vienna Malt', 'vienna', 3.5, 3.5, 80, B + 'base-malts/'],
      ['Lighthouse Munich Malt', 'munich', 6, 6, 80, B + 'munich-malts/'], ['Bonlander Munich Malt 10L', 'munich', 10, 10, 78, B + 'munich-malts/'], ['Aromatic Munich Malt 20L', 'aromatic', 20, 20, 79, B + 'munich-malts/'],
      ['Carapils Malt', 'dextrin', 1.5, 1.5, 75, B + 'carapils-malts/'],
      ...[[10, 77], [20, 76], [30, 77], [40, 77], [60, 77], [80, 76], [90, 75], [120, 75]].map(([L, x]) => [`Caramel Malt ${L}L`, 'crystal', L, L, x, B + 'roasted-caramel-malts/']),
      ['Caramel Vienne Malt 20L', 'crystal', 20, 20, 78, B + 'roasted-caramel-malts/'], ['Caramel Munich Malt 60L', 'crystal', 60, 60, 77, B + 'roasted-caramel-malts/'],
      ['Caracrystal Wheat Malt', 'carawheat', 55, 55, 78, B + 'roasted-caramel-malts/'], ['Caramel Rye Malt', 'cararye', 60, 60, 80, B + 'roasted-caramel-malts/'],
      ['Victory Malt', 'biscuit', 28, 28, 75, B + 'roasted-malts/'], ['Special Roast Malt', 'biscuit', 40, 40, 72, B + 'roasted-malts/'], ['Carabrown Malt', 'brown', 55, 55, 79, B + 'roasted-malts/'],
      ['Chocolate Malt', 'roast', 350, 350, null, B + 'dark-roasted-malts/'], ['Dark Chocolate Malt', 'roast', 430, 430, null, B + 'dark-roasted-malts/'], ['Black Malt', 'roast', 500, 500, null, B + 'dark-roasted-malts/'],
      ['Blackprinz Malt', 'dehusked', 500, 500, null, B + 'bitterless-black-malts/'], ['Midnight Wheat Malt', 'dehusked', 550, 550, null, B + 'bitterless-black-malts/'],
      ['Roasted Barley', 'barley', 300, 300, null, B + 'roasted-barley/'], ['Black Barley', 'barley', 550, 550, null, B + 'roasted-barley/'],
      ['Wheat Malt, White', 'wheat', 2.8, 2.8, 83, B + 'wheat-malts/'], ['Wheat Malt, Red', 'wheat', 3, 3, 82, B + 'wheat-malts/'], ['Rye Malt', 'rye', 3.7, 3.7, 84, B + 'kilned-malts/'],
    ],
    Weyermann: [
      ['Pilsner Malt', 'pils', 1.4, 2.1, null, W + 'en-us/product/weyermann-pilsner-malt-2/'], ['Pale Ale Malt', 'pale', 2.5, 3.3, null, W + 'en-us/product/weyermann-pale-ale-malt-2/'],
      ['Vienna Malt', 'vienna', 2.7, 3.8, null, W + 'en-us/product/weyermann-vienna-malt-2/'],
      ['Munich Malt Type 1', 'munich', 5, 7.2, 78, W + 'wp-content/uploads/2021/01/Weyermann%C2%AE-Munich-Malt-Type-1_Specification.pdf'], ['Munich Malt Type 2', 'munich', 8, 9.9, null, W + 'en-us/product/weyermann-munich-malt-type-2-2/'],
      ['Abbey Malt', 'aromatic', 15.5, 19.3, null, W + 'en-us/product/weyermann-abbey-malt-4/'], ['Melanoidin Malt', 'aromatic', 23, 31, null, W + 'en-us/product/weyermann-melanoidin-malt-2/'],
      ['CARAFOAM', 'dextrin', 1.4, 2.9, 75, W + 'wp-content/uploads/2021/01/Weyermann%C2%AE-CARAFOAM%C2%AE_Specification.pdf'],
      ['CARAHELL', 'crystal', 8, 11.8, 74, W + 'wp-content/uploads/2023/03/WEYERMANN_BREWERY_US_CARAHELL_R.pdf'], ['CARARED', 'crystal', 15.5, 23.1, null, W + 'en-us/product/weyermann-carared-9/'],
      ['CARAAMBER', 'crystal', 23.1, 30.6, null, W + 'en-us/product/weyermann-caraamber-3/'], ['CARAMUNICH Type 1', 'crystal', 30.6, 38.2, null, W + 'en-us/product/weyermann-caramunich-type-1-2/'],
      ['CARAMUNICH Type 2', 'crystal', 41.9, 49.5, 73, W + 'wp-content/uploads/2021/01/Weyermann%C2%AE-CARAMUNICH%C2%AE-Type-2_Specification.pdf'], ['CARAMUNICH Type 3', 'crystal', 53.2, 60.8, null, W + 'en-us/product/weyermann-caramunich-type-3-2/'],
      ['CARABOHEMIAN', 'crystal', 64.5, 83.4, null, W + 'en-us/product/weyermann-carabohemian-5/'], ['CARAAROMA', 'crystal', 132.4, 170.1, null, W + 'en-us/product/weyermann-caraaroma-5/'],
      ['CARAFA Type 1', 'roast', 302.1, 377.5, null, W + 'en-us/product/weyermann-carafa-type-1-2/'], ['CARAFA Type 2', 'roast', 415.2, 452.9, null, W + 'en-us/product/weyermann-carafa-type-2-2/'], ['CARAFA Type 3', 'roast', 490.6, 566, null, W + 'en-us/product/weyermann-carafa-type-3-2/'],
      ['CARAFA SPECIAL Type 1', 'dehusked', 302.1, 377.5, null, W + 'en-us/product/weyermann-carafa-special-type-1-2/'], ['CARAFA SPECIAL Type 2', 'dehusked', 415.2, 452.9, null, W + 'en-gb/product/weyermann-carafa-special-type-2-3/'], ['CARAFA SPECIAL Type 3', 'dehusked', 490.6, 566, null, W + 'en-us/product/weyermann-carafa-special-type-3-2/'],
      ['Wheat Malt pale', 'wheat', 1.6, 2.3, null, W + 'en-gb/product/weyermann-wheat-malt-pale/'], ['CARAWHEAT', 'carawheat', 42, 53, null, W + 'en-us/product/weyermann-carawheat-4/'],
      ['CARARYE', 'cararye', 57, 75.9, null, W + 'en-us/product/weyermann-cararye-7/'], ['Acidulated Malt', 'acid', 0.9, 2.3, null, W + 'en-us/product/weyermann-acidulated-malt-2/'],
    ],
    Bestmalz: [ // names printed with a leading "BEST"
      ['Heidelberg', 'pils', null, 1.5, 80.5], ['Pilsen Malt', 'pils', 1.6, 2.3, 80.5], ['Pale Ale', 'pale', 2.3, 3.1, 80.5], ['Vienna', 'vienna', 3.5, 4.2, 80.5],
      ['Munich', 'munich', 4.6, 8, 80.5], ['Munich Dark', 'munich', 8.4, 13.7, 80], ['Melanoidin Light', 'aromatic', 16, 23, 75], ['Melanoidin', 'aromatic', 23, 31, 75],
      ['Caramel Pils', 'dextrin', 1.6, 3.1, 75], ['Caramel Hell', 'crystal', 8, 16, 75], ['Caramel Aromatic', 'crystal', 16, 23, 75], ['Caramel Amber', 'crystal', 23, 31, 75],
      ['Caramel Munich I', 'crystal', 31, 38, 75], ['Caramel Munich II', 'crystal', 42, 49, 75], ['Caramel Munich III', 'crystal', 50, 76, 75],
      ['Biscuit', 'biscuit', 17.4, 21.2, 75], ['Chocolate', 'roast', 300, 380, 75], ['Black Malt', 'roast', 415, 450, 65], ['Black Malt eXtra', 'roast', 490, 529, 65],
      ['Roasted Barley', 'barley', 450, 529, null], ['Wheat Malt', 'wheat', 1.8, 2.7, 82], ['Caramel Wheat Malt', 'carawheat', 31, 55, 69], ['Rye Malt', 'rye', 2.3, 4.2, 84.9],
      ['Caramel Rye Malt', 'cararye', 38, 143, 75], ['Oat Malt', 'oat', 1.6, 3.5, 79.3], ['Acidulated Malt', 'acid', 1.6, 3.5, 76],
    ].map(r => [...r, BM]),
    Castle: [
      ['Château Pilsen 2RS', 'pils', 1.7, 2.1, 'PILSEN-2RS'], ['Château Pale Ale', 'pale', 2.1, 3.2, 'PALE-ALE-formerly-VIENNA'], ['Château Vienna', 'vienna', 3.2, 4.3, 'VIENNA-formerly-PALE-ALE'],
      ['Château Munich Light', 'munich', 5.4, 7.3, 'MUNICH-LIGHT'], ['Château Munich', 'munich', 8.4, 11.1, 'MUNICH'], ['Château Melano Light', 'aromatic', 14.1, 17.1, 'MELANO-LIGHT'], ['Château Abbey', 'aromatic', 15.9, 18.9, 'ABBEY'],
      ['Château Melano', 'aromatic', 28.7, 32.4, 'MELANO'], ['Château Arome', 'aromatic', 36.2, 39.9, 'AROME'],
      ['Château Cara Blond', 'crystal', 6.9, 9.6, 'CARA-BLOND'], ['Château Cara Belgium', 'crystal', 11.8, 13.7, 'CARA-BELGA'], ['Château Cara Ruby', 'crystal', 17.4, 21.2, 'CARA-RUBY'],
      ['Château Cara Honey', 'crystal', 23.1, 30.6, 'CARA-HONEY'], ['Château Cara Arome', 'crystal', 30.5, 38.1, 'CARA-AROME'], ['Château Cara Gold', 'crystal', 41.8, 49.3, 'CARA-GOLD'],
      ['Château Cara Crystal', 'crystal', 53.1, 60.6, 'CARA-CRYSTAL'], ['Château Cara Terra', 'crystal', 64.3, 83.1, 'CARA-TERRA'], ['Château Cara Clair', 'dextrin', null, 3.9, 'CARA-CLAIR'],
      ['Château Biscuit', 'biscuit', 17.4, 21.2, 'BISCUIT'], ['Château Cafe Light', 'coffee', 83.1, 105.6, 'CAFE-LIGHT'], ['Château Cafe', 'coffee', 158, 195.6, 'CAFE'],
      ['Château Chocolat Light', 'roast', 206.8, 244.3, 'CHOCOLAT-LIGHT'], ['Château Chocolat', 'roast', 300.6, 375.6, 'CHOCOLAT'], ['Château Black', 'roast', 450.6, 563.1, 'BLACK'],
      ['Château Roasted Barley', 'barley', 450.6, null, 'ROASTED-BARLEY'], ['Château Wheat Blanc', 'wheat', null, 2.6, 'WHEAT-BLANC'], ['Château Wheat Crystal', 'carawheat', 53.1, 60.6, 'WHEAT-CRYSTAL'],
      ['Château Rye Malt', 'rye', 1.7, 3.6, 'RYE-MALT'], ['Château Oat Malt', 'oat', null, 2.4, 'OAT-MALT'], ['Château Acid', 'acid', 2.8, 5.4, 'ACID'],
    ].map(([n, t, a, b, u]) => [n, t, a, b, null, CM + u + '-English']),
    Dingemans: [
      ['Pilsen MD', 'pils', 1.6, 80, 'pilsen-md'], ['Pale Ale 9 MD', 'pale', 3.8, 80, 'pale-ale-9-md'], ['Munich 15 MD', 'munich', 6, 79.5, 'munich-15-md'], ['Dextrin MD', 'dextrin', 1.9, 70, 'dextrin-md'],
      ['Amber - Aromatic MD', 'aromatic', 20, 79, 'amber-aromatic%C2%AE-md'], ['Melanoidin MD', 'aromatic', 26.8, 78, 'melanoidin-md'], ['Aroma 100 MD', 'aromatic', 38, 77, 'aroma-100-md'], ['Aroma 150 MD', 'aromatic', 60, 75, 'aroma-150-md'],
      ['Cara MD Pilsen', 'crystal', 3, 71, 'cara-md-pilsen'], ['Cara 20 MD', 'crystal', 8, 75, 'cara-20-md'], ['Cara 50 MD', 'crystal', 20, 75, 'cara-50-md'], ['Cara 120 MD', 'crystal', 45, 74, 'cara-120-md'], ['Cara 200 MD', 'crystal', 75, 74, 'cara-200-md'],
      ['Special B MD', 'crystal', 115, 72, 'special-b%C2%AE-md'], ['Biscuit 50 MD', 'biscuit', 20, 75, 'biscuit%C2%AE-50%C2%A0md'], ['Coffee Mroost 450 MD', 'coffee', 170, 70, 'coffee-mroost-450-md'],
      ['Mroost 900 MD', 'roast', 340, 70, 'mroost-900-md'], ['Mroost 1400 MD', 'roast', 530, 70, 'mroost-1400-md'], ['Pealed Roasted Barley MD', 'barley', 450, 70, 'pealed-roasted-barley-md'],
      ['Wheat Malt MD', 'wheat', 1.8, 83, 'wheat-malt-md'], ['Karrewheat 77 MD', 'carawheat', 30, 74, 'karrewheat-77-md'], ['Rye Malt MD', 'rye', 3.2, 81, 'rye-malt-md'],
    ].map(([n, t, L, x, u]) => [n, t, L, L, x, D + u]),
    Fawcett: [
      ['Maris Otter Low Colour', 'pale', 1.6, 2.2, 80], ['Pilsner', 'pils', 1.6, 2.2, 80], ['Maris Otter Pale Ale', 'pale', 2.3, 3.3, 80], ['Golden Promise Pale Ale', 'pale', 2.3, 3.3, 80], ['Pearl Pale Ale', 'pale', 2.3, 3.3, 80],
      ['Vienna', 'vienna', 4, 7, 79], ['Munich', 'munich', 9, 12, 79], ['Caramalt', 'crystal', 10, 12, 70], ['Pale Crystal', 'crystal', 20, 30, 70], ['Crystal I', 'crystal', 40, 50, 70], ['Crystal II', 'crystal', 60, 70, 70],
      ['Dark Crystal I', 'crystal', 80, 90, 70], ['Dark Crystal II', 'crystal', 110, 130, 70], ['Amber', 'biscuit', 38, 48, 70], ['Brown', 'brown', 66, 76, 70],
      ['Pale Chocolate', 'roast', 200, 260, 70], ['Chocolate', 'roast', 390, 450, 70], ['Black', 'roast', 490, 600, 70], ['Roast Barley', 'barley', 490, 600, 68.5],
      ['Wheat', 'wheat', 1.6, 2.2, 80], ['Crystal Wheat', 'carawheat', 45, 75, 70], ['Rye', 'rye', 2.3, 4.2, 75], ['Crystal Rye', 'cararye', 45, 95, 70], ['Oat', 'oat', 2.3, 3.3, 60],
    ].map(r => [...r, F]),
    // The sheet prints no units; the product pages (e.g. Crystal 60L, 61–69 °L) show that the ASBC column is °L.
    Crisp: [
      ['Extra Pale Maris Otter', 'pale', 1.5, 1.9, 80.6], ['Lager Malt', 'pils', 1.5, 2, 80.6], ['German Pilsen', 'pils', 1.7, 2.1, 79.3], ['Finest Maris Otter', 'pale', 2.5, 3.1, 80.6], ['Best Ale Malt', 'pale', 2.5, 3.1, 80.8],
      ['Vienna Malt', 'vienna', 2.5, 4.2, 79.8], ['Light Munich Malt', 'munich', 6.7, 11, 79.3], ['Dark Munich Malt', 'munich', 15, 19, 78], ['Dextrin Malt', 'dextrin', 1.3, 1.9, 79.3],
      ['Cara Gold Malt', 'crystal', 5, 7, 74.1], ['Cara Malt', 'crystal', 10, 14, 73.3], ['Crystal 100', 'crystal', 38, 46, 71.8], ['Crystal 150', 'crystal', 61, 69, 71.8], ['Crystal 240', 'crystal', 94, 110, 71.5], ['Crystal 400', 'crystal', 158, 181, 71.5],
      ['Amber Malt', 'biscuit', 23, 32, 72.8], ['Brown Malt', 'brown', 46, 56, 72.8], ['Low Colour Chocolate Malt', 'roast', 166, 249, 72], ['Chocolate Malt', 'roast', 353, 436, 72], ['Black Malt', 'roast', 415, 561, 71.5],
      ['Roast Barley', 'barley', 457, 581, 71.5], ['Wheat Malt', 'wheat', 1.5, 2.5, 81.9], ['Rye Malt', 'rye', 5.4, 5.4, null], ['Naked Oat Malt', 'oat', 1.3, 3.3, 65.1],
    ].map(r => [...r, CR]),
    Simpsons: [
      ['Finest Lager Malt', 'pils', null, 1.9, 81, 'base-malts/finest-lager-malt/'], ['Finest Pale Ale Maris Otter', 'pale', 2.1, 2.8, 81, 'base-malts/finest-pale-ale-maris-otter/'], ['Finest Pale Ale Golden Promise', 'pale', 2.1, 2.8, 81, 'base-malts/finest-pale-ale-golden-promise/'],
      ['Vienna Malt', 'vienna', 2.4, 4.3, 75, 'highly-kilned-malts/vienna-malt/'], ['Munich Malt', 'munich', 7.3, 9.9, 80.5, 'highly-kilned-malts/munich-malt/'], ['Aromatic Malt', 'aromatic', 19, 27, 70, 'highly-kilned-malts/aromatic-malt/'],
      ['CaraGlow', 'crystal', 4.3, 8, 70, 'crystal-malts/caraglow/'], ['Caramalt', 'crystal', 12, 16, 70, 'crystal-malts/caramalt/'], ['Premium English Caramalt', 'crystal', 21, 25, 70, 'crystal-malts/premium-english-caramalt/'],
      ['Crystal Light', 'crystal', 36, 43, 70, 'crystal-malts/crystal-light/'], ['Crystal T50', 'crystal', 48, 53, 70, 'crystal-malts/crystal-t50/'], ['Crystal Medium', 'crystal', 63, 71, 70, 'crystal-malts/crystal-medium/'],
      ['Crystal Dark Medium', 'crystal', 70, 83, 70, 'crystal-malts/crystal-dark-medium/'], ['Crystal Dark', 'crystal', 94, 107, 70, 'crystal-malts/crystal-dark/'], ['Crystal Extra Dark', 'crystal', 168, 187, 70, 'crystal-malts/crystal-extra-dark/'],
      ['Amber Malt', 'biscuit', 21, 27, 70, 'roasted-malts/amber-malt/'], ['Brown Malt', 'brown', 150, 190, 70, 'roasted-malts/brown-malt/'], ['Pale Chocolate', 'roast', 198, 249, 70, 'roasted-malts/pale-chocolate/'],
      ['Chocolate Malt', 'roast', 398, 485, 70, 'roasted-malts/chocolate-malt/'], ['Black Malt', 'roast', 535, 709, 70, 'roasted-malts/black-malt/'], ['Roasted Barley', 'barley', 485, 709, 62, 'roasted-malts/roasted-barley/'],
    ].map(r => [...r.slice(0, 5), S + r[5]]),
  };
  const LIST = Object.entries(MAKERS).flatMap(([maker, rows]) => rows.map(([name, type, lo, hi, ext, url]) => ({ maker, name, type, lo, hi, ext, typical: maker === 'Briess' || maker === 'Crisp', url })));
  // Sheet color for the comparison: middle of the range, or the printed limit.
  const mid = p => p.lo == null ? p.hi : p.hi == null ? p.lo : (p.lo + p.hi) / 2;
  // Match type of a library malt, from its name; the library type decides only where the name says nothing.
  const RULES = [
    [/smoke|rauch|peat|flaked|torrefied/, null], [/acid|sauer/, 'acid'],
    [/karrewheat|(cara|crystal).*wheat|wheat.*(cara|crystal)/, 'carawheat'], [/(cara|crystal).*(rye|roggen)|rye.*(cara|crystal)/, 'cararye'],
    [/carapils|dextrin|carafoam|caramel pils|cara clair/, 'dextrin'], [/dehusk|huskless|debitter|blackprinz|midnight|carafa special/, 'dehusked'],
    [/(roast\w*|black).*barley/, 'barley'], [/(choc|roast|black|dark|toast).*(wheat|rye|oat)|(wheat|rye|oat).*(choc|roast|black|dark|toast)/, null],
    [/brown/, 'brown'], [/coffee|cafe/, 'coffee'], [/choc|carafa|black|patent|mroost/, 'roast'], [/cara|crystal|special b\b/, 'crystal'],
    [/melano|aroma|arome|abbey/, 'aromatic'], [/biscuit|amber|victory|special roast/, 'biscuit'], [/wheat|weizen/, 'wheat'], [/\brye\b|roggen/, 'rye'], [/\boat/, 'oat'],
    [/munich|münch/, 'munich'], [/vienna|wiener/, 'vienna'], [/pale ale|ale malt|maris otter|golden promise|halcyon|optic|pearl/, 'pale'], [/pils|lager|2-row|two-row|brewers malt|heidelberg/, 'pils'],
  ];
  function typeOf(m) {
    const n = String(m.name || '').toLowerCase();
    for (const [re, t] of RULES) if (re.test(n)) return t;
    return m.kind === 'crystal' ? 'crystal' : m.kind === 'acid' ? 'acid' : null;
  }
  // App setting, no source: color within ±20 % of the recipe malt, at least ±1 °L.
  const BAND = 0.2, BAND_MIN = 1;
  const band = L => Math.max(BAND_MIN, BAND * L);
  function subsFor(m) {
    const t = m.type || typeOf(m), L = +m.L;
    if (!t || !(L > 0)) return [];
    return LIST.filter(p => p.type === t).map(p => ({ ...p, dL: mid(p) - L })).filter(p => Math.abs(p.dL) <= band(L) + 1e-9).sort((a, b) => Math.abs(a.dL) - Math.abs(b.dL) || a.maker.localeCompare(b.maker));
  }
  // Closest product of each maltster, for the shopping list.
  const nearest = m => { const seen = new Set(); return subsFor(m).filter(p => !seen.has(p.maker) && seen.add(p.maker)); };
  // Closest product of each other maltster for one product of the list.
  const substitutesOf = p => nearest({ name: p.name, L: mid(p), type: p.type }).filter(x => x.maker !== p.maker);

  // ---- Product search, forgiving about spelling ----
  // Words in lower case without accents; letters and digits split; II = 2, "Type" and punctuation ignored.
  const ROMAN = { i: '1', ii: '2', iii: '3' };
  const words = t => (String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/colour/g, 'color').match(/[a-z]+|\d+/g) || [])
    .filter(w => !/^type?$/.test(w)).map(w => ROMAN[w] || w);
  const ALIAS = { Fawcett: 'Thomas Fawcett', Castle: 'Castle Malting', Bestmalz: 'Bestmalz Best' };
  const INDEX = LIST.map(p => { const n = words(p.name); return { p, w: [...words(ALIAS[p.maker] || p.maker), ...n], joined: n.join('') }; });
  // Fewest edits (insert, delete, replace, swap neighbors) that turn q into the beginning of w, or with inside = true into any part of it.
  function prefixEdits(q, w, inside) {
    let pp = null, prev = Array.from({ length: w.length + 1 }, (_, j) => inside ? 0 : j);
    for (let i = 1; i <= q.length; i++) {
      const row = [i];
      for (let j = 1; j <= w.length; j++) {
        row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (q[i - 1] === w[j - 1] ? 0 : 1));
        if (pp && j > 1 && q[i - 1] === w[j - 2] && q[i - 2] === w[j - 1]) row[j] = Math.min(row[j], pp[j - 2] + 1);
      }
      pp = prev; prev = row;
    }
    return Math.min(...prev);
  }
  const allowed = q => q.length < 4 ? 0 : q.length < 6 ? 1 : q.length < 9 ? 2 : 3;
  // 0 whole word, 1 beginning of a word, 2 inside the name, 10 and up misspelled, 20 and up misspelled inside the name, Infinity no match.
  function wordScore(q, e) {
    if (e.w.includes(q)) return 0;
    if (e.w.some(w => w.startsWith(q))) return 1;
    if (/\d/.test(q)) return Infinity;
    if (e.joined.includes(q)) return 2;
    const d = Math.min(...[...e.w, e.joined].map(w => prefixEdits(q, w)));
    if (d <= allowed(q)) return 10 + d;
    const m = q.length < 6 ? 9 : prefixEdits(q, e.joined, true);
    return m <= (q.length < 8 ? 1 : 2) ? 20 + m : Infinity;
  }
  // Products matching every word, best first. Misspelled matches appear only when nothing matches as typed.
  function search(text) {
    const q = words(text); if (!q.length) return LIST.slice();
    const hits = INDEX.map(e => ({ p: e.p, s: e.joined.startsWith(q.join('')) ? 0 : q.reduce((a, k) => a + wordScore(k, e), 0) })).filter(h => h.s < Infinity).sort((a, b) => a.s - b.s);
    const exact = hits.filter(h => h.s < 10);
    return (exact.length ? exact : hits).map(h => h.p);
  }
  g.Grains = { LIST, TYPES, MAKERS: Object.keys(MAKERS), BAND, BAND_MIN, mid, typeOf, subsFor, nearest, substitutesOf, search };
})(typeof window !== 'undefined' ? window : globalThis);
