// End-to-end check of the batch record on a phone-size screen: brew-day readings, equipment values kept by a
// brewed batch, and a clean copy. Run: npm run e2e (needs Playwright with Chromium).
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const { chromium, devices } = require('playwright');
const SITE = path.join(__dirname, '..', 'site');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => {
  let f = path.join(SITE, new URL(q.url, 'http://x').pathname.replace('/brew-lab/', '/')); if (f.endsWith('/')) f += 'index.html';
  fs.readFile(f, (e, d) => { if (e) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'text/plain' }); s.end(d); });
});
(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const br = await chromium.launch();
  const c = await br.newContext({ ...devices['Pixel 7'], serviceWorkers: 'block' });
  await c.addInitScript(() => { sessionStorage.setItem('brewlab:browser', '1'); localStorage.setItem('brewlab:lastActive', String(Date.now())); });
  const p = await c.newPage(); p.setDefaultTimeout(4000);
  const errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.goto(`http://127.0.0.1:${srv.address().port}/brew-lab/app/`);
  const go = async v => { await p.evaluate(x => { location.hash = x; }, v); await p.waitForTimeout(60); };
  const txt = s => p.locator(s).first().innerText();
  const fill = async (s, v) => { await p.fill(s, v); await p.press(s, 'Tab'); await p.waitForTimeout(50); };
  const batches = async () => { await p.waitForTimeout(500); return p.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('brewlab:doc:batch')).map(k => JSON.parse(localStorage[k]))); };
  const step = async t => { await p.click(`.pills button[title="${t}"]`); await p.waitForTimeout(30); };
  await p.click('[data-act=example]');

  // Planning follows Equipment
  await go('equipment'); await fill('[data-k="eq.effPct"]', '80'); await go('recipe');
  const og80 = (await txt('#gkpi')).match(/1\.\d+/)[0];
  await go('equipment'); await fill('[data-k="eq.effPct"]', '72'); await go('recipe');
  const og72 = (await txt('#gkpi')).match(/1\.\d+/)[0]; assert.notStrictEqual(og80, og72, 'planning follows Equipment');

  // Another acid clears the planned dose
  await go('water'); await p.evaluate(() => { document.querySelector('#ws5 details').open = true; });
  await p.fill('[data-k="b.water.acidPlan"]', '5'); await p.selectOption('[data-k="b.water.acid"]', 'phos10');
  assert.strictEqual((await batches())[0].water.acidPlan, null, 'planned dose cleared with the acid');
  await p.click('#undo'); assert.strictEqual((await batches())[0].water.acidPlan, 5, 'undo restores the dose');
  await p.evaluate(() => { document.querySelector('#ws5 details').open = true; }); await p.selectOption('[data-k="b.water.acid"]', 'lac88');
  assert.ok(await p.evaluate(() => document.querySelector('#ws5 details').open), 'options stay open after a select');
  assert.match(await txt('#wstatus'), /Water plan complete/); assert.match(await txt('#weighOut'), /Gypsum/);
  await p.selectOption('[data-k="b.water.source"]', 'custom'); await go('brewday');
  assert.match(await txt('.bdstep'), /tap or custom/); await go('water'); await p.selectOption('[data-k="b.water.source"]', 'ro');

  // Phone: current tab in view on every page, malt names not cut off, no sideways scroll
  for (const v of await p.$$eval('#nav a', a => a.map(x => x.dataset.v))) {
    await go(v);
    assert.ok(await p.evaluate(() => { const a = document.querySelector('#nav a.on').getBoundingClientRect(), n = document.querySelector('#nav').getBoundingClientRect(); return a.left >= n.left - 1 && a.right <= n.right + 1; }), v + ': tab in view');
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), v + ': no sideways scroll');
  }
  await go('recipe'); assert.ok(await p.evaluate(() => document.querySelector('.grow select').clientWidth) > 200, 'malt name width');
  await go('shop'); await p.locator('#shopOut summary').first().click(); await p.locator('[data-act=have]').nth(1).check();
  assert.ok(await p.evaluate(() => document.querySelector('#shopOut details').open), 'substitutes stay open'); await p.locator('[data-act=have]').nth(1).uncheck();

  // Brew day: order, ingredients, both pH readings
  await go('brewday');
  const titles = await p.$$eval('.pills button', a => a.map(x => x.title));
  assert.deepStrictEqual(titles.slice(-4), ['Chill', 'Original gravity and volume', 'Oxygenate', 'Pitch yeast']);
  await fill('[data-bd="bd-water-tds"]', '4'); assert.strictEqual((await batches())[0].status, 'Planning', 'water check keeps planning');
  await step(titles[3]); assert.match(await txt('.bdstep'), /68–77 °F/);
  assert.strictEqual(await p.locator('[data-bd="bd-mash15-pH-trim"]').count(), 0);
  await fill('[data-bd="bd-mash15-pH"]', '5.52'); await fill('[data-bd="bd-mash15-pH-trim"]', '5.41');
  assert.match(await txt('.bdstep .call'), /On target/);
  let b = (await batches())[0];
  assert.deepStrictEqual(b.log.filter(e => e.qty === 'pH').map(e => e.value), [5.52, 5.41]);
  assert.strictEqual(b.status, 'Brew day'); assert.strictEqual(b.eq.effPct, 72);
  await step('Boil, 60 min'); assert.match(await txt('.bdstep'), /1 tablet Whirlfloc/);
  await step('Flame out'); await fill('[data-bd="bd-knockout-vol"]', '6.1');
  await step('Original gravity and volume'); await fill('[data-bd="bd-knockout-sg"]', '1.049'); await fill('[data-bd="bd-ferm-vol"]', '5');
  await step('Pitch yeast'); await p.click('[data-act=pitchNow]'); await p.click('[data-act=bdFinish]');

  // Calibration changes Equipment, not the brewed batch
  await go('notebook'); const before = await txt('#pvm'); assert.match(before, /after the trim/);
  await p.click('[data-act=applyCal][data-k=effPct]'); assert.strictEqual(await txt('#pvm'), before, 'prediction kept');
  await go('recipe'); assert.ok((await txt('#gkpi')).includes(og72));

  // Copy: plan kept, records left out, current equipment
  await go('shop'); await p.locator('[data-act=have]').first().check();
  await go('recipe'); await p.click('[data-act=dupBatch]');
  b = (await batches()).find(x => /copy/.test(x.name));
  assert.strictEqual(b.yeast.log.pitchAt, ''); assert.strictEqual(b.brewday.step, 0); assert.deepStrictEqual(b.shop.have, {});
  assert.strictEqual(b.eq, undefined); assert.strictEqual(b.log.length, 0); assert.strictEqual(b.grains.length, 4); assert.strictEqual(b.yeast.starter.steps.length, 1);

  // Dry yeast: no date needed; sprinkled dry on the sheet; temperatures in °F, stored in °C
  await p.click('#strainQ'); await p.fill('#strainQ', '34/70'); await p.keyboard.press('Enter'); await go('yeast');
  assert.ok(!/date/.test(await txt('#ystatus')));
  assert.match(await txt('#rehyd'), /77–84 °F/); await fill('[data-k="b.yeast.dry.rehydC"]', '77-86');
  assert.strictEqual((await batches()).find(x => /copy/.test(x.name)).yeast.dry.rehydC, '25-30'); assert.match(await txt('#rehyd'), /77-86 °F/);
  await p.selectOption('[data-k="b.yeast.dry.method"]', 'sprinkle'); await go('sheet');
  const sheet = await txt('.sheet'); assert.match(sheet, /Sprinkle dry/); assert.ok(!/Rehydrate/.test(sheet));

  // Strain choice: pack, sachet and starter cards follow it, and a cleared strain leaves nothing behind
  const cards = () => p.$$eval('#view h2, main h2', h => [...new Set(h.map(x => x.textContent))].filter(x => /^(Dry yeast|Rehydration|Liquid yeast|Repitch from slurry|Starter)$/.test(x)));
  const pick = async t => { await go('recipe'); await p.click('#strainQ'); await p.locator('#strainQList li', { hasText: t }).first().click(); await p.waitForTimeout(50); };
  const sg = () => p.getAttribute('[data-k="b.ferm.sched.restSG"]', 'placeholder');
  await go('batches'); await p.click('[data-act=newBatch]'); await go('recipe');
  assert.strictEqual(await p.inputValue('#strainQ'), 'No strain'); assert.strictEqual(await txt('#ysum'), 'No strain selected.');
  await go('yeast'); assert.deepStrictEqual(await cards(), [], 'new batch: no preparation'); assert.strictEqual(await sg(), '');
  await pick('WLP004'); await go('yeast'); assert.deepStrictEqual(await cards(), ['Liquid yeast', 'Starter']);
  await pick('Other (enter below)'); assert.strictEqual(await p.inputValue('#strainQ'), 'Other (enter below)'); assert.strictEqual(await p.inputValue('[data-k="b.yeast.name"]'), '');
  await go('yeast'); assert.deepStrictEqual(await cards(), [], 'Other: no cards until a form is chosen');
  await go('recipe'); await p.selectOption('[data-k="b.yeast.form"]', 'dry'); await go('yeast'); assert.deepStrictEqual(await cards(), ['Dry yeast', 'Rehydration']);
  await go('recipe'); await fill('[data-k="b.yeast.name"]', ' '); await p.selectOption('[data-k="b.yeast.form"]', 'liquid'); assert.strictEqual(await txt('#ysum'), 'No strain selected.');
  await pick('WLP004'); await pick('No strain'); assert.strictEqual(await p.inputValue('#strainQ'), 'No strain');
  await p.click('#undo'); assert.match(await p.inputValue('#strainQ'), /WLP004/); await pick('No strain'); await go('yeast'); assert.deepStrictEqual(await cards(), []);
  // Schedule boxes of one row line up, at phone and desktop widths
  for (const width of [412, 820, 1200, 1920]) {
    await p.setViewportSize({ width, height: 900 }); await p.waitForTimeout(50);
    const off = await p.$$eval('.fields', fs => fs.flatMap(f => { const q = [...f.querySelectorAll(':scope > label:not(.row)')].map(l => [l.getBoundingClientRect().bottom, l.querySelector('input,select').getBoundingClientRect().bottom]); return q.filter(x => q.some(y => Math.abs(x[0] - y[0]) < 1 && Math.abs(x[1] - y[1]) > 1)); }));
    assert.deepStrictEqual(off, [], 'boxes line up at ' + width);
  }

  // Schedule chart: ramps to scale, holds labeled with what ends them. Send to fridge asks first.
  await p.setViewportSize({ width: 412, height: 900 }); await pick('WLP004'); await go('yeast');
  await fill('[data-k="b.ferm.sched.rampH"]', '36'); await fill('[data-k="b.ferm.sched.restH"]', '48'); await fill('[data-k="b.ferm.sched.restSG"]', '1.027');
  for (const v of ['yeast', 'ferment']) {
    await go(v); const t = (await p.locator('.sched svg').textContent()).replace(/\s+/g, ' ');
    for (const x of ['Pitch ', 'Ramp', 'Ferment', 'Rest', 'Crash', '36 h', '48 h', '1.027', 'until 3 equal', 'diacetyl test']) assert.ok(t.includes(x), v + ' chart: ' + x);
    const len = await p.$$eval('.sched .ln:not(.hd)', l => l.slice(0, 2).map(x => x.x2.baseVal.value - x.x1.baseVal.value)); assert.ok(Math.abs(len[1] / len[0] - 48 / 36) < 0.01, 'ramps to scale');
    assert.ok(await p.$eval('.sched svg', s => { const a = s.getBoundingClientRect(); return [...s.querySelectorAll('text')].every(x => { const q = x.getBoundingClientRect(); return q.left >= a.left - 1 && q.right <= a.right + 1 && q.bottom <= a.bottom + 1; }); }), v + ' chart: labels inside');
  }
  for (const v of ['yeast', 'ferment']) { await go(v); assert.ok(await p.locator('button:text-is("Send to fridge")').isDisabled()); assert.strictEqual(await txt('a:text-is("Set up fridge link")'), 'Set up fridge link'); }
  await p.click('a:text-is("Set up fridge link")'); await p.waitForTimeout(60); assert.match(await txt('#view'), /Needs, set up once:[\s\S]*fridge controller[\s\S]*Home Assistant phone app/); assert.match(await p.locator('#view li a').first().getAttribute('href'), /brew-lab\/tree\/main\/firmware\/fridge-controller/); assert.match(await p.locator('#view li a').nth(1).getAttribute('href'), /fridge-controller#home-assistant$/);
  await p.evaluate(() => { Store.put('fridge', { home: 'http://fridge.test', away: '', id: 'test-webhook-0123456789' }); window.opened = []; HTMLAnchorElement.prototype.click = function () { window.opened.push(this.href); }; });
  for (const v of ['yeast', 'ferment', 'brewday']) {
    await go(v); if (v === 'brewday') await step('Pitch yeast');
    await p.click('[data-act=sendFridge]'); assert.match(await txt('dialog.ask'), /Replace the fridge’s numbers with “New batch”\? The stage is not changed\./);
    await p.keyboard.press('Enter'); await p.waitForTimeout(50); assert.strictEqual(await p.locator('dialog').count(), 0); // Cancel has the focus
  }
  assert.deepStrictEqual(await p.evaluate(() => window.opened), []);
  await p.click('[data-act=sendFridge]'); await p.click('dialog .yes');
  const sent = await p.evaluate(() => window.opened); assert.strictEqual(sent.length, 1); assert.match(sent[0], /fridge\.test\/api\/webhook\/.*ramp=36.*sg=1\.027/);

  // Brix log: raw values, marks, and a final gravity from the gravity box only
  await go('yeast'); await fill('[data-k="b.ferm.sched.restBrix"]', '9.1'); await go('ferment');
  await p.clock.install(); const read = async (day, bx) => { await p.clock.setSystemTime(new Date(2027, 0, day, 9)); await p.fill('#fg-bx', bx); await p.click('[data-act=fermAdd]'); };
  for (const [d, x] of [[3, '12.4'], [4, '9.1'], [5, '7.2'], [6, '7.2'], [7, '7.2']]) await read(d, x);
  const rows = async () => (await p.locator('section:has(#fg-bx) tbody tr').allInnerTexts()).map(x => x.replace(/\s+/g, ' '));
  let l = await rows(); assert.deepStrictEqual(l.map(x => [/12\.4 °Bx|9\.1 °Bx|7\.2 °Bx/.test(x), /rest value reached/.test(x), /same 3 days in a row/.test(x)]), [[true, false, false], [true, true, false], [true, false, false], [true, false, false], [true, false, true]]);
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'readings: no sideways scroll');
  await p.fill('#fg-bx', '55'); await p.click('[data-act=fermAdd]'); assert.strictEqual((await rows()).length, 5, 'Brix above 40 refused');
  await p.fill('#fg-bx', '7.2'); await p.click('[data-act=fermFinal]'); assert.strictEqual((await rows()).length, 5, 'Brix alone is not a final gravity');
  await p.fill('#fg-sg', '1.014'); await p.click('[data-act=fermFinal]'); l = await rows(); assert.strictEqual(l.length, 7); assert.match(await txt('#ylog'), /1\.014/);

  // Malt library: the default pH follows the color at once
  await go('malts'); const ph = await p.inputValue('[data-k="malts.1.pHDI"]'); await fill('[data-k="malts.1.L"]', '9');
  assert.notStrictEqual(await p.inputValue('[data-k="malts.1.pHDI"]'), ph);
  assert.deepStrictEqual(errors, []);
  console.log('batch record: ok'); await br.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
