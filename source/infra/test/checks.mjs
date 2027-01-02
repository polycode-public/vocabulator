// Each check reads the templates and returns the faults that it sees, one line for each.
import { COUNT_FUNCTION, logOf, REPORT_FUNCTION, REPORTS_TABLE, STATS_FUNCTION, STATS_KEY, TAGS, TOTALS_TABLE } from '../lib/settings.mjs';

const ADD = 'dynamodb:UpdateItem';
/** The functions that there can be: the names in the environment of each, and the one thing that it can do with each table or secret. `keys` are the items that it can reach. */
export const FUNCTIONS = {
  [COUNT_FUNCTION]: { environment: ['TOTALS_TABLE'], rights: { [TOTALS_TABLE]: { action: ADD } } },
  [REPORT_FUNCTION]: { environment: ['REPORTS_TABLE', 'TOTALS_TABLE'], rights: { [REPORTS_TABLE]: { action: ADD }, [TOTALS_TABLE]: { action: ADD, keys: 'L#*' } } },
  [STATS_FUNCTION]: { environment: ['STATS_KEY_NAME', 'TOTALS_TABLE'], rights: { [TOTALS_TABLE]: { action: 'dynamodb:Scan' }, [STATS_KEY]: { action: 'secretsmanager:GetSecretValue' } } },
};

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

/** The faults of a function that may log its own errors. `code` holds its files as { name: text }. */
function ownFunction(name, p, template, code = {}) {
  const faults = [], fault = text => faults.push(`${name}: ${text}`), group = template.Resources[p.LoggingConfig?.LogGroup?.Ref];
  if (group?.Type !== 'AWS::Logs::LogGroup' || group.Properties.LogGroupName !== logOf(p.FunctionName)) fault('it does not write to its own log group');
  for (const key of Object.keys(p.Environment?.Variables ?? {})) if (!FUNCTIONS[p.FunctionName].environment.includes(key)) fault(`the environment has ${key}, which can turn a log on`);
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

/** `code` holds the files of each function, under its name. */
export function logs(templates, code) {
  const faults = [], own = Object.keys(FUNCTIONS).map(logOf);
  for (const { name, type, properties: p, template } of resources(templates)) {
    const fault = text => faults.push(`${name}: ${text}`);
    if (type === 'AWS::Logs::LogGroup' && own.includes(p.LogGroupName)) {
      if (p.RetentionInDays !== 14) fault(`the log is kept for ${p.RetentionInDays ?? 'an unlimited number of'} days`);
    } else if (LOG_TYPES.test(type)) fault(`${type} keeps a log`);
    if (type === 'AWS::Lambda::Function') {
      if (Object.hasOwn(FUNCTIONS, p.FunctionName)) faults.push(...ownFunction(name, p, template, code[p.FunctionName]));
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

/** Each function has a role of its own, with the rights of FUNCTIONS, its own log and nothing else. */
export function wideRights(templates) {
  const faults = [], roles = new Set();
  for (const { name, properties: p, template } of ofType(templates, 'AWS::Lambda::Function')) {
    const fault = text => faults.push(`${name}: ${text}`), id = p.Role?.['Fn::GetAtt']?.[0], role = template.Resources[id]?.Properties, own = FUNCTIONS[p.FunctionName];
    if (!role || !own) { fault('its role or its list of rights is not known'); continue; }
    if (roles.has(id)) fault('it shares its role');
    roles.add(id);
    if (role.ManagedPolicyArns) fault('its role has a managed policy');
    const on = arn => template.Resources[arn?.['Fn::GetAtt']?.[0] ?? arn?.Ref]?.Properties ?? {}, left = new Set(Object.keys(own.rights));
    for (const s of list(role.Policies).flatMap(x => x.PolicyDocument.Statement)) {
      const { TableName, Name: Secret, LogGroupName } = on(s.Resource), target = TableName ?? Secret, actions = list(s.Action).sort().join();
      if (s.Effect !== 'Allow' || s.NotAction || s.NotResource) fault('a statement is not a plain right');
      else if (LogGroupName === logOf(p.FunctionName)) { if (actions !== 'logs:CreateLogStream,logs:PutLogEvents') fault(`it can do ${actions} on its log`); }
      else if (!Object.hasOwn(own.rights, target ?? '')) fault(`it can do ${actions} on ${target ?? JSON.stringify(s.Resource)}`);
      else {
        const { action, keys } = own.rights[target];
        if (actions !== action) fault(`it can do ${actions} on ${target}`);
        if (keys && JSON.stringify(s.Condition) !== JSON.stringify({ 'ForAllValues:StringLike': { 'dynamodb:LeadingKeys': [keys] } })) fault(`it can reach more of ${target} than ${keys}`);
        left.delete(target);
      }
    }
    if (left.size) fault(`it has no right on ${[...left].join()}`);
  }
  for (const { name, type } of resources(templates)) if (/^AWS::IAM::(Policy|ManagedPolicy|RolePolicy|UserPolicy|GroupPolicy)$/.test(type)) faults.push(`${name}: a policy apart from its role`);
  return faults;
}

/** AWS makes the value of a secret. No template gives it, reads it or puts it in an output. */
export function shownSecrets(templates) {
  const faults = [];
  for (const { name, properties: p } of ofType(templates, 'AWS::SecretsManager::Secret')) {
    if (p.SecretString !== undefined) faults.push(`${name}: its value is in the template`);
    if (!(p.GenerateSecretString?.PasswordLength >= 32)) faults.push(`${name}: AWS does not make a long value`);
  }
  for (const [stack, template] of Object.entries(templates)) {
    const text = JSON.stringify(template);
    if (/resolve:secretsmanager/.test(text)) faults.push(`${stack}: it reads the value of a secret`);
    if (/Secret|StatsKey/.test(JSON.stringify(template.Outputs ?? {}))) faults.push(`${stack}: an output names a secret`);
  }
  return faults;
}

/** The reports go after 90 days, so their table ends each item by itself and has no backup that holds it longer. */
export function reportsKept(templates) {
  const faults = [];
  for (const { name, properties: p } of ofType(templates, 'AWS::DynamoDB::Table').filter(t => t.properties.TableName !== TOTALS_TABLE)) {
    const ttl = p.TimeToLiveSpecification;
    if (ttl?.Enabled !== true || ttl.AttributeName !== 'expires') faults.push(`${name}: its items never end`);
    if (p.PointInTimeRecoverySpecification?.PointInTimeRecoveryEnabled) faults.push(`${name}: a backup in time holds what has ended`);
    if (p.StreamSpecification) faults.push(`${name}: a stream copies its items`);
  }
  return faults;
}

// CloudFormation has no tags for these types. Any other type must carry them.
const NO_TAGS = new Set([
  'AWS::S3::BucketPolicy', 'AWS::Route53::RecordSet', 'AWS::CloudFront::CachePolicy',
  'AWS::CloudFront::ResponseHeadersPolicy', 'AWS::CloudFront::OriginAccessControl', 'AWS::CloudFront::OriginRequestPolicy', 'AWS::Lambda::Permission', 'AWS::ApiGatewayV2::Integration', 'AWS::ApiGatewayV2::Route',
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
  for (const [folder, file] of [['packs', 'x.0123456789.jsonld'], ['large', 'speech/x.0123456789.onnx.gz']]) {
    const { cache } = answerFor(site, `${folder}/${file}`);
    if (cache?.MinTTL !== YEAR || cache.DefaultTTL !== YEAR || cache.MaxTTL !== YEAR) faults.push(`${folder}: CloudFront does not keep them for a year`);
  }
  return faults;
}

// What can run as a program, and from where. A wider word here lets a text or another site run in our page.
const PROGRAMS = { 'default-src': ["'none'"], 'script-src': ["'self'", "'wasm-unsafe-eval'", 'https://www.youtube.com'], 'worker-src': ["'self'"], 'connect-src': ["'self'"], 'base-uri': ["'none'"] };
export function widePolicies(templates) {
  const faults = [];
  for (const { name, properties } of ofType(templates, 'AWS::CloudFront::ResponseHeadersPolicy')) {
    const text = properties.ResponseHeadersPolicyConfig.SecurityHeadersConfig?.ContentSecurityPolicy?.ContentSecurityPolicy ?? '', found = new Map(text.split(';').map(d => d.trim().split(/\s+/)).map(([d, ...words]) => [d, words]));
    for (const [directive, allowed] of Object.entries(PROGRAMS)) {
      if (!found.has(directive)) faults.push(`${name}: it has no ${directive}`);
      for (const word of found.get(directive) ?? []) if (!allowed.includes(word)) faults.push(`${name}: ${directive} has ${word}`);
    }
    // These two take the place of script-src for a part of the scripts.
    for (const directive of ['script-src-elem', 'script-src-attr']) if (found.has(directive)) faults.push(`${name}: it has ${directive}`);
  }
  return faults;
}
