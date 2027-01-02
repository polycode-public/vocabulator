/* Checks the lists by code. Usage: node pipeline/check.mjs [<id> …]
   With an id it says what that list has to correct, also while other writers are in the middle of theirs. With no id it checks each list against all. */
import { existsSync } from 'node:fs'; import { CHECKS, checkOne, context } from './checks.mjs'; import { faultsOf, listFile } from './state.mjs';
const ids = process.argv.slice(2), none = ids.find(id => !existsSync(listFile(id))); if (none) { console.error(`There is no content/lists/${none}.json`); process.exit(1); }
const c = context(), lists = ids.length ? [] : (await import('../build/content.mjs')).lists, of = ids.length ? ids.map(id => faultsOf(id, c)) : lists.map(l => checkOne(l, lists, c).map(f => `${f.message}   [${f.check}]`)), faults = of.flat(); for (const f of faults) console.log(f);
console.log(faults.length ? `${faults.length} faults in ${of.filter(f => f.length).length} of ${of.length} lists` : `${of.length} lists pass ${Object.keys(CHECKS).length} checks`); process.exitCode = faults.length ? 1 : 0;
