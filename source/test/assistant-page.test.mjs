// The page that says how a learner adds the MCP server to an assistant, before a release and after it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { make, UI } from '../app/strings.js';
import { assistantPage, RELEASED } from '../mcp/install/page.mjs';
import { fileOf } from '../privacy/languages.mjs';

const json = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8')), main = html => html.slice(html.indexOf('<h1>'), html.indexOf('</main>'));
const bones = html => ({ tags: [...main(html).matchAll(/<(h[1-3]|p|ul|ol|li|section|pre|b|a|code)[ >]/g)].map(m => m[1]), links: [...main(html).matchAll(/href="([^"]+)"/g)].map(m => m[1]), code: main(html).split('<code>').slice(1).map(x => x.split('</code>')[0]), names: ['Claude', 'MCP', 'npm', 'Node.js 22', 'Vocabulator'].map(n => main(html).includes(n)) });

test('the site has the page in each language, and until a version is released it offers no file and no command', () => {
  for (const l of UI) {
    assert.equal(readFileSync(new URL(`../dist/${fileOf('assistant', l)}`, import.meta.url), 'utf8'), assistantPage(l));
    const html = assistantPage(l, '');
    assert.ok(html.includes('<section id="waits">'));
    for (const offer of ['.mcpb', 'npx', 'npm', 'claude mcp', 'releases/', '<pre']) assert.ok(!main(html).includes(offer), `${l}: ${offer}`);
  }
});
test('with a version in released.json the page offers the file of that release and the command, in each language', () => {
  const own = json('../mcp/package.json');
  for (const l of UI) {
    const html = assistantPage(l, '1.2.3'), { code, links } = bones(html);
    assert.ok(!html.includes('id="waits"') && !html.includes('{{'));
    assert.ok(links.includes('https://github.com/polycode-public/vocabulator/releases/download/mcp-v1.2.3/vocabulator.mcpb'));
    assert.deepEqual(JSON.parse(code[0].replaceAll('&quot;', '"')).mcpServers.vocabulator, { command: 'npx', args: ['-y', own.name] });
    assert.equal(code[1], `claude mcp add vocabulator -- npx -y ${own.name}`);
  }
  assert.throws(() => assistantPage('en', 'latest'), /has the version latest/);
  if (RELEASED) assert.equal(RELEASED, own.version);
});
test('the page has the same parts, addresses, commands and names in each language', () => { for (const v of ['', '1.2.3']) { const english = bones(assistantPage('en', v)); for (const l of UI.slice(1)) assert.deepEqual(bones(assistantPage(l, v)), english, `${l} ${v}`); } });
test('the workflow makes the release at the address that the page names', () => {
  const flow = readFileSync(new URL('../../.github/workflows/release.yml', import.meta.url), 'utf8');
  assert.ok(flow.includes('gh release create "mcp-v$VERSION" release/vocabulator.mcpb '));
});
test('the title of the page is the name of its link in Settings', () => { for (const l of UI) assert.ok(assistantPage(l).includes(`<h1>${make(l)('as_link')}</h1>`), l); });
