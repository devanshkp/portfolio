// Pure height-field helpers for the hero background.

export const LINE = 0.075;
export const RED = 0.2;

export const easeOut = (t) =>
  1 - Math.pow(1 - Math.min(Math.max(t, 0), 1), 3);
export const smooth = (a, b, x) => {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};

// The open sea: a few slow, crossing swells.
const SWELLS = [
  { kx: 0.0061, ky: 0.0029, w: 0.05, p: 0.4, a: 0.36 },
  { kx: -0.0034, ky: 0.0072, w: -0.04, p: 2.1, a: 0.3 },
  { kx: 0.0102, ky: -0.0047, w: 0.07, p: 4.4, a: 0.17 },
  { kx: 0.0019, ky: 0.0113, w: 0.03, p: 1.3, a: 0.14 },
  { kx: -0.0141, ky: -0.0088, w: -0.06, p: 5.2, a: 0.08 },
];

export function sea(x, y, t) {
  let h = 0;
  for (const s of SWELLS) {
    h += s.a * Math.sin(s.kx * x + s.ky * y + s.w * t + s.p);
  }
  return h * 0.72;
}

// Islands made of a few overlapping mounds, with a gentle warp so their
// coastlines wander. Each island: { x, y, mounds: [[dx, dy, rx, ry, h]] },
// positions in px.
export function islandsAt(x, y, islands, reach = 140) {
  const wx = x + 4 * Math.sin(y * 0.07 + x * 0.02);
  const wy = y + 3 * Math.sin(x * 0.06 + 0.9);
  let h = 0;
  for (const isle of islands) {
    const ox = wx - isle.x;
    const oy = wy - isle.y;
    if (ox < -reach || ox > reach || oy < -reach || oy > reach) continue;
    for (const [mx, my, rx, ry, mh] of isle.mounds) {
      const ix = (ox - mx) / rx;
      const iy = (oy - my) / ry;
      h += mh * Math.exp(-(ix * ix + iy * iy));
    }
  }
  return h;
}

