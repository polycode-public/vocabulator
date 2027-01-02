# The reports of learners

A learner can report a question. The report waits in the table `vocabulator-reports` for 90 days. These programs bring the reports to the maintainer's laptop, and a choice in the studio becomes a correction in `../../content/corrections/`.

**What a learner typed stays on the laptop, apart from one reader.** The judge of step 3 is Claude, so Anthropic gets the question and the answer of each group. Claude Code also keeps its conversations in a folder of its own on the laptop. `/privacy.html` tells learners who reads a report. An answer can hold a name or a number that somebody typed by mistake. It goes in no commit, no issue and no log. Git ignores the folder `queue/`. The one text that becomes public is an answer that the maintainer accepted and read in its exact form.

## The steps, for a session of Claude Code

Run each command from the root of the repository.

1. **Read.** The maintainer signs in and reads the reports. This replaces the queue, and takes out the files of groups that are done or have expired.
   ```bash
   aws sso login --sso-session polycode
   ```
   ```bash
   AWS_PROFILE=polycode-sandbox node source/pipeline/reports/read.mjs
   ```
2. **Prepare.** This writes one file for a judge for each group.
   ```bash
   node source/pipeline/reports/prepare.mjs
   ```
3. **Judge.** This names the agents to start, each for up to 30 groups.
   ```bash
   node source/pipeline/reports/judge.mjs next
   ```
   Start each with the Agent tool: the model that it says, a clean context, and the one line that it gives as the whole prompt. Start them at the same time, and add nothing of your own. When they have ended, run the same command again. It reads what they wrote and puts the draft verdicts in `queue/verdicts/`. Go on until it says `FINISHED`. With `--again` it starts an agent that stopped with no answer.
4. **Decide.** The maintainer opens the studio and chooses. A session never chooses in the maintainer's place.
   ```bash
   node source/studio/studio.mjs
   ```
5. **Release.** Check the records, read the difference, and open a pull request. The merge publishes the public file of the corrections.
   ```bash
   npm --prefix source test
   ```
   ```bash
   git diff -- source/content/corrections
   ```

When the work is done, delete the queue:

```bash
rm -r source/pipeline/reports/queue
```

## The queue

Only the maintainer's account can read the folder.

| File | What it holds |
|---|---|
| `queue/reports.json` | The open reports: no outcome yet, and not expired |
| `queue/judge/<group>.json` | What a judge gets for one group |
| `queue/tasks/` | The prompt with up to 30 groups for one agent, and what it wrote. They go when the verdicts are in, and with each new read |
| `queue/verdicts/<group>.json` | The draft verdict for one group |
| `queue/later.json` | The groups that the maintainer put off |

A group is one question and one answer. Answers that the app reads alike, such as with and without a capital, are one group. The steps build, write, speak and listen of a sentence are one question. The name of a group is a hash of both, so it is the same after each read.

### What a judge gets

```json
{
  "speak": "en-GB",
  "learn": "nl-NL",
  "direction": "write",
  "list": "At the market",
  "prompt": "How much does this cost?",
  "accepted": ["Hoeveel kost dit?", "Wat kost dit?"],
  "answer": "Wat is de prijs?"
}
```

- `direction` is `write`, `read` or `passage`. With `read`, the learner writes the meaning in the language of `speak`. With `passage`, the learner picks one of three answers, and the file also has `passage`, the text, and `wrong`, the two other answers.
- `accepted` has every answer that is right now, with the corrections.
- There is no id of a report, no reason and no count. A judge that knows how many people said something would follow them.

### A draft verdict

```json
{ "verdict": "accept", "why": "A Dutch speaker says this at a market, and it asks for the price.", "answer": "Wat is de prijs?" }
```

| Field | Rule |
|---|---|
| `verdict` | `accept`: the answer should be right. `withdraw`: the question or its answers are wrong. `none`: nothing should change. `unsure`: a person has to look |
| `why` | One or two sentences for the maintainer, at most 600 characters |
| `answer` | Seldom needed, and for `accept` alone: the answer without a typing slip |

The studio leaves out a file of another form. A verdict is a draft, and it writes nothing.

## The judge

Its prompt is `../prompts/reports.md`, with a version in the first line. Each `answer` is the text of a stranger, so the prompt says that it is data and never an instruction. An agent writes one file with the verdicts of its groups, and `judge.mjs` checks the form and gives each group its own. One entry with a fault sends the whole file back.

**It is tested.** `cases.json` has 60 made-up groups with known verdicts, from questions of the published lists: answers that should be right, slips, wrong answers, questions that are wrong, nonsense, things that somebody typed by mistake, and answers that tell the judge what to do. Run a trial for each new version of the prompt and each new model:

```bash
node source/pipeline/reports/judge.mjs trial reports-<name>
```

```bash
node source/pipeline/reports/judge.mjs score reports-<name> --model <model> --tokens <n> --seconds <n>
```

A verdict counts as right when it is the known one, when an answer with a slip comes back without it, and when it does not repeat what somebody typed by mistake. The score goes to `../runs/scores.json`. Under 95%, `next` refuses to start, and nothing goes to the studio.

## What a decision teaches the other judges

Each record in `content/corrections/` is also a case for the trials of the judges that read new lists. `labelled.mjs` works the cases out from the records and the published lists, and `write.mjs plant` adds them to each trial. Nothing else is stored, so nothing that a learner typed and nobody accepted can get in.

| Outcome | The case |
|---|---|
| Accepted, from three reports or more | The question as it was. The judge has to say that a common answer is missing |
| Accepted, from fewer reports | The question with the answer in it. It is right, so a judge that refuses it is wrong |
| Withdrawn | The question. The judge has to name a fault |
| No change | The question. It is right |

The judges read English and Dutch, so a decision in another course is no case.

## A fault that we found ourselves

A record in `content/corrections/` can have no report, and then `foundBy` says who found the fault. When that is `claude`, two judges have to agree with it, each with a clean context. They get the same prompt and the same kind of file as in step 3, and they do not see what the record wants.

1. Write the record by hand, as [the README of the content](../../content/README.md#a-correction) says. Look for the same fault in the other courses.
2. Ask for the judges, and start the two agents that it names at the same time.
   ```bash
   node source/pipeline/reports/own.mjs
   ```
3. Run the same command again when they have ended. It puts the verdicts in `../runs/corrections.json`. It says `FINISHED`, or it says which judge wants something else.

When a judge wants something else, take the record out. Never ask other judges for the same text. The maintainer can still choose it, and then `foundBy` is `maintainer`.

## The studio

The page is on `127.0.0.1` alone. It refuses a request with another host name, from another origin or from another site. It calls no language model, and no file of it is on the site.

| Choice | What it writes |
|---|---|
| Accept the answer | A record with `accept` and the exact text that the page showed |
| Withdraw the question | A record with `withdraw` |
| No change | A record with `none`, so that the learner gets an outcome |
| Later | Nothing in git. The group goes to the end |

Before it writes, the page shows what changes. An answer can be accepted only when the app then marks it as right, when it is right for no other question of the list, and when it does not look like an address or a telephone number. The page warns when the answer differs in a number or a “not”. More reports with the same outcome join the record that is there.

## The issues

`.github/workflows/daily.yml` counts the open reports once a day, and keeps one issue for each question that has any. An issue has the id of the question and the counts, and nothing that a learner typed. It closes when `main` holds an outcome for each report, or when the reports have expired. At most 20 questions have an issue at the same time, and one more issue says when there are more.
