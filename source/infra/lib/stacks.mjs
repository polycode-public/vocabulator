import { fileURLToPath } from 'node:url';
import { Annotations, App, CfnOutput, Duration, Fn, RemovalPolicy, Stack, Tags } from 'aws-cdk-lib';
import { HttpApi, HttpMethod, HttpStage } from 'aws-cdk-lib/aws-apigatewayv2';
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import { Certificate, CertificateValidation } from 'aws-cdk-lib/aws-certificatemanager';
import {
  AccessLevel, AllowedMethods, CacheCookieBehavior, CacheHeaderBehavior, CachePolicy, CacheQueryStringBehavior, Distribution, Function as EdgeFunction,
  FunctionCode, FunctionEventType, FunctionRuntime, HeadersReferrerPolicy, HttpVersion, OriginRequestCookieBehavior,
  OriginRequestHeaderBehavior, OriginRequestPolicy, OriginRequestQueryStringBehavior, ResponseHeadersPolicy,
  SecurityPolicyProtocol, ViewerProtocolPolicy,
} from 'aws-cdk-lib/aws-cloudfront';
import { HttpOrigin, S3BucketOrigin } from 'aws-cdk-lib/aws-cloudfront-origins';
import { Alarm, ComparisonOperator, Stats, TreatMissingData } from 'aws-cdk-lib/aws-cloudwatch';
import { AttributeType, BillingMode, Table } from 'aws-cdk-lib/aws-dynamodb';
import { PolicyDocument, PolicyStatement, Role, ServicePrincipal } from 'aws-cdk-lib/aws-iam';
import { Architecture, Function as LambdaFunction, LoggingFormat, Runtime } from 'aws-cdk-lib/aws-lambda';
import { LogGroup, RetentionDays } from 'aws-cdk-lib/aws-logs';
import { AaaaRecord, ARecord, PublicHostedZone, RecordTarget } from 'aws-cdk-lib/aws-route53';
import { CloudFrontTarget } from 'aws-cdk-lib/aws-route53-targets';
import { BlockPublicAccess, Bucket, BucketEncryption, ObjectOwnership } from 'aws-cdk-lib/aws-s3';
import { Secret } from 'aws-cdk-lib/aws-secretsmanager';
import { CERTIFICATE_ALARM, DAYS_LEFT, FAULTS_ALARM, FUNCTION_ALARMS, HOURS_ON } from './alarms.mjs';
import { COUNT_FILES, REPORT_FILES, signalCode, STATS_FILES } from './signal-code.mjs';
import { CONTENT_SECURITY_POLICY, PERMISSIONS_POLICY } from './headers.mjs';
import {
  ACCOUNT, ADDRESS, BUCKET, CERTIFICATE_REGION, COUNT_FUNCTION, HOME_REGION, logOf, PREVIEW, REPORT_FUNCTION, REPORTS_TABLE, STACKS,
  STATS_FUNCTION, STATS_HEADER, STATS_KEY, TAGS, THROTTLE, TOTALS_TABLE,
} from './settings.mjs';

const YEAR = Duration.days(365);
// A delete keeps the resource. A first create that fails removes it, because a bucket or a table that stayed would hold its
// fixed name and stop the next deploy.
const KEEP = RemovalPolicy.RETAIN_ON_UPDATE_OR_DELETE;

// CloudFormation reads the other stack's output when it deploys, also from another region. CDK's own cross-region references
// would add Lambda functions, and those write logs.
const outputOf = (stackName, output, region) => Fn.getStackOutput(stackName, output, region);
const theZone = scope => PublicHostedZone.fromPublicHostedZoneAttributes(scope, 'Zone', {
  zoneName: ADDRESS, hostedZoneId: outputOf(STACKS.zone, 'HostedZoneId', HOME_REGION),
});

class ZoneStack extends Stack {
  constructor(scope, id, props) {
    super(scope, id, props);
    const zone = new PublicHostedZone(this, 'Zone', { zoneName: ADDRESS });
    // A new zone gets new name servers, and the record in the parent zone would then point at nothing.
    zone.applyRemovalPolicy(KEEP);
    new CfnOutput(this, 'NameServers', { value: Fn.join(',', zone.hostedZoneNameServers) });
    new CfnOutput(this, 'HostedZoneId', { value: zone.hostedZoneId });
  }
}

class CertificateStack extends Stack {
  constructor(scope, id, props) {
    super(scope, id, props);
    const certificate = new Certificate(this, 'Certificate', {
      domainName: ADDRESS, validation: CertificateValidation.fromDns(theZone(this)),
    });
    // Its metric is in this region alone. No alarm here has an action, because an action needs somebody's address. daily.yml reads them.
    new Alarm(this, 'Expiry', {
      alarmName: CERTIFICATE_ALARM, metric: certificate.metricDaysToExpiry({ statistic: Stats.MINIMUM, period: Duration.days(1) }),
      threshold: DAYS_LEFT, comparisonOperator: ComparisonOperator.LESS_THAN_THRESHOLD, evaluationPeriods: 1, treatMissingData: TreatMissingData.NOT_BREACHING,
    });
    new CfnOutput(this, 'CertificateArn', { value: certificate.certificateArn });
  }
}

class SignalStack extends Stack {
  constructor(scope, id, props) {
    super(scope, id, props);

    const table = new Table(this, 'Totals', {
      tableName: TOTALS_TABLE,
      partitionKey: { name: 'pk', type: AttributeType.STRING },
      billingMode: BillingMode.PAY_PER_REQUEST,
      pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true },
      removalPolicy: KEEP,
    });
    // It has no backup in time, because a backup would hold a report after its 90 days.
    const reports = new Table(this, 'Reports', {
      tableName: REPORTS_TABLE,
      partitionKey: { name: 'id', type: AttributeType.STRING },
      timeToLiveAttribute: 'expires',
      billingMode: BillingMode.PAY_PER_REQUEST,
      removalPolicy: KEEP,
    });

    // AWS makes the value, and no template, output or file holds it. secrets.toml says how to replace it.
    const key = new Secret(this, 'StatsKey', {
      secretName: STATS_KEY, description: 'Opens the totals of /stats.html', generateSecretString: { passwordLength: 48, excludePunctuation: true }, removalPolicy: KEEP,
    });

    const count = this.small({ log: 'Errors', role: 'Role', id: 'Count' }, {
      functionName: COUNT_FUNCTION, reservedConcurrentExecutions: 5, code: signalCode(COUNT_FILES), handler: 'signal/handler.handler',
      environment: { TOTALS_TABLE: table.tableName },
    }, [new PolicyStatement({ actions: ['dynamodb:UpdateItem'], resources: [table.tableArn] })]);
    const report = this.small({ log: 'ReportErrors', role: 'ReportRole', id: 'Report' }, {
      functionName: REPORT_FUNCTION, reservedConcurrentExecutions: 2, code: signalCode(REPORT_FILES), handler: 'signal/ask.handler',
      environment: { REPORTS_TABLE: reports.tableName, TOTALS_TABLE: table.tableName },
    }, [
      new PolicyStatement({ actions: ['dynamodb:UpdateItem'], resources: [reports.tableArn] }),
      // The counts of the language requests, and no other total.
      new PolicyStatement({ actions: ['dynamodb:UpdateItem'], resources: [table.tableArn], conditions: { 'ForAllValues:StringLike': { 'dynamodb:LeadingKeys': ['L#*'] } } }),
    ]);
    const stats = this.small({ log: 'StatsErrors', role: 'StatsRole', id: 'Stats' }, {
      functionName: STATS_FUNCTION, reservedConcurrentExecutions: 1, code: signalCode(STATS_FILES), handler: 'signal/stats.handler',
      environment: { STATS_KEY_NAME: key.secretName, TOTALS_TABLE: table.tableName },
    }, [
      new PolicyStatement({ actions: ['dynamodb:Scan'], resources: [table.tableArn] }),
      new PolicyStatement({ actions: ['secretsmanager:GetSecretValue'], resources: [key.secretArn] }),
    ]);

    const api = new HttpApi(this, 'Api', { apiName: 'vocabulator-signal', createDefaultStage: false });
    const route = (method, path, integration) => api.addRoutes({ path, methods: [method], integration });
    route(HttpMethod.POST, '/signal/count', new HttpLambdaIntegration('CountIntegration', count));
    const asks = new HttpLambdaIntegration('ReportIntegration', report);
    const routes = [...['/signal/report', '/signal/request'].flatMap(path => route(HttpMethod.POST, path, asks)), ...route(HttpMethod.GET, '/signal/stats', new HttpLambdaIntegration('StatsIntegration', stats))];
    const stage = new HttpStage(this, 'Stage', { httpApi: api, stageName: '$default', autoDeploy: true, throttle: { rateLimit: THROTTLE.count[0], burstLimit: THROTTLE.count[1] } });
    // The throttle of the stage is the one of the counts. Nobody can try many keys. A route must exist before the stage can name it.
    const at = ([rate, burst]) => ({ ThrottlingRateLimit: rate, ThrottlingBurstLimit: burst });
    stage.node.defaultChild.routeSettings = { 'POST /signal/report': at(THROTTLE.report), 'POST /signal/request': at(THROTTLE.request), 'GET /signal/stats': at(THROTTLE.stats) };
    stage.node.addDependency(...routes);

    const functions = { [COUNT_FUNCTION]: count, [REPORT_FUNCTION]: report, [STATS_FUNCTION]: stats }, hourly = { statistic: Stats.SUM, period: Duration.hours(1) };
    for (const a of FUNCTION_ALARMS) this.alarm(a.name, functions[a.function].metric(a.metric, hourly), a.threshold);
    this.alarm(FAULTS_ALARM, api.metricServerError(hourly), 1);

    new CfnOutput(this, 'ApiHost', { value: `${api.apiId}.execute-api.${this.region}.${this.urlSuffix}` });
  }

  /** On when one of the last hours reached the threshold. */
  alarm(alarmName, metric, threshold) {
    return new Alarm(this, alarmName, {
      alarmName, metric, threshold, comparisonOperator: ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
      evaluationPeriods: HOURS_ON, datapointsToAlarm: 1, treatMissingData: TreatMissingData.NOT_BREACHING,
    });
  }

  /** A function with a log group and a role of its own. CDK's own role can also make log groups, and this one has the given rights and its own log alone. */
  small(ids, props, rights) {
    const logGroup = new LogGroup(this, ids.log, { logGroupName: logOf(props.functionName), retention: RetentionDays.TWO_WEEKS, removalPolicy: RemovalPolicy.DESTROY });
    const role = new Role(this, ids.role, {
      assumedBy: new ServicePrincipal('lambda.amazonaws.com'),
      inlinePolicies: { [ids.id.toLowerCase()]: new PolicyDocument({ statements: [...rights, new PolicyStatement({ actions: ['logs:CreateLogStream', 'logs:PutLogEvents'], resources: [logGroup.logGroupArn] })] }) },
    });
    return new LambdaFunction(this, ids.id, {
      runtime: Runtime.NODEJS_24_X,
      architecture: Architecture.ARM_64,
      memorySize: 256,
      timeout: Duration.seconds(10),
      ...props,
      role: role.withoutPolicyUpdates(),
      logGroup,
      loggingFormat: LoggingFormat.TEXT,
    });
  }
}

class SiteStack extends Stack {
  constructor(scope, id, props) {
    super(scope, id, props);

    const bucket = new Bucket(this, 'Bucket', {
      bucketName: BUCKET,
      versioned: true,
      encryption: BucketEncryption.S3_MANAGED,
      objectOwnership: ObjectOwnership.BUCKET_OWNER_ENFORCED,
      blockPublicAccess: BlockPublicAccess.BLOCK_ALL,
      enforceSSL: true,
      removalPolicy: KEEP,
    });

    // With leave to list, S3 answers 404 for a missing file. Without it the answer is 403.
    const origin = S3BucketOrigin.withOriginAccessControl(bucket, { originAccessLevels: [AccessLevel.READ, AccessLevel.LIST] });
    const shared = { origin, compress: true, viewerProtocolPolicy: ViewerProtocolPolicy.REDIRECT_TO_HTTPS };

    const headers = this.headersPolicy('Headers', { header: 'Cache-Control', value: 'no-cache', override: true });
    const signal = {
      origin: new HttpOrigin(outputOf(STACKS.signal, 'ApiHost', HOME_REGION)),
      viewerProtocolPolicy: ViewerProtocolPolicy.HTTPS_ONLY,
      cachePolicy: CachePolicy.CACHING_DISABLED,
      responseHeadersPolicy: headers,
      compress: false,
    };
    // For the files whose name carries their hash. CloudFront answers a part of such a file, so a cut download goes on.
    const kept = {
      ...shared,
      cachePolicy: this.cachePolicy('Kept', { minTtl: YEAR, defaultTtl: YEAR, maxTtl: YEAR }),
      // This is what a missing file gets. It gives way to the header that the function sets on a file that exists.
      responseHeadersPolicy: this.headersPolicy('PackHeaders', { header: 'Cache-Control', value: 'no-cache', override: false }),
      functionAssociations: [{
        eventType: FunctionEventType.VIEWER_RESPONSE,
        function: new EdgeFunction(this, 'KeepPack', {
          functionName: 'vocabulator-keep-pack',
          runtime: FunctionRuntime.JS_2_0,
          code: FunctionCode.fromFile({ filePath: fileURLToPath(new URL('./keep-pack.js', import.meta.url)) }),
        }),
      }],
    };
    const distribution = new Distribution(this, 'Distribution', {
      comment: ADDRESS,
      domainNames: [ADDRESS],
      certificate: Certificate.fromCertificateArn(this, 'Certificate', outputOf(STACKS.certificate, 'CertificateArn', CERTIFICATE_REGION)),
      minimumProtocolVersion: SecurityPolicyProtocol.TLS_V1_2_2021,
      httpVersion: HttpVersion.HTTP2_AND_3,
      enableIpv6: true,
      enableLogging: false,
      defaultRootObject: 'index.html',
      defaultBehavior: {
        ...shared,
        // The longest time is one second because CloudFront compresses nothing when all three are zero.
        cachePolicy: this.cachePolicy('Checked', { minTtl: Duration.seconds(0), defaultTtl: Duration.seconds(0), maxTtl: Duration.seconds(1) }),
        responseHeadersPolicy: headers,
      },
      additionalBehaviors: {
        'packs/*': kept,
        'large/*': kept,
        // The order counts: this path is also one of the next behaviour. It passes on the header with the key, and nothing else of the caller's.
        '/signal/stats': {
          ...signal, allowedMethods: AllowedMethods.ALLOW_GET_HEAD,
          originRequestPolicy: new OriginRequestPolicy(this, 'StatsHeader', {
            headerBehavior: OriginRequestHeaderBehavior.allowList(STATS_HEADER), cookieBehavior: OriginRequestCookieBehavior.none(), queryStringBehavior: OriginRequestQueryStringBehavior.none(),
          }),
        },
        // With no origin request policy, CloudFront passes on no cookie, no query string and no header that names the browser.
        // It always adds X-Forwarded-For with the visitor's address, and nothing behind it writes that down.
        '/signal/*': { ...signal, allowedMethods: AllowedMethods.ALLOW_ALL },
      },
      errorResponses: [{ httpStatus: 404, responseHttpStatus: 404, responsePagePath: '/404.html', ttl: Duration.seconds(0) }],
    });
    // The default root object answers the root, so nobody gets the list of the files.
    Annotations.of(distribution).acknowledgeWarning('@aws-cdk/aws-cloudfront-origins:listBucketSecurityRisk');

    const zone = theZone(this), target = RecordTarget.fromAlias(new CloudFrontTarget(distribution));
    new ARecord(this, 'Ipv4', { zone, target });
    new AaaaRecord(this, 'Ipv6', { zone, target });

    new CfnOutput(this, 'SiteBucket', { value: bucket.bucketName });
    new CfnOutput(this, 'DistributionId', { value: distribution.distributionId });
    new CfnOutput(this, 'SiteUrl', { value: `https://${ADDRESS}` });
  }

  cachePolicy(id, times) {
    return new CachePolicy(this, id, {
      ...times,
      cookieBehavior: CacheCookieBehavior.none(),
      headerBehavior: CacheHeaderBehavior.none(),
      queryStringBehavior: CacheQueryStringBehavior.none(),
      enableAcceptEncodingBrotli: true,
      enableAcceptEncodingGzip: true,
    });
  }

  headersPolicy(id, cacheControl) {
    const always = (header, value) => ({ header, value, override: true });
    return new ResponseHeadersPolicy(this, id, {
      securityHeadersBehavior: {
        contentSecurityPolicy: { contentSecurityPolicy: CONTENT_SECURITY_POLICY, override: true },
        contentTypeOptions: { override: true },
        // YouTube's player refuses to start when the page sends no origin.
        referrerPolicy: { referrerPolicy: HeadersReferrerPolicy.STRICT_ORIGIN_WHEN_CROSS_ORIGIN, override: true },
        strictTransportSecurity: { accessControlMaxAge: YEAR, override: true },
      },
      customHeadersBehavior: {
        customHeaders: [
          always('Permissions-Policy', PERMISSIONS_POLICY),
          ...(PREVIEW ? [always('X-Robots-Tag', 'noindex')] : []),
          cacheControl,
        ],
      },
    });
  }
}

export function build(props) {
  const app = new App({ analyticsReporting: false, ...props });
  const at = region => ({ env: { account: ACCOUNT, region } });
  const zone = new ZoneStack(app, STACKS.zone, at(HOME_REGION));
  const certificate = new CertificateStack(app, STACKS.certificate, at(CERTIFICATE_REGION));
  const signal = new SignalStack(app, STACKS.signal, at(HOME_REGION));
  const site = new SiteStack(app, STACKS.site, at(HOME_REGION));
  certificate.addStackDependency(zone);
  // The function does not need the certificate. This fixes the order of deploy:site.
  signal.addStackDependency(certificate);
  site.addStackDependency(signal);
  for (const [key, value] of Object.entries(TAGS)) Tags.of(app).add(key, value);
  return app;
}
