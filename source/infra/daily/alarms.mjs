// node source/infra/daily/alarms.mjs     prints each alarm that is on, one on a line, and fails when there is one
// It asks for the alarms by name, because the deploy role may see those of vocabulator alone.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { ALARMS } from '../lib/alarms.mjs';
import { report } from './report.mjs';

/** What is wrong with the alarms. `ask` gives the alarms of a region as AWS does. */
export async function wrongAlarms(ask) {
  const wrong = [];
  for (const [region, names] of Object.entries(ALARMS)) {
    const found = new Map((await ask(region, names)).map(a => [a.AlarmName, a.StateValue]));
    for (const name of names) {
      if (!found.has(name)) wrong.push(`The alarm ${name} is not there`);
      else if (found.get(name) === 'ALARM') wrong.push(`The alarm ${name} is on`);
    }
  }
  return wrong;
}

const aws = async (region, names) => JSON.parse((await promisify(execFile)('aws', ['cloudwatch', 'describe-alarms', '--alarm-types', 'MetricAlarm', '--alarm-names', ...names, '--region', region, '--output', 'json'])).stdout).MetricAlarms;
if (import.meta.main) await report(() => wrongAlarms(aws), 'No alarm is on');
