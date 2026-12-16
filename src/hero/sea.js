import { RED, islandsAt, sea, smooth } from "./field.js";

// The hero background: an open sea of slow, crossing swells with a few
// specks of island, and one small island whose coast is the side view of a
// straw hat — a wide, thin brim and a rounded crown. Its height rises with
// distance inside the coast, so its few contour rings are insets of that
// silhouette. Where the crown meets the brim, the contours are redrawn in a
// muted red: the band. It only shows itself to someone who looks.

// Signed distance to an ellipse (approximate, good enough for contours).
function ellipse(px, py, rx, ry) {
  const k0 = Math.hypot(px / rx, py / ry);
  const k1 = Math.hypot(px / (rx * rx), py / (ry * ry));
  return (k0 * (k0 - 1)) / Math.max(k1, 1e-6);
}

function layout(width, height, narrow) {
  const s = narrow ? 0.3 : 0.52;
  const hat = {
    x: width * (narrow ? 0.8 : 0.845),
    y: height * (narrow ? 0.17 : 0.36),
    tilt: -0.1,
    brimRx: 124 * s,
    brimRy: 20 * s,
    crownRx: 56 * s,
    crownRy: 58 * s,
    crownY: -32 * s, // crown centre, above the brim's
    band: [-30 * s, -16 * s], // band's top and bottom, in hat space
    ramp: 56 * s, // how far inside the coast the rings keep stacking
    scale: s,
  };
  const at = (fx, fy, mounds) => ({
    x: fx * width,
    y: fy * height,
    // The other islands are specks: a ring or two, so the sea stays the
    // subject.
    mounds: mounds.map(([dx, dy, rx, ry, h]) => [
      dx * 0.6,
      dy * 0.6,
      rx * 0.6,
      ry * 0.6,
      h * 0.75,
    ]),
  });
  const islands = narrow
    ? [
        at(0.15, 0.1, [[0, 0, 30, 16, 0.55], [18, 8, 14, 9, 0.3]]),
        at(0.48, 0.06, [[0, 0, 22, 12, 0.5]]),
      ]
    : [
        at(0.09, 0.22, [[0, 0, 36, 18, 0.58], [24, 10, 16, 10, 0.32]]),
        at(0.2, 0.62, [[0, 0, 28, 16, 0.55], [-18, -8, 12, 8, 0.3]]),
        at(0.62, 0.11, [[0, 0, 26, 13, 0.52], [18, 6, 12, 8, 0.3]]),
        at(0.95, 0.72, [[0, 0, 30, 18, 0.55]]),
      ];
  // Phones see a narrow slice of the sea; scale the swells down there so it
  // shows the same rhythm of waves as a wide screen, not one giant curve.
  return { hat, islands, zoom: narrow ? 1.9 : 1 };
}

// Into the hat's own frame: centred on the brim, untilted, the coast given
// a gentle wobble so it reads as shoreline, not a stencil.
function hatSpace(x, y, hat) {
  const dx = x - hat.x;
  const dy = y - hat.y;
  const c = Math.cos(-hat.tilt);
  const s = Math.sin(-hat.tilt);
  const hx = dx * c - dy * s;
  const hy = dx * s + dy * c;
  return [
    hx + 2 * hat.scale * Math.sin(hy * 0.09 + 0.6),
    hy + 1.5 * hat.scale * Math.sin(hx * 0.06 + 1.9),
  ];
}

// The island's height in hat space: a low plateau for the brim, a dome for
// the crown that keeps stacking rings, and a shallow groove where the band
// sits so the contours there run across the crown.
function hatLand(x, y, hat) {
  const [hx, hy] = hatSpace(x, y, hat);
  const s = hat.scale;
  const brimD = ellipse(hx, hy - (0.0007 * hx * hx) / s, hat.brimRx, hat.brimRy);
  const crownD = Math.max(
    ellipse(hx, hy - hat.crownY, hat.crownRx, hat.crownRy),
    hy - 2 * s, // only the part above the brim
  );
  const brim = 0.3 * smooth(6 * s, -10 * s, brimD);
  let crown = 0.78 * smooth(6 * s, -hat.ramp, crownD);
  const [top, bottom] = hat.band;
  const mid = (top + bottom) / 2;
  const groove = Math.exp(-(((hy - mid) / ((bottom - top) * 0.4)) ** 2));
  crown -= 0.14 * groove * smooth(4 * s, -14 * s, crownD);
  // Plain max: a soft one would add a small offset everywhere, which shows
  // as a step in the sea's contours at the edge of the area computed here.
  return { land: Math.max(brim, crown), near: Math.min(brimD, crownD) };
}

function heightAt(x, y, t, geo) {
  const { hat } = geo;
  let h = sea(x * geo.zoom, y * geo.zoom, t) + islandsAt(x, y, geo.islands);
  const reach = hat.brimRx + 60;
  if (Math.abs(x - hat.x) < reach && Math.abs(y - hat.y) < reach) {
    const { land, near } = hatLand(x, y, hat);
    // Calm the sea around it, so the coast stays crisp.
    const calm = smooth(36 * hat.scale, -4, near);
    h = h * (1 - 0.8 * calm) + land;
  }
  return h;
}

function overlay(
  ctx,
  { geo, ink, red, strength, reveal, trace, step, minLevel, maxLevel },
) {
  const { hat } = geo;
  // The band: the hat's contours, again, in red, clipped to a strip just
  // above the brim across the crown.
  ctx.save();
  ctx.translate(hat.x, hat.y);
  ctx.rotate(hat.tilt);
  ctx.beginPath();
  const [top, bottom] = hat.band;
  const half = hat.crownRx + 8 * hat.scale;
  ctx.moveTo(-half, top);
  ctx.quadraticCurveTo(0, top + 5 * hat.scale, half, top);
  ctx.lineTo(half, bottom);
  ctx.quadraticCurveTo(0, bottom + 5 * hat.scale, -half, bottom);
  ctx.closePath();
  ctx.rotate(-hat.tilt);
  ctx.translate(-hat.x, -hat.y);
  ctx.clip();
  ctx.lineWidth = 1;
  // A muted, greyish red: the hat's own red mixed well into the ink.
  const mix = red
    .split(",")
    .map((c, i) => Math.round(0.55 * Number(c) + 0.45 * Number(ink.split(",")[i])))
    .join(", ");
  ctx.strokeStyle = `rgba(${mix}, ${RED * strength * reveal * 0.95})`;
  ctx.beginPath();
  for (let level = minLevel; level < maxLevel; level += step) trace(level);
  ctx.stroke();
  ctx.restore();
}

export default { layout, heightAt, overlay, step: 0.2, cell: 5 };
