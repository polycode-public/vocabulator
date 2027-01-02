// Every state of the app that a check looks at. The pages come from the program, the lists from their register, the kinds of step from the build and the
// other pages from dist/. So a new one of them is looked at with no change here, and a new kind of step that nobody can answer yet fails the walk.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import * as C from '../app/core.js';
import { lists as written } from '../build/content.mjs';
import { MODES } from '../build/records.mjs';
import { answers, COURSE, dist, lists, unfold, view } from '../test/browser/helper.mjs';

/** A word among the tiles. The first word of a sentence stands there with no capital. */
const tile = w => new RegExp(`^${RegExp.escape(w)}$`, 'i');

const app = readFileSync(new URL('../app/app.js', import.meta.url), 'utf8');
/** The pages of the app, as app.js names them. A lesson has a walk of its own. */
export const VIEWS = app.match(/const views = \{([^}]+)\}/)[1].split(',').map(v => v.split(':')[0].trim()).filter(v => v !== 'lesson');
/** Each other page of the site. The stats page needs a server, so the test of that page brings its own. */
export const PAGES = readdirSync(dist, { recursive: true }).filter(f => f.endsWith('.html') && f !== 'index.html');
/** Each list, also one that is still a draft. */
export const LISTS = lists.map(l => l.id);
export const KINDS = [...MODES, 'passage'];

/** A device with some answers: right, almost right, wrong, and progress from a link. */
export const used = () => C.learnFrom(answers(['market-s2-build', 'ok'], ['market-s1-write', 'no', 'word'], ['market-s3-read', 'near', 'typo'], ['market-passage-passage', 'no', 'choice']), 'bbbbbbbb', { [`${COURSE}/late`]: lists.find(l => l.id === 'late').steps.map(() => 1) }, lists).log;

/** Which kind of step is on the screen. */
export const kindOf = page => page.evaluate(() => {
  const $ = s => document.querySelector(`.lesson ${s}`), home = JSON.stringify(document.querySelector('.lesson #ans')?.lang ?? '');
  return $('#pl') ? 'listen' : $('#self') ? 'speak' : $('#pool') ? 'build' : $('.opts') ? 'passage' : $('#ans') ? home.includes('en') ? 'read' : 'write' : null;
});
const sentences = written.flatMap(l => l.sents), plain = x => x.replace(/[¿?¡!.,]/g, ''), spoiled = x => x.replace(/(\p{L}{5,})/u, w => w.slice(0, 2) + w.slice(3));
/** The sentence of the step on the screen, in the language of the answer. A step to listen to says it. */
async function solution(page, kind) {
  const shown = kind === 'listen' ? (await page.locator('#pl').click(), (await page.evaluate(() => window.spoken)).at(-1).text) : await page.locator('.lesson .say').first().innerText();
  const s = sentences.find(s => Object.values(s.t).some(ps => C.canonical(ps) === shown));
  return C.canonical(s.t[kind === 'read' ? 'en' : 'nl']);
}

/** Gives one answer to the step on the screen, as a pointer does it. Returns what the mark says. */
export async function answer(page, kind, want, look = async () => {}) {
  const act = page.locator('.lesson');
  if (kind === 'speak') { await act.locator('#self').click(); await look('the answer shown'); await act.locator(want === 'no' ? '#n' : '#y').click(); }
  else {
    if (kind === 'build') for (const w of want === 'no' ? [/./] : plain(await solution(page, kind)).split(/\s+/).map(tile)) await act.locator('#pool button').getByText(w).first().click();
    else if (kind === 'passage') { const right = written.map(l => l.read.o.en[0]), all = await act.locator('.opts button').allInnerTexts(); await act.locator('.opts button').nth(all.findIndex(x => right.includes(x) === (want === 'ok'))).click(); }
    else { const x = await solution(page, kind); await act.locator('#ans').fill({ ok: x, near: spoiled(x), no: 'x' }[want]); }
    await look('answered');
    await act.locator('#ok').click();
  }
  await page.locator('.lesson .fb').waitFor();
  return page.locator('.lesson .fb').evaluate(e => ['ok', 'near', 'no'].find(c => e.classList.contains(c)));
}
export const next = async page => { await page.locator('#nx').click(); await page.locator('#nx').waitFor({ state: 'detached' }); await page.locator('.lesson #act, .lesson h1').first().waitFor(); };
export async function start(page, list = 'market') { await openList(page, list); await page.locator('#go').click(); await page.locator('.lesson #act').waitFor(); }

/** Goes on through the lessons until this kind of step is on the screen. */
export async function reach(page, kind) {
  const ids = [...LISTS];
  for (let i = 0; i < 60; i++) { if (await page.locator('.lesson h1').count() || !await page.locator('.lesson').count()) await start(page, ids.shift()); if (await kindOf(page) === kind) return; await page.locator('#sk').click(); await next(page); }
  assert.fail(`no step of the kind ${kind} came`);
}

/** Opens a list from the page Learn. A level and a part of the course that are closed open first. */
export async function openList(page, id) {
  await page.locator('#nav a').first().click();
  const book = page.locator(`.book[data-l=${id}]`), around = page.locator('#parts details', { has: book });
  await page.locator('.book').first().waitFor();
  if (!await book.count()) { const fold = await unfold(page), keys = await around.evaluateAll(all => all.map(d => d.dataset.p)); await fold(); for (const k of keys) { const d = page.locator(`#parts details[data-p="${k}"]`); if (!await d.evaluate(x => x.open)) await d.locator('> summary').click(); } }
  for (let i = 0, n = await around.count(); i < n; i++) if (!await around.nth(i).evaluate(d => d.open)) await around.nth(i).locator('> summary').click();
  await book.click();
  await page.locator('#go').waitFor();
}
/** Each of these lists, with the use of its words open. */
export async function shelves(page, look, ids) { for (const id of ids) { await openList(page, id); await page.locator('.use summary').click(); await look(`the list ${id}`); } }

/** Waits until the page has not been written for a second. Settings is written again when a message has gone, and a scan needs a page that stands still. */
const still = page => page.evaluate(() => new Promise(ok => { let end; const wait = () => { clearTimeout(end); end = setTimeout(() => { see.disconnect(); ok(); }, 1000); }, see = new MutationObserver(wait); see.observe(document.querySelector('main'), { childList: true, subtree: true }); wait(); }));

/** What a learner sends: a report with and without the answer, a request for a language, the list of them, and what became of them. */
export async function sendings(page, look) {
  await page.context().route('**/signal/re*', r => r.fulfill({ status: 204 }));
  await start(page); await answer(page, await kindOf(page), 'no');
  await page.locator('#rp').click(); await page.locator('#rt').waitFor(); await look('the form of a report');
  await page.locator('#rs').click(); await page.locator('#rb [role=status]').waitFor(); await look('a report that is sent');
  await view(page, 'more'); await page.locator('#ls2').selectOption('cy'); await page.locator('#lg2').waitFor(); await look('a request for a language');
  await page.locator('#lg2').click(); await page.locator('#bx .li').nth(1).waitFor();
  await page.waitForFunction(() => new Promise(ok => { const r = indexedDB.open('vocabulator'); r.onsuccess = () => { const q = r.result.transaction('kv').objectStore('kv').get('sent'); q.onsuccess = () => { r.result.close(); ok(q.result.length === 2 && q.result.every(e => e.state === 'sent')); }; }; }));
  await still(page); await look('the list of reports and requests');
  await page.evaluate(() => new Promise((ok, no) => { const r = indexedDB.open('vocabulator'); r.onerror = no; r.onsuccess = () => { const x = r.result.transaction('kv', 'readwrite'), kv = x.objectStore('kv'); kv.get('sent').onsuccess = e => kv.put(e.target.result.map((s, i) => i ? { ...s, state: 'failed' } : { ...s, state: 'sent', outcome: 'accept' }), 'sent'); x.oncomplete = () => { r.result.close(); ok(); }; }; }));
  await view(page, 'learn'); await page.locator('#news').waitFor(); await look('what became of a report');
}

/** Goes through the app and calls `look(name)` in each state. The device needs a Dutch voice and the log of used(). */
export async function walk(page, look) {
  for (const v of VIEWS) {
    await view(page, v);
    if (v === 'words') { await page.locator('.w').first().waitFor(); }
    if (v === 'quirks') await page.locator('[data-q]').first().waitFor();
    await look(v);
  }
  await openList(page, 'market');
  await page.locator('.learnt .tw').last().click();
  await page.locator('#sheet').waitFor();
  await look('a word with its definition');
  await page.locator('#sx').click();

  await view(page, 'share');
  await page.locator('#pa').fill(await C.snapshot(answers(['returns-s1-read', 'ok']), COURSE, lists));
  await page.locator('#ad').waitFor();
  await look('share, with a link to add');
  await page.locator('#pa').fill('x');
  await page.locator('#pv .fb.no').waitFor();
  await look('share, with a damaged link');
  await view(page, 'storage');
  await page.locator('#er').click();
  await look('storage, asked to erase');

  await view(page, 'quirks');
  await page.locator('[data-q]').first().click();
  await page.locator('#pp').waitFor();
  await look('a quirk');
  for (let i = 0; i < 2; i++) { // one question has answers to choose, and the other one a field
    await page.locator('#ps').evaluate((e, i) => { e.value = [19, 29][i]; e.dispatchEvent(new Event('input')); }, i);
    await page.locator('#pp').click();
    await page.locator('#qz #ok').waitFor({ timeout: 20000 });
    const choice = await page.locator('#qz .opts').count();
    await look(choice ? 'a quirk, a question with answers' : 'a quirk, a question with a field');
    if (choice) await page.locator('#qz .opts button').first().click(); else await page.locator('#qz #ans').fill('iets');
    await page.locator('#qz #ok').click();
    await page.locator('#qz #nx').waitFor();
    await look('a quirk, a mark');
    await page.locator('#qz #nx').click();
    await page.locator('#pp').click();
  }
}

/** Plays lessons until each kind of step has had each mark that it can have. Calls `look(name)` before and after each answer. */
export async function lessons(page, look) {
  // English with a slip is right, so a step to read has two marks.
  const seen = {}, all = { read: ['ok', 'no'], write: ['ok', 'near', 'no'], listen: ['ok', 'near', 'no'], speak: ['ok', 'no'], build: ['ok', 'no'], passage: ['ok', 'no'] };
  for (const k of KINDS) { assert.ok(all[k], `the walk has no answers for the kind "${k}" yet`); seen[k] = new Set(); }
  // Each lesson takes the next list, because a list that is done asks its hardest steps again and not each kind.
  const ids = [...LISTS]; let turn = 0; const on = () => start(page, ids[turn++ % ids.length]);
  await on();
  for (let i = 0; i < 90; i++) {
    if (await page.locator('.lesson h1').count()) { await look('the end of a lesson'); if (KINDS.every(k => all[k].every(r => seen[k].has(r)))) return; await on(); }
    const kind = await kindOf(page), fresh = !seen[kind].size, want = all[kind].find(r => !seen[kind].has(r));
    if (fresh) await look(`the step ${kind}`);
    if (!want) { await page.locator('#sk').click(); await page.locator('.lesson .fb').waitFor(); await next(page); continue; }
    const got = await answer(page, kind, want, async what => { if (fresh) await look(`the step ${kind}, ${what}`); });
    if (!seen[kind].has(got)) { seen[kind].add(got); await look(`the step ${kind}, marked ${got}`); }
    await next(page);
  }
  assert.fail(`not each mark came: ${JSON.stringify(Object.fromEntries(Object.entries(seen).map(([k, s]) => [k, [...s]])))}`);
}
