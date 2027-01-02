import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const program = fileURLToPath(new URL('../setup.sh', import.meta.url));
const standIn = fileURLToPath(new URL('./stand-in.mjs', import.meta.url));
// SETUP_BASH names another bash, such as a bash 3.2 on Linux.
const bash = process.env.SETUP_BASH ?? '/bin/bash';
const ACCOUNT = '687443513271', ROLE = 'vocabulator-deploy', ROLE_ARN = `arn:aws:iam::${ACCOUNT}:role/${ROLE}`, MAIL = 'person@example.com';
const document = name => JSON.parse(readFileSync(new URL(`../iam/${name}.json`, import.meta.url), 'utf8'));

const folder = mkdtempSync(join(tmpdir(), 'setup-'));
after(() => rmSync(folder, { recursive: true, force: true }));
const bin = join(folder, 'bin');
mkdirSync(bin);
for (const tool of ['aws', 'gh', 'cdk']) {
  writeFileSync(join(bin, tool), `#!/bin/sh\nexec "${process.execPath}" "${standIn}" ${tool} "$@"\n`);
  chmodSync(join(bin, tool), 0o755);
}

/** An account as the program expects to find it the first time. */
const fresh = () => ({
  account: ACCOUNT,
  provider: { ClientIDList: ['sts.amazonaws.com'] },
  bootstrap: { 'eu-west-2': 'UPDATE_COMPLETE' },
  roles: { [`cdk-hnb659fds-cfn-exec-role-${ACCOUNT}-eu-west-2`]: { attached: ['arn:aws:iam::aws:policy/AdministratorAccess'] } },
  notifications: [],
  subject: { use_default: true, sub_claim_prefix: 'repo:polycode-public/vocabulator' },
  variables: {},
});

let runs = 0;
function run(state, ...args) {
  const file = join(folder, `state-${++runs}.json`), log = join(folder, `log-${runs}`);
  writeFileSync(file, JSON.stringify(state));
  const result = spawnSync(bash, [program, ...(args.includes('--budget-mail') ? [] : ['--budget-mail', MAIL]), ...args], {
    encoding: 'utf8',
    env: { PATH: `${bin}:${dirname(process.execPath)}:/usr/bin:/bin`, HOME: folder, STAND_IN_STATE: file, STAND_IN_LOG: log, AWS_ACCESS_KEY_ID: 'another account' },
  });
  const calls = existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n').map(x => JSON.parse(x)) : [];
  return { code: result.status, out: result.stdout, err: result.stderr, state: JSON.parse(readFileSync(file, 'utf8')), calls, writes: calls.filter(c => c.kind === 'write').map(c => c.name) };
}
function stops(state, reason, ...args) {
  for (const dry of [[], ['--dry-run']]) {
    const r = run(state, ...args, ...dry);
    assert.equal(r.code, 1, r.out + r.err);
    assert.match(r.err, reason);
    assert.deepEqual(r.writes, []);
    assert.deepEqual(r.state, state);
  }
}
let finished;
/** The account after a first run. */
function done() {
  if (!finished) { const r = run(fresh()); assert.equal(r.code, 0, r.err); finished = r.state; }
  return structuredClone(finished);
}

const FIRST = ['cdk bootstrap', 'aws iam create-role', 'aws iam put-role-policy', 'aws budgets create-budget', 'gh variable set'];

test('a first run makes what is missing, and the variable is the last write', () => {
  const r = run(fresh());
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(r.writes, FIRST);
  assert.equal(r.state.variables.AWS_DEPLOY_ROLE_ARN, ROLE_ARN);
  assert.deepEqual(r.state.roles[ROLE].tags, [{ Key: 'project', Value: 'vocabulator' }, { Key: 'repository', Value: 'polycode-public/vocabulator' }]);
});

test('every read comes before the first write, except the look at the new bootstrap and at the cost tag', () => {
  const { calls } = run(fresh()), late = calls.slice(calls.findIndex(c => c.kind === 'write')).filter(c => c.kind === 'read').map(c => c.name);
  assert.deepEqual(late, ['aws iam list-attached-role-policies', 'aws iam list-role-policies', 'aws ce list-cost-allocation-tags']);
});

test('a dry run writes nothing and prints each write in full', () => {
  const state = fresh(), r = run(state, '--dry-run');
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(r.writes, []);
  assert.deepEqual(r.state, state);
  const printed = r.out.split('\n').filter(l => l.startsWith('would run: ')).map(l => l.slice(11));
  assert.deepEqual(printed.map(l => FIRST.find(name => l.startsWith(name))), FIRST);
  assert.ok(printed[1].includes(JSON.stringify(document('trust'))));
  assert.ok(printed[2].includes(JSON.stringify(document('policy'))));
  assert.ok(printed[3].includes(MAIL));
});

test('a printed write is the command that a person can run', () => {
  const printed = run(fresh(), '--dry-run').out.split('\n').filter(l => l.startsWith('would run: ')).map(l => l.slice(11));
  const real = run(fresh()).calls.filter(c => c.kind === 'write');
  printed.forEach((line, i) => {
    const words = spawnSync(bash, ['-c', `printf '%s\\0' ${line}`], { encoding: 'utf8' }).stdout.split('\0').slice(1, -1);
    assert.deepEqual(words, real[i].args);
  });
});

test('a real run prints the same writes as the dry run', () => {
  const lines = (r, start) => r.out.split('\n').filter(l => l.startsWith(start)).map(l => l.slice(start.length));
  assert.deepEqual(lines(run(fresh()), 'run: '), lines(run(fresh(), '--dry-run'), 'would run: '));
});

test('a second run changes nothing', () => {
  const state = done(), r = run(state);
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(r.writes, []);
  assert.deepEqual(r.state, state);
  assert.match(r.out, /Nothing was written/);
});

test('a wrong account stops', () => stops({ ...fresh(), account: '111111111111' }, /for the account 111111111111/));

test('nobody signed in stops, and the program prints the command to sign in', () => {
  stops({ ...fresh(), account: null }, /nobody is signed in/);
  assert.match(run({ ...fresh(), account: null }).out, /aws sso login --sso-session polycode/);
});

test('a role of another repository stops, and so does a role with no owner', () => {
  const withTags = tags => { const s = fresh(); s.roles[ROLE] = { trust: {}, tags, inline: {} }; return s; };
  stops(withTags([{ Key: 'repository', Value: 'polycode-public/other' }]), /belongs to polycode-public\/other/);
  stops(withTags([]), /belongs to nobody/);
});

test('a role that holds another policy stops', () => {
  const inline = done(); inline.roles[ROLE].inline.extra = {};
  stops(inline, /also has: extra/);
  const attached = done(); attached.roles[ROLE].attached = ['arn:aws:iam::aws:policy/AdministratorAccess'];
  stops(attached, /also has: arn:aws:iam::aws:policy\/AdministratorAccess/);
});

test('a read that is refused stops, and is never taken for "not there"', () => {
  for (const refuse of ['aws iam get-role', 'aws iam get-open-id-connect-provider', 'aws cloudformation describe-stacks', 'aws budgets describe-budget']) stops({ ...fresh(), refuse }, /this read failed/);
  stops({ ...fresh(), refuse: 'gh variable list' }, /cannot read the variables/);
});

test('a write that fails stops the program before the variable', () => {
  const r = run({ ...fresh(), refuse: 'aws iam put-role-policy' });
  assert.equal(r.code, 1);
  assert.equal(r.writes.at(-1), 'aws iam put-role-policy');
  assert.deepEqual(r.state.variables, {});
});

test('the OIDC provider is made when it is missing, and is never changed', () => {
  const r = run({ ...fresh(), provider: undefined });
  assert.equal(r.code, 0, r.err);
  assert.equal(r.writes[0], 'aws iam create-open-id-connect-provider');
  assert.deepEqual(r.state.provider.ClientIDList, ['sts.amazonaws.com']);
  stops({ ...fresh(), provider: { ClientIDList: ['another'] } }, /does not have the audience/);
});

test('the bootstrap of us-east-1 is made only when it is missing, and the policies of both execution roles are printed', () => {
  const first = run(fresh());
  assert.match(first.out, /us-east-1 has no CDK bootstrap/);
  for (const r of [first, run(first.state)]) for (const region of ['eu-west-2', 'us-east-1']) assert.match(r.out, new RegExp(`execution role of ${region} has: arn:aws:iam::aws:policy/AdministratorAccess`));
  stops({ ...fresh(), bootstrap: {} }, /eu-west-2 has no CDK bootstrap/);
  stops({ ...fresh(), bootstrap: { 'eu-west-2': 'UPDATE_COMPLETE', 'us-east-1': 'ROLLBACK_COMPLETE' } }, /ROLLBACK_COMPLETE/);
});

test('the trust is main of our repository with the audience of AWS, and nothing else', () => {
  assert.deepEqual(done().roles[ROLE].trust, {
    Version: '2012-10-17',
    Statement: [{
      Sid: 'MainOfVocabulator',
      Effect: 'Allow',
      Principal: { Federated: `arn:aws:iam::${ACCOUNT}:oidc-provider/token.actions.githubusercontent.com` },
      Action: 'sts:AssumeRoleWithWebIdentity',
      Condition: { StringEquals: {
        'token.actions.githubusercontent.com:aud': 'sts.amazonaws.com',
        'token.actions.githubusercontent.com:sub': 'repo:polycode-public/vocabulator:ref:refs/heads/main',
      } },
    }],
  });
});

test('the policy is the deploy, the publishing, the outputs and two reads, and it deletes nothing', () => {
  const policy = done().roles[ROLE].inline[ROLE], bucket = `arn:aws:s3:::vocabulator-site-${ACCOUNT}`;
  const bootstrap = region => ['deploy', 'file-publishing', 'lookup'].map(r => `arn:aws:iam::${ACCOUNT}:role/cdk-hnb659fds-${r}-role-${ACCOUNT}-${region}`);
  assert.deepEqual(policy.Statement.map(({ Sid, ...s }) => s), [
    { Effect: 'Allow', Action: 'sts:AssumeRole', Resource: [...bootstrap('eu-west-2'), ...bootstrap('us-east-1')] },
    { Effect: 'Allow', Action: ['s3:ListBucket', 's3:ListBucketVersions'], Resource: bucket },
    { Effect: 'Allow', Action: ['s3:GetObject', 's3:GetObjectVersion', 's3:PutObject'], Resource: `${bucket}/*` },
    { Effect: 'Allow', Action: ['cloudfront:CreateInvalidation', 'cloudfront:GetInvalidation'], Resource: `arn:aws:cloudfront::${ACCOUNT}:distribution/*`, Condition: { StringEquals: { 'aws:ResourceTag/project': 'vocabulator' } } },
    { Effect: 'Allow', Action: 'cloudformation:DescribeStacks', Resource: ['eu-west-2', 'us-east-1'].map(r => `arn:aws:cloudformation:${r}:${ACCOUNT}:stack/vocabulator-*/*`) },
    { Effect: 'Allow', Action: 'cloudwatch:DescribeAlarms', Resource: ['eu-west-2', 'us-east-1'].map(r => `arn:aws:cloudwatch:${r}:${ACCOUNT}:alarm:vocabulator-*`) },
    { Effect: 'Allow', Action: 'dynamodb:Scan', Resource: `arn:aws:dynamodb:eu-west-2:${ACCOUNT}:table/vocabulator-reports` },
  ]);
  assert.doesNotMatch(JSON.stringify(policy), /Delete|"\*"|s3:\*/);
});

test('a policy that is wider than the file is put back, for each of the two reads', () => {
  const wider = {
    'every alarm': s => { s.ReadTheAlarms.Resource = '*'; }, 'a change of an alarm': s => { s.ReadTheAlarms.Action = ['cloudwatch:DescribeAlarms', 'cloudwatch:DisableAlarmActions']; },
    'every table': s => { s.ReadTheReports.Resource = s.ReadTheReports.Resource.replace('vocabulator-reports', '*'); }, 'a write to the reports': s => { s.ReadTheReports.Action = 'dynamodb:*'; },
  };
  for (const [name, edit] of Object.entries(wider)) {
    const right = done(), wrong = structuredClone(right);
    edit(Object.fromEntries(wrong.roles[ROLE].inline[ROLE].Statement.map(s => [s.Sid, s])));
    const r = run(wrong);
    assert.deepEqual(r.writes, ['aws iam put-role-policy'], name);
    assert.deepEqual(r.state, right, name);
  }
});

test('a trust, a policy or a tag that is not right is put right, and nothing else is written', () => {
  const change = (edit, write) => {
    const right = done(), wrong = structuredClone(right);
    edit(wrong.roles[ROLE]);
    const r = run(wrong);
    assert.deepEqual(r.writes, [write]);
    assert.deepEqual(r.state, right);
  };
  change(role => { role.trust.Statement[0].Condition.StringEquals['token.actions.githubusercontent.com:sub'] = 'repo:polycode-public/*'; }, 'aws iam update-assume-role-policy');
  change(role => { role.inline[ROLE].Statement[2].Action.push('s3:DeleteObject'); }, 'aws iam put-role-policy');
  const untagged = done();
  untagged.roles[ROLE].tags = untagged.roles[ROLE].tags.filter(t => t.Key !== 'project');
  assert.deepEqual(run(untagged).writes, ['aws iam tag-role']);
});

test('a policy that AWS gives back in another order is right', () => {
  const state = done(), policy = state.roles[ROLE].inline[ROLE];
  policy.Statement.reverse();
  policy.Statement.forEach(s => { if (Array.isArray(s.Action)) s.Action.reverse(); else s.Action = [s.Action]; });
  assert.deepEqual(run(state).writes, []);
});

test('the immutable subject of GitHub stops until a person accepts it, and then the trust holds that subject alone', () => {
  const state = { ...fresh(), subject: { use_default: true, use_immutable_subject: true, sub_claim_prefix: 'repo:polycode-public@12/vocabulator@34' } };
  stops(state, /add --immutable-subject/);
  const r = run(state, '--immutable-subject');
  assert.equal(r.code, 0, r.err);
  const expected = document('trust');
  expected.Statement[0].Condition.StringEquals['token.actions.githubusercontent.com:sub'] = 'repo:polycode-public@12/vocabulator@34:ref:refs/heads/main';
  assert.deepEqual(r.state.roles[ROLE].trust, expected);
  assert.deepEqual(run(r.state, '--immutable-subject').writes, []);
  stops(fresh(), /Leave out --immutable-subject/, '--immutable-subject');
});

test('a subject of another form stops', () => {
  for (const sub_claim_prefix of ['repo:another@1/vocabulator@2', 'repo:polycode-public@*/vocabulator@*']) stops({ ...fresh(), subject: { use_default: true, sub_claim_prefix } }, /does not know that form/, '--immutable-subject');
  stops({ ...fresh(), subject: { use_default: false, include_claim_keys: ['actor'] } }, /its own form/);
});

test('the budget is 10 USD a month for the tag, with a mail at 80%', () => {
  const { budget, notifications } = done();
  assert.deepEqual([budget.BudgetLimit, budget.TimeUnit, budget.CostFilters], [{ Amount: '10', Unit: 'USD' }, 'MONTHLY', { TagKeyValue: ['user:project$vocabulator'] }]);
  assert.deepEqual(notifications, [{
    Notification: { NotificationType: 'ACTUAL', ComparisonOperator: 'GREATER_THAN', Threshold: 80, ThresholdType: 'PERCENTAGE' },
    Subscribers: [{ SubscriptionType: 'EMAIL', Address: MAIL }],
  }]);
});

test('a budget that is not right is put right in its part alone', () => {
  const limit = done(); limit.budget.BudgetLimit.Amount = '100.0';
  assert.deepEqual(run(limit).writes, ['aws budgets update-budget']);
  const same = done(); same.budget.BudgetLimit.Amount = '10.0';
  assert.deepEqual(run(same).writes, []);
  const dollars = done(); dollars.notifications[0].Notification.ThresholdType = 'ABSOLUTE_VALUE';
  assert.deepEqual(run(dollars).writes, ['aws budgets create-notification']);
  const silent = done(); silent.notifications = [];
  assert.deepEqual(run(silent).writes, ['aws budgets create-notification']);
  assert.deepEqual(run(done(), '--budget-mail', 'other@example.com').writes, ['aws budgets create-subscriber']);
});

test('the step for the cost allocation tag is printed until the tag is active', () => {
  for (const costTag of [undefined, 'Inactive', 'refused']) assert.match(run({ ...fresh(), costTag }).out, /update-cost-allocation-tags-status/);
  assert.doesNotMatch(run({ ...fresh(), costTag: 'Active' }).out, /update-cost-allocation-tags-status/);
});

test('a missing or a broken mail address stops, and no file holds an address', () => {
  for (const args of [[], ['--budget-mail'], ['--budget-mail', 'a"b@example.com'], ['--other']]) {
    const r = spawnSync(bash, [program, ...args], { encoding: 'utf8', env: { PATH: `${bin}:/usr/bin:/bin` } });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /Stopped/);
  }
  for (const file of ['setup.sh', 'iam/budget.json', 'iam/policy.json', 'iam/trust.json']) assert.doesNotMatch(readFileSync(new URL(`../${file}`, import.meta.url), 'utf8'), /[\w.]+@[\w-]+\.[a-z]{2,}/);
});
