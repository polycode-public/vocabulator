// What leaves the device over a whole lesson, a download of the course, a share in each of the three ways, an import and a counted visit.
// The server of this test writes down each request that reaches it, from the pages and from the service worker.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright';
import { canonical, isLink, NS } from '../../app/core.js';
import { day } from '../../app/count.js';
import { make, UI } from '../../app/strings.js';
import { lists } from '../../build/content.mjs';
import { typeOf } from '../../publish/types.mjs';
import { memory } from '../../signal/counts.mjs';
import { make as counter } from '../../signal/handler.mjs';

const dist = new URL('../../dist/', import.meta.url), en = make('en'), market = lists.find(l => l.id === 'market'), TYPED = 'mijn buurvrouw Ana7 zegt ja';
let browser;
before(async () => { browser = await chromium.launch(); });
after(() => browser?.close());

// Chromium sends these by itself, and a page cannot change what they say. Any other header is one that the app set.
const OF_THE_BROWSER = new Set(['host', 'connection', 'accept', 'accept-encoding', 'accept-language', 'user-agent', 'sec-ch-ua', 'sec-ch-ua-mobile', 'sec-ch-ua-platform', 'sec-fetch-site', 'sec-fetch-mode', 'sec-fetch-dest', 'sec-fetch-user', 'sec-fetch-storage-access', 'sec-purpose', 'purpose', 'priority',
  'upgrade-insecure-requests', 'referer', 'origin', 'cache-control', 'pragma', 'if-none-match', 'if-modified-since', 'service-worker', 'service-worker-navigation-preload', 'content-type', 'content-length']);
const one = (...values) => v => values.includes(v), yes = one(true, false), few = v => Number.isInteger(v) && v >= 1 && v <= 50;
const COUNT = { d: v => v === day(), visit: { new: yes, week: yes, month: yes, course: one('en-nl'), app: one('en'), brand: one('vocabulator'), from: one('browser') }, n: { lesson: few, download: few, quirk: few, share: few, report: few } };
const strange = (value, rule, at) => (typeof rule === 'function' ? (rule(value) ? [] : [at]) : !rule || !value || typeof value !== 'object' ? [at] : Object.keys(value).flatMap(k => strange(value[k], rule[k], `${at}.${k}`)));
const forms = text => [text, encodeURIComponent(text), new URLSearchParams({ x: text }).toString().slice(2), JSON.stringify(text).slice(1, -1), ...['base64', 'base64url'].map(f => Buffer.from(text).toString(f).replace(/=+$/, ''))];

/** What a request holds that it should not. `secrets` are texts that belong to the learner, each with its name. */
function leaks({ method, url, headers, body }, secrets, home) {
  const found = [], at = new URL(url, home), name = `${method} ${at.pathname}`;
  if (at.origin !== new URL(home).origin) return [`${url}: another host`];
  if (at.search || at.hash) found.push(`${name}: the address has ${at.search || at.hash}`);
  const file = at.pathname === '/' ? 'index.html' : at.pathname.slice(1), count = name === 'POST /signal/count';
  if (!count && (method !== 'GET' || !existsSync(new URL(file, dist)))) found.push(`${name}: this is not a file of the site`);
  for (const key of Object.keys(headers)) if (!OF_THE_BROWSER.has(key)) found.push(`${name}: the header ${key}`);
  // A file of the site can be asked for by another file of it, and that address holds nothing more.
  if (headers.referer) { const from = new URL(headers.referer), by = from.pathname === '/' ? 'index.html' : from.pathname.slice(1); if (from.origin !== at.origin || from.search || from.hash || !existsSync(new URL(by, dist))) found.push(`${name}: the header referer is ${headers.referer}`); }
  if (count) { let m; try { m = JSON.parse(body); } catch { m = null; } found.push(...strange(m, COUNT, 'message').map(x => `${name}: ${x}`)); } else if (body) found.push(`${name}: a body`);
  const all = [at.href, JSON.stringify(headers), body].join('\n');
  for (const [what, text] of Object.entries(secrets)) if (forms(text).some(f => all.includes(f))) found.push(`${name}: ${what}`);
  return found;
}

/** The site, with `change` to put a fault in app.js, and every request that it gets. */
async function serve(t, change = s => s) {
  const requests = [], store = memory(), count = counter({ store });
  const server = createServer(async (q, r) => {
    let body = '';
    for await (const part of q) body += part;
    requests.push({ method: q.method, url: q.url, headers: q.headers, body });
    const path = new URL(q.url, 'http://x').pathname, file = new URL(`.${path === '/' ? '/index.html' : path}`, dist);
    if (path.startsWith('/signal')) { const a = await count({ requestContext: { http: { method: q.method } }, rawPath: path, body }); return r.writeHead(a.statusCode).end(); }
    if (!existsSync(file)) return r.writeHead(404).end();
    r.writeHead(200, { 'content-type': typeOf(file.pathname) }).end(path === '/app.js' ? change(readFileSync(file, 'utf8')) : readFileSync(file));
  });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  t.after(() => { server.closeAllConnections(); server.close(); });
  return { home: `http://localhost:${server.address().port}/`, requests, store };
}

async function device(t, site, hash = '') {
  const context = await browser.newContext({ locale: 'en-GB' }), page = await context.newPage();
  t.after(() => context.close());
  page.setDefaultTimeout(10000);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  // A request to another host never leaves this machine, and it is written down. So is a socket.
  await context.route(u => !u.href.startsWith(site.home) && !u.protocol.startsWith('blob'), r => { const q = r.request(); site.requests.push({ method: q.method(), url: q.url(), headers: {}, body: q.postData() ?? '' }); return r.abort(); });
  page.on('websocket', s => site.requests.push({ method: 'SOCKET', url: s.url(), headers: {}, body: '' }));
  await page.goto(site.home + hash);
  await page.locator('#nav a').first().waitFor();
  return page;
}
const go = (page, view) => page.locator(`#nav a[href="#${view}"]`).click();

/** One whole lesson. The first written answer is wrong, and its text is in no lesson file. */
async function lesson(page) {
  let wrong = false;
  await page.locator('[data-l=market]').click();
  await page.locator('#go').click();
  for (let i = 0; i < 20; i++) {
    await page.locator('#act').or(page.getByText(en('donehead'))).first().waitFor();
    if (await page.getByText(en('donehead')).count()) return;
    const title = await page.locator('.lesson h2').first().innerText(), prompt = await page.locator('.say').count() ? await page.locator('.say').first().innerText() : '', s = market.sents.find(x => [x.t.en, x.t.nl].some(y => canonical(y) === prompt));
    let mark = 'ok';
    if (title === en('q_passage')) await page.locator('.opts button').getByText(market.read.o.en[0], { exact: true }).click();
    else if (title === en('q_build', { t: 'Dutch' })) for (const w of canonical(s.t.nl).replace(/[.,!?]/g, '').split(' ')) await page.locator('#pool button').getByText(w, { exact: true }).first().click();
    else if (title === en('q_speak')) { await page.locator('#self').click(); await page.locator('#y').click(); }
    else if (!wrong && title === en('q_write', { t: 'Dutch' })) { wrong = true; mark = 'no'; await page.locator('#ans').fill(TYPED); }
    else await page.locator('#ans').fill(canonical(canonical(s.t.en) === prompt ? s.t.nl : s.t.en));
    if (await page.locator('#ok').count()) await page.locator('#ok').click();
    await page.locator(`.fb.${mark}`).waitFor();
    await page.locator('#nx').click();
    await page.locator('.fb').waitFor({ state: 'detached' });
  }
  assert.fail('the lesson did not end');
}

/** The whole journey: a counted visit, a lesson, "Download all", a share in three ways, and an import of each on a new device. Gives the leaks. */
async function journey(t, change) {
  const site = await serve(t, change), page = await device(t, site), secrets = { 'what the learner typed': TYPED };
  await lesson(page);
  await go(page, 'learn'); await page.locator('#dl').click(); await page.getByText(en('allhere'), { exact: true }).waitFor();
  await go(page, 'share');
  await page.locator('#cp').click();
  const link = await page.evaluate(() => navigator.clipboard.readText()), [, hash] = link.split('#');
  assert.ok(isLink(link) && hash.startsWith('s2.'));
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#sf').click()]), path = await download.path(), file = readFileSync(path, 'utf8'), statements = file.trim().split('\n').map(l => JSON.parse(l));
  assert.ok(statements.length >= 9 && statements.every(s => s.object.id.startsWith(NS)));
  // The app draws the code from the same log. The test reads it from a page, because a picture gives no text.
  const code = await page.evaluate(async text => { const C = await import('/core.js'), cat = await (await fetch('/catalogue.json')).json(); return C.bookmark(await C.fromText(text), 'en-GB-nl-NL', cat.hasPart.map(p => ({ id: p.identifier, n: p.position, steps: p.steps }))); }, file);
  Object.assign(secrets, { 'the link': hash.split('.').at(-1), 'the code': code.split('.').at(-1), 'the number of the device': statements[0].actor.account.name });
  for (const s of statements) Object.assign(secrets, { [`the answer ${s.id}`]: s.id, [`the question ${s.object.id}`]: s.object.id.slice((`${NS}item/`).length), [`the time ${s.timestamp}`]: s.timestamp });
  for (const x of [hash, code]) { const other = await device(t, site, `#${x}`); await other.locator('#ad').click(); await other.locator('.toast').getByText(en('sh_done')).waitFor(); assert.equal(new URL(other.url()).hash, '#share'); }
  const third = await device(t, site); await go(third, 'share'); await third.locator('#im').setInputFiles({ name: 'progress.txt', mimeType: 'text/plain', buffer: Buffer.from(file) }); await third.locator('#ad').click(); await third.locator('.toast').getByText(en('sh_done')).waitFor();
  await go(third, 'progress'); assert.equal(Number(await third.locator('.nums .big').first().innerText()), statements.length);
  const totals = () => site.store.t[`D#${day()}`] ?? {};
  for (let i = 0; i < 60 && !(totals().visitors === 4 && totals().lesson && totals().share); i++) await page.waitForTimeout(50);
  return { leaks: [...new Set(site.requests.flatMap(r => leaks(r, secrets, site.home)))], requests: site.requests, totals: totals() };
}

test('a lesson, a download of the course, a share in three ways, an import and a counted visit send no progress, no answer and no fingerprint', async t => {
  const { leaks: found, requests, totals } = await journey(t);
  assert.deepEqual(found, []);
  assert.deepEqual([totals.visitors, totals.lesson, totals.share], [4, 1, 1]);
  const sent = new Set(requests.map(r => new URL(r.url, 'http://x').pathname));
  for (const path of ['/', '/app.js', '/sw.js', '/catalogue.json', '/signal/count', ...UI.map(l => `/text/${l}.json`)]) assert.ok(sent.has(path), path);
  for (const pack of ['items-en-GB-nl-NL-market', 'items-en-GB-nl-NL-late', 'posts-en-GB-nl-NL', 'corrections']) assert.ok([...sent].some(p => p.startsWith(`/packs/${pack}.`)), pack);
});

// Each fault goes into the code of the app, where it records an answer. A fault that is not found fails this test.
const AT = 'log = r.log; await write([r.event]);', seed = code => s => { assert.equal(s.split(AT).length, 2); return s.replace(AT, `${AT} ${code}`); };
for (const [name, code, expected] of [
  ['the question in an address', "fetch('/catalogue.json?i=' + encodeURIComponent(body.item || ''));", /the address has \?i=/],
  ['the number of the device in a header', "fetch('/catalogue.json', { headers: { 'x-app': set.dev } });", /the header x-app/],
  ['the time of an answer in a count', "navigator.sendBeacon('/signal/count', JSON.stringify({ d: r.event.timestamp }));", /message\.d/],
  ['the screen in a count', "fetch('/signal/count', { method: 'POST', body: JSON.stringify({ d: K.day(), visit: { screen: screen.width } }) });", /message\.visit\.screen/],
  ['an answer to another host', "fetch('https://example.org/' + r.event.id, { mode: 'no-cors' }).catch(() => {});", /example\.org.*another host/],
]) test(`a planted leak is found: ${name}`, async t => { const { leaks: found } = await journey(t, seed(code)); assert.ok(found.some(f => expected.test(f)), found.join('\n')); });

test('a planted leak is found: what the learner typed, hidden in a file name in base64', () => {
  const request = { method: 'GET', url: `/packs/${Buffer.from(TYPED).toString('base64url')}`, headers: {}, body: '' };
  assert.ok(leaks(request, { 'what the learner typed': TYPED }, 'http://localhost/').some(f => /what the learner typed/.test(f)));
});

test('the privacy page opens with no connection, and it names each route of the site that takes a message', async t => {
  const site = await serve(t), page = await device(t, site);
  await page.evaluate(async () => { const { active } = await navigator.serviceWorker.ready; if (active.state !== 'activated') await new Promise(ok => active.addEventListener('statechange', ok, { once: true })); });
  await page.reload(); await page.locator('#nav a').first().waitFor();
  await page.context().setOffline(true);
  await page.goto(`${site.home}privacy.html`);
  assert.equal(await page.locator('h1').innerText(), 'Your privacy');
  const text = await page.locator('main').innerText();
  for (const word of ['A count of visits', 'A report of a question', 'A request for a language', '90 days', 'YouTube', 'Polycode Limited', 'Count my visits', 'Erase all progress', 'Remove all lessons']) assert.ok(text.includes(word), word);
  // The page names two buttons and a switch, and they have these names in the app.
  assert.deepEqual([en('erase'), en('removeall'), en('ct_t').split(':')[0]], ['Erase all progress', 'Remove all lessons', 'Count my visits']);
  assert.doesNotMatch(readFileSync(new URL('privacy.html', dist), 'utf8'), /[\w.]+@[\w-]+\.\w+/);
});
