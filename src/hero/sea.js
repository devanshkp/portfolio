import { islandsAt, sea, SWELLS } from "./field.js";

// The hero background: an open sea of slow, crossing swells, with a few
// finer swells woven through for texture, and islands sprinkled across it.
// Some islands are specks, a ring or two. Others are only hints, sitting
// right at the waterline: as the swells rise and fall they surface as a
// single small ring, then slip back under, so the scatter is never quite
// the same twice.

// Finer, slower swells woven through the open sea's, for texture.
const DETAIL = [
  { kx: 0.0172, ky: 0.0061, w: 0.09, p: 0.9, a: 0.07 },
  { kx: -0.0083, ky: 0.0198, w: -0.07, p: 3.6, a: 0.06 },
];

// Islands as fractions of the canvas, then mounds of [dx, dy, rx, ry, h] in
// px. Specks peak around 0.45-0.6; hints around 0.2-0.3, which only clears
// a contour where the sea beneath happens to be high.
const WIDE = [
  // Specks.
  { at: [0.08, 0.2], mounds: [[0, 0, 22, 12, 0.55], [14, 6, 10, 7, 0.28]] },
  { at: [0.21, 0.66], mounds: [[0, 0, 16, 10, 0.5]] },
  { at: [0.58, 0.09], mounds: [[0, 0, 18, 9, 0.5], [-11, 4, 8, 6, 0.25]] },
  { at: [0.84, 0.3], mounds: [[0, 0, 20, 12, 0.58], [12, -7, 9, 7, 0.3]] },
  { at: [0.95, 0.68], mounds: [[0, 0, 15, 10, 0.48]] },
  // Hints.
  { at: [0.15, 0.42], mounds: [[0, 0, 12, 8, 0.26]] },
  { at: [0.33, 0.12], mounds: [[0, 0, 10, 7, 0.24]] },
  { at: [0.73, 0.16], mounds: [[0, 0, 13, 8, 0.27]] },
  { at: [0.77, 0.62], mounds: [[0, 0, 11, 7, 0.24]] },
  { at: [0.91, 0.12], mounds: [[0, 0, 9, 6, 0.22]] },
  { at: [0.04, 0.55], mounds: [[0, 0, 10, 7, 0.24]] },
];

const NARROW = [
  { at: [0.12, 0.12], mounds: [[0, 0, 14, 8, 0.52], [9, 4, 7, 5, 0.26]] },
  { at: [0.78, 0.2], mounds: [[0, 0, 13, 8, 0.52]] },
  { at: [0.45, 0.06], mounds: [[0, 0, 8, 5, 0.24]] },
  { at: [0.92, 0.07], mounds: [[0, 0, 7, 5, 0.22]] },
  { at: [0.3, 0.26], mounds: [[0, 0, 8, 5, 0.24]] },
];

function layout(width, height, narrow) {
  const islands = (narrow ? NARROW : WIDE).map((isle) => ({
    x: isle.at[0] * width,
    y: isle.at[1] * height,
    mounds: isle.mounds,
  }));
  // Phones see a narrow slice of the sea; scale the swells down there so it
  // shows the same rhythm of waves as a wide screen, not one giant curve.
  return { islands, zoom: narrow ? 1.9 : 1 };
}

function heightAt(x, y, t, geo) {
  const zx = x * geo.zoom;
  const zy = y * geo.zoom;
  let h = sea(zx, zy, t);
  for (const s of DETAIL) {
    h += s.a * Math.sin(s.kx * zx + s.ky * zy + s.w * t + s.p);
  }
  return h + islandsAt(x, y, geo.islands, 60);
}

// Every swell is a plane wave, sin(kx*x + ky*y + w*t + p), which splits as
// sin(X)cos(Y) + cos(X)sin(Y): a per-column part fixed per resize and a
// per-row part that moves with t. The islands never move. So a frame costs a
// multiply-add per wave per point instead of ~10 sin() calls, giving the
// same surface as heightAt.
const WAVES = [
  ...SWELLS.map((s) => ({ ...s, a: s.a * 0.72 })),
  ...DETAIL,
];

const caches = new WeakMap();

function prepare(cols, rows, cell, geo) {
  const base = new Float32Array(cols * rows);
  for (let j = 0; j < rows; j += 1) {
    for (let i = 0; i < cols; i += 1) {
      base[j * cols + i] = islandsAt(i * cell, j * cell, geo.islands, 60);
    }
  }
  const columns = WAVES.map((s) => {
    const sin = new Float32Array(cols);
    const cos = new Float32Array(cols);
    for (let i = 0; i < cols; i += 1) {
      const x = s.kx * i * cell * geo.zoom;
      sin[i] = Math.sin(x);
      cos[i] = Math.cos(x);
    }
    return { sin, cos };
  });
  return { cols, rows, cell, base, columns };
}

function fill(field, cols, rows, cell, t, geo) {
  let cache = caches.get(geo);
  if (!cache || cache.cols !== cols || cache.rows !== rows || cache.cell !== cell) {
    cache = prepare(cols, rows, cell, geo);
    caches.set(geo, cache);
  }
  field.set(cache.base);
  WAVES.forEach((s, n) => {
    const { sin, cos } = cache.columns[n];
    for (let j = 0; j < rows; j += 1) {
      const y = s.ky * j * cell * geo.zoom + s.w * t + s.p;
      const as = s.a * Math.sin(y);
      const ac = s.a * Math.cos(y);
      const row = j * cols;
      for (let i = 0; i < cols; i += 1) {
        field[row + i] += sin[i] * ac + cos[i] * as;
      }
    }
  });
}

export default { layout, heightAt, fill, step: 0.17, cell: 7 };
