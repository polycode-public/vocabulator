// The Lambda function behind POST /signal/report and POST /signal/request. It writes, and it can read nothing.
import { setTimeout as wait } from 'node:timers/promises';
import { serve } from './http.mjs';
import { countsOf, report, request } from './reports.mjs';

/** The device keeps a report after 429. It tries again after a few minutes, because the throttle gives 429 too, and then on another day. */
export const make = ({ store, now = () => new Date() }) => serve({
  'POST /signal/report': { read: message => report(message, now()), act: async r => await store.keep(r) ? 204 : 429 },
  'POST /signal/request': { read: request, act: async pair => { await store.ask(pair); return 204; } },
});

/** Updates that go together: each count up to its limit, and the report, when its id is new. */
export const keeping = (TableName, { id, item, answer, reason, day, expires }) => [
  ...countsOf({ item, answer, day }).map(([count, limit]) => ({ Update: {
    TableName, Key: { id: { S: count } },
    UpdateExpression: 'SET #expires = :expires ADD #stored :one',
    ConditionExpression: 'attribute_not_exists(#stored) OR #stored < :limit',
    ExpressionAttributeNames: { '#expires': 'expires', '#stored': 'stored' },
    ExpressionAttributeValues: { ':expires': { N: String(expires) }, ':one': { N: '1' }, ':limit': { N: String(limit) } },
  } })),
  { Update: {
    TableName, Key: { id: { S: id } },
    UpdateExpression: 'SET #item = :item, #answer = :answer, #reason = :reason, #day = :day, #expires = :expires',
    ConditionExpression: 'attribute_not_exists(#expires)',
    ExpressionAttributeNames: { '#item': 'item', '#answer': 'answer', '#reason': 'reason', '#day': 'day', '#expires': 'expires' },
    ExpressionAttributeValues: { ':item': { S: item }, ':answer': { S: answer }, ':reason': { S: reason }, ':day': { S: day }, ':expires': { N: String(expires) } },
  } },
];

export async function dynamo({ reports, totals }, sdk) {
  // The runtime holds this package.
  const { DynamoDBClient, TransactWriteItemsCommand, UpdateItemCommand } = sdk ?? await import('@aws-sdk/client-dynamodb'), client = new DynamoDBClient({});
  return {
    async keep(r) {
      for (let tries = 1; ; tries++) {
        try { await client.send(new TransactWriteItemsCommand({ TransactItems: keeping(reports, r) })); return true; } catch (error) {
          const refused = (error.CancellationReasons ?? []).map(reason => reason.Code === 'ConditionalCheckFailed'), known = refused.pop();
          if (known) return true;
          if (refused.includes(true)) return false;
          // Two reports at the same moment add to the same count, and DynamoDB refuses one of them.
          if (error.name !== 'TransactionCanceledException' || tries === 5) throw error;
          await wait(Math.random() * 50 * 2 ** tries);
        }
      }
    },
    async ask(pair) {
      await client.send(new UpdateItemCommand({ TableName: totals, Key: { pk: { S: `L#${pair}` } }, UpdateExpression: 'ADD #requests :one', ExpressionAttributeNames: { '#requests': 'requests' }, ExpressionAttributeValues: { ':one': { N: '1' } } }));
    },
  };
}

let store;
export const handler = async event => make({ store: await (store ??= dynamo({ reports: process.env.REPORTS_TABLE, totals: process.env.TOTALS_TABLE })) })(event);
