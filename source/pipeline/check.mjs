// Checks the lists by code. Usage: node pipeline/check.mjs [<id> …]      with no id it checks each list
import { lists } from '../build/content.mjs'; import { CHECKS, checkOne, context } from './checks.mjs';
const ids = process.argv.slice(2), none = ids.filter(id => !lists.some(l => l.id === id)); if (none.length) { console.error(`There is no content/lists/${none[0]}.json`); process.exit(1); }
const c = context(), chosen = lists.filter(l => !ids.length || ids.includes(l.id)), faults = chosen.flatMap(l => checkOne(l, lists, c)); for (const f of faults) console.log(`${f.message}   [${f.check}]`);
console.log(faults.length ? `${faults.length} faults in ${new Set(faults.map(f => f.message.split(':')[0])).size} of ${chosen.length} lists` : `${chosen.length} lists pass ${Object.keys(CHECKS).length} checks`); process.exitCode = faults.length ? 1 : 0;
