export const ACCOUNT = '687443513271';
export const HOME_REGION = 'eu-west-2';
// CloudFront takes a certificate from this region alone.
export const CERTIFICATE_REGION = 'us-east-1';

export const ADDRESS = 'vocabulator.polycode.co.uk';
export const BUCKET = `vocabulator-site-${ACCOUNT}`;
export const STACKS = { zone: 'vocabulator-zone', certificate: 'vocabulator-certificate', signal: 'vocabulator-signal', site: 'vocabulator-site' };
export const TOTALS_TABLE = 'vocabulator-totals';
export const REPORTS_TABLE = 'vocabulator-reports';
export const COUNT_FUNCTION = 'vocabulator-count';
export const REPORT_FUNCTION = 'vocabulator-report';
export const STATS_FUNCTION = 'vocabulator-stats';
export const STATS_KEY = 'vocabulator/stats-key';
export const STATS_HEADER = 'x-stats-key';
export const logOf = name => `/aws/lambda/${name}`;
/** What the API lets through on each route: messages a second, and how many at one moment. A device keeps a message that is refused, and sends it later.
    A visitor sends one message for a visit and one for each event, so 5,000 visitors a day send about 20,000, and about one a second in the evening. */
export const THROTTLE = { count: [2, 20], report: [1, 10], request: [2, 10], stats: [1, 5] };
export const TAGS = { project: 'vocabulator', repository: 'polycode-public/vocabulator' };

// While this is true, each answer asks search engines to leave the site out.
export const PREVIEW = true;
