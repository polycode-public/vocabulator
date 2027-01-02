// The whole course of A1: each word has its place, each list is written and passes, and each question has two yeses.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { learnLanguage, mark } from '../app/core.js';
import { around, readAllotment, recordOf } from '../build/allotment.mjs';
import { lists, shape } from '../build/content.mjs';
import { contentWords } from '../build/words.mjs';
import { posts } from '../build/posts.mjs';
import { checkOne, context } from '../pipeline/checks.mjs';
import { courseFaults } from '../pipeline/course.mjs';
import { questions } from '../pipeline/judging.mjs';
import { loadRuns } from '../pipeline/state.mjs';

const at = p => fileURLToPath(new URL(`../${p}`, import.meta.url)), json = p => JSON.parse(readFileSync(at(p), 'utf8')), a = readAllotment(), records = new Map(a.lists.map(l => [l.id, recordOf(l.id)])), runs = new Map(loadRuns().map(r => [r.list, r]));

for (const level of ['A1', 'A2']) test(`the course of ${level} is complete`, () => assert.deepEqual(courseFaults({}, level), []));

test('a word with no place, a list that is not written, a changed sentence and a judge with no trial are faults', () => {
  const near = around(), fault = (more, text) => { const f = courseFaults({ check: () => [], ...more }); assert.ok(f.some(x => text.test(x)), `${text}\n  got: ${f.slice(0, 5).join('\n  ')}`); };
  fault({ around: { ...near, levels: { ...near.levels, tovenaar: { level: 'A1' } } } }, /out: “tovenaar” is in no list, and nothing says why/);
  fault({ records: new Map([...records, ['house', null]]) }, /house is not written yet/);
  fault({ runs: new Map([...runs].filter(([id]) => id !== 'sport')) }, /sport has no run/);
  fault({ scores: [] }, /no trial shows that the judge/);
  const changed = structuredClone(records.get('hello')); changed.pairs[5].nl = ['Dit is mijn collega Jan.']; fault({ records: new Map([...records, ['hello', changed]]), lists: lists.map(l => (l.id === 'hello' ? shape(changed) : l)) }, /hello: s6 has no two yeses/);
  // A full stop that goes keeps the verdict, and the check by code names it.
  const bare = structuredClone(records.get('sport')); bare.pairs[4].nl = bare.pairs[4].nl.map(s => s.replace(/\.$/, '')); const all = lists.map(l => (l.id === 'sport' ? shape(bare) : l)), only = courseFaults({ records: new Map([...records, ['sport', bare]]), lists: all, check: l => (l.id === 'sport' ? checkOne(l, all, context(), ['ends']) : []) }); assert.ok(only.length && only.every(f => /s5.* has no full stop|s5 ends with/.test(f)), only.join('\n'));
});

test('two lists of the course never have a sentence, a passage or a pair of names in common', () => {
  const seen = new Map(), names = Object.keys(json('content/exceptions.json').names);
  for (const [id, r] of records) for (const [q, x] of questions(r)) if (x.kind !== 'word') { const key = x.kind === 'pair' ? x.nl[0].toLowerCase() : x.text.nl; assert.ok(!seen.has(key), `${id} ${q} is also ${seen.get(key)}`); seen.set(key, `${id} ${q}`); }
  // Two people with two relations in two stories would puzzle a learner who reads both. Here they are the same to each other.
  const friends = new Set(['feelings and week: Eva and Sanne']);
  const pairs = [...records].map(([id, r]) => [id, names.filter(n => new RegExp(`(^|\\P{L})${n}(\\P{L}|$)`, 'u').test(r.passage.text.nl) && !/^(Amsterdam|Engeland|Koningsdag|Londen|Nederland|Utrecht)$/.test(n))]).filter(([, n]) => n.length > 1); for (const [id, n] of pairs) for (const [jd, m] of pairs) if (id < jd) { const both = n.filter(x => m.includes(x)).sort(); assert.ok(both.length < 2 || friends.has(`${id} and ${jd}: ${both.join(' and ')}`), `${id} and ${jd}: ${both.join(' and ')}`); }
});

test('a tap on each word of a lesson opens something, or the word is named as one with no definition', () => {
  const d = json('content/definitions/nl-NL.json'), { words: own, instead } = json('content/definitions/own.json'), missing = new Set(d.missing), words = [...contentWords(lists, posts)];
  assert.deepEqual(words.filter(w => !d.words[w] && !own[w] && !missing.has(w)), []); for (const w of Object.keys(own)) { assert.ok(!d.words[w] || instead[w], `${w} has a page`); assert.ok(words.includes(w), w); }
  for (const l of a.lists) for (const w of l.words) for (const part of w.nl.toLowerCase().replaceAll('’', "'").match(/\p{L}[\p{L}'-]*/gu)) assert.ok(d.words[part] || own[part] || missing.has(part), `${l.id}: ${part}`);
});

test('the README of the allotment has the tables that the command prints', () => { for (const level of ['A1', 'A2']) { const table = execFileSync(process.execPath, [at('build/allotment.mjs'), 'table', level], { encoding: 'utf8' }).trim(); assert.ok(readFileSync(at('levels/allotment/README.md'), 'utf8').includes(table), level); } });

test('answers that many English speakers give first are right in the course', () => {
  for (const tag of ['en-GB', 'nl-NL']) learnLanguage(json(`app/languages/${tag}.json`)); const ok = (id, sid, side, text) => mark(text, records.get(id).pairs.find(p => p.id === sid)[side === 'h' ? 'en' : 'nl'], { side, lang: side === 'h' ? 'en' : 'nl' }).res;
  for (const [id, sid, side, text] of [['breakfast', 's3', 't', 'Ik eet twee boterhammen in de ochtend.'], ['breakfast', 's3', 'h', 'I eat two sandwiches in the morning.'], ['clock', 's6', 'h', 'What time is it? It’s 10:45.'], ['kingsday', 's8', 'h', 'Have you ever been to Holland?']]) assert.equal(ok(id, sid, side, text), 'ok', text);
  for (const [id, sid, side, text] of [['breakfast', 's3', 't', 'Ik twee boterhammen eet in de ochtend.'], ['health', 's2', 'h', 'How long have you been?']]) assert.equal(ok(id, sid, side, text), 'no', text);
});
