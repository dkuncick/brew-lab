// Brew lab — local-first document store.
// Every document lives in this device's localStorage and is the working copy.
// Google Drive (drive.js) is the shared copy; sync compares versions per document.
//
// Document keys: 'equipment', 'malts', 'settings', 'fridge', 'batch:<id>'.
// Device-only values (current batch, Drive token, Drive file ids)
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
  let held = local.tombHold || {}; // tomb id -> time [ms] before which it is not trashed (undo window)
  const listeners = new Set();

  const Store = {
    keys() { return Object.keys(meta).filter(k => !meta[k].deleted); },
    get(key) { return read(PREFIX + key, null); },
    meta(key) { return meta[key] || null; },
    allMeta() { return meta; },
    // Local edit: saves now, marks the document for upload.
    put(key, data, updated = new Date().toISOString()) {
      const ok = write(PREFIX + key, data);
      meta[key] = { ...(meta[key] || {}), updated, dirty: true };
      write(META, meta);
      listeners.forEach(f => f({ type: 'local', key }));
      return ok;
    },
    // hold [ms]: the Drive files stay untouched for this long, so an undo can restore the doc.
    remove(key, hold = 0) {
      const m = meta[key];
      const ids = [m?.fileId, m?.csvId].filter(Boolean);
      tomb.push(...ids);
      if (hold) { const until = Date.now() + hold; for (const id of ids) held[id] = until; Store.setLocal('tombHold', held); }
      Store.setLocal('tomb', tomb);
      localStorage.removeItem(PREFIX + key);
      delete meta[key]; write(META, meta);
      listeners.forEach(f => f({ type: 'local', key }));
      return m ? { ...m } : null;
    },
    // Undo of remove(): the doc returns with its Drive links, as a local edit.
    restore(key, data, m) {
      const ids = [m?.fileId, m?.csvId].filter(Boolean);
      tomb = tomb.filter(t => !ids.includes(t)); for (const id of ids) delete held[id];
      Store.setLocal('tomb', tomb); Store.setLocal('tombHold', held);
      write(PREFIX + key, data);
      meta[key] = { ...(m || {}), updated: new Date().toISOString(), dirty: true };
      write(META, meta);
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
    unlinkAll() { for (const k in meta) { delete meta[k].fileId; delete meta[k].version; delete meta[k].rootId; delete meta[k].csvId; meta[k].dirty = true; } write(META, meta); tomb = []; held = {}; Store.setLocal('tomb', tomb); Store.setLocal('tombHold', held); },
    // Ids due for trashing; held() also lists those still inside an undo window.
    tombstones() { const n = Date.now(); return tomb.filter(id => !(held[id] > n)); },
    tombAll() { return tomb.slice(); },
    clearTomb(ids) { tomb = tomb.filter(t => !ids.includes(t)); for (const id of ids) delete held[id]; Store.setLocal('tomb', tomb); Store.setLocal('tombHold', held); },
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
