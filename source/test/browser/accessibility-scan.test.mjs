// Every page and every state of a lesson through axe-core, in English and in a pretended language that runs from the right.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { ready, scan, SCREENS } from '../../accessibility/axe.mjs';
import { lessons, LISTS, PAGES, sendings, shelves, used, walk } from '../../accessibility/walk.mjs';
import { read } from '../../text/files.mjs';
import { pseudo } from '../../text/pseudo.mjs';
import { device, fullSite } from './helper.mjs';

const s = fullSite(), right = pseudo(read('en'));
const open = (t, language, more = {}) => device(t, s, { voices: ['nl-NL'], log: used(), ...more, context: { serviceWorkers: 'block' }, setup: async c => { await ready(c); if (language === 'rtl') await c.route('**/text/en.json', r => r.fulfill({ json: right })); } });
/** Collects every fault of a walk, so that one run shows them all. */
function collect(page) {
  const found = new Map(), states = new Set();
  return { found, states, look: async where => { states.add(where); for (const f of await scan(page)) found.set(f, [...found.get(f) ?? [], where]); } };
}
const say = found => [...found].map(([f, where]) => `${f}\n    in: ${[...new Set(where)].slice(0, 4).join('; ')}${where.length > 4 ? ` and ${where.length - 4} more` : ''}`);

// Each test has a browser page that works all the time, so more of them at once would wait for each other until a click has no time left.
describe('axe-core finds nothing', { concurrency: 4 }, () => {
  for (const language of ['en', 'rtl']) {
    test(`${language}: each page of the app, with its states`, async t => {
      const { page } = await open(t, language), c = collect(page);
      await walk(page, c.look);
      assert.deepEqual(say(c.found), []);
    });
    test(`${language}: what a learner sends, and what became of it`, async t => {
      const { page } = await open(t, language), c = collect(page);
      await sendings(page, c.look);
      assert.deepEqual(say(c.found), []);
    });
    // The lists differ in their words, and the direction of the page changes none of them. So one list of each seven is enough from right to left.
    const some = language === 'en' ? LISTS : LISTS.filter((_, i) => i % 7 === 0);
    for (let i = 0; i < some.length; i += 9) test(`${language}: the lists ${i + 1} to ${Math.min(i + 9, some.length)}${some === LISTS ? '' : ' of the chosen ones'}`, async t => {
      const { page } = await open(t, language), c = collect(page);
      await shelves(page, c.look, some.slice(i, i + 9));
      assert.deepEqual(say(c.found), []);
    });
    test(`${language}: each kind of step, before and after an answer, with each mark`, async t => {
      const { page } = await open(t, language), c = collect(page);
      await lessons(page, c.look);
      assert.deepEqual(say(c.found), []);
    });
  }
  test('each other page of the site', async t => {
    const { page } = await open(t, 'en'), c = collect(page);
    for (const f of PAGES) { await page.goto(s.url + f); await page.locator('h1').waitFor(); await c.look(f); }
    assert.deepEqual(say(c.found), []);
  });
});

test('the scan finds a planted fault, also one that axe has off by itself', async t => {
  const { page } = await open(t, 'en');
  assert.deepEqual(await scan(page, SCREENS.slice(0, 1)), []);
  for (const [html, rule] of [['<img src="favicon.svg">', /^image-alt/], ['<p style="color:#bbb;background:#fff">pale</p>', /^color-contrast/], ['<button style="width:14px;height:14px;padding:0;border:0">a</button><button style="width:14px;height:14px;padding:0;border:0">b</button>', /^target-size/]]) {
    await page.evaluate(h => { const d = document.createElement('div'); d.id = 'planted'; d.innerHTML = h; document.querySelector('main').append(d); }, html);
    assert.ok((await scan(page, SCREENS.slice(0, 1))).some(f => rule.test(f)), String(rule));
    await page.evaluate(() => document.querySelector('#planted').remove());
  }
});
