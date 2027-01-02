// One page for each quirk, a site map, and what a search engine may do with the site. All of it is plain HTML, so each page reads with no script.
// The text comes from posts.mjs, which the app's article, the episode and its captions come from too.
import { esc, shell } from './page.mjs'; import { canonical } from '../app/core.js';
export const SCRIPT = 'quirks/quirk.js', fileOf = p => `quirks/${p.page}.html`;
const COURSE = 'en-GB-nl-NL', BYSA = 'https://creativecommons.org/licenses/by-sa/4.0/', nl = x => `<span lang="nl-NL">${esc(x)}</span>`, plain = x => x.replace(/[“”]/g, '');
/** What stands in quotes is Dutch, apart from the phrases that the post names as English. */
export const marked = (text, english) => text.split(/(“[^”]+”)/).map(x => x.startsWith('“') && !english.includes(x.slice(1, -1)) ? `“${nl(x.slice(1, -1))}”` : esc(x)).join('');
/** JSON in a page: with no “<” in it, no text can end the element that holds it. */
const data = (type, value, id = '') => `<script type="${type}"${id}>${JSON.stringify(value).replaceAll('<', '\\u003c')}</script>`;
const clock = time => { const [h, m] = time.split(':').map(Number), hand = (a, d, w, c) => `<path d="${d}" stroke="${c}" stroke-width="${w}" stroke-linecap="round" transform="rotate(${a} 100 100)"/>`;
  return `<svg viewBox="0 0 200 200" class="ck" role="img" aria-label="A clock at ${time}"><circle cx="100" cy="100" r="94" fill="#fff" stroke="var(--blue)" stroke-width="8"/>${Array.from({ length: 12 }, (_, i) => `<path d="M100 16v${i % 3 ? 9 : 18}" stroke="#222" stroke-width="${i % 3 ? 3 : 6}" transform="rotate(${i * 30} 100 100)"/>`).join('')}${hand((h % 12) * 30 + m / 2, 'M100 108V52', 11, '#222')}${hand(m * 6, 'M100 112V28', 7, 'var(--blue)')}<circle cx="100" cy="100" r="8" fill="#222"/></svg>`; };
const at = n => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`, answer = c => c.options ? c.options[0] : canonical(c.accept), isTime = x => /^[\d:]+$/.test(x), said = x => isTime(x) ? esc(x) : nl(x);
const CSS = '.ep summary{min-height:44px;padding-block:9px;cursor:pointer}.ep .scenes{list-style:none;margin:0;padding:0}.scenes li{display:grid;grid-template-columns:3em 64px minmax(0,1fr);gap:4px 12px;align-items:center;padding:10px 0;border-top:1px solid var(--line)}.scenes .ck{width:64px}.scenes div{grid-column:3}.scenes .line{font-weight:700}.src{display:grid;gap:16px;margin:0;padding:0;list-style:none}.src a{display:inline-block;min-height:24px}.more{display:flex;flex-wrap:wrap;gap:10px 22px;margin:0;padding:0;list-style:none}.more a{display:inline-block;min-height:44px;align-content:center}a.btn{text-decoration:none;display:inline-grid;place-items:center}';
/** `words` are the definitions that the page shows, from the files of the build. */
export function quirkPage(p, { posts, lists, words, address }) {
  const q = x => marked(x, p.english), list = lists.find(l => l.id === p.list), url = `https://${address}/${fileOf(p)}`, lesson = `../#l.${COURSE}.${p.list}`, title = plain(p.title), description = `${plain(p.hook)} ${plain(p.body[0])}`;
  const about = { '@context': 'https://schema.org', '@type': ['Article', 'LearningResource'], '@id': url, url, headline: title, description: plain(p.hook), articleBody: p.body.map(plain).join('\n\n'), inLanguage: 'en-GB', license: BYSA, isAccessibleForFree: true, learningResourceType: 'Article', educationalLevel: 'A1', about: p.cite.map(w => ({ '@type': 'DefinedTerm', name: w, inLanguage: 'nl-NL' })), author: { '@type': 'Organization', name: 'Polycode Limited' }, publisher: { '@type': 'Organization', name: 'Polycode Limited' }, citation: p.sources.map(s => ({ '@type': 'WebPage', name: plain(s.title), url: s.url, publisher: { '@type': 'Organization', name: s.by } })), isPartOf: { '@type': 'WebSite', name: 'Polycode Vocabulator', url: `https://${address}/` } };
  return shell({ title, description, url, up: '../', css: CSS, head: `${data('application/ld+json', about)}<script type="module" src="quirk.js"></script>`, body: `<article class="post">
<div><h1>${q(p.title)}</h1><p class="lede">${q(p.hook)}</p></div>
<div class="body">
${p.body.map(b => `<p>${q(b)}</p>`).join('\n')}
<table><caption class="sr">Examples</caption><thead class="sr"><tr><th>Dutch</th><th>English</th></tr></thead><tbody>${p.examples.map(([a, b]) => `<tr><td><b>${nl(a)}</b></td><td>${esc(b)}</td></tr>`).join('')}</tbody></table>
</div>
<div class="row"><a class="btn go" href="${lesson}">Open the lesson: ${esc(list.title.en)}</a></div>
<section class="ep" id="episode"><h2>The episode</h2>
<ol class="scenes" id="scenes">
${p.lines.map(([t, dutch, english, c]) => `<li data-at="${t}"><span>${at(t)}</span>${c ? clock(c) : ''}<div>${dutch ? `<p class="line">${nl(dutch)}</p>` : ''}<p>${q(english)}</p></div></li>`).join('\n')}
</ol>
<div id="asked"><h3>Questions in the episode</h3><ul>${p.cues.map(c => `<li><span class="q">${q(c.q)}</span>${/[.?!]$/.test(c.q) ? '' : '.'} ${c.options ? `<span class="note">(${[...c.options].sort().map(said).join(', ')})</span> ` : ''}Answer: <b>${said(answer(c))}</b></li>`).join('')}</ul></div>
${data('application/json', { seconds: p.seconds, cues: p.cues.map(c => ({ startOffset: c.at, options: c.options, accept: c.accept })) }, ' id="data"')}
</section>
<section><h2>Sources</h2><ul class="src">
${p.sources.map(s => `<li><a href="${s.url}">${esc(s.by)}: ${marked(s.title, p.english)}</a><p>${q(s.says)}</p></li>`).join('\n')}
</ul></section>
<section><h2>Words in this post</h2>${p.cite.map(w => `<div class="li"><b lang="nl-NL" style="flex:0 0 6em">${esc(w)}</b><span class="grow" style="flex-basis:120px">${esc(words(w))}</span><a href="https://en.wiktionary.org/wiki/${encodeURIComponent(w)}#Dutch" aria-label="${esc(w)} on Wiktionary">Wiktionary</a></div>`).join('')}
<p class="note" style="margin-top:12px">Meanings: Wiktionary contributors, <a href="${BYSA}">CC BY-SA 4.0</a>, shortened. This page is under the same licence. The Dutch is not yet read by a native speaker.</p></section>
<section><h2>More odd things about Dutch</h2><ul class="more">${posts.filter(x => x !== p).map(x => `<li><a href="${x.page}.html">${marked(x.title, x.english)}</a></li>`).join('')}</ul></section>
</article>` }); }
export const siteMap = (posts, address) => `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${['', ...posts.map(fileOf)].map(f => `<url><loc>https://${address}/${f}</loc></url>`).join('\n')}\n</urlset>\n`;
/** A preview has no such file: one that is there invites a search engine, whatever it says. */
export const robots = (preview, address) => preview ? null : `User-agent: *\nDisallow: /stats.html\n\nSitemap: https://${address}/sitemap.xml\n`;
const NOINDEX = '<meta name="robots" content="noindex">', HIDDEN = new Set(['404.html', 'stats.html']);
/** A page as the site serves it: the mark for search engines stays while the site is a preview, and always on a page that nobody looks for. */
export const indexed = (file, html, preview) => { if (html.split(NOINDEX).length !== 2) throw Error(`${file} needs the line ${NOINDEX} one time`); return preview || HIDDEN.has(file) ? html : html.replace(NOINDEX, ''); };
