// Malt cross-reference: table integrity and matching by type and color.
const test = require('node:test');
const assert = require('node:assert');
require('../site/app/grains.js');
const G = globalThis.Grains;

test('every product has a known type, a color limit and a maker page', () => {
  const seen = new Set();
  for (const p of G.LIST) {
    const k = `${p.maker} ${p.name}`;
    assert.ok(!seen.has(k), `${k} listed twice`); seen.add(k);
    assert.ok(G.TYPES[p.type], `${k}: type ${p.type}`);
    assert.ok(p.lo != null || p.hi != null, `${k}: no color`);
    if (p.lo != null && p.hi != null) assert.ok(p.lo <= p.hi, `${k}: range reversed`);
    assert.ok(p.ext === null || (p.ext > 50 && p.ext < 90), `${k}: extract ${p.ext}`);
    assert.match(p.url, /^https:\/\//, k);
  }
});

test('product names resolve to the type they are listed under', () => {
  for (const p of G.LIST) assert.strictEqual(G.typeOf(p), p.type, `${p.maker} ${p.name}`);
});

test('substitutes stay within type and color band, closest first', () => {
  const m = { name: 'CaraMunich II', kind: 'crystal', L: 46 }, s = G.subsFor(m);
  assert.ok(s.some(p => p.name === 'CARAMUNICH Type 2') && s.some(p => p.name === 'Caramel Munich II'));
  for (const p of s) { assert.strictEqual(p.type, 'crystal'); assert.ok(Math.abs(p.dL) <= 9.2 + 1e-9, p.name); }
  for (let i = 1; i < s.length; i++) assert.ok(Math.abs(s[i].dL) >= Math.abs(s[i - 1].dL));
  const n = G.nearest(m); assert.strictEqual(new Set(n.map(p => p.maker)).size, n.length);
});

test('dehusked, dextrin and crystal malts are not mixed', () => {
  assert.ok(G.subsFor({ name: 'Carafa Special II (dehusked)', kind: 'roast', L: 425 }).every(p => p.type === 'dehusked'));
  assert.ok(G.subsFor({ name: 'Carapils', kind: 'crystal', L: 1.5 }).every(p => p.type === 'dextrin'));
  assert.ok(G.subsFor({ name: 'Caramel 10L', kind: 'crystal', L: 10 }).every(p => p.type === 'crystal'));
});

test('unknown malts and missing color give no substitute', () => {
  assert.deepStrictEqual(G.subsFor({ name: 'Smoked malt', kind: 'base', L: 3 }), []);
  assert.deepStrictEqual(G.subsFor({ name: 'New malt', kind: 'base', L: 3 }), []);
  assert.deepStrictEqual(G.subsFor({ name: 'Caramel 60', kind: 'crystal', L: '' }), []);
});

test('search accepts first letters, accents, spacing, numerals and misspellings', () => {
  const top = q => { const p = G.search(q)[0]; return p && `${p.maker} ${p.name}`; };
  for (const q of ['caramunich 2', 'CaraMunich II', 'cara-munich type 2', 'cara munich ii', 'caramunich2', 'weyermann caramunich type II', 'karamunich 2', 'caramunch 2', 'carmaunich 2']) assert.strictEqual(top(q), 'Weyermann CARAMUNICH Type 2', q);
  for (const q of ['chateau cara gold', 'Château Cara Gold', 'castle malting caragold', 'shateau cara gold']) assert.strictEqual(top(q), 'Castle Château Cara Gold', q);
  for (const [q, want] of [['mela', /melanoid/i], ['melanoiden', /melanoid/i], ['carafa', /CARAFA/], ['caraf', /CARAF/], ['bonl', /Bonlander/], ['blackprins', /Blackprinz/], ['bohemain', /BOHEMIAN/], ['thomas fawcett dark crystal', /Fawcett Dark Crystal/], ['low color maris', /Low Colour/], ['caramel 60', /60L/]]) assert.match(top(q) || '', want, q);
  assert.ok(G.search('car').length > 20 && G.search('car').every(p => /car/i.test(p.maker + p.name)));
  assert.strictEqual(G.search('').length, G.LIST.length);
  assert.deepStrictEqual(G.search('zzzzqq'), []);
});

test('every product finds itself by its own name', () => {
  for (const p of G.LIST) assert.ok(G.search(`${p.maker} ${p.name}`).slice(0, 3).includes(p), `${p.maker} ${p.name}`);
});

test('substitutes of a product come from the other maltsters, one each', () => {
  const p = G.LIST.find(x => x.name === 'CARAMUNICH Type 2'), s = G.substitutesOf(p);
  assert.deepStrictEqual(s.map(x => `${x.maker} ${x.name}`).sort(), ['Bestmalz Caramel Munich II', 'Briess Caramel Malt 40L', 'Castle Château Cara Gold', 'Crisp Crystal 100', 'Dingemans Cara 120 MD', 'Fawcett Crystal I', 'Simpsons Crystal T50']);
  assert.ok(G.LIST.every(x => G.substitutesOf(x).every(y => y.maker !== x.maker && y.type === x.type)));
});
