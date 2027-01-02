// The MCP server marks with the corrections of the release that it reads.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { serve } from '../smoke/server.mjs';

const { Client } = await import('../mcp/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js'), { StdioClientTransport } = await import('../mcp/node_modules/@modelcontextprotocol/sdk/dist/esm/client/stdio.js');
const app = fileURLToPath(new URL('../app', import.meta.url)), COURSE = 'en-GB-nl-NL';

test('MCP: an accepted answer is right, and a withdrawn question is not taught, not marked and not counted', async t => {
  const root = mkdtempSync(join(tmpdir(), 'mcp-')), cat = JSON.parse(readFileSync(join(app, 'catalogue.json'), 'utf8')), file = cat.encoding.find(e => e.name === 'corrections');
  for (const d of ['packs', 'languages']) cpSync(join(app, d), join(root, d), { recursive: true });
  const body = JSON.stringify({ format: 1, changes: [{ id: 'a', kind: 'accept', list: 'market', step: 's1-write', course: COURSE, direction: 'write', answer: 'Wat is de prijs?' }, { id: 'b', kind: 'withdraw', list: 'market', step: 's2-read', course: COURSE, direction: 'read' }], reports: {} });
  file.sha256 = createHash('sha256').update(body).digest('hex'); file.contentUrl = 'packs/corrections.changed.json';
  writeFileSync(join(root, file.contentUrl), body); writeFileSync(join(root, 'catalogue.json'), JSON.stringify(cat));
  const site = await serve(root), c = new Client({ name: 'test', version: '1' });
  t.after(async () => { await c.close(); await site.close(); rmSync(root, { recursive: true, force: true }); });
  await c.connect(new StdioClientTransport({ command: process.execPath, args: [fileURLToPath(new URL('../mcp/server.mjs', import.meta.url))], env: { ...process.env, VOCABULATOR_ONLINE: 'on', VOCABULATOR_URL: site.url } }));
  const call = async (name, args = {}) => { const r = await c.callTool({ name, arguments: args }), x = r.content.at(-1).text; return { err: r.isError, v: x.startsWith('{') ? JSON.parse(x) : x }; };
  assert.equal((await call('check_answer', { exercise: `${COURSE}/market-s1-write/1`, answer: 'wat is de prijs' })).v.result, 'right');
  const ids = (await call('get_lesson', { list: 'market' })).v.exercises.map(e => e.id);
  assert.ok(ids.some(i => i.includes('s2-write')) && !ids.some(i => i.includes('s2-read')));
  assert.ok((await call('check_answer', { exercise: `${COURSE}/market-s2-read/1`, answer: 'x' })).err);
  assert.equal((await call('check_answer', { exercise: 'en-GB-fr-FR/market-s2-read/1', answer: 'x' })).err, undefined, 'another course is left alone');
  const p = (await call('progress')).v; assert.equal(p.right, 1);
});
