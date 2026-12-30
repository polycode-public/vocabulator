// Prints the totals of the visit counts. A person runs it on a laptop: AWS_PROFILE=<profile> node source/signal/totals.mjs [--json]
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { day, EVENTS, month, week } from '../app/count.js';
import { HOME_REGION, TOTALS_TABLE } from '../infra/lib/settings.mjs';

/** The items of a scan as { item: { name: number } }. */
export const table = items => Object.fromEntries(items.map(({ pk, ...rest }) => [pk.S, Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, Number(v.N)]))]));

export function summary(t, now = new Date()) {
  const today = day(now), back = n => day(new Date(Date.parse(today) - n * 864e5)), of = (item, name) => t[item]?.[name] ?? 0;
  const days = Array.from({ length: 30 }, (_, i) => back(29 - i));
  const thisWeek = Array.from({ length: 7 }, (_, i) => back(i)).filter(d => week(d) === week(today));
  const events = list => Object.fromEntries(EVENTS.map(e => [e, list.reduce((sum, d) => sum + of(`D#${d}`, e), 0)]));
  return {
    today,
    visitors: { today: of(`D#${today}`, 'visitors'), week: of(`W#${week(today)}`, 'visitors'), month: of(`M#${month(today)}`, 'visitors') },
    new: { today: of(`D#${today}`, 'new'), week: thisWeek.reduce((sum, d) => sum + of(`D#${d}`, 'new'), 0), month: of(`M#${month(today)}`, 'new') },
    days: days.map(d => ({ day: d, visits: of(`D#${d}`, 'visitors') })),
    events: { today: events([today]), days30: events(days) },
  };
}

export function text(s) {
  const line = (name, ...cells) => name.padEnd(14) + cells.map(c => String(c).padStart(10)).join('');
  return [
    `Polycode Vocabulator, ${s.today} (UTC)`, '',
    line('', 'today', 'this week', 'this month'), line('Visitors', ...Object.values(s.visitors)), line('New visitors', ...Object.values(s.new)), '',
    line('Events', 'today', '30 days'), ...EVENTS.map(e => line(e, s.events.today[e], s.events.days30[e])), '',
    line('Day', 'visits'), ...s.days.map(d => line(d.day, d.visits)),
  ].join('\n');
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  if (args.some(a => a !== '--json') || !process.env.AWS_PROFILE) {
    console.error('Usage: AWS_PROFILE=<profile> node source/signal/totals.mjs [--json]');
    process.exit(1);
  }
  try {
    // The aws command reads every page of the table.
    const { stdout } = await promisify(execFile)('aws', ['dynamodb', 'scan', '--table-name', TOTALS_TABLE, '--region', HOME_REGION, '--output', 'json'], { maxBuffer: 2 ** 28 });
    const s = summary(table(JSON.parse(stdout).Items));
    console.log(args.includes('--json') ? JSON.stringify(s, null, 2) : text(s));
  } catch (error) {
    console.error(error.stderr?.trim() || error.message);
    process.exitCode = 1;
  }
}
