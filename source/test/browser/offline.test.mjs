// The app with no connection, and a change of release, in each browser engine that is on this machine.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as playwright from 'playwright';
import { canonical } from '../../app/core.js';
import { day } from '../../app/count.js';
import { make } from '../../app/strings.js';
import { lists } from '../../build/content.mjs';
import { back, publish } from '../../publish/release.mjs';
import { folderStore } from '../../publish/store.mjs';
import { typeOf } from '../../publish/types.mjs';
import { memory } from '../../signal/counts.mjs';
import { make as counter } from '../../signal/handler.mjs';

/** A word among the tiles. The first word of a sentence stands there with no capital. */
const tile = w => new RegExp(`^${RegExp.escape(w)}$`, 'i');

const dist = fileURLToPath(new URL('../../dist', import.meta.url)), en = make('en'), A = 'a'.repeat(40), B = 'b'.repeat(40);
const market = lists.find(l => l.id === 'market'), said = (s, g) => canonical(market.sents.find(x => x.id === s).t[g]);
const empty = Symbol('an empty folder'), made = [], folder = () => { const f = mkdtempSync(join(tmpdir(), 'offline-')); made.push(f); return f; };
after(() => made.forEach(f => rmSync(f, { recursive: true, force: true })));

// `asked` holds each address that reached the server. `change` can answer in place of a file. `count` is the function behind /signal/count. stop() is a network that is gone.
async function serve(root, change = () => null, count = null) {
  const asked = [], answer = async (q, r) => {
    const path = new URL(q.url, 'http://x').pathname, name = path === '/' ? 'index.html' : path.slice(1), file = join(root, name), own = change(name);
    asked.push(path);
    if (count && path === '/signal/count') { let body = ''; for await (const part of q) body += part; return r.writeHead((await count({ rawPath: path, requestContext: { http: { method: q.method } }, body })).statusCode).end(); }
    if (own === null && !existsSync(file)) return r.writeHead(404).end();
    r.writeHead(200, { 'content-type': typeOf(name), 'cache-control': name.startsWith('packs/') ? 'max-age=31536000, immutable' : 'no-cache' }).end(own ?? readFileSync(file));
  };
  let server;
  const start = port => new Promise(ok => { server = createServer(answer).listen(port, '127.0.0.1', ok); });
  await start(0);
  const { port } = server.address();
  return { root, asked, home: `http://localhost:${port}/`, start: () => start(port), stop: () => new Promise(ok => { server.close(ok); server.closeAllConnections(); }) };
}

// Gives each file of a release a mark, leaves out the sound, which the deploy takes from another address, and makes its service worker name the marked files.
function release(mark) {
  const root = folder();
  cpSync(dist, root, { recursive: true });
  const edit = (name, change) => writeFileSync(join(root, name), change(readFileSync(join(root, name), 'utf8'))), hash = name => createHash('sha256').update(readFileSync(join(root, name))).digest('hex');
  edit('index.html', s => s.replace('<html ', `<html data-page="${mark}" `));
  edit('app.js', s => `${s}\ndocument.documentElement.dataset.script = '${mark}';\n`);
  edit('style.css', s => `${s}\n:root{--release:${mark}}\n`);
  edit('catalogue.json', s => { const c = JSON.parse(s); c.hasPart[0].name[0]['@value'] = `Market ${mark}`; for (const l of c.hasPart) l.encoding = l.encoding.filter(e => !e.contentUrl.startsWith('large/')); return JSON.stringify(c); });
  edit('sw.js', s => { const [, list] = s.match(/FILES = (\{.*?\n\});/s), files = Object.fromEntries(Object.keys(JSON.parse(list)).map(n => [n, hash(n)])); return s.replace(/VERSION = '\w+'/, `VERSION = '${mark}'`).replace(list, JSON.stringify(files, null, 1)); });
  return root;
}
const marks = page => page.evaluate(() => [document.documentElement.dataset.page, document.documentElement.dataset.script, getComputedStyle(document.documentElement).getPropertyValue('--release').trim(), document.querySelector('.book[data-l=market] b').textContent.replace('Market ', '')].join(''));
const stored = page => page.evaluate(async () => { const { active } = await navigator.serviceWorker.ready; if (active.state !== 'activated') await new Promise(ok => active.addEventListener('statechange', () => active.state === 'activated' && ok())); });
const ready = page => page.locator('.book').first().waitFor();
const openMarket = page => page.locator('.book[data-l=market]').click();

async function lesson(page) { await page.locator('#go').click(); return steps(page); }
async function steps(page) {
  let steps = 0;
  for (; steps < 20; steps++) {
    await page.locator('#act').or(page.getByText(en('donehead'))).first().waitFor();
    if (await page.getByText(en('donehead')).count()) break;
    const title = await page.locator('.lesson h2').first().innerText(), prompt = await page.locator('.say').count() ? await page.locator('.say').first().innerText() : '', s = market.sents.find(x => canonical(x.t.en) === prompt || canonical(x.t.nl) === prompt);
    if (title === en('q_passage')) await page.locator('.opts button').getByText(market.read.o.en[0], { exact: true }).click();
    else if (title === en('q_build', { t: 'Dutch' })) for (const w of canonical(s.t.nl).replace(/[.,!?]/g, '').split(' ')) await page.locator('#pool button').getByText(tile(w)).first().click();
    else if (title === en('q_speak')) { await page.locator('#self').click(); await page.locator('#y').click(); }
    else await page.locator('#ans').fill(title === en('q_listen') ? said('s2', 'nl') : canonical(canonical(s.t.en) === prompt ? s.t.nl : s.t.en));
    if (await page.locator('#ok').count()) await page.locator('#ok').click();
    await page.locator('.fb.ok').waitFor();
    await page.locator('#nx').click();
    await page.locator('.fb').waitFor({ state: 'detached' });
  }
  return steps;
}
const answers = async page => { await page.locator('#nav a[href="#progress"]').click(); return Number(await page.locator('.nums .big').first().innerText()); };

for (const engine of ['chromium', 'firefox', 'webkit']) {
  // A laptop can lack an engine. In a workflow the test runs all the same and fails, so that no engine drops out unseen.
  const type = playwright[engine], skip = process.env.CI || existsSync(type.executablePath()) ? false : `${engine} is not installed`;
  // Playwright's offline mode stops a page of WebKit before its service worker can answer. There the server alone goes, and the page is told.
  const cut = async (context, page, gone) => { if (engine !== 'webkit') return context.setOffline(gone); await context.addInitScript(g => Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => !g }), gone); };
  const run = (name, body, root = dist, change, count) => test(`${engine}: ${name}`, { skip }, async () => {
    // The browser comes first: a server that waits would keep the run open when an engine is missing.
    const browser = await type.launch(), net = await serve(root === empty ? folder() : root, change, count), context = await browser.newContext({ locale: 'en-GB' }), page = await context.newPage(), errors = [];
    page.setDefaultTimeout(15000);
    page.on('pageerror', e => errors.push(e.message));
    try { await body({ net, context, page, browser }); assert.deepEqual(errors, []); } finally { await browser.close(); await net.stop(); }
  });

  run('after one visit, a whole lesson works with no connection, and every answer is there after a reload', async ({ net, page, context }) => {
    await page.goto(net.home); await ready(page); await openMarket(page); await page.locator('#go').waitFor(); await stored(page);
    await net.stop(); await cut(context, page, true); net.asked.length = 0;
    await page.reload(); await ready(page);
    assert.equal(await page.locator('#offl').innerText(), en('offline'));
    await page.locator('.book[data-l=late]').getByText(en('needsnet')).waitFor();
    await page.locator('.book[data-l=late]').click(); await page.getByText(en('missing')).first().waitFor();
    await openMarket(page);
    const steps = await lesson(page);
    assert.equal(steps, 8);
    await page.reload(); await page.locator('#nav a').first().waitFor();
    assert.equal(await answers(page), steps);
    await page.goto(`${net.home}LICENSES.html`); await page.getByRole('heading', { name: 'Sources and licences' }).waitFor();
    await page.goto(`${net.home}no-such-page`); await page.getByRole('heading', { name: 'Page not found' }).waitFor();
    assert.deepEqual(net.asked, []);
    await net.start(); await cut(context, page, false);
  });

  run('a page is all of one release until the learner asks for the next, and the way back comes the same way', async ({ net, page, context }) => {
    const store = folderStore(net.root), change = page.locator('#fresh button');
    await publish(store, release('A'), A);
    await page.goto(net.home); await ready(page); await stored(page); await page.reload(); await ready(page);
    assert.equal(await marks(page), 'AAAA');
    const next = async (from, to) => {
      await page.reload(); await ready(page); await change.waitFor();
      assert.equal(await change.innerText(), en('fresh'));
      assert.equal(await marks(page), from.repeat(4));
      await page.reload(); await ready(page);
      assert.equal(await marks(page), from.repeat(4), 'a reload keeps the old release');
      const other = await context.newPage(); await other.goto(net.home); await ready(other); assert.equal(await marks(other), from.repeat(4), 'a second page opens the same release'); await change.waitFor();
      await Promise.all([other.waitForEvent('load'), page.waitForEvent('load'), change.click()]); await ready(page); await ready(other);
      assert.equal(await marks(page), to.repeat(4)); assert.equal(await marks(other), to.repeat(4)); await other.close();
      assert.equal(await change.count(), 0);
      assert.deepEqual(await page.evaluate(async () => (await caches.keys()).filter(n => n.startsWith('vocabulator-app-'))), [`vocabulator-app-${to}`]);
    };
    await publish(store, release('B'), B); await next('A', 'B');
    await back(store, A); await next('B', 'A');
  }, empty);

  run('while a release is only half there, the page stays on the old one', async ({ net, page }) => {
    const store = folderStore(net.root), next = release('B');
    await publish(store, release('A'), A);
    await page.goto(net.home); await ready(page); await stored(page); await page.reload(); await ready(page);
    for (const f of ['sw.js', 'style.css']) cpSync(join(next, f), join(net.root, f));
    net.asked.length = 0; await page.reload(); await ready(page);
    const tried = () => net.asked.some(p => p !== '/sw.js');
    for (let i = 0; i < 200 && !tried(); i++) await page.waitForTimeout(50);
    assert.ok(tried(), 'the browser tried the new release'); await page.waitForTimeout(500);
    assert.equal(await marks(page), 'AAAA'); assert.equal(await page.locator('#fresh button').count(), 0);
    await publish(store, next, B); await page.reload(); await page.locator('#fresh button').click(); await page.waitForFunction(() => document.documentElement.dataset.page === 'B'); await ready(page); assert.equal(await marks(page), 'BBBB');
  }, empty);

  run('the way back to a release with no service worker reaches the device too, and the progress stays', async ({ net, page }) => {
    const store = folderStore(net.root), old = release('A');
    rmSync(join(old, 'sw.js')); writeFileSync(join(old, 'app.js'), readFileSync(join(old, 'app.js'), 'utf8').replace(/ serve\(\); (?=\{ const wish)/, ' '));
    await publish(store, old, A); await publish(store, release('B'), B);
    await page.goto(net.home); await ready(page); await stored(page); await page.reload(); await ready(page); assert.equal(await marks(page), 'BBBB');
    await openMarket(page); await lesson(page);
    await back(store, A); await page.reload(); await ready(page); await page.locator('#fresh button').click();
    await page.waitForFunction(() => document.documentElement.dataset.page === 'A'); await ready(page); assert.equal(await marks(page), 'AAAA'); assert.equal(await answers(page), 8);
    await page.reload(); await page.locator('#nav a').first().waitFor();
    assert.deepEqual(await page.evaluate(async () => [(await navigator.serviceWorker.getRegistrations()).length, (await caches.keys()).filter(n => n.startsWith('vocabulator-app-')).length]), [0, 0]);
  }, empty);

  let wrong = false;
  run('a lesson file with one wrong byte is refused, and is not stored', async ({ net, page }) => {
    wrong = true;
    await page.goto(net.home); await ready(page); await openMarket(page);
    await page.locator('.toast').getByText(en('loadfail')).waitFor();
    const kept = () => page.evaluate(async () => (await (await caches.open('vocabulator-packs')).keys()).filter(r => r.url.includes('items-en-GB-nl-NL-market')).length);
    assert.equal(await kept(), 0);
    wrong = false;
    await openMarket(page); await page.locator('#go').waitFor(); assert.equal(await kept(), 1);
    const asked = net.asked.filter(p => p.startsWith('/packs/')).length;
    await page.reload(); await ready(page); await openMarket(page); await page.locator('#go').waitFor();
    assert.equal(net.asked.filter(p => p.startsWith('/packs/')).length, asked, 'a stored lesson file is not asked for again');
  }, dist, name => { if (!wrong || !name.startsWith('packs/items-en-GB-nl-NL-market')) return null; const b = Buffer.from(readFileSync(join(dist, name))); b[100] ^= 1; return b; });

  run('a page whose browser refuses the service worker and its storage works online', async ({ net, page }) => {
    await page.addInitScript(() => { Object.defineProperty(navigator, 'serviceWorker', { get() { throw new DOMException('refused', 'SecurityError'); } }); Object.defineProperty(window, 'caches', { get() { throw new DOMException('refused', 'SecurityError'); } }); });
    await page.goto(net.home); await ready(page); await openMarket(page); assert.equal(await lesson(page), 8); assert.equal(await answers(page), 8);
  });

  run('an embedded page works and stores no app', async ({ net, page }) => {
    await page.goto(`${net.home}?embed=1&list=market`); await page.locator('#go').waitFor(); assert.equal(await lesson(page), 8);
    assert.equal(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length), 0);
  });

  run('with no connection the words of every language come from the service worker, and the end of a lesson offers no list that is not here', async ({ net, page, context }) => {
    const languages = JSON.parse(readFileSync(join(dist, 'catalogue.json'), 'utf8')).inLanguage.map(tag => `languages/${tag}.json`).sort();
    // The app also keeps the last words that it read in its own store. Without those, only the service worker can give them.
    const own = drop => page.evaluate(async drop => { const db = await new Promise(ok => { const r = indexedDB.open('vocabulator'); r.onsuccess = () => ok(r.result); }), t = db.transaction('kv', 'readwrite'), s = t.objectStore('kv'), r = s.getAllKeys(); let names; r.onsuccess = () => { names = r.result.filter(k => k.startsWith('languages/')); if (drop) names.forEach(k => s.delete(k)); }; await new Promise(ok => { t.oncomplete = ok; }); db.close(); return names.sort(); }, drop);
    await page.goto(net.home); await ready(page); await openMarket(page); await page.locator('#go').waitFor(); await stored(page);
    assert.deepEqual(await own(true), languages); assert.deepEqual(await own(false), []);
    await net.stop(); await cut(context, page, true); await page.reload(); await ready(page);
    assert.deepEqual(await own(false), languages);
    await openMarket(page); await lesson(page);
    assert.equal(await page.locator('#a').innerText(), en('fin_on', { x: market.title.en }));
    for (let i = 0; i < 3 && await page.locator('#a').count(); i++) { await page.locator('#a').click(); await page.locator('.lesson .bar').waitFor(); await steps(page); }
    assert.equal(await page.locator('#a').count(), 0); assert.equal(await page.locator('#b').innerText(), en('fin_lists'));
    await net.start(); await cut(context, page, false);
  });

  run('a learner who meets a new release with no connection still has every list and the open lesson, and the new files come later', async ({ net, page, context }) => {
    const swap = to => page.evaluate(async to => { const c = await caches.open('vocabulator-packs'), all = (await c.keys()).map(r => r.url); if (to) for (const u of all.filter(u => /(definitions|levels)-nl-NL|items-en-GB-nl-NL-market/.test(u))) { await c.put(u.replace(/\.[0-9a-f]+\./, `.${to}.`), await c.match(u)); await c.delete(u); } return (await c.keys()).map(r => r.url).filter(u => u.includes('.0123456789.')).length; }, to);
    await page.goto(net.home); await ready(page); await openMarket(page); await page.locator('#go').click(); await page.locator('#ans').fill('half an answer'); await page.waitForTimeout(300); await stored(page);
    // The device holds the files of the release before, under other names.
    assert.equal(await swap('0123456789'), 3); await net.stop(); await cut(context, page, true);
    await page.reload(); await page.locator('#ans').waitFor(); assert.equal(await page.locator('#ans').inputValue(), 'half an answer');
    await page.locator('#nav a[href="#learn"]').click(); await ready(page); await page.locator('.book[data-l=market]').getByText(en('here')).waitFor(); await page.locator('#nav a[href="#words"]').click(); await page.locator('[data-w=market] summary b').getByText(`${market.title.en}, A1`, { exact: true }).waitFor(); await page.locator('#nav a[href="#learn"]').click();
    await openMarket(page); await page.locator('.learnt .tw').first().waitFor(); assert.equal(await lesson(page), 8);
    await net.start(); await cut(context, page, false); await page.reload(); await page.locator('#nav a').first().waitFor(); await page.waitForFunction(async () => !(await (await caches.open('vocabulator-packs')).keys()).some(r => r.url.includes('.0123456789.')));
    await page.locator('#nav a[href="#learn"]').click(); await openMarket(page); await page.locator('.learnt .tw').first().waitFor();
  });

  const totals = memory();
  run('a visit that opens from the service worker counts one time, and one with no connection arrives one time when it is back', async ({ net, page, context }) => {
    const now = Date.now(), today = `D#${day(new Date(now))}`, next = new Date(now + 864e5), tomorrow = `D#${day(next)}`, settle = async check => { for (let i = 0; i < 100 && !check(); i++) await page.waitForTimeout(50); assert.ok(check(), JSON.stringify(totals.t)); await page.waitForTimeout(400); };
    const sent = () => net.asked.filter(p => p === '/signal/count').length;
    await page.goto(net.home); await ready(page); await stored(page); await settle(() => totals.t[today]?.visitors === 1);
    await page.reload(); await ready(page); assert.ok(await page.evaluate(() => !!navigator.serviceWorker.controller)); await page.waitForTimeout(400);
    assert.equal(totals.t[today].visitors, 1); assert.equal(sent(), 1);
    // The next day starts with no connection, and the page is opened two times.
    await page.clock.setFixedTime(next); await net.stop(); await cut(context, page, true);
    for (let i = 0; i < 2; i++) { await page.reload(); await ready(page); await page.waitForTimeout(400); }
    assert.equal(sent(), 1); assert.equal(totals.t[tomorrow], undefined);
    await net.start(); await cut(context, page, false);
    // Only in Chromium does Playwright tell a page that was opened offline that the connection is back.
    if (engine !== 'chromium') await page.evaluate(own => { if (own) Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true }); dispatchEvent(new Event('online')); }, engine === 'webkit');
    await settle(() => totals.t[tomorrow]?.visitors === 1);
    await page.reload(); await ready(page); await page.waitForTimeout(400);
    assert.equal(totals.t[tomorrow].visitors, 1); assert.equal(totals.t[today].visitors, 1); assert.equal(sent(), 2);
  }, dist, undefined, counter({ store: totals }));
}



const chromium = (name, body) => test(name, async () => { const browser = await playwright.chromium.launch(), net = await serve(dist), context = await browser.newContext(), page = await context.newPage(); page.setDefaultTimeout(15000); try { await body({ net, context, page }); } finally { await browser.close(); await net.stop(); } });

chromium('the browser is asked to keep the data after the first finished lesson, one time, and never before', async ({ net, page }) => {
  await page.addInitScript(() => { navigator.storage.persist = async () => { localStorage.asked = Number(localStorage.asked ?? 0) + 1; return false; }; });
  const asked = () => page.evaluate(() => localStorage.asked ?? '0');
  await page.goto(net.home); await ready(page); await openMarket(page); await page.locator('#go').click(); await page.locator('#sk').click(); await page.locator('#nx').waitFor(); assert.equal(await asked(), '0');
  await page.goto(`${net.home}#learn`); await openMarket(page); await lesson(page); assert.equal(await asked(), '1');
  await page.reload(); await ready(page); await openMarket(page); await lesson(page); assert.equal(await asked(), '1');
});

chromium('lesson files and progress that an earlier version kept in IndexedDB are still there, and are not asked for again', async ({ net, page }) => {
  await page.goto(`${net.home}LICENSES.html`);
  const wanted = JSON.parse(readFileSync(join(dist, 'catalogue.json'), 'utf8')), names = [...wanted.encoding.filter(e => /^(definitions|levels)-nl/.test(e.name)), ...wanted.hasPart[0].encoding.filter(e => /^(lexicon-(en-GB|nl-NL)|items-en-GB-nl-NL)-/.test(e.name))].map(e => e.contentUrl);
  await page.evaluate(async files => { const db = await new Promise(ok => { const r = indexedDB.open('vocabulator', 2); r.onupgradeneeded = () => ['packs', 'log', 'kv', 'text'].forEach(s => r.result.createObjectStore(s)); r.onsuccess = () => ok(r.result); }); const t = db.transaction(['packs', 'kv'], 'readwrite'); for (const [u, text] of files) t.objectStore('packs').put(text, u); t.objectStore('kv').put({ ui: 'en', home: 'en', target: 'nl', offline: true, dev: 'abcdefgh' }, 'settings'); await new Promise(ok => { t.oncomplete = ok; }); db.close(); }, names.map(u => [u, readFileSync(join(dist, u), 'utf8')]));
  await page.goto(net.home); await ready(page); await openMarket(page); await page.locator('#go').waitFor();
  // The corrections are new to such a device.
  assert.deepEqual(net.asked.filter(p => p.startsWith('/packs/') && !p.includes('/corrections.')), []); assert.equal(await page.locator('#offl').isVisible(), false);
  assert.deepEqual(await page.evaluate(async () => { const db = await new Promise(ok => { const r = indexedDB.open('vocabulator'); r.onsuccess = () => ok(r.result); }), t = db.transaction(['packs', 'kv']), all = (s, f) => new Promise(ok => { const r = f(t.objectStore(s)); r.onsuccess = () => ok(r.result); }); const left = await all('packs', o => o.count()), s = await all('kv', o => o.get('settings')); return [left, s.dev, 'offline' in s]; }), [0, 'abcdefgh', false]);
});

chromium('a list that the next release changed comes back to the device by itself', async ({ net, page }) => {
  await page.goto(net.home); await ready(page); await openMarket(page); await page.locator('#go').waitFor();
  const swap = () => page.evaluate(async () => { const c = await caches.open('vocabulator-packs'), old = (await c.keys()).find(r => r.url.includes('items-en-GB-nl-NL-market')), url = old.url.replace(/\.[0-9a-f]+\./, '.0123456789.'); await c.put(url, await c.match(old)); await c.delete(old); await c.put(new URL('packs/gone.0123456789.json', location), new Response('x')); return (await c.keys()).length; });
  const before = await swap();
  await page.reload(); await ready(page); await page.waitForFunction(async n => { const k = await (await caches.open('vocabulator-packs')).keys(); return k.length === n - 1 && !k.some(r => r.url.includes('0123456789')); }, before);
});

chromium('nothing of /signal and nothing of another origin is answered from a store', async ({ net, page }) => {
  await page.goto(net.home); await ready(page); await stored(page); await page.reload(); await ready(page); net.asked.length = 0;
  for (let i = 0; i < 2; i++) await page.evaluate(() => fetch('/signal/count').catch(() => {}));
  assert.deepEqual(net.asked.filter(p => p.startsWith('/signal')), ['/signal/count', '/signal/count']);
  const all = await page.evaluate(async () => (await Promise.all((await caches.keys()).map(async n => (await (await caches.open(n)).keys()).map(r => r.url)))).flat());
  assert.ok(all.length > 20); assert.deepEqual(all.filter(u => !u.startsWith(net.home) || u.includes('/signal')), []);
});
