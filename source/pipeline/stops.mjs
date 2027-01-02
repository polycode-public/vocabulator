/* One way to end a sentence: every accepted answer of a full list ends with a full stop, a question mark or an exclamation mark, in both languages.
   Code puts the full stop, so no writer and no judge has to think of it, and a verdict stays valid (judging.mjs).
   Usage: node pipeline/stops.mjs       puts a full stop where a statement has no mark at its end */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'; import { fileURLToPath } from 'node:url'; import { readRegister } from '../build/lists.mjs';
export const ENDS = /[.?!…][”’]?$/, stop = p => ENDS.test(p) ? p : p + '.';
/** The text of a record file with its full stops. Nothing else in the file changes, also not its lines. */
export function stops(text) { const r = JSON.parse(text), at = text.indexOf('"pairs"'), missing = new Set(r.pairs.flatMap(p => [...p.nl, ...p.en]).filter(p => !ENDS.test(p))); let pairs = text.slice(at);
  for (const p of missing) pairs = pairs.replaceAll(JSON.stringify(p), JSON.stringify(stop(p))); const out = text.slice(0, at) + pairs; if (JSON.parse(out).pairs.some(p => [...p.nl, ...p.en].some(x => !ENDS.test(x)))) throw Error(`${r.id}: a sentence has no mark at its end, and it is written in a way that this program does not find`); return out; }
if (import.meta.main) { const here = new URL('../content/lists/', import.meta.url), published = new Set(readRegister().filter(e => !e.draft).map(e => e.id)); for (const f of readdirSync(here).filter(f => f.endsWith('.json') && !published.has(f.slice(0, -5)))) { const file = fileURLToPath(new URL(f, here)), was = readFileSync(file, 'utf8'), now = stops(was); if (now !== was) { writeFileSync(file, now); console.log('full stops in', f); } } }
