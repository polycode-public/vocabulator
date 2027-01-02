import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { aws, make, same } from '../signal/stats.mjs';

const NOW = new Date('2026-12-29T12:00:00Z'), KEY = 'k'.repeat(48), totals = { 'D#2026-12-29': { visitors: 3 }, 'W#2026-W53': { visitors: 4 }, 'M#2025-01': { visitors: 9 }, 'L#en-GB>cy': { requests: 2 }, 'D#2026-07-03': { visitors: 1 }, 'D#2026-07-02': { visitors: 99 } };
const event = (key, { method = 'GET', path = '/signal/stats' } = {}) => ({ requestContext: { http: { method, sourceIp: '192.0.2.7' } }, rawPath: path, rawQueryString: `key=${KEY}`, headers: { 'x-forwarded-for': '192.0.2.7', ...(key === undefined ? {} : { 'x-stats-key': key }) } });
const open = (more = {}) => make({ store: { all: async () => totals }, key: async () => KEY, now: () => NOW, ...more });

test('the right key gives the totals: each week, month and request, and the days of the last 180', async () => {
  const r = await open()(event(KEY));
  assert.deepEqual([r.statusCode, r.headers], [200, { 'cache-control': 'no-store', 'content-type': 'application/json' }]);
  const { 'D#2026-07-02': old, ...rest } = totals; assert.ok(old); assert.deepEqual(JSON.parse(r.body), rest);
});

test('a wrong key, an empty one and none at all get the same 401, and the table is never read', async () => {
  let reads = 0; const ask = open({ store: { all: async () => { reads++; return totals; } } }), answers = [];
  for (const key of ['x', 'k'.repeat(47), 'k'.repeat(49), KEY.toUpperCase(), '', undefined]) answers.push(await ask(event(key)));
  for (const a of answers) assert.deepEqual(a, { statusCode: 401, headers: { 'cache-control': 'no-store' }, body: '' });
  assert.equal(reads, 0);
  // The query string holds the right key, and it opens nothing.
  for (const [method, path] of [['POST', '/signal/stats'], ['GET', '/signal/count'], ['GET', '/x/signal/stats']]) assert.equal((await ask(event(KEY, { method, path }))).statusCode, 404);
});

test('an empty secret opens nothing', async () => { assert.equal(same('', ''), false); assert.equal((await open({ key: async () => '' })(event(''))).statusCode, 401); });

test('a new key works after one minute with no deploy, and the secret is read one time in it', async () => {
  let now = NOW, key = KEY, reads = 0; const ask = open({ now: () => now, key: async () => { reads++; return key; } }), status = async k => (await ask(event(k))).statusCode;
  for (let i = 0; i < 20; i++) assert.equal(await status('wrong'), 401); assert.equal(await status(KEY), 200); assert.equal(reads, 1);
  key = 'n'.repeat(48); now = new Date(NOW.getTime() + 59_000); assert.equal(await status(KEY), 200);
  now = new Date(NOW.getTime() + 60_000); assert.equal(await status(KEY), 401); assert.equal(await status(key), 200); assert.equal(reads, 2);
});

test('a fault gives 500, and the log gets the name of the error alone', async t => {
  const lines = []; t.mock.method(console, 'error', (...a) => lines.push(a)); const fail = async () => { throw Object.assign(Error(`no ${KEY}`), { name: 'AccessDeniedException' }); };
  for (const more of [{ key: fail }, { store: { all: fail } }]) { const r = await open(more)(event(KEY)); assert.deepEqual([r.statusCode, r.body], [500, '']); }
  assert.deepEqual(lines, [['AccessDeniedException'], ['AccessDeniedException']]);
});

test('AWS is asked for the one secret and for every page of the one table', async () => {
  const sent = [], Command = class { constructor(input) { this.input = input; } }, pages = [{ Items: [{ pk: { S: 'D#2026-12-29' }, visitors: { N: '3' } }], LastEvaluatedKey: { pk: { S: 'x' } } }, { Items: [{ pk: { S: 'L#en-GB>cy' }, requests: { N: '2' } }] }];
  const sdk = { ScanCommand: Command, GetSecretValueCommand: Command, DynamoDBClient: class { async send({ input }) { sent.push(input); return pages.shift(); } }, SecretsManagerClient: class { async send({ input }) { sent.push(input); return { SecretString: KEY }; } } };
  const { key, store } = await aws({ totals: 'the-totals', secret: 'the-secret' }, sdk);
  assert.equal(await key(), KEY); assert.deepEqual(await store.all(), { 'D#2026-12-29': { visitors: 3 }, 'L#en-GB>cy': { requests: 2 } });
  assert.deepEqual(sent, [{ SecretId: 'the-secret' }, { TableName: 'the-totals', ExclusiveStartKey: undefined }, { TableName: 'the-totals', ExclusiveStartKey: { pk: { S: 'x' } } }]);
});

test('the service worker passes the page by, no page of the app links to it, and secrets.toml names the key with no value', () => {
  const read = f => readFileSync(new URL(f, import.meta.url), 'utf8');
  assert.match(read('../dist/stats.html'), /<meta name="robots" content="noindex">/); assert.doesNotMatch(read('../dist/sw.js'), /stats\.(html|js)/);
  for (const f of ['index.html', '404.html', 'app.js', 'LICENSES.html']) assert.doesNotMatch(read(`../dist/${f}`), /stats\.html/, f);
  const toml = read('../../secrets.toml'), fields = [...toml.matchAll(/^(\w+) = /gm)].map(m => m[1]);
  assert.match(toml, /^\["vocabulator\/stats-key"\]$/m); assert.deepEqual(fields, ['opens', 'held', 'where', 'replaced_by', 'every_days', 'replaced_on', 'steps']);
});
