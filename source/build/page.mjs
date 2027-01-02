// Turns LICENSES.md into a page. A page names its own character set, so the authors' names read right whatever type the server sends.
// It knows headings, tables, lists and paragraphs, with code, links and bold inside them, which is all that file uses.
export const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const inline = s => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/\[([^\]]+)\]\((https:[^)\s]+)\)/g, '<a href="$2">$1</a>').replace(/&lt;(https:[^\s&]+)&gt;/g, '<a href="$1">$1</a>');
const row = (l, tag) => `<tr>${l.replace(/^\||\|$/g, '').split('|').map(c => `<${tag}>${inline(c.trim())}</${tag}>`).join('')}</tr>`;
const block = (b, under) => { const l = b.split('\n'), h = b.match(/^(#{1,3}) (.+)$/);
  if (h) return `<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`;
  if (l[0].startsWith('|')) return `<div class="scroll" role="region" aria-label="Table: ${esc(under)}" tabindex="0"><table>${row(l[0], 'th')}${l.slice(2).map(x => row(x, 'td')).join('')}</table></div>`;
  if (l.every(x => x.startsWith('- '))) return `<ul>${l.map(x => `<li>${inline(x.slice(2))}</li>`).join('')}</ul>`;
  return `<p>${inline(l.join(' '))}</p>`; };
/** Each table is named by the heading above it. */
const blocks = md => { let under = ''; return md.trim().split(/\n{2,}/).map(b => { under = b.match(/^#{1,3} (.+)$/)?.[1] ?? under; return block(b, under); }).join('\n'); };
/** The frame of a page that is not the app. `up` is the way from its folder to the root of the site. */
export const shell = ({ title, body, description = '', url = '', up = '', css = '', head = '' }) => `<!DOCTYPE html>
<html lang="en-GB"><head><meta charset="utf-8"><title>${esc(title)}: Polycode Vocabulator</title>
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">${description ? `<meta name="description" content="${esc(description)}">` : ''}${url ? `<link rel="canonical" href="${esc(url)}">` : ''}<link rel="icon" href="${up}favicon.ico" sizes="32x32"><link rel="icon" href="${up}favicon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="${up}apple-touch-icon.png"><link rel="stylesheet" href="${up}theme.css"><link rel="stylesheet" href="${up}style.css">
<style>.brand{color:inherit;text-decoration:none}main{max-width:900px;margin:auto;padding:28px 16px 60px;display:grid;gap:18px}${css}</style>${head}</head><body>
<header><div class="wrap"><div class="top"><a class="brand" href="${up || './'}">Polycode Vocabulator</a><span class="preview">Preview</span></div></div></header>
<main>
${body}
</main></body></html>
`;
const TABLES = '.scroll{overflow-x:auto}table{border-collapse:collapse;width:100%}th,td{text-align:left;vertical-align:top;padding:10px 14px 10px 0;border-top:1px solid var(--line)}code{overflow-wrap:anywhere}@media(max-width:30em){th,td{hyphens:auto;-webkit-hyphens:auto;hyphenate-limit-chars:8 3 3}}';
export const page = md => shell({ title: md.match(/^# (.+)$/m)[1], body: blocks(md), css: TABLES });
