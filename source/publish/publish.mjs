// node source/publish/publish.mjs [commit]     the commit is GITHUB_SHA when it is not given
import { fileURLToPath } from 'node:url';
import { openStore, run } from './open.mjs';
import { publish } from './release.mjs';

const commit = process.argv[2] || process.env.GITHUB_SHA, site = process.env.SITE_DIR || fileURLToPath(new URL('../dist', import.meta.url));
run(async () => { const r = await publish(await openStore(), site, commit); return `Release ${commit}: ${r.added} new packs, ${r.files} other files`; });
