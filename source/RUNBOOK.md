# Runbook

What to do when something is wrong with https://vocabulator.polycode.co.uk. Run each command from the root of the repository. Sign in first:

```bash
aws sso login --sso-session polycode
```

## The daily check

`.github/workflows/daily.yml` runs each morning. While something is wrong, one issue is open with the title "The daily check of the site fails" and the label `daily-check`. It closes by itself when the check passes. To run the check now:

```bash
gh workflow run daily.yml --repo polycode-public/vocabulator
```

| Line in the issue | What it means | What to do |
|---|---|---|
| The journey on the site: failure | A learner cannot finish a lesson, a lesson file is damaged, or a page has an error | Open the run and read the step "Smoke journey on the address". A picture is in the artifact `smoke-daily`. When the last release is the cause, go back to an earlier one, below |
| The address: … has no A record, or no AAAA record | The address does not lead to the site for some people or for all | Run `dig +short NS vocabulator.polycode.co.uk`. When it prints nothing, put the NS record back in the zone `polycode.co.uk`: `source/infra/README.md`, step 5 |
| The address: The certificate … ends in less than 21 days, or a browser refuses it | AWS did not renew the certificate | See the alarm `vocabulator-certificate-expiry`, below |
| The address: http://… does not lead to https | The site's distribution changed by hand, or it does not answer | Run the deploy workflow again |
| The alarms: The alarm … is on | See the next table | See the next table |
| The alarms: The alarm … is not there | The stacks were not deployed after a change, or somebody deleted the alarm | Run the deploy workflow again |
| The issues of the reports: … | The issues with the label `learner-report` were not kept. They follow the line about the reports of learners, when there is one | Run the check again |
| … The check did not run: … | The check itself failed. For the alarms, the role may have no right to read them | Read the message. For AccessDenied, run `source/infra/setup.sh --budget-mail <address>` again |
| … cancelled, or skipped | A job did not finish | Run the check again |

An issue with the label `learner-report` is no fault of the site. It is a question that learners reported, and `source/pipeline/reports/README.md` says what to do.

To run the deploy workflow again:

```bash
gh workflow run deploy.yml --repo polycode-public/vocabulator
```

## The alarms

An alarm stays on for 30 hours after the hour that started it. This prints the alarms that are on, and the reason of each:

```bash
aws cloudwatch describe-alarms --state-value ALARM --alarm-name-prefix vocabulator- --query 'MetricAlarms[].[AlarmName,StateReason]' --output table --region eu-west-2 --profile polycode-sandbox
```

`<function>` is `vocabulator-count`, `vocabulator-report` or `vocabulator-stats`.

| Alarm | On when, in one hour | What to do |
|---|---|---|
| `<function>-errors` | AWS could not run the function one time or more: it crashed, or it took over 10 seconds | Read its log, below |
| `vocabulator-signal-faults` | The API answered 5xx one time or more. A function gives 500 for its own fault, for example when a table refuses it | Read the three logs, below |
| `<function>-throttles` | AWS refused 10 runs or more, because too many came at the same time | Look at the calls. A device sends a count or a report again later, so a short time loses nothing |
| `vocabulator-count-calls` | 5,000 calls or more. The throttle lets through about 7,200 | More than 5,000 visitors in a day, or a flood. Compare with the stats page. A flood makes the totals of that day wrong. When the visitors are true, raise `THROTTLE` in `source/infra/lib/settings.mjs` and the limit in `alarms.mjs` |
| `vocabulator-report-calls` | 500 calls or more | As above. The table takes 200 reports a day, 5 of one question and 3 of one answer. When they are false, choose “No change” in the studio, or leave them: they end after 90 days |
| `vocabulator-stats-calls` | 200 calls or more | Somebody tries keys. The throttle holds them to one a second. Replace the key when somebody else may have it |
| `vocabulator-certificate-expiry` | The certificate has less than 30 days left. It is in us-east-1 | Look at the certificate in AWS Certificate Manager in us-east-1. AWS renews it when its CNAME record is in the zone. Run the deploy workflow again when that record is gone |

The log of a function holds the names of its errors and nothing of a visitor:

```bash
aws logs tail /aws/lambda/<function> --since 2d --region eu-west-2 --profile polycode-sandbox
```

To stop a flood at once, let a function run zero times. The next deploy gives it its runs back:

```bash
aws lambda put-function-concurrency --function-name <function> --reserved-concurrent-executions 0 --region eu-west-2 --profile polycode-sandbox
```

## Go back to an earlier release

A deploy goes back by itself when its journey fails. To go back by hand:

1. Install the packages.
   ```bash
   npm --prefix source/publish ci
   ```
2. Write the file that names the bucket and the distribution.
   ```bash
   aws cloudformation describe-stacks --stack-name vocabulator-site --region eu-west-2 --profile polycode-sandbox --output json --query 'Stacks[0].Outputs' | jq '{"vocabulator-site": map({(.OutputKey): .OutputValue}) | add}' > source/infra/outputs.json
   ```
3. Go back to the last good release, or to the one of a commit when you add its full id at the end.
   ```bash
   AWS_PROFILE=polycode-sandbox node source/publish/back.mjs
   ```
4. Run the daily check, above, and see that it passes.
5. Put the fix or the revert in `main`, because the next merge publishes again.

**Keep `source/infra/lib/` as it is in a revert.** When a revert takes one of these out of the stacks, it stays in AWS and holds its name, and the deploy that brings it back later fails: the tables `vocabulator-totals` and `vocabulator-reports`, and the secret `vocabulator/stats-key`. When that has happened, take it into the stack with `cdk import`, as in "Remove a stack" below.

`source/publish/README.md` says what a release holds, and how to record the release that you chose as the good one. The way back changes files alone: the stacks stay as they are.

## Replace the stats key

`secrets.toml` holds the steps, and the day of the last time. Do it when somebody else may have the key, and once a year. No deploy is needed.

## See the cost

The budget `vocabulator-monthly` is 10 USD a month, and AWS sends a mail at 80%. The daily check does not read it, because the deploy role has no right to. This prints the cost of the month so far:

```bash
aws budgets describe-budget --account-id 687443513271 --budget-name vocabulator-monthly --query 'Budget.CalculatedSpend' --region us-east-1 --profile polycode-sandbox
```

This prints the cost of each service since the start of a month. Each call costs 0.01 USD:

```bash
aws ce get-cost-and-usage --time-period Start=2027-01-01,End=2027-02-01 --granularity MONTHLY --metrics UnblendedCost --group-by Type=DIMENSION,Key=SERVICE --filter '{"Tags":{"Key":"project","Values":["vocabulator"]}}' --region us-east-1 --profile polycode-sandbox
```

## Remove a stack

Remove them in this order, because each one reads the one below it. Each command asks before it starts.

```bash
(cd source/infra && AWS_PROFILE=polycode-sandbox npx cdk destroy vocabulator-site --exclusively)
```

| Stack | What goes | What stays, until a person deletes it |
|---|---|---|
| `vocabulator-site` | The site: CloudFront and the records of the address | The bucket `vocabulator-site-687443513271`, with every release |
| `vocabulator-signal` | The functions, the API, the logs and the alarms | The tables `vocabulator-totals` and `vocabulator-reports`, and the secret `vocabulator/stats-key`. The reports still end after 90 days |
| `vocabulator-certificate` | The certificate and its alarm | Nothing |
| `vocabulator-zone` | The stack alone | The zone, with its name servers. It costs 0.50 USD a month |

What stays holds its name, so a new deploy of that stack fails until the thing is deleted, or is taken into the stack with `cdk import`. Switch the workflow off first, or the next merge deploys again:

```bash
gh workflow disable deploy.yml --repo polycode-public/vocabulator
```
