// node source/publish/back.mjs [commit]     without a commit: the last release that passed the smoke journey
import { openStore, run } from './open.mjs';
import { back } from './release.mjs';

run(async () => { const r = await back(await openStore(), process.argv[2]); return `Release ${r.commit} is live again: ${r.files} files`; });
