// AWS_PROFILE=<profile> node source/pipeline/reports/read.mjs     writes the open reports to queue/, on this laptop alone
import { openReports, reportsOf, groupsOf } from './groups.mjs';
import { corrections } from './questions.mjs';
import { put, QUEUE, tidy } from './queue.mjs';
import { scan } from './scan.mjs';

if (!process.env.AWS_PROFILE) { console.error('Usage: AWS_PROFILE=<profile> node source/pipeline/reports/read.mjs'); process.exit(1); }
try {
  const fixes = corrections(), open = openReports(reportsOf(await scan()), fixes), groups = groupsOf(open);
  put('reports.json', open);
  tidy(groups);
  console.log(`${open.length} open reports in ${groups.length} groups, in ${QUEUE}`);
} catch (error) { console.error(error.message); process.exitCode = 1; }
