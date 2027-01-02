// The privacy page and the accessibility page in the four languages of the app. The English page keeps the plain address, and its text is the one that counts.
export const PAGES = { en: { tag: 'en-GB', name: 'English', table: 'Table' }, nl: { tag: 'nl-NL', name: 'Nederlands', table: 'Tabel', counts: 'Dit is een vertaling. De Engelse tekst is de tekst die telt.', also: 'Deze pagina in een andere taal' }, es: { tag: 'es-ES', name: 'Español', table: 'Tabla', counts: 'Esto es una traducción. El texto en inglés es el que cuenta.', also: 'Esta página en otro idioma' }, fr: { tag: 'fr-FR', name: 'Français', table: 'Tableau', counts: 'Ceci est une traduction. C’est le texte anglais qui fait foi.', also: 'Cette page dans une autre langue' } };
PAGES.en.also = 'This page in another language';
export const fileOf = (page, l) => l === 'en' ? `${page}.html` : `${page}.${l}.html`;
const swap = (html, from, to) => { const parts = html.split(from); if (parts.length !== 2) throw Error(`the page has "${from}" ${parts.length - 1} times`); return parts.join(to); };
const between = (html, a, b) => html.slice(html.indexOf(a) + a.length, html.lastIndexOf(b));
/** One page of the four: an English page, with the text and the title of its own language, the links to the others, and for a translation the line that says which text counts. */
export function inLanguage(html, page, l, body = between(html, '<main>\n', '</main>')) { const p = PAGES[l], title = between(body, '<h1>', '</h1>').split('</h1>')[0];
  const links = Object.entries(PAGES).map(([k, o]) => k === l ? `<b aria-current="page">${o.name}</b>` : `<a href="${fileOf(page, k)}" lang="${o.tag}" hreflang="${o.tag}">${o.name}</a>`).join('');
  let out = swap(html, between(html, '<main>\n', '</main>'), `<div role="navigation" class="tongues" aria-label="${p.also}">${links}</div>\n${p.counts ? `<p class="note" id="counts">${p.counts}</p>\n` : ''}${body}`);
  if (l === 'en') return out; out = swap(out, '<html lang="en-GB">', `<html lang="${p.tag}">`); out = swap(out, `<title>${between(out, '<title>', '</title>')}</title>`, `<title>${title}: Polycode Vocabulator</title>`); out = swap(out, '<span class="preview">Preview</span>', '<span class="preview" lang="en-GB">Preview</span>');
  return out.split(`aria-label="${PAGES.en.table}: `).join(`aria-label="${p.table}: `); }
