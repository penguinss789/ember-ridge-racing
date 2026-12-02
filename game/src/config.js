// Every tuning number and colour for Ember Ridge Grand Prix, in one place.
// The world is a 2200x1500 mountain circuit; the renderer follows the player
// with a cover-scale camera, so no rule below depends on the window size.

export const STEP = 1 / 60;
export const TOTAL_LAPS = 3;
export const WORLD = { width: 2200, height: 1500 };

/** Road half-width in world units; the kerb/wall band sits just outside it. */
export const TRACK = { halfWidth: 72, wallBand: 34 };

export const RACE = {
  gridGap: 64,
  gridLateral: 38,
  countdownSeconds: 3.2,
  /** km/h shown for one world unit per second. */
  kmhPerUnit: 0.52,
};

/** One car shape: colour, silhouette, and handling. No two cars share a shape. */
export const CAR_DEFS = [
  { name: 'Ember',  colour: '#ff5a1f', dark: '#c23a08', shape: 'openwheel', topSpeed: 668, accel: 470, steer: 2.75, grip: 9.0, skill: 1.0,  length: 46, width: 22 },
  { name: 'Comet',  colour: '#19b8d8', dark: '#0d7d99', shape: 'coupe',     topSpeed: 640, accel: 450, steer: 2.6,  grip: 8.6, skill: 0.99, length: 44, width: 24 },
  { name: 'Orchid', colour: '#9b59d0', dark: '#6d3499', shape: 'gt',        topSpeed: 652, accel: 440, steer: 2.55, grip: 8.4, skill: 0.98, length: 48, width: 26 },
  { name: 'Vine',   colour: '#7ed321', dark: '#4f8f0e', shape: 'hatch',     topSpeed: 622, accel: 465, steer: 2.85, grip: 9.2, skill: 0.97, length: 40, width: 24 },
  { name: 'Solar',  colour: '#f5c518', dark: '#a8870a', shape: 'longtail',  topSpeed: 632, accel: 435, steer: 2.5,  grip: 8.2, skill: 0.96, length: 52, width: 24 },
  { name: 'Rose',   colour: '#ff5f9e', dark: '#b52e66', shape: 'vintage',   topSpeed: 606, accel: 455, steer: 2.7,  grip: 8.8, skill: 0.95, length: 42, width: 22 },
];

export const PALETTE = {
  backdrop: '#10130f',
  grassA: '#3d7a34',
  grassB: '#356b2e',
  grassC: '#4a8a3c',
  dirt: '#7a5a34',
  asphalt: '#3d4149',
  asphaltEdge: '#2c2f36',
  kerbRed: '#d8352a',
  kerbWhite: '#f2ede2',
  lineWhite: '#e8e8e8',
  lineYellow: '#e8c33a',
  stand: '#8a4b2d',
  standRoof: '#b5653a',
  tree: '#1f5c26',
  treeLight: '#2f7a35',
  rock: '#6f6a63',
  panel: '#14181fd9',
  panelEdge: '#ffffff2e',
  text: '#f4f6f8',
  muted: '#b9c0c9',
  accent: '#ff5a1f',
  gold: '#f5c518',
  green: '#37d67a',
  red: '#ff4d4d',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

export const BEST_KEY = 'ember-ridge.best';
