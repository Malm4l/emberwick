// Tuning, palette and item tables for Emberwick: one place for every number the game plays by.

export const WORLD = { w: 2400, h: 1600 };
export const CAMP = { x: 1200, y: 800 };
export const DAY_SECONDS = 240;

/** Ground and prop colours. Warm light over a cold forest floor: silhouettes stay readable. */
export const COL = {
  soil: '#2a3823',
  soilLight: '#35472b',
  soilDark: '#1f2a1a',
  patch: '#38492c',
  dirt: '#463522',
  dirtLight: '#5a452d',
  trunk: '#4a3222',
  trunkDark: '#33210f',
  leaf: '#2c5334',
  leafLight: '#457c4b',
  leafDark: '#1b3a24',
  rock: '#69707a',
  rockLight: '#8d949e',
  rockDark: '#3f454d',
  gold: '#d9a63c',
  goldLight: '#ffe08a',
  berry: '#d9443f',
  berryLeaf: '#33603a',
  fire: '#ff8a2b',
  fireHot: '#ffd27a',
  ghost: '#3fe0ff',
  ghostFill: 'rgba(63,224,255,0.18)',
  woodBuild: '#8a5f36',
  metal: '#9aa3ad',
  text: '#f3f7fb',
  textDim: '#a9b6c6',
  panel: 'rgba(9,13,19,0.82)',
  panelEdge: 'rgba(150,176,205,0.55)',
  health: '#e0443b',
  hunger: '#f0a03c',
  danger: '#ff4a3d',
  wolf: '#15111c',
  stalker: '#1d1026',
  lava: '#7ce03c',
  lavaDark: '#2f6b1e',
};

/** The four phases of a day, by the fraction of the cycle they own. */
export const PHASES = [
  { key: 'DAWN', from: 0, to: 0.14, darkness: 0.18, tint: 'rgba(58,78,116,1)', sun: '#ffd9a0' },
  { key: 'DAY', from: 0.14, to: 0.52, darkness: 0.03, tint: 'rgba(255,238,190,1)', sun: '#fff2c8' },
  { key: 'DUSK', from: 0.52, to: 0.74, darkness: 0.28, tint: 'rgba(58,26,52,1)', sun: '#ff9d55' },
  { key: 'NIGHT', from: 0.74, to: 1, darkness: 0.52, tint: 'rgba(10,22,44,1)', sun: '#93b9ff' },
];

export function phaseAt(clock) {
  const c = clock - Math.floor(clock);
  for (const p of PHASES) if (c >= p.from && c < p.to) return p;
  return PHASES[PHASES.length - 1];
}

export const PLAYER = {
  speed: 168,
  radius: 15,
  reach: 82,
  attackSpeed: 2.3,
  hpMax: 100,
  hungerMax: 100,
  hungerDrain: 0.42,
  starveDamage: 1.4,
  gatherSeconds: 1.1,
};

export const ENEMY = {
  wolf: { key: 'wolf', name: 'SHADOW WOLF', hp: 42, speed: 88, radius: 17, damage: 7, cooldown: 1.05, reach: 40, xp: 1 },
  stalker: { key: 'stalker', name: 'NIGHT STALKER', hp: 96, speed: 66, radius: 21, damage: 13, cooldown: 1.5, reach: 46, xp: 3 },
};

export const BUILD = {
  wall: { key: 'wall', name: 'WOOD WALL', wood: 3, stone: 0, hp: 120, label: 'WOOD WALL' },
  campfire: { key: 'campfire', name: 'CAMPFIRE', wood: 4, stone: 2, hp: 80, label: 'CAMPFIRE' },
  turret: { key: 'turret', name: 'ARROW TURRET', wood: 5, stone: 3, hp: 90, label: 'ARROW TURRET' },
};

export const GRID = 40;

/** The five hotbar slots, in slot order. */
export const HOTBAR = [
  { slot: 1, key: 'wood', icon: '🪵', name: 'Wood', kind: 'resource' },
  { slot: 2, key: 'stone', icon: '🪨', name: 'Stone', kind: 'resource' },
  { slot: 3, key: 'berries', icon: '🍒', name: 'Berries', kind: 'eat' },
  { slot: 4, key: 'wall', icon: '🧱', name: 'Build Wall', kind: 'build' },
  { slot: 5, key: 'campfire', icon: '🔥', name: 'Build Campfire', kind: 'build' },
];

/** How much a harvest yields, and how many chops each node takes. */
export const NODES = {
  tree: { harvest: 'wood', amount: 1, hits: 4, respawn: 70 },
  rock: { harvest: 'stone', amount: 1, hits: 4, respawn: 80 },
  gold: { harvest: 'stone', amount: 2, hits: 5, respawn: 120 },
  bush: { harvest: 'berries', amount: 1, hits: 2, respawn: 45 },
};
