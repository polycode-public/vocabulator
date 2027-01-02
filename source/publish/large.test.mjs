import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { download, whole } from '../large/download.js';
import { faultsIn, readManifest, siteName } from '../large/files.mjs';
import { serve } from '../large/stand-in.mjs';
import { back, good, publish } from './release.mjs';
import { filesIn, folderStore } from './store.mjs';

const A = 'a'.repeat(40), B = 'b'.repeat(40), made = [], sha = b => createHash('sha256').update(b).digest('hex');
const folder = async () => { const d = await mkdtemp(join(tmpdir(), 'large-')); made.push(d); return d; };
after(() => Promise.all(made.map(d => rm(d, { recursive: true }))));
const BYTES = Buffer.from(Array.from({ length: 300000 }, (_, i) => (i * i >> 7) % 251)), FROM = 'https://github.com/polycode-public/vocabulator/releases/download/models-1/';
const entry = (bytes = BYTES, more = {}) => ({ name: 'speech/model.onnx', type: 'application/octet-stream', size: bytes.length, sha256: sha(bytes), licence: 'MIT', from: `${FROM}model.onnx`, ...more });
async function site(version) {
  const root = await folder(), pack = `pack ${version}`, contentUrl = `packs/x.${sha(pack).slice(0, 10)}.json`;
  await mkdir(join(root, 'packs')); await writeFile(join(root, contentUrl), pack); await writeFile(join(root, 'app.js'), `app ${version}`);
  await writeFile(join(root, 'catalogue.json'), JSON.stringify({ version, encoding: [{ contentUrl, sha256: sha(pack) }], hasPart: [] }));
  return root;
}
const all = async root => Object.fromEntries(await Promise.all((await filesIn(root)).map(async n => [n, sha(await readFile(join(root, n)))])));
/** Sends each request for a release of GitHub to a server of this test. */
async function source(t, files, options) {
  const server = await serve(name => files[name.replace('large/', '')], options), real = globalThis.fetch;
  globalThis.fetch = (url, init) => real(String(url).replace(FROM, `${server.url}large/`), init);
  t.after(() => { globalThis.fetch = real; return server.close(); });
  return server;
}

test('a large file goes up one time, under a name with its hash, and is kept for a year', async t => {
  const from = await source(t, { 'model.onnx': BYTES }), root = await folder(), puts = [], store = { ...folderStore(root), create: (n, b, m) => { puts.push([n, m]); return folderStore(root).create(n, b, m); } }, name = `large/speech/model.${sha(BYTES).slice(0, 10)}.onnx`;
  assert.equal((await publish(store, await site(1), A, { large: [entry()] })).large, 1);
  assert.deepEqual(puts[0], [name, { type: 'application/octet-stream', cache: 'public, max-age=31536000, immutable' }]);
  assert.equal(sha(await readFile(join(root, name))), sha(BYTES));
  assert.equal((await publish(store, await site(2), B, { large: [entry()] })).large, 0);
  assert.equal(from.asked.length, 1);
});

test('a file that is packed for the site has the name and the hash of the file that its author made', async t => {
  await source(t, { 'model.onnx': BYTES });
  const root = await folder(), e = entry(BYTES, { gzip: 1000 });
  await publish(folderStore(root), await site(1), A, { large: [e] });
  assert.equal(siteName(e), `large/speech/model.${e.sha256.slice(0, 10)}.onnx.gz`);
  const packed = await readFile(join(root, siteName(e)));
  assert.deepEqual(gunzipSync(packed), BYTES);
  assert.deepEqual(Buffer.from(await whole([packed], e)), BYTES);
});

test('a wrong hash, a wrong size and a file that is not there stop the release with the site unchanged, also when another file is good', async t => {
  await source(t, { 'model.onnx': BYTES, 'good.onnx': BYTES });
  const root = await folder(), store = folderStore(root), fine = entry(BYTES, { name: 'speech/good.onnx', from: `${FROM}good.onnx` });
  await publish(store, await site(1), A);
  const before = await all(root);
  for (const [bad, said] of [[{ sha256: 'f'.repeat(64) }, /SHA-256 is/], [{ size: 5 }, /has 300000 bytes/], [{ from: `${FROM}gone.onnx` }, /answered 404/], [{ from: 'https://example.org/model.onnx' }, /not an address with a version/]]) {
    await assert.rejects(publish(store, await site(2), B, { large: [fine, entry(BYTES, bad)], pause: 1 }), e => said.test(e.message) && /speech\/model\.onnx/.test(e.message));
    assert.deepEqual(await all(root), before);
  }
});

test('the way back and a release without the file leave it on the site', async t => {
  await source(t, { 'model.onnx': BYTES });
  const root = await folder(), store = folderStore(root);
  await publish(store, await site(1), A); await good(store, A);
  await publish(store, await site(2), B, { large: [entry()] });
  await back(store);
  assert.ok((await filesIn(root)).includes(siteName(entry())));
  await publish(store, await site(3), B);
  assert.ok((await filesIn(root)).includes(siteName(entry())));
});

test('the catalogue can name a large file, and the release stops when the manifest has no such file or another hash', async t => {
  await source(t, { 'model.onnx': BYTES });
  const e = entry(), root = await folder(), web = await site(1), at = join(web, 'catalogue.json'), c = JSON.parse(await readFile(at, 'utf8')), name = sha256 => writeFile(at, JSON.stringify({ ...c, hasPart: [{ encoding: [{ contentUrl: siteName(e), sha256 }] }] }));
  await name(e.sha256);
  await assert.rejects(publish(folderStore(root), web, A), /the catalogue names large\/speech\/model\.[0-9a-f]{10}\.onnx, which is not in/);
  assert.equal((await publish(folderStore(root), web, A, { large: [e] })).large, 1);
  await name('f'.repeat(64));
  await assert.rejects(publish(folderStore(root), web, B, { large: [e] }), /which is not in/);
});

test('a download that is cut goes on from where it stopped', async t => {
  const server = await source(t, { 'model.onnx': BYTES }, { cuts: [100000, 50000] }), kept = [];
  const parts = await download(`${FROM}model.onnx`, { pause: 1, keep: (p, at) => { kept.push([at, p.length]); } });
  assert.deepEqual(Buffer.from(await whole(parts, entry())), BYTES);
  assert.deepEqual(server.asked.map(a => a.range), [undefined, 'bytes=100000-', 'bytes=150000-']);
  assert.equal(kept.reduce((n, [, l]) => n + l, 0), BYTES.length);
  kept.reduce((n, [at, l]) => { assert.equal(at, n); return n + l; }, 0);
});

test('a later visit asks for the rest alone, and for nothing new when it has the whole file', async t => {
  const server = await source(t, { 'model.onnx': BYTES });
  assert.deepEqual(Buffer.concat(await download(`${FROM}model.onnx`, { have: [BYTES.subarray(0, 7), BYTES.subarray(7, 1000)] })), BYTES);
  assert.deepEqual(Buffer.concat(await download(`${FROM}model.onnx`, { have: [BYTES] })), BYTES);
  assert.deepEqual(server.asked.map(a => a.range), ['bytes=1000-', 'bytes=300000-']);
});

test('a server that sends the whole file for a part starts the file again', async t => {
  await source(t, { 'model.onnx': BYTES }, { cuts: [1000], ranges: false });
  const places = [];
  assert.deepEqual(Buffer.concat(await download(`${FROM}model.onnx`, { pause: 1, keep: (p, at) => { places.push(at); } })), BYTES);
  assert.equal(places.filter(at => at === 0).length, 2);
});

test('parts of an older, longer file do not stand in the way', async t => {
  await source(t, { 'model.onnx': BYTES });
  assert.deepEqual(Buffer.concat(await download(`${FROM}model.onnx`, { pause: 1, have: [Buffer.alloc(BYTES.length + 5)] })), BYTES);
});

test('it gives up after some tries with no new data, at once when the file is not there, and when the caller stops it', async t => {
  const server = await source(t, { 'model.onnx': BYTES }, { cuts: Array(20).fill(0) });
  await assert.rejects(download(`${FROM}model.onnx`, { pause: 1, tries: 3 }));
  assert.equal(server.asked.length, 3);
  await assert.rejects(download(`${FROM}gone.onnx`, { pause: 1 }), /answered 404/);
  assert.equal(server.asked.length, 4);
  await assert.rejects(download(`${FROM}model.onnx`, { pause: 60000, signal: AbortSignal.timeout(100) }), { name: 'TimeoutError' });
});

test('a connection that stays open and sends nothing counts as cut', async t => {
  const real = globalThis.fetch; let n = 0;
  t.after(() => { globalThis.fetch = real; });
  globalThis.fetch = async () => (n++ ? new Response(BYTES.subarray(10), { status: 206, headers: { 'content-range': `bytes 10-${BYTES.length - 1}/${BYTES.length}` } }) : new Response(new ReadableStream({ start(c) { c.enqueue(new Uint8Array(BYTES.subarray(0, 10))); } })));
  assert.deepEqual(Buffer.concat(await download('https://x/', { pause: 1, idle: 50 })), BYTES);
});

test('the manifest is in order, and each seeded fault in an entry is refused', async () => {
  const entries = await readManifest();
  assert.equal(new Set(entries.map(siteName)).size, entries.length);
  for (const [more, said] of [[{ from: 'http://github.com/polycode-public/vocabulator/releases/download/a/b' }, /version/], [{ from: 'https://huggingface.co/a/b/resolve/main/c.onnx' }, /version/], [{ from: 'https://cdn.jsdelivr.net/npm/onnxruntime-web/dist/x.wasm' }, /version/], [{ licence: 'CC-BY-NC-4.0' }, /licence/], [{ type: 'text/html' }, /type/], [{ name: '../x.onnx' }, /name/], [{ name: 'x.exe' }, /content type/], [{ size: '5' }, /whole number/], [{ sha256: 'A' }, /64/], [{ gzip: BYTES.length }, /smaller/], [{ sha256: undefined }, /no sha256/], [{ note: 'x' }, /not a field/]])
    assert.match(faultsIn([entry(BYTES, more)]).join(), said, JSON.stringify(more));
  assert.match(faultsIn([entry(), entry()]).join(), /two entries/);
});

test('LICENSES.md names the model and the runtime, with a link to each licence text on the site', async () => {
  const text = await readFile(new URL('../../LICENSES.md', import.meta.url), 'utf8'), texts = (await readManifest()).filter(e => e.type.startsWith('text/plain'));
  assert.equal(texts.length, 3);
  for (const e of texts) assert.ok(text.includes(`(https://vocabulator.polycode.co.uk/${siteName(e)})`), siteName(e));
  for (const name of ['Whisper base', 'ONNX Runtime Web', 'Transformers.js']) assert.ok(text.includes(name), name);
});
