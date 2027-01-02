// node source/publish/publish.mjs [commit]     the commit is GITHUB_SHA when it is not given
import { fileURLToPath } from 'node:url';
import { readManifest } from '../large/files.mjs';
import { openStore, run } from './open.mjs';
import { publish } from './release.mjs';

const commit = process.argv[2] || process.env.GITHUB_SHA, site = process.env.SITE_DIR || fileURLToPath(new URL('../dist', import.meta.url));
run(async () => { const r = await publish(await openStore(), site, commit, { large: await readManifest(process.env.LARGE_MANIFEST) }); return `Release ${commit}: ${r.large} new large files, ${r.added} new packs, ${r.files} other files`; });
