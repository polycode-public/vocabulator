// What a learner sends by hand goes out one time, and waits when it cannot.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { after, dueAt, newId, sendAll } from '../app/outbox.js';
import { isReportId, LONGEST_ANSWER, REASONS } from '../signal/reports.mjs';

const NOW = Date.parse('2027-01-02T15:00:00Z'), entry = (key, more = {}) => ({ key, kind: 'report', text: `{"id":"${key}"}`, state: 'wait', after: 0, ...more }), app = f => readFileSync(new URL(`../app/${f}`, import.meta.url), 'utf8');
const box = (...list) => { const s = { all: list }; return [s, async f => { s.all = f(s.all); return s.all; }]; };

test('the number of a report has the form that the server takes, and is new each time', () => { const ids = Array.from({ length: 500 }, newId); assert.ok(ids.every(isReportId)); assert.equal(new Set(ids).size, 500); });
test('an answer of the server decides what becomes of an entry', () => {
  const at = s => { const e = after(entry('a'), s, NOW); return [e.state, e.after]; };
  assert.deepEqual(at(204), ['sent', 0]);
  assert.deepEqual(at(429), ['wait', NOW + 3e5]);
  for (const s of [500, 503]) assert.deepEqual(at(s), ['wait', NOW + 3e5]);
  assert.deepEqual(at(0), ['wait', NOW + 3e4]);
  for (const s of [400, 403, 404, 405, 413]) assert.equal(at(s)[0], 'failed', String(s));
});
test('a throttle of one second costs a report five minutes, and only a full day costs it a day', () => {
  const first = after(entry('a'), 429, NOW), T = first.after; assert.equal(T, NOW + 3e5); assert.equal(after(first, 204, T).state, 'sent');
  const full = after(first, 429, T); assert.equal(full.after, Date.parse('2027-01-03T00:00:00Z'));
  // The next day begins in the same way: one throttle then is no lost day either.
  assert.equal(after(full, 429, full.after).after, full.after + 3e5);
});
test('each entry goes to its own address letter by letter, one time', async () => {
  const [s, change] = box(entry('a', { text: '{\n "x": 1\n}' }), entry('b', { kind: 'request' }), entry('c', { state: 'sent' })), sent = [], send = () => sendAll(change, { now: () => NOW, fetch: async (url, o) => { sent.push([url, o.body, o.method, o.credentials, o.referrerPolicy]); return { status: 204 }; } });
  await send(); await send();
  assert.deepEqual(sent, [['/signal/report', '{\n "x": 1\n}', 'POST', 'omit', 'no-referrer'], ['/signal/request', '{"id":"b"}', 'POST', 'omit', 'no-referrer']]);
  assert.equal(dueAt(s.all), null);
});
test('an entry that waits is tried when it is due, and one that got no answer also when the connection is back', async () => {
  const [s, change] = box(entry('lost'), entry('full'), entry('down')), tried = [], answer = { lost: 0, full: 429, down: 503 }, go = (now, online) => sendAll(change, { now: () => now, online, fetch: async (_, o) => { const k = JSON.parse(o.body).id; tried.push(k); if (!answer[k]) throw TypeError('gone'); return { status: answer[k] }; } });
  await go(NOW); assert.deepEqual(tried.splice(0), ['lost', 'full', 'down']);
  await go(NOW + 1000); assert.deepEqual(tried.splice(0), []);
  await go(NOW + 1000, true); assert.deepEqual(tried.splice(0), ['lost']);
  await go(NOW + 6 * 6e4); assert.deepEqual(tried.splice(0), ['lost', 'full', 'down']);
  assert.equal(dueAt(s.all), NOW + 6.5 * 6e4); assert.equal(s.all.find(e => e.key === 'full').after, Date.parse('2027-01-03T00:00:00Z'));
});
test('an entry that the learner took away during the sending stays away', async () => { const [s, change] = box(entry('a')); await sendAll(change, { fetch: async () => { s.all = []; return { status: 204 }; } }); assert.deepEqual(s.all, []); });
test('the app knows the same languages, reasons and length as the server', () => {
  assert.deepEqual(JSON.parse(app('ask.json')), JSON.parse(readFileSync(new URL('../signal/languages.json', import.meta.url), 'utf8')).tags);
  for (const r of REASONS) assert.ok(app('app.js').includes(`['${r}', 'rp_`), r);
  assert.ok(app('app.js').includes(`const LONGEST_ANSWER = ${LONGEST_ANSWER};`));
});
