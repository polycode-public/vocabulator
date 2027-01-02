import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { download, whole } from '../large/download.js';
import { faultsIn, siteName } from '../large/files.mjs';
import { filesIn } from './store.mjs';
import { typeOf } from './types.mjs';

const CATALOGUE = 'catalogue.json', WORKER = 'sw.js', GOOD = 'releases/good.json';
const PACK = 'public, max-age=31536000, immutable', CHANGES = 'no-cache';
const listOf = commit => `releases/${commit}/files.json`;
const json = value => JSON.stringify(value, null, 1) + '\n';
const meta = name => ({ type: typeOf(name), cache: /^(packs|large)\//.test(name) ? PACK : CHANGES });
// The catalogue names the packs of a release, so it goes after the other files: until then the old one is live and complete.
// The service worker names every other file, so it goes last: a device that finds it then finds each file that it names.
const inOrder = names => [...names.filter(n => n !== CATALOGUE && n !== WORKER), CATALOGUE, ...names.filter(n => n === WORKER)];

export function checkCommit(commit) {
  if (!/^[0-9a-f]{40}$/.test(commit ?? '')) throw new Error(`"${commit}" is not a full commit id of 40 characters`);
  return commit;
}

// A pack can never be corrected after it is published, so a wrong one stops the release before the first write.
// A large file is not in the folder: it comes from the manifest, and its hash is checked when it is taken.
async function checkPacks(site, names, large) {
  const catalogue = JSON.parse(await readFile(join(site, CATALOGUE), 'utf8'));
  for (const { contentUrl, sha256 } of [catalogue, ...catalogue.hasPart].flatMap(part => part.encoding)) {
    if (large.some(e => siteName(e) === contentUrl && e.sha256 === sha256)) continue;
    if (!names.includes(contentUrl)) throw new Error(`the catalogue names ${contentUrl}, which is not in ${site}`);
    if (createHash('sha256').update(await readFile(join(site, contentUrl))).digest('hex') !== sha256) throw new Error(`${contentUrl} does not have the SHA-256 that the catalogue gives`);
  }
}

// Every new file is here and right before the first one goes up, so a wrong one leaves the site as it was.
async function takeLarge(store, entries, options) {
  const faults = faultsIn(entries);
  if (faults.length) throw new Error(faults.join('. '));
  const there = new Set(entries.length ? await store.names('large/') : []), ready = [];
  for (const entry of entries.filter(e => !there.has(siteName(e)))) {
    // The source has the file as its author made it. Only the copy on the site is packed.
    try { const bytes = await whole(await download(entry.from, options), { ...entry, gzip: undefined }); ready.push([siteName(entry), entry.gzip ? gzipSync(bytes, { level: 9 }) : bytes]); }
    catch (error) { throw new Error(`${entry.name} from ${entry.from}: ${error.message}`, { cause: error }); }
  }
  return ready;
}

export async function publish(store, site, commit, { large = [], ...options } = {}) {
  checkCommit(commit);
  const names = await filesIn(site), packs = names.filter(n => n.startsWith('packs/')), files = names.filter(n => !n.startsWith('packs/'));
  if (!files.includes(CATALOGUE)) throw new Error(`${site} has no ${CATALOGUE}`);
  names.forEach(typeOf);
  await checkPacks(site, names, large);

  let fetched = 0;
  for (const [name, bytes] of await takeLarge(store, large, options)) if (await store.create(name, bytes, meta(name))) fetched++;
  const there = new Set(await store.names('packs/'));
  let added = 0;
  for (const name of packs) if (!there.has(name) && await store.create(name, await readFile(join(site, name)), meta(name))) added++;
  const order = inOrder(files);
  for (const name of order) await store.write(name, await readFile(join(site, name)), meta(name));

  for (const name of order) await store.copy(name, `releases/${commit}/${name}`);
  // The list goes last, so a release with a list is a whole one.
  await store.write(listOf(commit), json({ commit, files: order }), { type: typeOf('files.json'), cache: CHANGES });
  await store.clear(order);
  return { added, files: order.length, large: fetched };
}

async function filesOf(store, commit) {
  const list = await store.read(listOf(checkCommit(commit)));
  if (!list) throw new Error(`there is no release ${commit}`);
  return JSON.parse(list).files;
}

export async function good(store, commit) {
  await filesOf(store, commit);
  await store.write(GOOD, json({ commit }), { type: typeOf(GOOD), cache: CHANGES });
}

export async function back(store, commit) {
  if (!commit) {
    const last = await store.read(GOOD);
    if (!last) throw new Error('no release has passed the smoke journey yet, so there is none to go back to');
    commit = JSON.parse(last).commit;
  }
  const files = await filesOf(store, commit);
  for (const name of inOrder(files)) await store.copy(`releases/${commit}/${name}`, name);
  const retire = !files.includes(WORKER) && await store.read(WORKER) !== null;
  if (retire) await store.write(WORKER, await readFile(fileURLToPath(new URL('retired-sw.js', import.meta.url))), meta(WORKER));
  await store.clear(retire ? [...files, WORKER] : files);
  return { commit, files: files.length };
}
