import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { runInNewContext } from 'node:vm';
import { ALARMS } from '../lib/alarms.mjs';
import { COUNT_FILES, REPORT_FILES, STATS_FILES } from '../lib/signal-code.mjs';
import { build } from '../lib/stacks.mjs';
import { answerFor, keptTooLong, logs, missingTags, publicBuckets, reportsKept, shownSecrets, widePolicies, wideRights, wildcardPrincipals } from './checks.mjs';

const assembly = build().synth();
const templates = Object.fromEntries(assembly.stacks.map(s => [s.stackName, s.template]));
const site = templates['vocabulator-site'], signal = templates['vocabulator-signal'];
const only = (template, type) => { const found = Object.values(template.Resources).filter(r => r.Type === type); assert.equal(found.length, 1, type); return found[0]; };
// `name` is what the resource is called in AWS: the one property of its kind.
const named = (template, type, name) => { const found = Object.values(template.Resources).filter(r => r.Type === type && Object.values(r.Properties).includes(name)); assert.equal(found.length, 1, `${type} ${name}`); return found[0].Properties; };
const functionOf = name => named(signal, 'AWS::Lambda::Function', name), bundleOf = name => join(assembly.directory, `asset.${functionOf(name).Code.S3Key.replace('.zip', '')}`);
const code = Object.fromEntries(['vocabulator-count', 'vocabulator-report', 'vocabulator-stats'].map(name => { const bundle = bundleOf(name); return [name, Object.fromEntries(readdirSync(bundle, { recursive: true, withFileTypes: true }).filter(f => f.isFile())
  .map(f => join(f.parentPath, f.name)).map(f => [f.slice(bundle.length + 1), readFileSync(f, 'utf8')]))]; }));
const config = only(site, 'AWS::CloudFront::Distribution').Properties.DistributionConfig;

test('the runbook names each thing that a revert of the stacks would leave behind with its name', () => {
  const back = readFileSync(new URL('../../RUNBOOK.md', import.meta.url), 'utf8').match(/^## Go back to an earlier release$([\s\S]*?)^## /m)[1], kept = Object.values(signal.Resources).filter(r => /^Retain/.test(r.DeletionPolicy ?? '')).map(r => r.Properties.TableName ?? r.Properties.Name);
  assert.equal(kept.length, 3); for (const name of kept) assert.ok(back.includes(`\`${name}\``), name);
});

/** The faults of a check on a copy of the templates, after one change. */
function seeded(check, change) {
  const copy = structuredClone(templates), files = structuredClone(code), s = copy['vocabulator-site'], g = copy['vocabulator-signal'];
  change({
    site: s, all: copy, bucket: only(s, 'AWS::S3::Bucket').Properties, distribution: only(s, 'AWS::CloudFront::Distribution').Properties,
    policy: only(s, 'AWS::S3::BucketPolicy').Properties.PolicyDocument, zone: only(copy['vocabulator-zone'], 'AWS::Route53::HostedZone').Properties,
    answer: path => answerFor(s, path), files: files['vocabulator-count'], reportFiles: files['vocabulator-report'], statsFiles: files['vocabulator-stats'], signal: g, secret: only(g, 'AWS::SecretsManager::Secret').Properties,
    count: named(g, 'AWS::Lambda::Function', 'vocabulator-count'), report: named(g, 'AWS::Lambda::Function', 'vocabulator-report'), group: named(g, 'AWS::Logs::LogGroup', '/aws/lambda/vocabulator-count'),
    reports: named(g, 'AWS::DynamoDB::Table', 'vocabulator-reports'), rights: name => g.Resources[named(g, 'AWS::Lambda::Function', name).Role['Fn::GetAtt'][0]].Properties.Policies[0].PolicyDocument.Statement,
    stage: only(g, 'AWS::ApiGatewayV2::Stage').Properties,
  });
  return check(copy, files);
}
function refuses(check, faults) {
  assert.deepEqual(check(templates, code), []);
  for (const [name, change] of Object.entries(faults)) assert.notDeepEqual(seeded(check, change), [], `the check missed: ${name}`);
}

test('the stacks have their names, their account and their regions', () => {
  assert.deepEqual(assembly.stacks.map(s => [s.stackName, s.environment.account, s.environment.region]).sort(), [
    ['vocabulator-certificate', '687443513271', 'us-east-1'],
    ['vocabulator-signal', '687443513271', 'eu-west-2'],
    ['vocabulator-site', '687443513271', 'eu-west-2'],
    ['vocabulator-zone', '687443513271', 'eu-west-2'],
  ]);
});

test('the stacks give the outputs that the other programs read', () => {
  const outputs = name => Object.keys(templates[name].Outputs).sort();
  assert.deepEqual(outputs('vocabulator-zone'), ['HostedZoneId', 'NameServers']);
  assert.deepEqual(outputs('vocabulator-certificate'), ['CertificateArn']);
  assert.deepEqual(outputs('vocabulator-signal'), ['ApiHost']);
  assert.deepEqual(outputs('vocabulator-site'), ['DistributionId', 'SiteBucket', 'SiteUrl']);
  assert.equal(templates['vocabulator-zone'].Outputs.NameServers.Value['Fn::Join'][0], ',');
  assert.equal(site.Outputs.SiteUrl.Value, 'https://vocabulator.polycode.co.uk');
});

test('a reference to another stack names an output that the stack has, in the region that it is in', () => {
  const regions = Object.fromEntries(assembly.stacks.map(s => [s.stackName, s.environment.region]));
  const found = [];
  JSON.stringify(templates, (key, value) => { if (key === 'Fn::GetStackOutput') found.push(value); return value; });
  assert.ok(found.length >= 4);
  for (const { StackName, OutputName, Region } of found) {
    assert.ok(templates[StackName].Outputs[OutputName], `${StackName} ${OutputName}`);
    assert.equal(Region, regions[StackName]);
  }
});

test('a synth makes no lookup', () => assert.deepEqual(assembly.manifest.missing ?? [], []));

test('the zone, the bucket, the two tables and the stats key stay when their stack goes, and a first create that fails leaves none of them', () => {
  const tables = Object.values(signal.Resources).filter(r => r.Type === 'AWS::DynamoDB::Table');
  assert.equal(tables.length, 2);
  for (const kept of [only(templates['vocabulator-zone'], 'AWS::Route53::HostedZone'), only(site, 'AWS::S3::Bucket'), only(signal, 'AWS::SecretsManager::Secret'), ...tables]) {
    assert.equal(kept.DeletionPolicy, 'RetainExceptOnCreate');
    assert.equal(kept.UpdateReplacePolicy, 'Retain');
  }
});

test('the certificate is for the address and is validated in the zone', () => {
  const p = only(templates['vocabulator-certificate'], 'AWS::CertificateManager::Certificate').Properties;
  assert.equal(p.DomainName, 'vocabulator.polycode.co.uk');
  assert.equal(p.ValidationMethod, 'DNS');
  assert.equal(p.DomainValidationOptions[0].HostedZoneId['Fn::GetStackOutput'].StackName, 'vocabulator-zone');
});

test('the bucket has its name, keeps versions and requires TLS', () => {
  const p = only(site, 'AWS::S3::Bucket').Properties;
  assert.equal(p.BucketName, 'vocabulator-site-687443513271');
  assert.equal(p.VersioningConfiguration.Status, 'Enabled');
  const deny = only(site, 'AWS::S3::BucketPolicy').Properties.PolicyDocument.Statement.find(s => s.Effect === 'Deny');
  assert.deepEqual([deny.Action, deny.Condition], ['s3:*', { Bool: { 'aws:SecureTransport': 'false' } }]);
});

test('only our own distribution can read the bucket, and it can write nothing', () => {
  const allow = only(site, 'AWS::S3::BucketPolicy').Properties.PolicyDocument.Statement.filter(s => s.Effect === 'Allow');
  assert.equal(allow.length, 1);
  assert.deepEqual(allow[0].Principal, { Service: 'cloudfront.amazonaws.com' });
  assert.deepEqual([allow[0].Action].flat().sort(), ['s3:GetObject', 's3:ListBucket']);
  assert.match(JSON.stringify(allow[0].Condition.StringEquals['AWS:SourceArn']), /:distribution\//);
  for (const origin of config.Origins.filter(o => o.S3OriginConfig)) assert.ok(origin.OriginAccessControlId);
});

test('the distribution serves the address with HTTP/2 and 3, IPv6, compression and TLS 1.2 or later', () => {
  assert.deepEqual(config.Aliases, ['vocabulator.polycode.co.uk']);
  assert.equal(config.HttpVersion, 'http2and3');
  assert.equal(config.IPV6Enabled, true);
  assert.equal(config.DefaultRootObject, 'index.html');
  assert.match(config.ViewerCertificate.MinimumProtocolVersion, /^TLSv1\.2_/);
  for (const path of ['index.html', 'packs/x.jsonld']) {
    const { behaviour, cache } = answerFor(site, path);
    assert.equal(behaviour.Compress, true);
    assert.equal(behaviour.ViewerProtocolPolicy, 'redirect-to-https');
    // CloudFront compresses nothing for a policy whose longest time is zero.
    assert.ok(cache.MaxTTL > 0);
    assert.ok(cache.ParametersInCacheKeyAndForwardedToOrigin.EnableAcceptEncodingBrotli);
    assert.ok(cache.ParametersInCacheKeyAndForwardedToOrigin.EnableAcceptEncodingGzip);
  }
});

test('the address has an A and an AAAA record for the distribution', () => {
  const records = Object.values(site.Resources).filter(r => r.Type === 'AWS::Route53::RecordSet').map(r => r.Properties);
  assert.deepEqual(records.map(r => r.Type).sort(), ['A', 'AAAA']);
  for (const r of records) { assert.equal(r.Name, 'vocabulator.polycode.co.uk.'); assert.ok(r.AliasTarget); }
});

test('a missing file answers 404 with its own page, and CloudFront does not keep that answer', () => {
  assert.deepEqual(config.CustomErrorResponses, [{ ErrorCode: 404, ResponseCode: 404, ResponsePagePath: '/404.html', ErrorCachingMinTTL: 0 }]);
});

test('a browser keeps a pack and a large file for a year, and never keeps a missing one', () => {
  for (const path of ['packs/x.0123456789.jsonld', 'large/speech/x.0123456789.onnx.gz']) {
    const { behaviour, custom } = answerFor(site, path);
    assert.deepEqual([custom['cache-control'].Value, custom['cache-control'].Override], ['no-cache', false]);
    assert.deepEqual(behaviour.FunctionAssociations.map(f => f.EventType), ['viewer-response']);
  }
  const context = {};
  runInNewContext(readFileSync(new URL('../lib/keep-pack.js', import.meta.url), 'utf8'), context);
  const response = context.handler({ response: { statusCode: 200, headers: { etag: { value: 'x' } } } });
  assert.equal(response.headers['cache-control'].value, 'public, max-age=31536000, immutable');
  assert.equal(response.headers.etag.value, 'x');
});

test('each answer carries the security headers', () => {
  for (const path of ['index.html', 'packs/x.jsonld', 'large/x.wasm.gz']) {
    const { security, custom } = answerFor(site, path);
    assert.equal(security.StrictTransportSecurity.AccessControlMaxAgeSec, 31536000);
    assert.equal(security.ContentTypeOptions.Override, true);
    assert.equal(security.ReferrerPolicy.ReferrerPolicy, 'strict-origin-when-cross-origin');
    assert.equal(custom['permissions-policy'].Value, 'microphone=(self)');
    assert.equal(custom['x-robots-tag'].Value, 'noindex');
    assert.equal(security.ContentSecurityPolicy.ContentSecurityPolicy, [
      "default-src 'none'", "script-src 'self' 'wasm-unsafe-eval' https://www.youtube.com", "style-src 'self' 'unsafe-inline'",
      "font-src 'self'", "img-src 'self' data: blob: https://i.ytimg.com", "connect-src 'self'",
      'frame-src https://www.youtube-nocookie.com', "media-src 'self' blob:", "manifest-src 'self'", "worker-src 'self'", "base-uri 'none'",
      "form-action 'none'", "frame-ancestors 'none'",
    ].join('; '));
  }
});

test('each function is small, runs a few times at once at most, and gets the names of its tables alone', () => {
  for (const [name, runs, environment] of [['vocabulator-count', 5, ['TOTALS_TABLE']], ['vocabulator-report', 2, ['REPORTS_TABLE', 'TOTALS_TABLE']], ['vocabulator-stats', 1, ['STATS_KEY_NAME', 'TOTALS_TABLE']]]) {
    const { Runtime, Architectures, MemorySize, Timeout, ReservedConcurrentExecutions, Environment } = functionOf(name);
    assert.deepEqual({ Runtime, Architectures, MemorySize, Timeout, ReservedConcurrentExecutions }, { Runtime: 'nodejs24.x', Architectures: ['arm64'], MemorySize: 256, Timeout: 10, ReservedConcurrentExecutions: runs });
    assert.deepEqual(Object.keys(Environment.Variables), environment);
  }
});

test('each function has the one right that it needs on each table and on the key, and a wider right is refused', () => refuses(wideRights, {
  'a read': ({ rights }) => { rights('vocabulator-report')[0].Action = ['dynamodb:UpdateItem', 'dynamodb:GetItem']; },
  'every action on the table': ({ rights }) => { rights('vocabulator-report')[0].Action = 'dynamodb:*'; },
  'every table': ({ rights }) => { rights('vocabulator-count')[0].Resource = '*'; },
  'every total for the second function': ({ rights }) => { delete rights('vocabulator-report')[1].Condition; },
  'the reports for the first function': ({ rights }) => { rights('vocabulator-count').push(rights('vocabulator-report')[0]); },
  'the log of the other function': ({ rights }) => { rights('vocabulator-count').at(-1).Resource = rights('vocabulator-report').at(-1).Resource; },
  'a right to read its log': ({ rights }) => { rights('vocabulator-report').at(-1).Action.push('logs:GetLogEvents'); },
  'a write for the stats': ({ rights }) => { rights('vocabulator-stats')[0].Action = ['dynamodb:Scan', 'dynamodb:UpdateItem']; },
  'the reports for the stats': ({ rights }) => { rights('vocabulator-stats')[0].Resource = rights('vocabulator-report')[0].Resource; },
  'every secret': ({ rights }) => { rights('vocabulator-stats')[1].Resource = '*'; },
  'a right to replace the key': ({ rights }) => { rights('vocabulator-stats')[1].Action = 'secretsmanager:*'; },
  'the key for another function': ({ rights }) => { rights('vocabulator-count').push(rights('vocabulator-stats')[1]); },
  'one role for both': ({ count, report }) => { report.Role = count.Role; },
  'a managed policy': ({ signal, report }) => { signal.Resources[report.Role['Fn::GetAtt'][0]].Properties.ManagedPolicyArns = ['arn:aws:iam::aws:policy/AdministratorAccess']; },
  'a policy beside the role': ({ signal }) => { signal.Resources.X = { Type: 'AWS::IAM::Policy', Properties: {} }; },
}));

test('the value of the stats key is nowhere in a template', () => {
  const p = only(signal, 'AWS::SecretsManager::Secret').Properties;
  assert.deepEqual([p.Name, p.GenerateSecretString], ['vocabulator/stats-key', { PasswordLength: 48, ExcludePunctuation: true }]);
  refuses(shownSecrets, {
    'a value in the template': ({ secret }) => { secret.SecretString = 'x'; },
    'a short value': ({ secret }) => { secret.GenerateSecretString.PasswordLength = 8; },
    'a template that reads it': ({ report }) => { report.Environment.Variables.X = '{{resolve:secretsmanager:vocabulator/stats-key}}'; },
    'an output': ({ signal }) => { signal.Outputs.Key = { Value: { Ref: Object.keys(signal.Resources).find(k => signal.Resources[k].Type === 'AWS::SecretsManager::Secret') } }; },
  });
});

test('each function has its three alarms, the API and the certificate have one, none sends anything, and no data is no alarm', () => {
  const alarms = stack => Object.values(templates[stack].Resources).filter(r => r.Type === 'AWS::CloudWatch::Alarm').map(r => r.Properties), home = alarms('vocabulator-signal'), [expiry, ...more] = alarms('vocabulator-certificate');
  assert.deepEqual([home.map(a => a.AlarmName).sort(), [expiry.AlarmName], more], [ALARMS['eu-west-2'].toSorted(), ALARMS['us-east-1'], []]);
  for (const a of [...home, expiry]) { assert.equal(a.TreatMissingData, 'notBreaching'); assert.deepEqual([a.AlarmActions, a.OKActions, a.InsufficientDataActions], [undefined, undefined, undefined]); }
  for (const name of Object.keys(code)) for (const [what, metric] of [['errors', 'Errors'], ['throttles', 'Throttles'], ['calls', 'Invocations']]) {
    const a = home.find(x => x.AlarmName === `${name}-${what}`);
    assert.deepEqual([a.Namespace, a.MetricName, a.Statistic, a.Period, a.DatapointsToAlarm], ['AWS/Lambda', metric, 'Sum', 3600, 1]);
    assert.equal(signal.Resources[a.Dimensions[0].Value.Ref].Properties.FunctionName, name);
    // CloudWatch takes at most seven days, and the daily check must see an hour that is a day old.
    assert.ok(a.EvaluationPeriods > 24 && a.EvaluationPeriods * a.Period <= 7 * 86400);
  }
  const faults = home.find(a => a.AlarmName === 'vocabulator-signal-faults');
  assert.deepEqual([faults.Namespace, faults.MetricName, faults.Threshold, faults.Dimensions[0].Name], ['AWS/ApiGateway', '5xx', 1, 'ApiId']);
  assert.deepEqual([expiry.Namespace, expiry.MetricName, expiry.Statistic, expiry.ComparisonOperator, expiry.Threshold], ['AWS/CertificateManager', 'DaysToExpiry', 'Minimum', 'LessThanThreshold', 30]);
});

test('a flood at the throttle starts the alarm on calls of each function within an hour', () => {
  const stage = only(signal, 'AWS::ApiGatewayV2::Stage').Properties, rate = route => (stage.RouteSettings[route] ?? stage.DefaultRouteSettings).ThrottlingRateLimit * 3600, limit = name => named(signal, 'AWS::CloudWatch::Alarm', `${name}-calls`).Threshold;
  for (const [name, route] of [['vocabulator-count', 'POST /signal/count'], ['vocabulator-report', 'POST /signal/report'], ['vocabulator-report', 'POST /signal/request'], ['vocabulator-stats', 'GET /signal/stats']]) assert.ok(limit(name) <= rate(route) * .75, name);
});

test('a table of reports that keeps them for longer than 90 days is refused', () => refuses(reportsKept, {
  'no time to live': ({ reports }) => { delete reports.TimeToLiveSpecification; },
  'a time to live that is off': ({ reports }) => { reports.TimeToLiveSpecification.Enabled = false; },
  'a time to live on another field': ({ reports }) => { reports.TimeToLiveSpecification.AttributeName = 'ttl'; },
  'a backup in time': ({ reports }) => { reports.PointInTimeRecoverySpecification = { PointInTimeRecoveryEnabled: true }; },
  'a stream': ({ reports }) => { reports.StreamSpecification = { StreamViewType: 'NEW_IMAGE' }; },
}));

test('the totals are one on-demand table that can go back in time', () => {
  const p = named(signal, 'AWS::DynamoDB::Table', 'vocabulator-totals');
  assert.deepEqual([p.TableName, p.BillingMode, p.KeySchema, p.PointInTimeRecoverySpecification], ['vocabulator-totals', 'PAY_PER_REQUEST', [{ AttributeName: 'pk', KeyType: 'HASH' }], { PointInTimeRecoveryEnabled: true }]);
});

test('the reports are one on-demand table, by id', () => {
  const p = named(signal, 'AWS::DynamoDB::Table', 'vocabulator-reports');
  assert.deepEqual([p.BillingMode, p.KeySchema], ['PAY_PER_REQUEST', [{ AttributeName: 'id', KeyType: 'HASH' }]]);
});

test('the API has four routes, and each has its throttle', () => {
  const of = type => Object.entries(signal.Resources).filter(([, r]) => r.Type === type), routes = of('AWS::ApiGatewayV2::Route'), stage = only(signal, 'AWS::ApiGatewayV2::Stage');
  assert.deepEqual(routes.map(([, r]) => r.Properties.RouteKey).sort(), ['GET /signal/stats', 'POST /signal/count', 'POST /signal/report', 'POST /signal/request']);
  assert.deepEqual(stage.Properties.DefaultRouteSettings, { ThrottlingRateLimit: 2, ThrottlingBurstLimit: 20 });
  const slow = { ThrottlingRateLimit: 2, ThrottlingBurstLimit: 10 }, slower = { ThrottlingRateLimit: 1, ThrottlingBurstLimit: 10 };
  assert.deepEqual(stage.Properties.RouteSettings, { 'POST /signal/report': slower, 'POST /signal/request': slow, 'GET /signal/stats': { ThrottlingRateLimit: 1, ThrottlingBurstLimit: 5 } });
  // AWS refuses a stage that names a route before the route is there.
  for (const [id, r] of routes) if (stage.Properties.RouteSettings[r.Properties.RouteKey]) assert.ok(stage.DependsOn.includes(id), id);
  // Each route reaches its own function.
  const reached = route => { const integration = route.Properties.Target['Fn::Join'][1][1].Ref; return signal.Resources[signal.Resources[integration].Properties.IntegrationUri['Fn::GetAtt'][0]].Properties.FunctionName; };
  assert.deepEqual(routes.map(([, r]) => [r.Properties.RouteKey, reached(r)]).sort(), [['GET /signal/stats', 'vocabulator-stats'], ['POST /signal/count', 'vocabulator-count'], ['POST /signal/report', 'vocabulator-report'], ['POST /signal/request', 'vocabulator-report']]);
});

test('CloudFront sends /signal/* to the API with POST, keeps nothing and passes on no cookie, query string or viewer header', () => {
  const { behaviour } = answerFor(site, 'signal/count'), origin = config.Origins.find(o => o.Id === behaviour.TargetOriginId);
  assert.equal(origin.DomainName['Fn::GetStackOutput'].StackName, 'vocabulator-signal');
  assert.equal(origin.CustomOriginConfig.OriginProtocolPolicy, 'https-only');
  assert.ok(behaviour.AllowedMethods.includes('POST'));
  assert.equal(behaviour.CachePolicyId, '4135ea2d-6df8-44a3-9df3-4b5a84be39ad'); // the managed policy CachingDisabled
  assert.equal(behaviour.OriginRequestPolicyId, undefined);
  assert.equal(behaviour.ForwardedValues, undefined);
  for (const path of ['index.html', 'packs/x.jsonld']) assert.equal(answerFor(site, path).behaviour.AllowedMethods, undefined);
});

test('CloudFront passes the header with the stats key to /signal/stats alone, and nothing else of the caller', () => {
  const { behaviour } = answerFor(site, 'signal/stats'), policy = site.Resources[behaviour.OriginRequestPolicyId.Ref].Properties.OriginRequestPolicyConfig;
  assert.deepEqual(policy.HeadersConfig, { HeaderBehavior: 'whitelist', Headers: ['x-stats-key'] });
  assert.deepEqual([policy.CookiesConfig.CookieBehavior, policy.QueryStringsConfig.QueryStringBehavior], ['none', 'none']);
  assert.equal(behaviour.CachePolicyId, '4135ea2d-6df8-44a3-9df3-4b5a84be39ad');
  assert.deepEqual([behaviour.ViewerProtocolPolicy, behaviour.AllowedMethods], ['https-only', ['GET', 'HEAD']]);
  for (const path of ['signal/count', 'signal/report', 'signal/request', 'stats.html']) assert.equal(answerFor(site, path).behaviour.OriginRequestPolicyId, undefined, path);
});

test('deploy:site deploys the certificate, then the function, then the site', () => {
  const { scripts } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')), names = scripts['deploy:site'].match(/vocabulator-\w+/g);
  assert.deepEqual(names, ['vocabulator-certificate', 'vocabulator-signal', 'vocabulator-site']);
  // The cdk follows the dependencies, whatever the order of the names.
  const needs = name => assembly.getStackByName(name).dependencies.map(d => d.id);
  assert.ok(needs('vocabulator-signal').includes('vocabulator-certificate'));
  assert.ok(needs('vocabulator-site').includes('vocabulator-signal'));
});

/** How each function is tried with its bundle alone: in an empty folder, with pretended AWS packages that put each call in `sent`. */
const ALONE = {
  'vocabulator-count': {
    does: 'it adds a visit to the table, and tries again when two visits meet', files: COUNT_FILES, environment: { TOTALS_TABLE: 'a-table' },
    packages: { 'client-dynamodb': `export class DynamoDBClient { async send(c) { globalThis.sent.push(c.input); if (globalThis.sent.length === 1) throw Object.assign(new Error('x'), { name: 'TransactionCanceledException' }); } }
export class TransactWriteItemsCommand { constructor(input) { this.input = input; } }` },
    async use(handler, sent) {
      const d = new Date().toISOString().slice(0, 10), post = body => handler({ rawPath: '/signal/count', requestContext: { http: { method: 'POST' } }, body });
      assert.equal((await post(JSON.stringify({ d, visit: { new: false, week: false, month: true, course: 'en-nl' }, n: { lesson: 2 } }))).statusCode, 204);
      assert.equal(sent.length, 2); // the first was refused, and the second is the same
      assert.deepEqual(sent[1], sent[0]);
      assert.deepEqual(sent[1].TransactItems.map(i => i.Update), [
        { TableName: 'a-table', Key: { pk: { S: `D#${d}` } }, UpdateExpression: 'ADD #k0 :n0, #k1 :n1, #k2 :n2', ExpressionAttributeNames: { '#k0': 'visitors', '#k1': 'course:en-nl', '#k2': 'lesson' }, ExpressionAttributeValues: { ':n0': { N: '1' }, ':n1': { N: '1' }, ':n2': { N: '2' } } },
        { TableName: 'a-table', Key: { pk: { S: `M#${d.slice(0, 7)}` } }, UpdateExpression: 'ADD #k0 :n0', ExpressionAttributeNames: { '#k0': 'visitors' }, ExpressionAttributeValues: { ':n0': { N: '1' } } },
      ]);
      assert.equal((await post('{')).statusCode, 400);
      assert.equal(sent.length, 2);
    },
  },
  'vocabulator-report': {
    does: 'it stores a report with its last day, and counts a request', files: REPORT_FILES, environment: { TOTALS_TABLE: 'the-totals', REPORTS_TABLE: 'the-reports' },
    packages: { 'client-dynamodb': `export class DynamoDBClient { async send(c) { globalThis.sent.push(c.input); } }
export class TransactWriteItemsCommand { constructor(input) { this.input = input; } }
export class UpdateItemCommand { constructor(input) { this.input = input; } }` },
    async use(handler, sent) {
      const day = new Date().toISOString().slice(0, 10), post = (rawPath, body) => handler({ rawPath, requestContext: { http: { method: 'POST' } }, body: JSON.stringify(body) });
      assert.equal((await post('/signal/report', { id: 'AAAAAAAAAAAAAAAA', item: 'en-GB-nl-NL/market-s1-read/1', answer: 'x', reason: 'other' })).statusCode, 204);
      const [count, question, answer, report] = sent[0].TransactItems.map(i => i.Update), expires = { N: String(Date.parse(day) / 1000 + 90 * 86400) };
      assert.deepEqual([count.TableName, count.Key, report.TableName, report.Key], ['the-reports', { id: { S: `day#${day}` } }, 'the-reports', { id: { S: 'AAAAAAAAAAAAAAAA' } }]);
      for (const u of [count, question, answer, report]) assert.deepEqual([u.TableName, u.ExpressionAttributeValues[':expires']], ['the-reports', expires]);
      assert.equal((await post('/signal/request', { speak: 'en-GB', learn: 'cy' })).statusCode, 204);
      assert.deepEqual([sent[1].TableName, sent[1].Key], ['the-totals', { pk: { S: 'L#en-GB>cy' } }]);
      assert.equal((await post('/signal/count', {})).statusCode, 404);
    },
  },
  'vocabulator-stats': {
    does: 'it refuses a wrong key before it reads the table, and gives the totals to the right one', files: STATS_FILES, environment: { TOTALS_TABLE: 'the-totals', STATS_KEY_NAME: 'the-key' },
    packages: {
      'client-dynamodb': `export class DynamoDBClient { async send(c) { globalThis.sent.push(c.input); return { Items: [{ pk: { S: 'L#en-GB>cy' }, requests: { N: '2' } }] }; } }
export class ScanCommand { constructor(input) { this.input = input; } }`,
      'client-secrets-manager': `export class SecretsManagerClient { async send(c) { globalThis.sent.push(c.input); return { SecretString: 'right' }; } }
export class GetSecretValueCommand { constructor(input) { this.input = input; } }`,
    },
    async use(handler, sent) {
      const get = (key, rawPath = '/signal/stats') => handler({ rawPath, requestContext: { http: { method: 'GET' } }, headers: { 'x-stats-key': key } });
      assert.equal((await get('wrong')).statusCode, 401);
      assert.deepEqual(sent, [{ SecretId: 'the-key' }]);
      const right = await get('right');
      assert.deepEqual([right.statusCode, JSON.parse(right.body)], [200, { 'L#en-GB>cy': { requests: 2 } }]);
      assert.deepEqual(sent.slice(1).map(x => x.TableName), ['the-totals']);
      assert.equal((await get('right', '/signal/count')).statusCode, 404);
    },
  },
};

/** The handler of a function from its bundle alone. `without` takes one of its files out first. */
async function alone(t, name, without) {
  const folder = mkdtempSync(join(tmpdir(), 'bundle-')), { packages, environment } = ALONE[name];
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  cpSync(bundleOf(name), folder, { recursive: true });
  if (without) rmSync(join(folder, without), { recursive: true });
  for (const [p, text] of Object.entries(packages)) {
    const at = join(folder, 'node_modules/@aws-sdk', p);
    mkdirSync(at, { recursive: true });
    writeFileSync(join(at, 'package.json'), '{"type":"module","exports":"./index.js"}');
    writeFileSync(join(at, 'index.js'), text);
  }
  globalThis.sent = [];
  Object.assign(process.env, environment);
  return (await import(pathToFileURL(join(folder, functionOf(name).Handler.replace(/\.handler$/, '.mjs'))))).handler;
}
/** The functions of the templates that ALONE does not try. */
const untried = all => Object.values(all).flatMap(s => Object.values(s.Resources)).filter(r => r.Type === 'AWS::Lambda::Function').map(r => r.Properties.FunctionName ?? 'a function with no name').filter(name => !Object.hasOwn(ALONE, name));

for (const [name, { does, use }] of Object.entries(ALONE)) test(`the bundle of ${name} runs alone: ${does}`, async t => use(await alone(t, name), globalThis.sent));

test('a bundle with one of its files taken out does not run', async t => {
  for (const [name, { files }] of Object.entries(ALONE)) for (const file of files) await assert.rejects(alone(t, name, file), { code: /^(ERR_MODULE_NOT_FOUND|ENOENT)$/ }, `${name} with no ${file}`);
});

test('the bundle of every function is run alone, and a new function with no such test is refused', () => {
  assert.deepEqual(untried(templates), []);
  for (const [stack, Properties, name] of [['vocabulator-signal', { FunctionName: 'vocabulator-fourth' }, 'vocabulator-fourth'], ['vocabulator-site', {}, 'a function with no name']]) {
    const copy = structuredClone(templates);
    copy[stack].Resources.Fourth = { Type: 'AWS::Lambda::Function', Properties };
    assert.deepEqual(untried(copy), [name]);
  }
});

test('a public bucket is refused', () => refuses(publicBuckets, {
  'one block is off': ({ bucket }) => { bucket.PublicAccessBlockConfiguration.BlockPublicPolicy = false; },
  'no block': ({ bucket }) => { delete bucket.PublicAccessBlockConfiguration; },
  'a public access control list': ({ bucket }) => { bucket.AccessControl = 'PublicRead'; },
  'a public website': ({ bucket }) => { bucket.WebsiteConfiguration = { IndexDocument: 'index.html' }; },
}));

test('a server log of any kind is refused', () => refuses(logs, {
  'an access log on the bucket': ({ bucket }) => { bucket.LoggingConfiguration = { LogFilePrefix: 'log/' }; },
  'an access log on the distribution': ({ distribution }) => { distribution.DistributionConfig.Logging = { Bucket: 'x.s3.amazonaws.com' }; },
  'a real-time log on a behaviour': ({ distribution }) => { distribution.DistributionConfig.CacheBehaviors[0].RealtimeLogConfigArn = 'arn'; },
  'a log delivery from the distribution': ({ site }) => { site.Resources.X = { Type: 'AWS::Logs::DeliverySource', Properties: {} }; },
  'a query log on the zone': ({ zone }) => { zone.QueryLoggingConfig = { CloudWatchLogsLogGroupArn: 'arn' }; },
  'another Lambda function': ({ site }) => { site.Resources.X = { Type: 'AWS::Lambda::Function', Properties: {} }; },
  'a second function beside the first': ({ signal }) => { signal.Resources.X = { Type: 'AWS::Lambda::Function', Properties: { FunctionName: 'other' } }; },
  'an access log on the API': ({ stage }) => { stage.AccessLogSettings = { DestinationArn: 'arn', Format: '$context.identity.sourceIp' }; },
  'a data trace on the API': ({ stage }) => { stage.DefaultRouteSettings.DataTraceEnabled = true; },
  'a log with no retention': ({ group }) => { delete group.RetentionInDays; },
  'a log kept for a year': ({ group }) => { group.RetentionInDays = 365; },
  'a second log group': ({ signal }) => { signal.Resources.X = { Type: 'AWS::Logs::LogGroup', Properties: { LogGroupName: '/other', RetentionInDays: 14 } }; },
  'the function with no named log group': ({ count }) => { delete count.LoggingConfig; },
  'an environment that writes the event': ({ count }) => { count.Environment.Variables.POWERTOOLS_LOGGER_LOG_EVENT = 'true'; },
  'an environment that turns on debugging': ({ count }) => { count.Environment.Variables.NODE_DEBUG = 'http'; },
  'a layer': ({ count }) => { count.Layers = ['arn']; },
  'a trace': ({ count }) => { count.TracingConfig = { Mode: 'Active' }; },
  'a queue of failed events': ({ count }) => { count.DeadLetterConfig = { TargetArn: 'arn' }; },
  'code that writes the event': ({ files }) => { files['signal/handler.mjs'] += 'console.log(event)'; },
  'code that writes the whole error': ({ files }) => { files['signal/http.mjs'] = files['signal/http.mjs'].replace('error.name', 'error'); },
  'code that writes to stdout': ({ files }) => { files['signal/counts.mjs'] += 'process.stdout.write(m)'; },
  'code of the second function that writes an answer': ({ reportFiles }) => { reportFiles['signal/reports.mjs'] += 'console.log(answer)'; },
  'an environment that the second function may not have': ({ report }) => { report.Environment.Variables.NODE_DEBUG = 'http'; },
  'code of the stats that writes the key': ({ statsFiles }) => { statsFiles['signal/stats.mjs'] += 'console.error(held)'; },
  'the second function in the log of the first': ({ count, report }) => { report.LoggingConfig = count.LoggingConfig; },
  'an edge function that writes': ({ site }) => { only(site, 'AWS::CloudFront::Function').Properties.FunctionCode += 'console.log(event.viewer.ip)'; },
}));

test('a missing tag is refused', () => refuses(missingTags, {
  'the bucket has no project': ({ bucket }) => { bucket.Tags = bucket.Tags.filter(t => t.Key !== 'project'); },
  'the zone has no tags': ({ zone }) => { delete zone.HostedZoneTags; },
  'the distribution names another repository': ({ distribution }) => { distribution.Tags.find(t => t.Key === 'repository').Value = 'other/other'; },
  'the API names another project': ({ stage }) => { stage.Tags.project = 'other'; },
  'the totals have no tags': ({ signal }) => { delete named(signal, 'AWS::DynamoDB::Table', 'vocabulator-totals').Tags; },
  'a new resource has no tags': ({ site }) => { site.Resources.X = { Type: 'AWS::SQS::Queue' }; },
}));

test('a wildcard principal is refused', () => {
  const statement = principal => ({ policy }) => { policy.Statement.push({ Effect: 'Allow', Action: 's3:GetObject', Resource: '*', ...principal }); };
  refuses(wildcardPrincipals, {
    'everybody': statement({ Principal: '*' }),
    'every AWS account': statement({ Principal: { AWS: '*' } }),
    'a wildcard in a list': statement({ Principal: { AWS: ['arn:aws:iam::1:root', '*'] } }),
    'everybody but one': statement({ NotPrincipal: { AWS: 'arn:aws:iam::1:root' } }),
  });
});

test('a cache rule that keeps the catalogue is refused', () => refuses(keptTooLong, {
  'a default time': ({ answer }) => { answer('catalogue.json').cache.DefaultTTL = 60; },
  'a long longest time': ({ answer }) => { answer('catalogue.json').cache.MaxTTL = 86400; },
  'a browser can keep it': ({ answer }) => { answer('catalogue.json').custom['cache-control'].Value = 'max-age=60'; },
  'the packs rule takes in the catalogue': ({ distribution }) => { distribution.DistributionConfig.CacheBehaviors[0].PathPattern = '*.json'; },
  'a managed policy that keeps everything': ({ distribution }) => { distribution.DistributionConfig.DefaultCacheBehavior.CachePolicyId = '658327ea-f89d-4fab-a63d-7e88639e58f6'; },
  'the packs are not kept': ({ answer }) => { answer('packs/x').cache.DefaultTTL = 0; },
  'the large files have the rule of a page': ({ distribution }) => { const c = distribution.DistributionConfig; c.CacheBehaviors = c.CacheBehaviors.filter(b => b.PathPattern !== 'large/*'); },
}));

test('a policy that lets more run than our own scripts, WebAssembly and the YouTube player is refused', () => {
  const change = (from, to) => ({ answer }) => { for (const path of ['index.html', 'large/x']) { const p = answer(path).security.ContentSecurityPolicy; p.ContentSecurityPolicy = p.ContentSecurityPolicy.replace(from, to); } };
  refuses(widePolicies, {
    'a text that runs': change("'wasm-unsafe-eval'", "'unsafe-eval'"),
    'a script in the page': change("script-src 'self'", "script-src 'self' 'unsafe-inline'"),
    'a script from a place for packages': change("script-src 'self'", "script-src 'self' https://cdn.jsdelivr.net"),
    'a script from a blob': change("script-src 'self'", "script-src 'self' blob:"),
    'a worker from a blob': change("worker-src 'self'", "worker-src 'self' blob:"),
    'a worker with no rule': change("worker-src 'self'; ", ''),
    'a model from its author': change("connect-src 'self'", "connect-src 'self' https://huggingface.co"),
    'a rule for some scripts': change("worker-src 'self'", "worker-src 'self'; script-src-elem *"),
    'every source': change("default-src 'none'", 'default-src *'),
  });
});
