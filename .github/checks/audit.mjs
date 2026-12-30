// node .github/checks/audit.mjs     run from the root of the repository
// npm audit for each folder with a lockfile, so that a new folder is covered too.
import { spawnSync } from 'node:child_process';
import { dirname } from 'node:path';
import { files, finish } from './files.mjs';

const folders = files('*package-lock.json').map(name => dirname(name)), problems = [];
for (const folder of folders) {
  console.log(`== ${folder}`);
  if (spawnSync('npm', ['--prefix', folder, 'audit', '--audit-level=high'], { stdio: 'inherit' }).status !== 0) problems.push(`${folder}: npm audit found a high or critical fault, or it did not run`);
}
finish(folders.length ? problems : ['there is no lockfile here. Run this from the root of the repository'], `${folders.length} lockfiles: no high or critical fault`);
