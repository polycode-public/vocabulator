// What the functions behind /signal share: one route for each address, one shape of answer, and one line for a fault.
// An event holds the visitor's address in its headers, and a body can hold what a learner typed, so nothing here logs either.
const LONGEST = 2000;
export const reply = (statusCode, body = '', more = {}) => ({ statusCode, headers: { 'cache-control': 'no-store', ...more }, body });

/** `routes` holds { read, act } under 'POST /signal/…'. `read` turns the message into what `act` keeps, and throws when it is not right. `act` gives the status. */
export const serve = routes => async event => {
  try {
    const route = routes[`${event.requestContext?.http?.method} ${event.rawPath}`];
    if (!route) return reply(404);
    const body = event.isBase64Encoded ? Buffer.from(event.body ?? '', 'base64').toString() : event.body ?? '';
    if (body.length > LONGEST) return reply(413);
    let message;
    try { message = route.read(JSON.parse(body)); } catch { return reply(400); }
    return reply(await route.act(message));
  } catch (error) {
    console.error(error.name);
    return reply(500);
  }
};
