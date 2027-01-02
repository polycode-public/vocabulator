// What each alarm watches. The stacks make them, and daily/alarms.mjs asks for each one by its name.
import { CERTIFICATE_REGION, COUNT_FUNCTION, HOME_REGION, REPORT_FUNCTION, STATS_FUNCTION } from './settings.mjs';

// More than this in one hour is unusual, and it is less than the throttles of settings.mjs let through, so that a flood starts the alarm.
const CALLS = { [COUNT_FUNCTION]: 5000, [REPORT_FUNCTION]: 500, [STATS_FUNCTION]: 200 };
const named = (what, metric, limits) => Object.entries(limits).map(([name, threshold]) => ({ name: `${name}-${what}`, function: name, metric, threshold }));
const each = threshold => Object.fromEntries(Object.keys(CALLS).map(name => [name, threshold]));

export const FUNCTION_ALARMS = [...named('errors', 'Errors', each(1)), ...named('throttles', 'Throttles', each(10)), ...named('calls', 'Invocations', CALLS)];
/** A function catches its own fault and answers 500, and then AWS counts no error of the function. The API counts that answer. */
export const FAULTS_ALARM = 'vocabulator-signal-faults';
export const CERTIFICATE_ALARM = 'vocabulator-certificate-expiry';
/** AWS renews a certificate well before this. */
export const DAYS_LEFT = 30;
/** Each alarm looks at the hours one by one, and stays on for this many, so that a check once a day sees it also when it runs late. */
export const HOURS_ON = 30;

export const ALARMS = { [HOME_REGION]: [...FUNCTION_ALARMS.map(a => a.name), FAULTS_ALARM], [CERTIFICATE_REGION]: [CERTIFICATE_ALARM] };
