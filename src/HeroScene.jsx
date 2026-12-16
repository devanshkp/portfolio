import { useEffect, useRef } from "react";

// The hero background: a faint topographic chart that runs off every edge
// of the page and slowly breathes. Quietly, it's a certain world. A long
// ridge of land runs top to bottom on the right, its highest contours in red;
// a flat channel crosses it from side to side, where the sea is so still its
// contours lie in straight parallel lines either side of a narrow strip of
// moving water, with a few small islands strung along it.

const CELL = 8; // marching-squares grid size, in CSS pixels
const STEP = 0.3; // height between contour lines
const FPS = 24;

// Line strengths, kept below the site's own hairline borders.
const LINE = 0.075;
const RED = 0.2;
const RED_FROM = 1.75; // contours above this height are drawn in red

const easeOut = (t) => 1 - Math.pow(1 - Math.min(Math.max(t, 0), 1), 3);
const smooth = (a, b, x) => {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};

// A few slow, crossing swells for the open sea.
const SWELLS = [
  { kx: 0.0061, ky: 0.0029, w: 0.05, p: 0.4, a: 0.36 },
  { kx: -0.0034, ky: 0.0072, w: -0.04, p: 2.1, a: 0.3 },
  { kx: 0.0102, ky: -0.0047, w: 0.07, p: 4.4, a: 0.17 },
  { kx: 0.0019, ky: 0.0113, w: 0.03, p: 1.3, a: 0.14 },
];

// Islands along the moving strip, unevenly spaced: some alone, some in
// pairs. Each is one or two overlapping mounds, so its outline is lopsided
// rather than a ring. x is a fraction of the canvas width; each mound is
// [dx, dy, rx, ry, height] in px from that point.
const ISLANDS = [
  { x: 0.035, mounds: [[0, 2, 14, 6, 0.5], [9, -2, 7, 5, 0.25]] },
  { x: 0.15, mounds: [[0, -2, 9, 5, 0.45]] },
  { x: 0.3, mounds: [[0, 1, 18, 7, 0.55], [-12, -3, 8, 5, 0.3]] },
  { x: 0.585, mounds: [[0, 3, 12, 6, 0.5]] },
  { x: 0.625, mounds: [[0, -3, 6, 4, 0.35]] },
  { x: 0.925, mounds: [[0, -1, 15, 6, 0.5], [10, 3, 7, 4, 0.3]] },
];

// Two larger landmasses out in the open seas, each a pair of soft mounds:
// [x, y] as fractions of the canvas, then mounds of [dx, dy, rx, ry, height]
// in px. Low enough to read as a few loose rings.
const LANDS = [
  { at: [0.07, 0.14], mounds: [[0, 0, 50, 24, 0.6], [30, 16, 24, 15, 0.35]] },
  { at: [0.93, 0.76], mounds: [[0, 0, 56, 32, 0.65], [-34, -22, 22, 14, 0.35]] },
];

function landsAt(x, y, geo) {
  // Warp the coastlines so they wander instead of tracing ellipses.
  const wx = x + 5 * Math.sin(y * 0.05 + x * 0.015);
  const wy = y + 4 * Math.sin(x * 0.04 + 0.9);
  let h = 0;
  for (const land of LANDS) {
    const ox = wx - land.at[0] * geo.width;
    const oy = wy - land.at[1] * geo.height;
    if (ox < -160 || ox > 160 || oy < -110 || oy > 110) continue;
    for (const [mx, my, rx, ry, mh] of land.mounds) {
      const ix = (ox - mx) / rx;
      const iy = (oy - my) / ry;
      h += mh * Math.exp(-(ix * ix + iy * iy));
    }
  }
  return h;
}

function parseRgb(color) {
  const m = color.match(/\d+(\.\d+)?/g);
  return m ? m.slice(0, 3).join(", ") : "241, 240, 237";
}

function readColors(canvas) {
  const styles = getComputedStyle(canvas);
  return {
    ink: parseRgb(styles.color),
    red: parseRgb(styles.getPropertyValue("--hero-red") || "150, 92, 84"),
    // Light backgrounds need stronger lines to read the same.
    strength: parseFloat(styles.getPropertyValue("--hero-strength")) || 1,
  };
}

// Where the land and the channel sit, for a canvas of this size.
function layout(width, height, narrow) {
  return {
    width,
    height,
    ridgeX: width * (narrow ? 0.9 : 0.8),
    ridgeWidth: narrow ? 48 : 78,
    channelY: height * (narrow ? 0.2 : 0.36),
    lane: narrow ? 16 : 20, // half-width of the moving strip in the middle
    belt: narrow ? 34 : 52, // width of each still band either side
    mountain: narrow ? 46 : 70, // radius of the mountain at the crossing
  };
}

function heightAt(x, y, t, geo) {
  let sea = 0;
  for (const s of SWELLS) {
    sea += s.a * Math.sin(s.kx * x + s.ky * y + s.w * t + s.p);
  }
  sea *= 0.88;

  sea += landsAt(x, y, geo);

  // The ridge meanders, and each coast runs its own way: headlands and bays
  // on one side don't mirror the other.
  const meander = (yy) =>
    geo.ridgeX +
    Math.sin(yy * 0.0062 + 0.8) * 34 +
    Math.sin(yy * 0.017 + t * 0.03) * 9;
  const cx = meander(y);
  const swell = 0.15 * Math.sin(y * 0.009 + 2.2);
  const coast =
    x < cx
      ? swell + 0.26 * Math.sin(y * 0.021 + 0.6)
      : swell + 0.26 * Math.sin(y * 0.017 + 3.1);
  const spread = geo.ridgeWidth * Math.max(1 + coast, 0.4);
  const d = (x - cx) / spread;
  const land = Math.exp(-d * d);

  // Where the channel meets it, the land pinches in around a round
  // mountain, cut by four canals that run out through the land and meet at
  // its summit.
  const mx = x - meander(geo.channelY);
  const my = y - geo.channelY;
  const mr = Math.hypot(mx, my) / geo.mountain;
  const mound = Math.exp(-mr * mr);
  const u = (mx + my) * Math.SQRT1_2;
  const v = (mx - my) * Math.SQRT1_2;
  const canal =
    Math.max(Math.exp(-(u * u) / 160), Math.exp(-(v * v) / 160)) *
    smooth(2.2, 1.2, mr);

  const body = 2.0 * land * (0.9 + 0.1 * Math.sin(y * 0.021));
  const ridge =
    (body * (1 - 0.55 * mound) + 1.5 * mound) * (1 - 0.18 * canal);

  // The channel: still water either side of a narrow moving strip. In the
  // still bands the surface depends on y alone, so its contours run straight.
  const dy = Math.abs(y - geo.channelY);
  const still =
    smooth(geo.lane - 4, geo.lane + 6, dy) *
    (1 - smooth(geo.lane + geo.belt - 8, geo.lane + geo.belt + 10, dy));
  const flat = 0.05 + (dy - geo.lane) * (STEP / 26);
  const lane = 1 - smooth(geo.lane - 4, geo.lane + 6, dy);
  let isles = 0;
  if (lane > 0) {
    // A gentle warp, so the coastlines wobble instead of tracing ellipses.
    const wx = x + 2.5 * Math.sin(y * 0.14 + x * 0.04);
    const wy = y + 1.5 * Math.sin(x * 0.09 + 1.3);
    for (const s of ISLANDS) {
      const ox = wx - s.x * geo.width;
      if (ox < -60 || ox > 60) continue;
      for (const [mx, my, rx, ry, h] of s.mounds) {
        const ix = (ox - mx) / (rx * 1.2);
        const iy = (wy - geo.channelY - my) / (ry * 1.15);
        isles += h * 1.5 * Math.exp(-(ix * ix + iy * iy));
      }
    }
  }
  const open =
    (sea * (1 - 0.6 * lane) + isles * lane) * (1 - still) * (1 - 0.75 * land);
  // The land runs straight through the channel, unbroken.
  const calm = still * (1 - smooth(0.05, 0.4, land));

  return open * (1 - calm) + flat * calm + ridge;
}

export default function HeroScene({ theme, reducedMotion }) {
  const canvasRef = useRef(null);
  const colorRef = useRef({
    ink: "241, 240, 237",
    red: "150, 92, 84",
    strength: 1,
  });
  const redrawRef = useRef(null);

  // Re-read colours whenever the theme flips, and repaint.
  useEffect(() => {
    if (canvasRef.current) {
      colorRef.current = readColors(canvasRef.current);
      redrawRef.current?.();
    }
  }, [theme, reducedMotion]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext("2d");
    colorRef.current = readColors(canvas);

    let width = 0;
    let height = 0;
    let cols = 0;
    let rows = 0;
    let field = new Float32Array(0);
    let frame = 0;
    let lastDraw = 0;
    let visible = true;
    const start = performance.now();

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cols = Math.ceil(width / CELL) + 1;
      rows = Math.ceil(height / CELL) + 1;
      field = new Float32Array(cols * rows);
    };

    const draw = (now) => {
      const { ink, red, strength } = colorRef.current;
      const elapsed = reducedMotion ? 1e5 : now - start;
      const t = reducedMotion ? 0 : elapsed / 1000;
      const reveal = easeOut((elapsed - 150) / 2200);
      const geo = layout(width, height, width < 700);

      for (let j = 0; j < rows; j += 1) {
        for (let i = 0; i < cols; i += 1) {
          field[j * cols + i] = heightAt(i * CELL, j * CELL, t, geo);
        }
      }

      ctx.clearRect(0, 0, width, height);
      ctx.lineWidth = 1;
      ctx.lineCap = "round";

      const lerp = (level, p, q) => (level - p) / (q - p);

      // Marching squares, one path per level.
      for (let level = -0.8; level < 4; level += STEP) {
        ctx.strokeStyle =
          level > RED_FROM
            ? `rgba(${red}, ${RED * strength * reveal * smooth(RED_FROM - 0.05, RED_FROM + 0.3, level)})`
            : `rgba(${ink}, ${LINE * strength * reveal})`;
        ctx.beginPath();
        for (let j = 0; j < rows - 1; j += 1) {
          for (let i = 0; i < cols - 1; i += 1) {
            const a = field[j * cols + i];
            const b = field[j * cols + i + 1];
            const c = field[(j + 1) * cols + i + 1];
            const d = field[(j + 1) * cols + i];
            const idx =
              (a > level ? 8 : 0) |
              (b > level ? 4 : 0) |
              (c > level ? 2 : 0) |
              (d > level ? 1 : 0);
            if (idx === 0 || idx === 15) continue;
            const x = i * CELL;
            const y = j * CELL;
            const T = () => [x + CELL * lerp(level, a, b), y];
            const R = () => [x + CELL, y + CELL * lerp(level, b, c)];
            const B = () => [x + CELL * lerp(level, d, c), y + CELL];
            const L = () => [x, y + CELL * lerp(level, a, d)];
            const seg = (p, q) => {
              const [px, py] = p();
              const [qx, qy] = q();
              ctx.moveTo(px, py);
              ctx.lineTo(qx, qy);
            };
            switch (idx) {
              case 1:
              case 14:
                seg(L, B);
                break;
              case 2:
              case 13:
                seg(B, R);
                break;
              case 3:
              case 12:
                seg(L, R);
                break;
              case 4:
              case 11:
                seg(T, R);
                break;
              case 6:
              case 9:
                seg(T, B);
                break;
              case 7:
              case 8:
                seg(L, T);
                break;
              case 5:
                seg(L, T);
                seg(B, R);
                break;
              case 10:
                seg(T, R);
                seg(L, B);
                break;
              default:
                break;
            }
          }
        }
        ctx.stroke();
      }

      // Let it fall away behind the text and towards the bottom and sides.
      ctx.globalCompositeOperation = "destination-out";
      const fadeDown = ctx.createLinearGradient(0, height * 0.5, 0, height);
      fadeDown.addColorStop(0, "rgba(0, 0, 0, 0)");
      fadeDown.addColorStop(1, "rgba(0, 0, 0, 1)");
      ctx.fillStyle = fadeDown;
      ctx.fillRect(0, 0, width, height);

      const text = ctx.createRadialGradient(
        width * 0.42,
        height * 0.55,
        0,
        width * 0.42,
        height * 0.55,
        Math.max(width * 0.34, 260),
      );
      text.addColorStop(0, "rgba(0, 0, 0, 0.7)");
      text.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = text;
      ctx.fillRect(0, 0, width, height);

      const sides = ctx.createLinearGradient(0, 0, width, 0);
      sides.addColorStop(0, "rgba(0, 0, 0, 0.85)");
      sides.addColorStop(0.18, "rgba(0, 0, 0, 0)");
      sides.addColorStop(0.92, "rgba(0, 0, 0, 0)");
      sides.addColorStop(1, "rgba(0, 0, 0, 0.6)");
      ctx.fillStyle = sides;
      ctx.fillRect(0, 0, width, height);
      ctx.globalCompositeOperation = "source-over";
    };

    // Never park the loop partway through the fade-in, so a load can't freeze
    // on a near-invisible frame. After that, pause while off-screen or hidden.
    const revealing = (now) => now - start < 2600; // fade ends at ~2350ms
    const shouldRun = (now) => revealing(now) || (visible && !document.hidden);

    const loop = (now) => {
      if (now - lastDraw >= 1000 / FPS) {
        lastDraw = now;
        draw(now);
      }
      if (shouldRun(now)) frame = requestAnimationFrame(loop);
    };

    const restart = () => {
      cancelAnimationFrame(frame);
      if (reducedMotion) {
        draw(performance.now());
      } else if (shouldRun(performance.now())) {
        frame = requestAnimationFrame(loop);
      }
    };

    resize();
    restart();
    redrawRef.current = () => draw(performance.now());

    const resizeObserver = new ResizeObserver(() => {
      resize();
      draw(performance.now());
    });
    resizeObserver.observe(canvas);

    // Entries can arrive batched when the page is busy loading; only the last
    // one is current. Reading a stale "not visible" would park the loop.
    const intersection = new IntersectionObserver((entries) => {
      visible = entries[entries.length - 1].isIntersecting;
      restart();
    });
    intersection.observe(canvas);

    document.addEventListener("visibilitychange", restart);

    return () => {
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      intersection.disconnect();
      document.removeEventListener("visibilitychange", restart);
    };
  }, [reducedMotion]);

  return <canvas ref={canvasRef} className="hero-scene" aria-hidden="true" />;
}
