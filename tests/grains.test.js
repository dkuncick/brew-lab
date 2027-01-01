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
