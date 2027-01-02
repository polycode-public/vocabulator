// What axe-core does not see. Each function looks at the page as it stands and gives the faults that it finds.
import { readFileSync } from 'node:fs';
import { lists } from '../build/content.mjs';
import { posts } from '../build/posts.mjs';
import { expand } from '../app/core.js';

const definitions = JSON.parse(readFileSync(new URL('../content/definitions/nl-NL.json', import.meta.url), 'utf8')).words;

/** Shared by the functions below, inside the page. */
const TOOLS = `
  const name = e => \`<\${e.tagName.toLowerCase()}\${e.id ? '#' + e.id : ''}\${typeof e.className === 'string' && e.className ? '.' + e.className.split(' ').join('.') : ''}> \${(e.innerText || e.getAttribute('aria-label') || '').replace(/\\s+/g, ' ').trim().slice(0, 40)}\`;
  const shown = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && !e.closest('[hidden]'); };
  const rgb = c => { const x = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); x.fillStyle = c; x.fillRect(0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data]; };
  const light = ([r, g, b]) => { const f = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
  const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
  const behind = e => { for (let p = e; p; p = p.parentElement) { const c = rgb(getComputedStyle(p).backgroundColor); if (c[3] > 200) return c; } return [255, 255, 255, 255]; };
`;
const inPage = (page, body, arg) => page.evaluate(`(arg => { ${TOOLS} ${body} })(${JSON.stringify(arg ?? null)})`);

/** The element with the focus: can it be seen, and is it clear of everything that lies over the page? A field that is not seen shows the focus on its label. */
export const focusFaults = page => inPage(page, `
  const e = document.activeElement; if (!e || e === document.body) return ['nothing has the focus'];
  const o = e.matches('.sr') ? e.closest('label') : e, s = getComputedStyle(o), r = o.getBoundingClientRect(), out = [];
  if (s.outlineStyle === 'none' || parseFloat(s.outlineWidth) < 2) out.push('no outline: ' + name(e));
  else if (contrast(rgb(s.outlineColor), behind(o.parentElement)) < 3) out.push('a pale outline: ' + name(e));
  const points = [.5, .1, .9].flatMap(x => [.5, .15, .85].map(y => [r.left + r.width * x, r.top + r.height * y])).filter(([x, y]) => x >= 0 && y >= 0 && x < innerWidth && y < innerHeight);
  const free = points.filter(([x, y]) => { const t = document.elementFromPoint(x, y); return t && (o.contains(t) || t.contains(o)); });
  if (!free.length) out.push('covered or off the screen: ' + name(e));
  return out;`);

/** Targets under 24 by 24 pixels, and main ones under 44. A link or a word inside a sentence is as high as its line, as WCAG 2.5.8 allows. */
export const targetFaults = page => inPage(page, `
  const MAIN = '.btn, #nav a, #cog, .book, .opts button, .tiles button, .chips button, .posts button, select, textarea, .seg button, summary', out = [];
  // The bars of the stats page are as wide as a day. The table under them has each figure, which WCAG 2.5.8 accepts in their place.
  for (const e of document.querySelectorAll('a[href], button, input, select, textarea, summary')) { if (!shown(e) || e.matches('.sr, .bars button')) continue;
    const label = e.closest('label.sw'), r = (label ?? e).getBoundingClientRect(), least = e.matches(MAIN) || label ? 44 : 24;
    const inText = e.matches('a:not(.btn)') && getComputedStyle(e).display === 'inline' && e.closest('p, li, td, span, label');
    if (!inText && (r.height < least - .5 || (r.width < 24 - .5))) out.push(\`\${Math.round(r.width)} by \${Math.round(r.height)}, and it needs \${least}: \${name(e)}\`); }
  return out;`);

/** A page that scrolls from side to side, and a text that is cut. A table may scroll in its own box. */
export const widthFaults = page => inPage(page, `
  const out = [], W = document.documentElement.clientWidth; if (document.documentElement.scrollWidth > W) out.push('the page is ' + document.documentElement.scrollWidth + ' wide in ' + W);
  for (const e of document.querySelectorAll('body *')) { if (!shown(e) || e.closest('.sr, svg, .scroll, .plot') || e.matches('textarea, input, select, .stage, .meter, .bar, .mk')) continue; const s = getComputedStyle(e), r = e.getBoundingClientRect();
    if (r.right > W + 1 || r.left < -1) out.push('off the screen: ' + name(e));
    if (s.display !== 'inline' && s.overflowX !== 'visible' && e.scrollWidth > e.clientWidth + 1) out.push('cut: ' + name(e));
    if (s.display !== 'inline' && s.overflowY === 'hidden' && e.scrollHeight > e.clientHeight + 3) out.push('cut: ' + name(e)); }
  return out;`);

const bare = s => s.toLowerCase().replaceAll('’', "'").replace(/[.,!?¿¡:;“”"…]/g, '').replace(/\s+/g, ' ').trim();
const of = g => new Set(lists.filter(l => l.title[g]).flatMap(l => [l.title[g], ...l.words.map(w => w.t[g]), ...l.sents.flatMap(s => s.t[g].flatMap(expand)), ...(l.read ? [...l.read.t[g].split('\n'), l.read.q[g], ...l.read.o[g]] : [])]).concat(g === 'nl' ? posts.flatMap(p => [...p.cite, ...p.lines.map(x => x[1]), ...p.examples.map(x => x[0])]) : []).map(bare).filter(Boolean));
// A gloss can be written as the Dutch word is, such as “half”.
const english = new Set([...of('en'), ...Object.values(definitions).flatMap(w => w.entries.flatMap(e => e.gloss)).map(bare)]);
/** Every Dutch text of the lessons that is no English text too. */
export const DUTCH = [...of('nl')].filter(x => !english.has(x) && x.length > 2);
const dutch = of('nl');
/** Every English text of the lessons that is no Dutch text too. A single word can be both. */
export const ENGLISH = [...of('en')].filter(x => !dutch.has(x) && x.includes(' '));
/** Dutch that is not marked as Dutch, and English that is marked as Dutch, in a text, a label or a title. Whole texts count, and a sentence of three words or more inside another text. */
export const languageFaults = page => inPage(page, `
  const [nl, en] = arg, all = new Set(nl), home = new Set(en), long = nl.filter(x => x.split(' ').length > 2), bare = ${bare}, out = [];
  const test = (text, e, where) => { const x = bare(text); if (!x) return; const hit = all.has(x) ? x : long.find(y => (' ' + x + ' ').includes(' ' + y + ' ')), lang = e.closest('[lang]').lang; if (hit && !lang.startsWith('nl')) out.push(\`"\${hit.slice(0, 50)}" in \${where} is marked \${lang}\`); if (home.has(x) && lang.startsWith('nl')) out.push(\`"\${x.slice(0, 50)}" in \${where} is marked \${lang}\`); };
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = walk.nextNode());) { const e = n.parentElement; if (e.closest('script, style, [hidden]')) continue; test(n.data, e, name(e)); }
  for (const e of document.querySelectorAll('[aria-label], [title], [alt], [placeholder]')) for (const a of ['aria-label', 'title', 'alt', 'placeholder']) if (e.getAttribute(a)) test(e.getAttribute(a), e, a + ' of ' + name(e));
  // A word to tap is a text of its own, so each marked part is read whole too.
  for (const e of document.querySelectorAll('[lang^=nl]')) if (home.has(bare(e.textContent))) out.push(\`"\${e.textContent.slice(0, 50)}" in \${name(e)} is marked nl\`);
  return [...new Set(out)];`, [DUTCH, ENGLISH]);

/** Anything that would still move on a device that asks for less motion. */
export const motionFaults = page => inPage(page, `
  const out = document.getAnimations().map(a => 'an animation runs: ' + name(a.effect.target)), slow = x => x.split(',').some(v => parseFloat(v) > 0);
  for (const e of document.querySelectorAll('*')) for (const p of [null, '::before', '::after']) { const s = getComputedStyle(e, p); if (p && s.content === 'none') continue; if (slow(s.transitionDuration) && s.transitionProperty !== 'none' || s.animationName !== 'none') out.push('moves: ' + name(e) + (p ?? '')); if (s.scrollBehavior === 'smooth') out.push('scrolls by itself: ' + name(e)); }
  return [...new Set(out)];`);

/** Before the page starts: keeps what each live region is told. What comes in one go is one message. */
export const hear = context => context.addInitScript(() => {
  window.heard = []; let now = new Map();
  const live = n => (n.nodeType === 1 ? n : n.parentElement)?.closest('[aria-live]:not([aria-live=off]), [role=status], [role=alert]');
  new MutationObserver(all => {
    for (const m of all) { const r = live(m.target); if (r && [...m.addedNodes].some(n => n.textContent.trim())) now.set(r, true); for (const n of m.addedNodes) for (const q of n.nodeType === 1 ? [n, ...n.querySelectorAll('*')] : []) if (q.matches('[aria-live]:not([aria-live=off]), [role=status], [role=alert]') && q.textContent.trim() && !live(q.parentElement)) window.heard.push({ late: true, text: q.textContent.trim() }); }
    if (now.size) { for (const r of now.keys()) window.heard.push({ text: r.textContent.replace(/\s+/g, ' ').trim(), dutch: [...r.querySelectorAll('[lang^=nl]')].map(e => e.textContent).join(' | ') }); now = new Map(); }
  }).observe(document, { childList: true, subtree: true, characterData: true });
});
export const heard = async page => { await page.waitForTimeout(120); return page.evaluate(() => window.heard.splice(0)); };
