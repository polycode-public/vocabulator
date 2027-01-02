// What a correction does to marking and to progress, and that two devices still agree after it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as C from '../app/core.js';

for (const tag of ['en-GB', 'nl-NL']) C.learnLanguage(JSON.parse(readFileSync(new URL(`../app/languages/${tag}.json`, import.meta.url), 'utf8')));
const register = JSON.parse(readFileSync(new URL('../build/lists.json', import.meta.url), 'utf8')), CO = 'en-GB-nl-NL', DAY = 864e5, START = Date.parse('2027-01-04T09:00:00Z');
const lists = (changes = []) => C.withdraw(register.map(l => ({ id: l.id, n: l.n, steps: l.steps })), changes), number = (log, L) => C.fingerprint(C.standing(log, L));
const accept = { id: 'a', kind: 'accept', list: 'market', step: 's1-write', course: CO, direction: 'write', answer: 'Wat is de prijs?' }, readOne = { ...accept, id: 'r', step: 's1-read', direction: 'read', answer: 'What is the price?' };
const gone = { id: 'w', kind: 'withdraw', list: 'market', step: 's1-write', course: CO, direction: 'write' };
const say = (log, dev, item, res, at, why = res === 'ok' ? 'exact' : 'word') => C.append(log, dev, C.answered({ item: `${CO}/${item}/1`, res, why }), at), now = START + 10 * DAY;
const random = seed => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;

test('an old answer that a correction makes right is taken back and marked right, one time', () => {
  const { log, event } = say([], 'aaaaaaaa', 'market-s1-write', 'no', START), texts = { [event.id]: 'wat is de prijs' }, L = lists([accept]), once = C.markAgain(log, 'aaaaaaaa', texts, [accept], L, now);
  assert.deepEqual(log, once.log.slice(0, 1), 'the log only grows');
  assert.equal(once.news.length, 2);
  const f = C.fold(once.log, L); assert.deepEqual([f.right, f.known, f.total], [1, 1, 1]);
  assert.equal(texts[once.news[1].id], 'wat is de prijs');
  assert.deepEqual(C.markAgain(once.log, 'aaaaaaaa', texts, [accept], L, now + DAY).news, []);
});
test('the steps of one sentence share the correction, a read step has its own, and another list and another course are left alone', () => {
  const marked = (item, text, changes = [accept, readOne]) => { const { log, event } = say([], 'aaaaaaaa', item, 'no', START); return C.markAgain(log, 'aaaaaaaa', { [event.id]: text }, changes, lists(changes), now).news.length > 0; };
  for (const item of ['market-s1-write', 'market-s1-build', 'market-s1-speak', 'market-s1-listen']) assert.equal(marked(item, 'Wat is de prijs?'), lists()[0].steps.includes(item.slice(7)) || item.endsWith('listen'), item);
  assert.equal(marked('market-s1-read', 'What is the price?'), true);
  assert.equal(marked('market-s1-read', 'Wat is de prijs?'), false);
  assert.equal(marked('market-s2-write', 'Wat is de prijs?'), false);
  assert.equal(marked('groceries-s1-write', 'Wat is de prijs?'), false);
  assert.equal(marked('market-s1-write', 'Wat is de prijs?', [{ ...accept, course: 'fr-FR-nl-NL' }]), false);
  assert.equal(marked('market-s1-write', 'Wat is het?'), false);
});
test('a step that has an answer of today waits for tomorrow', () => {
  const a = say([], 'aaaaaaaa', 'market-s1-write', 'no', now - 6e4), texts = { [a.event.id]: 'Wat is de prijs?' }, L = lists([accept]);
  assert.deepEqual(C.markAgain(a.log, 'aaaaaaaa', texts, [accept], L, now).news, []);
  assert.equal(C.markAgain(a.log, 'aaaaaaaa', texts, [accept], L, now + DAY).news.length, 2);
});
test('a withdrawn question counts for nothing and keeps its place', () => {
  const L = lists([gone]), plain = lists(), places = plain[0].steps.flatMap((s, i) => (/^s1-(?!read)/.test(s) ? [i] : [])); assert.ok(places.length);
  let log = []; for (const s of plain[0].steps) log = say(log, 'aaaaaaaa', `market-${s}`, 'ok', START).log;
  const f = C.fold(log, L), steps = f.sections[`${CO}/market`].steps;
  assert.equal(steps.length, plain[0].steps.length); steps.forEach((s, i) => assert.equal(!s, places.includes(i), String(i)));
  assert.equal(f.sections[`${CO}/market`].mark, steps.length); assert.equal(f.known, steps.length - places.length); assert.equal(f.total, f.known);
  assert.deepEqual(C.fold(say([], 'aaaaaaaa', 'market-s1-write', 'no', START).log, L), { sections: {}, items: {}, days: {}, right: 0, known: 0, total: 0 });
  assert.deepEqual(C.standing(log, lists([gone, gone])), C.standing(log, L), 'two times is one time');
});
test('a file of another format changes nothing', () => { assert.deepEqual(C.changesIn({ format: 2, changes: [accept] }), []); assert.deepEqual(C.changesIn(null), []); assert.deepEqual(C.changesIn({ format: 1, changes: [accept] }), [accept]); });

const ways = { code: (log, L) => C.bookmark(log, CO, L), link: (log, L) => C.snapshot(log, CO, L), file: async log => (log.length ? C.toLines(log) : null) };
async function take(log, dev, text, L, at) { if (!text) return log; if (!C.isLink(text)) return C.merge(log, await C.fromText(text)); return C.learnFrom(log, dev, (await C.open(text, L, { now: at })).found, L, at).log; }
test('two devices that exchange a code, a link or a file before and after the correction agree once a link or a file went over', async () => {
  const changes = [accept, readOne, { ...gone, step: 's2-write' }], before = lists(), after = lists(changes); let again = 0;
  for (let k = 0; k < 120; k++) { const r = random(k + 5), texts = {}; let a = [], b = [];
    for (let i = 0; i < 14; i++) { const s = before[0].steps[r() * 12 | 0], res = ['ok', 'no', 'no'][r() * 3 | 0], e = say(a, 'aaaaaaaa', `market-${s}`, res, START + i * DAY / 2); a = e.log; if (res === 'no') texts[e.event.id] = s === 's1-read' ? 'What is the price?' : 'Wat is de prijs?'; }
    for (const w of [['code'], ['link'], ['file'], ['file', 'code'], ['link', 'file'], []][k % 6]) b = await take(b, 'bbbbbbbb', await ways[w](a, before), before, START + 8 * DAY);
    if (k % 2) b = say(b, 'bbbbbbbb', 'market-s3-read', 'ok', START + 8.5 * DAY).log;
    const m = C.markAgain(a, 'aaaaaaaa', texts, changes, after, now); a = m.log; again += m.news.length;
    const last = k % 2 ? 'link' : 'file';
    if (k % 3) a = await take(a, 'aaaaaaaa', await ways[last](b, after), after, now + 6e4); // the other device answers with what it had before the correction
    b = await take(b, 'bbbbbbbb', await ways[last](a, after), after, now + 12e4); a = await take(a, 'aaaaaaaa', await ways[last](b, after), after, now + 18e4);
    assert.equal(number(a, after), number(b, after), String(k));
    if (m.news.length) assert.ok(C.fold(b, after).sections[`${CO}/market`]);
  } assert.ok(again > 50);
});
test('a link from before the correction does not bring the wrong mark back', async () => {
  const { log, event } = say([], 'aaaaaaaa', 'market-s1-write', 'no', START), L = lists([accept]), old = await C.snapshot(log, CO, L), a = C.markAgain(log, 'aaaaaaaa', { [event.id]: 'Wat is de prijs?' }, [accept], L, now).log;
  const b = await take(await take([], 'bbbbbbbb', old, L, START + DAY), 'bbbbbbbb', await C.snapshot(a, CO, L), L, now + 6e4);
  assert.equal(number(b, L), number(a, L)); assert.equal(number(await take(a, 'aaaaaaaa', old, L, now + 6e4), L), number(a, L));
});
test('a withdrawn step in a link adds nothing, however often the link is opened', async () => {
  const from = say(say([], 'aaaaaaaa', 'market-s1-write', 'ok', START).log, 'aaaaaaaa', 'market-s1-read', 'ok', START).log, link = await C.snapshot(from, CO, lists()), L = lists([gone]), one = C.learnFrom([], 'bbbbbbbb', (await C.open(link, L, { now })).found, L, now);
  assert.equal(one.moved, 1); assert.equal(C.learnFrom(one.log, 'bbbbbbbb', (await C.open(link, L, { now })).found, L, now + 1000).moved, 0);
});
