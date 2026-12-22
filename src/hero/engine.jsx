import { useEffect, useRef } from "react";
import { createRenderer } from "./renderer.js";

// The React side of the hero background. Drawing the sea takes most of a
// frame on a large high-refresh screen, so sharing a thread with the page made
// the navbar, project and theme animations drop a frame on every redraw. It
// runs in a worker instead, and this only passes on size, colour and
// visibility. Browsers without OffscreenCanvas draw on the page as before.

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

function connect(canvas, scene, createWorker) {
  if (!canvas.transferControlToOffscreen || !window.Worker) {
    return createRenderer(canvas, scene);
  }
  const worker = createWorker();
  const offscreen = canvas.transferControlToOffscreen();
  worker.postMessage({ canvas: offscreen }, [offscreen]);
  return {
    update: (next) => worker.postMessage(next),
    destroy: () => worker.terminate(),
  };
}

export function makeHero(scene, createWorker) {
  function Hero({ theme, reducedMotion }) {
    const hostRef = useRef(null);
    const rendererRef = useRef(null);

    useEffect(() => {
      const host = hostRef.current;
      // A canvas can only be handed to a worker once, so each run of this
      // effect makes its own rather than reusing one React rendered.
      const canvas = document.createElement("canvas");
      host.append(canvas);
      const renderer = connect(canvas, scene, createWorker);
      rendererRef.current = renderer;

      let visible = true;
      const updateRunning = () =>
        renderer.update({ running: visible && !document.hidden });
      const measure = () => ({
        width: host.clientWidth,
        height: host.clientHeight,
        dpr: Math.min(window.devicePixelRatio || 1, 2),
      });

      renderer.update({
        size: measure(),
        colors: readColors(host),
        reducedMotion: Boolean(reducedMotion),
        running: !document.hidden,
      });

      const resizeObserver = new ResizeObserver(() =>
        renderer.update({ size: measure() }),
      );
      resizeObserver.observe(host);
      const intersection = new IntersectionObserver((entries) => {
        visible = entries[entries.length - 1].isIntersecting;
        updateRunning();
      });
      intersection.observe(host);
      document.addEventListener("visibilitychange", updateRunning);

      return () => {
        rendererRef.current = null;
        resizeObserver.disconnect();
        intersection.disconnect();
        document.removeEventListener("visibilitychange", updateRunning);
        renderer.destroy();
        canvas.remove();
      };
    }, [reducedMotion]);

    useEffect(() => {
      rendererRef.current?.update({ colors: readColors(hostRef.current) });
    }, [theme]);

    return <div ref={hostRef} className="hero-scene" aria-hidden="true" />;
  }

  return Hero;
}
