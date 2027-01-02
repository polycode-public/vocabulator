# Source

The product. The course is Dutch from English: the whole of level A1 in the lists 7 to 34 and of level A2 in the lists 35 to 106, and the six short lists 1 to 6. It is still a preview. Nothing here writes outside this folder.

| Folder | What it holds |
|---|---|
| `accessibility/` | The checks of the app against WCAG 2.2 AA, and the text of the page on accessibility |
| `app/` | The browser app: plain JavaScript modules, styles and brands. `languages/` holds the words of each language that marking needs, and `fsrs.js` the schedule of the reviews. The build adds `catalogue.json`, `packs/` and `preview/` |
| `build/` | Quirk posts, and the scripts that turn the content into files. `lists.json` is the permanent register of lists and steps |
| `quirks/` | The script of the quirk pages. The build writes each page of `/quirks/` from `build/posts.mjs`, and the site map |
| `channel/` | Script, captions and description for each of six videos, written by the build |
| `content/` | The lessons as records: lists, topics, channels, levels and corrections. [Its own README](content/README.md) says how to write them |
| `dist/` | The site, made by `npm run site`. It holds everything that the address serves, and nothing else |
| `large/` | The files that are too large for git, such as the speech model: a manifest, and what fetches and checks them. [Its README](large/README.md) says how |
| `levels/` | The levels of Dutch words, from NT2Lex. CC BY-NC-SA 4.0, for non-commercial use only |
| `mcp/` | The MCP server for AI assistants |
| `pipeline/` | The open sources: one command fetches them, checks them and makes our files. [Its README](pipeline/README.md) says how |
| `privacy/` | The privacy page of the site, and two records that set the app beside the rules |
| `signal/` | The server functions for the visit counts, the reports and the language requests, and the program that prints the totals |
| `stats/` | The private stats page |
| `studio/` | The studio, a page on your own computer to review lists and reports. It is not on the site |
| `test/` | Tests for marking, progress formats, branding, episodes, counting, the site and the MCP server |
| `text/` | The tools for the texts of the app: export, import and a pretended language. The texts are in `app/text/`. [Its README](text/README.md) says how |

Git ignores `dist/` and the files that the build makes in `app/`, `mcp/` and `signal/`.

## Run the site

You need Node 24. Run these from this folder.

```bash
npm run site
```
```bash
npx serve dist
```

## Browsers

The app needs Safari 16.4, also on an iPhone, Firefox 113 or Chrome 113, or a later one. What holds it there:

- `CompressionStream` with `deflate-raw` makes the code and the link of the progress. Safari has it since 16.4, Firefox since 113 and Chrome since 103, by the compatibility data of MDN. In Firefox 112 a lesson works, and the Share page stays empty.
- The engines WebKit 16.4, Firefox 113 and Chromium 113, from Playwright 1.33 and 1.35, each opened the built site, ran a lesson to its end and showed every view and a link. No older Chrome was tried.
- The colours are two lists, for light and for dark, in `theme.css` and in what `brand.js` writes. `light-dark()` would be shorter, and Safari has it since 17.5 alone.
- What only some browsers have is asked for first: speech recognition, a model on the device, the free space, and the share menu.

`test/browsers.test.mjs` refuses a script of the site with an import attribute, or with a call that Safari 16.4 does not have, and a style that is newer than these browsers. It knows the calls and the styles in its lists and no others, so try an old engine after a large change.

## Test

The browser tests of the full course make a site of their own with the drafts of `build/lists.json`. To look at it, give the site build a new folder:

```bash
node build/site.mjs --drafts --out /tmp/full
```

The MCP server's packages are needed once:

```bash
npm --prefix mcp ci
```
```bash
npm test
```

The browser tests use Playwright, so they need this folder's packages and a browser once:

```bash
npm ci
```
```bash
npx playwright install chromium
```
```bash
npm run test:browser
```

## Other commands

- `npm run build` makes the lesson files in `app/` and the copies in `mcp/` and `signal/`.
- `npm run bundle` makes the release of the MCP server in `mcp/out/`: the npm package, and `vocabulator.mcpb`, which installs in Claude Desktop. Run `npm --prefix mcp ci` before it. A person starts `.github/workflows/release.yml` to publish both.
- `node build/stats-sample.mjs` makes the sample figures that a test reads, in `test/fixtures/`.

## Progress: the code, the link and the file

An app keeps a log of answers. Three formats carry it, and each one is worked out from the next finer one.

| Format | Holds | Mark |
|---|---|---|
| Code, as a QR code | The furthest point of each list, one course | `b2` |
| Link | Four numbers for each step, one course | `s2` |
| File | Every answer in every course, one xAPI statement on each line | none |

**These forms never change**, because learners keep them for years. A new form gets a new mark. `test/fixtures/progress-formats.json` holds one code and one link that must always open.

Sizes, measured with `node test/sizes.mjs` on a made-up learner who finishes the course. The characters include the address.

| Course, finished | Steps in a list | Answers | Code, characters | Link, characters | File |
|---|---|---|---|---|---|
| A1, 28 lists | 12 | 1,298 | 63 | 1,391 | 0.9 MB |
| A1, 28 lists | 28 | 3,978 | 63 | 3,251 | 2.9 MB |
| A1 and A2, 100 lists | 12 | 6,972 | 63 | 5,010 | 5.0 MB |
| A1 and A2, 100 lists | 28 | 22,117 | 63 | 12,483 | 16.0 MB |
| A1 to C1, 233 lists | 12 | 22,087 | 63 | 12,478 | 16.0 MB |
| A1 to C1, 233 lists | 28 | 74,275 | 63 | 31,690 | 53.8 MB |

A code is longest when each list stops at a different point. With 28 steps in a list it then measures 97 characters for A1, 174 for A1 and A2, and 278 for A1 to C1. The app offers the file when a link is over 4,000 characters. `LINK_MAX` in `app/app.js` gives the sources of that limit.

### The parts of a code and a link

```
https://vocabulator.polycode.co.uk/#s2.en-GB-nl-NL.<data>
```

- The mark is `b2` or `s2`.
- The course is the tag of the home language, a hyphen, and the tag of the language to learn.
- The data is URL-safe base64 with no `=` (RFC 4648, section 5).

"Deflate" below is raw deflate (RFC 1951). Two browsers can compress the same contents to different bytes.

A **varint** is a whole number, seven bits to a byte, low bits first. The top bit is set on each byte but the last. A **day** is the number of whole days since 1 January 1970, UTC.

The **checksum** is FNV-1a, 32 bits, written in four bytes, high byte first. It covers the bytes that follow it, and then the ASCII text `<mark>.<course>`. The start value is 0x811C9DC5 and the prime is 0x01000193.

### The contents of `b2`

The data is one deflate stream. It unpacks to the checksum and then one byte for each list number: the first is list 1, the second is list 2. The value is the furthest point, which is the count of steps reached with none skipped, from 0 to 64. The bytes end at the last list that has a value. There are at most 4,000.

### The contents of `s2`

The data is the checksum and then six columns, with no deflate around the whole. Each column is a varint, its length in bytes, and then that many bytes: one deflate stream. A column with nothing in it has the length 0 and no stream. Each column is compressed on its own, because one kind of number compresses better alone.

| Column | Holds, after it is unpacked |
|---|---|
| 1. Lists | Varint: the last day, which is the latest day of any answer, or 0 when there is none. Varint: the count of lists, 1 to 4,000. Then for each list, in the order of the numbers: a varint, its number less the number of the list before it (less 0 for the first), and one byte, its count of steps, 1 to 64. Numbers go up to 4,000 |
| 2. Counts | A varint `a` for each step of each list, in order. 0: not reached. 1: reached, with no answer known. 2 or more: `a - 1` answers |
| 3. Days back | A varint for each step with an answer. The day of its last answer is the last day less this number |
| 4. Stability, high part | One byte for each step with an answer: the code of the stability divided by 16 |
| 5. Stability, low part | The other four bits of each code, two steps to a byte. The first step has the high four bits. With an odd count, the last four bits are 0 |
| 6. Difficulty | One byte for each step with an answer: the code of the difficulty |

- **Stability** has the codes 0 to 4,095. Code `k` is `0.01 × 400,000 ^ (k / 4,095)` days: from 0.01 to 4,000.
- **Difficulty** has the codes 0 to 255. Code `k` is `11 - 10 ^ (1 - k / 255)`: from 1 to 10.

A reader refuses a checksum that does not match, a number out of its range, a last day later than tomorrow, a column that is too long or too short, and bytes that are left over. It steps over a list that it does not know, because column 1 gives its count of steps.

### The rules

- The schedule is FSRS-6 with its standard weights, from `app/fsrs.js`. A right answer is Good, a slip is Hard and a wrong one is Again. The next review comes when 90% is still known, after 1 to 365 days.
- After each answer, stability and difficulty are brought to the codes above. So the log and the link give the same numbers, and the next review is on the same day on each device.
- The point at which a code rounds up moves with the count of answers `n`. For stability, `t = (n × 40,503 mod 65,536) / 65,536`. For difficulty, `t = ((n × 40,503 + 32,768) mod 65,536) / 65,536`. The code is the exact place on the scale plus `t`, rounded down. Many small gains then add up to the right sum. With plain rounding a step could stand still.
- Against FSRS with no codes, the wait differs by at most one day up to 60 days, and by at most 3% above.
- A stability under 0.01 days becomes 0.01. The wait is one day for anything under a day and a half, so nothing changes for the learner. A stability over 4,000 days becomes 4,000. The wait is 365 days from a stability of 365 on.
- For each step the later day wins, then more answers, then the lower stability, then the higher difficulty. A step that is only reached never replaces a result.

## Visit counts

The app counts visits with no identifier. The device keeps the date of its last visit. On the first visit of a day it sends one message, and one more for each event. The function adds them to totals and drops them. When the server refuses a message for now, the device keeps it and sends it later. No totals can be joined up into one person.

A message can hold these fields and no other:

| Field | What it holds |
|---|---|
| `d` | The date, in UTC |
| `visit.new`, `visit.week`, `visit.month` | Yes or no: the first visit ever, of that week, of that month |
| `visit.course`, `visit.app`, `visit.brand` | The course, the app language and the look, each from a known list |
| `visit.from` | `home`, `browser` or `embed` |
| `n.lesson`, `n.download`, `n.quirk`, `n.share`, `n.report` | How many of each since the last message, at most 50 |

The switch in Settings, Global Privacy Control and Do Not Track each stop the count. The app then sends nothing and stores nothing for it. `COUNTS_ON` in `app/count.js` turns counting off for everybody. The browser tests and the smoke journey run with Global Privacy Control on, so a test is no visitor.

To read the totals, sign in to AWS and run this from the root of the repository:

```bash
AWS_PROFILE=polycode-sandbox node source/signal/totals.mjs
```

It prints the visitors and the new visitors of today, this week and this month, the visits of each of the last 30 days, and the events. `--json` prints JSON. It needs the `aws` command. A page shows more, and the next section says how to open it.

A visitor is one browser on one device. A phone and a laptop count as two, and a cleared browser counts as new. Anybody can send false counts to a public address, so the numbers are a guide.

## The stats page

https://vocabulator.polycode.co.uk/stats.html shows the visitors of today, this week and this month, the new visitors, the visits of each of 30 or 90 days, the events, the visits by course, look, app language and way in, and the language requests by pair. It is not in the app's menu, and the service worker does not store it.

The page opens with a key. AWS made the key, and it is in Secrets Manager under the name `vocabulator/stats-key`. Sign in to AWS, and copy the key with this command. On macOS `pbcopy` puts it on the clipboard, so the terminal does not show it:

```bash
aws secretsmanager get-secret-value --secret-id vocabulator/stats-key --query SecretString --output text --region eu-west-2 --profile polycode-sandbox | pbcopy
```

- The key goes in the header `x-stats-key` and never in an address. The page keeps it in the session storage of the tab, and it goes when the tab closes.
- A wrong key gets 401. The address takes one try a second, so nobody can try many keys. Somebody who floods it can also keep you out for that time. `node source/signal/totals.mjs` works all the same.
- `secrets.toml` in the root of the repository says how to replace the key. The new one works after one minute, with no deploy.
- No log of ours holds the key. AWS CloudTrail notes that somebody read it, and not its value.

## Reports and language requests

A learner can report a question, or ask for a language. Neither needs an account. The app sends one message to our own address. A right message gets 204. A wrong one gets 400 or 413, with an empty body.

A report goes to `POST /signal/report`. It holds these four fields, each one a text, and no other:

| Field | What it holds |
|---|---|
| `id` | A random number that the device makes for this report alone: 96 bits, as 16 characters of URL-safe base64 |
| `item` | The question, in the form of `itemOf` in `app/core.js`: the course, the list, the step with its direction, and `1`. Example: `en-GB-nl-NL/market-s1-write/1` |
| `answer` | What the learner typed, at most 200 characters. That is more than twice the longest answer of a lesson. It can be empty |
| `reason` | `my-answer`: my answer should be right. `question`: the question or its answer is wrong. `other`: something else is wrong with it |

The table `vocabulator-reports` keeps a report with two more fields:

| Field | What it holds |
|---|---|
| `day` | The day that the report came in, in UTC |
| `expires` | The day 90 days later, in seconds since 1970. DynamoDB deletes the report after it. AWS says that this typically takes a few days, and it promises no time. Each reader leaves out a report that has expired |

- A list that is still a draft in `build/lists.json` is on no device, so a report about it is refused.
- The `id` is the number of the report for good. A correction in `content/corrections/` names it, and the app finds the outcome by it in the lesson file `corrections`.
- The same `id` twice is stored once, and the first one stays. So a device can send a report again when it got no answer.
- A day takes 200 reports, at most 5 of one question, and at most 3 of one question with one answer. After that the answer is 429. The throttle gives 429 too, so the device tries again after five minutes, and after a second 429 on the next day. Build, write, speak and listen of a sentence are one question, and its two directions are two. Answers that differ in capitals or punctuation are one answer.
- The table also holds these counts, each with its own last day: `day#2027-01-02` for the day, `day#2027-01-02#en-GB-nl-NL/market-s1-write` for a question, and the same with `#` and a part of a hash for an answer. They have no `item`, and they say nothing about who sent a report.
- An answer can hold something that a person typed by mistake. No log holds it, and the table has no backup that keeps it longer.

A request goes to `POST /signal/request`, with two fields and no other:

| Field | What it holds |
|---|---|
| `speak`, `learn` | Two different languages from `signal/languages.json`, as BCP 47 tags. Example: `en-GB` and `cy` |

The function adds one to the count of that pair in the table of totals, in the item `L#en-GB>cy`, and drops the message. A pair that is a course already is refused. Anybody can ask many times, so read a count as interest.

## Refreshing outside data

[The pipeline](pipeline/README.md) fetches the open sources by one command and makes the files that the repository holds of them.
