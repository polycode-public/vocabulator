// Each check reads the templates and returns the faults that it sees, one line for each.
import { COUNT_FUNCTION, COUNT_LOG, TAGS } from '../lib/settings.mjs';

const YEAR = 31536000;
const list = value => (value === undefined ? [] : [value].flat());
const resources = templates => Object.entries(templates).flatMap(([stack, template]) =>
  Object.entries(template.Resources).map(([id, resource]) => ({ name: `${stack}/${id}`, type: resource.Type, resource, properties: resource.Properties ?? {}, template })));
const ofType = (templates, type) => resources(templates).filter(x => x.type === type);

export function publicBuckets(templates) {
  const faults = [];
  for (const { name, properties: p } of ofType(templates, 'AWS::S3::Bucket')) {
    const block = p.PublicAccessBlockConfiguration ?? {};
    for (const key of ['BlockPublicAcls', 'BlockPublicPolicy', 'IgnorePublicAcls', 'RestrictPublicBuckets']) if (block[key] !== true) faults.push(`${name}: ${key} is off`);
    if (p.AccessControl) faults.push(`${name}: has the access control list ${p.AccessControl}`);
    if (p.WebsiteConfiguration) faults.push(`${name}: is a public website`);
  }
  return faults;
}

const LOG_TYPES = /^AWS::(Logs|CloudTrail|KinesisFirehose|Kinesis)::|^AWS::CloudFront::RealtimeLogConfig$|LoggingConfiguration$/;
// The runtime writes nothing but what the code writes, and the code may write the name of an error alone.
const ALLOWED_WRITE = 'console.error(error.name);';
const WRITES = /\bconsole\b|\bprocess\s*(\.|\[\s*['"`])\s*(stdout|stderr|_rawDebug|report)|\bdebuglog\b|\bwriteFile|\bwriteSync\b|\bfetch\s*\(/;

/** The faults of the one function that may log its own errors. `code` holds its files as { name: text }. */
function countFunction(name, p, template, code) {
  const faults = [], fault = text => faults.push(`${name}: ${text}`), group = template.Resources[p.LoggingConfig?.LogGroup?.Ref];
  if (group?.Type !== 'AWS::Logs::LogGroup' || group.Properties.LogGroupName !== COUNT_LOG) fault('it does not write to its own log group');
  for (const key of Object.keys(p.Environment?.Variables ?? {})) if (key !== 'TOTALS_TABLE') fault(`the environment has ${key}, which can turn a log on`);
  if (p.Layers) fault('a layer can write the event');
  if (p.TracingConfig) fault('a trace holds the address');
  if (p.DeadLetterConfig) fault('a dead-letter queue keeps the event');
  if (!Object.keys(code).length) fault('its code was not read');
  for (const [file, text] of Object.entries(code)) {
    // The browser's own sender is in count.js, and the function never calls it.
    const own = file === 'app/count.js' ? text.replace("await fetch('/signal/count'", '') : text, rest = own.replaceAll(ALLOWED_WRITE, '');
    if (WRITES.test(rest)) fault(`${file} can write the event`);
  }
  return faults;
}

export function logs(templates, code) {
  const faults = [];
  for (const { name, type, properties: p, template } of resources(templates)) {
    const fault = text => faults.push(`${name}: ${text}`);
    if (type === 'AWS::Logs::LogGroup' && p.LogGroupName === COUNT_LOG) {
      if (p.RetentionInDays !== 14) fault(`the log is kept for ${p.RetentionInDays ?? 'an unlimited number of'} days`);
    } else if (LOG_TYPES.test(type)) fault(`${type} keeps a log`);
    if (type === 'AWS::Lambda::Function') {
      if (p.FunctionName === COUNT_FUNCTION) faults.push(...countFunction(name, p, template, code));
      else fault('another Lambda function writes a log');
    }
    if (type === 'AWS::Lambda::EventInvokeConfig') fault('a destination keeps the event');
    if (/^AWS::ApiGateway/.test(type) && /AccessLogSetting|DataTraceEnabled|LoggingLevel/.test(JSON.stringify(p))) fault('the API has a log');
    if (type === 'AWS::CloudFront::Function' && /\bconsole\b/.test(p.FunctionCode)) fault('the function writes to the console');
    if (type === 'AWS::S3::Bucket' && p.LoggingConfiguration) fault('the bucket has an access log');
    if (type === 'AWS::Route53::HostedZone' && p.QueryLoggingConfig) fault('the zone has a query log');
    if (type === 'AWS::CloudFront::Distribution') {
      const c = p.DistributionConfig;
      if (c.Logging) fault('the distribution has an access log');
      for (const b of [c.DefaultCacheBehavior, ...list(c.CacheBehaviors)]) if (b.RealtimeLogConfigArn) fault('a behaviour has a real-time log');
    }
  }
  return faults;
}

// CloudFormation has no tags for these types. Any other type must carry them.
const NO_TAGS = new Set([
  'AWS::S3::BucketPolicy', 'AWS::Route53::RecordSet', 'AWS::CloudFront::CachePolicy',
  'AWS::CloudFront::ResponseHeadersPolicy', 'AWS::CloudFront::OriginAccessControl', 'AWS::Lambda::Permission', 'AWS::ApiGatewayV2::Integration', 'AWS::ApiGatewayV2::Route',
]);
export function missingTags(templates) {
  const faults = [];
  for (const { name, type, properties: p } of resources(templates)) {
    if (NO_TAGS.has(type)) continue;
    const own = type === 'AWS::Route53::HostedZone' ? p.HostedZoneTags : p.Tags;
    // API Gateway takes an object in place of a list.
    const tags = own && !Array.isArray(own) ? own : Object.fromEntries(list(own).map(t => [t.Key, t.Value]));
    for (const [key, value] of Object.entries(TAGS)) if (tags[key] !== value) faults.push(`${name}: the tag ${key} is not ${value}`);
  }
  return faults;
}

const isWild = principal => principal === '*' || Object.values(principal ?? {}).some(v => list(v).includes('*'));
export function wildcardPrincipals(templates) {
  const faults = [];
  const walk = (node, name) => {
    if (!node || typeof node !== 'object') return;
    // A Deny to everybody takes access away, and the rule that requires TLS is one.
    if (node.Effect === 'Allow' && (isWild(node.Principal) || node.NotPrincipal)) faults.push(`${name}: a statement allows every principal`);
    Object.values(node).forEach(child => walk(child, name));
  };
  resources(templates).forEach(({ name, properties }) => walk(properties, name));
  return faults;
}

const matches = (pattern, path) => new RegExp(`^/?${pattern.replace(/^\//, '').replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')}$`).test(path);
/** The behaviour that answers a path, with its cache policy, its headers and its functions. */
export function answerFor(template, path) {
  const [{ properties }] = ofType({ template }, 'AWS::CloudFront::Distribution'), c = properties.DistributionConfig;
  const behaviour = list(c.CacheBehaviors).find(b => matches(b.PathPattern, path)) ?? c.DefaultCacheBehavior;
  const get = ref => template.Resources[ref?.Ref]?.Properties;
  const headers = get(behaviour.ResponseHeadersPolicyId)?.ResponseHeadersPolicyConfig;
  return {
    behaviour,
    cache: get(behaviour.CachePolicyId)?.CachePolicyConfig,
    security: headers?.SecurityHeadersConfig,
    custom: Object.fromEntries(list(headers?.CustomHeadersConfig?.Items).map(h => [h.Header.toLowerCase(), h])),
  };
}

const CHANGING = ['index.html', 'app.js', 'catalogue.json', 'brands/brands.json', 'sw.js', '404.html'];
export function keptTooLong(templates) {
  const faults = [], site = templates['vocabulator-site'];
  for (const path of CHANGING) {
    const { cache, custom } = answerFor(site, path), control = custom['cache-control'];
    if (!cache) { faults.push(`${path}: its cache policy is not in the template`); continue; }
    if (cache.MinTTL !== 0 || cache.DefaultTTL !== 0 || cache.MaxTTL > 1) faults.push(`${path}: CloudFront keeps it`);
    if (control?.Value !== 'no-cache' || !control.Override) faults.push(`${path}: a browser can keep it`);
  }
  const { cache } = answerFor(site, 'packs/x.0123456789.jsonld');
  if (cache?.MinTTL !== YEAR || cache.DefaultTTL !== YEAR || cache.MaxTTL !== YEAR) faults.push('packs: CloudFront does not keep them for a year');
  return faults;
}
