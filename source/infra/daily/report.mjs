import { appendFileSync } from 'node:fs';

/** Prints what is wrong, gives it to the last job of the workflow, and fails when there is something. */
export async function report(find, well) {
  let wrong;
  try { wrong = await find(); } catch (error) { wrong = [`The check did not run: ${(error.stderr?.trim() || error.message).split('\n')[0]}`]; }
  for (const line of wrong) console.error(process.env.GITHUB_ACTIONS ? `::error::${line}` : line);
  // The value is JSON on one line, so nothing in it can end the output early.
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `wrong=${JSON.stringify(wrong)}\n`);
  if (wrong.length) process.exitCode = 1; else console.log(well);
}
