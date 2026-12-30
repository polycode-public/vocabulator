// The first visit on a phone: from the address to the end of a lesson, the page about the preview, and the link for a wrong question.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright';
import { make as language, UI } from '../../app/strings.js';
import { PASSAGE, WRITTEN } from '../../smoke/answers.mjs';
import { serve } from '../../smoke/server.mjs';

const dist = new URL('../../dist', import.meta.url).pathname, en = language('en'), ANSWER = 'my own words 4711';
const form = readFileSync(new URL('../../../.github/ISSUE_TEMPLATE/wrong-question.yml', import.meta.url), 'utf8'), fields = [...form.matchAll(/^ {4}id: (\w+)$/gm)].map(m => m[1]);
let server, browser;
before(async () => { [server, browser] = await Promise.all([serve(dist), chromium.launch()]); });
after(async () => { await browser?.close(); await server?.close(); });

async function visit(t, path = '', { privacy = true, init } = {}) {
  const context = await browser.newContext({ locale: 'en-GB', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }), page = await context.newPage(), errors = [];
  t.after(() => context.close());
  page.setDefaultTimeout(10000);
  page.on('pageerror', e => errors.push(e.message));
  await context.route(u => !u.href.startsWith(server.url), r => r.abort());
  if (privacy) await context.addInitScript(() => Object.defineProperty(Navigator.prototype, 'globalPrivacyControl', { get: () => true }));
  // A device with a Dutch voice gets steps to listen to, which have no text to answer. So the steps are the same on each machine.
  await context.addInitScript(() => { SpeechSynthesis.prototype.getVoices = () => []; });
  if (init) await context.addInitScript(init);
  await page.goto(server.url + path);
  await page.locator('main h1').waitFor();
  return { page, errors };
}
const button = (page, name) => page.locator('main').getByRole('button', { name, exact: true });
const heading = (page, name) => page.getByRole('heading', { name, exact: true });

/** Gives the step on the screen the right answer, or the wrong one. */
async function answer(page, wrong = false) {
  const title = await page.locator('.lesson h2').first().innerText();
  if (title === en('q_passage')) await button(page, wrong ? 'It is free' : PASSAGE).click();
  else {
    const right = WRITTEN[await page.locator('.say').innerText()];
    if (title === en('q_speak')) { await button(page, en('reveal')).click(); return button(page, wrong ? en('missedit') : en('gotit')).click(); }
    if (title === en('q_build', { t: en('nl') })) for (const word of (wrong ? 'kost' : right).replace(/[?.,!]/g, '').split(' ')) await page.locator('#pool').getByRole('button', { name: word, exact: true }).first().click();
    else await page.locator('#ans').fill(wrong ? ANSWER : right);
  }
  await button(page, en('check')).click();
}
const next = async page => { const b = page.locator('#nx'); await b.click(); await b.waitFor({ state: 'detached' }); };

/** Answers each step rightly until the lesson ends, and gives the number of steps. */
async function lesson(page) {
  for (let i = 0; i < 20; i++) {
    if (await heading(page, en('donehead')).count()) return i;
    await answer(page);
    await page.locator('.fb.ok').waitFor();
    assert.equal(await page.locator('#is').count(), 0, 'a right answer has no link');
    await next(page);
    await page.locator('.lesson h1, .lesson .bar').first().waitFor();
  }
  assert.fail('the lesson does not end');
}
const main = page => page.locator('main .btn.go');

test('on a phone a new visitor goes from the address through the first lesson, the second and into the next list with no dead end', async t => {
  const { page, errors } = await visit(t), first = page.locator('.book').first(), box = await first.boundingBox();
  assert.ok(box.y + box.height <= 844, `the first list ends at ${box.y + box.height}`);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  const tabs = await page.locator('#nav a').last().boundingBox();
  // The width depends on the font, and this browser has not loaded the web font. A tab that shows in part tells that the row moves.
  assert.ok(tabs.x < 390 - tabs.width / 2, `the last tab starts at ${tabs.x}`);
  await first.click();
  await button(page, en('start')).click();
  await page.locator('.lesson .bar').waitFor();
  assert.equal(await lesson(page), 8);
  assert.equal(await main(page).innerText(), en('fin_on', { x: 'At the market' }));
  assert.match(await page.locator('main').innerText(), /At the market: 8 of 12 steps/);
  await main(page).click();
  await page.locator('.lesson .bar').waitFor();
  assert.equal(await lesson(page), 4);
  assert.match(await page.locator('main').innerText(), /At the market: All 12 steps done/);
  assert.equal(await main(page).innerText(), en('fin_next', { x: 'Groceries by text' }));
  await main(page).click();
  await page.locator('.learnt').waitFor();
  assert.match(await page.locator('main').innerText(), /Groceries by text/);
  await button(page, en('start')).click();
  await page.locator('.lesson .bar').waitFor();
  assert.deepEqual(errors, []);
});

test('the quieter button at the end of a lesson goes back to the lists, and a finished course has that button alone', async t => {
  const { page, errors } = await visit(t);
  await page.locator('[data-l=market]').click();
  await button(page, en('start')).click();
  await page.locator('.lesson .bar').waitFor();
  await lesson(page);
  assert.equal(await page.locator('main .btn:not(.go)').innerText(), en('fin_lists'));
  await button(page, en('fin_lists')).click();
  await page.locator('.shelf').first().waitFor();
  // Every step of the other lists counts as done, and the last four steps of this one are left.
  await page.evaluate(async () => {
    const C = await import('./core.js'), cat = await (await fetch('catalogue.json')).json(), db = await new Promise(ok => { const r = indexedDB.open('vocabulator'); r.onsuccess = () => ok(r.result); });
    let log = [];
    for (const { identifier, steps } of cat.hasPart.filter(l => l.identifier !== 'market')) for (const step of steps) log = C.append(log, 'zzzzzz', C.answered({ item: `en-GB-nl-NL/${identifier}-${step}/1`.replace('passage-passage', 'passage'), res: 'ok', why: 'exact', ms: 1000 })).log;
    const store = db.transaction('log', 'readwrite'); for (const e of log) store.objectStore('log').put(e, e.id); await new Promise(ok => { store.oncomplete = ok; }); db.close();
  });
  await page.reload();
  await page.locator('[data-l=market]').click();
  await button(page, en('start')).click();
  await page.locator('.lesson .bar').waitFor();
  while (!await heading(page, en('donehead')).count()) { await answer(page); await page.locator('.fb').waitFor(); await next(page); await page.locator('.lesson h1, .lesson .bar').first().waitFor(); }
  assert.equal(await page.locator('main .btn').count(), 1);
  assert.equal(await main(page).innerText(), en('fin_lists'));
  await main(page).click();
  await page.locator('.shelf').first().waitFor();
  assert.deepEqual(errors, []);
});

test('a list shows its words, their English and the start on the first screen of a phone, and the use of the words behind a line', async t => {
  const { page } = await visit(t);
  assert.equal(await page.locator('.lv').first().innerText().then(x => x.replace(/\s+/g, ' ')), `A1 ${en('lv_A1')}`);
  const lists = await page.locator('.book').evaluateAll(books => books.map(b => b.dataset.l));
  assert.equal(lists.length, 6);
  for (const id of lists) {
    await page.locator(`[data-l=${id}]`).click();
    const start = button(page, en('start')), box = await start.boundingBox(), rows = page.locator('.learnt div'), last = await rows.last().boundingBox();
    assert.equal(await rows.count(), 6);
    assert.ok(last.y + last.height <= box.y, `${id}: the start is under the words`);
    assert.ok(box.y + box.height <= 844, `${id}: the start ends at ${box.y + box.height}`);
    assert.equal(await page.locator('.w').first().isVisible(), false);
    await button(page, en('back')).click();
    await page.locator('.shelf').first().waitFor();
  }
  await page.locator('[data-l=market]').click();
  assert.match(await page.locator('.learnt').innerText(), /de prijs\s+the price/);
  assert.doesNotMatch(await page.locator('main').innerText(), /textbook/);
  await page.getByText(en('usehead'), { exact: true }).click();
  await page.locator('.w').first().waitFor();
  assert.match(await page.locator('main').innerText(), /textbook/);
});

test('"Explain my mistake" shows only when the device has a model, and then it explains', async t => {
  const model = await visit(t, '', { init: () => { window.LanguageModel = { availability: async () => 'available', create: async () => ({ prompt: async () => 'The model explains.', destroy() {} }) }; } }), none = await visit(t);
  for (const [{ page, errors }, shown] of [[model, 1], [none, 0]]) {
    await page.locator('[data-l=market]').click();
    await button(page, en('start')).click();
    await answer(page, true);
    await page.locator('.fb.no .tip').first().waitFor();
    assert.equal(await page.locator('#ex').count(), shown);
    if (shown) { await page.locator('#ex').click(); await page.getByText('The model explains.').waitFor(); }
    assert.deepEqual(errors, []);
  }
});

test('the settings page asks for no language, and the requests that a device kept are gone', async t => {
  const { page, errors } = await visit(t), kv = f => page.evaluate(f => new Promise(ok => { const r = indexedDB.open('vocabulator'); r.onsuccess = () => { const s = r.result.transaction('kv', 'readwrite').objectStore('kv'), q = f === 'put' ? s.put([{ kind: 'language-request', learn: 'x', from: 'y' }], 'outbox') : s.get('outbox'); q.onsuccess = () => { r.result.close(); ok(q.result ?? null); }; }; }), f);
  await kv('put');
  assert.notEqual(await kv('get'), null);
  await page.reload();
  await page.locator('.book').first().waitFor();
  assert.equal(await kv('get'), null);
  await page.goto(`${server.url}#more`);
  await heading(page, en('settings')).waitFor();
  assert.equal(await page.locator('main input[type=text]').count(), 0);
  assert.doesNotMatch(await page.locator('main').innerText(), /another language|language-request/i);
  assert.deepEqual(errors, []);
});

test('the page about the preview opens from the learn page and from Settings, and goes back to where it came from', async t => {
  const { page, errors } = await visit(t);
  await page.getByRole('link', { name: en('ab_link'), exact: true }).click();
  await heading(page, en('ab_h')).waitFor();
  await button(page, en('back')).click();
  await page.locator('.book').first().waitFor();
  await page.locator('#cog').click();
  await page.getByRole('link', { name: en('ab_h'), exact: true }).click();
  await heading(page, en('ab_h')).waitFor();
  await button(page, en('back')).click();
  await heading(page, en('settings')).waitFor();
  assert.deepEqual(errors, []);
});

test('the page about the preview has at most 150 words, says who makes it, and holds the switch of the count', async t => {
  const { page, errors } = await visit(t, '#about', { privacy: false }), text = await page.locator('main').innerText(), words = text.split(/\s+/).filter(Boolean).length;
  assert.ok(words <= 150, `${words} words`);
  assert.equal(await page.locator('main').getByRole('link', { name: 'Polycode Limited' }).getAttribute('href'), 'https://polycode.co.uk/');
  assert.equal(await page.getByRole('link', { name: en('licences') }).getAttribute('href'), 'LICENSES.html');
  for (const k of ['ab_free', 'ab_ai', 'ab_dev', 'ct_t', 'is_note']) assert.ok(text.includes(en(k, { t: en('nl') })), k);
  await page.locator('#ck').uncheck();
  await page.waitForFunction(() => document.querySelector('#ck')?.checked === false);
  await heading(page, en('ab_h')).waitFor();
  await page.goto(`${server.url}#more`);
  await heading(page, en('settings')).waitFor();
  assert.equal(await page.locator('#ck').isChecked(), false);
  assert.deepEqual(errors, []);
});

test('the page about the preview fits a phone in every app language', async t => {
  const { page } = await visit(t);
  for (const g of UI) {
    await page.goto(`${server.url}#more`);
    await page.locator('#su').selectOption(g);
    await heading(page, language(g)('settings')).waitFor();
    await page.goto(`${server.url}#about`);
    await heading(page, language(g)('ab_h')).waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390, g);
  }
});

test('the link after a wrong answer fills in the question, the list and the course, and never what the learner wrote', async t => {
  const { page, errors } = await visit(t);
  await page.locator('[data-l=market]').click();
  await button(page, en('start')).click();
  const seen = [];
  for (let i = 0; i < 8; i++) {
    const task = await page.locator('.lesson h2').first().innerText(), prompt = task === en('q_passage') ? await page.locator('.lesson h3').innerText() : await page.locator('.say').innerText();
    await answer(page, true);
    await page.locator('.fb.no').waitFor();
    assert.ok((await page.locator('.fb').innerText()).includes(en('is_note')));
    const link = page.locator('#is'), url = new URL(await link.getAttribute('href')), q = Object.fromEntries(url.searchParams);
    assert.equal(url.origin + url.pathname, 'https://github.com/polycode-public/vocabulator/issues/new');
    assert.deepEqual([await link.getAttribute('target'), await link.getAttribute('rel')], ['_blank', 'noopener']);
    // The whole address is known, so nothing else can be in it.
    assert.deepEqual({ ...q, title: q.title.replace(/(s\d|passage), \w+$/, '') }, { template: 'wrong-question.yml', title: 'Wrong question: market, ', question: `${task}: ${prompt}`, list: 'At the market (market)', course: 'Dutch from English (en-GB-nl-NL)' });
    for (const k of Object.keys(q)) if (!['template', 'title'].includes(k)) assert.ok(fields.includes(k), `the form has a field ${k}`);
    for (const word of [ANSWER, '4711', 'It is free']) assert.ok(!decodeURIComponent(url.search.replaceAll('+', ' ')).includes(word), word);
    seen.push(task);
    await next(page);
  }
  assert.equal(new Set(seen).size, 5, 'each kind of step was tried');
  assert.deepEqual(errors, []);
});

test('the link on the page about the preview names the course alone', async t => {
  const { page } = await visit(t, '#about');
  assert.deepEqual(Object.fromEntries(new URL(await page.locator('#is').getAttribute('href')).searchParams), { template: 'wrong-question.yml', course: 'Dutch from English (en-GB-nl-NL)' });
});

test('the issue form sets its label and asks for no name and no mail address', () => {
  assert.match(form, /^labels: \["question"\]$/m);
  assert.deepEqual(fields, ['question', 'list', 'course', 'wrong', 'better']);
  assert.deepEqual([...form.matchAll(/^ {6}label: (.+)$/gm)].map(m => m[1]), ['The question', 'The list', 'The course', 'What is wrong?', 'A better answer']);
});
