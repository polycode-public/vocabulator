import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { lists } from '../build/content.mjs';
import { groupsOf, openReports, questionsOf, reportsOf } from '../pipeline/reports/groups.mjs';
import { judgeFile } from '../pipeline/reports/prepare.mjs';
import { checkAnswer, questionOf } from '../pipeline/reports/questions.mjs';
import { openGroups, put, verdictOf } from '../pipeline/reports/queue.mjs';
import { memory, report } from '../signal/reports.mjs';
import { plan, write } from '../studio/record.mjs';
import { start } from '../studio/studio.mjs';

const NOW = new Date('2027-01-10T12:00:00Z'), id = n => `report${String(n).padStart(10, '0')}`, WRITE = 'en-GB-nl-NL/market-s1-write/1';
const made = (n, answer, { item = WRITE, reason = 'my-answer', at = NOW } = {}) => report({ id: id(n), item, answer, reason }, at);
/** A report as the scan of the table gives it. */
const row = ({ expires, ...r }) => ({ ...Object.fromEntries(Object.entries(r).map(([k, v]) => [k, { S: v }])), expires: { N: String(expires) } });
const temp = t => { const dir = mkdtempSync(join(tmpdir(), 'studio-')); t.after(() => rmSync(dir, { recursive: true, force: true })); return dir; };

test('a scan gives the reports, without the counts of the days, the expired ones and the ones of another form', () => {
  const old = made(2, 'old', { at: new Date('2026-10-01T00:00:00Z') }), good = made(1, 'Wat is de prijs?');
  assert.deepEqual(reportsOf([row(good), row(old), { id: { S: 'day#2027-01-10' }, stored: { N: '2' }, expires: { N: String(good.expires) } }, row({ ...good, id: id(3), item: 'en-GB-nl-NL/gone-s1-write/1' }), row({ ...good, id: id(4), reason: 'x' }), row({ ...good, id: 'short' })], NOW), [good]);
});

test('a report in a course that the list does not have is no question, so it cannot stop the studio', () => {
  const two = lists.map(l => (l.id === 'market' ? { ...l, title: { en: l.title.en, nl: l.title.nl } } : l)), id = (course, known = two) => questionOf(`${course}/market-s1-write/1`, known)?.id;
  assert.equal(id('en-GB-nl-NL'), 'en-GB-nl-NL/market-s1-write'); assert.equal(id('es-ES-fr-FR', lists), 'es-ES-fr-FR/market-s1-write'); for (const course of ['es-ES-fr-FR', 'en-GB-es-ES', 'fr-FR-nl-NL']) assert.equal(id(course), undefined, course);
});

test('reports of one question and answer are one group, in any step and with any capital, and a correction takes its reports out', () => {
  const all = [made(1, 'Wat is de prijs?'), made(2, 'wat is de prijs', { item: 'en-GB-nl-NL/market-s1-listen/1', reason: 'other' }), made(3, 'Wat is de prijs?'), made(4, 'What is the price?', { item: 'en-GB-nl-NL/market-s1-read/1' }), made(5, 'Two euros', { item: 'en-GB-nl-NL/market-passage-passage/1', reason: 'question' })], groups = groupsOf(all);
  assert.deepEqual(groups.map(g => [g.question.id, g.answer, g.count]).sort(), [['en-GB-nl-NL/market-passage', 'Two euros', 1], ['en-GB-nl-NL/market-s1-read', 'What is the price?', 1], ['en-GB-nl-NL/market-s1-write', 'Wat is de prijs?', 3]]);
  assert.deepEqual([groups[0].reasons, groups[0].reports], [{ 'my-answer': 2, question: 0, other: 1 }, [id(1), id(2), id(3)]]);
  assert.deepEqual(openReports(all, [{ reports: [id(1), id(3)] }, { reports: [id(5)] }], NOW).map(r => r.id), [id(2), id(4)]); assert.deepEqual(openReports(all, [], new Date('2027-04-11T00:00:00Z')), []);
  assert.deepEqual(questionsOf(all)[0], { question: 'en-GB-nl-NL/market-s1-write', count: 3, reasons: { 'my-answer': 2, question: 0, other: 1 } });
});

test('the file for a judge has the question and the answers, and no report, no reason and no count', () => {
  const [g] = groupsOf([made(1, 'Wat is de prijs?'), made(2, 'Wat is de prijs?', { reason: 'other' })]), file = judgeFile(g, []);
  assert.deepEqual(Object.keys(file), ['speak', 'learn', 'direction', 'list', 'prompt', 'accepted', 'answer']); assert.deepEqual([file.prompt, file.accepted[0], file.answer], ['How much does this cost?', 'Hoeveel kost dit?', 'Wat is de prijs?']); assert.doesNotMatch(JSON.stringify(file), /report0|my-answer|other|"?2"?,/);
  const [p] = groupsOf([made(1, 'Two euros', { item: 'en-GB-nl-NL/market-passage-passage/1' })]), text = judgeFile(p, []); assert.deepEqual([text.accepted, text.wrong.length, !!text.passage], [['Ten cents'], 2, true]);
});

test('an answer is accepted when the app then marks it as right, and it is right for no other question of the list', () => {
  const q = questionOf(WRITE), faults = (a, fixes) => checkAnswer(q, a, fixes).faults.join(' ');
  assert.deepEqual(checkAnswer(q, 'Wat is de prijs?'), { faults: [], warnings: [] });
  for (const [answer, text] of [['Hoeveel kost dit?', /accepted already/], ['Heeft u een tas?', /another question of the list too: “Do you have a bag\?”/], ['Wat [is|was] de prijs?', /plain words/], [' Wat', /no space/], ['', /one answer/], ['een\ntwee', /one line/], ['bel Ana op 06-1234 5678', /telephone/], ['ana@example.org', /address/]]) assert.match(faults(answer), text, answer);
  // The meaning is marked with more room, so an answer there can let in an answer to another question.
  assert.match(checkAnswer(questionOf('en-GB-nl-NL/market-s1-read/1'), 'Do you have a bag please?').faults.join(), /another question/);
  assert.match(checkAnswer(q, 'Hoeveel kost het niet?').warnings.join(), /a number, a “not” or a question word/);
  const fix = { id: 'x', list: 'market', step: 's1-write', course: 'en-GB-nl-NL', direction: 'write', kind: 'accept', answer: 'Wat is de prijs?', reports: [id(9)] }; assert.match(faults('wat is de prijs', [fix]), /accepted already/);
  assert.match(checkAnswer(questionOf('en-GB-nl-NL/market-passage-passage/1'), 'x').faults.join(), /fixed/);
});

test('a choice gives a record of the right form, its name holds no word of the answer, and more reports join the same record', t => {
  const dir = pathToFileURL(`${temp(t)}/`), [g] = groupsOf([made(1, 'Wat is de prijs?'), made(2, 'wat is de prijs')]), first = plan(g, 'accept', 'Wat is de prijs?', []);
  assert.deepEqual([first.name, first.faults, first.record], ['market-s1-write-en-nl-accept-1', [], { list: 'market', step: 's1-write', course: 'en-GB-nl-NL', direction: 'write', kind: 'accept', answer: 'Wat is de prijs?', reports: [id(1), id(2)] }]);
  write(first, dir); assert.throws(() => write(first, dir), /there already/);
  const fixes = [{ id: first.name, ...first.record }], [more] = groupsOf([made(3, 'WAT IS DE PRIJS?')]), next = plan(more, 'accept', 'WAT IS DE PRIJS?', fixes); assert.deepEqual([next.name, next.joins, next.record.answer, next.record.reports], [first.name, true, 'Wat is de prijs?', [id(1), id(2), id(3)]]); write(next, dir);
  assert.deepEqual(readdirSync(dir), [`${first.name}.json`]); assert.equal(JSON.parse(readFileSync(new URL(`${first.name}.json`, dir), 'utf8')).reports.length, 3);
  const none = plan(more, 'none', undefined, fixes), withdraw = plan(more, 'withdraw', undefined, fixes); assert.deepEqual([none.record.answer, withdraw.record.answer, none.name, withdraw.record.kind], [undefined, undefined, 'market-s1-write-en-nl-none-1', 'withdraw']); assert.equal(plan(g, 'other', '', []).faults.length, 1);
});

test('a report of an answer that we added ourselves joins that record, which still says who found the fault', () => {
  const own = { id: 'ours', list: 'market', step: 's1-write', course: 'en-GB-nl-NL', direction: 'write', kind: 'accept', answer: 'Wat is de prijs?', reports: [], foundBy: 'claude' }, [g] = groupsOf([made(1, 'wat is de prijs')]), { id: name, ...record } = own, next = plan(g, 'accept', 'Wat is de prijs?', [own]);
  assert.deepEqual([next.name, next.joins, next.faults, next.record], [name, true, [], { ...record, reports: [id(1)] }]);
});

test('a listening step becomes the step of the list that it stands for', () => { const [g] = groupsOf([made(1, 'x', { item: 'en-GB-nl-NL/market-s2-listen/1' })]); assert.equal(plan(g, 'none', undefined, []).record.step, 's2-write'); });

test('the queue is for the maintainer alone, and git ignores every file of it', t => {
  const queue = join(temp(t), 'queue'); put('reports.json', [made(1, 'x')], queue); assert.equal(statSync(queue).mode & 0o777, 0o700); assert.equal(statSync(join(queue, 'reports.json')).mode & 0o777, 0o600);
  const at = new URL('../pipeline/reports/', import.meta.url).pathname; for (const f of ['reports.json', 'later.json', 'judge/a.json', 'verdicts/a.json']) assert.equal(execFileSync('git', ['check-ignore', `queue/${f}`], { cwd: at, encoding: 'utf8' }).trim(), `queue/${f}`);
  assert.equal(execFileSync('git', ['ls-files', 'queue'], { cwd: at, encoding: 'utf8' }), '');
});

test('a draft verdict of another form is left out', t => {
  const queue = temp(t), put1 = v => put('verdicts/a.json', v, queue); assert.equal(verdictOf('a', queue), undefined);
  for (const bad of [{}, null, { verdict: 'yes', why: 'x' }, { verdict: 'accept' }]) { put1(bad); assert.equal(verdictOf('a', queue), undefined); }
  put1({ verdict: 'accept', why: 'x', answer: 'y', reports: 3 }); assert.deepEqual(verdictOf('a', queue), { verdict: 'accept', why: 'x', answer: 'y' });
});

/** One request with the headers as they are given, because fetch sets some by itself. */
const send = (url, { method = 'GET', path = '/api/groups', headers = {}, body } = {}) => new Promise((ok, no) => { const q = request(new URL(path, url), { method, headers }, r => { let text = ''; r.on('data', d => { text += d; }).on('end', () => ok({ status: r.statusCode, text })); }); q.on('error', no).end(body); });

test('the studio answers on 127.0.0.1 alone, and refuses another host name, another origin and another site', async t => {
  const queue = temp(t), dir = pathToFileURL(`${temp(t)}/`), { put: store } = { put }; store('reports.json', [made(1, 'Wat is de prijs?')], queue);
  const s = await start({ port: 0, queue, dir, now: () => NOW }); t.after(s.close); const { host, port } = new URL(s.url), group = openGroups({ queue, fixes: [], now: NOW })[0].id, body = JSON.stringify({ group, kind: 'none' }), own = { origin: `http://${host}`, 'content-type': 'application/json' }, post = (path, headers) => send(s.url, { method: 'POST', path, headers, body });
  assert.match(s.url, /^http:\/\/127\.0\.0\.1:\d+\/$/); assert.equal((await send(s.url)).status, 200); assert.equal((await send(s.url, { headers: { host: `localhost:${port}` } })).status, 200);
  for (const headers of [{ host: 'studio.example.org' }, { host: `studio.example.org:${port}` }, { origin: 'https://example.org' }, { origin: 'null' }, { 'sec-fetch-site': 'cross-site' }, { 'sec-fetch-site': 'same-site' }]) { const r = await send(s.url, { headers }); assert.equal(r.status, 403, JSON.stringify(headers)); assert.doesNotMatch(r.text, /prijs/); }
  for (const headers of [{ ...own, origin: 'https://example.org' }, { ...own, origin: `http://127.0.0.1:${Number(port) + 1}` }, { 'content-type': 'application/json' }, { ...own, 'content-type': 'text/plain' }, { ...own, host: 'example.org' }]) assert.equal((await post('/api/preview', headers)).status, 403, JSON.stringify(headers));
  const seen = JSON.parse((await post('/api/preview', own)).text).seen; assert.match(seen, /^[0-9a-f]{64}$/);
  // A choice with no preview, or with an old one, writes nothing.
  assert.equal((await post('/api/decide', own)).status, 409); assert.deepEqual(readdirSync(dir), []);
  assert.equal((await send(s.url, { method: 'POST', path: '/api/decide', headers: own, body: JSON.stringify({ group, kind: 'none', seen }) })).status, 200); assert.equal(readdirSync(dir).length, 1);
  for (const path of ['/studio.mjs', '/../studio.mjs', '/queue/reports.json', '/constructor']) assert.equal((await send(s.url, { path })).status, 404, path);
});

test('no page of the studio is on the site, and nothing of it calls a language model', () => {
  const dist = readdirSync(new URL('../dist/', import.meta.url), { recursive: true }); assert.deepEqual(dist.filter(f => /studio|pipeline|page\.js|queue/.test(f)), []);
  for (const dir of ['../studio/', '../pipeline/reports/']) for (const f of readdirSync(new URL(dir, import.meta.url)).filter(f => /\.(m?js|html)$/.test(f))) { const text = readFileSync(new URL(dir + f, import.meta.url), 'utf8'); assert.doesNotMatch(text, /anthropic|openai|LanguageModel|api\.[a-z]+\.com/i, f); assert.deepEqual([...text.matchAll(/https?:\/\/[^\s'"`]+/g)].map(m => m[0]).filter(u => !/^http:\/\/(\$\{host\}|127\.0\.0\.1:\$)/.test(u)), [], f); }
});
