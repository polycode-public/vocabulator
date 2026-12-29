import { readFile } from 'node:fs/promises';
import { bucketStore, folderStore } from './store.mjs';

export async function outputs(stack) {
  const file = process.env.OUTPUTS || new URL('../infra/outputs.json', import.meta.url), all = JSON.parse(await readFile(file, 'utf8'));
  if (!all[stack]) throw new Error(`outputs.json has no stack ${stack}`);
  return all[stack];
}

export async function openStore() {
  if (process.env.STORE_DIR) return folderStore(process.env.STORE_DIR);
  const { SiteBucket: bucket, DistributionId: distribution } = await outputs('vocabulator-site');
  if (!bucket || !distribution) throw new Error('outputs.json has no SiteBucket or no DistributionId for vocabulator-site');
  return bucketStore({ bucket, distribution });
}

// In a workflow the error is also shown on the page of the run, where a line break has to be written as %0A.
const shown = text => process.env.GITHUB_ACTIONS ? `::error::${text.replaceAll('%', '%25').replaceAll('\n', '%0A')}` : text;
export async function run(program) {
  try { console.log(await program()); } catch (error) { console.error(shown(error.message)); process.exitCode = 1; }
}
