// The quirks as pages: what each page holds, the site map, and the one setting that decides for search engines.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { lists } from '../build/content.mjs';
import { posts } from '../build/posts.mjs';
import { fileOf, indexed, marked, quirkPage, robots, siteMap } from '../build/quirks.mjs';
import { wordsIn } from '../build/words.mjs';
import { ADDRESS, PREVIEW } from '../infra/lib/settings.mjs';
import { open, parts, PLANTED, read } from '../pipeline/quirks.mjs';

const dist = new URL('../dist/', import.meta.url), page = f => readFileSync(new URL(f, dist), 'utf8'), json = f => JSON.parse(readFileSync(new URL('../' + f, import.meta.url), 'utf8'));
const textIn = p => [p.title, p.hook, ...p.body, ...p.cues.map(c => c.q), ...p.lines.map(l => l[2]), ...p.sources.flatMap(s => [s.title, s.says])];
const schema = html => JSON.parse(html.split('<script type="application/ld+json">')[1].split('</script>')[0]);

test('each quirk has a page with its text, its examples, its sources, its lesson and its data for search engines', () => {
  assert.deepEqual(posts.map(fileOf).sort(), ['appen', 'bonnetje', 'half-tien', 'nodig-hebben', 'pinnen', 'u-of-je'].map(n => `quirks/${n}.html`));
  assert.deepEqual(readdirSync(new URL('quirks/', dist)).sort(), [...posts.map(p => `${p.page}.html`), 'quirk.js'].sort());
  for (const p of posts) {
    const h = page(fileOf(p)), d = schema(h), list = lists.find(l => l.id === p.list);
    for (const b of p.body) assert.ok(h.includes(marked(b, p.english)), b);
    for (const [nl, en] of p.examples) assert.ok(h.includes(`<span lang="nl-NL">${nl}</span>`) && h.includes(en), nl);
    for (const s of p.sources) assert.ok(h.includes(`href="${s.url}"`), s.url);
    for (const [, nl] of p.lines) assert.ok(h.includes(nl), nl);
    assert.ok(h.includes(`href="../#l.en-GB-nl-NL.${p.list}">Open the lesson: ${list.title.en}<`), p.list);
    assert.match(h, /<meta name="description" content="[^"]{60,}">/); assert.match(h, /not yet read by a native speaker/);
    assert.deepEqual([d['@type'], d.url, d.headline], [['Article', 'LearningResource'], `https://${ADDRESS}/${fileOf(p)}`, p.title.replace(/[“”]/g, '')]);
    assert.deepEqual(d.citation.map(c => c.url), p.sources.map(s => s.url));
  }
});

test('a page loads files of the site alone, and each one is there', () => {
  for (const p of posts) for (const [, u] of page(fileOf(p)).matchAll(/<(?:link|script|img)\b[^>]*(?:src|href)="([^"]+)"/g)) if (!u.startsWith(`https://${ADDRESS}/`)) assert.ok(existsSync(new URL(u, new URL('quirks/', dist))), u);
});

test('each lesson of a quirk is a list of the full course', () => { for (const p of posts) assert.ok(json('build/lists.json').find(l => l.id === p.list).n > 6, p.id); });

test('what stands in quotes is a known Dutch word, or the post names it as English', () => {
  const d = json('content/definitions/nl-NL.json').words, own = json('content/definitions/own.json').words, free = new Set(['half nine', 'Kloktijdgrammatica', 'allomorfen', 'verkleinwoordsuffix', 'vervoeging', 'geschiedenis', 'ontwikkeling', 'schroevendraaier', 'ep', 'whatsappen', 'vorming', 'wettig', 'betaalmiddel', 'substantieven', 'verkleinwoorden', 'cash']);
  const unknown = []; for (const p of posts) for (const t of [p.title, p.hook, ...p.body, ...p.cues.map(c => c.q)]) for (const [, q] of t.matchAll(/“([^”]+)”/g)) if (!p.english.includes(q)) for (const w of wordsIn(q)) if (!d[w] && !own[w] && !free.has(w)) unknown.push(`${p.id}: ${w}`);
  assert.deepEqual(unknown, []);
  for (const p of posts) for (const e of p.english) assert.ok(textIn(p).some(t => t.includes(`“${e}”`)), `${p.id}: “${e}” is nowhere`);
});

test('each source has an address and backs sentences that stand in the post', () => {
  for (const p of posts) { assert.ok(p.sources.length > 1, p.id); for (const s of p.sources) { assert.match(s.url, /^https:\/\//); assert.ok(s.backs.length, s.url); for (const b of s.backs) assert.ok([`${p.title}\n${p.hook}`, p.hook, ...p.body].some(t => t.includes(b)), b); } }
});

test('each part of each quirk has two yeses for its present text, from judges that named the planted faults', () => {
  const kept = json('pipeline/quirks.json'); assert.deepEqual(posts.flatMap(p => open(p, kept).map(x => `${p.id}/${x}`)), []);
  const version = +readFileSync(new URL('../pipeline/prompts/quirks.md', import.meta.url), 'utf8').match(/version: (\d+)/)[1];
  assert.equal(kept.prompt, version); assert.equal(kept.trial.version, version); for (const j of ['a', 'b']) assert.ok(kept.trial[j].named / kept.trial.planted >= .9, `${j} named ${kept.trial[j].named} of ${kept.trial.planted}`);
  for (const [id, part, from] of PLANTED) assert.ok(parts(posts.find(p => p.id === id)).get(part).includes(from), `${id}/${part} has no place for its fault`);
  // One letter more in a part, and its verdicts no longer count.
  const p = structuredClone(posts[0]); p.body[1] += '!'; assert.deepEqual(open(p, kept), ['text-2']); assert.throws(() => read('{"verdicts":[{"id":"q1","marks":"yny","reason":""}]}', ['q1']), /q1/); assert.throws(() => read('{"verdicts":[]}', ['q1']), /q1/);
});

test('the site map names the app and each quirk', () => { assert.deepEqual([...page('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]), ['', ...posts.map(fileOf)].map(f => `https://${ADDRESS}/${f}`)); assert.equal(page('sitemap.xml'), siteMap(posts, ADDRESS)); });

test('one setting decides what search engines may do', () => {
  const noindex = '<meta name="robots" content="noindex">', pages = readdirSync(dist, { recursive: true }).filter(f => f.endsWith('.html'));
  assert.equal(existsSync(new URL('robots.txt', dist)), !PREVIEW); for (const f of pages) assert.equal(page(f).includes(noindex), PREVIEW || ['404.html', 'stats.html'].includes(f), f);
  assert.equal(robots(true, ADDRESS), null); assert.equal(robots(false, ADDRESS), `User-agent: *\nDisallow: /stats.html\n\nSitemap: https://${ADDRESS}/sitemap.xml\n`);
  const html = `<head>${noindex}</head>`; assert.equal(indexed('index.html', html, true), html); assert.equal(indexed('index.html', html, false), '<head></head>'); assert.equal(indexed('404.html', html, false), html); assert.throws(() => indexed('new.html', '<head></head>', true), /new\.html/);
});

test('a text with an angle bracket cannot end its element', () => {
  const p = { ...posts[0], hook: 'A <b>bold</b> “half tien” </title>', body: ['One & two </textarea>'] }, h = quirkPage(p, { posts, lists, words: () => 'x', address: ADDRESS });
  assert.ok(!h.includes('<b>bold') && !h.includes('</textarea>')); assert.equal(schema(h).articleBody, 'One & two </textarea>');
});
