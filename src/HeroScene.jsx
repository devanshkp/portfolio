import { makeHero } from "./hero/engine.jsx";
import scene from "./hero/sea.js";

// The hero background: see ./hero/sea.js for what it draws.
const HeroScene = makeHero(
  scene,
  () =>
    new Worker(new URL("./hero/worker.js", import.meta.url), {
      type: "module",
    }),
);

export default HeroScene;
