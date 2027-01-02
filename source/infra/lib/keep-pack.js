// CloudFront runs this for a pack or a large file that exists, and for a part of one. It does not run a viewer-response function for a status of 400 or more, so a
// browser never keeps "missing" for a year. It writes no log.
function handler(event) {
  var response = event.response;
  response.headers['cache-control'] = { value: 'public, max-age=31536000, immutable' };
  return response;
}
