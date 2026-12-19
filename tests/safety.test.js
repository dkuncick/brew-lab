// Browser detection for installation steps and the data-safety indicator.
const test = require('node:test');
const assert = require('node:assert');
require('../docs/app/safety.js');
const S = globalThis.Safety;
const UA = {
  winFirefox: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:146.0) Gecko/20100101 Firefox/146.0',
  winChrome: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36',
  winEdge: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0',
  macChrome: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36',
  androidChrome: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36',
  androidFirefox: 'Mozilla/5.0 (Android 15; Mobile; rv:146.0) Gecko/146.0 Firefox/146.0',
  focusLegacy: 'Mozilla/5.0 (Linux; Android 10) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Focus/8.0 Chrome/90.0 Mobile Safari/537.36',
  iosSafari: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  androidWebview: 'Mozilla/5.0 (Linux; Android 15; Pixel 8 Build/AP3A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36',
  iosAppView: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
  iosChrome: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/143.0 Mobile/15E148 Safari/604.1',
};

test('browser and OS detection', () => {
  const t = (k, browser, os, risk) => { const e = S.env(UA[k]); assert.deepStrictEqual([e.browser, e.os, e.risk], [browser, os, risk], k); };
  t('winFirefox', 'firefox', 'windows', true);
  t('winChrome', 'chrome', 'windows', false);
  t('winEdge', 'edge', 'windows', false);
  t('macChrome', 'chrome', 'mac', false);
  t('androidChrome', 'chrome', 'android', false);
  t('androidFirefox', 'firefox', 'android', true);
  t('focusLegacy', 'focus', 'android', true);
  t('iosSafari', 'safari', 'ios', false);
  t('iosChrome', 'chrome', 'ios', false);
  assert.strictEqual(S.env(UA.winFirefox, { standalone: true }).risk, false, 'installed app is not flagged');
  assert.strictEqual(S.env(UA.iosSafari).mobile, true);
});

test('install method per browser', () => {
  const m = k => S.env(UA[k]).install;
  assert.strictEqual(m('winChrome'), 'prompt'); assert.strictEqual(m('winEdge'), 'prompt'); assert.strictEqual(m('androidChrome'), 'prompt');
  assert.strictEqual(m('iosSafari'), 'ios'); assert.strictEqual(m('iosChrome'), 'other');
  assert.strictEqual(m('winFirefox'), 'other'); assert.strictEqual(m('androidWebview'), 'other'); assert.strictEqual(m('iosAppView'), 'other');
  assert.strictEqual(S.env(UA.androidWebview).browser, 'webview'); assert.strictEqual(S.env(UA.iosAppView).browser, 'webview');
  assert.strictEqual(S.env(UA.winChrome, { standalone: true }).install, 'installed');
  assert.match(S.installSteps(S.env(UA.androidWebview)).join(' '), /inside another app/);
});

test('install steps name the right browser path', () => {
  const st = k => S.installSteps(S.env(UA[k])).join(' ');
  assert.match(st('winChrome'), /address bar/);
  assert.match(st('winEdge'), /Apps → Install this site as an app/);
  assert.match(st('winFirefox'), /does not install/);
  assert.match(st('winFirefox'), /Edge or Chrome/);
  assert.match(st('androidChrome'), /Add to Home screen/);
  assert.match(st('androidFirefox'), /Chrome/);
  assert.match(st('iosSafari'), /Add to Home Screen/);
  assert.match(st('iosChrome'), /Safari/);
  assert.match(S.installSteps(S.env(UA.winChrome, { standalone: true }))[0], /installed app/);
  for (const k of Object.keys(UA)) for (const line of S.installSteps(S.env(UA[k]))) assert.ok(!/\byou(r)?\b/i.test(line), `impersonal: ${line}`);
});

test('data status and next step', () => {
  const ff = S.env(UA.winFirefox), ch = S.env(UA.winChrome);
  const L = (e, o) => { const l = S.level(e, o); return [l.id, l.next]; };
  assert.deepStrictEqual(L(ff, {}), ['risk', 'connect']);
  assert.deepStrictEqual(L(ch, {}), ['device', 'connect']);
  assert.deepStrictEqual(L(ch, { hasClient: false }), ['device', null]);
  assert.deepStrictEqual(L(ff, { linked: true, syncState: 'ok' }), ['synced', null]);
  assert.deepStrictEqual(L(ch, { linked: true, syncState: 'signin' }), ['device', 'signin']);
  assert.deepStrictEqual(L(ff, { linked: true, syncState: 'signin' }), ['risk', 'signin']);
  assert.deepStrictEqual(L(ch, { linked: true, syncState: 'error' }), ['device', 'retry']);
  assert.deepStrictEqual(L(ch, { linked: true, syncState: 'offline' }), ['device', null]);
  for (const st of ['ok', 'busy', 'offline', 'error', 'signin', 'off']) for (const e of [ff, ch]) for (const linked of [true, false]) {
    const l = S.level(e, { linked, syncState: st });
    assert.ok(!/\byou(r)?\b/i.test(l.label + l.detail), 'impersonal'); assert.ok(!/closed/i.test(l.label));
  }
});
