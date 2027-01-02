// A lesson inside another site: who hears the results, and what an embedded page leaves out.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { device, en, site } from './helper.mjs';

const s = site(), LISTED = 'http://localhost:8206', OTHER = 'http://localhost:8207'; // brands.json lists the first one for the brand partner-test
/** Runs inside the frame, before the app. The entries come as data, so no code is made from text. */
const put = sent => { if (self === top || localStorage.made) return; localStorage.made = 1; const open = indexedDB.open.bind(indexedDB); indexedDB.open = (...a) => { const r = open(...a); r.addEventListener('success', () => { const x = r.result.transaction('kv', 'readwrite'); x.objectStore('kv').put(sent, 'sent'); }, { once: true }); return r; }; };
/** A page of another site with the market list in a frame. `store` is put into the frame's own store before the app starts. */
async function host(t, origin, brand, sent) {
  const d = await device(t, s, { setup: c => sent && c.addInitScript(put, sent) }), asked = [];
  d.context.on('request', r => asked.push(`${r.method()} ${new URL(r.url()).pathname}`));
  await d.context.route('**/signal/report', r => r.fulfill({ status: 204 }));
  const server = createServer((q, r) => r.writeHead(200, { 'content-type': 'text/html' }).end(`<script>heard = []; addEventListener('message', e => heard.push(e.data));</script><iframe id="f" width="380" height="800" src="${s.url}?embed=1&list=market${brand ? `&brand=${brand}` : ''}"></iframe>`));
  await new Promise((ok, no) => { server.on('error', no); server.listen(new URL(origin).port, '127.0.0.1', ok); });
  const close = () => new Promise(ok => { server.close(ok); server.closeAllConnections(); });
  t.after(close);
  await d.page.goto(`${origin}/`);
  const frame = d.page.frameLocator('#f');
  await frame.locator('#go').waitFor();
  return { ...d, frame, asked, close, heard: () => d.page.evaluate(() => window.heard) };
}
const answer = async frame => { await frame.locator('#go').click(); await frame.locator('#ans').fill('a secret answer'); await frame.locator('#ok').click(); await frame.locator('#nx').waitFor(); };

test('only a listed site hears the results, and it never hears what the learner typed', async t => {
  for (const [origin, brand, hears] of [[LISTED, 'partner-test', true], [OTHER, 'partner-test', false], [LISTED, 'riverside', false], [LISTED, '', false]]) {
    const { frame, heard, page, close } = await host(t, origin, brand);
    await answer(frame);
    await page.waitForTimeout(200);
    const all = await heard();
    assert.equal(all.length, hears ? 1 : 0, `${origin} ${brand}`);
    assert.doesNotMatch(JSON.stringify(all), /secret/);
    await close();
  }
});

test('an embedded lesson has no report and no news of one, because it has no Settings where a learner sees and removes them', async t => {
  const waits = { key: 'a', kind: 'report', state: 'wait', after: 0, text: JSON.stringify({ id: 'AAAAAAAAAAAAAAAA', item: 'en-GB-nl-NL/market-s1-read/1', answer: 'x', reason: 'other' }) }, { frame, asked, page } = await host(t, OTHER, '', [waits, { ...waits, key: 'b', state: 'failed' }]);
  await answer(frame);
  assert.equal(await frame.locator('.fb #rp').count(), 0);
  while (!await frame.locator('.lesson h1').count()) { await frame.locator('#nx').click(); await frame.locator('#sk, .lesson h1').first().waitFor(); if (await frame.locator('#sk').count()) { await frame.locator('#sk').click(); await frame.locator('#nx').waitFor(); } }
  await frame.locator('#b').click();
  await frame.locator('.book').first().waitFor();
  assert.equal(await frame.locator('#news').count(), 0);
  assert.doesNotMatch(await frame.locator('main').innerText(), new RegExp(en('oc_h')));
  await page.waitForTimeout(300);
  assert.deepEqual(asked.filter(a => /signal\/re/.test(a)), []);
});
