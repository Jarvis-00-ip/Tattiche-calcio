// Punto d'ingresso unico del motore. Le pagine importano solo da qui.
export { compileScene } from './scene.js';
export { createView, viewAspect, PITCH, COLORS, VIEWS } from './pitch.js';
export { drawFrame } from './draw.js';
export { SceneAnimation, mount } from './player.js';
export * as geometry from './geometry.js';
