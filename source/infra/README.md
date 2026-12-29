# The site's AWS stacks

A CDK app in plain JavaScript. It serves https://vocabulator.polycode.co.uk from account 687443513271.

| Stack | Region | What it holds | Outputs |
|---|---|---|---|
| `vocabulator-zone` | eu-west-2 | The public hosted zone of the address | `NameServers`, `HostedZoneId` |
| `vocabulator-certificate` | us-east-1 | The certificate, validated by DNS in that zone | `CertificateArn` |
| `vocabulator-site` | eu-west-2 | The private bucket, CloudFront, and the A and AAAA records | `SiteBucket`, `DistributionId`, `SiteUrl` |

The zone and the bucket stay when their stack goes. No stack keeps a log, because a log holds visitors' addresses.

## Commands

Run them from the root of the repository. The first three need no AWS sign-in.

| Command | What it does |
|---|---|
| `npm --prefix source/infra ci` | Installs the packages |
| `npm --prefix source/infra test` | Tests the templates |
| `npm --prefix source/infra run synth` | Writes the templates to `source/infra/cdk.out/` |
| `npm --prefix source/infra run deploy:zone` | Deploys the zone |
| `npm --prefix source/infra run deploy:site` | Deploys the certificate, then the site |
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
| The role `vocabulator-deploy` | `iam/trust.json` says who can take it, and `iam/policy.json` says what it can do |
| The budget `vocabulator-monthly` | `iam/budget.json`: 10 USD a month, with a mail at 80% |
| The repository variable `AWS_DEPLOY_ROLE_ARN` | The last write, because the deploy workflow starts to work when it is there |

The setup reads first, and stops with no write when something is not as it expects. A second run changes only what is not right.

GitHub puts the numbers of the owner and the repository in the OIDC subject of a repository made after 15 July 2026. The setup asks GitHub which form it sends. When it is that form, the setup stops, and `--immutable-subject` makes the role trust that exact subject.

`SETUP_BASH=<path> npm --prefix source/infra test` runs the tests with another bash. macOS has bash 3.2.

## What the site needs from the files

- `404.html` at the root of the bucket is the page of a missing file. Without it the status is still 404, with S3's own short text.
- CloudFront sets the `Cache-Control` that a browser sees. Files under `packs/` are kept for one year. A browser checks every other file each time.
- CloudFront also keeps a file under `packs/` for one year. A file with the same name and new content does not show.

## Settings

- `lib/settings.mjs` holds the names, the regions, the tags and `PREVIEW`. Set `PREVIEW` to `false` when search engines can list the site.
- `lib/headers.mjs` holds the content security policy. When a partner goes live, its origin goes in `frame-ancestors`.
- The stacks read each other's outputs with `Fn::GetStackOutput`. The CDK execution role needs `cloudformation:DescribeStacks` for that.
