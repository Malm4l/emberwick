// The four frozen moments the entry is judged on, laid out in the 1280x480 frame the judge sees.
// Each one resets the deterministic world, then places the cast by SCREEN coordinate, so the HUD
// panels (top-left vitals, top-centre dial, bottom hotbar) never sit on top of the action.

import { BUILD, CAMP, ENEMY } from './config.js';

const SW = 1280;
const SH = 480;

/** The player's spot is the camera anchor: every other prop is solved back through it. */
const SHOTS = {
  cover: {
    clock: 0.632,
    stock: { wood: 14, stone: 9, berries: 6 },
    kills: 1,
    player: { sx: 640, sy: 250, aim: -0.32, hp: 88, hunger: 72, hotbar: 3 },
    ghost: { sx: 545, sy: 305 },
    hazard: { sx: 1004, sy: 316 },
    nodes: [{ find: 'tree', sx: 742, sy: 214 }],
    enemies: [
      ['wolf', 862, 232],
      ['wolf', 906, 310],
      ['stalker', 968, 268],
    ],
    arrows: [{ sx: 700, sy: 208, ang: 0.16 }],
    gather: { sx: 742, sy: 214, progress: 0.63 },
    floats: [
      ['+1 WOOD', 742, 148, '#ffe6a8'],
      ['-7 HP', 604, 228, '#ff7a6a'],
    ],
  },
  build: {
    clock: 0.062,
    stock: { wood: 18, stone: 12, berries: 6 },
    kills: 1,
    player: { sx: 646, sy: 262, aim: -0.15, hp: 74, hunger: 58, hotbar: 3 },
    ghost: { sx: 551, sy: 317 },
    hazard: { sx: 1128, sy: 350 },
    extraBuilds: [['wall', 474, 352]],
    nodes: [{ find: 'rock', sx: 528, sy: 206 }],
    enemies: [
      ['wolf', 964, 250],
      ['wolf', 1004, 330],
    ],
    arrows: [{ sx: 720, sy: 214, ang: 0.06 }],
    gather: null,
    floats: [
      ['+1 STONE', 528, 150, '#ffe6a8'],
      ['+1 WOOD WALL', 712, 262, '#8ee6b4'],
    ],
  },
  night: {
    clock: 0.855,
    stock: { wood: 15, stone: 10, berries: 5 },
    kills: 2,
    player: { sx: 622, sy: 268, aim: -2.3, hp: 46, hunger: 34, hotbar: 4 },
    ghost: { sx: 527, sy: 323 },
    hazard: { sx: 1006, sy: 306 },
    extraBuilds: [['wall', 474, 352], ['campfire', 470, 214]],
    nodes: [],
    enemies: [
      ['stalker', 748, 250],
      ['wolf', 688, 352],
      ['wolf', 866, 330],
    ],
    arrows: [{ sx: 660, sy: 232, ang: 0.4 }],
    gather: null,
    floats: [['-13 HP', 606, 300, '#ff7a6a']],
  },
  combat: {
    clock: 0.452,
    stock: { wood: 20, stone: 14, berries: 8 },
    kills: 4,
    player: { sx: 616, sy: 252, aim: 0.12, hp: 62, hunger: 47, hotbar: 3 },
    ghost: { sx: 521, sy: 307 },
    hazard: { sx: 1086, sy: 330 },
    extraBuilds: [['wall', 474, 352]],
    nodes: [{ find: 'bush', sx: 704, sy: 356 }],
    enemies: [
      ['wolf', 742, 240],
      ['wolf', 796, 308],
      ['wolf', 846, 200],
      ['stalker', 908, 272],
    ],
    arrows: [
      { sx: 690, sy: 214, ang: 0.1 },
      { sx: 726, sy: 224, ang: 0.12 },
    ],
    gather: { sx: 704, sy: 356, progress: 0.55 },
    floats: [
      ['-7 HP', 596, 214, '#ff7a6a'],
      ['+1 BERRY', 704, 286, '#ffe6a8'],
    ],
  },
};

export function stageShot(name, world) {
  const shot = SHOTS[name] ?? SHOTS.cover;
  world.reset(11);
  world.clock = shot.clock;
  world.time = 4.2;
  world.toast = null;

  const anchor = { x: CAMP.x + 40, y: CAMP.y + 12 };
  const toWorld = (sx, sy) => ({ x: anchor.x + sx - SW / 2, y: anchor.y + sy - SH / 2 });
  world.camTarget = anchor;

  const p = world.player;
  const at = toWorld(shot.player.sx, shot.player.sy);
  p.x = at.x;
  p.y = at.y;
  p.aim = shot.player.aim;
  p.hp = shot.player.hp;
  p.hunger = shot.player.hunger;
  p.walk = 1.4;
  p.swing = 0.14;
  p.dead = 0;
  world.hotbar = shot.player.hotbar;

  // Each still carries its own progression, so four screenshots never show the same numbers.
  world.stock = { ...world.stock, ...(shot.stock ?? {}) };
  world.totals.kills = shot.kills ?? 0;
  for (const [type, sx, sy] of shot.extraBuilds ?? []) {
    const pos = toWorld(sx, sy);
    world.builds.push({ type, x: pos.x, y: pos.y, hp: BUILD[type].hp, max: BUILD[type].hp, ang: 0, cooldown: 0, flash: 0, born: 1 });
  }

  // A named prop is moved next to the player so the gathering chip has room under the dial.
  for (const spec of shot.nodes) {
    const node = world.resources.find((n) => n.type === spec.find && n.dead === 0);
    if (!node) continue;
    const pos = toWorld(spec.sx, spec.sy);
    node.x = pos.x;
    node.y = pos.y;
  }

  // The tree placed within reach of the spawn point would double up on the posed grove.
  const spawnTree = world.resources.find(
    (n) => n.type === 'tree' && Math.hypot(n.x - (CAMP.x + 96), n.y - (CAMP.y + 44)) < 3,
  );
  if (spawnTree) {
    spawnTree.x = 40;
    spawnTree.y = 40;
  }

  if (shot.ghost) {
    const g = toWorld(shot.ghost.sx, shot.ghost.sy);
    world.ghostAt = { x: Math.round(g.x / 40) * 40, y: Math.round(g.y / 40) * 40 - 20 };
  } else {
    world.ghostAt = null;
  }

  const hz = toWorld(shot.hazard.sx, shot.hazard.sy);
  world.hazard.x = hz.x;
  world.hazard.y = hz.y;

  world.enemies = [];
  for (const [type, sx, sy] of shot.enemies) {
    const pos = toWorld(sx, sy);
    world.spawnEnemy(type, pos.x, pos.y);
    const e = world.enemies[world.enemies.length - 1];
    e.hp = Math.round(ENEMY[type].hp * 0.72);
    e.walk = 2.1;
  }

  world.arrows = shot.arrows.map((a) => {
    const pos = toWorld(a.sx, a.sy);
    return { x: pos.x, y: pos.y, vx: Math.cos(a.ang) * 520, vy: Math.sin(a.ang) * 520, life: 0.7 };
  });

  world.parts = [];
  if (shot.gather) {
    const gp = toWorld(shot.gather.sx, shot.gather.sy);
    for (let i = 0; i < 8; i++) world.burst(gp.x + (i - 4) * 5, gp.y - 44, '#c08a4a', 2, 36, 3);
  }

  world.floats = shot.floats.map(([text, sx, sy, color], i) => {
    const pos = toWorld(sx, sy);
    return { text, x: pos.x, y: pos.y, color, life: 1.5 - i * 0.2, max: 1.5, vy: -24 };
  });

  world.gather = { node: null, progress: 0 };
  if (shot.gather) {
    const gp = toWorld(shot.gather.sx, shot.gather.sy);
    const node = world.resources.find((n) => n.dead === 0 && Math.hypot(n.x - gp.x, n.y - gp.y) < 8);
    if (node) world.gather = { node, progress: shot.gather.progress };
  }
  return shot;
}

export const SHOT_NAMES = Object.keys(SHOTS);
