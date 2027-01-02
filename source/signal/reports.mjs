// What a report and a language request can hold. The app and the studio read the same form, so a field is never added here alone.
import { createHash } from 'node:crypto';
import { readdirSync } from 'node:fs';
import { norm, where } from '../app/core.js';
import lists from '../build/lists.json' with { type: 'json' };
import known from './languages.json' with { type: 'json' };

/** The number of a report: 96 random bits in URL-safe base64, made on the device. A correction in content/corrections/ names the report by it, and the device finds the outcome by it. */
export const isReportId = id => typeof id === 'string' && /^[A-Za-z0-9_-]{16}$/.test(id);
/** my-answer: my answer should be right. question: the question or its answer is wrong. other: something else is wrong with it. */
export const REASONS = ['my-answer', 'question', 'other'];
/** Four times the longest answer that a lesson accepts, so a learner's own way to say it fits. */
export const LONGEST_ANSWER = 200;
/** A full day refuses the rest, so that a flood cannot fill the queue that a person reads. */
export const REPORTS_A_DAY = 200;
/** So a flood has to spread over 40 questions before it fills a day, and true reports of the other questions still fit until then. Three of one answer are enough to show that it is common. */
export const A_QUESTION_A_DAY = 5, AN_ANSWER_A_DAY = 3;
export const DAYS_KEPT = 90;

// One file for each language of the app, and its name is the tag.
const courses = readdirSync(new URL('../app/languages/', import.meta.url)).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5));
const isCourse = (speak, learn) => speak !== learn && courses.includes(speak) && courses.includes(learn);

function only(message, fields) {
  if (!message || typeof message !== 'object' || Array.isArray(message)) throw Error('not a message');
  if (Object.keys(message).length !== fields.length || !fields.every(f => typeof message[f] === 'string')) throw Error('not the fields');
  return message;
}

/** A report as the queue keeps it. A message that is not right throws. `register` is the register of lists, and a draft in it is on no device. */
export function report(message, now = new Date(), register = lists) {
  const { id, item, answer, reason } = only(message, ['id', 'item', 'answer', 'reason']);
  if (!isReportId(id)) throw Error('bad id');
  // The form of itemOf in app/core.js: en-GB-nl-NL/market-s1-read/1.
  const [, speak, learn, list] = item.match(/^([a-z]{2,3}-[A-Z]{2})-([a-z]{2,3}-[A-Z]{2})\/([a-z]+)-[a-z0-9-]+\/1$/) ?? [];
  if (!isCourse(speak, learn) || !where(item, register) || register.find(l => l.id === list).draft) throw Error('bad item');
  if (answer.length > LONGEST_ANSWER || !answer.isWellFormed()) throw Error('bad answer');
  if (!REASONS.includes(reason)) throw Error('bad reason');
  const day = now.toISOString().slice(0, 10);
  return { id, item, answer, reason, day, expires: Date.parse(day) / 1000 + DAYS_KEPT * 86400 };
}

/** The counts that a report adds to, each with its limit: of the day, of the question on that day, and of the question with that answer.
    The steps build, write, speak and listen of a sentence are one question, as in the studio. An answer is there as a hash alone. */
export function countsOf({ item, answer, day }, limit = REPORTS_A_DAY) {
  const [, section, step] = item.match(/^([^/]+\/[a-z]+)-([a-z0-9-]+)\/1$/), [part, way] = step.split('-'), question = `day#${day}#${section}-${part}${part === 'passage' ? '' : way === 'read' ? '-read' : '-write'}`;
  return [[`day#${day}`, limit], [question, A_QUESTION_A_DAY], [`${question}#${createHash('sha256').update(norm(answer)).digest('hex').slice(0, 16)}`, AN_ANSWER_A_DAY]];
}

/** The pair that a request asks for, as the name of its count. */
export function request(message) {
  const { speak, learn } = only(message, ['speak', 'learn']);
  if (speak === learn || ![speak, learn].every(tag => known.tags.includes(tag)) || isCourse(speak, learn)) throw Error('bad pair');
  return `${speak}>${learn}`;
}

/** The queue and the counts in memory, for tests and for a stand-in. */
export function memory({ reports = {}, totals = {}, limit = REPORTS_A_DAY } = {}) {
  return {
    reports, totals,
    async keep(r) {
      if (reports[r.id]) return true;
      const kept = Object.values(reports).flatMap(x => countsOf(x)).map(([id]) => id);
      if (countsOf(r, limit).some(([id, most]) => kept.filter(k => k === id).length >= most)) return false;
      reports[r.id] = r;
      return true;
    },
    async ask(pair) { const item = totals[`L#${pair}`] ??= {}; item.requests = (item.requests ?? 0) + 1; },
  };
}
