// Downloads, the storage page and the two reminders against lost progress.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { devices } from 'playwright';
import * as C from '../../app/core.js';
import { answers, catalogue, COURSE, device, en, ENGINES, site, view } from './helper.mjs';

const s = site('chromium', 'firefox', 'webkit'), DAY = 864e5, all = page => page.locator('#dl');
const plain = { context: { serviceWorkers: 'block' } }; // a service worker would answer in place of the pretended files
const packs = asked => asked.filter(u => u.startsWith('packs/')), held = page => page.evaluate(async () => (await (await caches.open('vocabulator-packs')).keys()).map(r => r.url.replace(/.*\/(?=packs\/)/, '')));
const finish = async page => { for (let i = 0; i < 16 && !await page.getByRole('heading', { name: en('donehead') }).count(); i++) { await page.locator('#sk').click(); await page.locator('#nx').click(); await page.locator('#nx').waitFor({ state: 'detached' }); await page.locator('.lesson h1, .lesson #act').first().waitFor(); } };
const startLesson = async (page, id = 'market') => { await page.locator(`.book[data-l=${id}]`).click(); await page.locator('#go').click(); await page.locator('#sk').waitFor(); };

/** Lets the first files through and holds the others until `open` is called. */
async function gate(context, free) {
  let n = 0, open; const all = new Promise(ok => { open = ok; });
  await context.route('**/packs/**', async r => { if (++n > free) await all; await r.continue().catch(() => {}); });
  return open;
}

for (const [engine, absent] of ENGINES) {
  test(`${engine}: "Download all" goes on by itself after the connection was cut, and asks for no file twice`, { skip: absent }, async t => {
    const { page, context, asked } = await device(t, s, { engine, ...plain });
    await page.locator('.book[data-l=market]').click();
    await page.locator('#go').waitFor();
    await view(page, 'learn');
    await page.locator('#nav a').first().click();
    const before = new Set(await held(page)), open = await gate(context, 5);
    await all(page).click();
    await page.waitForFunction(async n => (await (await caches.open('vocabulator-packs')).keys()).length >= n, before.size + 5);
    await context.setOffline(true);
    open();
    await page.locator('main').getByText(en('dl_wait'), { exact: true }).waitFor();
    const middle = new Set(await held(page)), sofar = asked.length;
    await context.setOffline(false);
    await page.locator('main').getByText(en('allhere'), { exact: true }).waitFor({ timeout: 60_000 });
    for (const u of packs(asked.slice(sofar))) assert.ok(!middle.has(u), `${u} was there and was asked for again`);
    for (const u of packs(asked.slice(0, sofar)).filter(u => before.has(u))) assert.equal(asked.filter(x => x === u).length, 1, u);
  });

  test(`${engine}: a download goes on when the app opens again after the page was closed`, { skip: absent }, async t => {
    const { page, context } = await device(t, s, { engine, ...plain });
    const open = await gate(context, 6);
    await all(page).click();
    await page.waitForFunction(async () => (await (await caches.open('vocabulator-packs')).keys()).length >= 5);
    await page.close();
    open(); // a request that is held for good can hold the end of the test too
    await context.unroute('**/packs/**', undefined, { behavior: 'ignoreErrors' }).catch(() => {});
    const again = await context.newPage();
    await again.goto(s.url);
    await again.locator('main').getByText(en('allhere'), { exact: true }).waitFor({ timeout: 60_000 }).catch(async e => { throw Error(`${e.message}\n${await again.locator('main').innerText()}\n${(await held(again)).length}`); });
  });
}

test('a stored file that the browser has lost is fetched again, and the list opens', async t => {
  const { page, context } = await device(t, s, plain);
  await page.locator('.book[data-l=market]').click();
  await page.locator('#go').waitFor();
  await page.close();
  const again = await context.newPage();
  // The browser lists each file and then does not have the lessons of the list.
  await again.addInitScript(() => { const { match } = Cache.prototype, lost = new Set(); Cache.prototype.match = async function (u, ...a) { if (/market/.test(u) && !lost.has(u)) { lost.add(u); await this.delete(u); return undefined; } return match.call(this, u, ...a); }; });
  await again.goto(s.url);
  await again.locator('.book[data-l=market]').click();
  await again.locator('.learnt div').nth(5).waitFor();
});

test('a download takes what the app reads, the corrections too, and its button names the size of what it fetches', async t => {
  const c = catalogue(), files = new Map([c, ...c.hasPart].flatMap(p => p.encoding).map(e => [e.contentUrl, e])), label = n => n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.round(n / 1e3)} kB`;
  for (const [name, button, text] of [['learn', '#dl', 'dlall'], ['storage', '#ev', 'dlevery']]) {
    const { page, asked } = await device(t, s, plain);
    // The corrections come by themselves after the first page, so the size on the button is read when they are here.
    await page.waitForFunction(async () => (await (await caches.open('vocabulator-packs')).keys()).some(r => r.url.includes('/corrections.')));
    await view(page, name);
    const before = packs(asked).length, says = await page.locator(button).innerText();
    await page.locator(button).click();
    await page.locator(button).waitFor({ state: 'detached' });
    await page.locator('#dx').waitFor({ state: 'detached', timeout: 60_000 });
    const came = packs(asked).slice(before).map(u => files.get(u)), names = came.map(e => e.name);
    assert.equal(says, en(text, { s: label(came.reduce((sum, e) => sum + e.contentSize, 0)) }));
    assert.ok((await held(page)).some(u => u.includes('/corrections.'))); assert.ok(!names.includes('schemes'));
    assert.deepEqual((await held(page)).sort(), [...new Set(packs(asked))].sort());
  }
});

test('the download shows its progress, and a stop ends it for good', async t => {
  const { page, context } = await device(t, s, plain);
  const open = await gate(context, 5);
  await all(page).click();
  await page.waitForFunction(() => +document.querySelector('#job [role=progressbar]')?.getAttribute('aria-valuenow') > 0);
  assert.match(await page.locator('#job').innerText(), /\d+ [kM]B of [\d.]+ [kM]B/);
  await page.locator('#dx').click();
  await all(page).waitFor();
  open();
  const n = (await held(page)).length;
  await page.reload();
  await all(page).waitFor();
  await page.waitForTimeout(500);
  assert.equal((await held(page)).length, n);
});

test('a download that does not fit says so before it starts', async t => {
  const { page, asked } = await device(t, s, { ...plain, init: () => { StorageManager.prototype.estimate = async () => ({ quota: 1e6, usage: 1e6 - 5e4 }); } }), lessons = () => packs(asked).filter(u => !u.includes('corrections')).length, n = lessons(); // the corrections come at the start, with no download
  await all(page).click();
  await page.locator('#job').getByText(/the browser has 50 kB free/).waitFor();
  await page.waitForTimeout(300);
  assert.equal(lessons(), n);
});

test('a browser that cannot tell its free space downloads all the same', async t => {
  const { page } = await device(t, s, { ...plain, init: () => { delete StorageManager.prototype.estimate; } });
  await all(page).click();
  await page.locator('main').getByText(en('allhere'), { exact: true }).waitFor({ timeout: 60_000 });
});

test('a store that fills up stops the download, and what came stays', async t => {
  const { page } = await device(t, s, { ...plain, init: () => { const { put } = Cache.prototype; let n = 0; Cache.prototype.put = function (...a) { if (++n > 6) throw new DOMException('no room', 'QuotaExceededError'); return put.apply(this, a); }; } });
  await all(page).click();
  await page.locator('main').getByText(en('dl_full'), { exact: true }).waitFor();
  assert.ok((await held(page)).length >= 5);
});

test('a file with a wrong hash is refused, the others arrive, and the app says how many are missing', async t => {
  const { page, context } = await device(t, s, plain);
  await context.route('**/packs/items-en-GB-nl-NL-late*', r => r.fulfill({ body: '{}' }));
  await all(page).click();
  await page.locator('main').getByText(en('dl_bad', { n: 1 }), { exact: true }).waitFor({ timeout: 60_000 });
  assert.equal((await held(page)).filter(u => u.includes('items-en-GB-nl-NL-late')).length, 0);
  assert.equal((await held(page)).filter(u => u.includes('items-en-GB-nl-NL')).length, catalogue().hasPart.length - 1);
});

// The files of the audio are not in git, so this catalogue names an invented one and no other.
const sound = Buffer.from('an invented sound'.repeat(4000)), NAME = `packs/audio-nl-NL-market.${createHash('sha256').update(sound).digest('hex').slice(0, 10)}.mp3`;
function silent() { const c = catalogue(); for (const l of c.hasPart) l.encoding = l.encoding.filter(e => e.encodingFormat !== 'audio/mpeg'); return c; }
function withAudio() { const c = silent(); c.hasPart[0].encoding.push({ '@type': 'MediaObject', name: 'audio-nl-NL-market', contentUrl: NAME, encodingFormat: 'audio/mpeg', contentSize: sound.length, sha256: createHash('sha256').update(sound).digest('hex'), inLanguage: 'nl-NL', license: 'https://creativecommons.org/licenses/by-sa/4.0/' }); return c; }
async function noisy(t, init) {
  const d = await device(t, s, { ...plain, init, path: 'LICENSES.html' });
  await d.context.route('**/catalogue.json', r => r.fulfill({ json: withAudio() }));
  await d.context.route('**/packs/audio-*', r => r.fulfill({ body: sound, contentType: 'audio/mpeg' }));
  await d.page.goto(s.url);
  await d.page.locator('.book').first().waitFor();
  return d;
}

test('opening a list fetches its text, and then its audio when data saver is off', async t => {
  for (const [saveData, n] of [[false, 1], [true, 0]]) {
    const { page, asked } = await noisy(t, saveData ? () => { Object.defineProperty(Navigator.prototype, 'connection', { get: () => ({ saveData: true }) }); } : undefined);
    await page.locator('.book[data-l=market]').click();
    await page.locator('#go').waitFor();
    await page.waitForTimeout(400);
    assert.equal(asked.filter(u => u === NAME).length, n, `data saver: ${saveData}`);
    await view(page, 'storage');
    assert.equal(await page.locator('.parts').getByText(en('st_audio')).count(), n);
  }
});

test('“Download all” takes the lessons alone, and the audio is a download beside it with its own size, which goes on after the page was closed', async t => {
  const { page, context, asked } = await noisy(t), heard = () => asked.filter(u => u === NAME).length;
  const was = await page.locator('#dl').innerText(), audio = en('dlaudio', { s: '68 kB' });
  assert.equal(await page.locator('#da').innerText(), audio);
  await page.locator('#dl').click();
  await page.locator('#job').getByText(en('allhere'), { exact: true }).waitFor({ timeout: 60_000 });
  assert.equal(heard(), 0); assert.equal(await page.locator('#da').innerText(), audio);
  const c = catalogue(), size = new Map([c, ...c.hasPart].flatMap(p => p.encoding).map(e => [e.contentUrl, e.contentSize])), sum = (await held(page)).reduce((n, u) => n + size.get(u), 0);
  assert.ok(Math.abs(parseFloat(was.match(/[\d.]+/)[0]) - sum / 1e6) < .11, `${was}, and ${sum} came`);
  let open; const wait = new Promise(ok => { open = ok; });
  await context.route('**/packs/audio-*', async r => { await wait; await r.fulfill({ body: sound, contentType: 'audio/mpeg' }).catch(() => {}); });
  await page.locator('#da').click();
  await page.locator('#job [role=progressbar]').waitFor();
  await page.close(); open();
  const again = await context.newPage();
  await again.goto(s.url);
  await again.waitForFunction(async () => (await (await caches.open('vocabulator-packs')).keys()).some(r => r.url.includes('/audio-')));
  await again.locator('#da, #dx').waitFor({ state: 'detached' }); // the audio is here, so nobody offers it
  await again.locator('#job').getByText(en('allhere'), { exact: true }).waitFor({ timeout: 60_000 });
});

test('with data saver the audio is not offered, and a line says why', async t => {
  const { page, asked } = await noisy(t, () => { Object.defineProperty(Navigator.prototype, 'connection', { get: () => ({ saveData: true }) }); });
  await page.locator('#job').getByText(en('audiosaver'), { exact: true }).waitFor();
  assert.equal(await page.locator('#da').count(), 0);
  await page.locator('#dl').click();
  await page.locator('#job').getByText(en('allhere'), { exact: true }).waitFor({ timeout: 60_000 });
  assert.ok(!asked.includes(NAME));
});

test('the storage page removes the audio alone, or one list with its audio, and keeps the progress', async t => {
  const { page } = await noisy(t);
  await startLesson(page);
  await page.locator('#ans').fill('How much does this cost?');
  await page.locator('#ok').click();
  await page.locator('.fb.ok').waitFor();
  await view(page, 'storage');
  assert.ok((await held(page)).includes(NAME));
  await page.locator('[data-d="-audio"]').click();
  await page.locator('[data-d="-audio"]').waitFor({ state: 'detached' });
  assert.ok(!(await held(page)).includes(NAME));
  assert.ok((await held(page)).some(u => u.includes('items-en-GB-nl-NL-market')));
  await page.locator('[data-d=market]').click();
  await page.locator('main').getByText(en('nothing'), { exact: true }).waitFor();
  assert.ok(!(await held(page)).some(u => u.includes('-market')));
  await view(page, 'progress');
  assert.match(await page.locator('.nums').innerText(), /^1\s+answers/);
});

test('with no audio and no model in the catalogue, the storage page does not speak of them', async t => {
  const { page } = await device(t, s, { ...plain, setup: c => c.route('**/catalogue.json', r => r.fulfill({ json: silent() })) });
  await page.locator('.book[data-l=market]').click();
  await page.locator('#go').waitFor();
  await view(page, 'storage');
  assert.doesNotMatch(await page.locator('main').innerText(), /audio|model/i);
  assert.equal(await page.locator('.parts').getByText(en('st_log')).count(), 0, 'no answers, so no size of answers');
});

test('the progress goes only after a second tap on its own button', async t => {
  const { page } = await device(t, s, { log: answers(['market-s1-read', 'ok']), path: '#storage' });
  await page.locator('#er').click();
  assert.equal(await page.locator('#er').innerText(), en('erasesure'));
  await page.waitForTimeout(800); // a double tap is one tap
  assert.equal(await page.locator('.parts').getByText(en('st_log')).count(), 1);
  await page.locator('#er').click();
  await page.locator('.parts').getByText(en('st_log')).waitFor({ state: 'detached' });
  await view(page, 'progress');
  await page.locator('main').getByText(en('none'), { exact: true }).waitFor();
});

const { defaultBrowserType: _, ...phone } = devices['iPhone 15'];
test('after the first lesson on an iPhone in Safari, the app says one time how to keep the progress, and it can be closed', async t => {
  const { page } = await device(t, s, { engine: s.browsers.webkit ? 'webkit' : 'chromium', context: phone });
  await startLesson(page);
  await finish(page);
  const tip = page.locator('#ios');
  assert.ok((await tip.innerText()).includes('7 days') && (await tip.innerText()).includes('Add to Home Screen'));
  await page.locator('#ix').click();
  assert.equal(await tip.count(), 0);
  await page.locator('#a').click();
  await page.locator('#sk').waitFor();
  await finish(page);
  assert.equal(await tip.count(), 0);
});

test('the installed app, another browser on an iPhone, and a laptop get no such advice', async t => {
  for (const [name, context, init] of [['installed', phone, () => Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true })], ['Chrome on an iPhone', { ...phone, userAgent: phone.userAgent.replace(/Version\/\S+/, 'CriOS/140.0.0.0') }], ['laptop', {}]]) {
    const { page } = await device(t, s, { context, init });
    await startLesson(page);
    await finish(page);
    assert.equal(await page.locator('#ios').count(), 0, name);
  }
});

const old = (...days) => days.reduce((log, d, i) => C.append(log, '0a1b2c3d', C.answered({ item: `${COURSE}/market-s${i % 4 + 1}-read/1`, res: 'ok', why: 'exact' }), Date.now() - d * DAY).log, []);
test('three weeks after an answer that no file holds, the app asks for a file, and closing that is enough', async t => {
  const young = await device(t, s, { log: old(20, 1) });
  assert.equal(await young.page.locator('#rem').count(), 0);
  const { page } = await device(t, s, { log: old(22, 1) });
  await page.locator('#rem').getByText(en('rem_t'), { exact: true }).waitFor();
  await page.locator('#rx').click();
  await page.locator('#rem').waitFor({ state: 'detached' });
  await page.reload();
  await page.locator('.book').first().waitFor();
  assert.equal(await page.locator('#rem').count(), 0);
});

test('a saved file ends the reminder until there are new answers that are three weeks old', async t => {
  const { page } = await device(t, s, { log: old(40, 30) });
  const [d] = await Promise.all([page.waitForEvent('download'), page.locator('#rs').click()]);
  assert.equal(d.suggestedFilename(), 'vocabulator-progress.txt');
  await page.locator('#rem').waitFor({ state: 'detached' });
  await page.reload();
  await page.locator('.book').first().waitFor();
  assert.equal(await page.locator('#rem').count(), 0);
  const more = C.append(old(40, 30), '0a1b2c3d', C.answered({ item: `${COURSE}/market-s4-read/1`, res: 'ok', why: 'exact' }), Date.now() - 22 * DAY).log.at(-1);
  await page.evaluate(e => new Promise(ok => { const r = indexedDB.open('vocabulator'); r.onsuccess = () => { const x = r.result.transaction('log', 'readwrite'); x.objectStore('log').put(e, e.id); x.oncomplete = () => { r.result.close(); ok(); }; }; }), more);
  await page.reload();
  await page.locator('#rem').waitFor();
});
