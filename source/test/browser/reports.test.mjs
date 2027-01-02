// Reports, requests and corrections, with the real functions of /signal and two releases of the site.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as C from '../../app/core.js';
import { typeOf } from '../../publish/types.mjs';
import { make } from '../../signal/ask.mjs';
import { memory } from '../../signal/reports.mjs';
import { answers, COURSE, device, dist, en, ENGINES, lists, site, view } from './helper.mjs';

const s = site('chromium', 'firefox', 'webkit'), made = [], DAY = 864e5, TODAY = Date.now(), sha = b => createHash('sha256').update(b).digest('hex');
after(() => made.forEach(f => rmSync(f, { recursive: true, force: true })));

/** A release of the site with these corrections. Its service worker names the changed files, as the build does. */
function release(changes = [], reports = {}) {
  const root = mkdtempSync(join(tmpdir(), 'reports-')), at = f => join(root, f);
  made.push(root); cpSync(fileURLToPath(dist), root, { recursive: true });
  const cat = JSON.parse(readFileSync(at('catalogue.json'), 'utf8')), file = cat.encoding.find(e => e.name === 'corrections'), body = JSON.stringify({ format: 1, license: file.license, changes, reports });
  rmSync(at(file.contentUrl));
  Object.assign(file, { sha256: sha(body), contentSize: Buffer.byteLength(body), contentUrl: `packs/corrections.${sha(body).slice(0, 10)}.json` });
  writeFileSync(at(file.contentUrl), body); writeFileSync(at('catalogue.json'), JSON.stringify(cat));
  const sw = readFileSync(at('sw.js'), 'utf8'), old = sw.match(/"catalogue\.json": "(\w+)"/)[1];
  writeFileSync(at('sw.js'), sw.replace(old, sha(readFileSync(at('catalogue.json')))).replace(/VERSION = '\w+'/, `VERSION = '${sha(body).slice(0, 16)}'`));
  return root;
}
/** An address with the functions behind /signal. `hold` is a promise that the corrections wait for. `how` is "ok", "lost" (the message arrives and its answer does not), or a status. */
async function address(t, root = release()) {
  const store = memory(), handle = make({ store }), net = { root, how: 'ok', store, got: [] };
  const server = createServer(async (q, r) => {
    const path = new URL(q.url, 'http://x').pathname;
    if (path === '/signal/count') return r.writeHead(204).end();
    if (path.startsWith('/signal/')) {
      let body = ''; for await (const part of q) body += part;
      net.got.push([path, body]);
      if (typeof net.how === 'number') return r.writeHead(net.how).end();
      const { statusCode } = await handle({ rawPath: path, requestContext: { http: { method: q.method } }, body });
      if (net.how === 'lost') return r.destroy();
      return r.writeHead(statusCode).end();
    }
    const name = path === '/' ? 'index.html' : path.slice(1), file = join(net.root, name);
    if (!existsSync(file)) return r.writeHead(404).end();
    if (name.startsWith('packs/corrections')) await net.hold;
    r.writeHead(200, { 'content-type': typeOf(name), 'cache-control': name.startsWith('packs/') ? 'max-age=31536000, immutable' : 'no-cache' }).end(readFileSync(file));
  });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  t.after(() => { server.close(); server.closeAllConnections(); });
  return Object.assign(net, { url: `http://localhost:${server.address().port}/`, browsers: s.browsers });
}
/** Waits until the device has the app of this release. A device without it takes the next release at once, and then it is never told of a new one. */
const holds = page => page.waitForFunction(async () => (await navigator.serviceWorker.getRegistration())?.active?.state === 'activated', null, { timeout: 30_000 });
const until = async (check, what, most = 8000) => { for (const end = Date.now() + most; Date.now() < end;) { if (await check()) return; await new Promise(ok => setTimeout(ok, 50)); } assert.fail(what); };
/** Brings a device to the next release. The learner presses the button, or the browser changes by itself when the last page of the old release has closed. */
const renew = (page, here, what) => until(async () => { const b = page.locator('#fresh button'); if (await b.count()) await b.click({ timeout: 1000 }).catch(() => {}); return here(); }, what, 30_000);
const next = async page => { await page.locator('#nx').click(); await page.locator('#nx').waitFor({ state: 'detached' }); await page.locator('.lesson #act').waitFor(); };
/** Goes to the step "Write this in Dutch: How much does this cost?" of a new device. */
async function toWrite(page) { await page.locator('.book[data-l=market]').click(); await page.locator('#go').click(); for (let i = 0; i < 2; i++) { await page.locator('#sk').click(); await next(page); } assert.match(await page.locator('.say').innerText(), /How much does this cost/); }
const stored = page => page.evaluate(() => new Promise(ok => { const r = indexedDB.open('vocabulator'); r.onsuccess = () => { const q = r.result.transaction('kv').objectStore('kv').get('sent'); q.onsuccess = () => { r.result.close(); ok(q.result ?? []); }; }; }));
const number = async page => { await view(page, 'share'); return page.locator('#fp').innerText(); };
const fix = (kind, more = {}) => ({ id: 'market-price', kind, list: 'market', step: 's1-write', course: COURSE, direction: 'write', ...(kind === 'accept' ? { answer: 'Wat is de prijs?' } : {}), ...more });

for (const [engine, absent] of ENGINES) test(`${engine}: a report made with no connection arrives one time, gets its outcome in the next release, and the old answer counts as right on both devices`, { skip: absent, timeout: 90_000 }, async t => {
  const net = await address(t), { page, context } = await device(t, net, { engine, setup: c => c.clock.setFixedTime(TODAY - 2 * DAY) });
  // A file that is not the one of the release keeps the service worker from ever being ready.
  await holds(page);
  await toWrite(page);
  await page.locator('#ans').fill('Wat is de prijs?');
  await page.locator('#ok').click();
  await page.locator('.fb.no').waitFor();

  await context.setOffline(true);
  await page.locator('#rp').click();
  const shown = await page.locator('#rt').textContent(), message = JSON.parse(shown);
  assert.deepEqual({ ...message, id: '' }, { id: '', item: `${COURSE}/market-s1-write/1`, answer: 'Wat is de prijs?', reason: 'my-answer' });
  await page.locator('#rs').click();
  await page.getByText(en('rp_done'), { exact: true }).waitFor();
  assert.deepEqual(net.got, []);
  // The page closes, and the first answer of the server is lost.
  await page.close();
  net.how = 'lost';
  await context.setOffline(false);
  const again = await context.newPage();
  await again.goto(net.url);
  await until(() => net.got.length > 0, 'the report goes out when the app opens');
  await until(async () => (await stored(again))[0].lost === true, 'the device saw no answer');
  net.how = 'ok';
  await again.reload();
  await until(async () => (await stored(again))[0].state === 'sent', 'the report goes again');
  // A browser can send a message again by itself after a cut. Each one is the same, so the server keeps one.
  assert.ok(net.got.length >= 2);
  for (const x of net.got) assert.deepEqual(x, ['/signal/report', shown]);
  assert.deepEqual(Object.keys(net.store.reports), [message.id]);

  // A second device has the answer as it was, from a link of before the correction.
  const before = await number(again), old = (await again.locator('#lk').innerText()).split('#')[1];
  const { page: other, context: otherContext } = await device(t, net, { engine, path: `#${old}`, setup: c => c.clock.setFixedTime(TODAY - DAY) });
  await other.locator('#ad').click();
  await other.locator('.toast').waitFor();
  assert.equal(await number(other), before);
  const sent = net.got.length;

  await holds(other);
  net.root = release([fix('accept')], { [message.id]: { outcome: 'accept', change: 'market-price' } });
  for (const [c, p] of [[context, again], [otherContext, other]]) { await c.clock.setFixedTime(TODAY); await p.goto(net.url); await p.locator('.book').first().waitFor(); await renew(p, () => p.evaluate(sha => new Promise(ok => { const r = indexedDB.open('vocabulator'); r.onsuccess = () => { const q = r.result.transaction('kv').objectStore('kv').get('fixes'); q.onsuccess = () => { r.result.close(); ok(q.result?.changes?.length === 1); }; }; })).catch(() => false), 'the corrections are here'); }
  await until(async () => (await again.locator('#news').count()) > 0, 'the notice');
  assert.ok((await again.locator('#news').innerText()).includes(en('oc_accept')));
  await view(again, 'progress');
  assert.match(await again.locator('.nums').innerText(), /^1\s+answers?\s+100%/);
  const now = await number(again);
  assert.notEqual(now, before);
  const news = (await again.locator('#lk').innerText()).split('#')[1];
  await view(other, 'share');
  await other.locator('#pa').fill(news);
  await other.locator('#ad').click();
  await until(async () => (await other.locator('#fp').innerText()) === now, 'both devices show the same number');
  await again.goto(net.url);
  await again.locator('.book').first().waitFor();
  assert.equal(await again.locator('#news').count(), 0, 'the notice comes one time');
  assert.equal(await number(again), now, 'the correction is applied one time');
  await view(again, 'more');
  assert.ok((await again.locator('#bx').innerText()).includes(en('oc_accept')));
  assert.equal(net.got.length, sent, 'nothing went after the answer came');
});

/** Ours alone: nobody reported these faults. The first stands in this release, and the second is one that a release could hold. */
test('a fault that we found: the old answer is right on the next day, a withdrawn passage is asked no more and keeps its place, and two devices agree', { timeout: 90_000 }, async t => {
  const own = C.changesIn(JSON.parse(readFileSync(new URL(JSON.parse(readFileSync(new URL('catalogue.json', dist), 'utf8')).encoding.find(e => e.name === 'corrections').contentUrl, dist), 'utf8'))), gone = { id: 'late-passage', kind: 'withdraw', list: 'late', step: 'passage-passage', course: COURSE, direction: 'passage' };
  assert.ok(own.some(c => c.list === 'firstday' && c.course === COURSE && c.step === 's2-read'));
  const steps = id => lists.find(l => l.id === id).steps, before = id => steps(id).slice(0, steps(id).indexOf(id === 'late' ? 'passage-passage' : 's2-read')).map(x => [`${id}-${x}`, 'ok']);
  const net = await address(t, release()), { page, context } = await device(t, net, { log: answers(...before('firstday'), ...before('late')), setup: c => c.clock.setFixedTime(TODAY) });
  await holds(page);
  await page.locator('.book[data-l=firstday]').click(); await page.locator('#go').click();
  assert.equal(await page.locator('.say').innerText(), 'Ik werk op dit kantoor');
  await page.locator('#ans').fill('I work at this office'); await page.locator('#ok').click(); await page.locator('.fb.no').waitFor(); await page.locator('#nx').click(); await page.locator('#stop').click();
  // The step after the last answer of `late` is the passage, and this release still asks it.
  const first = async p => { await view(p, 'learn'); await p.locator('.book[data-l=late]').click(); await p.locator('#go').click(); await p.locator('.lesson #act').waitFor(); const passage = await p.locator('.opts').count(); await p.locator('#stop').click(); return passage; };
  assert.equal(await first(page), 1);
  await view(page, 'share'); const old = (await page.locator('#lk').innerText()).split('#')[1], was = await page.locator('#fp').innerText();
  const { page: other, context: otherContext } = await device(t, net, { path: `#${old}`, setup: c => c.clock.setFixedTime(TODAY) });
  await other.locator('#ad').click(); await other.locator('.toast').waitFor(); assert.equal(await number(other), was);

  await holds(other);
  net.root = release([...own, gone]);
  const open = async (c, p, at) => { await c.clock.setFixedTime(at); await p.goto(net.url); await p.locator('.book').first().waitFor(); };
  const marks = p => p.evaluate(() => new Promise(ok => { const r = indexedDB.open('vocabulator'); r.onsuccess = () => { const q = r.result.transaction('log').objectStore('log').getAll(); q.onsuccess = () => { r.result.close(); ok(q.result.length); }; }; })), count = await marks(page);
  for (const [c, p] of [[context, page], [otherContext, other]]) { await open(c, p, TODAY); await renew(p, () => p.evaluate(n => new Promise(ok => { const r = indexedDB.open('vocabulator'); r.onsuccess = () => { const q = r.result.transaction('kv').objectStore('kv').get('fixes'); q.onsuccess = () => { r.result.close(); ok(q.result?.changes?.length === n); }; }; }), own.length + 1).catch(() => false), 'the corrections are here'); }
  assert.equal(await marks(page), count, 'the answer of today waits');
  for (const [c, p] of [[context, page], [otherContext, other]]) await open(c, p, TODAY + DAY);
  await until(async () => (await marks(page)) === count + 2, 'the old mark is taken back, and the answer is marked right');
  await page.reload(); await page.locator('.book').first().waitFor();
  await view(page, 'progress'); assert.match(await page.locator('.nums').innerText(), /100%/);
  for (const p of [page, other]) assert.equal(await first(p), 0);
  await view(page, 'share'); const news = (await page.locator('#lk').innerText()).split('#')[1], now = await page.locator('#fp').innerText(); assert.notEqual(now, was);
  await view(other, 'share'); await other.locator('#pa').fill(news); await other.locator('#ad').click(); await until(async () => (await other.locator('#fp').innerText()) === now, 'both devices show the same number');
  const log = C.append([], '0a1b2c3d', C.answered({ item: `${COURSE}/late-passage-passage/1`, res: 'ok', why: 'exact' }), TODAY).log, L = C.withdraw(structuredClone(lists), [gone]); assert.equal(C.fold(log, L).total, 0); assert.deepEqual(L.find(l => l.id === 'late').steps, steps('late'));
});

/** A new device whose corrections arrive when `arrive` is called. `changes` are in that file. */
async function late(t, engine, changes, path = '') {
  const net = await address(t, release(changes)); let open; net.hold = new Promise(ok => { open = ok; });
  const { page } = await device(t, net, { engine, path });
  const arrive = async () => { open(); await until(() => page.evaluate(n => new Promise(ok => { const r = indexedDB.open('vocabulator'); r.onsuccess = () => { const q = r.result.transaction('kv').objectStore('kv').get('fixes'); q.onsuccess = () => { r.result.close(); ok(q.result?.changes?.length === n); }; }; }), changes.length), 'the corrections are here'); await page.waitForTimeout(400); };
  return { page, arrive };
}
for (const [engine, absent] of ENGINES) test(`${engine}: the corrections of a first visit take no tap and no text away`, { skip: absent, timeout: 60_000 }, async t => {
  const gone = fix('withdraw'), same = (page, css) => page.evaluate(q => document.querySelector(q) === window.seen, css), see = (page, css) => page.evaluate(q => { window.seen = document.querySelector(q); }, css);
  // An accepted answer changes nothing that a new device shows, so the page stays as it is.
  { const { page, arrive } = await late(t, engine, [fix('accept')]); await see(page, '.book'); await arrive(); assert.ok(await same(page, '.book'), 'the page is not drawn again'); }
  // A withdrawn question does: the list has one exercise less.
  { const { page, arrive } = await late(t, engine, [gone]), card = page.locator('.book[data-l=market] .st'); assert.equal(await card.innerText(), en('itemsn', { n: 12 })); await arrive(); assert.equal(await card.innerText(), en('itemsn', { n: 11 })); }
  // A tap that has begun ends on its button.
  { const { page, arrive } = await late(t, engine, [gone]), b = await page.locator('.nowl').boundingBox(); await page.mouse.move(b.x + 40, b.y + 40); await page.mouse.down(); await arrive(); await page.mouse.up(); await page.locator('#go').waitFor(); }
  // Text in a field, and a choice that is half made.
  { const { page, arrive } = await late(t, engine, [gone], '#share'); await page.locator('#pa').pressSequentially('half a li'); await see(page, '#pa'); await arrive(); await page.locator('#pa').pressSequentially('nk'); assert.ok(await same(page, '#pa')); assert.equal(await page.locator('#pa').inputValue(), 'half a link'); }
  { const { page, arrive } = await late(t, engine, [gone], '#more'); await page.locator('#ls2').selectOption('cy'); await page.locator('#lg2').waitFor(); await arrive(); assert.equal(await page.locator('#ls2').inputValue(), 'cy'); await page.locator('#lg2').click(); await page.locator('#bx').waitFor(); }
  // A definition that is open.
  { const { page, arrive } = await late(t, engine, [gone], '#words'); await page.locator('.w .tw').first().click(); await page.locator('#sheet').waitFor(); await arrive(); assert.equal(await page.locator('#sheet').count(), 1); }
});

test('the learner sees each field before it goes, can leave the answer out, and picks one of three reasons', async t => {
  const net = await address(t), { page } = await device(t, net);
  await toWrite(page);
  await page.locator('#ans').fill('Ana kost dit');
  await page.locator('#ok').click();
  await page.locator('#rp').click();
  const text = async () => JSON.parse(await page.locator('#rt').textContent()), box = await page.locator('#rb').innerText();
  for (const k of ['rp_warn', 'rp_goes', 'rp_count']) assert.ok(box.includes(en(k)), k);
  assert.equal(await page.locator('#rb input[type=text], #rb textarea').count(), 0);
  assert.equal((await text()).answer, 'Ana kost dit');
  await page.locator('#ra').uncheck();
  assert.equal((await text()).answer, '');
  for (const reason of ['question', 'other', 'my-answer', 'other']) { await page.locator(`[data-w=${reason}]`).click(); assert.equal((await text()).reason, reason); }
  await page.locator('#rs').click();
  await until(() => net.got.length === 1, 'the report goes');
  assert.doesNotMatch(net.got[0][1], /Ana/);
  assert.equal(Object.values(net.store.reports)[0].reason, 'other');
});

test('each kind of step has the button, after a right and after a wrong answer, and the server takes each item', async t => {
  const net = await address(t), { page } = await device(t, net, { voices: ['nl-NL'] });
  await page.locator('.book[data-l=market]').click();
  await page.locator('#go').click();
  for (let i = 0; i < 8; i++) {
    await page.locator('.lesson #act').waitFor();
    if (i % 2 || !await page.locator('#ans').count()) await page.locator('#sk').click(); else { await page.locator('#ans').fill('Hoeveel kost dit?'); await page.locator('#ok').click(); }
    await page.locator('#rp').click();
    await page.locator('#rs').click();
    await page.getByText(en('rp_done'), { exact: true }).waitFor();
    await next(page);
  }
  await until(() => net.got.length === 8, 'eight reports');
  assert.equal(Object.keys(net.store.reports).length, 8);
});

test('a report waits after a full day and after a fault of the server, and any other refusal is told and dropped', async t => {
  const net = await address(t), { page } = await device(t, net, { setup: c => c.clock.setFixedTime(TODAY) }), send = async () => { await page.locator('#rp').click(); await page.locator('#rs').click(); await page.getByText(en('rp_done'), { exact: true }).waitFor(); };
  await page.locator('.book[data-l=market]').click();
  await page.locator('#go').click();
  for (const [how, state] of [[429, 'wait'], [503, 'wait'], [400, 'failed']]) { net.how = how; await page.locator('#sk').click(); await send(); const n = net.got.length; await until(() => net.got.length >= 1 && net.got.length >= n, 'it was tried'); await until(async () => { const e = (await stored(page)).at(-1); return e.state === state && (state === 'failed' || e.after > TODAY); }, `${how}`); await next(page); }
  await view(page, 'more');
  const text = await page.locator('#bx').innerText();
  assert.ok(text.includes(en('bx_wait')) && text.includes(en('bx_failed')));
  await view(page, 'learn');
  assert.ok((await page.locator('#news').innerText()).includes(en('bx_failed')));
  net.how = 'ok'; net.got.length = 0;
  await page.reload();
  await page.locator('.book').first().waitFor();
  await page.waitForTimeout(400);
  assert.equal(net.got.length, 0, 'neither is due yet');
  await page.context().clock.setFixedTime(TODAY + DAY + 1000);
  await page.reload();
  await until(() => net.got.length === 2, 'the next day both go');
  assert.equal(Object.keys(net.store.reports).length, 2);
});

test('a withdrawn question is asked no more, counts for nothing, and its report says so', async t => {
  const log = answers(['market-s1-read', 'ok'], ['market-s1-write', 'no', 'word']), id = 'q3Zx0_-9AbCdEfGh', net = await address(t, release([fix('withdraw')], { [id]: { outcome: 'withdraw', change: 'market-price' }, 'Yb7-kP2mRt5_wXzA': { outcome: 'none' } }));
  const entry = (key, reportId) => ({ key, kind: 'report', state: 'sent', after: 0, text: JSON.stringify({ id: reportId, item: `${COURSE}/market-s1-write/1`, answer: '', reason: 'question' }) });
  // The reports go into the store from a page that is not the app. An open app shows the news about them at once, and never again.
  const { page } = await device(t, net, { log, path: 'LICENSES.html' });
  await page.evaluate(all => new Promise(ok => { const r = indexedDB.open('vocabulator'); r.onsuccess = () => { const x = r.result.transaction('kv', 'readwrite'); x.objectStore('kv').put(all, 'sent'); x.oncomplete = () => { r.result.close(); ok(); }; }; }), [entry('a', id), entry('b', 'Yb7-kP2mRt5_wXzA')]);
  await page.goto(net.url);
  await page.locator('#news').waitFor();
  const news = await page.locator('#news').innerText();
  assert.ok(news.includes(en('oc_withdraw')) && news.includes(en('oc_none')));
  await view(page, 'progress');
  assert.match(await page.locator('.nums').innerText(), /^1\s+answers?\s+100%/);
  await view(page, 'learn');
  await page.locator('.book[data-l=market]').click();
  const gone = lists[0].steps.filter(x => /^s1-(?!read)/.test(x)).length;
  assert.ok((await page.locator('main').innerText()).includes(`of ${lists[0].steps.length - gone} steps`));
  await page.locator('#go').click();
  for (let i = 0; i < 20 && !await page.locator('.lesson h1').count(); i++) { const say = await page.locator('.say').first().innerText().catch(() => ''); assert.doesNotMatch(say, /How much does this cost/); await page.locator('#sk').click(); await page.locator('#nx').click(); await page.locator('#nx').waitFor({ state: 'detached' }); await page.locator('.lesson #act, .lesson h1').first().waitFor(); }
});

test('an accepted answer is right from then on, on a device that never reported it', async t => {
  const net = await address(t, release([fix('accept')])), { page } = await device(t, net);
  await until(() => page.evaluate(() => new Promise(ok => { const r = indexedDB.open('vocabulator'); r.onsuccess = () => { const q = r.result.transaction('kv').objectStore('kv').get('fixes'); q.onsuccess = () => { r.result.close(); ok(!!q.result); }; }; })), 'the corrections are here');
  await toWrite(page);
  await page.locator('#ans').fill('wat is de prijs');
  await page.locator('#ok').click();
  await page.locator('.fb.ok').waitFor();
});

test('a request for a language goes out as it is shown, says that it is a count, and offers no course that exists', async t => {
  const net = await address(t), { page } = await device(t, net, { path: '#more' });
  const section = page.locator('#la');
  assert.ok((await section.innerText()).includes(en('la_t')));
  await page.locator('#ls2').selectOption('nl-NL');
  await section.getByText(en('la_have'), { exact: true }).waitFor();
  await page.locator('#ls2').selectOption({ label: 'Welsh' });
  const shown = await section.locator('pre').textContent();
  assert.deepEqual(JSON.parse(shown), { speak: 'en-GB', learn: 'cy' });
  await page.locator('#lg2').click();
  await until(() => net.got.length === 1, 'the request goes');
  assert.deepEqual(net.got, [['/signal/request', shown]]);
  assert.deepEqual(net.store.totals, { 'L#en-GB>cy': { requests: 1 } });
  await until(async () => (await page.locator('#bx').count()) && (await page.locator('#bx').innerText()).includes(en('bx_asked')), 'the list shows it');
  assert.match(await page.locator('#bx').innerText(), /Welsh from English/);
});

test('no link, code or file holds a report, and "Erase all progress" takes the answers, the open lesson, its draft and the reports', async t => {
  const net = await address(t), { page } = await device(t, net);
  net.how = 503;
  await toWrite(page);
  await page.locator('#ans').fill('geheim antwoord');
  await page.locator('#ok').click();
  await page.locator('#rp').click();
  const { id } = JSON.parse(await page.locator('#rt').textContent());
  await page.locator('#rs').click();
  await page.getByText(en('rp_done'), { exact: true }).waitFor();
  await next(page);
  if (await page.locator('#ans').count()) await page.locator('#ans').fill('geheim concept');
  await view(page, 'share');
  await page.locator('#fp').waitFor();
  const [d] = await Promise.all([page.waitForEvent('download'), page.locator('#sf').click()]);
  for (const text of [readFileSync(await d.path(), 'utf8'), await page.locator('main').innerText()]) assert.ok(!text.includes(id) && !text.includes('geheim'));
  const all = () => page.evaluate(() => new Promise(ok => { const r = indexedDB.open('vocabulator'); r.onsuccess = async () => { const out = {}; for (const s of ['log', 'kv', 'text']) { const x = r.result.transaction(s).objectStore(s), get = q => new Promise(y => { q.onsuccess = () => y(q.result); }); out[s] = [await get(x.getAllKeys()), await get(x.getAll())]; } r.result.close(); ok(JSON.stringify(out)); }; }));
  assert.match(await all(), /geheim antwoord/);
  await view(page, 'storage');
  await page.locator('#er').click();
  await page.waitForTimeout(800); // a double tap is one tap
  await page.locator('#er').click();
  await page.waitForFunction(() => !document.querySelector('.parts .st_log'));
  const left = await all();
  assert.ok(!left.includes('geheim') && !left.includes(id) && !left.includes('"lesson"'), left.slice(0, 600));
  assert.deepEqual(JSON.parse(left).log, [[], []]);
});

test('"Something wrong?" is for the app itself and sends a question of a lesson to its own button', async t => {
  const net = await address(t), { page } = await device(t, net, { path: '#about' });
  assert.match(await page.locator('#isw').innerText(), /For the app itself.*Report this question/s);
  await view(page, 'learn');
  await toWrite(page);
  await page.locator('#sk').click();
  await page.locator('#rp').waitFor();
  assert.equal(await page.locator('#is').count(), 0);
});
