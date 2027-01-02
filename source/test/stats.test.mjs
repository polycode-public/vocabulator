import { THROTTLE } from '../infra/lib/settings.mjs'; import { test } from 'node:test'; import assert from 'node:assert/strict'; import { spawnSync } from 'node:child_process'; import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { delimiter, dirname, join } from 'node:path'; import { fileURLToPath } from 'node:url'; import * as K from '../app/count.js'; import { additions, memory } from '../signal/counts.mjs'; import { make } from '../signal/handler.mjs'; import { summary, table, text } from '../signal/totals.mjs';
let s = 5; const r = () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32;
test('unique visitors per day, week and month match the truth, with no identifier sent', async () => { const store = memory(), T = {}, seen = []; for (let i = 0; i < 500; i++) { const st = K.start(); for (let d = 0; d < 120; d++) if (r() < .15) { const x = K.day(new Date(Date.UTC(2026, 10, 1 + d))); for (let n = 0; n < 1 + r() * 3; n++) K.visit(st, { course: 'en-nl' }, x); for (const k of ['D#' + x, 'W#' + K.week(x), 'M#' + K.month(x)]) (T[k] ??= new Set()).add(i); if (r() < .5) await K.flush(st, async m => { seen.push(m); for (const a of additions(m, new Date(m.d))) await store.add(...a); }); } await K.flush(st, async m => { for (const a of additions(m, new Date(m.d))) await store.add(...a); }); }
  for (const [k, v] of Object.entries(T)) assert.equal(store.t[k].visitors, v.size, k); assert.ok(seen.every(m => Object.keys(m).every(k => ['d', 'n', 'visit'].includes(k)) && Object.keys(m.visit || {}).every(k => ['new', 'week', 'month', 'course'].includes(k)))); });
test('week numbers follow ISO 8601 across new year', () => { for (const [d, w] of [['2026-12-31', '2026-W53'], ['2027-01-03', '2026-W53'], ['2027-01-04', '2027-W01'], ['2024-12-30', '2025-W01'], ['2021-01-01', '2020-W53']]) assert.equal(K.week(d), w); });
test('offline: failed sends wait and nothing is lost or doubled', async () => { const st = K.visit(K.start(), {}, '2026-12-28'); K.visit(st, {}, '2026-12-29'); let n = 0; await assert.rejects(K.flush(st, async () => { if (n++) throw Error('offline'); })); assert.deepEqual(Object.keys(st.queue), ['2026-12-29']); await K.flush(st, async () => n++); assert.deepEqual(st.queue, {}); });
test('the sample file is internally consistent', () => { const t = JSON.parse(readFileSync(new URL('fixtures/stats-sample.json', import.meta.url))); for (const [k, v] of Object.entries(t)) if (k[0] === 'D') { assert.ok((v.new || 0) <= v.visitors); for (const g of ['course', 'app', 'brand', 'from']) assert.equal(Object.entries(v).filter(([x]) => x.startsWith(g + ':')).reduce((a, [, n]) => a + n, 0), v.visitors, k + g); } });

const event = (body, { method = 'POST', path = '/signal/count', ...rest } = {}) => ({ requestContext: { http: { method, sourceIp: '192.0.2.7' } }, rawPath: path, headers: { 'x-forwarded-for': '192.0.2.7' }, body, ...rest });

/** Each part of a message that is not on the list of what a message can hold. */
function strangers(m) {
  const one = (...values) => v => values.includes(v), yes = one(true, false), count = v => Number.isInteger(v) && v >= 1 && v <= 50;
  const allowed = {
    d: v => /^\d{4}-\d\d-\d\d$/.test(v),
    visit: { new: yes, week: yes, month: yes, course: v => /^(en|nl|es|fr)-(en|nl|es|fr)$/.test(v), app: one('en', 'nl', 'es', 'fr'), brand: one('vocabulator', 'riverside', 'debrug'), from: one('home', 'browser', 'embed') },
    n: { lesson: count, download: count, quirk: count, share: count, report: count },
  };
  const walk = (value, rule, at) => (typeof rule === 'function' ? (rule(value) ? [] : [at])
    : !rule || !value || typeof value !== 'object' ? [at] : Object.keys(value).flatMap(k => walk(value[k], rule[k], `${at}.${k}`)));
  return walk(m, allowed, 'message');
}

test('a busy evening fits in the throttle of the API, and a message that it refuses arrives later, one time', async () => {
  const store = memory(), [rate, burst] = THROTTLE.count; let now = Date.parse('2026-12-28T00:00:00Z'), room = burst, last = now, asked = 0, refused = 0;
  const handle = make({ store, now: () => new Date(now) }), fetch = async (_, { body }) => { asked++; room = Math.min(burst, room + (now - last) / 1000 * rate); last = now; if (room < 1) { refused++; return { status: 429 }; } room--; return { status: (await handle(event(body))).statusCode }; };
  const act = (s, name) => { K.visit(s, { course: 'en-nl' }, K.day(new Date(now))); if (name) K.event(s, name, K.day(new Date(now))); return K.deliver(s, { fetch }).catch(() => {}); };
  const play = async steps => { for (const [at, s, name] of steps.sort((a, b) => a[0] - b[0])) { now = at; await act(s, name); } };
  // 5,000 visitors in a day, a fifth of them in one hour of the evening. Each finishes a lesson, opens a quirk and shares.
  const people = Array.from({ length: 5000 }, K.start), day1 = now, hour = 36e5;
  await play(people.flatMap((s, i) => { const at = day1 + (i % 5 ? r() * 23 * hour : 19 * hour + r() * hour); return [[at, s], ...['lesson', 'quirk', 'share'].map((e, k) => [at + (k + 1) * 2e5, s, e])]; })); assert.equal(asked, 20000); assert.ok(refused / asked < .001, `${refused} refused`);
  // A link in a class or on television: 1,000 new visitors in one minute. Most of them come again on the next day, and then nothing is missing.
  const crowd = Array.from({ length: 1000 }, K.start), day2 = day1 + 24 * hour; refused = 0; await play(crowd.map(s => [day2 + 20 * hour + r() * 6e4, s])); assert.ok(refused > 500, `${refused} refused`);
  await play([...people, ...crowd].map(s => [day2 + 26 * hour + r() * 12 * hour, s])); assert.deepEqual([...people, ...crowd].filter(s => Object.keys(s.queue).length).length, 0);
  assert.deepEqual([store.t['D#2026-12-28'].visitors, store.t['D#2026-12-28'].lesson, store.t['D#2026-12-29'].visitors, store.t['D#2026-12-29'].new, store.t['D#2026-12-30'].visitors], [5000, 5000, 1000, 1000, 6000]);
});

test('a scripted week of four devices gives the totals of a count by hand, and no message holds an identifier', async () => {
  const store = memory(), sent = [];
  let today, server = 'up';
  const handle = make({ store, now: () => new Date(`${today}T12:00:00Z`) });
  const fetch = async (url, options) => {
    if (server === 'offline') throw new TypeError('Failed to fetch');
    if (server === 'down') return { status: 503 };
    sent.push({ url, options });
    const { statusCode } = await handle(event(options.body));
    assert.equal(statusCode, 204);
    return { status: statusCode };
  };
  const device = (about, tally = K.start()) => async (day, events = [], { state = 'up', opens = 1 } = {}) => {
    today = day; server = state;
    for (let i = 0; i < opens; i++) K.visit(tally, about, day);
    for (const e of events) K.event(tally, e, day);
    await K.deliver(tally, { fetch }).catch(() => assert.notEqual(state, 'up'));
  };
  // Ann came before, on Wednesday 25 November. The others are new.
  const ann = device({ course: 'en-nl', app: 'en', brand: 'vocabulator', from: 'home' }, { last: '2026-11-25', queue: {} });
  const bob = device({ course: 'nl-en', app: 'nl', brand: 'riverside', from: 'browser' });
  const cat = device({ course: 'en-nl', app: 'en', brand: 'vocabulator', from: 'browser' });
  const dee = device({ course: 'en-fr', app: 'en', brand: 'debrug', from: 'embed' });
  await ann('2026-11-30', ['lesson', 'lesson']);
  await cat('2026-11-30', ['lesson', 'report'], { state: 'offline' });
  await ann('2026-12-01', ['lesson']);
  await bob('2026-12-01', ['download', 'lesson'], { opens: 3 });
  await cat('2026-12-02', ['lesson', 'lesson', 'lesson']);
  await bob('2026-12-03', ['share']);
  await dee('2026-12-05', ['quirk'], { state: 'down' });
  await ann('2026-12-06', ['quirk']);
  await dee('2026-12-06');

  assert.deepEqual(store.t, {
    'D#2026-11-30': { visitors: 2, new: 1, 'course:en-nl': 2, 'app:en': 2, 'brand:vocabulator': 2, 'from:home': 1, 'from:browser': 1, lesson: 3, report: 1 },
    'D#2026-12-01': { visitors: 2, new: 1, 'course:en-nl': 1, 'course:nl-en': 1, 'app:en': 1, 'app:nl': 1, 'brand:vocabulator': 1, 'brand:riverside': 1, 'from:home': 1, 'from:browser': 1, lesson: 2, download: 1 },
    'D#2026-12-02': { visitors: 1, 'course:en-nl': 1, 'app:en': 1, 'brand:vocabulator': 1, 'from:browser': 1, lesson: 3 },
    'D#2026-12-03': { visitors: 1, 'course:nl-en': 1, 'app:nl': 1, 'brand:riverside': 1, 'from:browser': 1, share: 1 },
    'D#2026-12-05': { visitors: 1, new: 1, 'course:en-fr': 1, 'app:en': 1, 'brand:debrug': 1, 'from:embed': 1, quirk: 1 },
    'D#2026-12-06': { visitors: 2, 'course:en-nl': 1, 'course:en-fr': 1, 'app:en': 2, 'brand:vocabulator': 1, 'brand:debrug': 1, 'from:home': 1, 'from:embed': 1, quirk: 1 },
    'W#2026-W49': { visitors: 4 },
    'M#2026-11': { visitors: 1, new: 1 },
    'M#2026-12': { visitors: 4, new: 2 },
  });

  assert.equal(sent.length, 9);
  for (const { url, options: { body, ...options } } of sent) {
    assert.equal(url, '/signal/count');
    assert.deepEqual(options, { method: 'POST', keepalive: true, credentials: 'omit', referrerPolicy: 'no-referrer' });
    assert.deepEqual(strangers(JSON.parse(body)), []);
  }
  const s = summary(store.t, new Date('2026-12-06T12:00:00Z'));
  assert.deepEqual(s.visitors, { today: 2, week: 4, month: 4 });
  assert.deepEqual(s.new, { today: 0, week: 3, month: 2 });
});

test('a message with any other field, or with a free value, is caught', () => {
  const right = () => ({ d: '2026-12-01', visit: { new: true, week: true, month: true, course: 'en-nl', app: 'en', brand: 'vocabulator', from: 'home' }, n: { lesson: 1 } });
  assert.deepEqual(strangers(right()), []);
  const faults = { 'message.id': m => { m.id = 'x'; }, 'message.visit.device': m => { m.visit.device = 'x'; }, 'message.visit.new': m => { m.visit.new = 'device 7'; }, 'message.visit.brand': m => { m.visit.brand = 'ana'; }, 'message.d': m => { m.d = '2026-12-01T10:11:12Z'; }, 'message.n.lesson': m => { m.n.lesson = 1234567; }, 'message.n.time': m => { m.n.time = 1; } };
  for (const [name, change] of Object.entries(faults)) { const m = right(); change(m); assert.deepEqual(strangers(m), [name]); }
});

test('two sends at the same time send a day once, and an event that comes in meanwhile is kept', async () => {
  const s = K.event(K.visit(K.start(), {}, '2026-12-01'), 'lesson', '2026-12-01'), sent = [];
  let go; const gate = new Promise(ok => { go = ok; }), fetch = async (_, { body }) => { sent.push(JSON.parse(body)); await gate; return { status: 204 }; };
  const both = [K.deliver(s, { fetch }), K.deliver(s, { fetch })];
  await new Promise(setImmediate);
  K.event(s, 'quirk', '2026-12-01');
  go(); await Promise.all(both); await K.deliver(s, { fetch });
  assert.deepEqual(sent.map(m => [!!m.visit, m.n]), [[true, { lesson: 1 }], [false, { quirk: 1 }]]);
});

test('a day that did not arrive waits with the events that came later, and a server with no /signal drops it', async () => {
  for (const status of [429, 500, 503]) {
    const s = K.event(K.visit(K.start(), {}, '2026-12-01'), 'lesson', '2026-12-01');
    await assert.rejects(K.deliver(s, { fetch: async () => { K.event(s, 'lesson', '2026-12-01'); return { status }; } }));
    assert.deepEqual([Object.keys(s.queue), s.queue['2026-12-01'].n, s.queue['2026-12-01'].visit.new], [['2026-12-01'], { lesson: 2 }, true]);
  }
  for (const status of [400, 403, 404, 405]) { const s = K.visit(K.start(), {}, '2026-12-01'); await K.deliver(s, { fetch: async () => ({ status }) }); assert.deepEqual(s.queue, {}); }
});

test('the function counts, refuses nonsense and has no way to read a total', async () => {
  const store = memory(), h = make({ store }), d = K.day(), post = async (b, more) => (await h(event(typeof b === 'string' ? b : JSON.stringify(b), more))).statusCode;
  assert.equal(await post({ d, visit: { new: true, week: false, month: false, course: 'en-nl', app: 'xx', brand: 'made-up', from: 'home', name: 'Ana' }, n: { lesson: 2, evil: 9, share: 5000 } }), 204);
  const right = { [`D#${d}`]: { visitors: 1, new: 1, 'course:en-nl': 1, 'from:home': 1, lesson: 2 } };
  assert.deepEqual(store.t, right);
  for (const b of ['', '{', 'null', '[]', { d: '1999-01-01', visit: {} }, { d: '2099-01-01', visit: {} }, { d: '2026-02-30', visit: {} }, { d, n: {} }, { d, n: { lesson: 0.5 } }]) assert.equal(await post(b), 400, JSON.stringify(b));
  for (const course of ['en-en', 'en', 'en-nl-fr', 'xx-nl']) assert.equal(additions({ d, visit: { course } }).length, 1, course);
  assert.equal(await post('x'.repeat(3000)), 413);
  for (const [method, path] of [['GET', '/signal/stats'], ['GET', '/signal/count'], ['POST', '/signal/stats'], ['POST', '/x/signal/count']]) assert.equal(await post({ d, visit: {} }, { method, path }), 404);
  assert.deepEqual(store.t, right);
  assert.equal(await post(Buffer.from(JSON.stringify({ d, n: { quirk: 1 } })).toString('base64'), { isBase64Encoded: true }), 204);
  assert.equal(store.t[`D#${d}`].quirk, 1);
});

test('a fault of the table gives 500, and the log gets the name of the error alone', async t => {
  const lines = []; t.mock.method(console, 'error', (...a) => lines.push(a)); const d = K.day(), h = make({ store: { addAll: async list => { throw Object.assign(Error(`cannot add ${JSON.stringify(list)} for 192.0.2.7`), { name: 'AccessDeniedException' }); } } });
  assert.equal((await h(event(JSON.stringify({ d, visit: {} })))).statusCode, 500); assert.equal((await h(event('{'))).statusCode, 400); assert.deepEqual(lines, [['AccessDeniedException']]);
});

const TODAY = K.day(), items = [
  { pk: { S: `D#${TODAY}` }, visitors: { N: '3' }, new: { N: '1' }, lesson: { N: '4' } }, { pk: { S: `D#${K.day(new Date(Date.parse(TODAY) - 29 * 864e5))}` }, visitors: { N: '5' }, lesson: { N: '6' } }, { pk: { S: `D#${K.day(new Date(Date.parse(TODAY) - 30 * 864e5))}` }, visitors: { N: '99' }, lesson: { N: '99' } },
  { pk: { S: `W#${K.week(TODAY)}` }, visitors: { N: '7' } }, { pk: { S: `M#${TODAY.slice(0, 7)}` }, visitors: { N: '12' }, new: { N: '2' } }];

test('the summary covers today, this week, this month and exactly 30 days', () => {
  const s = summary(table(items));
  assert.deepEqual(s.visitors, { today: 3, week: 7, month: 12 }); assert.equal(s.new.today, 1); assert.equal(s.new.month, 2);
  assert.equal(s.days.length, 30); assert.deepEqual([s.days[0].visits, s.days[1].visits, s.days[29]], [5, 0, { day: TODAY, visits: 3 }]);
  assert.equal(s.events.today.lesson, 4); assert.equal(s.events.days30.lesson, 10); assert.equal(s.events.days30.share, 0);
  assert.match(text(s), /^Visitors +3 +7 +12$/m); assert.doesNotMatch(text(s), /undefined|NaN/);
  assert.deepEqual(summary({}).visitors, { today: 0, week: 0, month: 0 });
});

test('the program reads the table with the aws command, and needs a profile', { skip: process.platform === 'win32' }, t => {
  const bin = mkdtempSync(join(tmpdir(), 'aws-')), program = fileURLToPath(new URL('../signal/totals.mjs', import.meta.url)); t.after(() => rmSync(bin, { recursive: true, force: true }));
  writeFileSync(join(bin, 'aws'), `#!/usr/bin/env node\nif (process.env.FAIL) { console.error('Token has expired'); process.exit(255); }\nif (process.argv.slice(2).join(' ') !== 'dynamodb scan --table-name vocabulator-totals --region eu-west-2 --output json') process.exit(1);\nconsole.log(${JSON.stringify(JSON.stringify({ Items: items }))});\n`); chmodSync(join(bin, 'aws'), 0o755);
  const run = (args, env) => spawnSync(process.execPath, [program, ...args], { encoding: 'utf8', env: { PATH: [bin, dirname(process.execPath), '/usr/bin', '/bin'].join(delimiter), ...env } });
  const json = run(['--json'], { AWS_PROFILE: 'x' }); assert.equal(json.status, 0, json.stderr); assert.deepEqual(JSON.parse(json.stdout).visitors, { today: 3, week: 7, month: 12 });
  assert.match(run([], { AWS_PROFILE: 'x' }).stdout, /New visitors/); assert.match(run([], {}).stderr, /AWS_PROFILE/); assert.equal(run(['--all'], { AWS_PROFILE: 'x' }).status, 1);
  const failed = run([], { AWS_PROFILE: 'x', FAIL: '1' }); assert.equal(failed.status, 1); assert.equal(failed.stderr.trim(), 'Token has expired');
});
