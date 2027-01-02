// The page /assistant.html in the four languages of the app: how a learner adds the MCP server to an assistant.
// released.json is the one setting. With no version in it, the page offers no file and no command, because none of them works yet.
import { readFileSync } from 'node:fs';
import { inLanguage } from '../../privacy/languages.mjs';

const read = f => readFileSync(new URL(f, import.meta.url), 'utf8');
export const RELEASED = JSON.parse(read('released.json')).version;
const between = (html, a, b) => html.slice(html.indexOf(a) + a.length, html.lastIndexOf(b));
/** Takes one of the two sections out: the steps before a release, and the line "not yet" after it. */
function without(html, id) {
  const at = html.indexOf(`<section id="${id}">`), end = html.indexOf('</section>\n', at);
  if (at < 0 || end < 0) throw Error(`the page has no section ${id}`);
  return html.slice(0, at) + html.slice(end + '</section>\n'.length);
}
export function assistantPage(l, version = RELEASED) {
  if (version && !/^\d+\.\d+\.\d+$/.test(version)) throw Error(`released.json has the version ${version}`);
  const english = read('assistant.html'), own = l === 'en' ? between(english, '<main>\n', '</main>') : read(`assistant.${l}.html`);
  return inLanguage(english, 'assistant', l, without(own, version ? 'waits' : 'install').split('{{version}}').join(version));
}
