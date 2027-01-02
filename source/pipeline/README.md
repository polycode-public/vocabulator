# Pipeline

## The open sources

One command fetches four open sources, checks each one against its pin, and makes the files that the repository holds. No test and no build needs the downloads. Run it from `source/`:

```bash
node pipeline/fetch.mjs
```

Behind a proxy, put `NODE_USE_ENV_PROXY=1` before it. It needs `bzip2`. The downloads go into `pipeline/downloads/`, which git ignores, and a second run fetches nothing again. Wiktionary tells a busy address to wait, and the command then waits, for up to a few minutes.

| Source | Pin | What we make of it |
|---|---|---|
| NT2Lex 1.0 | The address at one commit, and the SHA-256 | `../levels/nl-NL.json`: each word with a level. `nl-NL-none.tsv`: each word with none. `nl-NL-doubt.tsv`: words at A1 that may be no lesson word. `nl-NL-judge.tsv`: words of our lists with no level |
| OpenTaal 2.20.23 | The address at one commit, and the SHA-256 | `opentaal/wordlist.txt.gz`, and its licence |
| English Wiktionary | Each page by its revision and the SHA-256 of its text, in `wiktionary-pins.tsv` | `../content/definitions/nl-NL.json` |
| Tatoeba | Each sentence by its number and its text, in `tatoeba/nl-en.tsv` | The same file |

`sources.json` has the addresses and the hashes. A file with another hash is refused.

**Wiktionary.** The whole dump has 1.7 GB, and Wikimedia deletes it after some months. A page at a revision stays. So we read the pages of the course's words alone: the 569 words at A1, and each Dutch word of the lists and the posts. `wiktionary.mjs` reads the wikitext by itself. It names each template that it does not know, and leaves that meaning out. A word with no Dutch page stands under `missing`. A plural that OpenTaal does not have is left out.

**Tatoeba.** It makes new files each week and keeps no dated copy, so the pin is the sentence. When Tatoeba has changed or dropped one, the command names it and keeps ours.

**New words.** After a new list, pin the pages of its words first:

```bash
node pipeline/fetch.mjs pin
```

`node pipeline/fetch.mjs pick` chooses the sentences of Tatoeba anew.

`doubts.json` holds the doubts that we wrote by hand, each with its reason. `preview-levels.mjs` made `../levels/preview.json`, the live levels of the four languages of the six first lists.
