# Source

What the design pages are built from. The browser code itself is in [`../prototype`](../prototype) and is shared from there.

| Folder | What it holds |
|---|---|
| `build/` | Lesson content, quirk posts, open definitions, word levels, and the scripts that turn them into files |
| `channel/` | Script, captions and description for each of six videos, written by the build |
| `mcp/` | The MCP server for AI assistants |
| `signal/` | The server function for visit counts and stats. Not yet deployed |
| `test/` | Tests for marking, progress formats, branding, episodes, counting and the MCP server |

Needs Node 20 or later. Run from this folder.

```bash
npm --prefix mcp install
```
```bash
npm test
```
```bash
npm run bundle
```

`npm run build` rewrites the lesson files in `../prototype`. `npm run bundle` makes `vocabulator.mcpb`, which installs in Claude Desktop.

## Refreshing outside data

These scripts read downloads that aren't kept here:

- `build/levels.mjs` reads the NT2Lex, EFLLex, ELELex and FLELex tables
- `build/defs.py` reads Wiktionary entries from kaikki.org
- `build/spell.mjs` and `build/studio-spelling.mjs` read the OpenTaal word list
