// The MCP server with the lessons of the live site: what it asks for, what it refuses, and what it does when the site is silent.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { openStore } from '../mcp/store.mjs';
import { connect } from './mcp-client.mjs';

const read = f => readFileSync(new URL(`../app/${f}`, import.meta.url)), server = new URL('../mcp/server.mjs', import.meta.url).pathname, hex = b => createHash('sha256').update(b).digest('hex');
const nameOf = (cat, name) => [cat, ...cat.hasPart].flatMap(p => p.encoding).find(e => e.name === name);
/** A later site: the exercises of `late` have a new answer, and `brand` is a list that no package has. */
function later(change = () => {}) {
  const cat = JSON.parse(read('catalogue.json')), files = new Map(), put = (e, text) => { const b = Buffer.from(text), sha256 = hex(b); Object.assign(e, { sha256, contentSize: b.length, contentUrl: `packs/${e.name}.${sha256.slice(0, 10)}.${e.contentUrl.split('.').at(-1)}` }); files.set(e.contentUrl, b); };
  const late = nameOf(cat, 'items-en-GB-nl-NL-late'); put(late, read(late.contentUrl).toString().replaceAll('mijn trein', 'mijn bus').replaceAll('Mijn trein', 'Mijn bus'));
  const brand = structuredClone(cat.hasPart.find(l => l.identifier === 'market')); Object.assign(brand, { identifier: 'brand', position: 900, encoding: brand.encoding.filter(e => !e.contentUrl.startsWith('large/')) });
  for (const e of brand.encoding) { const text = read(e.contentUrl).toString().replaceAll('market-', 'brand-'); e.name = e.name.replace(/market$/, 'brand'); put(e, text); }
  cat.hasPart.push(brand); change(cat, files);
  return { cat, files };
}
async function site(t, { cat, files }) {
  const s = { asked: [], how: 'ok' }, http = createServer((q, r) => {
    let body = ''; q.on('data', d => { body += d; }).on('end', () => {
      s.asked.push({ method: q.method, url: q.url, body, headers: Object.keys(q.headers) });
      if (s.how === 'silent') return;
      const f = q.url.slice(1), bytes = f === 'catalogue.json' ? Buffer.from(JSON.stringify(cat)) : files.get(f) ?? (() => { try { return read(f); } catch { return null; } })();
      r.writeHead(bytes ? 200 : 404).end(bytes ?? '');
    });
  });
  await new Promise(ok => http.listen(0, '127.0.0.1', ok));
  t.after(() => { http.close(); http.closeAllConnections(); });
  return Object.assign(s, { url: `http://127.0.0.1:${http.address().port}/`, close: () => new Promise(ok => { http.close(ok); http.closeAllConnections(); }) });
}
const late = async call => (await call('get_lesson', { list: 'late' })).value.exercises.map(e => e.example_answer).join('|');

test('as installed the server asks no site for anything', async t => {
  const s = await site(t, later()), { call } = await connect(t, { server, env: { VOCABULATOR_URL: s.url } });
  assert.match(await late(call), /trein/);
  for (const off of ['', 'false', 'off']) await connect(t, { server, env: { VOCABULATOR_URL: s.url, VOCABULATOR_ONLINE: off } });
  assert.deepEqual(s.asked, []);
});
test('with the setting on it teaches the lessons of the site, asks for each file one time, and sends no answer, no progress and no id', async t => {
  const s = await site(t, later()), { call } = await connect(t, { server, env: { VOCABULATOR_URL: s.url, VOCABULATOR_ONLINE: 'true' } });
  assert.match(await late(call), /bus/);
  const { value, said } = await call('get_lesson', { list: 'brand' });
  assert.equal(said.length, 1, 'there is nothing to tell');
  for (const e of value.exercises.slice(0, 3)) assert.equal((await call('check_answer', { exercise: e.id, answer: 'a secret answer' })).error, false);
  await call('progress'); await call('get_lesson', { list: 'hello' }); await late(call);
  const urls = s.asked.map(a => a.url);
  assert.equal(new Set(urls).size, urls.length, 'no file is asked for twice');
  assert.ok(urls.every(u => u === '/catalogue.json' || /^\/packs\/(items|lexicon)-[\w.-]+$/.test(u)), `${urls}`);
  assert.ok(!urls.some(u => u.includes('hello')), 'a file that came with the server is not asked for');
  for (const a of s.asked) { assert.deepEqual([a.method, a.body], ['GET', '']); assert.ok(!a.headers.some(h => ['cookie', 'authorization', 'referer', 'origin'].includes(h))); }
});
test('a file with a wrong hash is refused: the bundled one takes its place with a word, and a list with no bundled one says why', async t => {
  const s = await site(t, later((cat, files) => { for (const n of ['items-en-GB-nl-NL-late', 'items-en-GB-nl-NL-brand']) files.set(nameOf(cat, n).contentUrl, Buffer.from('{}')); })), { call } = await connect(t, { server, env: { VOCABULATOR_URL: s.url, VOCABULATOR_ONLINE: 'on' } });
  const { value, said } = await call('get_lesson', { list: 'late' });
  assert.match(JSON.stringify(value), /trein/);
  assert.match(said.at(-1), /^Tell the learner: The live site gave a damaged file/);
  const brand = await call('get_lesson', { list: 'brand' });
  assert.ok(brand.error); assert.match(brand.value, /damaged file, and this lesson did not come with this program/);
});
test('a site that is gone, silent or of another form leaves the bundled lessons, and the learner is told', async t => {
  const { cat } = JSON.parse(JSON.stringify({ cat: JSON.parse(read('catalogue.json')) }));
  for (const how of ['gone', 'silent', 'another form', 'no hash']) {
    const s = await site(t, later(c => { if (how === 'another form') c.version = '3'; if (how === 'no hash') delete c.encoding[0].sha256; })); if (how === 'gone') await s.close(); if (how === 'silent') s.how = 'silent';
    const store = await openStore({ online: true, site: s.url, wait: 300 });
    assert.deepEqual(store.catalogue, cat, how); assert.match(store.note(), /live site did not give its lessons/);
  }
  const { call } = await connect(t, { server, env: { VOCABULATOR_URL: 'http://127.0.0.1:9/', VOCABULATOR_ONLINE: 'on' } });
  assert.match((await call('list_lessons')).said[0], /^Tell the learner: The live site did not give/);
});
test('the sound of a list, and an address outside the lesson files, are left out and never asked for', async t => {
  const s = await site(t, later(c => { c.hasPart.at(-1).encoding.push({ name: 'audio-nl-NL-brand', contentUrl: 'large/audio/nl-NL-brand.0123456789.mp3', sha256: '0'.repeat(64) }); c.encoding.push({ name: 'posts-other', contentUrl: 'https://example.com/x', sha256: '0'.repeat(64) }); })), store = await openStore({ online: true, site: s.url });
  assert.equal(store.note(), '');
  assert.ok(store.catalogue.hasPart.some(l => l.identifier === 'brand'));
  for (const n of ['audio-nl-NL-brand', 'posts-other']) assert.equal(nameOf(store.catalogue, n), undefined);
});
test('a site that stops in the middle costs one wait, and what was read stays', async t => {
  const s = await site(t, later()), store = await openStore({ online: true, site: s.url, wait: 300 }), of = n => nameOf(store.catalogue, n);
  await store.pack(of('items-en-GB-nl-NL-brand')); s.how = 'silent';
  const began = Date.now(), asked = s.asked.length;
  assert.match(JSON.stringify(await store.pack(of('items-en-GB-nl-NL-late'))), /trein/);
  await assert.rejects(store.pack(of('lexicon-nl-NL-brand')), /did not answer/); await assert.rejects(store.pack(of('lexicon-en-GB-brand')), /did not answer/);
  assert.ok(await store.pack(of('items-en-GB-nl-NL-brand')));
  assert.equal(s.asked.length, asked + 1); assert.ok(Date.now() - began < 900);
});
