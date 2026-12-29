import { fileURLToPath } from 'node:url';
import { Annotations, App, CfnOutput, Duration, Fn, RemovalPolicy, Stack, Tags } from 'aws-cdk-lib';
import { Certificate, CertificateValidation } from 'aws-cdk-lib/aws-certificatemanager';
import {
  AccessLevel, CacheCookieBehavior, CacheHeaderBehavior, CachePolicy, CacheQueryStringBehavior, Distribution, Function as EdgeFunction,
  FunctionCode, FunctionEventType, FunctionRuntime, HeadersReferrerPolicy, HttpVersion, ResponseHeadersPolicy,
  SecurityPolicyProtocol, ViewerProtocolPolicy,
} from 'aws-cdk-lib/aws-cloudfront';
import { S3BucketOrigin } from 'aws-cdk-lib/aws-cloudfront-origins';
import { AaaaRecord, ARecord, PublicHostedZone, RecordTarget } from 'aws-cdk-lib/aws-route53';
import { CloudFrontTarget } from 'aws-cdk-lib/aws-route53-targets';
import { BlockPublicAccess, Bucket, BucketEncryption, ObjectOwnership } from 'aws-cdk-lib/aws-s3';
import { CONTENT_SECURITY_POLICY, PERMISSIONS_POLICY } from './headers.mjs';
import { ACCOUNT, ADDRESS, BUCKET, CERTIFICATE_REGION, HOME_REGION, PREVIEW, STACKS, TAGS } from './settings.mjs';

const YEAR = Duration.days(365);
// A delete keeps the resource. A first create that fails removes it, because a bucket that stayed would hold its fixed name
// and stop the next deploy.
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
    new CfnOutput(this, 'CertificateArn', { value: certificate.certificateArn });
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
        responseHeadersPolicy: this.headersPolicy('Headers', { header: 'Cache-Control', value: 'no-cache', override: true }),
      },
      additionalBehaviors: {
        'packs/*': {
          ...shared,
          cachePolicy: this.cachePolicy('Kept', { minTtl: YEAR, defaultTtl: YEAR, maxTtl: YEAR }),
          // This is what a missing pack gets. It gives way to the header that the function sets on a pack that exists.
          responseHeadersPolicy: this.headersPolicy('PackHeaders', { header: 'Cache-Control', value: 'no-cache', override: false }),
          functionAssociations: [{
            eventType: FunctionEventType.VIEWER_RESPONSE,
            function: new EdgeFunction(this, 'KeepPack', {
              functionName: 'vocabulator-keep-pack',
              runtime: FunctionRuntime.JS_2_0,
              code: FunctionCode.fromFile({ filePath: fileURLToPath(new URL('./keep-pack.js', import.meta.url)) }),
            }),
          }],
        },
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
  const site = new SiteStack(app, STACKS.site, at(HOME_REGION));
  certificate.addStackDependency(zone);
  site.addStackDependency(certificate);
  for (const [key, value] of Object.entries(TAGS)) Tags.of(app).add(key, value);
  return app;
}
