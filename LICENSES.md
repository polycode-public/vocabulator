# Sources and licences

Copyright (C) 2026 Polycode Limited, except the outside sources in the table.

The code is under AGPL-3.0-only. The full text is in the file `LICENSE`. The exercises, the word lists and the posts are under CC BY-SA 4.0. The full text is in the file `LICENSE-CONTENT`. The code is at [github.com/polycode-public/vocabulator](https://github.com/polycode-public/vocabulator).

| Part | Source | Licence |
|---|---|---|
| Definitions (`definitions-nl-NL`) | [English Wiktionary](https://en.wiktionary.org) contributors, each page at the revision that `source/pipeline/wiktionary-pins.tsv` names. Our changes: up to three meanings a word, old and rare meanings left out, the names of forms in plain words | CC BY-SA 4.0 |
| Word levels (`levels-*`) | NT2Lex 1.0 (Tack, François, Desmet and Fairon, 2018), EFLLex, ELELex, FLELex, adapted: word classes added together, one level picked per word | CC BY-NC-SA 4.0, non-commercial use only |
| Spelling check | OpenTaal word list, version 2.20.23, [opentaal.org](https://opentaal.org). Our change: packed with gzip. Its licence text is beside it | CC BY 3.0 |
| Sentences for writers, not on the site | [Tatoeba](https://tatoeba.org), each sentence with its number and its author. Our change: a choice of short sentences with the words of the course | CC BY 2.0 FR |
| Exercises, word lists and posts (`items-*`, `lexicon-*`, `posts-*`) | Written with Claude for the Vocabulator sample. Not yet reviewed by a native speaker | CC BY-SA 4.0 |
| Server code | Vocabulator | AGPL-3.0-only |
| App, build and MCP server code | Vocabulator | AGPL-3.0-only |
| QR codes (`qrcode.js`) | Kazuhiko Arase | MIT |
| Font Atkinson Hyperlegible, version 1.006 (`AtkinsonHyperlegible-Regular.woff2`, `AtkinsonHyperlegible-Bold.woff2`) | Copyright 2020 Braille Institute of America, Inc., from [github.com/googlefonts/atkinson-hyperlegible](https://github.com/googlefonts/atkinson-hyperlegible) at commit `1cb3116` | SIL Open Font License 1.1 |
| Font Gabarito, version 1.000 (`Gabarito-Bold.woff2`) | Copyright 2023 The Gabarito Project Authors, from [github.com/naipefoundry/gabarito](https://github.com/naipefoundry/gabarito) at commit `1f3fb39` | SIL Open Font License 1.1 |
| Schedule of the reviews (`fsrs.js`) | ts-fsrs 6.0.1, Open Spaced Repetition, the FSRS-6 model alone | MIT |
| Schema of XLIFF 2.1 (`source/text/schema/xliff_core_2.0.xsd`), for the translation files. It is not on the site | Copyright (c) OASIS Open 2018, from [docs.oasis-open.org](https://docs.oasis-open.org/xliff/xliff-core/v2.1/os/schemas/), unchanged. The W3C file `xml.xsd` that it imports comes from the same place | The notice of OASIS, in `source/text/schema/README.md` |

The definitions and the levels are kept in separate files because their licences can't be merged.

The fonts are the complete, unchanged files of their authors. Neither licence reserves a font name. The licence texts are beside the fonts in `source/app/fonts/`: `AtkinsonHyperlegible-OFL.txt` and `Gabarito-OFL.txt`.

The word levels are for non-commercial use only. These files hold them, and no other file does:

- the files in `source/levels/`, the source
- `levels-*.jsonld` in the `packs/` folder of the site and of the MCP server, made by the build
- `source/app/preview/levels.json`, made by the build for a review copy
- `prototype/preview/levels.json`, in the accepted design

The app and the lessons work without these files.

Where the adapted data sits in this repository:

- CC BY-SA 4.0: `source/content/definitions/nl-NL.json`, the built `definitions-nl-NL` file, and the definitions inside `prototype/preview/extras.json`
- CC BY-NC-SA 4.0: the files in `source/levels/`, the built `levels-*` files, and `prototype/preview/levels.json`
- CC BY 3.0: `source/pipeline/opentaal/`
- CC BY 2.0 FR: `source/pipeline/tatoeba/`
- MIT: `source/app/qrcode.js` and `prototype/qrcode.js`, by Kazuhiko Arase, and `source/app/fsrs.js`, by Open Spaced Repetition, with the licence text in the file
