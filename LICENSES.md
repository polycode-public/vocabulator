# Sources and licences

Copyright (C) 2026 Polycode Limited, except the outside sources in the table.

The code is under AGPL-3.0-only. The full text is in the file `LICENSE`. The exercises, the word lists and the posts are under CC BY-SA 4.0. The full text is in the file `LICENSE-CONTENT`. The code is at [github.com/polycode-public/vocabulator](https://github.com/polycode-public/vocabulator).

| Part | Source | Licence |
|---|---|---|
| Definitions (`definitions-nl-NL`) | Wiktionary contributors, via kaikki.org, shortened | CC BY-SA 4.0 |
| Word levels (`levels-*`) | NT2Lex (Tack, François, Desmet and Fairon, 2018), EFLLex, ELELex, FLELex, adapted: word classes added together, one level picked per word | CC BY-NC-SA 4.0, non-commercial use only |
| Spelling check | OpenTaal word list | CC BY 3.0 |
| Exercises, word lists and posts (`items-*`, `lexicon-*`, `posts-*`) | Written with Claude for the Vocabulator sample. Not yet reviewed by a native speaker | CC BY-SA 4.0 |
| Server code | Vocabulator | AGPL-3.0-only |
| App, build and MCP server code | Vocabulator | AGPL-3.0-only |
| QR codes (`qrcode.js`) | Kazuhiko Arase | MIT |

The definitions and the levels are kept in separate files because their licences can't be merged.

The word levels are for non-commercial use only. These files hold them, and no other file does:

- `source/build/levels.json`, the source
- `levels-*.jsonld` in the `packs/` folder of the site and of the MCP server, made by the build
- `source/app/preview/levels.json`, made by the build for a review copy
- `prototype/preview/levels.json`, in the accepted design

The app and the lessons work without these files.

Where the adapted data sits in this repository:

- CC BY-SA 4.0: `source/build/defs/nl.json`, the built `definitions-nl-NL` file, and the definitions inside `prototype/preview/extras.json`
- CC BY-NC-SA 4.0: `source/build/levels.json`, the built `levels-*` files, and `prototype/preview/levels.json`
- MIT: `source/app/qrcode.js` and `prototype/qrcode.js`, by Kazuhiko Arase
