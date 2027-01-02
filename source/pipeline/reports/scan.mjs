import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { HOME_REGION, REPORTS_TABLE } from '../../infra/lib/settings.mjs';

/** Every item of the table. The aws command reads every page. Its output holds what learners typed, so a fault gives its own message alone. */
export async function scan() {
  let out;
  try { out = (await promisify(execFile)('aws', ['dynamodb', 'scan', '--table-name', REPORTS_TABLE, '--region', HOME_REGION, '--output', 'json'], { maxBuffer: 2 ** 28 })).stdout; } catch (error) { throw Error(error.stderr?.trim() || 'the aws command did not run'); }
  try { return JSON.parse(out).Items; } catch { throw Error('the aws command gave no JSON'); }
}
