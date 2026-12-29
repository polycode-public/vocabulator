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

Each deploy command writes the outputs of its own stacks to `source/infra/outputs.json`, in place of what the file held.

## What a person does one time

1. Bootstrap the CDK in eu-west-2 and in us-east-1.
2. Run `npm --prefix source/infra run deploy:zone`.
3. In the zone `polycode.co.uk`, add one NS record with the name `vocabulator` and the four servers of the output `NameServers`.
4. Run `dig +short NS vocabulator.polycode.co.uk` until it prints the four servers.
5. Run `npm --prefix source/infra run deploy:site`.

Step 5 waits for the certificate, and the certificate waits for the NS record of step 3.

## What the site needs from the files

- `404.html` at the root of the bucket is the page of a missing file. Without it the status is still 404, with S3's own short text.
- CloudFront sets the `Cache-Control` that a browser sees. Files under `packs/` are kept for one year. A browser checks every other file each time.
- CloudFront also keeps a file under `packs/` for one year. A file with the same name and new content does not show.

## Settings

- `lib/settings.mjs` holds the names, the regions, the tags and `PREVIEW`. Set `PREVIEW` to `false` when search engines can list the site.
- `lib/headers.mjs` holds the content security policy. When a partner goes live, its origin goes in `frame-ancestors`.
- The stacks read each other's outputs with `Fn::GetStackOutput`. The CDK execution role needs `cloudformation:DescribeStacks` for that.
