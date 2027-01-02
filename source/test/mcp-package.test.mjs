// What a release of the MCP server holds, and a whole lesson from it in an empty folder with no network.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import * as C from '../app/core.js';
import { lists } from '../build/content.mjs';
import { bundleFiles, packageFiles } from '../mcp/pack.mjs';
import { facts, fill } from '../mcp/texts.mjs';
import { refusal } from '../mcp/version.mjs';
import { zip } from '../mcp/zip.mjs';
import { connect, unzip, write } from './mcp-client.mjs';

const json = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8')), cat = json('../app/catalogue.json'), text = (files, name) => new Map(files).get(name).toString();

test('the package holds the server, each lesson file that it reads, and the licences, and nothing else', () => {
  const names = packageFiles().map(([f]) => f), read = [cat, ...cat.hasPart].flatMap(p => p.encoding).filter(e => e.name !== 'schemes' && e.contentUrl.startsWith('packs/')).map(e => `data/${e.contentUrl}`);
  assert.deepEqual(names.filter(f => f.startsWith('data/packs/')).sort(), read.sort());
  assert.deepEqual(names.filter(f => !f.startsWith('data/packs/')).sort(), ['LICENSE', 'LICENSE-CONTENT', 'LICENSES.md', 'README.md', 'core.js', 'data/catalogue.json', ...cat.inLanguage.map(l => `data/languages/${l}.json`), 'fsrs.js', 'guide.md', 'package.json', 'server.mjs', 'store.mjs', 'texts.mjs'].sort());
  const own = JSON.parse(text(packageFiles(), 'package.json')), listed = f => own.files.some(x => f === x || f.startsWith(`${x}/`)) || ['package.json', 'README.md', 'LICENSE'].includes(f);
  assert.deepEqual(names.filter(f => !listed(f)), [], 'npm takes each of them');
  for (const v of Object.values(own.dependencies)) assert.match(v, /^\d+\.\d+\.\d+$/);
  assert.equal(own.repository.url, 'git+https://github.com/polycode-public/vocabulator.git', 'npm compares this with the repository that publishes');
  assert.equal(JSON.parse(text(bundleFiles(), 'manifest.json')).version, own.version);
});
test('the texts count the lists of the catalogue, also when a second level joins', () => {
  const course = cat.hasPart.filter(l => l.isPartOf), more = { ...cat, hasPart: [...cat.hasPart, ...Array.from({ length: 72 }, (_, i) => ({ isPartOf: {}, educationalLevel: 'A2', position: cat.hasPart.length + 1 + i }))] };
  assert.deepEqual(facts(more), { course: `${course.length} lists at level A1 and 72 lists at level A2`, short: '6', numbers: `7 to ${cat.hasPart.length + 72}` });
  assert.throws(() => fill('{{nothing}}', cat), /no fact is called/);
  for (const f of ['README.md', 'package.json', 'manifest.json']) { const t = text(bundleFiles(), f); assert.ok(t.includes(facts(cat).course) && t.includes(facts(cat).numbers) && !t.includes('{{'), f); }
});
test('each package in the bundle has its licence beside it', () => {
  const names = bundleFiles().map(([f]) => f), lock = json('../mcp/package-lock.json');
  for (const p of Object.keys(lock.packages).filter(Boolean)) assert.ok(names.some(f => f.startsWith(`${p}/`) && !f.slice(p.length + 1).includes('/') && /^(licen[cs]e|copying)/i.test(f.slice(p.length + 1))), p);
});
test('the same files give the same zip, and it opens again', () => {
  const files = [['b/é.txt', Buffer.from('two')], ['a.txt', Buffer.from('one'.repeat(99))]];
  assert.deepEqual(zip(files), zip([...files].reverse()));
  assert.deepEqual([...unzip(zip(files))].map(([f, b]) => [f, b.toString()]), [['a.txt', 'one'.repeat(99)], ['b/é.txt', 'two']]);
});

test('a whole lesson from the bundle, in an empty folder with no network: each answer is marked, the sources are named, and the link holds the progress', async t => {
  const folder = mkdtempSync(join(tmpdir(), 'bundle-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  write(unzip(zip(bundleFiles())), folder);
  const { call } = await connect(t, { server: join(folder, 'server.mjs'), cwd: folder, cut: true }), hello = lists.find(l => l.id === 'hello');
  const { value: first } = await call('list_lessons', { level: 'A1' });
  assert.equal(first[0].list, 'hello');
  const { value: lesson, said } = await call('get_lesson', { list: 'hello' });
  assert.match(said[0], /patient Dutch teacher/);
  assert.equal(lesson.exercises.length, hello.sents.length * 2 + 1);
  // The answers come from the records, and not from what the server says is right.
  const answer = e => { const [, s, way] = e.id.match(/hello-(s\d+|passage)(?:-(\w+))?\/1$/); return way ? C.canonical(hello.sents.find(x => x.id === s).t[way === 'read' ? 'en' : 'nl']) : hello.read.o.en[0]; };
  for (const [i, e] of lesson.exercises.entries()) { const wrong = i === 3, { value } = await call('check_answer', { exercise: e.id, answer: wrong ? 'zzz' : answer(e), seconds: 5 }); assert.equal(value.result, wrong ? 'no' : 'right', e.id); }
  const { value: p } = await call('progress');
  assert.deepEqual([p.answers, p.right], [lesson.exercises.length, lesson.exercises.length - 1]);
  assert.deepEqual(p.credits.map(c => c.what), ['Word levels', 'Words of this lesson', 'Exercises']);
  for (const c of [...lesson.credits, ...p.credits]) assert.ok(c.who && /^CC BY/.test(c.licence) && c.link.startsWith('https://'));
  const LISTS = cat.hasPart.map(l => ({ id: l.identifier, n: l.position, steps: l.steps })), course = 'en-GB-nl-NL', got = await C.open(p.links[course], LISTS), log = C.learnFrom([], 'aaaaaaaa', got.found, LISTS).log, digits = String(parseInt(C.fingerprint(C.standing(log, LISTS)), 16) % 1e6).padStart(6, '0');
  assert.equal(p.check_numbers[course].replace(' ', ''), digits);
  assert.equal(C.standing(log, LISTS)[`${course}/hello`].filter(Boolean).length, lesson.exercises.length);
});
test('a server that uses the network is found', async t => {
  await assert.rejects(connect(t, { server: new URL('../mcp/server.mjs', import.meta.url).pathname, cut: true, env: { VOCABULATOR_ONLINE: 'on', VOCABULATOR_URL: 'http://127.0.0.1:59999/' } }));
});

test('a version that npm has, or that the files do not have, is refused, and so is an answer of npm that says neither', async () => {
  const at = (status, asked = []) => ({ own: { name: 'vocabulator-mcp', version: '1.2.3' }, manifest: { version: '1.2.3' }, get: async u => (asked.push(u), { status }) }), asked = [];
  assert.equal(await refusal('1.2.3', at(404, asked)), undefined);
  assert.deepEqual(asked, ['https://registry.npmjs.org/vocabulator-mcp/1.2.3']);
  assert.match(await refusal('1.2.3', at(200)), /has the version 1\.2\.3 already/);
  assert.match(await refusal('1.2.3', at(503)), /npm answered 503/);
  assert.match(await refusal('1.2.4', at(404)), /package\.json has the version 1\.2\.3/);
  assert.match(await refusal('1.2.3', { ...at(404), manifest: { version: '1.2.2' } }), /manifest\.json has the version 1\.2\.2/);
  for (const odd of ['v1.2.3', '1.2', '', undefined, '1.2.3; ls']) assert.match(await refusal(odd, at(404)), /three numbers/);
});
