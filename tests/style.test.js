// STYLE.md enforcement: font sizes and colors in the app CSS and inline styles
// come only from the named custom properties defined in :root.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'site/app/index.html'), 'utf8');
const appJs = fs.readFileSync(path.join(root, 'site/app/app.js'), 'utf8');
const guide = fs.readFileSync(path.join(root, 'STYLE.md'), 'utf8');

const css = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n');
// Custom property definitions are the only place literal values may appear.
const defs = [...css.matchAll(/(--[\w-]+)\s*:\s*([^;}]+)/g)].map(m => ({ name: m[1], value: m[2].trim() }));
const rules = css.replace(/--[\w-]+\s*:\s*[^;}]+/g, '');
const inline = [...appJs.matchAll(/style="([^"]*)"/g)].map(m => m[1]);
const sources = [['index.html <style>', rules], ...inline.map((s, i) => [`app.js inline style #${i + 1}`, s])];

const COLOR = /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?)\(/;
const SIZE_OK = /^(?:var\(--fs-[\w-]+\)|0)$/;

test('font sizes use --fs-* tokens', () => {
  const bad = [];
  for (const [where, text] of sources) {
    for (const m of text.matchAll(/font-size\s*:\s*([^;}"]+)/g)) if (!SIZE_OK.test(m[1].trim())) bad.push(`${where}: font-size:${m[1].trim()}`);
    for (const m of text.matchAll(/(?<![\w-])font\s*:\s*([^;}"]+)/g)) {
      const v = m[1].trim();
      if (/\d+(?:\.\d+)?(?:px|pt|em|rem|%)/.test(v.replace(/\/[\d.]+/, '')) || !/var\(--fs-[\w-]+\)/.test(v)) bad.push(`${where}: font:${v}`);
    }
  }
  assert.deepStrictEqual(bad, []);
});

test('colors use named tokens', () => {
  const bad = [];
  for (const [where, text] of sources) for (const line of text.split('\n')) if (COLOR.test(line)) bad.push(`${where}: ${line.trim().slice(0, 120)}`);
  assert.deepStrictEqual(bad, []);
});

test('every size token in use is defined', () => {
  const defined = new Set(defs.map(d => d.name));
  const used = new Set([...css.matchAll(/var\((--fs-[\w-]+)\)/g), ...appJs.matchAll(/var\((--fs-[\w-]+)\)/g)].map(m => m[1]));
  for (const u of used) assert.ok(defined.has(u), `${u} used but not defined`);
});

test('STYLE.md documents every size and color token', () => {
  const names = [...new Set(defs.map(d => d.name))].filter(n => /^--(fs|bg|ink|soft|panel|line|field|malt|onmalt|hop|warn|sig|amber|ph|shadow|print)/.test(n));
  const missing = names.filter(n => !guide.includes('`' + n + '`') && !guide.includes(n + ' ') && !guide.includes(n + '`'));
  assert.deepStrictEqual(missing, []);
});
