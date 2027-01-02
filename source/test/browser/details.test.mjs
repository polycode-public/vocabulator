// Small things that a learner meets on each page.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as C from '../../app/core.js';
import { make, UI } from '../../app/strings.js';
import { answers, catalogue, COURSE, device, en, lists, site, view } from './helper.mjs';

const s = site();
const inList = async (page, id = 'market') => { await page.locator(`.book[data-l=${id}]`).click(); await page.locator('#go').click(); await page.locator('.lesson').waitFor(); };
/** Skips to the first step with this title. */
async function until(page, title) { for (let i = 0; i < 12; i++) { if (await page.locator('.lesson h2').first().innerText() === title) return; await page.locator('#sk').click(); await page.locator('#nx').click(); await page.locator('#nx').waitFor({ state: 'detached' }); } assert.fail(`no step "${title}"`); }

test('a step to listen to compares the answer with the sentence that was spoken', async t => {
  const { page } = await device(t, s, { voices: ['nl-NL'] });
  await inList(page);
  await until(page, en('q_listen'));
  await page.locator('#pl').click();
  const [{ text }] = await page.evaluate(() => window.spoken);
  assert.equal(text, 'Ik wil graag een kilo tomaten, alstublieft');
  // The lesson accepts "alsjeblieft" too, so this is one letter from another accepted sentence.
  await page.locator('#ans').fill('Ik wil grag een kilo tomaten, alsjeblieft');
  await page.locator('#ok').click();
  await page.locator('.fb').waitFor();
  assert.ok((await page.locator('.fb').innerText()).includes(`${en('answer')}: ${text}`), await page.locator('.fb').innerText());
});

test('another accepted sentence is still right in a step to listen to', async t => {
  const { page } = await device(t, s, { voices: ['nl-NL'] });
  await inList(page);
  await until(page, en('q_listen'));
  await page.locator('#ans').fill('Ik wil graag een kilo tomaten, alsjeblieft');
  await page.locator('#ok').click();
  await page.locator('.fb.ok').waitFor();
});

test('a voice of the country of the course goes before another voice of the language', async t => {
  for (const [voices, best] of [[['en-GB', 'nl-BE', 'nl-NL'], 'nl-NL'], [['nl_BE', 'nl_NL'], 'nl_NL'], [['en-GB', 'nl-BE'], 'nl-BE']]) {
    const { page } = await device(t, s, { voices });
    await inList(page);
    await until(page, en('q_listen'));
    await page.locator('#pl').click();
    assert.equal((await page.evaluate(() => window.spoken))[0].voice, best, voices.join());
  }
});

test('"Recent answers" shows the question of each answer, and the name of a list whose files are gone', async t => {
  const { page } = await device(t, s, { log: answers(['market-s1-read', 'ok'], ['market-s2-build', 'ok'], ['market-s2-listen', 'no', 'word'], ['market-passage-passage', 'no', 'choice'], ['groceries-s1-read', 'ok'], ['q-half-tien-1-watch', 'ok']) });
  await page.locator('.book[data-l=market]').click();
  await page.locator('#go').waitFor();
  await view(page, 'quirks');
  await page.locator('[data-q]').first().waitFor();
  await view(page, 'progress');
  const text = await page.locator('main section').last().innerText();
  for (const x of ['Write this in English: Hoeveel kost dit?', 'Put the Dutch words in order: I would like a kilo of tomatoes please', en('q_listen'), 'Read and answer: How much is a bag?', 'Groceries by text', 'When do you meet?']) assert.ok(text.includes(x), `${x}\n${text}`);
});

test('a new device shows words on Words, and asks for no more than one list', async t => {
  const { page, asked } = await device(t, s, { path: '#words' });
  await page.locator('.w').first().waitFor();
  assert.match(await page.locator('#wl').innerText(), /de naam/);
  const words = l => catalogue().hasPart.find(p => p.identifier === l).numberOfWords;
  assert.equal(await page.locator('#wl .w').count(), words('hello'));
  assert.deepEqual([...new Set(asked.filter(u => u.startsWith('packs/items-')).map(u => u.split('.')[0]))], [`packs/items-${COURSE}-hello`]);
  await page.locator('[data-w=family] summary').click();
  await page.locator('#wl .w').nth(words('hello') + words('family') - 1).waitFor();
});

test('no card on Learn and no button on Words shows a size', async t => {
  for (const g of UI) {
    const { page } = await device(t, s);
    await view(page, 'more');
    await page.locator('#su').selectOption(g);
    await page.getByRole('heading', { name: make(g)('settings'), exact: true }).waitFor();
    await view(page, 'learn');
    assert.doesNotMatch((await page.locator('.book').allInnerTexts()).join('\n'), /\d\s*[kM]B/);
    await view(page, 'words');
    await page.locator('.w').first().waitFor();
    assert.doesNotMatch(await page.locator('#wl').innerText(), /\d\s*[kM]B/);
  }
});

test('the counts that wait are in plain words that say what waits and when it goes', async t => {
  const { page, context } = await device(t, s);
  await view(page, 'quirks');
  await context.unroute('**/signal/count');
  await context.route('**/signal/count', r => r.fulfill({ status: 503 }));
  await Promise.all([page.waitForResponse('**/signal/count'), page.locator('[data-q]').first().click()]);
  await page.waitForFunction(() => new Promise(ok => { const r = indexedDB.open('vocabulator'); r.onsuccess = () => { const q = r.result.transaction('kv').objectStore('kv').get('tally'); q.onsuccess = () => { r.result.close(); ok(Object.keys(q.result.queue).length > 0); }; }; }));
  await view(page, 'more');
  await page.getByText(en('wait_t'), { exact: true }).waitFor();
  const text = await page.locator('main').innerText(), today = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
  assert.match(text, new RegExp(`${today}\\s+${en('ev_quirk', { n: 1 })}`));
  assert.doesNotMatch(text, /[{}]/);
});

test('"Something wrong?" says that it needs a connection, and is no link when there is none', async t => {
  const { page, context } = await device(t, s, { path: '#about' });
  assert.ok((await page.locator('#isw').innerText()).includes(en('is_note')));
  assert.match(en('is_note'), /needs a connection/);
  await context.setOffline(true);
  await page.getByText(en('is_off'), { exact: true }).waitFor();
  assert.equal(await page.locator('#isw a').count(), 0);
  await context.setOffline(false);
  await page.locator('#is').waitFor();
  assert.match(await page.locator('#is').getAttribute('href'), /^https:\/\/github\.com\//);
});

test('every tab is on the screen of a phone of 320 pixels and up, in each app language', async t => {
  const { page } = await device(t, s, { width: 320 });
  for (const g of UI) {
    await view(page, 'more');
    await page.locator('#su').selectOption(g);
    await page.getByRole('heading', { name: make(g)('settings'), exact: true }).waitFor();
    for (const width of [320, 360, 390, 480, 600, 768, 821, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      const tabs = await page.locator('#nav a').evaluateAll(as => as.map(a => { const r = a.getBoundingClientRect(); return [a.textContent, r.left, r.right, r.height, a.scrollWidth - a.clientWidth]; }));
      for (const [name, left, right, height, cut] of tabs) assert.ok(left >= 0 && right <= width && height >= 44 && cut <= 0, `${g} ${width}: ${name} ${left} to ${right}`);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, `${g} ${width}`);
    }
  }
});

test('"right" leaves skipped questions out, as "answers" does', async t => {
  const ok = Array.from({ length: 6 }, (_, i) => [`market-${lists[0].steps[i]}`, 'ok']), no = [['market-s3-write', 'no', 'word'], ['market-s2-read', 'no', 'word']], skipped = Array.from({ length: 3 }, (_, i) => [`market-${lists[0].steps[9 + i]}`, 'no', 'empty']);
  const { page } = await device(t, s, { log: answers(...ok, ...no, ...skipped), path: '#progress' });
  assert.match(await page.locator('.nums').innerText(), /^8\s+answers\s+75%\s+right/);
});

test('after a link, Progress shows no percentage until this device has an answer of its own, and says what stays behind', async t => {
  const link = await C.snapshot(answers(['market-s1-read', 'ok'], ['market-s2-build', 'ok']), COURSE, lists), { page } = await device(t, s, { path: `#${link}` });
  await page.locator('#ad').click();
  await page.locator('.toast').waitFor();
  await view(page, 'progress');
  assert.doesNotMatch(await page.locator('.nums').innerText(), /%/);
  await page.getByText(en('pr_moved'), { exact: true }).waitFor();
  assert.equal(await page.locator('.day').count(), 0);
  assert.equal(await page.getByText(en('recent'), { exact: true }).count(), 0);
  await view(page, 'learn');
  await inList(page);
  await until(page, en('q_write', { t: en('nl') }));
  await page.locator('#ans').fill('Hoeveel kost dit?');
  await page.locator('#ok').click();
  await page.locator('.fb').waitFor();
  await view(page, 'progress');
  assert.match(await page.locator('.nums').innerText(), /%/);
  await page.locator('.day').waitFor();
});

test('a first visit asks for no file of levels, in the full course and in a short one, and each list stands under its level', async t => {
  const { page, asked } = await device(t, s), levels = () => asked.filter(u => u.startsWith('packs/levels'));
  await page.waitForTimeout(500);
  assert.deepEqual(levels(), []);
  await page.evaluate(() => new Promise((ok, no) => { const r = indexedDB.open('vocabulator'); r.onerror = no; r.onsuccess = () => { const x = r.result.transaction('kv', 'readwrite'), kv = x.objectStore('kv'), q = kv.get('settings'); q.onsuccess = () => kv.put({ ...q.result, home: 'es', target: 'nl' }, 'settings'); x.oncomplete = () => { r.result.close(); ok(); }; }; }));
  await page.reload();
  await page.locator('.book[data-l=late]').waitFor();
  assert.deepEqual(await page.locator('section:has(> .lv):has([data-l=late]) h2').allInnerTexts(), ['A2']);
  await page.waitForTimeout(500);
  assert.deepEqual(levels(), []);
});
