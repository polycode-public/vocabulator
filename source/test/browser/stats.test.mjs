// Opens the stats page on a stand-in of the site: the built files with the real security policy, and the real function with totals in memory.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright';
import { day, month, week } from '../../app/count.js';
import { CONTENT_SECURITY_POLICY } from '../../infra/lib/headers.mjs';
import { typeOf } from '../../publish/types.mjs';
import { make } from '../../signal/stats.mjs';

const dist = new URL('../../dist/', import.meta.url), KEY = 'K'.repeat(48), NOW = Date.parse('2026-12-29T12:00:00Z');
let server, browser, home, totals, asked = [];
const answer = make({ store: { all: async () => totals }, key: async () => KEY, now: () => new Date(NOW) });
before(async () => {
  server = createServer(async (q, r) => {
    const path = new URL(q.url, 'http://x').pathname, file = new URL(`.${path === '/' ? '/index.html' : path}`, dist);
    asked.push({ url: q.url, key: q.headers['x-stats-key'] });
    if (path.startsWith('/signal/')) { const a = await answer({ requestContext: { http: { method: q.method } }, rawPath: path, headers: q.headers }); return r.writeHead(a.statusCode, a.headers).end(a.body); }
    if (!existsSync(file)) return r.writeHead(404).end();
    r.writeHead(200, { 'content-type': typeOf(path), 'content-security-policy': CONTENT_SECURITY_POLICY }).end(readFileSync(file));
  });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  home = `http://localhost:${server.address().port}/`;
  browser = await chromium.launch();
});
after(async () => { await browser?.close(); server?.closeAllConnections(); server?.close(); });

async function visit(body) {
  const context = await browser.newContext({ locale: 'en-GB', timezoneId: 'America/New_York' }), page = await context.newPage(), errors = [];
  page.setDefaultTimeout(10000);
  await page.clock.setFixedTime(NOW);
  page.on('pageerror', e => errors.push(e.message));
  // The browser writes a line for each 401, and that one is meant.
  page.on('console', m => { if (m.type() === 'error' && !/status of 401/.test(m.text())) errors.push(m.text()); });
  asked = [];
  try { await page.goto(`${home}stats.html`); await body(page, context); assert.deepEqual(errors, []); } finally { await context.close(); }
}
const load = async (page, key = KEY) => { await page.locator('#key').fill(key); await page.getByRole('button', { name: 'Load' }).click(); };
const big = (page, id) => page.locator(`[data-n=${id}] b`).innerText();
const rows = (page, id) => page.locator(`[data-split=${id}] .r`).evaluateAll(all => all.map(r => [r.children[0].textContent, r.children[2].textContent]));

test('a scripted week shows the numbers of a count by hand', () => {
  // 29 December 2026 is a Tuesday. Two visits on Monday, three today, one on 30 November: that is day 30, the first of the 30.
  totals = {
    'D#2026-11-30': { visitors: 1, new: 1, lesson: 7, 'course:en-nl': 1, 'app:en': 1, 'brand:vocabulator': 1, 'from:browser': 1 }, 'D#2026-11-29': { visitors: 50, lesson: 4, 'course:en-fr': 50 },
    'D#2026-12-28': { visitors: 2, new: 1, lesson: 1, share: 1, 'course:en-nl': 1, 'course:nl-en': 1, 'app:en': 1, 'app:nl': 1, 'brand:vocabulator': 1, 'brand:riverside': 1, 'from:home': 2 },
    'D#2026-12-29': { visitors: 3, new: 2, lesson: 2, 'course:en-nl': 3, 'app:en': 3, 'brand:vocabulator': 3, 'from:home': 1, 'from:embed': 2 },
    'W#2026-W53': { visitors: 4 }, 'M#2026-12': { visitors: 5, new: 3 }, 'M#2026-11': { visitors: 51 }, 'L#en-GB>cy': { requests: 3 }, 'L#uk>nl-NL': { requests: 12 },
  };
  return visit(async page => {
    assert.match(await page.locator('body').innerText(), /one browser on one device[\s\S]*The numbers are a guide/); assert.equal(await page.locator('#main').isVisible(), false);
    await load(page); await page.locator('#main').waitFor();
    assert.equal(await page.locator('h1').innerText(), '5 visitors in December');
    assert.deepEqual([await big(page, 'today'), await big(page, 'week'), await big(page, 'month'), await big(page, 'new'), await big(page, 'lessons')], ['3', '4', '5', '3', '10']);
    assert.match(await page.locator('[data-n=lessons]').innerText(), /last 30 days, 4 in the 30 before/); assert.match(await page.locator('[data-n=month]').innerText(), /51 in November/);
    assert.deepEqual(await rows(page, 'course'), [['Dutch from English', '5, 83%'], ['English from Dutch', '1, 17%']]);
    assert.deepEqual(await rows(page, 'from'), [['Home Screen app', '3, 50%'], ['Partner’s page', '2, 33%'], ['Browser', '1, 17%']]);
    assert.deepEqual(await rows(page, 'brand'), [['Polycode Vocabulator', '5, 83%'], ['Riverside Library', '1, 17%']]); assert.deepEqual(await rows(page, 'app'), [['English', '5, 83%'], ['Dutch', '1, 17%']]);
    assert.deepEqual(await rows(page, 'asked'), [['Dutch from Ukrainian', '12'], ['Welsh from English', '3']]);
    assert.equal(await page.locator('#bars button').count(), 30); assert.equal(await page.locator('#bars button').last().getAttribute('aria-label'), '29 Dec: 3 visitors'); assert.equal(await page.locator('#bars button').first().getAttribute('aria-label'), '30 Nov: 1 visitor');
    await page.getByRole('button', { name: '90 days' }).click(); assert.equal(await page.locator('#bars button').count(), 90); assert.equal(await big(page, 'lessons'), '14');
  });
});

test('the sample of 90 days shows the sums that the file gives', () => {
  totals = JSON.parse(readFileSync(new URL('../fixtures/stats-sample.json', import.meta.url), 'utf8'));
  const today = day(new Date(NOW)), last = n => Array.from({ length: n }, (_, i) => totals[`D#${day(new Date(NOW - i * 864e5))}`] ?? {}), sum = (n, k) => last(n).reduce((a, d) => a + (d[k] ?? 0), 0), en = x => x.toLocaleString('en-GB');
  return visit(async page => {
    await load(page); await page.locator('#main').waitFor();
    assert.deepEqual([await big(page, 'today'), await big(page, 'week'), await big(page, 'month'), await big(page, 'new'), await big(page, 'lessons')], [totals[`D#${today}`].visitors, totals[`W#${week(today)}`].visitors, totals[`M#${month(today)}`].visitors, totals[`M#${month(today)}`].new, sum(30, 'lesson')].map(en));
    await page.getByRole('button', { name: '90 days' }).click(); assert.equal(await big(page, 'lessons'), en(sum(90, 'lesson')));
    await page.getByText('Show as a table').click(); const table = await page.locator('#table td:nth-child(2)').allInnerTexts(); assert.deepEqual(table, last(90).map(d => en(d.visitors ?? 0)));
    assert.ok((await rows(page, 'course'))[0][1].startsWith(`${en(sum(90, 'course:en-nl'))}, `));
  });
});

test('a wrong key gets 401 and shows no number, and the right one stays in this tab alone and never in an address', () => visit(async (page, context) => {
  totals = { 'D#2026-12-29': { visitors: 3 } };
  await load(page, 'wrong'); await page.getByText('That key isn’t right.').waitFor(); assert.equal(await page.locator('#main').isVisible(), false); assert.equal(await page.evaluate(() => sessionStorage.length), 0);
  await load(page, ` ${KEY}\n`); await page.locator('#main').waitFor();
  await page.reload(); await page.locator('#main').waitFor(); assert.equal(await big(page, 'today'), '3');
  assert.deepEqual(await page.evaluate(() => [localStorage.length, document.cookie, location.href.includes('K')]), [0, '', false]);
  assert.deepEqual(asked.filter(a => a.url.includes(KEY)), []); assert.deepEqual([...new Set(asked.filter(a => a.key).map(a => a.url))], ['/signal/stats']);
  const other = await context.newPage(); await other.goto(`${home}stats.html`); await other.locator('#key').waitFor(); assert.equal(await other.locator('#main').isVisible(), false);
}));

test('a name in the totals that holds HTML is shown as text', () => { totals = { 'D#2026-12-29': { visitors: 1, 'brand:<img src=x onerror=alert(1)>': 1 } }; return visit(async page => { await load(page); await page.locator('#main').waitFor(); assert.equal((await rows(page, 'brand'))[0][0], '<img src=x onerror=alert(1)>'); assert.equal(await page.locator('#cols img').count(), 0); }); });
