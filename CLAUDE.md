# CLAUDE.md: Polycode Vocabulator

Polycode Vocabulator is a free, non-commercial language course that runs in the browser and keeps working with no connection. The first course is Dutch for speakers of British English. Its address is https://vocabulator.polycode.co.uk.

## Where things are

| Path | What it is |
|---|---|
| `INTENT.md` | What the owner asked for and decided. Part 1 is the present intent |
| `spec/index.html` | The specification |
| `prototype/`, `studio/`, `partners/`, `stats/` | The accepted design. They stay as they are |
| `source/` | The product: the app, the lesson build, the tests, the MCP server, the server function, the CDK app |
| `LICENSES.md` | The sources and their licences |

## Code

- Node.js 24, ES modules, plain JavaScript. No TypeScript, no framework and no compile step for the app.
- The AWS CDK app is JavaScript too.
- Few dependencies. The commit message gives the reason for each new one.
- Tests run with `node --test`, and Playwright runs the browser tests.
- The check is `npm --prefix source test`. Run `npm --prefix source/mcp ci` one time before it.
- A comment says why, or a fact that the code does not show. It never tells the history of a change.

## Rules that never change

1. **No learner data.** Progress stays on the device and moves only in a link, a QR code or a file that the learner sends. No progress goes to a server, and no server log holds a visitor's address.
2. **No third-party scripts.** The YouTube player loads only after a tap that says so.
3. **Licences stay apart.** Definitions are CC BY-SA 4.0. Word levels and the word lists 7 to 106 are CC BY-NC-SA 4.0, for non-commercial use only, in files of their own. No file holds both, and the app works with no level file.
4. **A list is permanent.** Its number, its steps and their order never change after it is published, because links and QR codes hold them.
5. **A published lesson file never changes.** Its name carries its hash.
6. **Numbers and negation always count in marking.**

## Words

- The app's text is British English. The Dutch is not yet read by a native speaker, and each page with lessons says so.
- Documents use short sentences, plain words and the active voice.

## Git

- A change to code goes through a pull request. A merge to `main` deploys the site.
- No secret, no account key and no personal data in any file.
