// A large file in the browser: the page of a model under the policy of the site, and a download that is cut. The file here is a
// small WebAssembly program. `node source/large/try.mjs` does the same with the real speech model.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import * as playwright from 'playwright';
import { CONTENT_SECURITY_POLICY } from '../../infra/lib/headers.mjs';
import { siteName } from '../../large/files.mjs';
import { serve } from '../../large/stand-in.mjs';
import { ENGINES } from './helper.mjs';

// add(a, b), then a section of bytes that nothing reads, so that there is something to cut.
const FILL = Buffer.from(Array.from({ length: 200000 }, (_, i) => createHash('sha256').update(String(i >> 3)).digest()[i & 7])), leb = n => [n & 127 | 128, n >> 7 & 127 | 128, n >> 14];
const WASM = Buffer.concat([Buffer.from([0, 97, 115, 109, 1, 0, 0, 0, 1, 7, 1, 96, 2, 127, 127, 1, 127, 3, 2, 1, 0, 7, 7, 1, 3, 97, 100, 100, 0, 0, 10, 9, 1, 7, 0, 32, 0, 32, 1, 106, 11, 0, ...leb(FILL.length + 2), 1, 120]), FILL]);
const ENTRY = { name: 'speech/add.wasm', size: WASM.length, sha256: createHash('sha256').update(WASM).digest('hex'), gzip: 1 }, PATH = siteName(ENTRY);
const WORKER = `import { download, whole } from './download.js';
onmessage = async ({ data: { path, entry, have } }) => {
  const places = [], out = {};
  try {
    const parts = await download('/' + path, { have, pause: 1, keep: (p, at) => { places.push(at); } });
    const { instance } = await WebAssembly.instantiate(await whole(parts, entry));
    out.sum = instance.exports.add(20, 22);
  } catch (e) { out.error = String(e); }
  try { out.text = new Function('return 1')(); } catch { out.text = 'refused'; }
  postMessage({ ...out, places });
};`;
const files = { 'index.html': '<!DOCTYPE html><title>Large</title>', 'worker.js': WORKER, [PATH]: gzipSync(WASM) };
const run = (page, have) => page.evaluate(([path, entry, have]) => new Promise(ok => {
  const w = new Worker('/worker.js', { type: 'module' });
  w.onmessage = e => ok(e.data); w.onerror = e => ok({ error: `the worker did not start: ${e.message}` });
  w.postMessage({ path, entry, have: have ? [Uint8Array.from(have)] : [] });
}), [PATH, ENTRY, have]);

for (const [engine, skip] of ENGINES) test(`under the policy of the site, a worker takes a large file, goes on after a cut, and runs it: ${engine}`, { skip }, async t => {
  files['download.js'] = await readFile(new URL('../../large/download.js', import.meta.url));
  const site = await serve(files, { cuts: [50000], headers: { 'content-security-policy': CONTENT_SECURITY_POLICY } }), browser = await playwright[engine].launch();
  t.after(async () => { await browser.close(); await site.close(); });
  const page = await browser.newPage(), asked = () => site.asked.filter(a => a.name === PATH).map(a => a.range);
  await page.goto(`${site.url}index.html`);
  const first = await run(page);
  assert.deepEqual([first.error, first.sum, first.text], [undefined, 42, 'refused']);
  assert.equal(first.places.filter(at => at === 0).length, 1);
  assert.equal(asked().length, 2);
  assert.match(asked()[1], /^bytes=[1-9]\d*-$/);
  const later = await run(page, [...files[PATH].subarray(0, 1000)]);
  assert.deepEqual([later.sum, later.places[0], asked().at(-1)], [42, 1000, 'bytes=1000-']);
  assert.equal(await page.evaluate(() => new Promise(ok => { try { const w = new Worker(URL.createObjectURL(new Blob(['postMessage(1)'], { type: 'text/javascript' }))); w.onmessage = () => ok('ran'); w.onerror = () => ok('refused'); } catch { ok('refused'); } })), 'refused');
});
