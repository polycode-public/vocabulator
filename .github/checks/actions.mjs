// node .github/checks/actions.mjs     run from the root of the repository
// Each action is pinned by a full commit id, because the owner of an action can move a tag to other code.
// No script holds an expression, because GitHub puts its value in the script as text, and the text of an event can be a command.
import { readFileSync } from 'node:fs';
import { parseDocument } from 'yaml';
import { files, finish } from './files.mjs';

export function problemsIn(name, text) {
  const document = parseDocument(text), problems = document.errors.map(e => `${name}: ${e.message}`);
  const script = (where, value) => { if (typeof value === 'string' && value.includes('${{')) problems.push(`${name}: ${where} holds an expression. Give the value in env, and read the variable in the script`); };
  const look = (node, where) => {
    if (!node || typeof node !== 'object') return;
    for (const [key, value] of Object.entries(node)) {
      const here = where ? `${where}.${key}` : key;
      if (key === 'uses' && typeof value === 'string' && !value.startsWith('./') && !/^[^@\s]+@[0-9a-f]{40}$/.test(value) && !/^docker:\/\/[^@\s]+@sha256:[0-9a-f]{64}$/.test(value)) problems.push(`${name}: ${here} is ${value}, which is not pinned by a full commit id`);
      if (key === 'run') script(here, value);
      if (key === 'with' && /^actions\/github-script@/i.test(node.uses ?? '')) script(`${here}.script`, value?.script);
      look(value, here);
    }
  };
  if (!document.errors.length) look(document.toJS(), '');
  return problems;
}

if (import.meta.main) {
  const found = files('.github/workflows/*.yml', '.github/workflows/*.yaml', '*action.yml', '*action.yaml');
  finish(found.length ? found.flatMap(name => problemsIn(name, readFileSync(name, 'utf8'))) : ['there is no workflow here. Run this from the root of the repository'], `${found.length} files: each action is pinned, and no script holds an expression`);
}
