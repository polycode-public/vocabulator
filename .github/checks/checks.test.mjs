import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { problemsIn as actions } from './actions.mjs';
import { allowedIn, allows, problemsIn as licences } from './licences.mjs';

const ID = 'a'.repeat(40), step = text => `jobs:\n  a:\n    steps:\n      - ${text}\n`;

test('an action is pinned by a full commit id alone', () => {
  for (const uses of [`actions/checkout@${ID}`, `actions/checkout@${ID} # v7`, `o/r/.github/workflows/x.yml@${ID}`, './.github/workflows/check.yml', `docker://alpine@sha256:${'b'.repeat(64)}`]) assert.deepEqual(actions('x.yml', step(`uses: ${uses}`)), [], uses);
  for (const uses of ['actions/checkout@v7', 'actions/checkout@main', `actions/checkout@${ID.slice(1)}`, 'actions/checkout', 'docker://alpine:3']) assert.equal(actions('x.yml', step(`uses: ${uses}`)).length, 1, uses);
  assert.equal(actions('x.yml', 'jobs:\n  a:\n    uses: o/r/.github/workflows/x.yml@main\n').length, 1);
});

test('a script that holds an expression is a problem, however the YAML is written', () => {
  for (const text of ['run: echo ${{ github.event.pull_request.title }}', 'run: |\n          echo a\n          echo "${{ github.head_ref }}"', '{ name: x, "run": "echo ${{ inputs.a }}" }', `{ uses: "actions/github-script@${ID}", with: { script: "f('\${{ github.event.issue.title }}')" } }`]) assert.equal(actions('x.yml', step(text)).length, 1, text);
});

test('an expression in env, in with or in if is fine, and so are the defaults of run', () => {
  assert.deepEqual(actions('x.yml', `defaults:\n  run:\n    shell: bash\n${step('run: echo "$T"\n        if: ${{ always() }}\n        env:\n          T: ${{ github.event.pull_request.title }}')}`), []);
});

test('a workflow that is not YAML is a problem', () => assert.ok(actions('x.yml', 'a: [').length));

test('a licence is allowed by its SPDX expression', () => {
  const allowed = new Set(['MIT', 'ISC']);
  for (const yes of ['MIT', '(MIT OR GPL-2.0-only)', 'GPL-2.0-only OR MIT', 'MIT AND ISC', '(MIT AND ISC) OR X', 'X OR (Y OR ISC)']) assert.equal(allows(allowed, yes), true, yes);
  for (const no of ['GPL-2.0-only', 'MIT AND GPL-2.0-only', 'MIT AND (X OR Y)', '', undefined, 'SEE LICENSE IN x', 'UNLICENSED', 'MIT WITH extra', '(MIT', 'MIT)', 'MIT ISC', { type: 'MIT' }]) assert.equal(allows(allowed, no), false, String(no));
});

test('a package with no licence is a problem, and the folder of the lockfile itself is not', () => {
  const lock = { packages: { '': { license: 'X' }, 'node_modules/a': { license: 'MIT' }, 'node_modules/b': {}, 'node_modules/a/node_modules/c': { license: 'SSPL-1.0' } } };
  assert.deepEqual(licences('l', lock, new Set(['MIT'])).map(p => p.split(' ')[1]), ['node_modules/b', 'node_modules/a/node_modules/c']);
});

test('the list of allowed licences has no licence that AGPL-3.0-only cannot take', () => {
  const allowed = allowedIn(readFileSync(new URL('allowed-licences.txt', import.meta.url), 'utf8'));
  for (const id of ['GPL-2.0-only', 'SSPL-1.0', 'BUSL-1.1', 'CC-BY-NC-SA-4.0', 'BSD-4-Clause']) assert.equal(allowed.has(id), false, id);
  assert.ok(allowed.has('MIT'));
});
