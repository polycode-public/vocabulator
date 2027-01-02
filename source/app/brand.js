// One base colour in, a full light and dark palette out. Text contrast is held at 4.5:1 or better.
const lin = v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, gam = v => v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055;
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
function toLch(h) { const [r, g, b] = rgb(h).map(lin), l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, B = .0259040371 * l + .7827717662 * m - .808675766 * s; return [.2104542553 * l + .793617785 * m - .0040720468 * s, Math.hypot(A, B), Math.atan2(B, A)]; }
function hex(L, C, H) { for (let c = C; ; c -= .004) { const a = Math.max(0, c) * Math.cos(H), b = Math.max(0, c) * Math.sin(H), l = (L + .3963377774 * a + .2158037573 * b) ** 3, m = (L - .1055613458 * a - .0638541728 * b) ** 3, s = (L - .0894841775 * a - 1.291485548 * b) ** 3;
  const v = [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s]; if (c <= 0 || v.every(x => x >= -.001 && x <= 1.001)) return '#' + v.map(x => Math.round(Math.min(1, Math.max(0, gam(Math.max(0, x)))) * 255).toString(16).padStart(2, '0')).join(''); } }
const lum = h => { const [r, g, b] = rgb(h).map(lin); return .2126 * r + .7152 * g + .0722 * b; };
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
export function palette(base) {
  if (!/^#[0-9a-f]{6}$/i.test(base)) throw Error('not a colour'); const [L0, C0, H] = toLch(base), c = k => Math.min(C0, k), at = (l, k) => hex(l, c(k), H);
  const v = { bg: ['#ffffff', at(.17, .03)], ink: [at(.25, .07), at(.94, .025)], soft: [at(.45, .05), at(.78, .045)], pink: [at(.85, .1), at(.37, .1)], onpink: [at(.25, .07), at(.95, .025)], pale: [at(.96, .025), at(.23, .04)], line: [at(.87, .05), at(.36, .05)], okbg: [at(.94, .04), at(.29, .06)], plum: [at(.27, .09), at(.27, .09)] };
  const seek = (l, step, bgs) => { for (; l > .05 && l < .99; l += step) { const h = hex(l, C0, H); if (bgs.every(b => contrast(h, b) >= 4.6)) return h; } return hex(l, C0, H); };
  v.blue = [seek(Math.min(L0, .62), -.01, ['#ffffff', v.pale[0], v.okbg[0]]), seek(Math.max(L0, .6), .01, [v.bg[1], v.pale[1], v.okbg[1]])]; v.onblue = ['#ffffff', v.bg[1]]; return v;
}
/** The palette as CSS, for light and for dark. light-dark() would be one list, and a browser of 2023 does not know it. */
export const css = v => { const list = i => `:root{${Object.entries(v).map(([k, pair]) => `--${k}:${pair[i]}`).join(';')}}`; return `${list(0)}@media(prefers-color-scheme:dark){${list(1)}}`; };
