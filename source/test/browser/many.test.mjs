// A course of 104 lists in two levels: Learn, Words and Storage stay easy to use, and Learn stays fast.
import assert from 'node:assert/strict';
import { readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import * as C from '../../app/core.js';
import { make, UI } from '../../app/strings.js';
import { bigSite, COURSE, device, en, layoutFaults, view } from './helper.mjs';
import { COUNT, manyLists } from './many.mjs';

let data; const big = bigSite(() => data = manyLists());
after(() => rmSync(data, { recursive: true, force: true }));
const catalogue = () => JSON.parse(readFileSync(join(big.folder, 'catalogue.json'), 'utf8')), course = () => catalogue().hasPart.filter(p => p.isPartOf);
/** The learner has done the first lists, all of them some days ago. */
const finished = (lists, ago = 30) => { let log = []; const from = Date.now() - ago * 864e5; for (const p of lists) for (const s of p.steps) log = [...log, C.append(log.slice(-1), '0a1b2c3d', C.answered({ item: `${COURSE}/${p.identifier}-${s}/1`, res: 'ok', why: 'exact' }), from + log.length * 1000).event]; return log; };
const ids = (page, css) => page.locator(css).evaluateAll(all => all.map(b => b.dataset.l)), open = page => page.locator('#parts details[open]').evaluateAll(all => all.map(d => d.dataset.p));
const due = lists => lists.reduce((a, p) => a + p.steps.length, 0), kept = page => page.evaluate(async () => (await (await caches.open('vocabulator-packs')).keys()).map(r => r.url.replace(/.*\/packs\//, '')));
/** Puts files on the device as a download does. */
const fetched = (page, parts) => page.evaluate(async urls => { const c = await caches.open('vocabulator-packs'); for (const u of urls) await c.put(new URL(u, document.baseURI), await fetch(u)); }, parts.flatMap(p => p.encoding.filter(e => e.contentUrl.startsWith('packs/')).filter(e => !e.about || (e.inLanguage === 'en-GB' && e.about.alternateName === 'nl-NL')).map(e => e.contentUrl)));

test('Learn opens at the level and the part of the next list, and the rest is closed', async t => {
  const all = course(), { page } = await device(t, big, { log: finished(all.slice(0, 50), 1) });
  assert.equal(all.length, COUNT);
  await page.locator('.level').nth(1).waitFor();
  assert.equal((await ids(page, '.nowl')).at(-1), all[50].identifier, 'the next list stands on top');
  assert.deepEqual(await page.locator('.level > summary h2').allInnerTexts(), ['A1', 'A2']);
  assert.match(await page.locator('.level .cnt').first().innerText(), /^28 of 28 lists done/);
  assert.deepEqual(await open(page), ['A2', all[49].identifier], 'the level, and the part that holds the next list');
  assert.deepEqual(await ids(page, '#parts .book'), all.map(p => p.identifier), 'each list stands there one time, in the order of the course');
  for (const n of await page.locator('.part').evaluateAll(all => all.map(d => d.querySelectorAll('.book').length))) assert.ok(n >= 1 && n <= 7);
  await page.locator('.level > summary').first().click();
  await page.locator('.level .part summary').nth(2).click();
  const list = page.locator(`.book[data-l=${all[14].identifier}]`);
  await list.click();
  await page.locator('#bk').click();
  await list.waitFor();
});

test('a new learner sees the first list at once, and the levels when their file is here', async t => {
  const { page } = await device(t, big);
  assert.deepEqual(await ids(page, '.nowl'), ['hello']);
  await page.locator('.level').nth(1).waitFor();
  assert.deepEqual(await open(page), ['A1', 'hello']);
});

test('Learn draws in under 200 ms on a slow phone, for a learner who has finished 50 of 104 lists', async t => {
  const { page, context } = await device(t, big, { log: finished(course().slice(0, 50)) }), cdp = await context.newCDPSession(page);
  await page.locator('.level').nth(1).waitFor();
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const times = [];
  for (let i = 0; i < 5; i++) {
    await view(page, 'about');
    times.push(await page.evaluate(() => new Promise(ok => { const t0 = performance.now(), see = new MutationObserver(() => { if (document.querySelector('#parts')) { see.disconnect(); document.body.getBoundingClientRect(); ok(performance.now() - t0); } }); see.observe(document.querySelector('#main'), { childList: true }); location.hash = 'learn'; })));
  }
  times.sort((a, b) => a - b);
  t.diagnostic(`${times.map(Math.round).join(', ')} ms`);
  assert.ok(times[2] < 200, `${times.map(Math.round)} ms`);
});

test('a learner who has finished everything sees how many reviews wait in all, and when none waits, the day of the next', async t => {
  const lists = catalogue().hasPart, some = await device(t, big, { log: finished(lists, 60) });
  await some.page.locator('#every').getByText(en('alldone'), { exact: true }).waitFor();
  assert.equal(await some.page.locator('#wait').innerText(), en('due_all', { n: due(lists) }));
  const none = await device(t, big, { log: finished(lists, 0.01) });
  await none.page.locator('#every').waitFor();
  assert.match(await none.page.locator('#wait').innerText(), /^Next review (tomorrow|in \d+ days)\.$/);
  const two = await device(t, big, { log: finished(lists.slice(6, 8), 60) });
  assert.equal(await two.page.locator('#wait').innerText(), en('due_all', { n: 56 }), 'also in the middle of the course, when more than one list has some');
  assert.equal(await two.page.locator('#every').count(), 0);
});

test('Words finds a word by typing it, in both languages, with no accents, and says which lists are not here', async t => {
  const all = course(), { page } = await device(t, big);
  await fetched(page, [...all.slice(0, 12), all.at(-1), { encoding: catalogue().encoding.filter(e => e.name.startsWith('definitions')) }]);
  await page.reload();
  await view(page, 'words');
  const count = async n => { await page.locator('#wn').getByText(en('wd_hits', { n })).waitFor(); return page.locator('.hit').evaluateAll(all => all.map(x => [...x.children].map(c => c.innerText))); };
  await page.locator('#fw').fill('tomorrow');
  assert.deepEqual((await count(1)).map(x => x.slice(0, 2)), [['morgen', 'tomorrow']]);
  await page.locator('#fw').fill('CAFE');
  const cafe = await page.locator('.hit').filter({ hasText: 'café' }).first(); await cafe.waitFor();
  await page.locator('#fw').fill(`table ${all.at(-1).position}-`);
  await count(all.at(-1).numberOfWords);
  assert.equal(await page.locator('#wa').innerText(), en('wd_away', { n: catalogue().hasPart.length - 13 }));
  await page.locator('#fw').fill('qqq');
  await count(0);
  await page.locator('#fw').fill('morgen');
  await page.locator('.hit').first().waitFor();
  assert.equal(await page.locator('.hit b').first().innerText(), 'morgen', 'the word itself goes before longer ones');
  await page.locator('.hit [data-o]').first().click();
  await page.locator('#go').waitFor();
  await view(page, 'words');
  assert.equal(await page.locator('#fw').inputValue(), 'morgen');
  await page.locator('#fw').fill('');
  await page.locator('#wl .wl').nth(COUNT).waitFor();
  assert.equal(await page.locator('#wl .wl[open]').count(), 1);
});

test('Storage removes a level, a part or a list, and keeps the rest and the progress', async t => {
  const all = course(), at = [0, 1, 7, 28, 29, 30, 36, 40], { page } = await device(t, big, { log: finished(all.slice(0, 2)) });
  await fetched(page, [...at.map(i => all[i]), ...catalogue().hasPart.slice(0, 2)]);
  await page.reload();
  await view(page, 'storage');
  const lists = async () => { const files = await kept(page); return [...new Set(files.filter(f => f.startsWith('items-')).map(f => f.split('.')[0].split('-').pop()))].sort(); }, name = i => all[i].identifier, left = (...is) => [...is.map(name), 'groceries', 'market'].sort();
  assert.deepEqual(await page.locator('#kept > details > summary b').allInnerTexts(), ['A1', 'A2', en('short_h')], 'the short lists come after the course');
  assert.match(await page.locator('[data-s="A1"] > summary .cnt').innerText(), /^3 lists, /);
  await page.locator('[data-s="A2"] > summary').click();
  await page.locator('[data-s="A2.1"] > summary').click();
  await page.locator(`[data-d=${name(28)}]`).click();
  await page.locator(`[data-d=${name(28)}]`).waitFor({ state: 'detached' });
  assert.deepEqual(await lists(), left(0, 1, 7, 29, 30, 36, 40));
  await page.locator('[data-set="A2.1"]').click();
  await page.locator('[data-s="A2.1"]').waitFor({ state: 'detached' });
  assert.deepEqual(await lists(), left(0, 1, 7, 36, 40));
  // Few lists are left, so they stand in one row, and the short ones come last.
  const rows = await page.locator('#kept [data-d]').evaluateAll(all => all.map(b => b.dataset.d));
  assert.deepEqual(rows, [name(0), name(1), name(7), name(36), name(40), 'market', 'groceries']);
  await fetched(page, [all[2], all[3]]);
  await page.reload();
  await page.locator('[data-s="A1"] > summary').click();
  await page.locator('[data-s="A1"] > .in > .row [data-set]').click();
  await page.locator('[data-s="A1"]').waitFor({ state: 'detached' });
  assert.deepEqual(await lists(), left(36, 40));
  await view(page, 'learn');
  await page.locator('.nowl[data-l=hello]').waitFor();
});

for (const ui of UI) test(`${ui}: Learn, Words and Storage of a long course fit on a phone`, async t => {
  const all = course(), { page } = await device(t, big, { width: 320, height: 640, log: finished(all.slice(0, 3)) }), look = async what => assert.deepEqual(await layoutFaults(page), [], what), words = make(ui);
  await fetched(page, all.slice(0, 10));
  await view(page, 'more');
  await page.locator('#su').selectOption(ui);
  await page.locator('h1').getByText(words('settings'), { exact: true }).waitFor();
  await view(page, 'learn');
  await page.locator('.level').nth(1).waitFor();
  await look('learn');
  await view(page, 'words');
  await page.reload();
  await page.locator('#fw').fill('ma');
  await page.locator('.hit').first().waitFor();
  await look('words');
  await view(page, 'storage');
  for (const d of ['A1', 'A1.1']) await page.locator(`[data-s="${d}"] > summary`).click();
  await look('storage');
});
