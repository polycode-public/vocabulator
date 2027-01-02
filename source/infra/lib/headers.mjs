const POLICY = {
  'default-src': "'none'",
  // 'wasm-unsafe-eval' lets the speech model's runtime compile its WebAssembly. It does not let a text run as a script.
  'script-src': "'self' 'wasm-unsafe-eval' https://www.youtube.com",
  // The app sets colours and widths in style attributes, and a brand's palette in a style element.
  'style-src': "'self' 'unsafe-inline'",
  'font-src': "'self'",
  'img-src': "'self' data: blob: https://i.ytimg.com",
  'connect-src': "'self'",
  'frame-src': 'https://www.youtube-nocookie.com',
  'media-src': "'self' blob:",
  'manifest-src': "'self'",
  'worker-src': "'self'",
  'base-uri': "'none'",
  'form-action': "'none'",
  // No partner is live. A partner's origin goes here when its embedded lessons start.
  'frame-ancestors': "'none'",
};

export const CONTENT_SECURITY_POLICY = Object.entries(POLICY).map(([name, value]) => `${name} ${value}`).join('; ');

export const PERMISSIONS_POLICY = 'microphone=(self)';
