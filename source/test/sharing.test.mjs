// The check number of the page Share: fingerprint(standing(…)) is equal when the progress is equal, whatever way it came.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as C from '../app/core.js';
import { make } from '../app/strings.js';

C.learnLanguage(JSON.parse(readFileSync(new URL('../app/languages/nl-NL.json', import.meta.url), 'utf8')));
const lists = JSON.parse(readFileSync(new URL('../build/lists.json', import.meta.url), 'utf8')), COURSE = 'en-GB-nl-NL', number = log => C.fingerprint(C.standing(log, lists));
const random = seed => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32, DAY = 864e5, START = Date.now() - 60 * DAY;
const learn = (log, dev, r, n, from, days) => { for (let i = 0; i < n; i++) { const l = lists[r() * lists.length | 0]; log = C.append(log, dev, C.answered({ item: `${COURSE}/${l.id}-${l.steps[r() * l.steps.length | 0]}/1`, res: ['ok', 'near', 'no'][r() * 3 | 0], why: 'exact' }), from + (i / n + r() / n) * days * DAY).log; } return log; };
const orders = list => (list.length < 2 ? [list] : list.flatMap((x, i) => orders(list.toSpliced(i, 1)).map(o => [x, ...o])));
const ways = { code: async log => C.bookmark(log, COURSE, lists), link: async log => C.snapshot(log, COURSE, lists), file: async log => C.toLines(log) };
// A device that has not done the first step of any list has no code to show.
async function take(log, dev, text, now) { if (text === null) return log; if (!C.isLink(text)) return C.merge(log, await C.fromText(text)); return C.learnFrom(log, dev, (await C.open(text, lists, { now })).found, lists, now).log; }

test('a code, a link and a file in any order end in the same number on both devices', async () => {
  for (let k = 0; k < 40; k++) {
    const from = learn([], 'aaaaaaaa', random(k + 1), 25, START, 20), at = START + 21 * DAY;
    for (const order of orders(['code', 'link', 'file'])) { let to = []; for (const [i, w] of order.entries()) to = await take(to, 'bbbbbbbb', await ways[w](from), at + i * 1000); assert.equal(number(to), number(from), `${k} ${order}`); }
    for (const w of ['link', 'file']) assert.equal(number(await take([], 'bbbbbbbb', await ways[w](from), at)), number(from), w);
  }
});
test('a code alone gives another number, because it carries less', async () => {
  const from = learn([], 'aaaaaaaa', random(3), 60, START, 20), code = await ways.code(from);
  assert.ok(code); assert.notEqual(number(await take([], 'bbbbbbbb', code, START + 21 * DAY)), number(from));
});
test('two devices that both learned show the same number after a link each way', async () => {
  for (let k = 0; k < 40; k++) { const r = random(k + 99), old = learn([], 'aaaaaaaa', r, 12, START, 5), at = START + 30 * DAY; let a = learn(old, 'aaaaaaaa', r, 8, START + 6 * DAY, 9), b = learn(C.merge(old), 'bbbbbbbb', r, 8, START + 6 * DAY, 9); assert.notEqual(number(a), number(b));
    const toB = await ways.link(a), toA = await ways.link(b); b = await take(b, 'bbbbbbbb', toB, at); a = await take(a, 'aaaaaaaa', toA, at + 1000); assert.equal(number(a), number(b), String(k)); }
});
test('a file each way gives the same number too, and a link one way with a file back can differ, so the page asks for two of one kind', async () => {
  let mixed = 0;
  for (let k = 0; k < 40; k++) { const r = random(k + 500), old = learn([], 'aaaaaaaa', r, 12, START, 5), a = learn(old, 'aaaaaaaa', r, 8, START + 6 * DAY, 9), b = learn(C.merge(old), 'bbbbbbbb', r, 8, START + 6 * DAY, 9), at = START + 30 * DAY;
    const filed = await take(b, 'bbbbbbbb', await ways.file(a), at); assert.equal(number(await take(a, 'aaaaaaaa', await ways.file(filed), at)), number(filed), String(k));
    const linked = await take(b, 'bbbbbbbb', await ways.link(a), at); if (number(await take(a, 'aaaaaaaa', await ways.file(linked), at + 1000)) !== number(linked)) mixed++; }
  assert.ok(mixed > 0);
  for (const [l, said] of Object.entries({ en: /a link each way, or a file each way/, nl: /een link heen en terug, of een bestand heen en terug/, es: /un enlace en cada sentido, o un archivo en cada sentido/, fr: /un lien dans chaque sens, ou un fichier dans chaque sens/ })) assert.match(make(l)('fp_t'), said);
});
test('the number is the same in any order of the ways when a question is withdrawn, and when an answer was marked again', async () => {
  for (const change of [l => ({ kind: 'withdraw', list: l.id, step: 's1-write', course: COURSE }), l => ({ kind: 'accept', list: l.id, step: 's1-write', course: COURSE, answer: 'een ander antwoord' })]) {
    const changes = lists.slice(0, 9).map(change), mine = C.withdraw(structuredClone(lists), changes), same = log => C.fingerprint(C.standing(log, mine)), at = START + 30 * DAY;
    let from = [], texts = {}; for (const [i, l] of lists.slice(0, 9).entries()) for (const step of l.steps.slice(0, 6)) { const ok = step !== 's1-write', r = C.append(from, 'aaaaaaaa', C.answered({ item: `${COURSE}/${l.id}-${step}/1`, res: ok ? 'ok' : 'no', why: ok ? 'exact' : 'word' }), START + i * DAY); from = r.log; if (!ok) texts[r.event.id] = 'een ander antwoord'; }
    const before = same(from); from = C.markAgain(from, 'aaaaaaaa', texts, changes, mine, at).log; assert.equal(same(from) !== before, changes[0].kind === 'accept');
    const text = { code: await C.bookmark(from, COURSE, mine), link: await C.snapshot(from, COURSE, mine), file: C.toLines(from) }, add = async (to, x, now) => C.isLink(x) ? C.learnFrom(to, 'bbbbbbbb', (await C.open(x, mine, { now })).found, mine, now).log : C.merge(to, await C.fromText(x));
    for (const order of orders(['code', 'link', 'file'])) { let to = []; for (const [i, w] of order.entries()) to = await add(to, text[w], at + 9e5 + i * 1000); assert.equal(same(to), same(from), `${changes[0].kind} ${order}`); }
  }
});
