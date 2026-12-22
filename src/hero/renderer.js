// Draws the hero background: a faint contour chart of a height field that
// slowly breathes, with an optional overlay. It only needs a canvas, so it
// runs the same in a worker (see worker.js) or on the page. A scene supplies:
//
//   layout(width, height, narrow)        -> geo, computed once per resize
//   heightAt(x, y, t, geo)               -> surface height
//   fill?(field, cols, rows, cell, t, geo) -> fast path filling the grid
//   overlay?(ctx, frame)                 -> extra drawing, on top
//   step?, cell?, minLevel?, maxLevel?   -> contour spacing and range
//
// frame = { geo, t, width, height, ink, red, strength, reveal, trace, step }
// trace(level) adds that level's contour segments to the current path.
//
// The fades behind the text and towards the bottom and sides are a static CSS
// mask (see .hero-scene), not painted here.

import { LINE, easeOut } from "./field.js";

const FPS = 24;

export function createRenderer(canvas, scene) {
  const CELL = scene.cell ?? 8;
  const STEP = scene.step ?? 0.2;
  const MIN = scene.minLevel ?? -1.2;
  const MAX = scene.maxLevel ?? 3;
  const LEVELS = [];
  for (let level = MIN; level < MAX; level += STEP) LEVELS.push(level);

  const ctx = canvas.getContext("2d");
  const start = performance.now();
  let colors = { ink: "241, 240, 237", red: "150, 92, 84", strength: 1 };
  let reducedMotion = false;
  let running = false;
  let width = 0;
  let height = 0;
  let cols = 0;
  let rows = 0;
  let field = new Float32Array(0);
  let geo = null;
  let frame = 0;
  let lastDraw = 0;

  const lerp = (level, p, q) => (level - p) / (q - p);

  // Marching squares, appended to the current path. One pass over the grid:
  // each cell only visits the levels that actually cross it (levels ascend).
  const traceLevels = (levels) => {
    for (let j = 0; j < rows - 1; j += 1) {
      for (let i = 0; i < cols - 1; i += 1) {
        const a = field[j * cols + i];
        const b = field[j * cols + i + 1];
        const c = field[(j + 1) * cols + i + 1];
        const d = field[(j + 1) * cols + i];
        const low = Math.min(a, b, c, d);
        const high = Math.max(a, b, c, d);
        for (let n = 0; n < levels.length; n += 1) {
          const level = levels[n];
          if (level < low) continue;
          if (level >= high) break;
          const idx =
            (a > level ? 8 : 0) |
            (b > level ? 4 : 0) |
            (c > level ? 2 : 0) |
            (d > level ? 1 : 0);
          const x = i * CELL;
          const y = j * CELL;
          const tx = x + CELL * lerp(level, a, b);
          const ry = y + CELL * lerp(level, b, c);
          const bx = x + CELL * lerp(level, d, c);
          const ly = y + CELL * lerp(level, a, d);
          switch (idx) {
            case 1:
            case 14:
              ctx.moveTo(x, ly);
              ctx.lineTo(bx, y + CELL);
              break;
            case 2:
            case 13:
              ctx.moveTo(bx, y + CELL);
              ctx.lineTo(x + CELL, ry);
              break;
            case 3:
            case 12:
              ctx.moveTo(x, ly);
              ctx.lineTo(x + CELL, ry);
              break;
            case 4:
            case 11:
              ctx.moveTo(tx, y);
              ctx.lineTo(x + CELL, ry);
              break;
            case 6:
            case 9:
              ctx.moveTo(tx, y);
              ctx.lineTo(bx, y + CELL);
              break;
            case 7:
            case 8:
              ctx.moveTo(x, ly);
              ctx.lineTo(tx, y);
              break;
            case 5:
              ctx.moveTo(x, ly);
              ctx.lineTo(tx, y);
              ctx.moveTo(bx, y + CELL);
              ctx.lineTo(x + CELL, ry);
              break;
            case 10:
              ctx.moveTo(tx, y);
              ctx.lineTo(x + CELL, ry);
              ctx.moveTo(x, ly);
              ctx.lineTo(bx, y + CELL);
              break;
            default:
              break;
          }
        }
      }
    }
  };
  const trace = (level) => traceLevels([level]);

  const draw = (now) => {
    if (!geo) return;
    const { ink, red, strength } = colors;
    const elapsed = reducedMotion ? 1e5 : now - start;
    const t = reducedMotion ? (scene.stillTime ?? 0) : elapsed / 1000;
    const reveal = easeOut((elapsed - 150) / 2200);

    if (scene.fill) {
      scene.fill(field, cols, rows, CELL, t, geo);
    } else {
      for (let j = 0; j < rows; j += 1) {
        for (let i = 0; i < cols; i += 1) {
          field[j * cols + i] = scene.heightAt(i * CELL, j * CELL, t, geo);
        }
      }
    }

    ctx.clearRect(0, 0, width, height);
    ctx.lineWidth = 1;
    ctx.lineCap = "round";
    ctx.strokeStyle = `rgba(${ink}, ${LINE * strength * reveal})`;
    ctx.beginPath();
    traceLevels(LEVELS);
    ctx.stroke();

    scene.overlay?.(ctx, {
      geo,
      t,
      width,
      height,
      ink,
      red,
      strength,
      reveal,
      trace,
      step: STEP,
      minLevel: MIN,
      maxLevel: MAX,
    });
  };

  const loop = (now) => {
    if (now - lastDraw >= 1000 / FPS) {
      lastDraw = now;
      draw(now);
    }
    frame = requestAnimationFrame(loop);
  };

  const resize = (size) => {
    ({ width, height } = size);
    canvas.width = Math.round(width * size.dpr);
    canvas.height = Math.round(height * size.dpr);
    ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
    cols = Math.ceil(width / CELL) + 1;
    rows = Math.ceil(height / CELL) + 1;
    field = new Float32Array(cols * rows);
    geo = scene.layout(width, height, width < 700);
  };

  return {
    // Takes any of { size, colors, reducedMotion, running }.
    update(next) {
      if (next.colors) colors = next.colors;
      if (next.reducedMotion !== undefined) reducedMotion = next.reducedMotion;
      if (next.running !== undefined) running = next.running;
      if (next.size) resize(next.size);
      if (next.size || next.colors) draw(performance.now());
      cancelAnimationFrame(frame);
      if (running && !reducedMotion) frame = requestAnimationFrame(loop);
    },
    destroy() {
      cancelAnimationFrame(frame);
    },
  };
}
