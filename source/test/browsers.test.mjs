// The scripts and the styles that a browser loads, against the oldest browsers that the README of source/ names.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { css, palette } from '../app/brand.js';

const dist = new URL('../dist/', import.meta.url), loaded = readdirSync(dist, { recursive: true }).filter(f => /\.(js|html|css)$/.test(f)), read = f => readFileSync(new URL(f, dist), 'utf8');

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

/** What a style of CSS has since later browsers, and what then leaves a page with no colours or in disorder. text-wrap is not here: without it a heading breaks at another word, and that is all. */
const NEW_STYLES = { 'light-dark()': /\blight-dark\(/, 'a colour made from another': /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(\s*from\b/, ':has()': /:has\(/, 'a rule inside a rule': /[{;]\s*&|[^{}]\{[^{}@]*;\s*[.#:>][^{};:]*\{/, '@scope': /@scope\b/, '@property': /@property\b/, '@starting-style': /@starting-style\b/, 'an anchor': /\banchor(?:-size)?\(|\b(?:anchor-name|position-anchor|position-area)\s*:/, subgrid: /\bsubgrid\b/, 'field-sizing': /\bfield-sizing\s*:/, 'if()': /:\s*if\(/, 'a masked picture with no prefix': /(?<![\w-])mask(?:-image)?\s*:/ };
const newStyles = text => Object.keys(NEW_STYLES).filter(k => NEW_STYLES[k].test(text));
/** The styles of a file: a whole .css, the style elements and attributes of a page, and the CSS that a script writes. */
const stylesOf = f => { const s = read(f).replace(/\/\*[\s\S]*?\*\//g, ''); return f.endsWith('.css') ? s : f.endsWith('.html') ? [...s.matchAll(/<style[^>]*>([\s\S]*?)<\/style>|\bstyle="([^"]*)"/g)].map(m => m[1] ?? `x{${m[2]}}`).join('\n') : ''; };

test('no style of the site needs a browser that is newer than the oldest one', () => {
  for (const f of loaded) assert.deepEqual(newStyles(stylesOf(f)), [], f);
  // A script can write CSS too, and light-dark() is the one that it once wrote.
  for (const f of loaded.filter(f => f.endsWith('.js'))) assert.doesNotMatch(read(f).replace(/^\s*(?:\/\*|\/\/).*$/gm, ''), /light-dark\(\$|light-dark\(#|:light-dark\(/, f);
  const brand = css(palette('#0b7a75')); assert.deepEqual(newStyles(brand), []); assert.match(brand, /^:root\{--bg:#ffffff;.*\}@media\(prefers-color-scheme:dark\)\{:root\{--bg:#\w{6};.*\}\}$/);
});
test('each new kind of style is found', () => {
  for (const [kind, text] of Object.entries({ 'light-dark()': ':root{--bg:light-dark(#fff,#000)}', 'a colour made from another': 'a{color:rgb(from red r g b / .5)}', ':has()': 'a:has(b){color:red}', 'a rule inside a rule': '.a{color:red;.b{color:blue}}', '@scope': '@scope (.a){b{color:red}}', '@property': '@property --x{syntax:"*"}', '@starting-style': '@starting-style{a{opacity:0}}', 'an anchor': 'a{top:anchor(bottom)}', subgrid: 'a{grid-template-columns:subgrid}', 'field-sizing': 'a{field-sizing:content}', 'if()': 'a{color:if(style(--a):red)}', 'a masked picture with no prefix': 'a{mask:url(x)}' })) assert.deepEqual(newStyles(text), [kind], kind);
  assert.deepEqual(newStyles('a{rule:1}.a{&:hover{color:red}}'), ['a rule inside a rule']);
  for (const text of ['@media(max-width:480px){.a{color:red;top:0}.b{top:1px}}', '.a{top:0}.b:hover{color:red}', '.tw{border:0;font:inherit}.tw:hover{top:0}', 'a{-webkit-mask:url(x);color:color-mix(in srgb,red 20%,blue)}']) assert.deepEqual(newStyles(text), [], text);
});
