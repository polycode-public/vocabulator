export const ACCOUNT = '687443513271';
export const HOME_REGION = 'eu-west-2';
// CloudFront takes a certificate from this region alone.
export const CERTIFICATE_REGION = 'us-east-1';

export const ADDRESS = 'vocabulator.polycode.co.uk';
export const BUCKET = `vocabulator-site-${ACCOUNT}`;
export const STACKS = { zone: 'vocabulator-zone', certificate: 'vocabulator-certificate', signal: 'vocabulator-signal', site: 'vocabulator-site' };
export const TOTALS_TABLE = 'vocabulator-totals';
export const COUNT_FUNCTION = 'vocabulator-count';
export const COUNT_LOG = `/aws/lambda/${COUNT_FUNCTION}`;
export const TAGS = { project: 'vocabulator', repository: 'polycode-public/vocabulator' };

// While this is true, each answer asks search engines to leave the site out.
export const PREVIEW = true;
