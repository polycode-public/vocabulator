// Opens the app with no connection. The build (site.mjs) puts the files of the release and their hashes here, so a new
// release is a new sw.js, and that is how a browser finds it. A page gets each file of the app from one release alone.
// The page itself keeps the lesson files, in a cache of their own (app.js, "packs").
const VERSION = 'none', FILES = {};
const APP = 'vocabulator-app-', CACHE = APP + VERSION;
const at = path => new URL(path, registration.scope).href;
const hash = async bytes => [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(b => b.toString(16).padStart(2, '0')).join('');

// A page is always fetched, because its security headers come with it and can change when its text does not.
async function kept(path, sha256) {
  if (path.endsWith('.html')) return null;
  for (const name of await caches.keys()) if (name.startsWith(APP)) {
    const old = await (await caches.open(name)).match(at(path));
    if (old && await hash(await old.clone().arrayBuffer()) === sha256) return old;
  }
  return null;
}

async function keep(cache, path, sha256) {
  let file = await kept(path, sha256);
  // The second way goes past the browser's own cache, which can hold a damaged file.
  for (const how of ['no-cache', 'reload']) if (!file) {
    const got = await fetch(at(path), { cache: how, credentials: 'omit' });
    if (got.ok && await hash(await got.clone().arrayBuffer()) === sha256) file = got;
  }
  // During a publish some files are new and some are old. The install then fails, and the browser tries again later.
  if (!file) throw Error(`${path} is not the file of this release`);
  await cache.put(at(path), file);
}

addEventListener('install', event => event.waitUntil(caches.open(CACHE).then(cache => Promise.all(Object.entries(FILES).map(([path, sha256]) => keep(cache, path, sha256))))));

// This comes when no page uses the old release, or when the learner asked for the new one.
addEventListener('activate', event => event.waitUntil(caches.keys().then(names => Promise.all(names.filter(n => n.startsWith(APP) && n !== CACHE).map(n => caches.delete(n))))));

addEventListener('message', event => { if (event.data === 'change') skipWaiting(); });

addEventListener('fetch', event => {
  const { request } = event, url = new URL(request.url), scope = registration.scope;
  if (request.method !== 'GET' || !url.href.startsWith(scope)) return;
  const path = url.href.slice(scope.length).replace(/[?#].*/s, '') || 'index.html';
  if (Object.hasOwn(FILES, path)) event.respondWith(caches.open(CACHE).then(cache => cache.match(at(path))).then(file => file ?? fetch(request)));
  // The speech model has its own store, and two of its files are programs, which a page can only import from an address.
  else if (path.startsWith('large/speech/')) event.respondWith(caches.open('vocabulator-speech').then(cache => cache.match(at(path))).then(file => file ? new Response(file.body, { headers: { 'content-type': /\.m?js$/.test(path) ? 'text/javascript' : 'application/octet-stream' } }) : fetch(request)));
  else if (request.mode === 'navigate') event.respondWith(fetch(request).catch(async () => await (await caches.open(CACHE)).match(at('404.html')) ?? Response.error()));
});
