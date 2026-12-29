import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { build } from '../lib/stacks.mjs';
import { answerFor, keptTooLong, logs, missingTags, publicBuckets, wildcardPrincipals } from './checks.mjs';

const assembly = build().synth();
const templates = Object.fromEntries(assembly.stacks.map(s => [s.stackName, s.template]));
const site = templates['vocabulator-site'];
const only = (template, type) => { const found = Object.values(template.Resources).filter(r => r.Type === type); assert.equal(found.length, 1, type); return found[0]; };
const config = only(site, 'AWS::CloudFront::Distribution').Properties.DistributionConfig;

/** The faults of a check on a copy of the templates, after one change. */
function seeded(check, change) {
  const copy = structuredClone(templates), s = copy['vocabulator-site'];
  change({
    site: s, all: copy, bucket: only(s, 'AWS::S3::Bucket').Properties, distribution: only(s, 'AWS::CloudFront::Distribution').Properties,
    policy: only(s, 'AWS::S3::BucketPolicy').Properties.PolicyDocument, zone: only(copy['vocabulator-zone'], 'AWS::Route53::HostedZone').Properties,
    answer: path => answerFor(s, path),
  });
  return check(copy);
}
function refuses(check, faults) {
  assert.deepEqual(check(templates), []);
  for (const [name, change] of Object.entries(faults)) assert.notDeepEqual(seeded(check, change), [], `the check missed: ${name}`);
}

test('the stacks have their names, their account and their regions', () => {
  assert.deepEqual(assembly.stacks.map(s => [s.stackName, s.environment.account, s.environment.region]).sort(), [
    ['vocabulator-certificate', '687443513271', 'us-east-1'],
    ['vocabulator-site', '687443513271', 'eu-west-2'],
    ['vocabulator-zone', '687443513271', 'eu-west-2'],
  ]);
});

test('the stacks give the outputs that the other programs read', () => {
  const outputs = name => Object.keys(templates[name].Outputs).sort();
  assert.deepEqual(outputs('vocabulator-zone'), ['HostedZoneId', 'NameServers']);
  assert.deepEqual(outputs('vocabulator-certificate'), ['CertificateArn']);
  assert.deepEqual(outputs('vocabulator-site'), ['DistributionId', 'SiteBucket', 'SiteUrl']);
  assert.equal(templates['vocabulator-zone'].Outputs.NameServers.Value['Fn::Join'][0], ',');
  assert.equal(site.Outputs.SiteUrl.Value, 'https://vocabulator.polycode.co.uk');
});

test('a reference to another stack names an output that the stack has, in the region that it is in', () => {
  const regions = Object.fromEntries(assembly.stacks.map(s => [s.stackName, s.environment.region]));
  const found = [];
  JSON.stringify(templates, (key, value) => { if (key === 'Fn::GetStackOutput') found.push(value); return value; });
  assert.ok(found.length >= 3);
  for (const { StackName, OutputName, Region } of found) {
    assert.ok(templates[StackName].Outputs[OutputName], `${StackName} ${OutputName}`);
    assert.equal(Region, regions[StackName]);
  }
});

test('a synth makes no lookup', () => assert.deepEqual(assembly.manifest.missing ?? [], []));

test('the zone and the bucket stay when their stack goes, and a first create that fails leaves neither', () => {
  for (const kept of [only(templates['vocabulator-zone'], 'AWS::Route53::HostedZone'), only(site, 'AWS::S3::Bucket')]) {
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
  for (const origin of config.Origins) assert.ok(origin.OriginAccessControlId);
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
  'a Lambda function': ({ site }) => { site.Resources.X = { Type: 'AWS::Lambda::Function', Properties: {} }; },
  'an edge function that writes': ({ site }) => { only(site, 'AWS::CloudFront::Function').Properties.FunctionCode += 'console.log(event.viewer.ip)'; },
}));

test('a missing tag is refused', () => refuses(missingTags, {
  'the bucket has no project': ({ bucket }) => { bucket.Tags = bucket.Tags.filter(t => t.Key !== 'project'); },
  'the zone has no tags': ({ zone }) => { delete zone.HostedZoneTags; },
  'the distribution names another repository': ({ distribution }) => { distribution.Tags.find(t => t.Key === 'repository').Value = 'other/other'; },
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
