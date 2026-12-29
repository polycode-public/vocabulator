// Copies files that several parts use. The originals live in prototype/ and in LICENSES.md at the root.
import { cpSync, rmSync } from 'node:fs'; const root = p => new URL('../../' + p, import.meta.url), here = p => new URL('../' + p, import.meta.url);
rmSync(here('mcp/data'), { recursive: true, force: true }); cpSync(root('prototype/packs'), here('mcp/data/packs'), { recursive: true }); cpSync(root('prototype/catalogue.json'), here('mcp/data/catalogue.json'));
for (const [a, b] of [['prototype/core.js', here('mcp/core.js')], ['prototype/count.js', here('signal/count.js')], ['LICENSES.md', here('mcp/LICENSES.md')], ['prototype/core.js', root('studio/core.js')], ['prototype/count.js', root('stats/count.js')], ['prototype/brand.js', root('partners/brand.js')]]) cpSync(root(a), b);
