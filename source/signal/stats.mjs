// The Lambda function behind GET /signal/stats. It gives the totals to a caller with the key, and it writes nothing.
import { createHash, timingSafeEqual } from 'node:crypto';
import { day } from '../app/count.js';
import { reply } from './http.mjs';

/** The page shows 90 days at most, and the 90 before them for comparison. */
const DAYS = 180;
/** A new key works after this time with no deploy, and a flood of wrong keys reads the secret once in it. */
const KEY_TIME = 60_000;

const hash = text => createHash('sha256').update(text).digest();
/** The hashes have one length, so the comparison takes the same time for every key. */
export const same = (given, right) => timingSafeEqual(hash(given), hash(right)) && right.length > 0;

export const make = ({ store, key, now = () => new Date() }) => {
  let held, until = 0;
  const current = async () => { if (now() >= until) { held = await key(); until = now().getTime() + KEY_TIME; } return held; };
  return async event => {
    try {
      if (event.requestContext?.http?.method !== 'GET' || event.rawPath !== '/signal/stats') return reply(404);
      // A missing key goes the same way as a wrong one.
      if (!same(event.headers?.['x-stats-key'] ?? '', await current())) return reply(401);
      const first = `D#${day(new Date(now().getTime() - DAYS * 864e5))}`, totals = Object.entries(await store.all()).filter(([pk]) => !pk.startsWith('D#') || pk > first);
      return reply(200, JSON.stringify(Object.fromEntries(totals)), { 'content-type': 'application/json' });
    } catch (error) {
      console.error(error.name);
      return reply(500);
    }
  };
};

/** The items of a scan as { item: { name: number } }. */
export const table = items => Object.fromEntries(items.map(({ pk, ...rest }) => [pk.S, Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, Number(v.N)]))]));

export async function aws({ totals, secret }, sdk) {
  // The runtime holds these packages.
  const { DynamoDBClient, ScanCommand } = sdk ?? await import('@aws-sdk/client-dynamodb'), { SecretsManagerClient, GetSecretValueCommand } = sdk ?? await import('@aws-sdk/client-secrets-manager');
  const db = new DynamoDBClient({}), secrets = new SecretsManagerClient({});
  return {
    key: async () => (await secrets.send(new GetSecretValueCommand({ SecretId: secret }))).SecretString,
    store: {
      async all() {
        const items = [];
        for (let ExclusiveStartKey, more = true; more; more = !!ExclusiveStartKey) {
          const page = await db.send(new ScanCommand({ TableName: totals, ExclusiveStartKey }));
          items.push(...page.Items ?? []);
          ExclusiveStartKey = page.LastEvaluatedKey;
        }
        return table(items);
      },
    },
  };
}

let answer;
export const handler = async event => (answer ??= make(await aws({ totals: process.env.TOTALS_TABLE, secret: process.env.STATS_KEY_NAME })))(event);
