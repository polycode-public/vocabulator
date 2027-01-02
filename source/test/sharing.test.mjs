// The check number of the page Share: fingerprint(standing(…)) is equal when the progress is equal, whatever way it came.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as C from '../app/core.js';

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
