# The site's AWS stacks

A CDK app in plain JavaScript. It serves https://vocabulator.polycode.co.uk from account 687443513271.

| Stack | Region | What it holds | Outputs |
|---|---|---|---|
| `vocabulator-zone` | eu-west-2 | The public hosted zone of the address | `NameServers`, `HostedZoneId` |
| `vocabulator-certificate` | us-east-1 | The certificate, validated by DNS in that zone | `CertificateArn` |
| `vocabulator-signal` | eu-west-2 | The visit counts, the reports, the language requests and the stats: three functions, two tables, the stats key, and an API with four routes | `ApiHost` |
| `vocabulator-site` | eu-west-2 | The private bucket, CloudFront, and the A and AAAA records | `SiteBucket`, `DistributionId`, `SiteUrl` |

The zone, the bucket, the two tables and the stats key stay when their stack goes. No log holds a visitor's address or what a learner typed. The only logs are for the errors of the functions.

## Commands

Run them from the root of the repository. The first three need no AWS sign-in.

| Command | What it does |
|---|---|
| `npm --prefix source/infra ci` | Installs the packages |
| `npm --prefix source/infra test` | Tests the templates |
| `npm --prefix source/infra run synth` | Writes the templates to `source/infra/cdk.out/` |
| `npm --prefix source/infra run deploy:zone` | Deploys the zone |
| `npm --prefix source/infra run deploy:site` | Deploys the certificate, then the functions, then the site |
| `source/infra/setup.sh --budget-mail <address> --dry-run` | Prints what the setup would write, and writes nothing |
| `source/infra/setup.sh --budget-mail <address>` | Lets the deploy workflow deploy |

Each deploy command writes the outputs of its own stacks to `source/infra/outputs.json`, in place of what the file held.

## What a person does one time

Use the profile `polycode-sandbox`. `aws sso login --sso-session polycode` signs in, and `gh auth login` signs in to GitHub.

1. Run `npm --prefix source/infra ci`.
2. Run `source/infra/setup.sh --budget-mail <address> --dry-run`, and read what it prints.
3. Run `source/infra/setup.sh --budget-mail <address>`.
4. Run `AWS_PROFILE=polycode-sandbox npm --prefix source/infra run deploy:zone`.
5. In the zone `polycode.co.uk`, add one NS record with the name `vocabulator` and the four servers of the output `NameServers`.
6. Run `dig +short NS vocabulator.polycode.co.uk` until it prints the four servers.
7. Run `AWS_PROFILE=polycode-sandbox npm --prefix source/infra run deploy:site`.

Step 7 waits for the certificate, and the certificate waits for the NS record of step 5. The deploy workflow starts to work after step 3, and it cannot deploy the site before step 6 is done.

## What the setup makes

| Thing | What it is |
|---|---|
| The CDK bootstrap in us-east-1 | Made when it is missing. eu-west-2 must have one already |
| The role `vocabulator-deploy` | `iam/trust.json` says who can take it, and `iam/policy.json` says what it can do. Two of its rights are reads for the daily workflow, in the next table |
| The budget `vocabulator-monthly` | `iam/budget.json`: 10 USD a month, with a mail at 80% |
| The repository variable `AWS_DEPLOY_ROLE_ARN` | The last write, because the deploy workflow starts to work when it is there |

| Read of the role | Why, and how narrow it is |
|---|---|
| `ReadTheAlarms` | `daily.yml` looks once a day whether an alarm is on. IAM can limit `cloudwatch:DescribeAlarms` to names, so it sees the alarms `vocabulator-*` of the two regions and no other. It can change none |
| `ReadTheReports` | A workflow reads the reports of learners from `vocabulator-reports`. `dynamodb:Scan` is the one action that gives all items. It covers that table and no index, and it can write and delete nothing |

After a change of `iam/policy.json`, run `setup.sh` again. It writes that change alone.

The setup reads first, and stops with no write when something is not as it expects. A second run changes only what is not right.

GitHub puts the numbers of the owner and the repository in the OIDC subject of a repository made after 15 July 2026. The setup asks GitHub which form it sends. When it is that form, the setup stops, and `--immutable-subject` makes the role trust that exact subject.

`SETUP_BASH=<path> npm --prefix source/infra test` runs the tests with another bash. macOS has bash 3.2.

## What the site needs from the files

- `404.html` at the root of the bucket is the page of a missing file. Without it the status is still 404, with S3's own short text.
- CloudFront sets the `Cache-Control` that a browser sees. Files under `packs/` and `large/` are kept for one year. A browser checks every other file each time.
- CloudFront also keeps a file under `packs/` and `large/` for one year. A file with the same name and new content does not show.
- CloudFront answers a part of a file (`Range`), so a download that was cut goes on. It packs no file over 10 MB, so the large files that gain from it are on the site packed with gzip, and the app unpacks them.

## The visit counts

The app sends `POST /signal/count` to our own address. CloudFront passes it to the API, the API calls the function, and the function adds to the totals and drops the message.

| Part | What it is |
|---|---|
| The table `vocabulator-totals` | One item for each day (`D#2026-12-30`), week (`W#2026-W53`) and month (`M#2026-12`). It holds numbers alone |
| The function `vocabulator-count` | At most 5 runs at the same time. It may add to the table, and cannot read it |
| The API `vocabulator-signal` | Four routes. The one of the counts has a throttle of 2 requests a second and a burst of 20. `lib/settings.mjs` holds each throttle |
| The log `/aws/lambda/vocabulator-count` | The names of the function's own errors, and the runtime's lines on each run. AWS deletes them after 14 days |

- CloudFront passes on no cookie, no query string and no header that names the browser. It always adds the visitor's address in `X-Forwarded-For`. The function never reads that header, and no part writes it down.
- The API has no access log. `test/checks.mjs` refuses one, and it refuses a function that it does not know, a log with no end, and code or an environment that can write a message.
- A function's code is a copy of a few source files, so a test and a synth need no build. `lib/signal-code.mjs` names them.
- `AWS_PROFILE=polycode-sandbox node source/signal/totals.mjs` prints the totals. `source/README.md` says what they mean.

**What the throttle carries.** A visitor sends one message for the visit and one for each event of a day. 5,000 visitors a day with three events each send 20,000, and about one a second in the busiest hour. A device keeps a message that is refused and sends it at the next event, at the next start or when the connection comes back, for up to 31 days. `../test/stats.test.mjs` plays such a day, and a crowd of 1,000 in one minute: no visit is lost, and none counts twice.

**What a flood costs.** A day at the full throttle is 172,800 messages. By the prices of eu-west-2 on 1 January 2027, that is about 1.10 USD a day: 0.77 for the tables, 0.20 for the API, and the rest for the function and its log. CloudFront also takes its price for each request. Messages that arrive at the same moment refuse each other, and DynamoDB also charges for a transaction that it refuses. In pairs the part of the tables can double, to about 1.90 USD a day in all, and five at a time can cost about 2.60. AWS calls its throttle a target, with no promise that it holds. A flood also makes the totals of its days wrong, because nothing in a message says who sent it.

## The reports and the language requests

`source/README.md` has the fields of a report and of a request.

| Part | What it is |
|---|---|
| The table `vocabulator-reports` | One item for each report, and one for each count of a day, of a question and of an answer. Each item ends by itself after 90 days. It has no backup, because a backup would hold a report for longer |
| The function `vocabulator-report` | At most 2 runs at the same time. It may add to the reports, and to the items `L#…` of the totals. It can read neither |
| The two routes | A throttle of 1 request a second for the reports and 2 for the language requests, each with a burst of 10 |
| The log `/aws/lambda/vocabulator-report` | As the log of the other function |

**What a flood costs.** A day at the full throttle is 86,400 reports and 172,800 requests. By the prices of eu-west-2 on 1 January 2027, that is about 1.15 USD a day: 0.64 for the tables, 0.30 for the API, and the rest for the function and its log. CloudFront also takes its price for each request. DynamoDB also charges for a transaction that it refuses, and two reports at the same moment refuse each other, so a flood in pairs can cost about 1.70 USD a day. AWS calls its throttle a target, with no promise that it holds.

**What a flood can still do.** A day takes 200 reports, 5 of one question and 3 of one answer to it. So a flood has to spread over 40 questions before the day is full, and until then a true report of any other question is stored. Somebody who sends false reports for 40 questions right after midnight in UTC still fills that day, and the next one in the same way. And 5 false reports are enough to close one question for a day. A true report then waits on its device. Nothing in a report says who sent it, so no limit can tell the two apart. The studio shows the false ones as groups with at most 3 reports for each day.

## The stats

`source/README.md` says how to open the page.

| Part | What it is |
|---|---|
| The page `/stats.html` | From `source/stats/`. Anybody can load it, and it holds no number without the key |
| The function `vocabulator-stats` | At most 1 run at a time. It may read the table of totals and the one secret, and can write nothing but its log |
| The secret `vocabulator/stats-key` | 48 letters and digits that AWS makes. The function reads it again after one minute. It costs 0.40 USD a month |
| The route `GET /signal/stats` | A throttle of 1 request a second and a burst of 5. CloudFront passes on the header `x-stats-key` for this path alone |

A function's reserved runs come out of the account's limit in the region, and AWS keeps 100 of that limit free. The three functions take 8.

## The alarms and the daily check

`lib/alarms.mjs` holds the alarms, and `../RUNBOOK.md` says what each one means. An alarm sends nothing to anybody, because that needs somebody's address in a file. `.github/workflows/daily.yml` reads them once a day with the programs in `daily/`, and keeps one issue while something is wrong.

- There are eleven alarms. Each costs 0.10 USD a month, so they cost 1.10 USD at most. AWS gives ten alarms free in each account.
- An alarm looks at the last 30 hours, hour by hour, and is on when one of them was over the limit. So a check once a day sees it. No data is no alarm.

## Settings

- `lib/settings.mjs` holds the names, the regions, the tags and `PREVIEW`. Set `PREVIEW` to `false` when search engines can list the site. The header, the `noindex` mark of each page and `robots.txt` then change together, and the 404 page and the stats page stay hidden.
- `lib/headers.mjs` holds the content security policy. `'wasm-unsafe-eval'` is there for the speech model, and `worker-src 'self'` lets its worker start from our own address alone. When a partner goes live, its origin goes in `frame-ancestors`.
- The stacks read each other's outputs with `Fn::GetStackOutput`. The CDK execution role needs `cloudformation:DescribeStacks` for that.
