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

## The checks by code

They are the first gate of each list. They read the records alone and need no connection. `npm test` runs them, and this command runs them for one list, or for all with no id:

```bash
node pipeline/check.mjs <id>
```

Each message names the file and the place, and says what to correct.

| Check | A fault is |
|---|---|
| `qti` | A question that the official QTI 3.0 schema would refuse |
| `spelling` | A Dutch word of an answer, a prompt, the passage, a title or the word list that OpenTaal does not have |
| `duplicates` | A word in two lists, or a sentence that stands nearly the same in two places. The short lists of the preview stand outside, because the full course holds their words again |
| `level` | More words above the level of the list than the limit, in what the learner is shown |
| `length` | A sentence, an answer, a passage, a title or a tip that is too long or too short for the level |
| `marking` | An accepted answer that `../app/core.js` does not mark as right, or a pattern with too many forms |
| `shared` | One answer to two questions that mean different things |
| `used` | A word of the list that stands in no sentence and not in the passage, or steps that differ from the register |

`../content/limits.json` holds each limit, and why. `../content/exceptions.json` holds the names, and each word or fault that is left out, with its reason.

**QTI.** The licence of the schema allows use and says nothing of copies. So the repository has its addresses and hashes in `qti-schema.json`, and not its files. `node pipeline/qti.mjs` fetches it, puts every built question through it with `xmllint`, and keeps the shapes that it accepted in `qti-shapes.json`. The check compares shapes, so it needs no schema. A new kind of question needs that command again.

**The word behind a form.** A level belongs to a dictionary word. The check finds it in three steps: the word itself in NT2Lex, then the page of the form in Wiktionary, then the rules of spelling for a regular form, such as “brengt” and “straten”. A form that none of them knows is named as a fault. It never passes in silence.
