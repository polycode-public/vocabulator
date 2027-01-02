// Progress goes round an iPhone, its installed app, an Android phone and a laptop.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { devices } from 'playwright';
import { qrcode } from '../../app/qrcode.js';
import * as C from '../../app/core.js';
import { PASSAGE, WRITTEN } from '../../smoke/answers.mjs';
import { answers, COURSE, device, en, lists, site, view } from './helper.mjs';

const s = site('chromium', 'firefox', 'webkit'), pick = (...names) => names.find(n => s.browsers[n]);
const profile = name => { const { defaultBrowserType: _, ...d } = devices[name]; return d; };
// A pretended clipboard, because a browser under test has none that a phone would have.
const clipboard = () => { window.clip = ''; Object.defineProperty(Navigator.prototype, 'clipboard', { get: () => ({ writeText: async x => { window.clip = x; }, readText: async () => window.clip }) }); };
const installed = () => Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true });
const number = async page => { await view(page, 'share'); return page.locator('#fp').innerText(); };
const add = async page => { await page.locator('#ad').click(); await page.locator('.toast').getByText(en('sh_done'), { exact: true }).waitFor(); };
/** Does some steps of a list, all of them rightly. */
async function learn(page, n) {
  await view(page, 'learn');
  await page.locator('#nav a').first().click();
  await page.locator('.book[data-l=market]').click();
  await page.locator('#go').click();
  for (let i = 0; i < n; i++) {
    await page.locator('.lesson #act').waitFor();
    if (await page.locator('.opts').count()) await page.locator('.opts').getByRole('button', { name: PASSAGE, exact: true }).click();
    else { const right = WRITTEN[await page.locator('.say').first().innerText()];
      if (await page.locator('#self').count()) { await page.locator('#self').click(); await page.locator('#y').click(); }
      else if (await page.locator('#pool').count()) for (const w of right.replace(/[?.,!]/g, '').split(' ')) await page.locator('#pool').getByRole('button', { name: w, exact: true }).first().click();
      else await page.locator('#ans').fill(right); }
    if (await page.locator('#ok').count()) await page.locator('#ok').click();
    await page.locator('#nx').click();
    await page.locator('#nx').waitFor({ state: 'detached' });
  }
}
const fileOf = async page => { await view(page, 'share'); const [d] = await Promise.all([page.waitForEvent('download'), page.locator('#sf').click()]); return readFile(await d.path()); };
const open = (page, file) => page.locator('#im').setInputFiles({ name: 'vocabulator-progress.txt', mimeType: 'text/plain', buffer: file });

test('progress goes round an iPhone, an Android phone and a laptop by code, link, paste and file, and all show the same number', async t => {
  const laptop = (await device(t, s, { engine: pick('firefox', 'chromium'), width: 1280, height: 800, init: clipboard, context: { acceptDownloads: true } })).page;
  await learn(laptop, 5);
  const first = await number(laptop);
  assert.match(first, /^\d{3} \d{3}$/);
  const log = await C.fromText((await fileOf(laptop)).toString()), code = `${s.url}#${await C.bookmark(log, COURSE, lists)}`;
  // The picture on the screen is the code of exactly this address.
  const q = qrcode(0, 'L'); q.addData(code); q.make();
  let dark = ''; for (let y = 0; y < q.getModuleCount(); y++) for (let x = 0; x < q.getModuleCount(); x++) if (q.isDark(y, x)) dark += `M${x + 4} ${y + 4}h1v1h-1z`;
  assert.equal(await laptop.locator('.wayqr .qr path').nth(1).getAttribute('d'), dark);
  await laptop.locator('#cp').click();
  const link = await laptop.evaluate(() => window.clip);

  // The Android phone scans the code. It has less than the laptop, and the file brings the rest.
  const android = (await device(t, s, { context: profile('Pixel 7'), init: clipboard, path: code.slice(s.url.length) })).page;
  assert.equal(await android.locator('#ca').count(), 0, 'an Android phone needs no copy for the app');
  await add(android);
  assert.notEqual(await number(android), first);
  await open(android, await fileOf(laptop));
  await add(android);
  assert.equal(await number(android), first);

  // The iPhone opens the link in Safari, and its installed app gets it by a paste.
  const engine = pick('webkit', 'chromium'), safari = (await device(t, s, { engine, context: profile('iPhone 15'), init: clipboard, path: link.slice(s.url.length) })).page;
  await safari.getByText(en('app_t'), { exact: true }).waitFor();
  await safari.getByRole('button', { name: en('app_copy'), exact: true }).click();
  await safari.locator('.toast').getByText(en('app_done'), { exact: true }).waitFor();
  const copied = await safari.evaluate(() => window.clip);
  assert.equal(copied, link);
  const { page: app } = await device(t, s, { engine, context: profile('iPhone 15'), path: '#share', init: `(${clipboard})(); (${installed})(); window.clip = ${JSON.stringify(copied)};` });
  await app.getByRole('button', { name: en('sh_pasteb'), exact: true }).click();
  await app.locator('#ad').waitFor();
  assert.equal(await app.locator('#ca').count(), 0, 'the app does not offer to copy for itself');
  await add(app);
  assert.equal(await number(app), first);

  // The learner goes on in the app, and sends the new link to the others.
  await learn(app, 3);
  const last = await number(app);
  assert.notEqual(last, first);
  await app.locator('#cp').click();
  const news = await app.evaluate(() => window.clip);
  for (const page of [laptop, android]) { await view(page, 'share'); await page.locator('#pa').fill(news); await add(page); assert.equal(await number(page), last); }
});

test('a paste of anything else gets a plain answer', async t => {
  const { page } = await device(t, s, { path: '#share' }), link = await C.snapshot(answers(['market-s1-read', 'ok']), COURSE, lists), file = C.toLines(answers(['market-s1-read', 'ok']));
  for (const [text, key] of [['hello', 'sh_other'], ['https://example.com/', 'sh_other'], [`${s.url}#l.en-GB-nl-NL.market`, 'sh_other'], ['{', 'sh_badfile'], [file.replace('"success":true', '"success":false'), 'sh_badfile'], [`${s.url}#${link.slice(0, -5)}`, 'sh_bad'], [link.slice(0, 14), 'sh_bad']]) {
    await page.locator('#pa').fill(text);
    await page.locator('#pv').getByText(en(key), { exact: true }).waitFor();
  }
  await page.locator('#pa').fill(`Look, my Dutch: ${s.url}#${link} See you!`);
  await page.locator('#ad').waitFor();
});

test('the copy for the app shows in Safari on an iPhone, after a code or a link opened the page, and nowhere else', async t => {
  const link = `#${await C.snapshot(answers(['market-s1-read', 'ok']), COURSE, lists)}`, iphone = profile('iPhone 15');
  for (const [name, n, more] of [['Safari', 1, { context: iphone }], ['the installed app', 0, { context: iphone, init: installed }], ['a laptop', 0, {}]]) {
    const { page } = await device(t, s, { ...more, path: link });
    await page.locator('#ad').waitFor();
    assert.equal(await page.locator('#ca').count(), n, name);
  }
  const { page } = await device(t, s, { context: iphone, path: '#share' });
  await page.locator('#pa').fill(link);
  await page.locator('#ad').waitFor();
  assert.equal(await page.locator('#ca').count(), 0, 'a link that was pasted here');
});

test('a device with no progress shows no number, and the switch of the counts has the privacy page beside it', async t => {
  const { page } = await device(t, s, { path: '#share' });
  assert.equal(await page.locator('#fp').count(), 0);
  for (const v of ['about', 'more']) { await view(page, v); assert.equal(await page.locator('section', { has: page.locator('#ck') }).getByRole('link', { name: en('privacy'), exact: true }).getAttribute('href'), 'privacy.html'); }
});
