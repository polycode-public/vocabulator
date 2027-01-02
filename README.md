# Polycode Vocabulator

A free, offline-first Dutch course for British English speakers. Its address is https://vocabulator.polycode.co.uk.

The course teaches the whole of the levels A1 and A2 in 100 lists of words, each with 28 exercises. Six short lists come beside it. Spanish, French and English as languages to learn have the six short lists alone.

It is still a preview, and no native speaker has read the Dutch. The page [About this preview](https://vocabulator.polycode.co.uk/#about) says what that means.

## Something wrong?

**A question or an answer in a lesson:** tap **Report this question** in the app, after your answer. The app shows the message before it goes, and you need no account.

**The app itself:** [open an issue](https://github.com/polycode-public/vocabulator/issues/new?template=app-problem.yml). An issue is public, and you need a GitHub account.

## Where things are

| Path | What it is |
|---|---|
| [`source/`](source/README.md) | The product: the app, the lessons, the build, the tests, the MCP server and the server function |
| [`INTENT.md`](INTENT.md) | What the owner asked for and decided |
| `spec/` | Specification |
| `prototype/` | The accepted prototype |
| `studio/` | Content studio mock-up, sample data |
| `partners/` | Partner page with a live brand builder |
| `stats/` | Visitor stats page, sample data |

The last five are the accepted design. No build changes them.

## Run the site

You need Node 24. Run these from this folder.

```bash
npm --prefix source run site
```
```bash
npx serve source/dist
```

Open the address that the second command prints.

## Look at the design

```bash
npx serve .
```

## Licences

Copyright (C) 2026 Polycode Limited. The code is under AGPL-3.0-only ([LICENSE](LICENSE)). The exercises, the word lists 1 to 6 and the posts are under CC BY-SA 4.0 ([LICENSE-CONTENT](LICENSE-CONTENT)). Outside sources keep their own licences: see [LICENSES.md](LICENSES.md). The CEFR word levels and the word lists of the course, from number 7 on, are CC BY-NC-SA 4.0, for non-commercial use only.
