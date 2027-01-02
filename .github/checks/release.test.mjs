// What release.yml must keep: a person starts it, on main alone, and no job has a right that it does not use.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parse } from 'yaml';

const text = readFileSync(new URL('../workflows/release.yml', import.meta.url), 'utf8');
/** What is wrong with the workflow in this text. */
function faults(text) {
  const { on, permissions, jobs } = parse(text), out = [], say = (ok, what) => { if (!ok) out.push(what); };
  const all = Object.entries(jobs), runs = j => (j.steps ?? []).map(s => s.run ?? '').join('\n'), before = name => { const needs = [jobs[name].needs ?? []].flat(); return [...needs, ...needs.flatMap(before)]; };
  say(Object.keys(on).join() === 'workflow_dispatch' && on.workflow_dispatch.inputs.version.required, 'a person starts it with a version, and nothing else does');
  say(JSON.stringify(permissions) === '{}', 'a job has no right by itself');
  say(!/secrets\./.test(text), 'it uses no secret');
  for (const [name, j] of all) {
    say(j.if === "github.ref == 'refs/heads/main'" || before(name).includes('version'), `${name} runs on main alone`);
    say(name === 'version' || before(name).includes('version'), `${name} waits for the check of the version`);
    const rights = Object.entries(j.permissions).filter(([, v]) => v === 'write').map(([k]) => k).join();
    say(rights === ({ npm: 'id-token', github: 'contents' }[name] ?? ''), `${name} can write: ${rights || 'nothing'}`);
    if (rights) say(before(name).includes('check') && !/npm (ci|install|run|exec)|npx|checkout/.test(JSON.stringify(j)) && runs(j).includes('sha256sum --check --strict'), `${name} builds nothing and checks the file that it takes`);
  }
  say(jobs.version.if === "github.ref == 'refs/heads/main'", 'the first job looks at the branch');
  say(jobs.npm.environment === 'npm', 'npm trusts the environment npm');
  say(before('github').includes('npm'), 'the release on GitHub comes after npm');
  return out;
}
test('the release is started by a person on main, and each job has only the right that it uses', () => assert.deepEqual(faults(text), []));
test('a wider release is found', () => {
  const seed = (from, to, what) => { assert.ok(text.includes(from), from); const found = faults(text.split(from).join(to)); assert.ok(found.some(f => f.includes(what)), `${what}: ${found}`); };
  seed('on:\n  workflow_dispatch:', 'on:\n  push:\n  workflow_dispatch:', 'a person starts it');
  seed('permissions: {}', 'permissions:\n  contents: write', 'by itself');
  seed('    needs: version\n', '', 'check waits');
  seed('      actions: read\n      id-token: write', '      contents: write\n      id-token: write', 'npm can write');
  seed('    needs: [pack, npm]', '    needs: pack', 'after npm');
  seed('    environment: npm\n', '', 'environment');
  seed('      - name: Publish the package\n', '      - run: npm ci\n      - name: Publish the package\n', 'builds nothing');
});
