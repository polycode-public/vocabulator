// Interface text. Each app language has a file in text/, in ICU MessageFormat. The files are data, so a translator and a script can work on them.
import { UI } from './ui.js'; export { UI };
// A browser of 2023 does not know an import of JSON, and the whole page then stays empty. So a browser fetches the files, and Node, which has no fetch of a file, reads them.
async function load(l) { const file = new URL(`./text/${l}.json`, import.meta.url);
  if (file.protocol !== 'file:') { const r = await fetch(file); if (!r.ok) throw Error(`${r.status} for ${file.pathname}`); return r.json(); }
  return JSON.parse(await (await import('node:fs/promises')).readFile(file, 'utf8')); }
const files = Object.fromEntries(await Promise.all(UI.map(async l => [l, await load(l)])));
/** Each text in the order of UI. */
export const strings = Object.fromEntries(Object.keys(files.en.text).map(k => [k, UI.map(l => files[l].text[k])]));
/** The language tag and the direction of an app language. */
export const pageOf = l => ({ lang: files[l].tag, dir: files[l].dir });

/* The part of ICU MessageFormat that the texts use: {x}, {n, plural, =0 {…} one {…} other {…}}, {x, select, a {…} other {…}}, # inside a plural,
   and an apostrophe that quotes a brace. A text with anything else is refused. */
export function parse(text) { let i = 0; const bad = m => { throw SyntaxError(`${m} at ${i} in "${text}"`); }, space = () => { while (/\s/.test(text[i] ?? '')) i++; }, word = () => { space(); const m = /^(=\d+|[\p{L}_][\p{L}\p{N}_]*)/u.exec(text.slice(i)); if (!m) bad('a name is missing'); i += m[0].length; space(); return m[0]; }, take = c => { if (text[i] !== c) bad(`"${c}" is missing`); i++; };
  function parts(plural, inner) { const out = []; let s = ''; const flush = () => { if (s) out.push(s); s = ''; };
    while (i < text.length) { const c = text[i];
      if (c === "'") { if (text[i + 1] === "'") { s += c; i += 2; } else if ('{}'.includes(text[i + 1] || ' ') || (plural && text[i + 1] === '#')) { const end = text.indexOf("'", i + 1); if (end < 0) bad('a quote has no end'); s += text.slice(i + 1, end); i = end + 1; } else { s += c; i++; } }
      else if (c === '{') { flush(); i++; out.push(argument()); } else if (c === '}') { if (!inner) bad('a brace too many'); break; } else if (c === '#' && plural) { flush(); i++; out.push({ hash: plural }); } else { s += c; i++; } }
    flush(); return out; }
  function argument() { const arg = word(); if (text[i] === '}') { i++; return { arg }; } take(','); const type = word(); if (type !== 'plural' && type !== 'select') bad(`"${type}" is not a type that the app knows`); take(','); const forms = {}; space();
    while (i < text.length && text[i] !== '}') { const k = word(); take('{'); forms[k] = parts(type === 'plural' ? arg : null, true); take('}'); space(); } take('}'); if (!forms.other) bad('the form "other" is missing'); return { arg, type, forms }; }
  return parts(null, false); }
const tools = new Map(), tool = (what, tag) => { const k = `${what} ${tag}`; if (!tools.has(k)) tools.set(k, new Intl[what](tag)); return tools.get(k); }; // one of these takes longer to make than a text to write
const write = (parts, v, tag) => parts.map(p => { if (typeof p === 'string') return p; if (p.hash) return tool('NumberFormat', tag).format(v[p.hash]); const x = v[p.arg]; if (!p.type) return x ?? `{${p.arg}}`;
  return write(p.forms[p.type === 'plural' ? `=${x}` : x] ?? (p.type === 'plural' ? p.forms[tool('PluralRules', tag).select(x)] : undefined) ?? p.forms.other, v, tag); }).join('');
const read = {}; // the texts that were asked for, parsed
export const make = l => (k, v = {}) => { const from = files[l]?.text[k] !== undefined ? l : 'en', s = files[from].text[k]; if (s === undefined) return k; return write(read[`${from} ${k}`] ??= parse(s), v, files[from].tag); };
