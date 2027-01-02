// The quirks as pages of their own: each one opens, its episode plays, its button opens the lesson, and it opens again with no connection.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ready, scan } from '../../accessibility/axe.mjs';
import { languageFaults } from '../../accessibility/looks.mjs';
import { canonical } from '../../app/core.js';
import { lists } from '../../build/content.mjs';
import { posts } from '../../build/posts.mjs';
import { device, en, site, view } from './helper.mjs';

const s = site(), file = p => `quirks/${p.page}.html`;
const kept = page => page.evaluate(async () => { await navigator.serviceWorker.ready; });

for (const p of posts) test(`${p.page}: the page, its sources and its lesson open, and the page again with no connection`, { timeout: 60000 }, async t => {
  const { context, page } = await device(t, s, { path: file(p) });
  assert.equal(await page.locator('h1').innerText(), p.title);
  for (const x of p.sources) assert.ok(await page.locator(`.src a[href="${x.url}"]`).isVisible(), x.url);
  await kept(page);
  await page.getByRole('link', { name: /^Open the lesson/ }).click();
  await page.getByRole('heading', { name: lists.find(l => l.id === p.list).title.nl, exact: true }).waitFor();
  await context.setOffline(true);
  await page.goto(s.url + file(p)); await page.locator('#pp').waitFor();
  assert.equal(await page.locator('h1').innerText(), p.title);
  assert.match(await page.evaluate(() => getComputedStyle(document.querySelector('h1')).fontFamily), /Gabarito/);
});

test('an episode plays, stops for each question, marks the answers and says so', { timeout: 60000 }, async t => {
  const p = posts.find(p => p.id === 'half-tien'), { page } = await device(t, s, { path: file(p), init: () => { const now = performance.now.bind(performance); performance.now = () => now() * 12; } }), box = page.locator('#qz');
  await page.locator('#pp').click();
  await box.getByRole('button', { name: p.cues[0].options[0] }).click(); await box.getByRole('button', { name: 'Check' }).click(); await box.getByRole('heading', { name: 'Right', exact: true }).waitFor(); await box.getByRole('button', { name: 'Continue' }).click();
  await box.getByRole('button', { name: p.cues[1].options[1] }).click(); await box.getByRole('button', { name: 'Check' }).click(); await box.getByRole('heading', { name: 'Not yet' }).waitFor(); assert.match(await box.innerText(), new RegExp(p.cues[1].options[0])); await box.getByRole('button', { name: 'Continue' }).click();
  await box.locator('textarea').fill(canonical(p.cues[2].accept)); await box.getByRole('button', { name: 'Check' }).click(); await box.getByRole('heading', { name: 'Right', exact: true }).waitFor(); await box.getByRole('button', { name: 'Continue' }).click();
  await page.waitForFunction(end => document.querySelector('#pt').textContent === end, `0:${p.seconds}`); await page.getByRole('button', { name: 'Play' }).waitFor();
});

test('with no script a page has its whole text, the episode and the answers', async t => {
  const c = await s.browsers.chromium.newContext({ javaScriptEnabled: false }), page = await c.newPage(); t.after(() => c.close());
  for (const p of posts) { await page.goto(s.url + file(p)); const text = await page.locator('main').innerText(); for (const x of [...p.body, ...p.lines.map(l => l[2])]) assert.ok(text.includes(x), x); assert.equal(await page.locator('#asked li').count(), p.cues.length); assert.equal(await page.getByRole('button').count(), 0); }
});

for (const colorScheme of ['light', 'dark']) test(`the pages pass the scan of accessibility in ${colorScheme}, also with the text of the episode open, and mark their Dutch`, { timeout: 120000 }, async t => {
  const { page } = await device(t, s, { context: { colorScheme }, setup: ready });
  for (const p of posts) { await page.goto(s.url + file(p)); await page.locator('#pp').waitFor(); await page.locator('summary').click(); assert.deepEqual(await scan(page), [], p.id); assert.deepEqual(await languageFaults(page), [], p.id); }
});

test('the article in the app has a link to the page', async t => {
  const { page } = await device(t, s); await view(page, 'quirks'); await page.locator('[data-q=nodig]').click(); await page.getByRole('link', { name: en('qk_page') }).click(); await page.waitForURL(`${s.url}quirks/nodig-hebben.html`);
});
