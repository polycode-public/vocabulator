import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { missing } from './delegation.mjs';
import { back, good, publish } from './release.mjs';
import { bucketStore, filesIn, folderStore } from './store.mjs';

const A = 'a'.repeat(40), B = 'b'.repeat(40), made = [];
const folder = async () => { const d = await mkdtemp(join(tmpdir(), 'publish-')); made.push(d); return d; };
after(() => Promise.all(made.map(d => rm(d, { recursive: true }))));

// A small site: each text in `packs` becomes a pack with its hash in its name, listed in the catalogue.
async function site(version, packs) {
  const root = await folder(), put = async (name, text) => { await mkdir(dirname(join(root, name)), { recursive: true }); await writeFile(join(root, name), text); };
  const encoding = [];
  for (const text of packs) { const sha256 = createHash('sha256').update(text).digest('hex'), contentUrl = `packs/items.${sha256.slice(0, 10)}.json`; await put(contentUrl, text); encoding.push({ contentUrl, sha256 }); }
  await put('app.js', `app ${version}`); await put('index.html', `page ${version}`); await put('partners/index.html', `partners ${version}`); await put('zoo.css', `style ${version}`);
  await put('catalogue.json', JSON.stringify({ version, encoding, hasPart: [] }));
  return root;
}
// Records each change, and stops the program at change number `stopAt`.
function watched(root, stopAt = Infinity) {
  const store = folderStore(root), calls = [], note = (...call) => { if (calls.length >= stopAt) throw new Error('stopped'); calls.push(call); };
  return { ...store, calls,
    create: (n, b, m) => { note('create', n, m); return store.create(n, b, m); }, write: (n, b, m) => { note('write', n, m); return store.write(n, b, m); },
    copy: (f, t) => { note('copy', f, t); return store.copy(f, t); }, clear: names => { note('clear', names); return store.clear(names); } };
}
const live = async root => Object.fromEntries(await Promise.all((await filesIn(root)).filter(n => !/^(packs|releases)\//.test(n)).map(async n => [n, await readFile(join(root, n), 'utf8')])));

test('packs go first, then the other files, then the catalogue, then the copy for the way back', async () => {
  const store = watched(await folder()), from = await site(1, ['one', 'two']);
  assert.deepEqual(await publish(store, from, A), { added: 2, files: 5, large: 0 });
  const names = store.calls.map(c => c[0] === 'copy' ? c[2] : c[1]), files = ['app.js', 'index.html', 'partners/index.html', 'zoo.css', 'catalogue.json'];
  assert.ok(names.slice(0, 2).every(n => n.startsWith('packs/')));
  assert.deepEqual(names.slice(2), [...files, ...files.map(f => `releases/${A}/${f}`), `releases/${A}/files.json`, files]);
});

test('packs are kept for a year and every other file is checked again', async () => {
  const store = watched(await folder());
  await publish(store, await site(1, ['one']), A);
  for (const [, name, meta] of store.calls.filter(c => c[0] === 'create')) assert.deepEqual(meta, { type: 'application/json', cache: 'public, max-age=31536000, immutable' }, name);
  for (const [, name, meta] of store.calls.filter(c => c[0] === 'write')) assert.equal(meta.cache, 'no-cache', name);
  assert.equal(store.calls.find(c => c[1] === 'index.html')[2].type, 'text/html; charset=utf-8');
});

test('packs have a type that CloudFront compresses, and the 404 page is checked again', async () => {
  const from = await site(1, []), store = watched(await folder()), encoding = [];
  for (const [ext, text] of [['json', '{}'], ['jsonld', '[]']]) { const contentUrl = `packs/x.${ext}`; await mkdir(join(from, 'packs'), { recursive: true }); await writeFile(join(from, contentUrl), text); encoding.push({ contentUrl, sha256: createHash('sha256').update(text).digest('hex') }); }
  await writeFile(join(from, 'catalogue.json'), JSON.stringify({ encoding, hasPart: [] })); await writeFile(join(from, '404.html'), 'missing');
  await publish(store, from, A);
  const meta = name => store.calls.find(c => c[1] === name)[2];
  assert.equal(meta('packs/x.json').type, 'application/json');
  assert.equal(meta('packs/x.jsonld').type, 'application/json');
  assert.deepEqual(meta('404.html'), { type: 'text/html; charset=utf-8', cache: 'no-cache' });
});

test('a pack that is already there is never written again', async () => {
  const root = await folder();
  await publish(folderStore(root), await site(1, ['one', 'two']), A);
  const store = watched(root);
  assert.equal((await publish(store, await site(2, ['one', 'two', 'three']), B)).added, 1);
  assert.equal(store.calls.filter(c => c[0] === 'create').length, 1);
  assert.ok(store.calls.every(c => c[0] === 'create' || c[0] === 'clear' || !c.at(-1).toString().startsWith('packs/') && !c[1].startsWith('packs/')));
});

test('a pack that appears during a publish keeps its bytes', async () => {
  const root = await folder(), from = await site(1, ['one']), pack = (await filesIn(from)).find(n => n.startsWith('packs/')), store = { ...folderStore(root), names: async () => [] };
  await mkdir(join(root, 'packs')); await writeFile(join(root, pack), 'already here');
  assert.equal((await publish(store, from, A)).added, 0);
  assert.equal(await readFile(join(root, pack), 'utf8'), 'already here');
});

test('a stop at any point before the last live write leaves the old catalogue live, with all its packs', async () => {
  const old = await site(1, ['one', 'two']), next = await site(2, ['two', 'three']), oldCatalogue = await readFile(join(old, 'catalogue.json'), 'utf8');
  // One new pack and four other files come before the catalogue.
  for (let stopAt = 0; stopAt <= 5; stopAt++) {
    const root = await folder();
    await publish(folderStore(root), old, A);
    await assert.rejects(publish(watched(root, stopAt), next, B), /stopped/);
    assert.equal(await readFile(join(root, 'catalogue.json'), 'utf8'), oldCatalogue, `stop at ${stopAt}`);
    for (const { contentUrl, sha256 } of JSON.parse(oldCatalogue).encoding) assert.equal(createHash('sha256').update(await readFile(join(root, contentUrl))).digest('hex'), sha256);
  }
});

test('a release that stops before its list is written is not one to go back to', async () => {
  const root = await folder(), store = watched(root, 10);
  await assert.rejects(publish(store, await site(1, ['one']), A), /stopped/);
  await assert.rejects(back(folderStore(root), A), /there is no release/);
});

test('a pack that does not match the catalogue stops the release before the first write', async () => {
  const from = await site(1, ['one', 'two']), store = watched(await folder()), pack = (await filesIn(from)).find(n => n.startsWith('packs/'));
  await writeFile(join(from, pack), 'changed');
  await assert.rejects(publish(store, from, A), /SHA-256/);
  await rm(join(from, pack));
  await assert.rejects(publish(store, from, A), /which is not in/);
  assert.equal(store.calls.length, 0);
});

test('a file of an unknown type stops the release before the first write', async () => {
  const from = await site(1, ['one']), store = watched(await folder());
  await writeFile(join(from, 'photo.xyz'), '');
  await assert.rejects(publish(store, from, A), /no known content type/);
  assert.equal(store.calls.length, 0);
});

test('the way back restores each file of the named release, with the catalogue last', async () => {
  const root = await folder(), first = await site(1, ['one']);
  await publish(folderStore(root), first, A);
  const before = await live(root);
  await publish(folderStore(root), await site(2, ['two']), B);
  assert.notDeepEqual(await live(root), before);
  const store = watched(root);
  assert.deepEqual(await back(store, A), { commit: A, files: 5 });
  assert.deepEqual(await live(root), before);
  assert.equal(store.calls.filter(c => c[0] === 'copy').at(-1)[2], 'catalogue.json');
  assert.equal(store.calls.at(-1)[0], 'clear');
  assert.equal((await filesIn(root)).filter(n => n.startsWith('packs/')).length, 2);
});

test('after a publish that stops at any point, the way back restores each file of the last good release', async () => {
  const first = await site(1, ['one']), next = await site(2, ['two']);
  // One pack, five live files, their five copies, the list and the clearing of the cache.
  for (let stopAt = 0; stopAt < 13; stopAt++) {
    const root = await folder(), store = folderStore(root);
    await publish(store, first, A); await good(store, A);
    const before = await live(root);
    await assert.rejects(publish(watched(root, stopAt), next, B), /stopped/, `stop at ${stopAt}`);
    assert.equal((await back(store)).commit, A);
    assert.deepEqual(await live(root), before, `stop at ${stopAt}`);
  }
});

test('in a workflow, the way back says on the page of the run that there is no release to go back to', async () => {
  const env = { ...process.env, STORE_DIR: await folder(), GITHUB_ACTIONS: 'true' };
  await assert.rejects(promisify(execFile)(process.execPath, [fileURLToPath(new URL('back.mjs', import.meta.url))], { env }), e => e.code === 1 && /^::error::no release has passed the smoke journey yet/.test(e.stderr));
});

test('the way back with no commit takes the last release that passed the journey', async () => {
  const root = await folder(), store = folderStore(root);
  await publish(store, await site(1, ['one']), A);
  await assert.rejects(back(store), /no release has passed/);
  await good(store, A);
  const before = await live(root);
  await publish(store, await site(2, ['two']), B);
  assert.equal((await back(store)).commit, A);
  assert.deepEqual(await live(root), before);
});

test('the service worker goes last, after the catalogue, out and back, and is always asked for again', async () => {
  const root = await folder(), first = await site(1, ['one']), store = watched(root);
  await writeFile(join(first, 'sw.js'), 'worker 1');
  await publish(store, first, A);
  assert.deepEqual(store.calls.filter(c => c[0] === 'write').slice(-3, -1).map(c => c[1]), ['catalogue.json', 'sw.js']);
  assert.deepEqual(store.calls.find(c => c[1] === 'sw.js')[2], { type: 'text/javascript; charset=utf-8', cache: 'no-cache' });
  const again = watched(root);
  await back(again, A);
  assert.deepEqual(again.calls.filter(c => c[0] === 'copy').slice(-2).map(c => c[2]), ['catalogue.json', 'sw.js']);
});

test('the way back to a release with no service worker leaves one that ends itself', async () => {
  const root = await folder(), next = await site(2, ['two']);
  await publish(folderStore(root), await site(1, ['one']), A);
  await writeFile(join(next, 'sw.js'), 'worker 2');
  await publish(folderStore(root), next, B);
  const store = watched(root);
  await back(store, A);
  assert.match(await readFile(join(root, 'sw.js'), 'utf8'), /registration\.unregister\(\)/);
  assert.deepEqual([store.calls.at(-2)[1], store.calls.at(-1)[1].at(-1)], ['sw.js', 'sw.js']);
});

test('only a release that is there can be recorded as good', async () => {
  await assert.rejects(good(folderStore(await folder()), A), /there is no release/);
  await assert.rejects(good(folderStore(await folder()), '../x'), /not a full commit id/);
});

test('the three programs publish, record and restore a folder', async () => {
  const root = await folder(), LARGE_MANIFEST = join(await folder(), 'manifest.json'), node = (file, args, SITE_DIR) => promisify(execFile)(process.execPath, [fileURLToPath(new URL(file, import.meta.url)), ...args], { env: { ...process.env, STORE_DIR: root, SITE_DIR, LARGE_MANIFEST } });
  await writeFile(LARGE_MANIFEST, '[]');
  await node('publish.mjs', [A], await site(1, ['one'])); await node('good.mjs', [A]);
  const before = await live(root);
  await node('publish.mjs', [B], await site(2, ['two']));
  assert.match((await node('back.mjs', [])).stdout, new RegExp(`Release ${A} is live again`));
  assert.deepEqual(await live(root), before);
  await assert.rejects(node('back.mjs', ['c'.repeat(40)]), e => e.code === 1 && /there is no release/.test(e.stderr));
});

test('the bucket refuses to overwrite a pack, keeps the headers and clears only the named files', async () => {
  const sent = [], answer = async command => { const name = command.constructor.name; sent.push([name, command.input]);
    if (command.input.Key === 'packs/taken.json') throw Object.assign(new Error('taken'), { name: 'PreconditionFailed' });
    if (name === 'ListObjectsV2Command') return command.input.ContinuationToken ? { Contents: [{ Key: 'packs/b' }] } : { Contents: [{ Key: 'packs/a' }], NextContinuationToken: 'more' };
    return { Invalidation: { Id: '1' } }; };
  const store = await bucketStore({ bucket: 'site', distribution: 'D1', clients: { s3: { send: answer }, cloudfront: { send: answer } } }), meta = { type: 'application/json', cache: 'x' };
  assert.deepEqual(await store.names('packs/'), ['packs/a', 'packs/b']);
  assert.equal(await store.create('packs/new.json', 'x', meta), true);
  assert.equal(await store.create('packs/taken.json', 'x', meta), false);
  await store.copy(`releases/${A}/a b.json`, 'a b.json');
  await store.clear(['index.html', 'partners/index.html', 'app.js']);
  const inputs = sent.map(s => s[1]);
  assert.deepEqual([inputs[2].IfNoneMatch, inputs[2].ContentType, inputs[2].CacheControl], ['*', 'application/json', 'x']);
  assert.deepEqual([inputs[4].CopySource, inputs[4].Key, inputs[4].MetadataDirective], [`site/releases/${A}/a%20b.json`, 'a b.json', 'COPY']);
  assert.deepEqual(inputs[5].InvalidationBatch.Paths, { Quantity: 5, Items: ['/index.html', '/', '/partners/index.html', '/partners/', '/app.js'] });
});

test('name servers match in any order, and a mismatch prints the exact record to add', () => {
  assert.equal(missing(['ns-1.example.net', ' ns-2.example.org'], ['NS-2.example.org.', 'ns-1.example.net']), null);
  const text = missing(['ns-2.example.org', 'ns-1.example.net'], []);
  assert.match(text, /not set/);
  assert.ok(text.endsWith('vocabulator.polycode.co.uk. 300 IN NS ns-1.example.net.\nvocabulator.polycode.co.uk. 300 IN NS ns-2.example.org.'));
  assert.throws(() => missing([''], ['ns-1.example.net']), /is empty/);
});
