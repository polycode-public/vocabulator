import { execFileSync } from 'node:child_process';

// The files that git tracks or would track, so that a check run by hand sees a new file before it is committed.
export const files = (...patterns) => execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--deduplicate', ...patterns], { encoding: 'utf8' }).split('\0').filter(Boolean);

export function finish(problems, passed) {
  for (const problem of problems) console.error(process.env.GITHUB_ACTIONS ? `::error::${problem}` : problem);
  if (problems.length) process.exitCode = 1; else console.log(passed);
}
