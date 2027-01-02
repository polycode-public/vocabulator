/* Where the files of a list are, and what the checks by code say of it while other lists are still on their way. */
import { existsSync, readFileSync, readdirSync } from 'node:fs'; import { join } from 'node:path'; import { fileURLToPath } from 'node:url'; import { known, shape } from '../build/shapes.mjs'; import { checkList } from '../build/records.mjs'; import { headword } from '../build/words.mjs'; import { checkOne } from './checks.mjs'; import { states } from './judging.mjs';
const here = p => fileURLToPath(new URL(p, import.meta.url)), readJson = p => JSON.parse(readFileSync(p, 'utf8'));
export const runDir = id => here(`runs/${id}/`), runFile = id => join(runDir(id), 'run.json'), listFile = id => here(`../content/lists/${id}.json`);
export const loadRuns = () => readdirSync(here('runs/'), { withFileTypes: true }).filter(d => d.isDirectory() && existsSync(runFile(d.name))).map(d => readJson(runFile(d.name)));
// The other lists that can be read and have no fault of form. Another writer can be in the middle of a file, and that is no fault of this list.
const sound = (not, k = known()) => readdirSync(here('../content/lists/')).filter(f => f.endsWith('.json') && f !== `${not}.json`).flatMap(f => { try { const r = readJson(here(`../content/lists/${f}`)); return r.id === f.slice(0, -5) && !checkList(r, k, f).length ? [r] : []; } catch { return []; } });
export const readable = not => sound(not).map(shape);
const finished = r => existsSync(runFile(r.id)) && [...states(r, readJson(runFile(r.id))).values()].every(s => s === 'pass');
/* When two lists hold nearly the same sentence, one of them gives way: the later one by number, unless it is finished. So two correctors never
   change both, and each pair is still looked at, because the list that finishes last is checked against the other. */
export function beside(id, c) { const n = new Map(c.register.map(e => [e.id, e])), mine = n.get(id)?.n ?? Infinity; return sound(id).filter(r => { const e = n.get(r.id); return e && (!e.draft || e.n < mine || finished(r)); }).map(shape); }
// A word can stand in a plan twice, as a verb and as a noun, so the word class decides first.
const planFaults = (r, plan) => { const say = v => JSON.stringify(v) ?? 'not there', out = ['level', 'topic', 'channel', 'courses', 'license', 'credit'].filter(f => say(r[f]) !== say(plan[f])).map(f => `${r.id}.json: ${f} is ${say(r[f])}, and the plan has ${say(plan[f])}`), left = [...r.words];
  for (const w of plan.words) { const same = left.filter(h => headword(h.nl) === headword(w.nl)), h = same.find(x => !w.pos || x.pos === w.pos) || same[0]; if (!h) { out.push(`${r.id}.json: words have no “${w.nl}”, and the plan gives that word to this list`); continue; } left.splice(left.indexOf(h), 1); for (const f of ['pos', 'concept']) if (w[f] && h[f] !== w[f]) out.push(`${r.id}.json: words (${h.concept}) has the ${f} "${h[f]}", and the plan has "${w[f]}"`); }
  return [...out, ...left.map(h => `${r.id}.json: words (${h.concept}) is “${h.nl}”, and the plan does not give that word to this list`)]; };
// → messages for one list, as a writer needs them: the form first, then the plan and the checks by code.
export function faultsOf(id, c) { let r; try { r = readJson(listFile(id)); } catch (e) { return [`${id}.json: is no JSON: ${e.message}`]; } const form = [...checkList(r, known(), `${id}.json`), ...(r?.id === id ? [] : [`${id}.json: id must be the name of the file`])]; if (form.length) return form;
  const l = shape(r); return [...(existsSync(runFile(id)) ? planFaults(r, readJson(runFile(id)).plan) : []), ...checkOne(l, [...beside(id, c), l], c).map(f => `${f.message}   [${f.check}]`)]; }
