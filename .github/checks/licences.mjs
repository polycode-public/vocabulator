// node .github/checks/licences.mjs     run from the root of the repository
// Each package in each lockfile has a licence of allowed-licences.txt.
import { readFileSync } from 'node:fs';
import { files, finish } from './files.mjs';

export const allowedIn = text => new Set(text.split('\n').map(line => line.trim()).filter(line => line && !line.startsWith('#')));

// Reads an SPDX expression. AND binds before OR. Anything it cannot read is not allowed.
export function allows(allowed, expression) {
  if (typeof expression !== 'string') return false;
  const words = expression.match(/[()]|[^\s()]+/g) ?? [];
  const one = () => {
    const word = words.shift();
    if (word === '(') { const inside = either(); return words.shift() === ')' && inside; }
    // An exception (WITH) changes the terms, so the pair needs its own line in the list.
    if (words[0] === 'WITH') return allowed.has([word, words.shift(), words.shift()].join(' '));
    return allowed.has(word);
  };
  const both = () => { let good = one(); while (words[0] === 'AND') { words.shift(); good = one() && good; } return good; };
  const either = () => { let good = both(); while (words[0] === 'OR') { words.shift(); good = both() || good; } return good; };
  const good = either();
  return good && words.length === 0;
}

export const problemsIn = (name, lock, allowed) => Object.entries(lock.packages ?? {})
  .filter(([path, entry]) => path.includes('node_modules/') && !entry.link && !allows(allowed, entry.license))
  .map(([path, entry]) => `${name}: ${path} has the licence ${entry.license ?? '(none named)'}, which .github/checks/allowed-licences.txt does not allow`);

if (import.meta.main) {
  const allowed = allowedIn(readFileSync(new URL('allowed-licences.txt', import.meta.url), 'utf8')), found = files('*package-lock.json');
  finish(found.length ? found.flatMap(name => problemsIn(name, JSON.parse(readFileSync(name, 'utf8')), allowed)) : ['there is no lockfile here. Run this from the root of the repository'], `${found.length} lockfiles: each package has an allowed licence`);
}
