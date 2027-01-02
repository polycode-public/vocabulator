// Stands in for aws, gh and cdk. The state is a JSON file, a write changes it, and each call goes in the log.
// It refuses a command that it does not know, so a new call of the program needs a line here.
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';

const { STAND_IN_STATE: file, STAND_IN_LOG: log } = process.env;
const [tool, ...args] = process.argv.slice(2);
const state = JSON.parse(readFileSync(file, 'utf8'));
const option = name => { const i = args.indexOf(`--${name}`); return i < 0 ? undefined : args[i + 1]; };
const json = name => JSON.parse(option(name));
const options = name => { const from = args.slice(args.indexOf(`--${name}`) + 1), end = from.findIndex(a => a.startsWith('--')); return end < 0 ? from : from.slice(0, end); };
const tags = () => options('tags').map(t => Object.fromEntries(t.split(',').map(p => p.split('='))));
const fail = text => { console.error(text); process.exit(254); };
const need = (value, error) => value ?? fail(`An error occurred (${error})`);
const role = () => need(state.roles[option('role-name')], 'NoSuchEntity');
const budget = () => need(state.budget, 'NotFoundException');

const READS = {
  'aws sts get-caller-identity': () => (state.account ? { Account: state.account } : fail('Error loading SSO Token: Token for polycode does not exist')),
  'aws iam get-open-id-connect-provider': () => need(state.provider, 'NoSuchEntity'),
  'aws cloudformation describe-stacks': () => {
    const status = state.bootstrap[option('region')];
    return status ? { Stacks: [{ StackStatus: status }] } : fail('An error occurred (ValidationError): Stack with id CDKToolkit does not exist');
  },
  'aws iam list-attached-role-policies': () => ({ AttachedPolicies: (role().attached ?? []).map(PolicyArn => ({ PolicyArn })) }),
  'aws iam list-role-policies': () => ({ PolicyNames: Object.keys(role().inline ?? {}) }),
  'aws iam get-role': () => ({ Role: { Tags: role().tags, AssumeRolePolicyDocument: role().trust } }),
  'aws iam get-role-policy': () => ({ PolicyDocument: need(role().inline?.[option('policy-name')], 'NoSuchEntity') }),
  'aws budgets describe-budget': () => ({ Budget: budget() }),
  // AWS leaves ThresholdType out when it is PERCENTAGE, and adds the state.
  'aws budgets describe-notifications-for-budget': () => ({ Notifications: budget() && state.notifications.map(({ Notification: { ThresholdType, ...n } }) => ({ ...n, NotificationState: 'OK', InAlarmCount: 0, ...(ThresholdType === 'PERCENTAGE' ? {} : { ThresholdType }) })) }),
  'aws budgets describe-subscribers-for-notification': () => ({ Subscribers: state.notifications[0].Subscribers }),
  'aws ce list-cost-allocation-tags': () => (state.costTag === 'refused' ? fail('An error occurred (AccessDeniedException)') : { CostAllocationTags: state.costTag ? [{ TagKey: 'project', Status: state.costTag }] : [] }),
  'gh api repos/polycode-public/vocabulator/actions/oidc/customization/sub': () => state.subject,
  'gh variable list': () => Object.entries(state.variables).map(([name, value]) => ({ name, value })),
};
const WRITES = {
  'aws iam create-open-id-connect-provider': () => { state.provider = { ClientIDList: options('client-id-list') }; },
  'aws iam create-role': () => { state.roles[option('role-name')] = { trust: json('assume-role-policy-document'), tags: tags(), inline: {} }; },
  'aws iam update-assume-role-policy': () => { role().trust = json('policy-document'); },
  'aws iam tag-role': () => { role().tags.push(...tags()); },
  'aws iam put-role-policy': () => { role().inline[option('policy-name')] = json('policy-document'); },
  'aws budgets create-budget': () => { state.budget = json('budget'); state.notifications = json('notifications-with-subscribers'); },
  'aws budgets update-budget': () => { state.budget = json('new-budget'); },
  'aws budgets create-notification': () => { state.notifications.push({ Notification: json('notification'), Subscribers: json('subscribers') }); },
  'aws budgets create-subscriber': () => { state.notifications[0].Subscribers.push(json('subscriber')); },
  'cdk bootstrap': () => {
    const region = args[1].split('/').at(-1);
    state.bootstrap[region] = 'CREATE_COMPLETE';
    state.roles[`cdk-hnb659fds-cfn-exec-role-${state.account}-${region}`] = { attached: [option('cloudformation-execution-policies')] };
  },
  'gh variable set': () => { state.variables[args[2]] = option('body'); },
};

const line = [tool, ...args].join(' ');
const find = table => Object.keys(table).find(name => line === name || line.startsWith(`${name} `));
const read = find(READS), write = find(WRITES);
appendFileSync(log, `${JSON.stringify({ kind: write ? 'write' : 'read', name: read ?? write ?? line, args })}\n`);
if (tool === 'aws' && option('profile') !== 'polycode-sandbox') fail('the wrong profile');
if (state.refuse && state.refuse === (read ?? write)) fail('An error occurred (AccessDenied)');
if (read) console.log(JSON.stringify(READS[read]()));
else if (write) { WRITES[write](); writeFileSync(file, JSON.stringify(state)); }
else fail(`the stand-in does not know: ${line}`);
