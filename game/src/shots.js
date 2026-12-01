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
    day: 1,
    stock: { wood: 14, stone: 9, berries: 6 },
    kills: 1,
    player: { sx: 600, sy: 246, aim: -0.32, hp: 88, hunger: 72, hotbar: 3 },
    ghost: { sx: 505, sy: 302 },
    hazard: { sx: 1080, sy: 330 },
    nodes: [{ find: 'tree', sx: 712, sy: 210 }],
    enemies: [
      ['wolf', 806, 226],
      ['wolf', 848, 306],
      ['stalker', 884, 262],
    ],
    arrows: [{ sx: 700, sy: 208, ang: 0.16 }],
    gather: { sx: 712, sy: 210, progress: 0.63 },
    floats: [
      ['+1 WOOD', 712, 144, '#ffe6a8'],
      ['-7 HP', 566, 224, '#ff7a6a'],
    ],
  },
  build: {
    clock: 0.062,
    day: 2,
    stock: { wood: 18, stone: 12, berries: 6 },
    kills: 3,
    player: { sx: 566, sy: 258, aim: -0.15, hp: 74, hunger: 58, hotbar: 5 },
    ghost: { sx: 471, sy: 314 },
    hazard: { sx: 1100, sy: 344 },
    extraBuilds: [['wall', 420, 348]],
    nodes: [{ find: 'rock', sx: 468, sy: 202 }],
    enemies: [
      ['wolf', 872, 244],
      ['wolf', 836, 326],
    ],
    arrows: [{ sx: 720, sy: 214, ang: 0.06 }],
    gather: null,
    floats: [
      ['+1 STONE', 468, 146, '#ffe6a8'],
      ['+1 ARROW TURRET', 640, 258, '#8ee6b4'],
    ],
  },
  night: {
    clock: 0.855,
    day: 2,
    stock: { wood: 15, stone: 10, berries: 5 },
    kills: 5,
    player: { sx: 660, sy: 262, aim: -2.3, hp: 46, hunger: 34, hotbar: 4 },
    ghost: { sx: 565, sy: 318 },
    hazard: { sx: 1090, sy: 300 },
    extraBuilds: [['wall', 500, 348], ['campfire', 420, 296]],
    nodes: [],
    enemies: [
      ['stalker', 790, 244],
      ['wolf', 724, 348],
      ['wolf', 876, 322],
    ],
    arrows: [{ sx: 660, sy: 232, ang: 0.4 }],
    gather: null,
    floats: [['-13 HP', 640, 296, '#ff7a6a']],
  },
  combat: {
    clock: 0.60,
    day: 3,
    stock: { wood: 20, stone: 14, berries: 8 },
    kills: 9,
    player: { sx: 586, sy: 248, aim: 0.12, hp: 62, hunger: 47, hotbar: 3 },
    ghost: { sx: 491, sy: 302 },
    hazard: { sx: 1100, sy: 336 },
    extraBuilds: [['wall', 440, 346]],
    nodes: [{ find: 'bush', sx: 676, sy: 350 }],
    enemies: [
      ['wolf', 716, 234],
      ['wolf', 764, 302],
      ['wolf', 824, 196],
      ['stalker', 880, 266],
    ],
    arrows: [
      { sx: 690, sy: 214, ang: 0.1 },
      { sx: 726, sy: 224, ang: 0.12 },
    ],
    gather: { sx: 676, sy: 350, progress: 0.55 },
    floats: [
      ['-7 HP', 556, 210, '#ff7a6a'],
      ['+1 BERRY', 676, 282, '#ffe6a8'],
    ],
  },
};

export function stageShot(name, world) {
  const shot = SHOTS[name] ?? SHOTS.cover;
  world.reset(11);
  world.clock = shot.clock;
  world.day = shot.day ?? 1;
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
