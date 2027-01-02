// Single steps of a lesson, as a learner meets them.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import * as C from '../../app/core.js';
import { COURSE, device, en, fullSite, lists, site } from './helper.mjs';

const now = site(), full = fullSite();
/** Opens a lesson with these steps alone, such as ['s3', 'build'], at the step `i`. */
async function lesson(t, s, list, q, { home = 'en', target = 'nl', i = 0, ...more } = {}) {
  const { page } = await device(t, s, more);
  await page.evaluate(l => new Promise((ok, no) => { const r = indexedDB.open('vocabulator'); r.onsuccess = () => { const x = r.result.transaction('kv', 'readwrite'); x.objectStore('kv').put(l, 'lesson'); x.oncomplete = () => { r.result.close(); ok(); }; x.onerror = no; }; r.onerror = no; }), { l: list, h: home, g: target, i, ok: 0, n: 0, t0: Date.now(), again: 3, q });
  await page.reload();
  await page.locator('#res').click().catch(() => {});
  await page.evaluate(() => { location.hash = 'lesson'; });
  await page.locator('.lesson #act').waitFor();
  return page;
}

test('the words to put in order have no empty one, also where a space stands before the question mark', async t => {
  const page = await lesson(t, now, 'market', [['s3', 'build']], { target: 'fr' }), tiles = await page.locator('#pool button').allInnerTexts();
  assert.ok(tiles.includes('Avez-vous'), tiles.join('|'));
  assert.deepEqual(tiles.filter(w => !w.trim()), []);
  for (const w of ['Avez-vous', 'un', 'sac']) await page.locator('#pool').getByRole('button', { name: w, exact: true }).click();
  await page.locator('#ok').click();
  await page.locator('.fb.ok h2').getByText(en('r_ok'), { exact: true }).waitFor();
});

test('the words to put in order never stand in the order of the sentence, at any place in a lesson', async t => {
  // Each of these two stood in order at some of the eight places.
  for (const [sid, words] of [['s3', 'Hallo ben jij Paul'], ['s6', 'Dit is mijn collega Hans']]) for (let i = 0; i < 8; i++) {
    const page = await lesson(t, full, 'hello', Array(8).fill([sid, 'build']), { i }), own = words.split(' '), tiles = (await page.locator('#pool button').allInnerTexts()).filter(w => own.includes(w));
    assert.deepEqual(tiles.toSorted(), own.toSorted()); assert.notEqual(tiles.join(' '), words, `${sid} at ${i + 1}`);
    await page.close();
  }
});

/** Gives the right answer to the exercise of `hello` on the page, and goes on. */
async function right(page) {
  const part = JSON.parse(readFileSync(join(full.folder, 'catalogue.json'), 'utf8')).hasPart.find(p => p.identifier === 'hello'), { files } = JSON.parse(readFileSync(join(full.folder, part.encoding.find(e => e.name === `items-${COURSE}-hello`).contentUrl), 'utf8'));
  const say = await page.locator('.say').first().innerText(), xml = Object.values(files).find(x => x.includes(`<p xml:lang="nl-NL">${say}</p>`) || x.includes(`<p xml:lang="en-GB">${say}</p>`)), best = xml?.match(/<qti-value>([^<]*)/)[1];
  if (await page.locator('.opts').count()) await page.locator('.opts').getByRole('button', { name: Object.values(files).find(x => x.includes('qti-choice')).match(/identifier="A">([^<]*)/)[1], exact: true }).click();
  else if (await page.locator('#self').count()) { await page.locator('#self').click(); await page.locator('#y').click(); }
  else if (await page.locator('#pool').count()) for (const w of best.replace(/[?!.,]/g, '').split(' ')) await page.locator('#pool').getByRole('button', { name: w, exact: true }).first().click();
  else await page.locator('#ans').fill(best);
  if (await page.locator('#ok').count()) await page.locator('#ok').click();
  await page.locator('.fb.ok').waitFor();
  await page.locator('#nx').click();
  await page.locator('#nx').waitFor({ state: 'detached' });
}

test('a finished list with many reviews gives a whole lesson of them, and its end leads to the rest', async t => {
  let log = []; for (const [i, s] of lists.find(l => l.id === 'hello').steps.entries()) log = C.append(log, '0a1b2c3d', C.answered({ item: `${COURSE}/hello-${s}/1`, res: 'ok', why: 'exact' }), Date.now() - 40 * 864e5 + i * 1000).log;
  const { page } = await device(t, full, { log });
  await page.locator('.nowl[data-l=hello]').click();
  assert.equal(await page.locator('#qn').innerText(), en('lesson_n', { n: 8 }));
  await page.locator('#go').click();
  for (const left of [20, 12, 4]) {
    for (let i = 1; i <= 8; i++) { await page.locator('#xn').getByText(en('ex_of', { a: i, b: 8 }), { exact: true }).waitFor(); await right(page); }
    await page.locator('.far').getByText(en('due', { n: left }), { exact: true }).waitFor();
    assert.equal(await page.locator('#a').innerText(), en('fin_on', { x: 'Hello' }));
    await page.locator('#a').click();
  }
  for (let i = 1; i <= 4; i++) { await page.locator('#xn').getByText(en('ex_of', { a: i, b: 4 }), { exact: true }).waitFor(); await right(page); }
  assert.equal(await page.locator('#a').innerText(), en('fin_next', { x: 'My family' }));
});
