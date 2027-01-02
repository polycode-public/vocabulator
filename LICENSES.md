# Sources and licences

Copyright (C) 2026 Polycode Limited, except the outside sources in the table.

The code is under AGPL-3.0-only. The full text is in the file `LICENSE`. The exercises, the word lists 1 to 6 and the posts are under CC BY-SA 4.0. The word lists of the course are under CC BY-NC-SA 4.0: those are all lists from number 7 on. The full text is in the file `LICENSE-CONTENT`. The code is at [github.com/polycode-public/vocabulator](https://github.com/polycode-public/vocabulator).

| Part | Source | Licence |
|---|---|---|
| Definitions (`definitions-nl-NL*`) | [English Wiktionary](https://en.wiktionary.org) contributors, each page at the revision that `source/pipeline/wiktionary-pins.tsv` names. Our changes: up to three meanings a word, old and rare meanings left out, the names of forms in plain words. Some words have no page there, or one that does not help a learner, and `source/content/definitions/own.json` has definitions of our own. The note below each of them names us | CC BY-SA 4.0 |
| Word levels (`levels-*`) | NT2Lex 1.0 (Tack, François, Desmet and Fairon, 2018), EFLLex, ELELex, FLELex, adapted: word classes added together, one level picked per word | CC BY-NC-SA 4.0, non-commercial use only |
| Word lists of the course, from number 7 on (`lexicon-*` of these lists) | The choice of the words is adapted from NT2Lex 1.0 (Tack, François, Desmet and Fairon, 2018), [aclanthology.org/W18-0514](https://aclanthology.org/W18-0514). Our changes: the words at A1 and A2 in lists of our own, with an article, an English meaning, a word class and 24 more words | CC BY-NC-SA 4.0, non-commercial use only |
| Spelling check | OpenTaal word list, version 2.20.23, [opentaal.org](https://opentaal.org). Our change: packed with gzip. Its licence text is beside it | CC BY 3.0 |
| Sentences for writers, not on the site | [Tatoeba](https://tatoeba.org), each sentence with its number and its author. Our change: a choice of short sentences with the words of the course | CC BY 2.0 FR |
| Exercises, posts, and the word lists 1 to 6 (`items-*`, `posts-*`, `lexicon-*`) | Written with Claude for Vocabulator. Not yet reviewed by a native speaker | CC BY-SA 4.0 |
| Server code | Vocabulator | AGPL-3.0-only |
| App, build and MCP server code | Vocabulator | AGPL-3.0-only |
| Packages in the bundle of the MCP server (`vocabulator.mcpb`) | The MCP SDK, Zod and the packages that they need, without their type files and documents. `source/mcp/package-lock.json` names each one, and the bundle has the licence text of each | MIT, ISC, BSD-2-Clause and BSD-3-Clause |
| QR codes (`qrcode.js`) | Kazuhiko Arase | MIT |
| Font Atkinson Hyperlegible, version 1.006 (`AtkinsonHyperlegible-Regular.woff2`, `AtkinsonHyperlegible-Bold.woff2`) | Copyright 2020 Braille Institute of America, Inc., from [github.com/googlefonts/atkinson-hyperlegible](https://github.com/googlefonts/atkinson-hyperlegible) at commit `1cb3116` | SIL Open Font License 1.1 |
| Font Gabarito, version 1.000 (`Gabarito-Bold.woff2`) | Copyright 2023 The Gabarito Project Authors, from [github.com/naipefoundry/gabarito](https://github.com/naipefoundry/gabarito) at commit `1f3fb39` | SIL Open Font License 1.1 |
| The sound of the lists (`large/audio/` on the site, not in this repository) | Made by a program from the texts of the lists, with the voice [pim](https://huggingface.co/rhasspy/piper-voices/blob/8d2c956a41f53fda9e69322732b123196795ab29/nl/nl_NL/pim/medium/MODEL_CARD) of Piper. Its model is under MIT. The recordings are from [OHF-Voice/voice-datasets](https://github.com/OHF-Voice/voice-datasets) and [r-dh/dutch-vl-tts](https://github.com/r-dh/dutch-vl-tts), both under CC0. No person who speaks Dutch has checked the sound yet | CC BY-SA 4.0 for the lists 1 to 6. CC BY-NC-SA 4.0 for the lists of the course, from number 7 on, non-commercial use only, because the sound says their words |
| Speech recognition (`large/speech/` on the site, not in this repository) | The model [GerwinVanGiessen/whisper-base-nl-1](https://huggingface.co/GerwinVanGiessen/whisper-base-nl-1) at commit `43cd005`: Whisper base of OpenAI, trained on the Dutch of Common Voice 17.0 (CC0). We changed its form to ONNX with 8 bits, with `source/large/convert.py`. Its word table and settings are those of [onnx-community/whisper-base](https://huggingface.co/onnx-community/whisper-base) at commit `27a07b4`. It runs with Transformers.js 4.4.0 of Hugging Face and ONNX Runtime Web 1.31.1 of Microsoft. The other files are unchanged, and the large ones are packed with gzip | Model and Transformers.js: [Apache License 2.0](https://vocabulator.polycode.co.uk/large/speech/transformers-LICENSE.cfc7749b96.txt). ONNX Runtime Web: [MIT](https://vocabulator.polycode.co.uk/large/speech/onnxruntime-LICENSE.2f07c72751.txt), with the [notices of its parts](https://vocabulator.polycode.co.uk/large/speech/onnxruntime-ThirdPartyNotices.143764b952.txt) |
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

The lists of the course are for non-commercial use only too, because their choice of words comes from NT2Lex. These files hold that choice:

- `source/content/lists/<id>.json` of these lists. Each record names its licence and its source
- `source/pipeline/runs/<id>/run.json` of these lists, because a plan has the words
- `lexicon-*` of these lists in the `packs/` folder of the site and of the MCP server. The file and its entry in the catalogue name the licence and the source
- `source/levels/allotment/README.md`, which has words of each list

Their exercises, in the `items-*` files, are our own sentences and passages. They hold no list of the words, and they are under CC BY-SA 4.0.

Where the adapted data sits in this repository:

- CC BY-SA 4.0: `source/content/definitions/nl-NL.json`, `source/content/definitions/own.json`, the built `definitions-nl-NL*` files, and the definitions inside `prototype/preview/extras.json`
- CC BY-NC-SA 4.0: the files in `source/levels/`, the built `levels-*` files, the records, the plans and the built `lexicon-*` files of the lists of the course, and `prototype/preview/levels.json`
- CC BY 3.0: `source/pipeline/opentaal/`
- CC BY 2.0 FR: `source/pipeline/tatoeba/`
- MIT: `source/app/qrcode.js` and `prototype/qrcode.js`, by Kazuhiko Arase, and `source/app/fsrs.js`, by Open Spaced Repetition, with the licence text in the file
