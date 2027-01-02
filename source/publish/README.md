# Publish

These programs put a built site on its address, and take it back.

## How a release goes out

A merge to `main` starts `.github/workflows/deploy.yml`. It runs only when the repository variable `AWS_DEPLOY_ROLE_ARN` is set.

A change to documents (`*.md`) alone does not deploy, with one exception. `LICENSES.md` becomes a page of the site, so a change to it deploys.

1. The checks of `check.yml` run.
2. The site is built in `source/dist/`, and the job takes the deploy role.
3. The zone is deployed. `delegation.mjs` compares the public name servers of `vocabulator.polycode.co.uk` with those of the zone. When they differ, it stops and prints the NS record to add in `polycode.co.uk`.
4. The certificate and the site are deployed.
5. `publish.mjs` takes the new files of `source/large/manifest.json` from their addresses and checks the size and the SHA-256 of each. A wrong one stops it here, with the site as it was. It uploads them, then the new packs, then the other files, then `catalogue.json`, and `sw.js` last. It copies all but the packs and the large files to `releases/<commit>/` and clears the cache for those files.
6. The smoke journey runs on the address. When it passes, `good.mjs` records the commit in `releases/good.json`.
7. When step 5 or the journey fails, `back.mjs` restores the last good release and the journey runs again. The run stays red. Before the first good release there is nothing to go back to, and the run says so.

A device keeps the app that it has. It finds a release by its new `sw.js`, which names each file with its hash, and it changes when the learner asks or closes the app. The way back reaches a device in the same way. When the restored release is older than the service worker, `back.mjs` puts `retired-sw.js` at `/sw.js`, so that a device takes its files from the address again.

A pack is never deleted and never written twice. A file under `large/` is not either, and the way back leaves both alone. A release has a `files.json`, written last, so a release without one is not whole.

A publish that stops in the middle leaves the old catalogue live, but some of the other files can be new. The way back replaces them.

## Go back by hand

You need Node 24 and AWS credentials that can write to the site bucket and clear the cache. The folder `source/infra/` needs its `outputs.json`, which the deploy commands write. It can also be made by hand:

```json
{ "vocabulator-site": { "SiteBucket": "<bucket>", "DistributionId": "<id>" } }
```

1. Install the packages.
   ```bash
   npm --prefix source/publish ci
   ```
2. Go back to the last good release.
   ```bash
   node source/publish/back.mjs
   ```
   To choose the release, give its full commit id.
   ```bash
   node source/publish/back.mjs <commit>
   ```
3. Test the address.
   ```bash
   npm --prefix source/smoke ci
   ```
   ```bash
   SITE_URL=https://vocabulator.polycode.co.uk npm --prefix source/smoke test
   ```
4. When you chose the release, record it as the good one. Without this step, the next failed deploy goes back to the release that you left.
   ```bash
   node source/publish/good.mjs <commit>
   ```

The next merge to `main` publishes again, so put the fix or the revert in `main` first. A file that only the newer release had stays at its address.

## Settings

| Variable | Use |
|---|---|
| `SITE_DIR` | The built site. The default is `source/dist` |
| `OUTPUTS` | The outputs file. The default is `source/infra/outputs.json` |
| `LARGE_MANIFEST` | The list of the large files. The default is `source/large/manifest.json` |
| `STORE_DIR` | A local folder in place of the bucket, to try the programs without AWS |

## The smoke journey

| Variable | Use |
|---|---|
| `SITE_URL` | The address to test |
| `LOCAL=1` | Serves `SITE_DIR` on a free port and tests that |
| `SMOKE_PROTOTYPE=1` | Skips the checks that `prototype/` cannot pass: the "Preview" mark, noindex and plain packs |

Two tests run on an address alone: the security headers, and the answer to a missing file. A local folder has neither.

The right answers are in `source/smoke/answers.mjs`. Change them there when the list "At the market" changes.
