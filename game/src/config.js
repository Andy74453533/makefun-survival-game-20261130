// Every tuning number, colour and recipe in one place. The world is a fixed
// 2400 by 1600 clearing in Bramblewick Vale; the renderer scales the camera
// to the window, so no rule below depends on the screen size.

export const WORLD = { width: 2400, height: 1600 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** One full day: dawn, day, dusk and night, in seconds. */
export const DAY_LENGTH = 240;
export const PHASES = { dawn: 24, day: 118, dusk: 22, night: 76 };

export const PLAYER = {
  radius: 16,
  speed: 175,
  swingRange: 82,
  swingArc: 1.25,
  swingCooldown: 0.45,
  interactRange: 90,
  buildRange: 230,
};

export const NEEDS = {
  maxHealth: 100,
  maxHunger: 100,
  maxWarmth: 100,
  /** Hunger points lost per second while awake. */
  hungerDrain: 100 / 320,
  /** Warmth lost per second at night, away from any fire. */
  nightChill: 100 / 95,
  /** Warmth regained per second in daylight or beside a fire. */
  warmUp: 100 / 45,
  /** Health lost per second while starving or freezing. */
  exposureDamage: 2.2,
  /** Health regained per second while fed and warm. */
  healRate: 1.6,
};

/** How many nights the player must live through to win the vale. */
export const NIGHTS_TO_WIN = 5;

/** A wolf's numbers. Night n spawns 2 + n wolves, up to 7. */
export const WOLF = {
  radius: 17,
  speed: 148,
  speedPerNight: 7,
  maxSpeed: 185,
  health: 3,
  damage: 9,
  attackRange: 44,
  attackCooldown: 1.25,
  spawnDistance: 620,
};

/** Gatherable nodes: hits to deplete, what they give, how long to regrow. */
export const NODE = {
  tree: { hits: 3, yield: { wood: 2 }, regrow: 95, radius: 24 },
  rock: { hits: 3, yield: { stone: 2 }, regrow: 150, radius: 22 },
  bush: { hits: 1, yield: { berries: 3 }, regrow: 70, radius: 20 },
  grass: { hits: 1, yield: { fiber: 2 }, regrow: 45, radius: 14 },
};

/** What can be built, what it costs, and how it behaves. */
export const BUILD = {
  campfire: {
    name: 'Campfire',
    cost: { wood: 5, stone: 3 },
    radius: 26,
    lightRadius: 260,
    warmthRadius: 190,
    blurb: 'Light, warmth, and a place to cook.',
  },
  wall: {
    name: 'Spike Wall',
    cost: { wood: 4 },
    radius: 24,
    blurb: 'Stakes that turn a wolf aside.',
  },
  shelter: {
    name: 'Lean-to',
    cost: { wood: 8, fiber: 4 },
    radius: 34,
    warmthRadius: 120,
    blurb: 'Sleep here at night to skip to dawn.',
  },
};

/** Crafting recipes. Cooking needs a lit campfire nearby. */
export const RECIPES = {
  torch: {
    name: 'Pine Torch',
    cost: { wood: 2, fiber: 1 },
    needsFire: false,
    gives: { torch: 1 },
    blurb: 'Carry your own light into the dark.',
  },
  berryroast: {
    name: 'Berry Roast',
    cost: { berries: 2 },
    needsFire: true,
    gives: { berryroast: 1 },
    blurb: 'Warm berries on a stick. Filling.',
  },
  roastmeat: {
    name: 'Roast Meat',
    cost: { rawmeat: 1 },
    needsFire: true,
    gives: { roastmeat: 1 },
    blurb: 'Gloomwolf haunch, roasted. A feast.',
  },
  wrap: {
    name: 'Herbal Wrap',
    cost: { fiber: 2, berries: 1 },
    needsFire: false,
    gives: { wrap: 1 },
    blurb: 'Binds a wound. Restores health.',
  },
};

/** Food and medicine: what one use restores. */
export const CONSUMABLES = {
  berries: { hunger: 16, health: 0, label: 'Wild Berries' },
  berryroast: { hunger: 32, health: 4, label: 'Berry Roast' },
  roastmeat: { hunger: 58, health: 10, label: 'Roast Meat' },
  rawmeat: { hunger: 8, health: -6, label: 'Raw Meat' },
  wrap: { hunger: 0, health: 30, label: 'Herbal Wrap' },
};

/** The inventory, in hotbar order. Torch is carried, not eaten. */
export const ITEMS = ['wood', 'stone', 'fiber', 'berries', 'rawmeat', 'berryroast', 'roastmeat', 'wrap', 'torch'];
export const ITEM_LABELS = {
  wood: 'Wood',
  stone: 'Stone',
  fiber: 'Fiber',
  berries: 'Berries',
  rawmeat: 'Raw Meat',
  berryroast: 'Berry Roast',
  roastmeat: 'Roast Meat',
  wrap: 'Herbal Wrap',
  torch: 'Torch',
};

export const PALETTE = {
  grass: '#5d8a4a',
  grassDark: '#4c7440',
  grassDry: '#7d9a52',
  dirt: '#8a6b46',
  dirtDark: '#6f5638',
  water: '#3f7fa8',
  waterDeep: '#2f6488',
  pine: '#2e5d3a',
  pineDark: '#24492e',
  oak: '#4a7a35',
  oakTrunk: '#6b4a2c',
  rock: '#8d8d94',
  rockDark: '#6f6f77',
  berry: '#c94f6d',
  player: '#e8b34b',
  playerCloak: '#7a4a2e',
  wolf: '#3a3340',
  wolfEye: '#ffd34d',
  fire: '#ff9a2e',
  fireCore: '#ffd34d',
  hud: '#20241f',
  hudEdge: '#4a5244',
  text: '#f2ead8',
  muted: '#b9b39a',
  danger: '#e5534b',
  good: '#7fc76a',
};

export const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';

/** Where the best run is kept between visits (this browser only). */
export const BEST_KEY = 'bramblewick-vale.best';

/** The pond the vale is named after, an ellipse the player cannot wade into. */
export const POND = { x: 1960, y: 380, rx: 270, ry: 165 };
