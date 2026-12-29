// Each check reads the templates and returns the faults that it sees, one line for each.
import { TAGS } from '../lib/settings.mjs';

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
export function logs(templates) {
  const faults = [];
  for (const { name, type, properties: p } of resources(templates)) {
    if (LOG_TYPES.test(type)) faults.push(`${name}: ${type} keeps a log`);
    // A function of either kind can write to a server log.
    if (type === 'AWS::Lambda::Function') faults.push(`${name}: a Lambda function writes a log`);
    if (type === 'AWS::CloudFront::Function' && /console\s*[.[]/.test(p.FunctionCode)) faults.push(`${name}: the function writes to the console`);
    if (type === 'AWS::S3::Bucket' && p.LoggingConfiguration) faults.push(`${name}: the bucket has an access log`);
    if (type === 'AWS::Route53::HostedZone' && p.QueryLoggingConfig) faults.push(`${name}: the zone has a query log`);
    if (type === 'AWS::CloudFront::Distribution') {
      const c = p.DistributionConfig;
      if (c.Logging) faults.push(`${name}: the distribution has an access log`);
      for (const b of [c.DefaultCacheBehavior, ...list(c.CacheBehaviors)]) if (b.RealtimeLogConfigArn) faults.push(`${name}: a behaviour has a real-time log`);
    }
  }
  return faults;
}

// CloudFormation has no tags for these types. Any other type must carry them.
const NO_TAGS = new Set([
  'AWS::S3::BucketPolicy', 'AWS::Route53::RecordSet', 'AWS::CloudFront::CachePolicy',
  'AWS::CloudFront::ResponseHeadersPolicy', 'AWS::CloudFront::OriginAccessControl',
]);
export function missingTags(templates) {
  const faults = [];
  for (const { name, type, properties: p } of resources(templates)) {
    if (NO_TAGS.has(type)) continue;
    const tags = Object.fromEntries(list(type === 'AWS::Route53::HostedZone' ? p.HostedZoneTags : p.Tags).map(t => [t.Key, t.Value]));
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

const matches = (pattern, path) => new RegExp(`^/?${pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')}$`).test(path);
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
