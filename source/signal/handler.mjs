// The Lambda function behind POST /signal/count. It adds to totals and reads none.
import { setTimeout as wait } from 'node:timers/promises';
import { additions } from './counts.mjs';
import { serve } from './http.mjs';

export const make = ({ store, now = () => new Date() }) => serve({
  'POST /signal/count': { read: message => additions(message, now()), act: async list => { await store.addAll(list); return 204; } },
});

/** One update for each item of the table, with every addition to it. */
export function updates(TableName, list) {
  const items = Map.groupBy(list, ([pk]) => pk);
  return [...items].map(([pk, adds]) => ({ Update: {
    TableName,
    Key: { pk: { S: pk } },
    UpdateExpression: `ADD ${adds.map((_, i) => `#k${i} :n${i}`).join(', ')}`,
    ExpressionAttributeNames: Object.fromEntries(adds.map(([, k], i) => [`#k${i}`, k])),
    ExpressionAttributeValues: Object.fromEntries(adds.map(([, , n], i) => [`:n${i}`, { N: String(n) }])),
  } }));
}

export async function dynamo(table) {
  // The runtime holds this package.
  const { DynamoDBClient, TransactWriteItemsCommand } = await import('@aws-sdk/client-dynamodb'), client = new DynamoDBClient({});
  return {
    // All or nothing, because the app sends a message again after a 500.
    async addAll(list) {
      for (let tries = 1; ; tries++) {
        try { return await client.send(new TransactWriteItemsCommand({ TransactItems: updates(table, list) })); } catch (error) {
          // Two visitors at the same moment add to the same day, and DynamoDB refuses one of them.
          if (error.name !== 'TransactionCanceledException' || tries === 5) throw error;
          await wait(Math.random() * 50 * 2 ** tries);
        }
      }
    },
  };
}

let store;
export const handler = async event => make({ store: await (store ??= dynamo(process.env.TOTALS_TABLE)) })(event);
