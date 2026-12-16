import { useEffect, useRef } from "react";

// The hero background's engine: a faint contour chart of a height field that
// slowly breathes, with an optional overlay, faded behind the copy and
// towards the bottom and sides. A scene supplies:
//
//   layout(width, height, narrow)        -> geo, computed once per resize
//   heightAt(x, y, t, geo)               -> surface height
//   overlay?(ctx, frame)                 -> extra drawing, under the masks
//   step?, cell?, minLevel?, maxLevel?   -> contour spacing and range
//
// frame = { geo, t, width, height, ink, red, strength, reveal, trace, step }
// trace(level) adds that level's contour segments to the current path.

import { LINE, easeOut } from "./field.js";

function parseRgb(color) {
  const m = color.match(/\d+(\.\d+)?/g);
  return m ? m.slice(0, 3).join(", ") : "241, 240, 237";
}

function readColors(canvas) {
  const styles = getComputedStyle(canvas);
  return {
    ink: parseRgb(styles.color),
    red: parseRgb(styles.getPropertyValue("--hero-red") || "150, 92, 84"),
    strength: parseFloat(styles.getPropertyValue("--hero-strength")) || 1,
  };
}

export function makeHero(scene) {
  const CELL = scene.cell ?? 8;
  const STEP = scene.step ?? 0.2;
  const MIN = scene.minLevel ?? -1.2;
  const MAX = scene.maxLevel ?? 3;
  const FPS = 24;

  function Hero({ theme, reducedMotion }) {
    const canvasRef = useRef(null);
    const colorRef = useRef({ ink: "241, 240, 237", red: "150, 92, 84", strength: 1 });
    const redrawRef = useRef(null);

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
      let geo = null;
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
        geo = scene.layout(width, height, width < 700);
      };

      const lerp = (level, p, q) => (level - p) / (q - p);

      // Marching squares for one level, appended to the current path.
      const trace = (level) => {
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
      };

      const draw = (now) => {
        const { ink, red, strength } = colorRef.current;
        const elapsed = reducedMotion ? 1e5 : now - start;
        const t = reducedMotion ? (scene.stillTime ?? 0) : elapsed / 1000;
        const reveal = easeOut((elapsed - 150) / 2200);

        for (let j = 0; j < rows; j += 1) {
          for (let i = 0; i < cols; i += 1) {
            field[j * cols + i] = scene.heightAt(i * CELL, j * CELL, t, geo);
          }
        }

        ctx.clearRect(0, 0, width, height);
        ctx.lineWidth = 1;
        ctx.lineCap = "round";
        ctx.strokeStyle = `rgba(${ink}, ${LINE * strength * reveal})`;
        ctx.beginPath();
        for (let level = MIN; level < MAX; level += STEP) trace(level);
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

      const revealing = (now) => now - start < 2600;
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

  return Hero;
}
