// Content security policy, structure check of records, limits on the mash pH target and trim, pinned workflow actions.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
require('../site/app/chem.js'); require('../site/app/records.js');
const C = globalThis.Chem, R = globalThis.Records;

test('policy lists the inline scripts by hash and the page has no inline handlers', () => {
  const html = read('site/app/index.html'), csp = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
  const script = csp.split(';').find(x => x.trim().startsWith('script-src'));
  const want = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => `'sha256-${crypto.createHash('sha256').update(m[1]).digest('base64')}'`);
  assert.deepStrictEqual(script.match(/'sha256-[^']+'/g), want);
  assert.ok(!/unsafe/.test(script));
  for (const f of ['index.html', 'app.js']) assert.ok(!/<[^>]*\son[a-z]+="/.test(read('site/app/' + f)), f + ': inline handler');
});

test('workflow actions are pinned to commits', () => {
  for (const [, ref] of read('.github/workflows/pages.yml').matchAll(/uses:\s*(.+)/g)) assert.match(ref, /^[\w/-]+@[0-9a-f]{40} # v\d+\.\d+\.\d+$/);
});

test('record check: wrong kinds are found, missing and unknown fields pass', () => {
  const tmpl = { name: '', water: { target: {}, enabled: [] }, log: [], extras: [] };
  const f = d => R.check('batch:a', { id: 'a', ...d }, tmpl);
  assert.strictEqual(f({}), null);
  assert.strictEqual(f({ name: null, other: 3, water: { enabled: ['gyp'] }, log: [{ qty: 'pH', value: 5.4 }], extras: [{ qty: 2 }] }), null);
  assert.strictEqual(f({ name: 5 }), 'name'); assert.strictEqual(f({ water: 'x' }), 'water'); assert.strictEqual(f({ log: {} }), 'log');
  assert.strictEqual(f({ log: [null] }), 'log.0'); assert.strictEqual(f({ log: [{ t: 5 }] }), 'log.0.t');
  assert.strictEqual(R.check('batch:b', { id: 'a' }, tmpl), 'id'); assert.strictEqual(R.check('malts', [], { list: [] }), 'record');
});

test('trim: dose inside the limits, none outside', () => {
  const lac = C.acidById('lac88'), t = (meas, target = 5.4, pred = 5.43) => C.trimDose(meas, pred, target, 200, lac);
  const a = t(5.52); assert.strictEqual(a.kind, 'acid');
  // 200 mEq/pH × 0.12 ÷ dissociated fraction ÷ mmol/mL
  assert.ok(Math.abs(a.ml - 200 * 0.12 / (1 / (1 + 10 ** (3.86 - 5.4))) / (1.206 * 0.88 / 90.08 * 1000)) < 1e-9);
  assert.strictEqual(t(5.41).kind, 'none'); assert.strictEqual(t(5.3).kind, 'soda');
  for (const x of [6.5, 54, 4.5, NaN]) assert.strictEqual(t(x).kind, 'reading');
  assert.strictEqual(t(5.73).kind, 'acid'); assert.strictEqual(t(5.74).kind, 'reading');
  for (const x of [4.5, 4.99, 5.81, 54]) assert.strictEqual(t(5.4, x).kind, 'target');
});
