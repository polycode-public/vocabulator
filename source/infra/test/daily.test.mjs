import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { wrongAddress } from '../daily/address.mjs';
import { wrongAlarms } from '../daily/alarms.mjs';
import { failures, LABEL, TITLE } from '../daily/issue.mjs';
import { ALARMS } from '../lib/alarms.mjs';

const program = name => fileURLToPath(new URL(`../daily/${name}.mjs`, import.meta.url));
const run = (name, env) => new Promise(ok => { execFile(process.execPath, [program(name)], { env: { PATH: process.env.PATH, ...env } }, (error, out, err) => ok({ status: error?.code ?? 0, out, err })); });

/** GitHub's API with issues and labels in memory. It refuses a call with no token, and one that it does not know. */
async function gitHub(t) {
  const issues = [], labels = [], calls = [], server = createServer(async (q, r) => {
    let text = ''; for await (const part of q) text += part;
    const body = text && JSON.parse(text), url = new URL(q.url, 'http://x'), path = url.pathname.replace('/repos/polycode-public/vocabulator', ''), answer = (status, value) => r.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(value));
    if (q.headers.authorization !== 'Bearer a-token') return answer(401, {});
    if (q.method !== 'GET') calls.push(`${q.method} ${path}`);
    const [, number, comments] = path.match(/^\/issues\/(\d+)(\/comments)?$/) ?? [], issue = issues[number - 1];
    if (q.method === 'GET' && path === '/issues') return answer(200, issues.filter(i => i.state === url.searchParams.get('state') && i.labels.includes(url.searchParams.get('labels'))));
    if (q.method === 'POST' && path === '/labels') { if (labels.includes(body.name)) return answer(422, {}); labels.push(body.name); return answer(201, {}); }
    if (q.method === 'POST' && path === '/issues') { issues.push({ number: issues.length + 1, state: 'open', comments: [], ...body }); return answer(201, issues.at(-1)); }
    if (issue && comments && q.method === 'GET') return answer(200, issue.comments);
    if (issue && comments && q.method === 'POST') { issue.comments.push(body); return answer(201, body); }
    if (issue && q.method === 'PATCH') { Object.assign(issue, body); return answer(200, issue); }
    answer(404, {});
  });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  t.after(() => server.close());
  const day = async (jobs, id = 1, token = 'a-token') => { calls.length = 0; return { ...await run('issue', { GITHUB_API_URL: `http://127.0.0.1:${server.address().port}`, GITHUB_REPOSITORY: 'polycode-public/vocabulator', GITHUB_SERVER_URL: 'https://github.com', GITHUB_RUN_ID: String(id), GITHUB_TOKEN: token, JOBS: JSON.stringify(jobs) }), calls: [...calls] }; };
  return { issues, day };
}
const well = { smoke: { result: 'success', outputs: {} }, address: { result: 'success', outputs: { wrong: '[]' } }, alarms: { result: 'success', outputs: { wrong: '[]' } } };
const broken = { ...well, smoke: { result: 'failure', outputs: {} } };

test('a failure opens one issue, the next one opens none, and the repair closes it', async t => {
  const { issues, day } = await gitHub(t);
  assert.match((await day(well)).out, /no issue is open/); assert.equal(issues.length, 0);
  const first = await day(broken, 101);
  assert.deepEqual([first.status, first.calls], [0, ['POST /labels', 'POST /issues']]);
  assert.deepEqual([issues[0].title, issues[0].labels], [TITLE, [LABEL]]);
  assert.match(issues[0].body, /^- The journey on the site: failure$/m); assert.match(issues[0].body, /https:\/\/github\.com\/polycode-public\/vocabulator\/actions\/runs\/101/);
  assert.deepEqual((await day(broken, 102)).calls, []); assert.equal(issues.length, 1);
  assert.deepEqual((await day(well, 103)).calls, ['POST /issues/1/comments', 'PATCH /issues/1']);
  assert.deepEqual([issues[0].state, issues[0].comments.map(c => c.body)], ['closed', ['All is well again: https://github.com/polycode-public/vocabulator/actions/runs/103']]);
  await day(broken, 104); assert.deepEqual(issues.map(i => i.state), ['closed', 'open']);
});

test('an alarm that is on opens one issue, stays one on the next day, and closes it when it goes off', async t => {
  const { issues, day } = await gitHub(t), folder = mkdtempSync(join(tmpdir(), 'daily-')); t.after(() => rmSync(folder, { recursive: true, force: true }));
  // The program runs the aws command. This one answers from a file, and it refuses a call for anything but the named alarms.
  writeFileSync(join(folder, 'aws'), `#!/usr/bin/env node
const a = process.argv.slice(2), names = a.slice(a.indexOf('--alarm-names') + 1, a.indexOf('--region'));
if (a.slice(0, 2).join(' ') !== 'cloudwatch describe-alarms' || !names.length || !names.every(n => n.startsWith('vocabulator-'))) { console.error('AccessDenied'); process.exit(254); }
const on = require('node:fs').readFileSync(${JSON.stringify(join(folder, 'on'))}, 'utf8');
console.log(JSON.stringify({ MetricAlarms: names.map(AlarmName => ({ AlarmName, StateValue: AlarmName === on ? 'ALARM' : 'OK' })) }));\n`);
  chmodSync(join(folder, 'aws'), 0o755);
  const morning = async (on, id) => {
    const output = join(folder, `output-${id}`); writeFileSync(join(folder, 'on'), on); writeFileSync(output, '');
    const r = await run('alarms', { PATH: [folder, process.env.PATH].join(delimiter), GITHUB_OUTPUT: output }), wrong = readFileSync(output, 'utf8').match(/^wrong=(.*)\n$/)[1];
    return [r.status, (await day({ ...well, alarms: { result: r.status ? 'failure' : 'success', outputs: { wrong } } }, id)).calls.length];
  };
  assert.deepEqual(await morning('vocabulator-count-errors', 1), [1, 2]); assert.match(issues[0].body, /^- The alarms: The alarm vocabulator-count-errors is on$/m);
  assert.deepEqual(await morning('vocabulator-count-errors', 2), [1, 0]);
  assert.deepEqual(await morning('', 3), [0, 2]); assert.deepEqual(issues.map(i => i.state), ['closed']);
});

test('another failure on a later day gets one line in the same issue, one time', async t => {
  const { issues, day } = await gitHub(t), two = { ...broken, address: { result: 'failure', outputs: { wrong: '["no A record"]' } } };
  await day(broken, 1); assert.equal((await day(two, 2)).calls.length, 1); assert.deepEqual((await day(two, 3)).calls, []);
  assert.deepEqual([issues.length, issues[0].comments.map(c => c.body)], [1, ['Also: The address: no A record. https://github.com/polycode-public/vocabulator/actions/runs/2']]);
});

test('an issue of somebody else with the same title is left alone, and a refused token fails the job', async t => {
  const { issues, day } = await gitHub(t); issues.push({ number: 1, title: TITLE, state: 'open', labels: [], comments: [], body: '' });
  assert.deepEqual((await day(well)).calls, []); assert.equal(issues[0].state, 'open');
  const refused = await day(broken, 1, 'other'); assert.equal(refused.status, 1); assert.match(refused.err, /^GitHub answers 401 to GET /); assert.doesNotMatch(refused.err, /other/);
});

test('a job that was skipped or cancelled, or that says nothing, counts as a failure', () => {
  assert.deepEqual(failures(well), []);
  assert.deepEqual(failures({ smoke: { result: 'cancelled' }, address: { result: 'skipped', outputs: {} }, alarms: { result: 'failure', outputs: { wrong: 'x' } } }), ['The journey on the site: cancelled', 'The address: skipped', 'The alarms: failure']);
});

test('an alarm that is not there is a fault, and one with no data yet is not', async () => {
  const all = (_, names) => names.map(AlarmName => ({ AlarmName, StateValue: 'INSUFFICIENT_DATA' }));
  assert.deepEqual(await wrongAlarms(all), []); assert.equal(Object.values(ALARMS).flat().length, 11);
  assert.deepEqual(await wrongAlarms((region, names) => all(region, names).filter(a => a.AlarmName !== 'vocabulator-certificate-expiry')), ['The alarm vocabulator-certificate-expiry is not there']);
});

test('the address needs both records, a certificate with three weeks left, and a way from http to https', async () => {
  const now = new Date('2027-01-01T00:00:00Z'), right = { records: async () => ['x'], certificate: async () => ({ valid_to: 'Mar  1 00:00:00 2027 GMT' }), redirect: async () => 'https://vocabulator.polycode.co.uk/' };
  const faults = {
    'has no AAAA record': { records: async type => (type === 'A' ? ['x'] : []) }, 'ends in less than 21 days': { certificate: async () => ({ valid_to: 'Jan 21 23:00:00 2027 GMT' }) }, 'refuses the certificate .*CERT_HAS_EXPIRED': { certificate: async () => { throw Object.assign(Error('x'), { code: 'CERT_HAS_EXPIRED' }); } },
    'less than 21 days': { certificate: async () => ({}) }, 'does not lead to https': { redirect: async () => undefined },
  };
  assert.deepEqual(await wrongAddress(right, now), []);
  for (const [text, fault] of Object.entries(faults)) { const wrong = await wrongAddress({ ...right, ...fault }, now); assert.equal(wrong.length, 1, text); assert.match(wrong[0], new RegExp(text)); }
});

test('the daily workflow gives the role to one job, runs on main of this repository alone, and writes issues in one job', () => {
  const text = readFileSync(new URL('../../../.github/workflows/daily.yml', import.meta.url), 'utf8'), jobs = Object.fromEntries(text.split(/^jobs:\n/m)[1].split(/^ {2}(?=\w+:$)/m).slice(1).map(j => [j.match(/^\w+/)[0], j]));
  assert.deepEqual(Object.keys(jobs), ['smoke', 'address', 'alarms', 'issue']); assert.match(text, /^permissions: \{\}$/m);
  for (const [name, job] of Object.entries(jobs)) {
    assert.match(job, /^ {4}if: .*github\.repository == 'polycode-public\/vocabulator' && github\.ref == 'refs\/heads\/main' && vars\.AWS_DEPLOY_ROLE_ARN != ''$/m, name);
    assert.equal(/id-token: write/.test(job), name === 'alarms', name); assert.equal(/issues: write/.test(job), name === 'issue', name); assert.doesNotMatch(job, /^ {4}environment:/m);
  }
});
