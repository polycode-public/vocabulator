// Two reports of one question go from the table through the studio to one record, to the public file of the build, and their issue closes.
// The table and GitHub are stand-ins. A third report holds a name and a telephone number, and it must be in nothing that others can read.
import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { gitHub } from '../../infra/test/github.mjs';
import { report } from '../../signal/reports.mjs';
import { start } from '../../studio/studio.mjs';

const at = path => fileURLToPath(new URL(`../../${path}`, import.meta.url)), PRIVATE = 'ik ben Ana de Vries 06-12345678', PARTS = ['Ana', 'Vries', '12345678'], A = 'q3Zx0_-9AbCdEfGh', B = 'Yb7-kP2mRt5_wXzA', C = 'Zz7-kP2mRt5_wXzA';
const row = ({ expires, ...r }) => ({ ...Object.fromEntries(Object.entries(r).map(([k, v]) => [k, { S: v }])), expires: { N: String(expires) } });
const made = (id, item, answer, reason) => row(report({ id, item: `en-GB-nl-NL/${item}/1`, answer, reason }));

test('two reports of one question go through the page to one record and the public file, the issue closes, and a private answer stays private', async t => {
  const folder = mkdtempSync(join(tmpdir(), 'studio-')), queue = join(folder, 'queue'), data = join(folder, 'data'), corrections = join(data, 'corrections'), said = [];
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  mkdirSync(corrections, { recursive: true });
  // The aws command reads the table from a file, and it refuses a call for anything but a scan of the reports.
  const items = [made(A, 'market-s1-write', 'Wat is de prijs?', 'my-answer'), made(B, 'market-s1-write', 'wat is de prijs', 'my-answer'), made(C, 'late-s1-write', PRIVATE, 'other'), { id: { S: 'day#2027-01-02' }, stored: { N: '3' }, expires: { N: '9999999999' } }];
  writeFileSync(join(folder, 'items.json'), JSON.stringify({ Items: items }));
  writeFileSync(join(folder, 'aws'), `#!/usr/bin/env node\nif (process.argv.slice(2).join(' ') !== 'dynamodb scan --table-name vocabulator-reports --region eu-west-2 --output json') { console.error('AccessDenied'); process.exit(254); }\nprocess.stdout.write(require('node:fs').readFileSync(${JSON.stringify(join(folder, 'items.json'))}, 'utf8'));\n`);
  chmodSync(join(folder, 'aws'), 0o755);
  const run = (program, env = {}) => new Promise((ok, no) => { execFile(process.execPath, [at(program)], { env: { PATH: [folder, process.env.PATH].join(delimiter), REPORTS_QUEUE: queue, REPORTS_CORRECTIONS: pathToFileURL(`${corrections}/`).href, ...env } }, (error, out, err) => { said.push(out, err); if (error) no(Error(err)); else ok(out); }); });

  const github = await gitHub(t), bodies = () => JSON.stringify(github.issues);
  const daily = async id => {
    const output = join(folder, `output-${id}`);
    writeFileSync(output, '');
    await run('infra/daily/reports.mjs', { GITHUB_OUTPUT: output, GITHUB_ACTIONS: 'true' });
    const text = readFileSync(output, 'utf8');
    said.push(text);
    await run('infra/daily/report-issues.mjs', { GITHUB_API_URL: github.url, GITHUB_REPOSITORY: 'polycode-public/vocabulator', GITHUB_SERVER_URL: 'https://github.com', GITHUB_RUN_ID: id, GITHUB_TOKEN: 'a-token', QUESTIONS: text.match(/^questions=(.*)$/m)[1] });
  };
  await daily('1');
  assert.deepEqual(github.issues.map(i => [i.title, i.state]), [['Reports: en-GB-nl-NL/market-s1-write', 'open'], ['Reports: en-GB-nl-NL/late-s1-write', 'open']]);

  assert.match(await run('pipeline/reports/read.mjs', { AWS_PROFILE: 'x' }), /^3 open reports in 2 groups/);
  await run('pipeline/reports/prepare.mjs');
  const [judged] = readdirSync(join(queue, 'judge')).filter(f => JSON.parse(readFileSync(join(queue, 'judge', f), 'utf8')).answer === 'Wat is de prijs?');
  mkdirSync(join(queue, 'verdicts'));
  writeFileSync(join(queue, 'verdicts', judged), JSON.stringify({ verdict: 'accept', why: 'A Dutch speaker says this at a market.' }));

  const studio = await start({ port: 0, queue, dir: pathToFileURL(`${corrections}/`) }), browser = await chromium.launch(), page = await browser.newPage(), errors = [];
  t.after(async () => { await browser.close(); await studio.close(); });
  page.setDefaultTimeout(10000);
  page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(studio.url);
  await page.getByText('3 reports in 2 groups wait for a decision.').waitFor();
  assert.equal(await page.locator('.card h2').innerText(), 'How much does this cost?'); assert.equal(await page.locator('#wrote').innerText(), 'Wat is de prijs?'); assert.match(await page.locator('#accepted').innerText(), /^Hoeveel kost dit\?/);
  assert.equal(await page.locator('#reasons').innerText(), '2 × my answer should be right'); assert.match(await page.locator('#verdict').innerText(), /Accept the answer\s+A Dutch speaker says this/);
  // An answer of another question cannot be accepted here, and the page says why.
  await page.locator('#answer').fill('Heeft u een tas?'); await page.locator('[data-choice=accept]').click(); await page.getByText('another question of the list too').waitFor(); assert.equal(await page.locator('#write').count(), 0); assert.deepEqual(readdirSync(corrections), []);
  // The maintainer corrects the text, sees what becomes public, and writes it.
  await page.locator('#answer').fill('Wat is de prijs hiervan?'); await page.locator('[data-choice=accept]').click(); assert.equal(await page.locator('#public').innerText(), 'Wat is de prijs hiervan?'); assert.deepEqual(readdirSync(corrections), []);
  await page.locator('#write').click(); await page.getByText('1 report in 1 group').waitFor();
  // Later keeps the group, and no change writes a record without the answer.
  await page.locator('[data-choice=later]').click(); await page.getByText('· later').waitFor(); await page.locator('[data-choice=accept]').click(); await page.getByText('becomes public').last().waitFor(); assert.equal(await page.locator('#write').count(), 0);
  await page.locator('[data-choice=none]').click(); await page.locator('#write').click(); await page.getByText('Nothing waits for a decision.').waitFor();
  assert.deepEqual(errors, []);

  const files = Object.fromEntries(readdirSync(corrections).map(f => [f, JSON.parse(readFileSync(join(corrections, f), 'utf8'))]));
  assert.deepEqual(files, {
    'market-s1-write-en-nl-accept-1.json': { list: 'market', step: 's1-write', course: 'en-GB-nl-NL', direction: 'write', kind: 'accept', answer: 'Wat is de prijs hiervan?', reports: [B, A] },
    'late-s1-write-en-nl-none-1.json': { list: 'late', step: 's1-write', course: 'en-GB-nl-NL', direction: 'write', kind: 'none', reports: [C] },
  });
  const out = join(folder, 'out');
  execFileSync(process.execPath, [at('build/build.mjs'), '--data', data, '--out', out], { stdio: 'pipe' });
  const pack = readFileSync(join(out, 'packs', readdirSync(join(out, 'packs')).find(f => f.startsWith('corrections.'))), 'utf8'), { changes, reports } = JSON.parse(pack);
  assert.deepEqual(changes.filter(c => c.list === 'market').map(c => c.answer), ['Wat is de prijs hiervan?']);
  assert.deepEqual([reports[A], reports[B], reports[C]], [{ outcome: 'accept', change: 'market-s1-write-en-nl-accept-1' }, { outcome: 'accept', change: 'market-s1-write-en-nl-accept-1' }, { outcome: 'none' }]);

  await daily('2');
  assert.deepEqual(github.issues.map(i => i.state), ['closed', 'closed']);

  // The private answer is in the queue, and in nothing that leaves the laptop or that git sees.
  assert.match(readFileSync(join(queue, 'reports.json'), 'utf8'), /Ana de Vries/);
  await run('pipeline/reports/read.mjs', { AWS_PROFILE: 'x' });
  assert.deepEqual(['judge', 'verdicts'].flatMap(d => readdirSync(join(queue, d))), [], 'the files of a group go when it has its outcome');
  for (const [name, text] of Object.entries({ issues: bodies(), 'what the programs say': said.join('\n'), records: JSON.stringify(files), 'the public file': pack })) for (const part of PARTS) assert.ok(!text.includes(part), `${name}: ${part}`);
});
