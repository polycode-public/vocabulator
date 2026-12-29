# Source

The product. Nothing here writes outside this folder.

| Folder | What it holds |
|---|---|
| `app/` | The browser app: plain JavaScript modules, styles and brands. The build adds `catalogue.json`, `packs/` and `preview/` |
| `build/` | Lesson content, quirk posts, open definitions, word levels, and the scripts that turn them into files |
| `channel/` | Script, captions and description for each of six videos, written by the build |
| `dist/` | The site, made by `npm run site`. It holds everything that the address serves, and nothing else |
| `mcp/` | The MCP server for AI assistants |
| `signal/` | The server function for visit counts and stats. Not yet deployed |
| `test/` | Tests for marking, progress formats, branding, episodes, counting, the site and the MCP server |

Git ignores `dist/` and the files that the build makes in `app/`, `mcp/` and `signal/`.

## Run the site

You need Node 24. Run these from this folder.

```bash
npm run site
```
```bash
npx serve dist
```

## Test

The MCP server's packages are needed once:

```bash
npm --prefix mcp ci
```
```bash
npm test
```

The browser tests use Playwright, so they need this folder's packages and a browser once:

```bash
npm ci
```
```bash
npx playwright install chromium
```
```bash
npm run test:browser
```

## Other commands

- `npm run build` makes the lesson files in `app/` and the copies in `mcp/` and `signal/`.
- `npm run bundle` makes `vocabulator.mcpb`, which installs in Claude Desktop.
- `node build/stats-sample.mjs` makes the sample figures that a test reads, in `test/fixtures/`.

## Visit counts

Counts are off. `COUNTS_ON` in `app/count.js` is the one switch. While it is `false`, the app keeps no tally, sends nothing to `/signal` and hides the setting.

## Refreshing outside data

These scripts read downloads that aren't kept here:

- `build/levels.mjs` reads the NT2Lex, EFLLex, ELELex and FLELex tables
- `build/defs.py` reads Wiktionary entries from kaikki.org
- `build/spell.mjs` and `build/studio-spelling.mjs` read the OpenTaal word list
