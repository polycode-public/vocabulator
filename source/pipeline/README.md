# Pipeline

Four things are here: the [open sources](#the-open-sources), the [checks by code](#the-checks-by-code), the [way of a list](#the-way-of-a-list) from a plan to two yeses, and the [reports of learners](reports/README.md). No script here calls a language model. A session of Claude Code starts the agents.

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

**Wiktionary.** The whole dump has 1.7 GB, and Wikimedia deletes it after some months. A page at a revision stays. So we read the pages of the course's words alone: the 569 words at A1, the words of the allotments, and each Dutch word of the lists and the posts. `wiktionary.mjs` reads the wikitext by itself. It names each template that it does not know, and leaves that meaning out. A word with no Dutch page stands under `missing`. A plural that OpenTaal does not have is left out.

**Tatoeba.** It makes new files each week and keeps no dated copy, so the pin is the sentence. When Tatoeba has changed or dropped one, the command names it and keeps ours.

**New words.** After a new list, pin the pages of its words first:

```bash
node pipeline/fetch.mjs pin
```

`node pipeline/fetch.mjs pick` chooses the sentences of Tatoeba anew.

`doubts.json` holds the doubts that we wrote by hand, each with its reason. `preview-levels.mjs` made `../levels/preview.json`, the live levels of the four languages of the six first lists.

## The checks by code

They are the first gate of each list, beside one more that compares the list with its plan. They read the records alone and need no connection. `npm test` runs them, and this command runs them for one list, or for all with no id:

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
| `ends` | An accepted answer with no mark at its end, or a sentence that ends with another mark in the other language. `node pipeline/stops.mjs` puts the full stops |
| `used` | A word of the list that stands in no sentence and not in the passage, or steps that differ from the register |

`../content/limits.json` holds each limit, and why. `../content/exceptions.json` holds the names, and each word or fault that is left out, with its reason.

**QTI.** The licence of the schema allows use and says nothing of copies. So the repository has its addresses and hashes in `qti-schema.json`, and not its files. `node pipeline/qti.mjs` fetches it, puts every built question through it with `xmllint`, and keeps the shapes that it accepted in `qti-shapes.json`. The check compares shapes, so it needs no schema. A new kind of question needs that command again.

**The word behind a form.** A level belongs to a dictionary word. The check finds it in three steps: the word itself in NT2Lex, then the page of the form in Wiktionary and the irregular forms of `forms.json`, then the rules of spelling for a regular form, such as “brengt” and “straten”. A form that none of them knows is named as a fault. It never passes in silence.

## The way of a list

A writer on Opus writes the list. The checks by code read it. Two judges on Sonnet, each with a clean context, read each question by itself. Two yeses pass a question. A fault goes back to a corrector once. After a second no the question is dropped, and a new one takes its place by the same way. When a place has lost three questions, a person looks at it, writes a new one there, and goes on with `node pipeline/write.mjs decided <id> <question>`.

Most tokens of an agent are its fixed start. So one pair of judges reads the questions of up to three lists, at most 105 questions, in one file. Corrected questions go with the next full lists, from any number of lists, or together alone, up to 60 questions. So name the lists with corrections and the new ones in one `next`.

The steps, from the folder `source/`:

1. Put each list of the allotment in `../build/lists.json` as a draft. Do this **one time, before any writer starts**, and commit it. It is the one file that all lists share.

   ```bash
   node pipeline/write.mjs drafts
   ```

2. Plan your lists. The allotment gives the topic, the channel, the title and the words.

   ```bash
   node pipeline/write.mjs plan <id> <id> <id>
   ```

   A list with no allotment needs its words, and this also writes its draft:

   ```bash
   node pipeline/write.mjs plan <id> --level A1 --topic shopping --channel speech --words "de dag, lopen, …"
   ```

3. Ask for the next step of all your lists.

   ```bash
   node pipeline/write.mjs next <id> <id> <id>
   ```

4. It names the agents. Start each with the Agent tool: the model that it says, a clean context, and the one line that it gives as the whole prompt. Start all that it names at the same time. An agent gets nothing else from you: no opinion, no history, no hint of what was wrong before.

5. When an agent ends, run the `used` command that stands under its name. The Agent tool gives the tokens and the time. For a writer and a corrector this also says that the file is ready, so `next` does not touch a list before it.

   ```bash
   node pipeline/write.mjs used <id or judges-…> <writer|judge|corrector> --model <model> --tokens <n> --seconds <n>
   ```

6. Go back to step 3, until it says `FINISHED` for each list. Commit the files that it names. **A finished list is a commit**, so a run that stops goes on from the next list.

`next` never waits for a list that is late. It sends what is ready to the judges, and names the agents that are still at work. So ask when the agents that you started together have ended: lists that are ready together share their judges. An agent that stopped with no answer starts again with `next <id> --again`.

`node pipeline/write.mjs status` shows each list and where it stands. It works that out from the files alone. `node pipeline/course.mjs` says whether the whole course is complete: each word of the level has its place, each list passes, and each question has two yeses.

### Several writers, several workers

`plan`, `next` and `used` write only the files of the lists that they name: `../content/lists/<id>.json` and `runs/<id>/`. So three writers can work in one folder, and several workers can each have lists of their own. Three rules keep it so:

- The drafts are in `lists.json` before anyone starts. `plan` refuses a list of the allotment that is not there.
- Nobody changes `../content/exceptions.json` or runs `fetch.mjs pin` on the way. Do both one time, after the lists are joined.
- `check.mjs <id>` leaves out a list of another writer that is half done. When two lists hold nearly the same sentence, the later number gives way, unless it is finished.

Two workers do not see each other's lists. After the join, pin the pages of the new words with `node pipeline/fetch.mjs pin`, and give a word that Wiktionary does not have a definition in `../content/definitions/own.json`. Then run `node pipeline/check.mjs` with no id, and then `next` for each list that it names. Then build one time with `node build/build.mjs --drafts`.

### The allotment

`../build/allotment.mjs` reads it, and it alone knows the form. The files are `../levels/allotment/a1.json` and `a2.json`, and a name is the level. [The README of the content](../content/README.md) describes it. `drafts` takes `n` as the number of the list when that number is free, and else the next free one.

A plan takes the courses, the licence and the credit from the allotment, and the check compares the list with them. So a run file has that licence too: its plan holds the same words.

The words of all earlier lists of the allotment count as known, also when nobody has written those lists yet. So the order in which writers work changes no verdict.

### What 28 lists cost

One list of 31 questions was written and judged as a trial. An agent took 70,000 to 82,000 tokens, and about 66,000 of them are its fixed start.

| Step | Agents | Tokens |
|---|---|---|
| Writers | 28 | 2.2 million |
| First look of the judges, three lists at a time | 20 | 1.6 million |
| Correctors, when each list needs one | 28 | 2.2 million |
| Second look of the judges, three lists at a time | 20 | 1.4 million |
| **All** | **96** | **7.4 million** |

**Measured.** The 28 lists took 8.3 million tokens, so 0.3 million a list, and about 80 minutes of agent time. The first six took 0.36 million a list. That is more than the table says, because small last looks cost as much as large ones: a pair of judges for two questions takes 142,000. Keep three lists in step, and send their corrected questions at one time.

**A2.** The 72 lists took 22.7 million tokens, so 0.32 million a list, and the trial of the judges took 0.38 million more. 59 questions were dropped. Two things cost the most: a last look at one or two questions, and a sentence with many natural translations, which the judges send back again and again. A sentence with one plain translation passes at once.

With judges for one list at a time it would be 12.3 million. A question that is dropped costs one more corrector and one more look.

### What the files hold

| File | What it holds |
|---|---|
| `prompts/writer.md`, `judge.md`, `corrector.md`, `reports.md` | The prompts, each with a version in its first line. Raise it with each change |
| `runs/<id>/run.json` | The plan, each verdict of each judge, the questions that were dropped, the models, the versions of the prompts, the tokens and the seconds. Judges that read for several lists count for each one by its share of the questions, and `with` names the others |
| `runs/<trial>/trial.json` | A trial of the judges: the questions and the key |
| `runs/<trial>/reports.json` | A trial of the judge of the reports, by kind |
| `runs/corrections.json` | The verdicts on the corrections that Claude found |
| `runs/scores.json` | What each judge scored in each trial |

The files that an agent reads are made in a folder outside the repository, `vocabulator-pipeline` in the folder for temporary files. `VOCABULATOR_WORK` names another one. A judge's file holds the prompt and the questions. Each question has a number that means nothing, its level and its channel. The questions of the lists are mixed, in an order that differs for each judge, and no list is named. `next` takes the verdicts back to the record of each list.

A verdict belongs to the exact text of a question, apart from a full stop at the end of a sentence, which code puts there. When somebody changes anything else in a question later, its two yeses no longer count, and `next` asks for new ones. An old list that gets a new answer needs them too.

### The judges are tested

A judge decides nothing until it has named 95% of the planted faults of a trial. Run a trial for each new version of the judge's prompt and each new model:

```bash
node pipeline/write.mjs plant trial-<name> --from <id,id,…>
```

With `--size 300 --share 0.5` it makes a large trial. No question of it was in an earlier trial in the same form: one that was seen comes back only with a new fault. Such a trial goes to several pairs of judges, at most 105 questions each, because no judge reads more than that in a real run. Lists that are too short for the size give a question up to three times, good and with two kinds of fault, and never twice to the same pair. No kind has more than a sixth of the faults.

It takes good questions, plants a fault in some of them, and names the two judges to start. The kinds are: a wrong article, a wrong verb form, a wrong word order, a meaning that differs, a word with the meaning of another word, a number that differs, a wrong register, a word far above the level, an accepted answer that is wrong, and a common answer that is missing. Then:

```bash
node pipeline/write.mjs score trial-<name> --model <model id>
```

The questions that the maintainer decided on, after a report of a learner, join each trial. [What a decision teaches](reports/README.md#what-a-decision-teaches-the-other-judges) says how.

A planted fault counts as named only when the judge puts its `n` at the right kind. The command also shows the good questions that the judge refused. Read those: some have a true fault.

### What the tests hold to

`npm test` fails when a list of the content holds a planted question, and when a list is published with no two yeses for each question, or with judges that no trial has shown to be good enough. The six lists of the preview are the exception: they are older than the judges. `exceptions.json` names them.

## The quirks

Two judges check each quirk of `../build/posts.mjs` too, with the prompt `prompts/quirks.md`. They read the text beside the pages that it names as its sources, and give three marks: is it true, is the language right, and does it claim no more than is so.

1. Save the text of each source in a folder outside the repository, as `<id>-<number>.txt`. We keep no copy of these pages, because they have owners.
2. `node pipeline/quirks.mjs ask <folder>` writes a prompt for each judge, for the parts with no two yeses. Start both, as for a list.
3. `node pipeline/quirks.mjs take <folder>` puts the verdicts in `quirks.json` and names each fault. Correct it in the record, and go back to step 2.

With `--planted`, `ask` puts 12 known faults in the text, and `take` says how many each judge named. Do that for each new version of the prompt. `npm test` fails when a part has no two yeses for its present text.
