# Source

The product. Nothing here writes outside this folder.

| Folder | What it holds |
|---|---|
| `app/` | The browser app: plain JavaScript modules, styles and brands. The build adds `catalogue.json`, `packs/` and `preview/` |
| `build/` | Lesson content, quirk posts, open definitions, word levels, and the scripts that turn them into files |
| `channel/` | Script, captions and description for each of six videos, written by the build |
| `dist/` | The site, made by `npm run site`. It holds everything that the address serves, and nothing else |
| `mcp/` | The MCP server for AI assistants |
| `signal/` | The server function for the visit counts, and the program that prints the totals |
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

The app counts visits with no identifier. The device keeps the date of its last visit. On the first visit of a day it sends one message, and the function adds it to totals and drops it. No totals can be joined up into one person.

A message can hold these fields and no other:

| Field | What it holds |
|---|---|
| `d` | The date, in UTC |
| `visit.new`, `visit.week`, `visit.month` | Yes or no: the first visit ever, of that week, of that month |
| `visit.course`, `visit.app`, `visit.brand` | The course, the app language and the look, each from a known list |
| `visit.from` | `home`, `browser` or `embed` |
| `n.lesson`, `n.download`, `n.quirk`, `n.share`, `n.report` | How many of each since the last message, at most 50 |

The switch in Settings, Global Privacy Control and Do Not Track each stop the count. The app then sends nothing and stores nothing for it. `COUNTS_ON` in `app/count.js` turns counting off for everybody. The browser tests and the smoke journey run with Global Privacy Control on, so a test is no visitor.

To read the totals, sign in to AWS and run this from the root of the repository:

```bash
AWS_PROFILE=polycode-sandbox node source/signal/totals.mjs
```

It prints the visitors and the new visitors of today, this week and this month, the visits of each of the last 30 days, and the events. `--json` prints JSON. It needs the `aws` command.

A visitor is one browser on one device. A phone and a laptop count as two, and a cleared browser counts as new. Anybody can send false counts to a public address, so the numbers are a guide.

## Refreshing outside data

These scripts read downloads that aren't kept here:

- `build/levels.mjs` reads the NT2Lex, EFLLex, ELELex and FLELex tables
- `build/defs.py` reads Wiktionary entries from kaikki.org
- `build/spell.mjs` and `build/studio-spelling.mjs` read the OpenTaal word list
