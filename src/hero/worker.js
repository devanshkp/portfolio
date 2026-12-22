import { createRenderer } from "./renderer.js";
import scene from "./sea.js";

// Draws the hero off the main thread. The first message hands over the canvas;
// every later one is a renderer update.
let renderer = null;

self.onmessage = ({ data }) => {
  if (data.canvas) renderer = createRenderer(data.canvas, scene);
  else renderer.update(data);
};
