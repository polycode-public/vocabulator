// The allotment says which words each list of a level teaches, in the order of the lists. It is made before the lists are written, and it does not
// change after that: several writers work from it at the same time, and a later list builds on the words of the earlier ones.
// It is in levels/allotment/, in a file with the name of its level, because the choice of its words comes from NT2Lex. This file alone knows its form.
// Loading this file reads no list, so a writer can work here while the list of another writer is half done.
// Usage: node build/allotment.mjs [table] [A2]      with no level: the check is for each level, and the table for A1
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { known, readLists, readSchemes } from './shapes.mjs';
import { readRegister } from './lists.mjs';
import { POS } from './records.mjs';
import { headword } from './words.mjs';

const json = p => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));
const PLACE = new URL('../levels/allotment/', import.meta.url);
export const readAllotment = (level = 'A1') => json(`levels/allotment/${level.toLowerCase()}.json`);
export const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1'];
/** The levels that have an allotment. */
export const allotted = () => LEVELS.filter(l => existsSync(new URL(`${l.toLowerCase()}.json`, PLACE)));
/** What a list takes from its allotment and never changes. The choice of the words is adapted from NT2Lex, so the list has the licence of NT2Lex and the credit. */
const termsOf = a => ({ level: a.level, courses: a.courses, license: a.license, credit: a.credit });
/** The plan of each list of each level, in the order of the numbers: [{ id, n, plan }]. */
export function plans(place = PLACE) {
  const out = [], ids = new Set();
  for (const f of existsSync(place) ? readdirSync(place).filter(f => f.endsWith('.json')).sort() : []) {
    const a = JSON.parse(readFileSync(new URL(f, place), 'utf8'));
    if (a.level?.toLowerCase() !== f.slice(0, -5)) throw Error(`${f}: has the level ${a.level}, and its name is another one`);
    if (!a.courses?.length || !a.license || !a.credit) throw Error(`${f}: needs "courses", "license" and "credit"`);
    for (const l of a.lists) {
      if (!/^[a-z]+$/.test(l.id || '') || ids.has(l.id)) throw Error(`${f}: ${l.id} is there twice, or is not a name of small letters`);
      ids.add(l.id);
      if (!Array.isArray(l.words) || !l.words.every(w => w.nl)) throw Error(`${f}: ${l.id} has a word with no "nl"`);
      out.push({ id: l.id, n: l.n, plan: { kind: 'full', ...termsOf(a), topic: l.topic, channel: l.channel, title: l.title, can: l.can, ...(l.grammar ? { grammar: l.grammar } : {}), words: l.words.map(({ concept, pos, en, nl }) => ({ concept, pos, en, nl })) } });
    }
  }
  return out.sort((x, y) => x.n - y.n);
}
/** What the check compares with: the words of the level, the records and the register. */
export const around = () => ({ levels: json('levels/nl-NL.json').words, known: known(readSchemes()), register: readRegister(), written: readLists(), size: known().kinds.full.words, earlier: level => allotted().slice(0, allotted().indexOf(level)).map(readAllotment), later: level => allotted().slice(allotted().indexOf(level) + 1).map(readAllotment) });
/** The word of NT2Lex that a word of a list stands for. */
export const wordOf = w => w.from ?? headword(w.nl).replaceAll('’', "'");

/** The most words that we add to a level ourselves. */
export const MOST_ADDED = 12;
const text = s => typeof s === 'string' && !!s && s === s.trim(), isMap = o => !!o && typeof o === 'object' && !Array.isArray(o);
// Learners mix these up, so no list teaches two of one line.
const APART = [['die', 'dat', 'deze', 'dit'], ['jij', 'je', 'jou', 'jullie'], ['mij', 'me'], ['wij', 'we'], ['zij', 'ze'], ['hen', 'hun'], ['kennen', 'weten'], ['want', 'omdat'], ['zetten', 'leggen'], ['ander', 'anders'], ['bij elkaar', 'samen', 'elkaar'], ['bijzonder', 'speciaal']];

/** Every fault of an allotment, each with its place. */
export function checkAllotment(a, { levels, known: k, register, written: records, size, earlier = () => [], later = () => [] }) {
  const faults = [], say = (at, what) => faults.push(`${at} ${what}`), all = new Set(Object.keys(levels).filter(w => levels[w].level === a.level)), seen = new Map(), concepts = new Map(), ids = new Set(), heads = new Map();
  const added = a.added ?? {}, before = new Set(earlier(a.level).flatMap(x => x.lists).flatMap(l => l.words).flatMap(w => [wordOf(w), headword(w.nl).replaceAll('’', "'")])), titles = new Set(earlier(a.level).flatMap(x => x.lists).flatMap(l => Object.values(l.title)));
  const place = (word, at) => { if (word in added ? all.has(word) : !all.has(word)) say(at, word in added ? `“${word}” is at ${a.level} already, so nobody added it` : `“${word}” is not a word at ${a.level}`); else if (seen.has(word)) say(at, `“${word}” stands in ${seen.get(word)} too`); else seen.set(word, at); };
  // The short lists of the preview use some of these words. A meaning has one concept, whatever the list.
  for (const l of records) for (const w of l.words) if (w.t.nl) { heads.set(`${headword(w.t.nl)} ${w.pos}`, w.id); concepts.set(w.id, [headword(w.t.nl), l.id]); }
  const after = new Set(later(a.level).flatMap(x => x.lists).map(l => l.id)); let last = Math.max(...register.filter(e => !e.draft && !after.has(e.id) && !a.lists.some(l => l.id === e.id)).map(e => e.n));
  for (const l of a.lists) {
    const at = `${l.id}:`, entry = register.find(e => e.id === l.id);
    if (l.n !== last + 1) say(at, `has the number ${l.n}, and ${last + 1} comes next`);
    last = l.n;
    if (!/^[a-z]+$/.test(l.id) || ids.has(l.id)) say(at, 'is used twice, or is not a name of small letters');
    ids.add(l.id);
    if (entry && entry.n !== l.n) say(at, `has the number ${entry.n} in build/lists.json`);
    if (!k.topics.includes(l.topic)) say(at, `has the topic “${l.topic}”, which topics.json does not have`);
    if (!k.channels.includes(l.channel)) say(at, `has the channel “${l.channel}”, which channels.json does not have`);
    for (const s of Object.values(l.title ?? {})) { if (titles.has(s)) say(at, `has the title “${s}”, which another list has`); titles.add(s); }
    if (l.grammar !== undefined && !text(l.grammar)) say(at, 'has an empty grammar');
    for (const f of ['title', 'can']) for (const g of ['en', 'nl']) if (!text(l[f]?.[g])) say(at, `has no ${f} in "${g}"`);
    if (l.words.length < size[0] || l.words.length > size[1]) say(at, `has ${l.words.length} words, and a list has ${size.join(' to ')}`);
    const kinds = new Set(l.words.map(w => w.pos));
    if (!kinds.has('noun') || !kinds.has('verb') || l.words.every(w => ['noun', 'verb'].includes(w.pos))) say(at, 'needs nouns, verbs and other words');
    for (const w of l.words) {
      const here = `${l.id} (${w.concept}):`;
      if (!/^[a-z][a-z0-9-]*$/.test(w.concept ?? '')) say(here, 'needs a concept: small letters, figures and hyphens');
      if (!POS.includes(w.pos)) say(here, `has the word class “${w.pos}”`);
      if (!text(w.en) || !text(w.nl)) { say(here, 'needs an English and a Dutch text'); continue; }
      if (w.pos === 'noun' && !/^(de|het) ./.test(w.nl)) say(here, `“${w.nl}” is a noun with no article`);
      if (w.pos === 'verb' && !/^(to |can|must|may|will)/.test(w.en)) say(here, `“${w.en}” is a verb with no “to”`);
      const head = headword(w.nl), same = heads.get(`${head} ${w.pos}`), other = concepts.get(w.concept);
      if (same && same !== w.concept) say(here, `“${w.nl}” has the concept “${same}” in another list`);
      if (other && other[0] !== head) say(here, `the concept is “${other[0]}” in ${other[1]}`);
      concepts.set(w.concept, [head, l.id]);
      place(wordOf(w), here);
      if (before.has(wordOf(w)) && a.level !== 'A1') say(here, `“${w.nl}” is in a list of an earlier level`);
    }
    const mine = new Set(l.words.map(w => headword(w.nl)));
    for (const line of APART) { const both = line.filter(w => mine.has(w)); if (both.length > 1) say(at, `teaches ${both.map(w => `“${w}”`).join(' and ')}, which learners mix up`); }
  }
  for (const [word, parts] of Object.entries(a.parts)) { place(word, 'parts:'); for (const p of parts) if (!before.has(p) && !a.lists.some(l => l.words.some(w => wordOf(w) === p))) say('parts:', `“${word}” needs “${p}”, and no list has it`); }
  for (const [word, reason] of Object.entries(a.earlier ?? {})) { place(word, 'earlier:'); if (!text(reason)) say('earlier:', `“${word}” has no reason`); if (!before.has(word)) say('earlier:', `no list of an earlier level has “${word}”`); }
  for (const [word, reason] of Object.entries(a.out)) { place(word, 'out:'); if (!text(reason)) say('out:', `“${word}” has no reason`); }
  for (const [word, reason] of Object.entries(added)) { if (!text(reason)) say('added:', `“${word}” has no reason`); if (!seen.has(word)) say('added:', `“${word}” is in no list`); }
  if (Object.keys(added).length > MOST_ADDED) say('added:', `has ${Object.keys(added).length} words, and ${MOST_ADDED} is the most`);
  for (const w of all) if (!seen.has(w)) say('out:', `“${w}” is in no list, and nothing says why`);
  return faults;
}

/** Where a written list differs from its allotment. `r` is a record of content/lists/. */
export function differs(r, a) {
  const l = a.lists.find(x => x.id === r.id);
  if (!l) return [];
  const faults = [], say = what => faults.push(`${r.id}.json: ${what}`), line = w => JSON.stringify([w.concept, w.pos, w.nl?.toLowerCase()]); // the judges can correct the English and a capital
  for (const f of ['topic', 'channel']) if (r[f] !== l[f]) say(`${f} is “${r[f]}”, and the allotment has “${l[f]}”`);
  for (const f of ['title', 'can']) for (const g of ['en', 'nl']) if (r[f]?.[g] !== l[f][g]) say(`${f}.${g} differs from the allotment`);
  for (const [f, v] of Object.entries(termsOf(a))) if (JSON.stringify(r[f]) !== JSON.stringify(v)) say(`${f} must be ${JSON.stringify(v)}`);
  const want = l.words.map(line), have = r.words.map(line);
  for (const w of want.filter(x => !have.includes(x))) say(`has no word ${w}`);
  for (const w of have.filter(x => !want.includes(x))) say(`has the word ${w}, which the allotment does not give it`);
  return faults;
}
export const recordOf = id => { const f = new URL(`../content/lists/${id}.json`, import.meta.url); return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null; };

if (import.meta.main) {
  const [command, level = 'A1'] = process.argv.slice(2), c = around();
  if (command === 'table') {
    const label = (f, id) => readSchemes()[f].concepts[id].en, a = readAllotment(level);
    console.log(`| Number | Title | The learner can say | Topic | Channel | Ten of its words | Words |\n|---|---|---|---|---|---|---|\n${a.lists.map(l => { const step = (l.words.length - 1) / 9, ten = Array.from({ length: 10 }, (_, i) => l.words[Math.round(i * step)].nl); return `| ${l.n} \`${l.id}\` | ${l.title.en} / ${l.title.nl} | ${l.can.en} | ${label('topics', l.topic)} | ${label('channels', l.channel)} | ${ten.join(', ')} | ${l.words.length} |`; }).join('\n')}`);
  } else for (const a of allotted().map(readAllotment)) {
    const faults = [...checkAllotment(a, c), ...a.lists.flatMap(l => { const r = recordOf(l.id); return r ? differs(r, a) : []; })], count = a.lists.reduce((n, l) => n + l.words.length, 0), size = o => Object.keys(o ?? {}).length;
    for (const f of faults) console.log(`${a.level}: ${f}`);
    console.log(`${a.level}: ${faults.length ? `${faults.length} faults` : `${count} words in ${a.lists.length} lists, ${size(a.added)} of them added by us, ${size(a.parts)} by their parts, ${a.earlier ? `${size(a.earlier)} in an earlier level, ` : ''}${size(a.out)} left out: each word has one place`}`);
    if (faults.length) process.exitCode = 1;
  }
}
