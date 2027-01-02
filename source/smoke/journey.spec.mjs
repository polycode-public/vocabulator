import { createHash } from 'node:crypto';
import { HEARD, HELLO, PASSAGE, WRITTEN } from './answers.mjs';
import { filesIn } from '../publish/store.mjs';
import { checkPage, expect, LOCAL, PROTOTYPE, SITE_DIR, test } from './site.mjs';

/** A word among the tiles. The first word of a sentence stands there with no capital. */
const tile = w => new RegExp(`^${RegExp.escape(w)}$`, 'i');

async function answer(page, { heard, passage } = { heard: HEARD, passage: PASSAGE }) {
  const main = page.locator('#main'), title = await main.getByRole('heading', { level: 2 }).first().innerText();
  const button = name => main.getByRole('button', { name, exact: true });
  if (title === 'Read and answer') {
    await button(passage).click();
  } else if (title === 'Write what you hear') {
    await main.getByRole('textbox').fill(heard);
  } else {
    const prompt = await main.locator('.say').innerText(), right = WRITTEN[prompt];
    expect(right, `source/smoke/answers.mjs has an answer to "${prompt}"`).toBeTruthy();
    if (title === 'Say this aloud') {
      await button('Show answer').click();
      await expect(main.locator('.say').last()).toHaveText(right);
      return button('I said it right').click();
    }
    if (title === 'Put the Dutch words in order') for (const word of right.replace(/[?.,!]/g, '').split(' ')) await main.locator('#pool').getByRole('button', { name: tile(word) }).first().click();
    else await main.getByRole('textbox').fill(right);
  }
  await button('Check').click();
}

test('a learner finishes a lesson and finds the progress after a reload, also with no connection', async ({ context, page, request, site, requests }) => {
  await page.goto(site);
  await page.getByRole('button', { name: /At the market/ }).click();
  await checkPage(page);
  await page.getByRole('button', { name: 'Start lesson' }).click();
  const finished = page.getByRole('heading', { name: 'Lesson finished' }), next = page.getByRole('button', { name: 'Continue', exact: true });
  let steps = 0;
  do {
    await checkPage(page);
    await answer(page);
    await expect(page.locator('#main').getByRole('status').getByRole('heading'), `mark of step ${steps + 1}`).toHaveText('Right');
    steps++;
    await next.click();
    await expect(next).toBeHidden();
  } while (!await finished.isVisible() && steps < 20);
  await expect(page.locator('#main')).toContainText(`${steps} of ${steps} right`);
  await checkPage(page);

  await page.waitForLoadState('networkidle');
  await page.reload();
  const findProgress = async () => {
    await page.getByRole('link', { name: 'Progress', exact: true }).click();
    await expect(page.locator('#main')).toContainText(new RegExp(`(^|\\D)${steps}\\s*answers`));
    await expect(page.locator('#main')).toContainText(/100%\s*right/);
  };
  await findProgress();
  await page.waitForLoadState('networkidle');
  if (!PROTOTYPE) {
    const paths = requests.map(u => new URL(u).pathname);
    expect(paths.filter(p => p.startsWith('/preview/')), 'packs that came in a group').toEqual([]);
    expect(paths.some(p => /^\/packs\/items-en-GB-nl-NL-market\./.test(p)), 'the lesson came as a plain pack').toBe(true);
  }
  // The way back can restore a release from before the app worked offline. Its app.js does not name the service worker.
  if (PROTOTYPE || !(await (await request.get(new URL('app.js', site).href)).text()).includes("'sw.js'")) return;
  // Each test has a new profile, so this service worker is the one that the address gives now.
  await page.evaluate(async () => {
    const { active } = await Promise.race([navigator.serviceWorker.ready, new Promise((_, stop) => setTimeout(() => stop(new Error('the service worker did not store the app')), 30_000))]);
    if (active.state !== 'activated') await new Promise(done => active.addEventListener('statechange', done, { once: true }));
  });
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText('No connection', { exact: true })).toBeVisible();
  await findProgress();
  await context.setOffline(false);
});

test('a learner finishes a lesson of the full course and gets all of it with "Download all"', async ({ page, request, site }) => {
  const catalogue = await (await request.get(new URL('catalogue.json', site).href)).json(), course = catalogue.hasPart.filter(l => l.isPartOf);
  test.skip(!course.length, 'The way back can restore a release from before the full course');
  await page.goto(site);
  await page.locator('#now').getByRole('button', { name: /^Hello/ }).click();
  await page.getByRole('button', { name: 'Start lesson' }).click();
  const next = page.getByRole('button', { name: 'Continue', exact: true });
  for (let step = 1; step <= 8; step++) {
    await expect(page.locator('#xn')).toHaveText(`${step} of 8`);
    await answer(page, HELLO);
    await expect(page.locator('#mark').getByRole('heading'), `mark of step ${step}`).toHaveText('Right');
    await next.click();
    await expect(next).toBeHidden();
  }
  await expect(page.locator('#main')).toContainText('8 of 8 right');
  await checkPage(page);
  await page.getByRole('button', { name: 'All lists', exact: true }).click();
  await page.getByRole('button', { name: /^Download all/ }).click();
  await expect(page.locator('#job').getByText('All lists are on this device', { exact: true })).toBeVisible({ timeout: 90_000 });
  const held = new Set(await page.evaluate(async () => (await (await caches.open('vocabulator-packs')).keys()).map(r => new URL(r.url).pathname.slice(1))));
  const needed = catalogue.hasPart.flatMap(l => l.encoding).filter(e => /^(items-en-GB-nl-NL|lexicon-(en-GB|nl-NL))-/.test(e.name)).map(e => e.contentUrl);
  expect(needed.length).toBe(catalogue.hasPart.length * 3);
  expect(needed.filter(u => !held.has(u))).toEqual([]);
});

test('each lesson file has the SHA-256 that the catalogue gives', async ({ request, site }) => {
  const catalogue = await (await request.get(new URL('catalogue.json', site).href)).json(), files = [catalogue, ...catalogue.hasPart].flatMap(part => part.encoding).filter(f => !LOCAL || !f.contentUrl.startsWith('large/')), wrong = [];
  expect(files.length).toBeGreaterThan(0);
  for (const { contentUrl, sha256 } of files) {
    const response = await request.get(new URL(contentUrl, site).href);
    if (!response.ok()) wrong.push(`${contentUrl}: status ${response.status()}`);
    else if (createHash('sha256').update(await response.body()).digest('hex') !== sha256) wrong.push(`${contentUrl}: a different SHA-256`);
  }
  expect(wrong).toEqual([]);
});

test('each page is whole, marked as a preview and kept out of search engines', async ({ page, request, site }) => {
  // The site can hold a page that no other page links to. Only a folder shows those.
  const pages = LOCAL ? (await filesIn(SITE_DIR)).filter(n => n.endsWith('.html')).map(n => new URL(n.replace(/(^|\/)index\.html$/, '$1'), site).href) : [];
  const waiting = [...new Set([site, ...pages])], seen = new Set(waiting), wrong = [];
  const collect = async () => {
    for (const href of await page.locator('a[href]').evaluateAll(links => links.map(a => a.href))) {
      const url = new URL(href);
      url.hash = url.search = '';
      if (url.origin === new URL(site).origin && !seen.has(url.href)) { seen.add(url.href); waiting.push(url.href); }
    }
  };
  while (waiting.length) {
    const address = waiting.shift(), response = await request.get(address);
    if (!response.ok()) { wrong.push(`${address}: status ${response.status()}`); continue; }
    if (!response.headers()['content-type']?.startsWith('text/html')) continue;
    await page.goto(address, { waitUntil: 'networkidle' });
    await checkPage(page);
    const robots = [response.headers()['x-robots-tag'] ?? '', ...await page.locator('meta[name=robots]').evaluateAll(tags => tags.map(t => t.content))];
    if (!PROTOTYPE && !robots.some(r => /\bnoindex\b/i.test(r))) wrong.push(`${address}: no noindex`);
    await collect();
    if (address !== site) continue;
    // The views of the app are parts of one page, behind the hash.
    for (const view of ['words', 'quirks', 'progress', 'share', 'storage', 'more', 'learn']) {
      // The old heading is marked, so that the wait ends at the heading of the new view.
      await page.evaluate(hash => { document.querySelector('#main h1').dataset.old = ''; location.hash = hash; }, view);
      await expect(page.locator('#main h1:not([data-old])')).toBeVisible();
      await page.waitForLoadState('networkidle');
      await checkPage(page);
      await collect();
    }
  }
  expect(wrong).toEqual([]);
});

test('the address sends the security headers and keeps out of search engines', async ({ request, site }) => {
  test.skip(LOCAL, 'CloudFront adds the headers, and a local folder has none');
  for (const name of ['', 'catalogue.json']) {
    const headers = (await request.get(new URL(name, site).href)).headers(), at = `/${name}`;
    expect(headers['content-security-policy'], `Content-Security-Policy on ${at}`).toBeTruthy();
    expect(headers['strict-transport-security'], `Strict-Transport-Security on ${at}`).toMatch(/max-age=[1-9]/);
    expect(headers['x-content-type-options'], `X-Content-Type-Options on ${at}`).toBe('nosniff');
    expect(headers['x-robots-tag'], `X-Robots-Tag on ${at}`).toMatch(/\bnoindex\b/i);
  }
});

test('a missing file answers 404 with the 404 page, and no cache keeps the answer for long', async ({ request, site }) => {
  test.skip(LOCAL, 'CloudFront gives the 404 page, and a local folder does not');
  const page = await request.get(new URL('404.html', site).href), missing = await request.get(new URL('packs/missing.jsonld', site).href), cache = missing.headers()['cache-control'] ?? '';
  expect(page.status(), 'status of /404.html').toBe(200);
  expect(missing.status()).toBe(404);
  expect(await missing.text()).toBe(await page.text());
  // A pack that is published later must be found within minutes.
  for (const [, seconds] of cache.matchAll(/max-?age=(\d+)/gi)) expect(Number(seconds), `Cache-Control: ${cache}`).toBeLessThanOrEqual(300);
  expect(cache).not.toMatch(/immutable/i);
});

test('the function of the visit counts answers, and refuses a message that is not right', async ({ request, site }) => {
  test.skip(LOCAL, 'a local folder has no function');
  const response = await request.post(new URL('signal/count', site).href, { headers: { 'content-type': 'text/plain' }, data: '{' });
  expect(response.status()).toBe(400);
  expect(response.headers()['cache-control']).toMatch(/no-cache|no-store/);
});
