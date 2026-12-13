import { useEffect, useRef } from "react";

// The hero art: a small orbital system drawn on canvas, quietly laid out
// like a certain world map. The dashed middle orbit sits in a faint band
// with calm water either side; a red ring crosses it at right angles, meeting
// it at two points. The core is a small glass bulb, banded like a tiny
// orbit, whose floating needle locks onto the ringed outer planet.

// Orbits are circles tilted away from the viewer (tilt, radians from face-on)
// and rotated in the picture plane (rot). Radii are relative to `unit`.
const ORBITS = [
  {
    r: 0.34,
    tilt: 1.1,
    rot: -0.3,
    speed: 0.34,
    dash: false,
    bodies: [{ phase: 0.6, size: 1.6 }],
  },
  {
    r: 0.6,
    tilt: 1.16,
    rot: -0.22,
    speed: 0.2,
    dash: true,
    bodies: [{ phase: 2.6, size: 2.1 }],
  },
  {
    r: 0.86,
    tilt: 1.12,
    rot: -0.34,
    speed: 0.12,
    dash: false,
    bodies: [{ phase: 4.2, size: 2.6, ring: true, beacon: true }],
  },
];

// Faint rings either side of the middle orbit, and the ring that crosses it
// at right angles. `heading` is where, along the middle orbit, the two meet.
const BELTS = [0.54, 0.66];
const CROSS = { heading: 1.3 };

const SEGMENTS = 160;
const TRAIL = 0.7;
const TAU = Math.PI * 2;
const CORE = { x: 0.58, y: 0.5 };

function seededStars(count) {
  let seed = 11;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  return Array.from({ length: count }, () => ({
    x: rand(),
    y: rand(),
    size: 0.45 + rand() * 0.65,
    base: 0.2 + rand() * 0.45,
    freq: 0.3 + rand() * 1.1,
    phase: rand() * TAU,
  }));
}

const STARS = seededStars(34);

const easeOut = (t) => 1 - Math.pow(1 - Math.min(Math.max(t, 0), 1), 3);
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

function parseRgb(color) {
  const m = color.match(/\d+(\.\d+)?/g);
  return m ? m.slice(0, 3).join(", ") : "241, 240, 237";
}

function readColors(canvas) {
  const styles = getComputedStyle(canvas);
  return {
    ink: parseRgb(styles.color),
    red: parseRgb(styles.getPropertyValue("--hero-red") || "184, 72, 62"),
    bg: parseRgb(styles.getPropertyValue("--bg-rgb") || "10, 10, 10"),
  };
}

export default function HeroScene({ theme, reducedMotion }) {
  const canvasRef = useRef(null);
  const colorRef = useRef({ ink: "241, 240, 237", red: "184, 72, 62" });
  const redrawRef = useRef(null);

  // Re-read colours whenever the theme flips (and repaint the static frame
  // when the animation loop isn't running).
  useEffect(() => {
    if (canvasRef.current) {
      colorRef.current = readColors(canvasRef.current);
      if (reducedMotion) redrawRef.current?.();
    }
  }, [theme, reducedMotion]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext("2d");
    colorRef.current = readColors(canvas);

    let width = 0;
    let height = 0;
    let frame = 0;
    let visible = true;
    const start = performance.now();
    const pointer = { x: 0, y: 0 };
    const eased = { x: 0, y: 0 };
    // Needle state: starts pointing north, then swings to find its heading.
    const needle = { angle: -Math.PI / 2, velocity: 0 };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const draw = (now) => {
      const { ink, red, bg } = colorRef.current;
      const getBg = () => bg;
      const elapsed = reducedMotion ? 1e5 : now - start;
      const time = reducedMotion ? 0 : elapsed / 1000;
      const reveal = easeOut((elapsed - 250) / 1900);
      const crossIn = easeOut((elapsed - 900) / 1800);
      const bodyIn = easeOut((elapsed - 1400) / 900);
      const rgba = (alpha) => `rgba(${ink}, ${alpha})`;

      eased.x += (pointer.x - eased.x) * 0.045;
      eased.y += (pointer.y - eased.y) * 0.045;

      const unit = width * 0.34;
      const cx = width * CORE.x + eased.x * 8;
      const cy = height * CORE.y + eased.y * 5;
      const tiltOff = eased.y * 0.1;
      const rotOff = eased.x * 0.06;

      ctx.clearRect(0, 0, width, height);

      for (const star of STARS) {
        const twinkle = reducedMotion
          ? 1
          : 0.55 + 0.45 * Math.sin(time * star.freq + star.phase);
        ctx.fillStyle = rgba(star.base * twinkle * 0.34 * reveal);
        ctx.beginPath();
        ctx.arc(
          star.x * width - eased.x * 4,
          star.y * height - eased.y * 2.5,
          star.size,
          0,
          TAU,
        );
        ctx.fill();
      }

      const point = (orbit, angle) => {
        const r = orbit.r * unit;
        const x0 = Math.cos(angle) * r;
        const y0 = Math.sin(angle) * r * Math.cos(orbit.tilt + tiltOff);
        const rot = orbit.rot + rotOff;
        const c = Math.cos(rot);
        const s = Math.sin(rot);
        return [cx + x0 * c - y0 * s, cy + x0 * s + y0 * c, Math.sin(angle)];
      };

      // A great circle at right angles to the middle orbit's plane, sharing
      // its centre and radius, so the two meet at exactly two points.
      const grand = ORBITS[1];
      const crossRing = {
        point: (angle) => {
          const r = grand.r * unit;
          const t = grand.tilt + tiltOff;
          const X = Math.cos(angle) * Math.cos(CROSS.heading) * r;
          const Y = Math.cos(angle) * Math.sin(CROSS.heading) * r;
          const Z = Math.sin(angle) * r;
          const y1 = Y * Math.cos(t) - Z * Math.sin(t);
          const depth = Y * Math.sin(t) + Z * Math.cos(t);
          const rot = grand.rot + rotOff;
          const c = Math.cos(rot);
          const s = Math.sin(rot);
          return [cx + X * c - y1 * s, cy + X * s + y1 * c, depth];
        },
      };

      const tracePath = (project, front, progress) => {
        ctx.beginPath();
        const limit = SEGMENTS * progress;
        let drawing = false;
        for (let k = 0; k <= limit; k += 1) {
          const [x, y, z] = project(Math.PI + (k / SEGMENTS) * TAU);
          if (z >= 0 === front) {
            if (drawing) ctx.lineTo(x, y);
            else ctx.moveTo(x, y);
            drawing = true;
          } else {
            drawing = false;
          }
        }
      };

      const strokeCross = (front) => {
        if (crossIn <= 0) return;
        const k = front ? 1 : 0.35;
        ctx.save();
        ctx.lineCap = "round";
        ctx.strokeStyle = `rgba(${red}, ${0.3 * k * crossIn})`;
        ctx.lineWidth = 1;
        tracePath(crossRing.point, front, crossIn);
        ctx.stroke();
        // Where the red ring meets the middle orbit.
        for (const a of [CROSS.heading, CROSS.heading + Math.PI]) {
          const [x, y, z] = point(grand, a);
          if (z >= 0 !== front) continue;
          ctx.fillStyle = `rgba(${red}, ${0.45 * k * crossIn})`;
          ctx.beginPath();
          ctx.arc(x, y, 1.4, 0, TAU);
          ctx.fill();
        }
        ctx.restore();
      };

      const strokeRing = (orbit, front, color, alpha, progress, dash) => {
        ctx.save();
        ctx.lineWidth = 1;
        ctx.setLineDash(dash ? [2, 6] : []);
        ctx.strokeStyle = `rgba(${color}, ${front ? alpha : alpha * 0.33})`;
        ctx.beginPath();
        const limit = SEGMENTS * progress;
        let drawing = false;
        for (let k = 0; k <= limit; k += 1) {
          const [x, y, z] = point(orbit, Math.PI + (k / SEGMENTS) * TAU);
          if (z >= 0 === front) {
            if (drawing) ctx.lineTo(x, y);
            else ctx.moveTo(x, y);
            drawing = true;
          } else {
            drawing = false;
          }
        }
        ctx.stroke();
        ctx.restore();
      };

      let beacon = null;

      const drawBodies = (front) => {
        for (const orbit of ORBITS) {
          for (const body of orbit.bodies) {
            const angle = body.phase + time * orbit.speed;
            const [x, y, z] = point(orbit, angle);
            if (body.beacon) beacon = [x, y];
            if (bodyIn <= 0 || z >= 0 !== front) continue;
            const depth = (z + 1) / 2;

            ctx.save();
            ctx.lineWidth = 1;
            ctx.lineCap = "round";
            const steps = 16;
            let prev = point(orbit, angle - TRAIL);
            for (let i = 1; i <= steps; i += 1) {
              const p = point(orbit, angle - TRAIL + (TRAIL * i) / steps);
              ctx.strokeStyle = rgba(
                (i / steps) ** 2 * 0.3 * bodyIn * (0.4 + 0.6 * depth),
              );
              ctx.beginPath();
              ctx.moveTo(prev[0], prev[1]);
              ctx.lineTo(p[0], p[1]);
              ctx.stroke();
              prev = p;
            }
            ctx.restore();

            const size = body.size * (0.8 + 0.3 * depth);
            ctx.fillStyle = rgba((0.28 + 0.34 * depth) * bodyIn);
            ctx.beginPath();
            ctx.arc(x, y, size, 0, TAU);
            ctx.fill();

            if (body.ring) {
              ctx.strokeStyle = rgba(0.2 * bodyIn * (0.5 + 0.5 * depth));
              ctx.beginPath();
              ctx.ellipse(x, y, size + 4.5, (size + 4.5) * 0.42, -0.35, 0, TAU);
              ctx.stroke();
            }
          }
        }
      };

      // Back halves first, then the core, then front halves.
      const belts = BELTS.map((r) => ({ r, tilt: grand.tilt, rot: grand.rot }));
      belts.forEach((belt) => strokeRing(belt, false, ink, 0.1, reveal, true));
      strokeCross(false);
      ORBITS.forEach((orbit) =>
        strokeRing(orbit, false, ink, 0.22, reveal, orbit.dash),
      );
      drawBodies(false);

      // Core: a small glass bulb with a band around its base. The band is
      // drawn like a tiny orbit (same tilt and rotation as the inner ring),
      // passing behind the glass and back out in front.
      const bx = cx;
      const by = cy;
      const bulb = 7;
      const inner = ORBITS[0];
      const band = {
        y: by + 3.2,
        rx: 12.5,
        ry: 12.5 * Math.cos(inner.tilt + tiltOff),
        rot: inner.rot + rotOff,
      };
      const bandArc = (from, to, alpha) => {
        ctx.strokeStyle = rgba(alpha * reveal);
        ctx.beginPath();
        ctx.ellipse(bx, band.y, band.rx, band.ry, band.rot, from, to);
        ctx.stroke();
      };

      bandArc(Math.PI, TAU, 0.14);

      ctx.fillStyle = `rgb(${getBg()})`;
      ctx.beginPath();
      ctx.arc(bx, by, bulb, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = rgba(0.4 * reveal);
      ctx.stroke();

      // Needle: a damped spring towards the beacon planet.
      if (beacon) {
        const target = Math.atan2(beacon[1] - by, beacon[0] - bx);
        if (reducedMotion) {
          needle.angle = target;
        } else if (bodyIn > 0) {
          needle.velocity += wrapAngle(target - needle.angle) * 0.018;
          needle.velocity *= 0.9;
          needle.angle += needle.velocity;
        }
      }
      const tremble = reducedMotion ? 0 : Math.sin(time * 2.3) * 0.015;
      const heading = needle.angle + tremble;
      const nx = Math.cos(heading);
      const ny = Math.sin(heading);
      const len = 4.8;
      const half = 1.2;
      ctx.fillStyle = rgba(0.55 * reveal);
      ctx.beginPath();
      ctx.moveTo(bx + nx * len, by + ny * len);
      ctx.lineTo(bx - ny * half, by + nx * half);
      ctx.lineTo(bx + ny * half, by - nx * half);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = rgba(0.3 * reveal);
      ctx.beginPath();
      ctx.moveTo(bx - ny * half, by + nx * half);
      ctx.lineTo(bx - nx * len, by - ny * len);
      ctx.lineTo(bx + ny * half, by - nx * half);
      ctx.stroke();

      // Near side of the band, in front of the glass.
      bandArc(0, Math.PI, 0.3);

      belts.forEach((belt) => strokeRing(belt, true, ink, 0.1, reveal, true));
      strokeCross(true);
      ORBITS.forEach((orbit) =>
        strokeRing(orbit, true, ink, 0.22, reveal, orbit.dash),
      );
      drawBodies(true);
    };

    const loop = (now) => {
      draw(now);
      if (visible && !document.hidden) frame = requestAnimationFrame(loop);
    };

    const restart = () => {
      cancelAnimationFrame(frame);
      if (reducedMotion) {
        draw(performance.now());
      } else if (visible && !document.hidden) {
        frame = requestAnimationFrame(loop);
      }
    };

    // The scene leans towards the cursor only when it's nearby; further
    // away the pull fades out and it drifts back to rest.
    const onPointer = (event) => {
      const rect = canvas.getBoundingClientRect();
      const dx = event.clientX - (rect.left + rect.width * CORE.x);
      const dy = event.clientY - (rect.top + rect.height * CORE.y);
      const falloff = Math.max(0, 1 - Math.hypot(dx, dy) / 520) ** 2;
      const clamp = (v) => Math.max(-1, Math.min(1, v));
      pointer.x = clamp(dx / 360) * 0.5 * falloff;
      pointer.y = clamp(dy / 360) * 0.5 * falloff;
    };

    resize();
    restart();
    redrawRef.current = () => draw(performance.now());

    const resizeObserver = new ResizeObserver(() => {
      resize();
      if (reducedMotion) draw(performance.now());
    });
    resizeObserver.observe(canvas);

    const intersection = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      restart();
    });
    intersection.observe(canvas);

    document.addEventListener("visibilitychange", restart);
    if (!reducedMotion) {
      window.addEventListener("pointermove", onPointer, { passive: true });
    }

    return () => {
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      intersection.disconnect();
      document.removeEventListener("visibilitychange", restart);
      window.removeEventListener("pointermove", onPointer);
    };
  }, [reducedMotion]);

  return <canvas ref={canvasRef} className="hero-scene" aria-hidden="true" />;
}
