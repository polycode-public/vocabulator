# Security

## Report a fault in private

Use [the private report form](https://github.com/polycode-public/vocabulator/security/advisories/new) of this repository. You need a GitHub account. Only the maintainers can read your report.

Do not open a public issue or a pull request for a security fault.

Please say:

- which file, page or address has the fault
- the steps that show it
- what a person could do with it

## What is in scope

- The site at https://vocabulator.polycode.co.uk, and the app that it serves
- The code in `source/`: the app, the build, the MCP server, the server function, the CDK app and the publish programs
- The workflows in `.github/`

Only the version on `main` gets fixes.

These are out of scope:

- The design pages in `prototype/`, `spec/`, `studio/`, `partners/` and `stats/`, which the site does not serve
- Tests that slow the site down or send it a large number of requests
- Faults in GitHub, AWS or YouTube themselves. Report those to their owners

## Learner data

No learner data is on a server. Progress stays on the learner's device. It moves only in a link, a QR code or a file that the learner sends.
A person who has such a link, code or file can read the results in it.
