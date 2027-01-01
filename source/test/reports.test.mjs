import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { dynamo, keeping, make } from '../signal/ask.mjs';
import { DAYS_KEPT, LONGEST_ANSWER, memory, REASONS, report, REPORTS_A_DAY, request } from '../signal/reports.mjs';

const NOW = new Date('2027-01-02T15:04:05Z'), right = (more = {}) => ({ id: 'q3Zx0_-9AbCdEfGh', item: 'en-GB-nl-NL/market-s1-write/1', answer: 'Hoeveel kost het?', reason: 'my-answer', ...more });
const event = (path, body, more = {}) => ({ requestContext: { http: { method: 'POST', sourceIp: '192.0.2.7' } }, rawPath: path, headers: { 'x-forwarded-for': '192.0.2.7' }, body: typeof body === 'string' ? body : JSON.stringify(body), ...more });
const without = (o, key) => Object.fromEntries(Object.entries(o).filter(([k]) => k !== key));
const id = n => String(n).padStart(16, 'A');

test('a report is stored with its day and its last day, 90 days later, and no time and no address', async () => {
  const store = memory(), answer = await make({ store, now: () => NOW })(event('/signal/report', right()));
  assert.deepEqual([answer.statusCode, answer.body], [204, '']);
  assert.deepEqual(store.reports, { 'q3Zx0_-9AbCdEfGh': { ...right(), day: '2027-01-02', expires: Date.parse('2027-04-02T00:00:00Z') / 1000 } });
  assert.equal(DAYS_KEPT, 90);
});

test('each refusal of a report has its status, an empty body, and stores nothing', async () => {
  const store = memory(), ask = make({ store, now: () => NOW });
  const refused = {
    'too large': [413, 'x'.repeat(2001)], 'not JSON': [400, '{'], 'empty': [400, ''], 'a list': [400, []], 'null': [400, null],
    ...Object.fromEntries(Object.keys(right()).map(k => [`no ${k}`, [400, without(right(), k)]])),
    'an unknown field': [400, right({ note: 'call me' })], 'a field of another kind': [400, right({ answer: 7 })],
    'a short id': [400, right({ id: 'abc' })], 'a long id': [400, right({ id: 'A'.repeat(17) })], 'an id of other signs': [400, right({ id: 'day#2027-01-02AA' })],
    'an unknown reason': [400, right({ reason: 'spam' })],
    'an unknown list': [400, right({ item: 'en-GB-nl-NL/airport-s1-read/1' })], 'a step that the list does not have': [400, right({ item: 'en-GB-nl-NL/market-s9-read/1' })],
    'a question of a quirk': [400, right({ item: 'en-GB-nl-NL/q-half-tien-3-watch/1' })], 'an unknown language': [400, right({ item: 'en-GB-cy-GB/market-s1-read/1' })], 'one language twice': [400, right({ item: 'nl-NL-nl-NL/market-s1-read/1' })],
    'another version of the question': [400, right({ item: 'en-GB-nl-NL/market-s1-read/2' })], 'a line after the item': [400, right({ item: 'en-GB-nl-NL/market-s1-read/1\n' })],
    'an answer that is too long': [400, right({ answer: 'x'.repeat(LONGEST_ANSWER + 1) })], 'half a sign': [400, '{"id":"q3Zx0_-9AbCdEfGh","item":"en-GB-nl-NL/market-s1-write/1","answer":"\\ud800","reason":"other"}'],
  };
  for (const [name, [status, body]] of Object.entries(refused)) { const r = await ask(event('/signal/report', body)); assert.deepEqual([r.statusCode, r.body], [status, ''], name); }
  for (const [method, path] of [['GET', '/signal/report'], ['POST', '/signal/reports'], ['POST', '/signal/count']]) assert.equal((await ask(event(path, right(), { requestContext: { http: { method } } }))).statusCode, 404);
  assert.deepEqual([store.reports, store.totals], [{}, {}]);
});

test('each step of each published list can be reported in each course, also a listening step and an empty answer', () => {
  const lists = JSON.parse(readFileSync(new URL('../build/lists.json', import.meta.url)));
  for (const { id: list, steps } of lists.filter(l => !l.draft)) for (const step of [...steps, 's2-listen']) for (const course of ['en-GB-nl-NL', 'fr-FR-es-ES']) assert.ok(report(right({ item: `${course}/${list}-${step}/1`, answer: '' }), NOW));
  for (const reason of REASONS) assert.equal(report(right({ reason }), NOW).reason, reason);
});

test('a report about a list that is a draft is refused, and it is taken when the list is published', () => {
  const steps = ['s1-read', 's1-write'], item = 'en-GB-nl-NL/harbour-s1-write/1', out = [{ id: 'market', n: 1, steps }], entry = { id: 'harbour', n: 2, steps };
  assert.throws(() => report(right({ item }), NOW, [...out, { ...entry, draft: true }]), /bad item/); assert.throws(() => report(right({ item }), NOW, out), /bad item/);
  assert.equal(report(right({ item }), NOW, [...out, entry]).item, item); assert.equal(report(right(), NOW, [...out, { ...entry, draft: true }]).item, right().item);
});

test('an answer has room for four times the longest one that a lesson accepts', () => {
  const app = new URL('../app/', import.meta.url), catalogue = JSON.parse(readFileSync(new URL('catalogue.json', app))); let longest = 0;
  for (const { name, contentUrl } of catalogue.hasPart.flatMap(l => l.encoding)) if (name.startsWith('items-')) for (const xml of Object.values(JSON.parse(readFileSync(new URL(contentUrl, app))).files)) for (const [, a] of xml.matchAll(/map-key="(.*?)"/g)) longest = Math.max(longest, a.length);
  assert.ok(longest > 20 && longest * 4 <= LONGEST_ANSWER, `the longest is ${longest}`);
});

test('the same id twice is stored once, keeps the first report and gets the same answer, also on a full day', async () => {
  const store = memory({ limit: 1 }), ask = make({ store, now: () => NOW });
  for (const answer of ['first', 'second']) assert.equal((await ask(event('/signal/report', right({ answer })))).statusCode, 204);
  assert.deepEqual(Object.values(store.reports).map(r => r.answer), ['first']);
});

test('a full day refuses the next report with 429, and the next day takes it', async () => {
  const store = memory(); let now = NOW; const ask = make({ store, now: () => now }), send = async n => (await ask(event('/signal/report', right({ id: id(n) })))).statusCode;
  for (let n = 0; n < REPORTS_A_DAY; n++) assert.equal(await send(n), 204);
  assert.equal(await send(REPORTS_A_DAY), 429); assert.equal(Object.keys(store.reports).length, REPORTS_A_DAY);
  now = new Date('2027-01-03T00:00:00Z'); assert.equal(await send(REPORTS_A_DAY), 204);
});

test('a language request adds one to its pair, and holds nothing else', async () => {
  const store = memory(), ask = make({ store }), send = async b => (await ask(event('/signal/request', b))).statusCode;
  for (const [speak, learn] of [['en-GB', 'cy'], ['en-GB', 'cy'], ['cy', 'en-GB'], ['uk', 'nl-NL']]) assert.equal(await send({ speak, learn }), 204);
  assert.deepEqual(store.totals, { 'L#en-GB>cy': { requests: 2 }, 'L#cy>en-GB': { requests: 1 }, 'L#uk>nl-NL': { requests: 1 } });
  for (const b of ['x'.repeat(2001)]) assert.equal(await send(b), 413);
  for (const b of ['{', null, [], {}, { speak: 'en-GB' }, { speak: 'en-GB', learn: 'cy', name: 'Ana' }, { speak: 'en-GB', learn: 'nl-NL' }, { speak: 'cy', learn: 'cy' }, { speak: 'en-GB', learn: 'tlh' }, { speak: 'en-GB', learn: 'Welsh' }, { speak: 'en-GB', learn: 7 }, { speak: 'en', learn: 'cy' }]) assert.equal(await send(b), 400, JSON.stringify(b));
  assert.equal(Object.keys(store.totals).length, 3);
});

test('each language that can be asked for is a right tag, is there once, and every language of the app is among them', () => {
  const { tags } = JSON.parse(readFileSync(new URL('../signal/languages.json', import.meta.url))), names = new Intl.DisplayNames(['en'], { type: 'language', fallback: 'none' });
  assert.deepEqual(Intl.getCanonicalLocales(tags), tags); for (const t of tags) assert.ok(names.of(t), t);
  for (const t of ['en-GB', 'nl-NL', 'es-ES', 'fr-FR']) assert.throws(() => request({ speak: t, learn: 'xx' })); assert.equal(request({ speak: 'nl-NL', learn: 'cy' }), 'nl-NL>cy');
});

/** A DynamoDB that answers a transaction with the codes of `reasons`, one list for each call, and then with a success. */
function sdk(...reasons) {
  const sent = [], Command = class { constructor(input) { this.input = input; } };
  return { sent, TransactWriteItemsCommand: Command, UpdateItemCommand: Command, DynamoDBClient: class { async send({ input }) { sent.push(input); const codes = reasons.shift(); if (codes) throw Object.assign(Error('no'), { name: 'TransactionCanceledException', CancellationReasons: codes.map(Code => ({ Code })) }); } } };
}
const NO = 'ConditionalCheckFailed', NONE = 'None', BUSY = 'TransactionConflict', tables = { reports: 'vocabulator-reports', totals: 'vocabulator-totals' };

test('the update that goes to DynamoDB has the last day on the report and on the count of its day, and each has its condition', async () => {
  const fake = sdk(), r = report(right(), NOW); assert.equal(await (await dynamo(tables, fake)).keep(r), true);
  const [{ TransactItems }] = fake.sent, [count, stored] = TransactItems.map(t => t.Update), last = { N: String(Date.parse('2027-04-02T00:00:00Z') / 1000) };
  assert.deepEqual(TransactItems, keeping('vocabulator-reports', r));
  assert.deepEqual([count.Key, count.ConditionExpression, count.ExpressionAttributeValues], [{ id: { S: 'day#2027-01-02' } }, 'attribute_not_exists(#stored) OR #stored < :limit', { ':expires': last, ':one': { N: '1' }, ':limit': { N: '200' } }]);
  assert.deepEqual([stored.Key, stored.ConditionExpression, stored.ExpressionAttributeValues], [{ id: { S: 'q3Zx0_-9AbCdEfGh' } }, 'attribute_not_exists(#expires)', { ':item': { S: r.item }, ':answer': { S: r.answer }, ':reason': { S: 'my-answer' }, ':day': { S: '2027-01-02' }, ':expires': last }]);
});

test('DynamoDB says that the id is known, that the day is full, or that two reports met', async () => {
  const r = report(right(), NOW), keep = async (...reasons) => { const fake = sdk(...reasons); return [await (await dynamo(tables, fake)).keep(r), fake.sent.length]; };
  assert.deepEqual(await keep([NONE, NO]), [true, 1]); assert.deepEqual(await keep([NO, NO]), [true, 1]); assert.deepEqual(await keep([NO, NONE]), [false, 1]); assert.deepEqual(await keep([BUSY, NONE], [BUSY, NONE]), [true, 3]);
  await assert.rejects(keep(...Array(5).fill([BUSY, NONE])), { name: 'TransactionCanceledException' });
});

test('a fault of the table gives 500 with an empty body, and the log gets the name of the error alone', async t => {
  const lines = []; t.mock.method(console, 'error', (...a) => lines.push(a)); const fail = async x => { throw Object.assign(Error(`cannot keep ${JSON.stringify(x)}`), { name: 'AccessDeniedException' }); }, ask = make({ store: { keep: fail, ask: fail } });
  for (const [path, body] of [['/signal/report', right()], ['/signal/request', { speak: 'en-GB', learn: 'cy' }]]) { const r = await ask(event(path, body)); assert.deepEqual([r.statusCode, r.body], [500, '']); }
  await ask(event('/signal/report', right({ reason: 'x' }))); assert.deepEqual(lines, [['AccessDeniedException'], ['AccessDeniedException']]);
});
