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

export async function run(program) {
  try { console.log(await program()); } catch (error) { console.error(error.message); process.exitCode = 1; }
}
