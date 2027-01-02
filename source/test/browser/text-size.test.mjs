// A reader who sets a larger standard size in the browser gets larger text in the app and in the pages, and no text is cut.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { firefox } from 'playwright';
import { widthFaults } from '../../accessibility/looks.mjs';
import { PAGES } from '../../accessibility/walk.mjs';
import { answers, device, ENGINES, site, view } from './helper.mjs';
import { UI } from '../../app/ui.js';

const s = site('chromium'), skip = ENGINES.find(([n]) => n === 'firefox')[1];
before(async () => { if (!skip) s.browsers.large = await firefox.launch({ firefoxUserPrefs: { 'font.size.variable.x-western': 24 } }); }); // the setting "Size" of Firefox, which is 16
after(async () => s.browsers.large?.close());
const size = page => page.evaluate(() => parseFloat(getComputedStyle(document.body).fontSize));

test('no style names the size of a text in pixels', () => { for (const f of ['style.css', 'theme.css']) assert.deepEqual(readFileSync(new URL(`../../app/${f}`, import.meta.url), 'utf8').match(/(?<![\w-])font(-size)?:[^;}]*\dpx[^;}]*/g) ?? [], [], f); });

test('with a standard size of 24 pixels the text is half as large again, and nothing is cut at 320 and 390 pixels in each app language', { skip, timeout: 180000 }, async t => {
  for (const ui of UI) for (const width of [320, 390]) {
    const { page } = await device(t, s, { engine: 'large', width, log: answers(['hello-s1-read', 'ok']) }); await view(page, 'more'); await page.locator('#su').selectOption(ui); await page.waitForFunction(l => document.documentElement.lang.startsWith(l), ui);
    assert.equal(await size(page), 25.5);
    for (const v of ['learn', 'words', 'quirks', 'progress', 'share', 'storage', 'more', 'about']) { await view(page, v); assert.deepEqual(await widthFaults(page), [], `${ui} ${width} ${v}`); }
    await view(page, 'learn'); await page.locator('.book').first().click(); await page.locator('#go').click(); await page.locator('.lesson #act').waitFor(); assert.deepEqual(await widthFaults(page), [], `${ui} ${width} a lesson`);
  }
  const { page } = await device(t, s, { engine: 'large', width: 320 }); for (const f of PAGES) { await page.goto(s.url + f); assert.equal(await size(page), 25.5, f); assert.deepEqual(await widthFaults(page), [], f); }
});
