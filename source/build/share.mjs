// Copies the files that the MCP server and the server function use. The originals live in app/ and in LICENSES.md at the root.
import { cpSync, rmSync } from 'node:fs'; const here = p => new URL('../' + p, import.meta.url);
rmSync(here('mcp/data'), { recursive: true, force: true }); cpSync(here('app/packs'), here('mcp/data/packs'), { recursive: true }); cpSync(here('app/catalogue.json'), here('mcp/data/catalogue.json')); cpSync(here('app/languages'), here('mcp/data/languages'), { recursive: true });
for (const [a, b] of [['app/core.js', 'mcp/core.js'], ['app/fsrs.js', 'mcp/fsrs.js'], ['app/count.js', 'signal/count.js'], ['../LICENSES.md', 'mcp/LICENSES.md']]) cpSync(here(a), here(b));
