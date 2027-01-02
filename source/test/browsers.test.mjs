// The scripts that a browser loads, against the oldest browsers that the README of source/ names.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';

const dist = new URL('../dist/', import.meta.url), loaded = readdirSync(dist, { recursive: true }).filter(f => /\.(js|html)$/.test(f)), read = f => readFileSync(new URL(f, dist), 'utf8');

/** The imports with an attribute, static and dynamic. In a browser that does not know them, they stop the whole page. */
function attributes(code) {
  const out = [...code.matchAll(/\b(?:from|import)\s*(["'])[^"'\n]*\1\s*(?:with|assert)\s*\{/g)].map(m => m[0]);
  for (const { index } of code.matchAll(/\bimport\s*\(/g)) {
    // A comma outside every bracket and text starts the second argument.
    let depth = 0, quote = '';
    for (let i = code.indexOf('(', index); i < code.length; i++) {
      const c = code[i];
      if (quote) { if (c === '\\') i++; else if (c === quote) quote = ''; } else if (`"'\``.includes(c)) quote = c; else if ('([{'.includes(c)) depth++; else if (')]}'.includes(c)) { if (!--depth) break; }
      else if (c === ',' && depth === 1 && !/^,\s*\)/.test(code.slice(i, i + 99))) { out.push(code.slice(index, i + 30)); break; }
    }
  }
  return out;
}
/** Calls that Safari 16.4 does not have, with no form of their own in the app for such a browser. */
const LATER = /\b(?:Object|Map)\.groupBy\b|\bPromise\.(?:withResolvers|try)\b|\bURL\.(?:canParse|parse)\b|\b(?:Uint8Array\.)?from(?:Base64|Hex)\b|\.to(?:Base64|Hex)\(|\.(?:values|entries|keys)\(\)\.(?:map|filter|some|every|find|reduce|toArray|forEach|take|drop)\(/g;
const later = code => (code.match(LATER) ?? []).filter(x => !x.startsWith('Object.keys') && !x.startsWith('Object.values'));

test('no file that a browser loads imports with an attribute', () => {
  assert.ok(['app.js', 'strings.js', 'stats.js', 'sw.js', 'index.html', 'stats.html'].every(f => loaded.includes(f)));
  for (const f of loaded) assert.deepEqual(attributes(read(f)), [], f);
});
test('an import attribute is found in each form', () => {
  for (const code of ["import a from './a.json' with { type: 'json' };", "import a from './a.json' assert {type:'json'};", "import './a.css' with { type: 'css' }", 'export { a } from "./a.json"\n with { type: "json" }', "await import(`./text/${l}.json`, { with: { type: 'json' } })", "import(at('a', 'b'), options)", "import ( new URL('./a', x) , {})"]) assert.equal(attributes(code).length, 1, code);
  for (const code of ["import { a, b } from './a.js'; if (a) { b(); }", "await import('node:fs/promises')", "import(at('a, b', c))", "import('./a.js',)", "import.meta.url, x", "const s = 'from here', with1 = {};"]) assert.deepEqual(attributes(code), [], code);
});
test('no file that a browser loads calls what Safari 16.4 does not have', () => {
  for (const f of loaded) assert.deepEqual(later(read(f)), [], f);
  for (const code of ['Object.groupBy(a, f)', 'Map.groupBy(a, f)', 'Promise.withResolvers()', 'URL.canParse(x)', 'bytes.toBase64()', 'm.values().map(f)', 'm.entries().toArray()']) assert.equal(later(code).length, 1, code);
  for (const code of ['Object.values(o).map(f)', '[...m.values()].map(f)', 'url.parse(x)']) assert.deepEqual(later(code), [], code);
});
