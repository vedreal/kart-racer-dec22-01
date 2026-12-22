// Lantern Lagoon Kart Cup: every tuning number, racer, item and track in one place.
// The world is measured in metres-ish units; the camera shows about 900 units across.

export const VIEW = { width: 1280, height: 720 };
export const STEP = 1 / 60;
export const RACE_LAPS = 3;
export const COUNTDOWN_SECONDS = 3.6;

export const KART = {
  radius: 21,
  topSpeed: 342,          // units per second on tarmac
  reverseSpeed: 120,
  accel: 300,
  brake: 460,
  drag: 0.55,             // fraction of speed kept per second at full chat
  grip: 9.5,              // how fast sideways slide dies out when not drifting
  driftGrip: 2.1,         // ... and while drifting, so the kart hangs its tail out
  steerRate: 2.55,        // radians per second at racing speed
  driftSteerBonus: 1.45,
  offroadTop: 168,        // sand and grass cap
  waterTop: 92,           // the lagoon is slower still, and it splashes
  boostSpeed: 486,
  boostAccel: 720,
};

export const DRIFT_TIERS = [
  { charge: 0.55, boost: 0.55, colour: '#57c8ff', name: 'Spark' },
  { charge: 1.15, boost: 1.05, colour: '#ffb347', name: 'Ember' },
  { charge: 1.9, boost: 1.7, colour: '#ff5d8f', name: 'Moonfire' },
];

/** The eight racers. The player paints their kart from this same palette. */
export const RACERS = [
  { name: 'You',        body: '#ffcf3f', trim: '#b3541e', suit: '#274156', skill: 1.0 },
  { name: 'Pippa',      body: '#ff5d8f', trim: '#8e2450', suit: '#3d2c54', skill: 0.985 },
  { name: 'Bram',       body: '#4fc3f7', trim: '#16658c', suit: '#123c4d', skill: 0.975 },
  { name: 'Suki',       body: '#7ee081', trim: '#2e7d46', suit: '#274156', skill: 0.99 },
  { name: 'Orlando',    body: '#ff8a3d', trim: '#9c4a12', suit: '#4d2c12', skill: 0.965 },
  { name: 'Mabel',      body: '#b388ff', trim: '#5e35b1', suit: '#33254d', skill: 0.98 },
  { name: 'Tomas',      body: '#4dd0c4', trim: '#17756d', suit: '#173f3a', skill: 0.955 },
  { name: 'Wren',       body: '#f4f1e6', trim: '#c0392b', suit: '#5b2333', skill: 0.97 },
];

export const PLAYER_COLOURS = RACERS.map((r) => ({ body: r.body, trim: r.trim }));

/**
 * Items you pick up from the floating ember boxes. `weight` is rolled against
 * race position in items.js: leaders get defence, tail-enders get comebacks.
 */
export const ITEMS = {
  pepper:   { name: 'Ember Pepper',  icon: 'pepper',  blurb: 'A burst of boost' },
  peppers3: { name: 'Triple Pepper', icon: 'pepper3', blurb: 'Three boosts in a row' },
  firefly:  { name: 'Seeker Firefly', icon: 'firefly', blurb: 'Homes in on the kart ahead' },
  bubble:   { name: 'Tide Bubble',   icon: 'bubble',  blurb: 'Blocks one hit' },
  kelp:     { name: 'Slippery Kelp', icon: 'kelp',    blurb: 'Dropped behind you' },
  crown:    { name: 'Moonfire Crown', icon: 'crown',  blurb: 'Fast, glowing, untouchable' },
  gale:     { name: 'Lagoon Gale',   icon: 'gale',    blurb: 'A tailwind shoves you on' },
};

export const DIFFICULTIES = [
  { id: 'cruise', name: 'Cruise', aiSpeed: 0.9, aiItemRate: 0.55, rubber: 0.5 },
  { id: 'cup', name: 'Cup', aiSpeed: 0.97, aiItemRate: 0.85, rubber: 1 },
  { id: 'storm', name: 'Storm', aiSpeed: 1.03, aiItemRate: 1.2, rubber: 1.35 },
];

/**
 * Two original circuits. Control points are the centreline of a closed loop;
 * track.js splines them into the road. `pier` is the risky shortcut: a narrow
 * plank bridge that cuts a corner across the water.
 */
export const TRACKS = [
  {
    id: 'lantern',
    name: 'Lantern Lagoon',
    blurb: 'Sunset hairpins, a pier shortcut, lanterns home.',
    roadWidth: 236,
    sky: ['#ffd9a0', '#ff9e7d'],
    water: '#1d7f8c',
    waterDeep: '#14616e',
    land: '#58a05c',
    landDark: '#47854c',
    sand: '#ecd29a',
    road: '#4a4a58',
    roadEdge: '#f6f0dc',
    kerbA: '#e2543e',
    kerbB: '#f6f0dc',
    night: 0,
    points: [
      [0, 980], [620, 900], [1080, 620], [1150, 120], [820, -260], [980, -720],
      [620, -1080], [60, -980], [-420, -1180], [-900, -880], [-760, -380],
      [-1150, -60], [-1020, 520], [-560, 860],
    ],
    pier: { from: 0.3, to: 0.44 },
    itemRows: [0.09, 0.27, 0.47, 0.66, 0.85],
    boostPads: [0.2, 0.56, 0.93],
  },
  {
    id: 'moonmoth',
    name: 'Moonmoth Marsh',
    blurb: 'A tight night circuit of reeds and fireflies.',
    roadWidth: 214,
    sky: ['#2b3a67', '#101b33'],
    water: '#173d5c',
    waterDeep: '#102c44',
    land: '#2e5d4b',
    landDark: '#24493b',
    sand: '#8fa583',
    road: '#3c3f52',
    roadEdge: '#cfd8ff',
    kerbA: '#7e6bd8',
    kerbB: '#e8e6ff',
    night: 1,
    points: [
      [0, 900], [700, 760], [620, 260], [1050, -120], [760, -620], [140, -520],
      [-180, -940], [-820, -760], [-620, -240], [-1050, 240], [-700, 700], [-300, 560],
    ],
    pier: { from: 0.52, to: 0.66 },
    itemRows: [0.12, 0.34, 0.58, 0.8],
    boostPads: [0.24, 0.7, 0.95],
  },
];

export const CUP_POINTS = [15, 12, 10, 8, 6, 4, 2, 1];

export const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';
export const BEST_KEY = 'lantern-lagoon.best';
