// What a person meets when the parts of the app work together, on a phone.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright';
import { contrast } from '../../app/brand.js';
import { make as language, UI } from '../../app/strings.js';
import { serve } from '../../smoke/server.mjs';
import { settled } from './helper.mjs';

const en = language('en');
let server, browser;
before(async () => { [server, browser] = await Promise.all([serve(new URL('../../dist', import.meta.url).pathname), chromium.launch()]); });
after(async () => { await browser?.close(); await server?.close(); });

async function visit(t, { path = '', init, colorScheme = 'light' } = {}) {
  const context = await browser.newContext({ locale: 'en-GB', viewport: { width: 390, height: 844 }, colorScheme }), page = await context.newPage(), errors = [];
  t.after(() => { assert.deepEqual(errors, []); return context.close(); });
  page.setDefaultTimeout(10000);
  page.on('pageerror', e => errors.push(e.message));
  await context.route('**/signal/count', r => r.fulfill({ status: 204 }));
  if (init) await context.addInitScript(init);
  await page.goto(server.url + path);
  await page.locator('main h1').waitFor();
  await settled(page);
  return page;
}
const heading = (page, name) => page.getByRole('heading', { name, exact: true });
const tab = (page, name) => page.locator('#nav').getByRole('link', { name: en(name), exact: true });

test('a tap on "A new version is ready" asks for the new release and opens no word dialog', async t => {
  const page = await visit(t, { init: () => {
    window.asked = [];
    const worker = Object.assign(new EventTarget(), { controller: {}, register: async () => Object.assign(new EventTarget(), { waiting: { postMessage: m => window.asked.push(m) }, update: async () => {} }) });
    Object.defineProperty(Navigator.prototype, 'serviceWorker', { get: () => worker });
  } });
  await page.locator('.book').first().click();
  await page.locator('.learnt .tw').first().click();
  await page.locator('#sheet').waitFor(); // a word does open the dialog
  await page.locator('#sx').click();
  const change = page.getByRole('button', { name: en('fresh'), exact: true });
  await change.click();
  assert.deepEqual(await page.evaluate(() => window.asked), ['change']);
  assert.equal(await page.locator('#sheet').count(), 0);
  assert.ok((await change.boundingBox()).height >= 44, 'a finger can hit it');
});

test('on a phone the name, the preview mark and the settings share one row', async t => {
  const page = await visit(t), middle = async s => { const b = await page.locator(s).boundingBox(); return b.y + b.height / 2; };
  for (const width of [390, 360]) {
    await page.setViewportSize({ width, height: 844 });
    const [brand, mark, cog] = await Promise.all(['.brand', '#preview', '#cog'].map(middle));
    assert.ok(Math.abs(brand - cog) < 8 && Math.abs(brand - mark) < 8, `${width}: ${brand}, ${mark}, ${cog}`);
  }
});

test('the note on the unread text names the language that is learned', async t => {
  const page = await visit(t, { path: '#more' });
  await page.locator('#st').selectOption('es');
  await tab(page, 'learn').click();
  await page.locator('.book').first().waitFor();
  assert.equal(await page.locator('main > .note').innerText(), en('ab_note', { t: 'Spanish', x: en('ab_link') }));
  await page.locator('.book').first().click();
  await page.getByText(en('unread', { t: 'Spanish' }), { exact: true }).waitFor();
  await page.goto(`${server.url}#about`);
  await page.getByText(en('ab_ai', { t: 'Spanish' }), { exact: true }).waitFor();
  assert.doesNotMatch(await page.locator('main').innerText(), /Dutch|\{t\}/);
});

test('no page shows a gap in a text, in any app language', async t => {
  const page = await visit(t);
  for (const g of UI) {
    await page.goto(`${server.url}#more`);
    await page.locator('#su').selectOption(g);
    await heading(page, language(g)('settings')).waitFor();
    for (const view of ['learn', 'words', 'progress', 'share', 'storage', 'more', 'about']) {
      await page.evaluate(v => { document.querySelector('#main h1').dataset.old = ''; location.hash = v; }, view);
      await page.locator('#main h1:not([data-old])').waitFor();
      assert.doesNotMatch(await page.locator('body').innerText(), /\{\w+\}|undefined/, `${g} ${view}`);
    }
  }
});

test('the Quirks tab leaves an open quirk and shows them all', async t => {
  const page = await visit(t, { path: '#quirks' });
  await page.locator('[data-q]').first().click();
  await page.locator('#pp').waitFor();
  await tab(page, 'quirks').click();
  await heading(page, en('qk_t')).waitFor();
  assert.equal(await page.locator('[data-q]').count(), 6);
});

test('the storage page of a new device speaks of no list to remove, and its download names every course', async t => {
  const page = await visit(t);
  await tab(page, 'storage').click();
  await page.locator('#ev').waitFor();
  assert.match(await page.locator('#ev').innerText(), /^Download every course \(/);
  await page.getByText(en('nothing'), { exact: true }).waitFor();
  assert.equal(await page.getByText(en('keeps')).count(), 0);
  await tab(page, 'learn').click();
  await page.locator('.book').first().click();
  await page.locator('#go').waitFor();
  await tab(page, 'storage').click();
  await page.getByText(en('keeps')).waitFor();
});

test('a switch that is on stands out from the page, in light and in dark', async t => {
  for (const colorScheme of ['light', 'dark']) {
    const page = await visit(t, { path: '#about', colorScheme }), colour = s => page.locator(s).evaluate(e => { const c = new OffscreenCanvas(1, 1).getContext('2d'); c.fillStyle = getComputedStyle(e).backgroundColor; c.fillRect(0, 0, 1, 1); return `#${[...c.getImageData(0, 0, 1, 1).data].slice(0, 3).map(x => x.toString(16).padStart(2, '0')).join('')}`; });
    assert.ok(await page.locator('#ck').isChecked());
    const [on, behind] = [await colour('#ck'), await colour('body')];
    assert.ok(contrast(on, behind) >= 3, `${colorScheme}: ${on} on ${behind}`);
  }
});

test('the settings page promises no downloaded tutor, because the app has none', async t => {
  const page = await visit(t, { path: '#more' });
  await page.getByText(en('c_ai'), { exact: true }).waitFor();
  assert.doesNotMatch(await page.locator('main').innerText(), /downloaded tutor/i);
});
