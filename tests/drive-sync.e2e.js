// End-to-end check of Drive sync between two devices (a PC and a phone) against an in-memory Drive.
// Run: npm run e2e (needs Playwright with Chromium). site/ is served at /brew-lab/ on a local port,
// as on GitHub Pages; BREWLAB_URL points the test at another server instead.
const http = require('http'), fs = require('fs'), path = require('path');
const SITE = path.join(__dirname, '..', 'site');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain' };
function serve() {
  const srv = http.createServer((req, res) => {
    let u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (!u.startsWith('/brew-lab/')) { res.writeHead(404); return res.end(); }
    let f = path.join(SITE, u.slice('/brew-lab/'.length));
    if (!f.startsWith(SITE)) { res.writeHead(403); return res.end(); }
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
    fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); res.end(d); });
  });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r(srv)));
}
let BASE = process.env.BREWLAB_URL, server = null;
const { chromium } = require('playwright');
// ---- in-memory Drive ----
const files = {}; let seq = 1; let ver = 1;
let TAG_SEARCH_OFF = false; // simulates Drive search not yet returning appProperties matches
const LAGGING = new Set();   // file ids that tag search does not return yet (recent uploads)
const now = () => new Date(Date.now() + seq).toISOString();
function match(f, q) {
  let ok = true;
  const ap = q.match(/appProperties has \{ key='(\w+)' and value='(\w+)' \}/);
  if (ap) ok = ok && !TAG_SEARCH_OFF && !LAGGING.has(f.id) && f.appProperties?.[ap[1]] === ap[2];
  const par = [...q.matchAll(/'(\w+)' in parents/g)].map(x => x[1]); if (par.length) ok = ok && (f.parents || []).some(p => par.includes(p));
  const nm = q.match(/name='([^']+)'/); if (nm) ok = ok && f.name === nm[1];
  const mt = q.match(/mimeType='([^']+)'/); if (mt) ok = ok && f.mimeType === mt[1];
  if (/trashed=false/.test(q)) ok = ok && !f.trashed;
  return ok;
}
const pick = f => ({ id: f.id, name: f.name, version: String(f.version), modifiedTime: f.modifiedTime, createdTime: f.createdTime, appProperties: f.appProperties, parents: f.parents, trashed: !!f.trashed });
function parseMultipart(body, ct) {
  const b = ct.match(/boundary=(.+)$/)[1]; const parts = body.split('--' + b).slice(1, -1).map(p => p.split('\r\n\r\n').slice(1).join('\r\n\r\n').replace(/\r\n$/, ''));
  const ctype = (body.split('--' + b)[2].match(/Content-Type: ([^;\r\n]+)/) || [])[1];
  const meta = JSON.parse(parts[0]); if (!meta.mimeType && ctype) meta.mimeType = ctype;
  return { meta, content: parts[1] };
}
async function handle(route) {
  const req = route.request(); const u = new URL(req.url()); const m = req.method();
  const json = (o, s = 200) => route.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(o) });
  if (!req.headers()['authorization']?.startsWith('Bearer tok')) return json({ error: { message: 'auth' } }, 401);
  let mm;
  if (u.pathname === '/drive/v3/files' && m === 'GET') return json({ files: Object.values(files).filter(f => match(f, u.searchParams.get('q'))).map(pick) });
  if (u.pathname === '/drive/v3/files' && m === 'POST') { const meta = JSON.parse(req.postData()); const id = 'f' + seq++; files[id] = { id, ...meta, version: ver++, createdTime: now(), modifiedTime: now() }; return json(pick(files[id])); }
  if (u.pathname === '/upload/drive/v3/files' && m === 'POST') { const { meta, content } = parseMultipart(req.postData(), req.headers()['content-type']); const id = 'f' + seq++; files[id] = { id, ...meta, content, version: ver++, createdTime: now(), modifiedTime: now() }; return json(pick(files[id])); }
  if ((mm = u.pathname.match(/^\/upload\/drive\/v3\/files\/(\w+)$/)) && m === 'PATCH') { const f = files[mm[1]]; if (!f) return json({ error: { message: 'nf' } }, 404); const { meta, content } = parseMultipart(req.postData(), req.headers()['content-type']); Object.assign(f, meta, { content, version: ver++, modifiedTime: now() }); return json(pick(f)); }
  if ((mm = u.pathname.match(/^\/drive\/v3\/files\/(\w+)$/))) {
    const f = files[mm[1]]; if (!f) return json({ error: { message: 'nf' } }, 404);
    if (m === 'PATCH') { Object.assign(f, JSON.parse(req.postData()), { version: ver++ }); return json(pick(f)); }
    if (u.searchParams.get('alt') === 'media') return route.fulfill({ status: 200, contentType: 'application/json', body: f.content });
    return json(pick(f));
  }
  return json({ error: { message: 'unhandled ' + m + ' ' + u.pathname } }, 500);
}
const GIS = `window.google={accounts:{oauth2:{initTokenClient:o=>({requestAccessToken:()=>setTimeout(()=>o.callback({access_token:'tok'+Math.random(),expires_in:3600,scope:o.scope}),10)}),hasGrantedAllScopes:()=>true,revoke:()=>{}}}};`;
(async () => {
  if (!BASE) { server = await serve(); BASE = `http://localhost:${server.address().port}/brew-lab/app/`; }
  const br = await chromium.launch();
  async function device(name) {
    const ctx = await br.newContext();
    await ctx.addInitScript(() => { sessionStorage.setItem('brewlab:browser', '1'); localStorage.setItem('brewlab:lastActive', String(Date.now())); }); // skip the install welcome screen and the launch splash
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log(name, 'pageerror', e.message));
    await ctx.route('https://www.googleapis.com/**', handle);
    await ctx.route('https://accounts.google.com/gsi/client', r => r.fulfill({ contentType: 'text/javascript', body: GIS }));
    await p.goto(BASE + '#settings'); await p.waitForTimeout(300);
    return p;
  }
  // Sync from Settings → Data and sync (the sidebar cloud opens that card), then return to the page.
  async function syncNow(p) {
    const h = await p.evaluate(() => location.hash);
    await p.click('#syncBtn'); await p.waitForTimeout(200);
    await p.click('#safetyCard button.pri, #safetyCard [data-act="syncNow"]');
    await p.waitForTimeout(600); await p.evaluate(h => { location.hash = h; }, h); await p.waitForTimeout(200);
  }
  const A = await device('PC'), B = await device('phone');
  const names = p => p.evaluate(() => Object.values(JSON.parse(JSON.stringify(Store.keys().filter(k => k.startsWith('batch:')).map(k => Store.get(k).name)))));
  await A.goto(BASE + '#batches'); await A.click('text=Load example Altbier'); await A.waitForTimeout(600);
  await A.goto(BASE + '#settings'); await A.click('#safetyCard button.pri'); await A.waitForTimeout(800);
  console.log('Drive files after A connect:', Object.values(files).map(f => `${f.name}${f.trashed ? ' (trashed)' : ''}`));
  console.log('A label:', await A.textContent('#sync'), 'toast:', await A.textContent('#toast'));
  await B.click('#safetyCard button.pri'); await B.waitForTimeout(800);
  console.log('B batches after connect:', await names(B));
  // B renames
  await B.evaluate(() => location.hash = 'recipe'); await B.waitForTimeout(200);
  await B.fill('#f-b-name', 'Altbier No. 1'); await B.waitForTimeout(500);
  await syncNow(B); await B.waitForTimeout(800);
  await syncNow(A); await A.waitForTimeout(800);
  console.log('A batches after B rename:', await names(A), '| A hero:', await A.evaluate(() => document.querySelector('#curb b')?.textContent));
  console.log('Drive names:', Object.values(files).filter(f => !f.trashed).map(f => f.name));
  // conflict: both edit, B syncs first (B newer)
  await A.evaluate(() => location.hash = 'recipe'); await A.waitForTimeout(200);
  await A.fill('#f-b-style', 'Düsseldorf alt (A edit)'); await A.waitForTimeout(500);
  await B.fill('#f-b-style', 'Altbier (B edit)'); await B.waitForTimeout(500);
  await syncNow(B); await B.waitForTimeout(800);
  await syncNow(A); await A.waitForTimeout(1200);
  console.log('A batches after conflict:', await names(A));
  console.log('A styles:', await A.evaluate(() => Store.keys().filter(k => k.startsWith('batch:')).map(k => Store.get(k).style)));
  await syncNow(B); await B.waitForTimeout(1000);
  console.log('B batches after conflict sync:', await names(B));
  // delete on A
  await A.evaluate(() => location.hash = 'batches'); await A.waitForTimeout(200);
  A.on('dialog', d => d.accept());
  // Undo within the window: the batch returns, keeps its Drive file, and no copy appears.
  await A.click('.bcard >> nth=0'); await A.waitForTimeout(200);
  const undoName = await A.inputValue('#f-b-name'); const before = await names(A);
  const keysOf = () => A.evaluate(() => Store.keys().filter(k => k.startsWith('batch:')));
  const k0 = await keysOf();
  await A.click('text=Delete this batch'); await A.waitForTimeout(300);
  const k1 = await keysOf(); const uKey = k0.find(k => !k1.includes(k));
  const fileOf = key => Object.values(files).filter(f => f.appProperties?.key === key && f.name.endsWith('.json'));
  await syncNow(A); await A.waitForTimeout(800);
  const midNames = await names(A), midTrashed = fileOf(uKey).some(f => f.trashed);
  await A.click('#undo'); await A.waitForTimeout(300); await syncNow(A); await A.waitForTimeout(800);
  const afterUndo = await names(A), copies = fileOf(uKey).filter(f => !f.trashed).length;
  console.log('undo:', undoName, 'mid', midNames.includes(undoName), 'midTrashed', midTrashed, 'after', afterUndo.includes(undoName), 'files', copies);
  if (midNames.includes(undoName) || midTrashed || !afterUndo.includes(undoName) || copies !== 1 || afterUndo.length !== before.length) { console.error('UNDO DELETE FAILED'); process.exitCode = 1; }
  // Delete for good: the Drive file is trashed only after the undo window.
  await A.evaluate(() => location.hash = 'batches'); await A.waitForTimeout(200);
  await A.click('.bcard >> nth=0'); await A.waitForTimeout(200);
  const delName = await A.inputValue('#f-b-name'); const d0 = await keysOf();
  await A.click('text=Delete this batch'); await A.waitForTimeout(600);
  const d1 = await keysOf(); const dKey = d0.find(k => !d1.includes(k));
  await syncNow(A); await A.waitForTimeout(800);
  const early = fileOf(dKey).some(f => f.trashed);
  await A.waitForTimeout(12500); await syncNow(A); await A.waitForTimeout(800);
  const late = Object.values(files).filter(f => f.appProperties?.key === dKey && !f.trashed).length;
  console.log('delete:', delName, 'trashed during window', early, 'untrashed after', late);
  if (early || late) { console.error('DEFERRED DELETE FAILED'); process.exitCode = 1; }
  await syncNow(B); await B.waitForTimeout(800);
  console.log('after delete A:', await names(A), 'B:', await names(B));
  console.log('Drive:', Object.values(files).map(f => `${f.name}${f.trashed ? ' (trashed)' : ''}`));
  const csv = Object.values(files).find(f => f.name.endsWith('.csv') && !f.trashed); console.log('csv:', csv?.content);
  // Case seen in use: one existing Brew lab folder (found by its tag), a batch uploaded minutes earlier
  // that tag search does not return yet, and a wiped device that loads the example and then connects.
  await A.evaluate(() => location.hash = 'batches'); await A.click('text=New batch'); await A.waitForTimeout(300);
  await A.fill('#f-b-name', 'Düsseldorf Alt No. 1'); await A.waitForTimeout(500); await syncNow(A); await A.waitForTimeout(800);
  const alt = Object.values(files).find(f => f.name.includes('Düsseldorf Alt No. 1') && f.name.endsWith('.json')); LAGGING.add(alt.id);
  const W = await device('wiped Chrome');
  await W.goto(BASE + '#batches'); await W.click('text=Load example Altbier'); await W.waitForTimeout(600);
  await syncNow(W); await W.waitForTimeout(1200);
  const wn = await names(W); console.log('W batches after connect:', wn);
  const roots0 = Object.values(files).filter(f => f.name === 'Brew lab' && !f.trashed).length;
  if (!wn.includes('Düsseldorf Alt No. 1') || !wn.includes('Altbier (example)') || roots0 !== 1) { console.error('LAGGING-DOC RESTORE FAILED'); process.exitCode = 1; }
  LAGGING.clear();

  // Fresh device (storage wiped), Drive search not returning tags, one batch file without its tag:
  // connecting restores every batch and does not create a second "Brew lab" folder.
  await A.evaluate(() => location.hash = 'batches'); await A.click('text=New batch'); await A.waitForTimeout(300);
  await A.fill('#f-b-name', 'Dunkel No. 1'); await A.waitForTimeout(500); await syncNow(A); await A.waitForTimeout(800);
  const untag = Object.values(files).find(f => f.name.includes('Dunkel No. 1') && f.name.endsWith('.json')); delete untag.appProperties;
  TAG_SEARCH_OFF = true;
  const C = await device('wiped PC');
  await C.goto(BASE + '#batches'); await C.waitForTimeout(300);
  console.log('C empty state:', (await C.textContent('.empty')).replace(/\s+/g, ' ').trim());
  await C.click('text=Restore from Google Drive'); await C.waitForTimeout(1200);
  const cn = await names(C); console.log('C batches after restore:', cn, '| toast:', await C.textContent('#toast'));
  const roots = Object.values(files).filter(f => f.name === 'Brew lab' && !f.trashed).length;
  console.log('Brew lab folders:', roots);
  if (!cn.includes('Dunkel No. 1') || !cn.includes('Düsseldorf Alt No. 1') || roots !== 1) { console.error('RESTORE FAILED'); process.exitCode = 1; }
  // Fridge link: saved on one device, it reaches a wiped device through Drive; the address choice stays per device;
  // a link kept by version 1.20 moves over but does not replace the one in Drive; the backup leaves it out.
  const FID = 'test-webhook-0123456789', open = async p => { await p.evaluate(() => { location.hash = 'settings'; }); await p.waitForTimeout(300); };
  await open(A); await A.fill('#ha-home', '192.168.1.50'); await A.fill('#ha-away', 'http://100.99.1.2/lovelace/0'); await A.fill('#haHook', FID);
  await A.click('[data-act="saveFridge"]'); await A.waitForTimeout(300); await A.click('[data-at="away"]'); await syncNow(A); await A.waitForTimeout(800);
  const D = await device('second wiped PC');
  await D.evaluate(() => { Store.setLocal('fridge', { base: 'http://100.70.0.1', id: 'old-device-link-000000' }); });
  await D.reload(); await D.waitForTimeout(300);
  const moved = await D.evaluate(() => [Store.get('fridge').away, Store.getLocal('fridge', null)]);
  await D.click('#safetyCard button.pri'); await D.waitForTimeout(1200); await open(D);
  const linkD = await D.evaluate(() => Store.get('fridge')), used = p => p.textContent('[data-act="fridgeAt"].sel');
  await D.click('[data-at="home"]'); await syncNow(A); await A.waitForTimeout(500); await open(A);
  const [dl] = await Promise.all([A.waitForEvent('download'), A.click('[data-act="exportAll"]')]);
  const backup = fs.readFileSync(await dl.path(), 'utf8'), use = [await used(A), await used(D)];
  console.log('fridge link:', JSON.stringify({ moved, linkD, use, inBackup: backup.includes(FID) }));
  if (moved[0] !== 'http://100.70.0.1' || moved[1] || linkD.home !== 'http://192.168.1.50' || linkD.away !== 'http://100.99.1.2' || linkD.id !== FID || use.join() !== 'Tailscale,Home' || backup.includes(FID) || !backup.includes('"equipment"') && !backup.includes('"batch:')) { console.error('FRIDGE LINK FAILED'); process.exitCode = 1; }
  {
  // Damaged files in Drive: the good copy on the device stays, the file is named, sync goes on, and nothing is trashed.
  const bf = () => Object.values(files).filter(f => !f.trashed && f.appProperties?.key?.startsWith('batch:') && f.appProperties.brewlab === 'doc');
  await syncNow(A); await A.waitForTimeout(800);
  const [f1, f2] = bf(), k1 = f1.appProperties.key, k2 = f2.appProperties.key, was = f1.content, names0 = (await names(A)).length, was2 = f2.content;
  f1.content = was.slice(0, 40); f1.version = ver++; f2.content = JSON.stringify({ ...JSON.parse(f2.content), grains: 'x' }); f2.version = ver++;
  await syncNow(A); await A.waitForTimeout(800);
  const E = await device('new'); await E.click('#safetyCard button.pri'); await E.waitForTimeout(1200);
  const dmg = { state: await A.evaluate(() => Drive.status.state), kept: (await names(A)).length === names0 && await A.evaluate(k => Array.isArray(Store.get(k).grains), k2), toastA: await A.textContent('#toast'),
    untouched: f1.content === was.slice(0, 40), stateE: await E.evaluate(() => Drive.status.state), cardE: await E.locator('#damaged').innerText(), e1: await E.evaluate(k => Store.get(k), k1), trashed: Object.values(files).filter(f => f.trashed && [k1, k2].includes(f.appProperties?.key) && f.version > f1.version).length };
  // The reverse: a record damaged on the device is replaced by the good copy in Drive.
  f1.content = was; f1.version = ver++; f2.content = was2; f2.version = ver++; await syncNow(A); await A.waitForTimeout(800);
  await A.evaluate(k => { Store.put(k, { ...Store.get(k), grains: 'x' }); }, k2); await syncNow(A); await A.waitForTimeout(800);
  dmg.healed = await A.evaluate(k => Array.isArray(Store.get(k).grains), k2) && Array.isArray(JSON.parse(f2.content).grains);
  console.log('damaged files:', JSON.stringify(dmg));
  if (dmg.state !== 'ok' || !dmg.kept || !/Damaged file skipped/.test(dmg.toastA) || dmg.stateE !== 'ok' || !/grains/.test(dmg.cardE) || dmg.e1 !== null || dmg.trashed || !dmg.untouched || !dmg.healed) { console.error('DAMAGED FILES FAILED'); process.exitCode = 1; }
  }
  await br.close(); server?.close();
})();
