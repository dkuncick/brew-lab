// End-to-end check of the safeguards: damaged records, dose limits, content security policy, and Disconnect.
// Run: npm run e2e (needs Playwright with Chromium). Google is simulated.
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const SITE = path.join(__dirname, '..', 'site');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const srv = http.createServer((q, s) => {
  let f = path.join(SITE, new URL(q.url, 'http://x').pathname.replace('/brew-lab/', '/')); if (f.endsWith('/')) f += 'index.html';
  fs.readFile(f, (e, d) => { if (e) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'text/plain' }); s.end(d); });
});
const GIS = `window.gisLoads=(window.gisLoads||0)+1;window.google={accounts:{oauth2:{initTokenClient:o=>({requestAccessToken:()=>{window.signIns=(window.signIns||0)+1;setTimeout(()=>window.refuse?o.error_callback({type:'popup_closed'}):o.callback({access_token:'tokNew',expires_in:3600,scope:o.scope}),10)}}),hasGrantedAllScopes:()=>true}}};`;
(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const br = await chromium.launch(), c = await br.newContext();
  await c.addInitScript(() => {
    sessionStorage.setItem('brewlab:browser', '1'); localStorage.setItem('brewlab:lastActive', String(Date.now()));
    window.csp = []; document.addEventListener('securitypolicyviolation', e => window.csp.push(e.violatedDirective + ' ' + e.blockedURI));
  });
  const p = await c.newPage(); p.setDefaultTimeout(4000);
  const errors = []; p.on('pageerror', e => errors.push(e.message));
  const cors = { 'access-control-allow-origin': '*' };
  let revoked = [], revokeStatus = 200;
  await c.route('https://accounts.google.com/gsi/client', r => r.fulfill({ contentType: 'text/javascript', body: GIS }));
  await c.route('https://www.googleapis.com/**', r => r.fulfill({ status: 500, headers: cors, contentType: 'application/json', body: '{"error":{"message":"test"}}' }));
  await c.route('https://oauth2.googleapis.com/revoke', r => { revoked.push(new URLSearchParams(r.request().postData()).get('token')); return r.fulfill({ status: revokeStatus, headers: cors, contentType: 'application/json', body: '{}' }); });
  const base = `http://localhost:${srv.address().port}/brew-lab/app/`;
  const go = async v => { await p.evaluate(x => { location.hash = x; }, v); await p.waitForTimeout(60); };
  const txt = s => p.locator(s).first().innerText();
  const restore = async text => { await go('settings'); await p.setInputFiles('#importFile', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(text) }); await p.waitForTimeout(150); return txt('#toast'); };
  await p.goto(base); await p.click('[data-act=example]'); await p.waitForTimeout(500);
  const good = await p.evaluate(() => { const k = Store.keys().find(x => x.startsWith('batch:')); return Store.get(k); });
  const pack = docs => JSON.stringify({ app: 'brew-lab', docs });
  const mk = (id, x) => ({ ...structuredClone(good), id, name: 'Bad ' + id, ...x });
  const VIEWS = await p.$$eval('#nav a', a => a.map(x => x.dataset.v));

  // Backup files: unreadable ones change nothing; a damaged record is skipped and named, the others are restored
  const before = await p.evaluate(() => JSON.stringify(Store.keys()));
  for (const t of ['', '{"app":"brew-lab","docs":{"batch:x":{"id"', 'null', '{"app":"brew-lab","docs":null}', '{"app":"brew-lab","docs":[]}', '{"app":"other","docs":{}}']) assert.match(await restore(t), /^Not restored/);
  assert.strictEqual(await p.evaluate(() => JSON.stringify(Store.keys())), before);
  const bads = { b1: { water: null }, b2: { grains: 'x' }, b3: { log: [null] }, b4: { date: 5 }, b5: { name: {} }, b6: { yeast: [] }, b7: { hops: { a: 1 } }, b8: { id: 'else' } };
  const t = await restore(pack({ ...Object.fromEntries(Object.entries(bads).map(([k, x]) => ['batch:' + k, mk(k, x)])), 'batch:ok1': mk('ok1', { name: 'Good one' }), malts: { list: 5 }, equipment: 3 }));
  assert.match(t, /^Restored 1 document\. Damaged and skipped: /); assert.match(t, /“Bad b1”/); assert.match(t, /malt library/);
  await p.reload(); await p.waitForTimeout(200); await go('batches');
  assert.strictEqual(await p.locator('.bcard').count(), 2); assert.strictEqual(await p.locator('#damaged').count(), 0);

  // Records damaged on the device by an earlier version: skipped and named on opening; Remove has an undo
  await p.evaluate(list => { for (const b of list) Store.put('batch:' + b.key, b.doc); }, Object.entries(bads).map(([key, x]) => ({ key, doc: mk(key, x) })));
  await p.evaluate(() => Store.put('equipment', { custom: 'x' }));
  await p.reload(); await p.waitForTimeout(200);
  assert.match(await txt('#damaged'), /Bad b1/); assert.match(await txt('#damaged'), /Equipment profile.*Default values/);
  assert.strictEqual(await p.locator('#damaged [data-act=saveDamaged]').count(), 9);
  for (const v of VIEWS) { await go(v); assert.ok(!/Loading|Page not shown/.test(await txt('#view')), v + ' opens'); }
  await go('batches'); await p.click('#damaged [data-key="batch:b1"][data-act=dropDamaged]'); assert.strictEqual(await p.locator('#damaged [data-act=saveDamaged]').count(), 8);
  await p.click('#undo'); assert.strictEqual(await p.locator('#damaged [data-act=saveDamaged]').count(), 9);
  await p.evaluate(ks => { for (const k of ks) Store.remove(k); }, ['equipment', ...Object.keys(bads).map(k => 'batch:' + k)]);
  await p.reload(); await p.waitForTimeout(200);
  // A page that fails while drawing says so, and the other pages keep working
  await p.evaluate(() => { const o = Chem.srmColor; Chem.srmColor = () => { Chem.srmColor = o; throw new Error('test fault'); }; }); await go('recipe');
  assert.match(await txt('#pageError'), /Page not shown/); await go('water'); assert.match(await txt('h1'), /Water/); await go('recipe'); assert.match(await txt('h1'), /Recipe/);

  // Target pH limit: no dose, no weigh-out list, a note on brew day; a valid target brings the dose back
  const target = async v => { await go('water'); await p.evaluate(() => { for (const d of document.querySelectorAll('details')) d.open = true; }); await p.fill('[data-k="b.water.mashPH"]', v); await p.waitForTimeout(50); };
  await target('4.5');
  assert.match(await txt('#acidOut'), /4\.50 is outside 5\.0–5\.8/); assert.match(await txt('#wstatus'), /Next: Acid/); assert.ok(!/mL/.test(await txt('#weighOut')));
  await go('shop'); assert.ok(!/Lactic/.test(await txt('#shopOut'))); await go('sheet'); assert.match(await txt('.warn'), /outside 5\.0–5\.8/);
  await target('5.4'); assert.match(await txt('#acidOut'), /to reach pH 5\.40/);
  // Trim limit
  await go('brewday'); await p.click('.pills button[title="Mash pH at 10–15 min"]');
  const read = async v => { await p.fill('[data-bd="bd-mash15-pH"]', v); await p.press('[data-bd="bd-mash15-pH"]', 'Tab'); await p.waitForTimeout(60); return txt('.bdstep .call, .bdstep .warn'); };
  for (const v of ['6.5', '54', '4.2']) { const s = await read(v); assert.match(s, /Check the reading/); assert.ok(!/Trim: add/.test(s)); }
  assert.match(await read('6.5'), /add the [\d.]+ mL held back/);
  assert.match(await read('5.6'), /Trim: add/);

  // Disconnect: a valid token is revoked; an expired one is renewed first; a refusal is reported
  const link = (ms) => p.evaluate(ms => { Store.setLocal('linked', true); Store.setLocal('token', { access: 'tokOld', exp: Date.now() + ms }); Store.setLocal('account', { emailAddress: 'a@example.com' }); }, ms);
  const disconnect = async () => { await p.reload(); await p.waitForTimeout(200); await go('settings'); await p.click('[data-act=disconnect]'); await p.waitForFunction(() => /Disconnected/.test(document.querySelector('#toast').textContent)); return txt('#toast'); };
  await link(3600000); assert.match(await disconnect(), /access revoked for all devices/); assert.deepStrictEqual(revoked, ['tokOld']);
  assert.deepStrictEqual(await p.evaluate(() => ['token', 'account', 'linked'].map(k => Store.getLocal(k, null))), [null, null, false]);
  await link(-1000); assert.match(await disconnect(), /access revoked/); assert.deepStrictEqual(revoked, ['tokOld', 'tokNew']);
  revokeStatus = 400; await link(3600000); assert.match(await disconnect(), /not revoked/); revokeStatus = 200;
  await p.evaluate(() => 0); await c.addInitScript(() => { window.refuse = true; }); await link(-1000); assert.match(await disconnect(), /not revoked/);
  assert.strictEqual(await p.evaluate(() => Store.getLocal('linked', null)), false);

  // Expired sign-in with unsynced changes: a mouse click renews it, a touch does not (browsers block that window); the button works by touch
  const signIns = async (touch) => {
    const d = await br.newContext({ hasTouch: touch }); await d.addInitScript(() => { sessionStorage.setItem('brewlab:browser', '1'); localStorage.setItem('brewlab:lastActive', String(Date.now())); });
    await d.route('https://accounts.google.com/gsi/client', r => r.fulfill({ contentType: 'text/javascript', body: GIS }));
    await d.route('https://www.googleapis.com/**', r => r.fulfill({ status: 500, headers: cors, contentType: 'application/json', body: '{"error":{"message":"test"}}' }));
    const x = await d.newPage(); x.setDefaultTimeout(4000); await x.goto(base); await x.click('[data-act=example]'); await x.waitForTimeout(500);
    await x.evaluate(() => { Store.setLocal('linked', true); Store.setLocal('token', { access: 'tokOld', exp: Date.now() - 1000 }); });
    const count = () => x.evaluate(() => window.signIns || 0), h = x.locator('#view h1').first();
    assert.ok(await x.evaluate(() => Store.dirtyCount() > 0)); assert.strictEqual(await count(), 0);
    await (touch ? h.tap() : h.click()); await x.waitForTimeout(300); const auto = await count();
    if (touch) { await x.evaluate(() => { location.hash = 'settings'; }); await x.locator('#safetyCard [data-act=connect]').tap(); await x.waitForTimeout(300); }
    const all = await count(); await d.close(); return [auto, all];
  };
  assert.deepStrictEqual(await Promise.all([signIns(false), signIns(true)]), [[1, 1], [0, 1]]);

  // Policy: no page of the app breaks it; other scripts and addresses are blocked
  for (const v of VIEWS) await go(v);
  assert.deepStrictEqual(await p.evaluate(() => window.csp), []);
  await go('recipe'); await p.click('[data-act=next]'); await p.waitForTimeout(60); assert.match(await txt('h1'), /Water/);
  const blocked = await p.evaluate(async () => {
    const s = document.createElement('script'); s.src = 'https://example.com/x.js'; document.head.append(s);
    const i = document.createElement('div'); i.innerHTML = '<img src="x" onerror="window.pwned=1">'; document.body.append(i);
    const f = await fetch('https://example.com/').then(() => 'sent', () => 'blocked'); await new Promise(r => setTimeout(r, 200)); return [f, window.pwned || 0, window.csp.length];
  });
  assert.strictEqual(blocked[0], 'blocked'); assert.strictEqual(blocked[1], 0); assert.ok(blocked[2] >= 3);
  assert.deepStrictEqual(errors, []);
  console.log('safeguards: ok'); await br.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
