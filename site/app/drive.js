// Brew lab — Google Drive sync.
// Signs in with Google Identity Services (token model) and the drive.file scope:
// the app can only see files it created itself. Nothing else in Drive is readable.
//
// Layout in Drive (all plain files, readable without the app):
//   Brew lab/equipment.json, malts.json, settings.json
//   Brew lab/batches/<date> <name>.json             (the batch record)
//   Brew lab/batches/<date> <name> notebook.csv     (notebook export, written by the app)
// Each file carries appProperties {brewlab:'doc', key, updated} so renames are safe.
(function (g) {
  'use strict';
  const API = 'https://www.googleapis.com/drive/v3';
  const UP = 'https://www.googleapis.com/upload/drive/v3';
  const SCOPE = 'https://www.googleapis.com/auth/drive.file';
  const REVOKE = 'https://oauth2.googleapis.com/revoke';
  const FOLDER = 'application/vnd.google-apps.folder';
  const S = g.Store;

  const clientId = () => (g.BREWLAB_CONFIG?.googleClientId || '').trim();

  // ---------- Sign-in ----------
  let gis = null;
  function loadGis() {
    if (g.google?.accounts?.oauth2) return Promise.resolve();
    if (gis) return gis;
    gis = new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
      s.onload = () => res(); s.onerror = () => { gis = null; rej(new Error('Google is unreachable. Check the network connection.')); };
      document.head.appendChild(s);
    });
    return gis;
  }
  function tokenValid() { const t = S.getLocal('token', null); return t && t.exp - 60000 > Date.now() ? t.access : null; }
  async function signIn() {
    const id = clientId();
    if (!id) throw new Error('No Google client ID in config.js.');
    await loadGis();
    return new Promise((res, rej) => {
      const tc = g.google.accounts.oauth2.initTokenClient({
        client_id: id, scope: SCOPE,
        callback: r => {
          if (r.error) return rej(new Error(r.error_description || r.error));
          if (!g.google.accounts.oauth2.hasGrantedAllScopes(r, SCOPE)) return rej(new Error('Drive access was not granted.'));
          S.setLocal('token', { access: r.access_token, exp: Date.now() + (+r.expires_in || 3600) * 1000 });
          S.setLocal('linked', true);
          res(r.access_token);
        },
        error_callback: e => rej(e?.type === 'popup_closed' ? Object.assign(new Error('Google sign-in canceled.'), { canceled: true }) : new Error(e?.type === 'popup_failed_to_open' ? 'The Google sign-in window was blocked; pop-ups for this site need to be allowed.' : (e?.message || 'Google sign-in failed.'))),
      });
      // Empty prompt: Google asks for consent only if this account has not granted access yet.
      tc.requestAccessToken({ prompt: '' });
    });
  }
  // Revoking needs a valid token. An expired one is renewed first (Google's window closes by itself for an
  // account that already granted access). Google's endpoint is called directly: the callback of its script
  // reports success when the request did not get through. Returns true once Google has confirmed.
  async function revoke() {
    try {
      const tok = tokenValid() || await signIn();
      const r = await fetch(REVOKE, { method: 'POST', body: new URLSearchParams({ token: tok }) });
      return r.ok;
    } catch (e) { return false; }
  }
  async function signOut() {
    const ok = await revoke();
    S.setLocal('token', null); S.setLocal('linked', false); S.setLocal('rootId', null); S.setLocal('account', null);
    S.unlinkAll();
    setStatus('off', 'Not connected to Drive');
    return ok;
  }

  // ---------- REST ----------
  class AuthError extends Error { }
  async function call(method, url, { body, headers = {}, raw = false } = {}) {
    const tok = tokenValid(); if (!tok) throw new AuthError('Sign-in expired');
    const r = await fetch(url, { method, body, headers: { Authorization: 'Bearer ' + tok, ...headers } });
    if (r.status === 401) { S.setLocal('token', null); throw new AuthError('Sign-in expired'); }
    if (r.status === 404) { const e = new Error('not found'); e.status = 404; throw e; }
    if (!r.ok) { let m = r.statusText; try { m = (await r.json()).error.message; } catch (e) { } const e = new Error(`Drive: ${m}`); e.status = r.status; throw e; }
    if (raw) return r.text();
    return r.status === 204 ? null : r.json();
  }
  const q = s => encodeURIComponent(s);
  async function list(query, fields = 'id,name,version,modifiedTime,appProperties,parents') {
    const out = []; let page = '';
    do {
      const res = await call('GET', `${API}/files?q=${q(query)}&spaces=drive&pageSize=1000&fields=nextPageToken,files(${fields})${page ? '&pageToken=' + q(page) : ''}`);
      out.push(...res.files); page = res.nextPageToken || '';
    } while (page);
    return out;
  }
  // Finds the app's folder by its tag, or by name (a folder the app created whose tag is not
  // returned by search yet), so a fresh device never starts a second "Brew lab" folder.
  async function ensureFolder(tag, name, parent) {
    const oldest = fs => fs.sort((a, b) => a.createdTime.localeCompare(b.createdTime))[0].id;
    const found = await list(`appProperties has { key='brewlab' and value='${tag}' } and mimeType='${FOLDER}' and trashed=false`, 'id,createdTime');
    if (found.length) return oldest(found);
    const byName = await list(`name='${name}' and mimeType='${FOLDER}' and trashed=false${parent ? ` and '${parent}' in parents` : ''}`, 'id,createdTime');
    if (byName.length) {
      const id = oldest(byName);
      try { await call('PATCH', `${API}/files/${id}`, { body: JSON.stringify({ appProperties: { brewlab: tag } }), headers: { 'Content-Type': 'application/json' } }); } catch (e) { }
      return id;
    }
    const meta = { name, mimeType: FOLDER, appProperties: { brewlab: tag } };
    if (parent) meta.parents = [parent];
    return (await call('POST', `${API}/files?fields=id`, { body: JSON.stringify(meta), headers: { 'Content-Type': 'application/json' } })).id;
  }
  async function upload(fileId, meta, content, mime) {
    const b = 'brewlab' + Math.random().toString(36).slice(2);
    const body = `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\nContent-Type: ${mime}; charset=UTF-8\r\n\r\n${content}\r\n--${b}--`;
    const headers = { 'Content-Type': `multipart/related; boundary=${b}` };
    const f = 'fields=id,version,modifiedTime';
    if (fileId) {
      const { parents, ...upd } = meta;
      try { return await call('PATCH', `${UP}/files/${fileId}?uploadType=multipart&${f}`, { body: body.replace(JSON.stringify(meta), JSON.stringify(upd)), headers }); }
      catch (e) { if (e.status !== 404) throw e; }
    }
    return call('POST', `${UP}/files?uploadType=multipart&${f}`, { body, headers });
  }
  const account = () => call('GET', `${API}/about?fields=user(displayName,emailAddress)`).then(r => r.user).catch(() => null);
  const download = id => call('GET', `${API}/files/${id}?alt=media`, { raw: true }).then(t => JSON.parse(t));
  async function trash(id) { try { await call('PATCH', `${API}/files/${id}`, { body: JSON.stringify({ trashed: true }), headers: { 'Content-Type': 'application/json' } }); } catch (e) { if (e.status !== 404) throw e; } }
  async function isGone(id) { try { const f = await call('GET', `${API}/files/${id}?fields=trashed`); return !!f.trashed; } catch (e) { if (e.status === 404) return true; throw e; } }

  // ---------- File naming ----------
  const safe = s => String(s || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
  function fileName(key, data) {
    if (key.startsWith('batch:')) return `${safe(data?.date) || 'undated'} ${safe(data?.name) || 'batch'}`;
    return key;
  }

  // ---------- Sync ----------
  const told = new Set(); // damaged Drive files already named, as id:version
  let running = null, again = false;
  const status = { state: 'off', msg: '', last: S.getLocal('lastSync', null) };
  const setStatus = (state, msg) => { Object.assign(status, { state, msg }); S.emit({ type: 'status', status }); };

  async function sync({ interactive = false, hooks = {} } = {}) {
    if (running) { again = true; return running; }
    running = (async () => {
      await null; // let `running` be assigned before any early return clears it
      try {
        if (!clientId()) { setStatus('off', 'Not connected to Drive'); if (interactive) throw new Error('No Google client ID in config.js.'); return; }
        if (!tokenValid()) {
          if (!interactive) { setStatus(S.getLocal('linked', false) ? 'signin' : 'off', S.getLocal('linked', false) ? 'Sign-in needed to sync' : 'Not connected to Drive'); return; }
          await signIn();
        }
        if (!navigator.onLine) { setStatus('offline', 'Offline: changes are kept on this device'); if (interactive) throw new Error('Offline. Changes are kept on this device.'); return; }
        setStatus('busy', 'Syncing…');
        const root = await ensureFolder('root', 'Brew lab', null);
        const bdir = await ensureFolder('batches', 'batches', root);
        if (S.getLocal('rootId', null) !== root) { if (S.getLocal('rootId', null)) S.unlinkAll(); S.setLocal('rootId', root); }

        // 1. Deletions made on this device
        // Files of docs deleted here are never pulled back, including those still in an undo window.
        const skip = new Set(S.tombAll());
        const tomb = S.tombstones();
        for (const id of tomb) await trash(id);
        S.clearTomb(tomb);

        if (interactive) { const u = await account(); if (u) S.setLocal('account', u); }

        // 2. What Drive has: tagged files, plus every JSON file in the two folders (search can lag
        // behind new files, and a file without its tag is still recognized by name or content).
        const tagged = await list(`appProperties has { key='brewlab' and value='doc' } and trashed=false`);
        const inFolders = await list(`('${root}' in parents or '${bdir}' in parents) and mimeType='application/json' and trashed=false`);
        const seen = new Set(), files = [];
        for (const f of [...tagged, ...inFolders]) if (!seen.has(f.id) && !skip.has(f.id)) { seen.add(f.id); files.push(f); }
        const remote = {}, unread = new Set();
        for (const f of files) {
          let k = f.appProperties?.key;
          if (!k && (f.parents || []).includes(root)) k = { 'equipment.json': 'equipment', 'malts.json': 'malts', 'settings.json': 'settings', 'fridge.json': 'fridge' }[f.name];
          if (!k && (f.parents || []).includes(bdir)) { try { const d = await download(f.id); if (d?.id) { k = 'batch:' + d.id; f.data = d; } } catch (e) { } }
          if (!k) continue;
          if (!remote[k] || f.modifiedTime > remote[k].modifiedTime) remote[k] = f;
        }
        const csvs = await list(`appProperties has { key='brewlab' and value='csv' } and trashed=false`, 'id,modifiedTime,appProperties');
        const csvBy = {};
        for (const f of csvs) if (!skip.has(f.id)) (csvBy[f.appProperties?.key] ??= []).push(f);
        const changed = [], notes = [];
        // A damaged file is named once per version and never replaces a good copy on this device.
        const damaged = (key, f) => { const v = f.id + ':' + f.version; if (!told.has(v)) { told.add(v); notes.push(`Damaged file skipped in Google Drive: ${f.name}`); } unread.add(key); };

        // 3. Pull
        for (const [key, f] of Object.entries(remote)) {
          const m = S.meta(key), sick = S.get(key) != null && !!hooks.fault?.(key, S.get(key)); // a good copy in Drive replaces a damaged local one
          if (!sick && m && m.fileId === f.id && m.version === f.version) continue; // unchanged remotely
          let data = null;
          const load = async () => { // null: the file cannot be used
            try { data = f.data || await download(f.id); } catch (e) { if (!(e instanceof SyntaxError)) throw e; }
            if (data != null && !(S.get(key) != null && hooks.fault?.(key, data))) return true; // without a local copy the app stores and names it
            damaged(key, f); return false;
          };
          if (m && m.dirty && !sick) {
            // Both sides changed: the later edit wins; a losing batch is kept as a copy.
            const remoteNewer = (f.appProperties?.updated || '') > (m.updated || '');
            if (!remoteNewer) { S.markSynced(key, { fileId: f.id, version: f.version }, '__keep_dirty__'); continue; }
            if (!await load()) continue;
            if (key.startsWith('batch:') && hooks.keepConflictCopy) { hooks.keepConflictCopy(key, S.get(key)); notes.push('Sync conflict: local edits kept as a copy of the batch'); }
            else notes.push(`Took the newer ${key} from Drive`);
          }
          if (data == null && !await load()) continue;
          S.putRemote(key, data, { fileId: f.id, version: f.version, rootId: root });
          const mm = S.meta(key); mm.updated = f.appProperties?.updated || mm.updated;
          changed.push(key);
        }

        // 4. Removed elsewhere, or push local changes
        for (const key of S.keys()) {
          const m = S.meta(key);
          if (m.fileId && !remote[key] && m.rootId === root) {
            if (await isGone(m.fileId)) {
              if (!m.dirty) { S.removeRemote(key); changed.push(key); continue; }
              delete m.fileId;
            }
          }
          if (!m.dirty && m.fileId) continue;
          const data = S.get(key); if (data == null || hooks.fault?.(key, data)) continue; // a damaged record stays off Drive
          const updated = m.updated;
          const parent = key.startsWith('batch:') ? bdir : root;
          const base = fileName(key, data);
          const res = await upload(m.fileId, { name: base + '.json', parents: [parent], appProperties: { brewlab: 'doc', key, updated } }, JSON.stringify(data, null, 2), 'application/json');
          const info = { fileId: res.id, version: res.version, rootId: root };
          if (key.startsWith('batch:') && hooks.csv) {
            const csv = await upload(csvBy[key]?.[0]?.id, { name: base + ' notebook.csv', parents: [parent], appProperties: { brewlab: 'csv', key } }, hooks.csv(data), 'text/csv');
            info.csvId = csv.id;
          }
          S.markSynced(key, info, updated);
          if (info.csvId) csvBy[key] = [{ id: info.csvId }, ...(csvBy[key] || []).filter(f => f.id !== info.csvId)];
        }
        // 5. Notebook CSVs whose batch is gone, or duplicates
        const live = new Set(S.keys());
        for (const [key, fs] of Object.entries(csvBy)) for (const [i, f] of fs.entries()) if (!unread.has(key) && (!live.has(key) || i > 0)) await trash(f.id);
        status.last = new Date().toISOString(); S.setLocal('lastSync', status.last);
        status.pulled = changed.filter(k => k.startsWith('batch:') && S.get(k)).length;
        status.remoteBatches = Object.keys(remote).filter(k => k.startsWith('batch:')).length;
        setStatus('ok', 'Synced with Drive');
        if (changed.length || notes.length) S.emit({ type: 'remote', changed, notes });
      } catch (e) {
        if (e?.canceled) { const l = S.getLocal('linked', false); setStatus(l ? 'signin' : 'off', l ? 'Sign-in needed to sync' : 'Not connected to Drive'); }
        else if (e instanceof AuthError) setStatus('signin', 'Sign-in needed to sync');
        else if (!navigator.onLine || e instanceof TypeError) setStatus('offline', 'Offline: changes are kept on this device');
        else setStatus('error', e.message || 'Sync failed');
        if (interactive) throw e;
      } finally {
        running = null;
        if (again) { again = false; setTimeout(() => sync({ hooks }), 500); }
      }
    })();
    return running;
  }

  g.Drive = { sync, signIn, signOut, status, clientId, tokenValid, SCOPE };
})(window);
