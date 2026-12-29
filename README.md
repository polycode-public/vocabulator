# Vocabulator

Design artefacts and source for a free, offline-first Dutch course for British English speakers. It will be presented from https://vocabulator.polycode.co.uk.

| Path | What it is |
|---|---|
| [`INTENT.md`](INTENT.md) | What the owner asked for and decided |
| `spec/` | Specification |
| `prototype/` | Working prototype |
| `studio/` | Content studio mock-up, sample data |
| `partners/` | Partner page with a live brand builder |
| `stats/` | Visitor stats page, sample data |
| [`source/`](source/README.md) | Content, build scripts, tests, video scripts, MCP server and server function |

Open the pages through a web server, because they load their data as separate files:

```bash
npx serve .
```

Sources and licences: [LICENSES.md](LICENSES.md). The CEFR word levels are CC BY-NC-SA 4.0, for non-commercial use only.
