// The text files of the app, and what can be wrong with a text.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { parse } from '../app/strings.js';

export const ENGLISH = 'en';
const at = l => new URL(`../app/text/${l}.json`, import.meta.url);
export const has = l => existsSync(at(l));
export const read = l => JSON.parse(readFileSync(at(l), 'utf8'));
export const save = (l, data) => writeFileSync(at(l), `${JSON.stringify(data, null, 1)}\n`);

/** Every argument of a parsed text, and the forms of each plural and each choice. */
function look(parts, found = { args: new Set(), plurals: [], selects: {} }) {
  for (const p of parts) {
    if (typeof p === 'string' || p.hash) continue;
    found.args.add(p.arg);
    if (p.type === 'plural') found.plurals.push(Object.keys(p.forms));
    if (p.type === 'select') found.selects[p.arg] = Object.keys(p.forms).sort().join();
    if (p.type) Object.values(p.forms).forEach(f => look(f, found));
  }
  return found;
}
export const argsOf = text => look(parse(text)).args;
export const isPlain = text => { const { plurals, selects } = look(parse(text)); return !plurals.length && !Object.keys(selects).length; };

/** The plural forms that whole numbers need in a language. */
function formsOf(tag) { const r = new Intl.PluralRules(tag); return new Set([...Array(201).keys()].map(n => r.select(n)).concat('other')); }

/** What is wrong with a translation, in plain words. */
export function problems(english, text, tag) {
  if (typeof text !== 'string' || (english && !text.trim())) return ['the text is missing'];
  let a, b;
  try { b = look(parse(text)); } catch (e) { return [`the text cannot be read: ${e.message}`]; }
  a = look(parse(english));
  const out = [], list = s => [...s].map(x => `{${x}}`).join(', ');
  const lost = a.args.difference(b.args), extra = b.args.difference(a.args), need = formsOf(tag), known = new Set(new Intl.PluralRules(tag).resolvedOptions().pluralCategories);
  if (lost.size) out.push(`the placeholder ${list(lost)} is missing`);
  if (extra.size) out.push(`the placeholder ${list(extra)} is not in the English`);
  for (const forms of b.plurals) {
    for (const f of need) if (!forms.includes(f)) out.push(`the plural form "${f}" is missing, and ${tag} needs it`);
    for (const f of forms) if (!f.startsWith('=') && !known.has(f)) out.push(`${tag} has no plural form "${f}"`);
  }
  for (const [x, forms] of Object.entries(a.selects)) if (b.selects[x] && b.selects[x] !== forms) out.push(`the choices of {${x}} are not those of the English`);
  return out;
}
