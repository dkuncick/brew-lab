// Brew lab — local-first document store.
// Every document lives in this device's localStorage and is the working copy.
// Google Drive (drive.js) is the shared copy; sync compares versions per document.
//
// Document keys: 'equipment', 'malts', 'settings', 'batch:<id>'.
// Device-only values (current batch, Drive token, client ID override, Drive file ids)
// live under 'brewlab:local' and are never uploaded.
(function (g) {
  'use strict';
  const PREFIX = 'brewlab:doc:';
  const META = 'brewlab:meta';
  const LOCAL = 'brewlab:local';

  const read = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };

  // meta[key] = { updated: ISO, dirty: bool, fileId, version, rootId }
  let meta = read(META, {});
  let local = read(LOCAL, {});
  let tomb = local.tomb || []; // Drive file ids of deleted docs, trashed on next sync
  const listeners = new Set();

  const Store = {
    keys() { return Object.keys(meta).filter(k => !meta[k].deleted); },
    get(key) { return read(PREFIX + key, null); },
    meta(key) { return meta[key] || null; },
    allMeta() { return meta; },
    // Local edit: saves now, marks the document for upload.
    put(key, data) {
      const ok = write(PREFIX + key, data);
      meta[key] = { ...(meta[key] || {}), updated: new Date().toISOString(), dirty: true };
      write(META, meta);
      listeners.forEach(f => f({ type: 'local', key }));
      return ok;
    },
    remove(key) {
      const m = meta[key];
      if (m?.fileId) tomb.push(m.fileId);
      if (m?.csvId) tomb.push(m.csvId);
      Store.setLocal('tomb', tomb);
      localStorage.removeItem(PREFIX + key);
      delete meta[key]; write(META, meta);
      listeners.forEach(f => f({ type: 'local', key }));
    },
    // From Drive: replaces the local copy, clean.
    putRemote(key, data, info) {
      write(PREFIX + key, data);
      meta[key] = { updated: data?._updated || new Date().toISOString(), dirty: false, fileId: info.fileId, version: info.version, rootId: info.rootId };
      write(META, meta);
    },
    removeRemote(key) { localStorage.removeItem(PREFIX + key); delete meta[key]; write(META, meta); },
    markSynced(key, info, updatedAtUpload) {
      const m = meta[key]; if (!m) return;
      Object.assign(m, info);
      // Only clear dirty if nothing changed while the upload was in flight.
      if (m.updated === updatedAtUpload) m.dirty = false;
      write(META, meta);
    },
    // Forget Drive links (e.g. after the Drive folder was replaced or disconnected).
    unlinkAll() { for (const k in meta) { delete meta[k].fileId; delete meta[k].version; delete meta[k].rootId; delete meta[k].csvId; meta[k].dirty = true; } write(META, meta); tomb = []; Store.setLocal('tomb', tomb); },
    tombstones() { return tomb.slice(); },
    clearTomb(ids) { tomb = tomb.filter(t => !ids.includes(t)); Store.setLocal('tomb', tomb); },
    getLocal(k, d) { return k in local ? local[k] : d; },
    setLocal(k, v) { local[k] = v; write(LOCAL, local); },
    dirtyCount() { return Object.values(meta).filter(m => m.dirty).length + tomb.length; },
    on(f) { listeners.add(f); return () => listeners.delete(f); },
    emit(e) { listeners.forEach(f => f(e)); },
    // Ask the browser not to evict our storage (installed PWAs usually get this).
    async persist() { try { return await navigator.storage?.persist?.(); } catch (e) { return false; } },
  };
  g.Store = Store;
})(window);
