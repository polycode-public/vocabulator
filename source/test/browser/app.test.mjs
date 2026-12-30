// Drives dist/ in Chromium, with no model, no download helper and no server function.
import { test, before, after } from 'node:test'; import assert from 'node:assert/strict'; import { createServer } from 'node:http'; import { mkdtemp, readFile, rm } from 'node:fs/promises'; import { tmpdir } from 'node:os'; import { extname, join } from 'node:path'; import { chromium } from 'playwright';
import { lists } from '../../build/source.mjs'; import { canonical } from '../../app/core.js'; import { make, UI } from '../../app/strings.js';
const dist = new URL('../../dist/', import.meta.url), TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const late = lists.find(l => l.id === 'late'), said = (s, g) => canonical(late.sents.find(x => x.id === s).t[g]), en = make('en'); let server, browser, home;
before(async () => { server = createServer(async (q, r) => { const p = new URL(q.url, 'http://x').pathname; try { const b = await readFile(new URL('.' + (p === '/' ? '/index.html' : p), dist)); r.writeHead(200, { 'content-type': TYPE[extname(p) || '.html'] || 'application/octet-stream' }).end(b); } catch { r.writeHead(404).end(); } });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok)); home = `http://localhost:${server.address().port}/`; browser = await chromium.launch(); });
after(async () => { await browser?.close(); server?.close(); });
async function visit(path = '', init) { const c = await browser.newContext({ locale: 'en-GB' }), page = await c.newPage(), seen = [], errors = []; page.setDefaultTimeout(10000); page.on('request', r => seen.push(r.url())); page.on('pageerror', e => errors.push(e.message)); await c.route(u => !u.href.startsWith(home) && !u.protocol.startsWith('blob'), r => r.abort()); await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'globalPrivacyControl', { get: () => true })); if (init) await page.addInitScript(init); await page.goto(home + path); await page.locator('.book').first().waitFor(); return { c, page, seen, errors }; }

test('the header, the preview mark and the sentence on the Dutch show in every app language', async () => { const { c, page, errors } = await visit(); assert.equal(await page.title(), 'Polycode Vocabulator'); assert.equal(await page.locator('.brand').innerText(), 'Polycode Vocabulator');
  for (const g of UI) { const t = make(g); await page.goto(home + '#more'); await page.locator('#su').selectOption(g); await page.getByRole('heading', { name: t('settings') }).waitFor(); await page.goto(home + '#learn'); await page.getByText(t('unread')).waitFor(); assert.equal(await page.locator('#preview').innerText(), t('preview')); } assert.deepEqual(errors, []); await c.close(); });

test('a lesson runs to its end with no model: notes show, the written rules mark speech, the file downloads, and nothing goes to /signal', async () => {
  const { c, page, seen, errors } = await visit('', () => { window.SpeechRecognition = window.webkitSpeechRecognition = class { start() { setTimeout(() => this.onresult({ results: [[{ transcript: window.heard }]] }), 0); } }; });
  await page.goto(home + '#more'); await page.locator('#on').check(); await page.getByText(en('ct_off')).waitFor(); await page.goto(home + '#learn');
  await page.locator('[data-l=late]').click(); await page.getByText(en('unread')).waitFor(); await page.locator('#go').click();
  const next = async res => { await page.locator('.fb.' + res).waitFor(); await page.locator('#nx').click(); }, type = async (x, res) => { await page.locator('#ans').fill(x); await page.locator('#ok').click(); if (res) await next(res); };
  await type(said('s1', 'en'), 'ok');
  for (const w of said('s2', 'nl').replace(/[.,!?]/g, '').split(' ')) await page.locator('#pool button').getByText(w, { exact: true }).first().click(); await page.locator('#ok').click(); await next('ok');
  await type('ik laat'); await page.locator('.fb.no .tip').first().waitFor(); await page.locator('#ex').click(); await page.getByText(en('notutor')).waitFor(); await next('no');
  await type(said('s3', 'en'), 'ok'); await type(said('s2', 'nl'), 'ok');
  const say = async x => { await page.evaluate(h => { window.heard = h; }, x); await page.locator('#mic').click(); };
  await say('ik kom in tien minuten aan het station'); await page.locator('.fb.no').getByText(en('jd_none')).waitFor(); await next('no');
  await type(said('s3', 'nl'), 'ok'); await page.locator('.opts button').getByText(late.read.o.en[0], { exact: true }).click(); await page.locator('#ok').click(); await next('ok');
  await type(said('s1', 'nl'), 'ok'); await say(said('s4', 'nl')); await next('ok'); await page.getByText(en('donehead')).waitFor();
  await page.goto(home + '#share'); const [d] = await Promise.all([page.waitForEvent('download'), page.locator('#sf').click()]); assert.equal(d.suggestedFilename(), 'vocabulator-progress.txt'); assert.equal((await readFile(await d.path(), 'utf8')).split('\n').length, 10);
  await page.evaluate(() => dispatchEvent(new Event('online'))); await page.waitForTimeout(300);
  assert.ok(seen.some(u => u.includes('/packs/'))); assert.deepEqual(seen.filter(u => u.includes('/signal')), []); assert.deepEqual(errors, []); await c.close(); });

test('the settings page links to the licences', async () => { const { c, page } = await visit(); await page.goto(home + '#more'); await page.getByRole('link', { name: en('licences') }).click(); await page.getByRole('heading', { name: 'Sources and licences' }).waitFor(); assert.match(await page.locator('main').innerText(), /François/); await c.close(); });

test('a quick move away from the settings page is not overwritten when its device checks end', async () => { const { c, page, errors } = await visit('', () => { window.waiting = []; window.LanguageModel = { availability: () => new Promise(ok => window.waiting.push(() => ok('no'))) }; });
  const before = await page.evaluate(() => waiting.length); await page.goto(home + '#more'); await page.waitForFunction(n => waiting.length > n, before); await page.goto(home + '#words'); await page.getByRole('heading', { name: en('words'), exact: true }).waitFor();
  await page.evaluate(() => waiting.forEach(f => f())); await page.waitForTimeout(300); assert.equal(await page.locator('main h1').innerText(), en('words')); assert.deepEqual(errors, []); await c.close(); });

test('a report stays on the device, and the app says so', async () => { const { c, page, seen } = await visit(); await page.locator('[data-l=late]').click(); await page.locator('#go').click(); await page.locator('#sk').click(); await page.locator('#rp').click(); const n = seen.length; await page.locator('#rs').click();
  await page.locator('#rb').getByText('It stays on this device.').waitFor(); await page.waitForTimeout(200); assert.equal(seen.length, n); await c.close(); });

test('with every other host blocked, both font families load from our own address, and nothing asks another host', async () => { const { c, page, seen, errors } = await visit(); await page.evaluate(() => document.fonts.ready);
  assert.deepEqual(await page.evaluate(() => [...document.fonts].filter(f => f.status === 'loaded').map(f => `${f.family.replace(/"/g, '')} ${f.weight}`).sort()), ['Atkinson Hyperlegible 400', 'Atkinson Hyperlegible 700', 'Gabarito 700']);
  assert.deepEqual(seen.filter(u => u.endsWith('.woff2')).sort(), ['AtkinsonHyperlegible-Bold', 'AtkinsonHyperlegible-Regular', 'Gabarito-Bold'].map(f => `${home}fonts/${f}.woff2`)); assert.deepEqual(seen.filter(u => !u.startsWith(home)), []); assert.deepEqual(errors, []); await c.close(); });

test('Chromium finds the app ready to install, apart from its service worker', async () => { const folder = await mkdtemp(join(tmpdir(), 'install-')), c = await chromium.launchPersistentContext(folder, { channel: 'chromium' }); // the headless shell reports no fault at all, and a private window can never install: so the whole browser, with a profile
  try { const page = c.pages()[0] ?? await c.newPage(); await page.goto(home); const cdp = await c.newCDPSession(page), m = await cdp.send('Page.getAppManifest'); assert.equal(m.url, home + 'manifest.webmanifest'); assert.deepEqual(m.errors, []);
    const { installabilityErrors: found } = await cdp.send('Page.getInstallabilityErrors'); assert.deepEqual(found.map(e => e.errorId).filter(id => !/service-worker|offline/.test(id)), []); } finally { await c.close(); await rm(folder, { recursive: true, force: true }); } });
