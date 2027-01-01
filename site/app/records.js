// Brew lab — structure check of stored records. Pure functions.
// A record comes from this device, a backup file or Google Drive, so a file can be cut short or edited by hand.
// Missing and unknown fields are accepted (older and newer versions of the app); a field of the wrong kind is not.
(function (g) {
  'use strict';
  const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  // Fields handled as text everywhere, at any depth. Other simple fields may hold text, a number or yes/no.
  const TEXT = new Set(['id', 'name', 'style', 'date', 'status', 'family', 'notes', 'tasting', 'lab', 'lot', 'form', 'kind', 'strainId', 'mfgDate', 'bestBy', 'harvested', 't', 'stage', 'qty', 'note', 'units']);
  const AMOUNT_ROWS = new Set(['extras']); // here qty is an amount, not the name of a quantity
  // Returns the path of the first field that does not fit the template, or null.
  function misfit(v, tmpl, path = '', rows = '') {
    if (v === null || v === undefined) return null;
    const key = path.split('.').pop(), at = path || 'record';
    if (Array.isArray(tmpl)) {
      if (!Array.isArray(v)) return at;
      for (const [i, x] of v.entries()) {
        if (isObj(x)) { const m = misfit(x, {}, `${at}.${i}`, key); if (m) return m; }
        else if (key !== 'enabled' || typeof x !== 'string') return `${at}.${i}`;
      }
      return null;
    }
    if (isObj(tmpl)) {
      if (!isObj(v)) return at;
      for (const k of Object.keys(v)) {
        const p = path ? `${path}.${k}` : k;
        if (TEXT.has(k) && !(k === 'qty' && AMOUNT_ROWS.has(rows)) && v[k] != null && typeof v[k] !== 'string') return p;
        if (k in tmpl) { const m = misfit(v[k], tmpl[k], p); if (m) return m; }
      }
      return null;
    }
    return tmpl != null && typeof v === 'object' ? at : null;
  }
  // Batch: the ID also has to match the document key, because edits are saved under the ID.
  function check(key, doc, tmpl) {
    if (!isObj(doc)) return 'record';
    if (key.startsWith('batch:') && doc.id !== key.slice(6)) return 'id';
    return misfit(doc, tmpl);
  }
  g.Records = { check, misfit };
})(typeof window !== 'undefined' ? window : globalThis);
