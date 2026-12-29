// node source/publish/good.mjs [commit]     the commit is GITHUB_SHA when it is not given
import { openStore, run } from './open.mjs';
import { good } from './release.mjs';

const commit = process.argv[2] || process.env.GITHUB_SHA;
run(async () => { await good(await openStore(), commit); return `Release ${commit} is the one to go back to`; });
