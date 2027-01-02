# Content

The records that the lessons are built from. People and agents write them, and a review reads them. The licence of everything here is CC BY-SA 4.0, apart from the lists that name another one: see [the licence of a list](#the-licence-of-a-list).

| Path | What it holds |
|---|---|
| `lists/<id>.json` | One list: its words, its sentence pairs and its passage |
| `topics.json`, `channels.json`, `levels.json` | What a list can be tagged with, with a label in each language of the app. The build writes them out as SKOS |
| `kinds.json` | The two sizes of a list, and the steps of each, in the order that a learner meets them |
| `definitions/nl-NL.json` | What the Dutch words mean, from Wiktionary. A command makes it: see [the pipeline](../pipeline/README.md) |
| `definitions/own.json` | Our own definitions of words that Wiktionary does not have. The app shows that they are ours |
| `corrections/<name>.json` | What the learners' reports changed in lists that are published |

`npm run build` checks each record, and its messages name the file and the place. `../build/records.mjs` holds the checks.

**No level data here.** A list has a level as a whole, and that is our own choice. The level of a word comes from NT2Lex, under another licence, in files of its own.

## A list

```json
{
  "id": "example",
  "steps": ["s1-read", "s2-build", "s1-write", "passage-passage"],
  "level": "A1",
  "topic": "shopping",
  "channel": "speech",
  "title": { "en": "At the market", "nl": "Op de markt" },
  "can": { "en": "I can ask the price.", "nl": "Ik kan naar de prijs vragen." },
  "words": [
    { "concept": "price", "pos": "noun", "en": "the price", "nl": "de prijs" },
    { "concept": "buy", "pos": "verb", "en": "to buy", "nl": "kopen" }
  ],
  "pairs": [
    {
      "id": "s1",
      "en": ["How much [is this|does this cost]?"],
      "nl": ["[Hoeveel|Wat] kost [dit|dat]?"],
      "tips": { "en-nl": "Dutch has no “does”." }
    },
    {
      "id": "s2",
      "en": ["I [want|would like] {some} bread"],
      "nl": ["Ik wil {graag} brood"]
    }
  ],
  "passage": {
    "text": { "en": "The bag costs ten cents.", "nl": "De tas kost tien cent." },
    "question": { "en": "How much is the bag?", "nl": "Hoeveel kost de tas?" },
    "options": { "en": ["Ten cents", "Two euros", "It is free"], "nl": ["Tien cent", "Twee euro", "Het is gratis"] }
  }
}
```

| Field | Rule |
|---|---|
| `id` | Small letters alone. It is the name of the file, and links hold it for good |
| `kind` | `"full"` for a list of the course: 18 to 24 words, 10 pairs, a passage and 28 steps. `"short"` is the size of the six lists of the preview. A list with a size of its own has `steps` in its place |
| `level`, `topic`, `channel` | An id of `levels.json`, `topics.json` and `channels.json` |
| `title` | Its languages are the languages of the list. Every text below then has all of them |
| `can` | What the learner can do after the list, in our own words, from “I can” |
| `license`, `credit` | For the lists of an allotment alone. Both are there, or none is: see below |
| `words` | One line for each word. `concept` is the meaning, the same for all languages and all lists. A noun has its article, and an English verb has “to”. `pos` is the word class of LexInfo |
| `pairs` | `s1`, `s2` and so on. Each language has the answers that are right in it |
| `tips` | A note for one course, written `<home>-<target>`, in the home language |
| `courses` | Seldom needed: the courses that the list is in, each written `<home>-<target>`, such as `["en-nl"]`. With no field the list is in each pair of its languages. The build makes questions for these courses alone. Tips, `only` and corrections must be of one of them |
| `only` | Seldom needed: answers for one course alone, such as `{ "en-nl": { "nl": ["…"] } }`. They take the place of the answers above |
| `passage` | `options` has three answers, and the first one is right. The app mixes them |

**Answers are patterns.** `[a|b]` is one of these, and the learner sees the first. `{a}` can be left out, and the learner does not see it. `[a|]` can be left out, and the learner sees it. Patterns do not go inside each other. The first form of the first pattern is the prompt and the shown answer.

## The words of the next lists

`../levels/allotment/a1.json` and `a2.json` say which list teaches which word, for the whole of A1 and A2 in Dutch. They have the number, the title, the can-do line, the topic, the channel and the words of each of the lists 7 to 106. A list of A2 also has `grammar`: what its sentences show. A writer starts from it.

- **Where the words came from.** They are the 569 words that `../levels/nl-NL.json` puts at A1. Those levels are our adaptation of NT2Lex 1.0. The English, the titles, the can-do lines, the order and the 12 words under `added` are ours.
- **The licence.** The choice of words comes from NT2Lex. So the file is under CC BY-NC-SA 4.0, for non-commercial use only, and it is not in this folder.
- **A word has one place.** It is in one list, or in `parts`, or in `out` with the reason.
- **`added`** has the 12 words that we added, each with its reason. They make a set whole: the numbers from 0 to 20 and the days. The level data stays as it is, and the course of A2 leaves these words out. The check allows 12 and no more.
- **Phrases.** A phrase that means the sum of its words is in `parts`: “drie uur” is “drie” and “uur”. Any other phrase is a word of a list: “half vijf”.
- **`from`** is the form in the level data, when the list teaches another form: “tot ziens” from “ziens”.

`node build/allotment.mjs` checks the files, and compares each list that is written with its allotment. With `table` after it, the command prints the lists as a table.

### The licence of a list

A list of an allotment carries the licence of NT2Lex, because its words are a part of that choice. Its record has the same `license`, `credit` and `courses` as the allotment:

- `license` is CC BY-NC-SA 4.0. The build writes it in the lexicon files of the list and in the catalogue.
- `credit` names NT2Lex. It goes to the same places.
- The exercises stay CC BY-SA 4.0, in files of their own that hold no list of the words.

Every other list has neither field, and is CC BY-SA 4.0.

## The register

`../build/lists.json` holds the number and the steps of each list. A new list goes in with the next number and `"draft": true`. A draft can change, and it stays off the site. `node build/build.mjs --drafts` builds it too. This command makes it published, for good:

```bash
node build/lists.mjs publish <id>
```

## A correction

A published lesson file never changes, so a correction is a record of its own. The file name is the id of the change.

```json
{
  "list": "market",
  "step": "s1-write",
  "course": "en-GB-nl-NL",
  "direction": "write",
  "kind": "accept",
  "answer": "Wat is de prijs?",
  "reports": ["q3Zx0_-9AbCdEfGh", "Yb7-kP2mRt5_wXzA"]
}
```

| Field | Rule |
|---|---|
| `list`, `step` | A published list, and the step that was reported |
| `course` | As in a link: the home language and then the language to learn |
| `direction` | `read` for a read step, `passage` for the passage, and `write` for every other step. It says which question changes. The steps build, write, speak and listen of a sentence share one question |
| `kind` | `accept`: one more answer is right, for the question. `withdraw`: the question no longer counts. `none`: we read the report, and nothing changes |
| `answer` | For `accept` alone: the answer, in plain words with no pattern |
| `foundBy` | Who found the fault, when no learner reported it: `maintainer`, or `claude`. It is needed when `reports` is empty, and it stays when a report of a learner joins later |
| `reports` | The ids of the reports, or `[]` for a fault that we found ourselves. A `none` needs a report, because it is the outcome of one. The device makes the `id` of a report: 16 characters of URL-safe base64. `isReportId` in `../signal/reports.mjs` is the one place of its form. Each report has one outcome |

There is no field for anything else that a learner wrote.

A fault that we found ourselves looks the same, with an empty list:

```json
{
  "list": "firstday",
  "step": "s2-read",
  "course": "en-GB-nl-NL",
  "direction": "read",
  "kind": "accept",
  "answer": "I work at this office",
  "reports": [],
  "foundBy": "claude"
}
```

A record that `claude` found needs two judges that agree with it. [The way of such a record](../pipeline/reports/README.md#a-fault-that-we-found-ourselves) says how, and `npm test` fails without them. A course is a record of its own, so a fault in six courses is six records.

### The public file

The build writes one file, `packs/corrections.<hash>.json`. The catalogue names it as `corrections`, with its SHA-256. It is there when there is no correction too: then `changes` is `[]` and `reports` is `{}`.

```json
{
  "format": 1,
  "license": "https://creativecommons.org/licenses/by-sa/4.0/",
  "changes": [
    { "id": "market-price", "kind": "accept", "list": "market", "step": "s1-write", "course": "en-GB-nl-NL", "direction": "write", "answer": "Wat is de prijs?" }
  ],
  "reports": {
    "q3Zx0_-9AbCdEfGh": { "outcome": "accept", "change": "market-price" },
    "Yb7-kP2mRt5_wXzA": { "outcome": "accept", "change": "market-price" }
  }
}
```

- `changes` has each `accept` and each `withdraw`, in the order of the ids. A `withdraw` has no `answer`.
- A change for a fault that we found ourselves stands in `changes`, and no report names it. The public file does not say who found it.
- `reports` has each report by its id, so a device finds the outcome of a report that it sent. `outcome` is `accept`, `withdraw` or `none`. `none` has no `change`.
- `format` is 1. A reader that meets another number leaves the file alone.
