import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { runInNewContext } from 'node:vm';
import { build } from '../lib/stacks.mjs';
import { answerFor, keptTooLong, logs, missingTags, publicBuckets, wildcardPrincipals } from './checks.mjs';

const assembly = build().synth();
const templates = Object.fromEntries(assembly.stacks.map(s => [s.stackName, s.template]));
const site = templates['vocabulator-site'], signal = templates['vocabulator-signal'];
const only = (template, type) => { const found = Object.values(template.Resources).filter(r => r.Type === type); assert.equal(found.length, 1, type); return found[0]; };
const theFunction = only(signal, 'AWS::Lambda::Function').Properties;
const bundle = join(assembly.directory, `asset.${theFunction.Code.S3Key.replace('.zip', '')}`);
const code = Object.fromEntries(readdirSync(bundle, { recursive: true, withFileTypes: true }).filter(f => f.isFile())
  .map(f => join(f.parentPath, f.name)).map(f => [f.slice(bundle.length + 1), readFileSync(f, 'utf8')]));
const config = only(site, 'AWS::CloudFront::Distribution').Properties.DistributionConfig;

/** The faults of a check on a copy of the templates, after one change. */
function seeded(check, change) {
  const copy = structuredClone(templates), files = { ...code }, s = copy['vocabulator-site'], g = copy['vocabulator-signal'];
  change({
    site: s, all: copy, bucket: only(s, 'AWS::S3::Bucket').Properties, distribution: only(s, 'AWS::CloudFront::Distribution').Properties,
    policy: only(s, 'AWS::S3::BucketPolicy').Properties.PolicyDocument, zone: only(copy['vocabulator-zone'], 'AWS::Route53::HostedZone').Properties,
    answer: path => answerFor(s, path), files, signal: g, count: only(g, 'AWS::Lambda::Function').Properties, group: only(g, 'AWS::Logs::LogGroup').Properties,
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

test('the zone, the bucket and the totals stay when their stack goes, and a first create that fails leaves none of them', () => {
  for (const kept of [only(templates['vocabulator-zone'], 'AWS::Route53::HostedZone'), only(site, 'AWS::S3::Bucket'), only(signal, 'AWS::DynamoDB::Table')]) {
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

test('a browser keeps a pack for a year, and never keeps a missing one', () => {
  const { behaviour, custom } = answerFor(site, 'packs/x.0123456789.jsonld');
  assert.deepEqual([custom['cache-control'].Value, custom['cache-control'].Override], ['no-cache', false]);
  assert.deepEqual(behaviour.FunctionAssociations.map(f => f.EventType), ['viewer-response']);
  const context = {};
  runInNewContext(readFileSync(new URL('../lib/keep-pack.js', import.meta.url), 'utf8'), context);
  const response = context.handler({ response: { statusCode: 200, headers: { etag: { value: 'x' } } } });
  assert.equal(response.headers['cache-control'].value, 'public, max-age=31536000, immutable');
  assert.equal(response.headers.etag.value, 'x');
});

test('each answer carries the security headers', () => {
  for (const path of ['index.html', 'packs/x.jsonld']) {
    const { security, custom } = answerFor(site, path);
    assert.equal(security.StrictTransportSecurity.AccessControlMaxAgeSec, 31536000);
    assert.equal(security.ContentTypeOptions.Override, true);
    assert.equal(security.ReferrerPolicy.ReferrerPolicy, 'strict-origin-when-cross-origin');
    assert.equal(custom['permissions-policy'].Value, 'microphone=(self)');
    assert.equal(custom['x-robots-tag'].Value, 'noindex');
    assert.equal(security.ContentSecurityPolicy.ContentSecurityPolicy, [
      "default-src 'none'", "script-src 'self' https://www.youtube.com", "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com", "img-src 'self' data: blob: https://i.ytimg.com", "connect-src 'self'",
      'frame-src https://www.youtube-nocookie.com', "media-src 'self' blob:", "manifest-src 'self'", "worker-src 'self'", "base-uri 'none'",
      "form-action 'none'", "frame-ancestors 'none'",
    ].join('; '));
  }
});

test('the function is small, runs at most five times at once, and gets the name of the table alone', () => {
  const { Runtime, Architectures, MemorySize, Timeout, ReservedConcurrentExecutions, Environment } = theFunction;
  assert.deepEqual({ Runtime, Architectures, MemorySize, Timeout, ReservedConcurrentExecutions }, { Runtime: 'nodejs24.x', Architectures: ['arm64'], MemorySize: 256, Timeout: 10, ReservedConcurrentExecutions: 5 });
  assert.deepEqual(Object.keys(Environment.Variables), ['TOTALS_TABLE']);
});

test('the function may add to the table and write its own log, and nothing else', () => {
  const role = only(signal, 'AWS::IAM::Role').Properties, id = type => Object.keys(signal.Resources).find(k => signal.Resources[k].Type === type), arn = type => ({ 'Fn::GetAtt': [id(type), 'Arn'] });
  assert.equal(role.ManagedPolicyArns, undefined);
  assert.deepEqual(Object.values(signal.Resources).filter(r => /IAM::(Policy|ManagedPolicy)/.test(r.Type)), []);
  assert.deepEqual(role.Policies.flatMap(p => p.PolicyDocument.Statement), [
    { Effect: 'Allow', Action: 'dynamodb:UpdateItem', Resource: arn('AWS::DynamoDB::Table') },
    { Effect: 'Allow', Action: ['logs:CreateLogStream', 'logs:PutLogEvents'], Resource: arn('AWS::Logs::LogGroup') },
  ]);
});

test('the totals are one on-demand table that can go back in time', () => {
  const p = only(signal, 'AWS::DynamoDB::Table').Properties;
  assert.deepEqual([p.TableName, p.BillingMode, p.KeySchema, p.PointInTimeRecoverySpecification], ['vocabulator-totals', 'PAY_PER_REQUEST', [{ AttributeName: 'pk', KeyType: 'HASH' }], { PointInTimeRecoveryEnabled: true }]);
});

test('the API has one route and a throttle', () => {
  assert.equal(only(signal, 'AWS::ApiGatewayV2::Route').Properties.RouteKey, 'POST /signal/count');
  assert.deepEqual(only(signal, 'AWS::ApiGatewayV2::Stage').Properties.DefaultRouteSettings, { ThrottlingRateLimit: 20, ThrottlingBurstLimit: 40 });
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

test('deploy:site deploys the certificate, then the function, then the site', () => {
  const { scripts } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')), names = scripts['deploy:site'].match(/vocabulator-\w+/g);
  assert.deepEqual(names, ['vocabulator-certificate', 'vocabulator-signal', 'vocabulator-site']);
  // The cdk follows the dependencies, whatever the order of the names.
  const needs = name => assembly.getStackByName(name).dependencies.map(d => d.id);
  assert.ok(needs('vocabulator-signal').includes('vocabulator-certificate'));
  assert.ok(needs('vocabulator-site').includes('vocabulator-signal'));
});

test('the bundle runs alone: it adds a visit to the table, and tries again when two visits meet', async t => {
  const folder = mkdtempSync(join(tmpdir(), 'bundle-')), sdk = join(folder, 'node_modules/@aws-sdk/client-dynamodb');
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  cpSync(bundle, folder, { recursive: true });
  mkdirSync(sdk, { recursive: true });
  writeFileSync(join(sdk, 'package.json'), '{"type":"module","exports":"./index.js"}');
  writeFileSync(join(sdk, 'index.js'), `export class DynamoDBClient { async send(c) { globalThis.sent.push(c.input); if (globalThis.sent.length === 1) throw Object.assign(new Error('x'), { name: 'TransactionCanceledException' }); } }
export class TransactWriteItemsCommand { constructor(input) { this.input = input; } }`);
  globalThis.sent = [];
  process.env.TOTALS_TABLE = 'a-table';
  const { handler } = await import(pathToFileURL(join(folder, theFunction.Handler.replace(/\.handler$/, '.mjs')))), d = new Date().toISOString().slice(0, 10);
  const post = body => handler({ rawPath: '/signal/count', requestContext: { http: { method: 'POST' } }, body });
  assert.equal((await post(JSON.stringify({ d, visit: { new: false, week: false, month: true, course: 'en-nl' }, n: { lesson: 2 } }))).statusCode, 204);
  assert.equal(globalThis.sent.length, 2); // the first was refused, and the second is the same
  assert.deepEqual(globalThis.sent[1], globalThis.sent[0]);
  assert.deepEqual(globalThis.sent[1].TransactItems.map(i => i.Update), [
    { TableName: 'a-table', Key: { pk: { S: `D#${d}` } }, UpdateExpression: 'ADD #k0 :n0, #k1 :n1, #k2 :n2', ExpressionAttributeNames: { '#k0': 'visitors', '#k1': 'course:en-nl', '#k2': 'lesson' }, ExpressionAttributeValues: { ':n0': { N: '1' }, ':n1': { N: '1' }, ':n2': { N: '2' } } },
    { TableName: 'a-table', Key: { pk: { S: `M#${d.slice(0, 7)}` } }, UpdateExpression: 'ADD #k0 :n0', ExpressionAttributeNames: { '#k0': 'visitors' }, ExpressionAttributeValues: { ':n0': { N: '1' } } },
  ]);
  assert.equal((await post('{')).statusCode, 400);
  assert.equal(globalThis.sent.length, 2);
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
  'code that writes the whole error': ({ files }) => { files['signal/handler.mjs'] = files['signal/handler.mjs'].replace('error.name', 'error'); },
  'code that writes to stdout': ({ files }) => { files['signal/counts.mjs'] += 'process.stdout.write(m)'; },
  'an edge function that writes': ({ site }) => { only(site, 'AWS::CloudFront::Function').Properties.FunctionCode += 'console.log(event.viewer.ip)'; },
}));

test('a missing tag is refused', () => refuses(missingTags, {
  'the bucket has no project': ({ bucket }) => { bucket.Tags = bucket.Tags.filter(t => t.Key !== 'project'); },
  'the zone has no tags': ({ zone }) => { delete zone.HostedZoneTags; },
  'the distribution names another repository': ({ distribution }) => { distribution.Tags.find(t => t.Key === 'repository').Value = 'other/other'; },
  'the API names another project': ({ stage }) => { stage.Tags.project = 'other'; },
  'the totals have no tags': ({ signal }) => { delete only(signal, 'AWS::DynamoDB::Table').Properties.Tags; },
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
}));
