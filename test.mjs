// One runnable check for the parts of Emberwick that are pure logic: gathering, building, eating,
// night spawns and the doomed. No test framework: `node test.mjs` prints ok or throws.
// ponytail: world only, the render/HUD layer is checked by looking at the screenshots.

import assert from 'node:assert/strict';
import { World } from './game/src/world.js';
import { BUILD, NODES, PLAYER } from './game/src/config.js';

const STEP = 1 / 60;
const run = (world, seconds, input = {}) => {
  for (let i = 0; i < Math.round(seconds / STEP); i++) world.update(STEP, input);
};

// --- gathering: stand next to a tree, face it, hold the mouse, wood arrives
{
  const w = new World(11);
  const tree = w.resources.find((n) => n.type === 'tree');
  w.player.x = tree.x + 40;
  w.player.y = tree.y;
  w.player.aim = Math.PI; // the tree is to the left
  const before = w.stock.wood;
  run(w, PLAYER.gatherSeconds + 0.3, { hold: true });
  assert.equal(w.stock.wood, before + NODES.tree.amount, 'a held chop yields wood');
  assert.ok(w.audio.includes('chop'), 'gathering queues its sound');
}

// --- out of reach: no wood from across the map
{
  const w = new World(11);
  w.player.x = 100;
  w.player.y = 100;
  const before = w.stock.wood;
  run(w, 2, { hold: true });
  assert.equal(w.stock.wood, before, 'a held mouse does nothing without a node in reach');
}

// --- building: costs what BUILD says, refuses a second build in the same cell
{
  const w = new World(11);
  w.stock.wood = 40;
  w.stock.stone = 40;
  w.player.x = 300;
  w.player.y = 1300;
  w.player.aim = 0;
  w.resources = w.resources.filter((n) => Math.hypot(n.x - w.player.x, n.y - w.player.y) > 150);
  const cost = BUILD.wall;
  const wood = w.stock.wood;
  assert.equal(w.build('wall'), true, 'a wall goes up with stock in hand');
  assert.equal(w.stock.wood, wood - cost.wood, 'a wall costs its wood');
  assert.equal(w.build('wall'), false, 'the same cell cannot hold two builds');
  w.player.y += 40;
  assert.equal(w.build('turret'), true, 'the next cell takes a turret');
}

// --- eating: hunger up, berries down, and nothing happens on an empty bag
{
  const w = new World(11);
  w.player.hunger = 20;
  const berries = w.stock.berries;
  assert.equal(w.eat(), true, 'berries are eaten');
  assert.ok(w.player.hunger > 20, 'eating restores hunger');
  assert.equal(w.stock.berries, berries - 1, 'one berry per bite');
  w.stock.berries = 0;
  const hunger = w.player.hunger;
  assert.equal(w.eat(), false, 'an empty bag feeds no one');
  assert.equal(w.player.hunger, hunger, 'and changes nothing');
}

// --- night: the pack arrives on its own, and the survivor can die without throwing
{
  const w = new World(11);
  w.clock = 0.76;
  run(w, 6);
  assert.ok(w.enemies.length > 0, 'night spawns threats');
  w.player.hp = 4;
  w.spawnEnemy('wolf', w.player.x + 12, w.player.y);
  let died = false;
  for (let i = 0; i < 600; i++) {
    w.update(STEP, {});
    if (w.player.dead > 0) died = true;
  }
  assert.equal(died, true, 'a wolf at arm’s length kills a nearly dead survivor');
  assert.ok(w.player.hp > 0, 'the survivor comes back and the world keeps running');
}

// --- walls work: a wolf blocked by a wall chews the wall instead of walking through it
{
  const w = new World(11);
  const wall = w.builds.find((b) => b.type === 'wall');
  w.enemies = [];
  w.spawnEnemy('wolf', wall.x + 20, wall.y);
  const hp = wall.hp;
  run(w, 3);
  assert.ok(wall.hp < hp, 'a wolf in a wall’s way damages the wall');
}

// --- determinism: two runs of the same seed are the same run
{
  const a = new World(5);
  const b = new World(5);
  run(a, 6, {});
  run(b, 6, {});
  assert.deepEqual(
    [a.player.x, a.player.y, a.enemies.length, a.clock],
    [b.player.x, b.player.y, b.enemies.length, b.clock],
    'the same seed replays the same run',
  );
}

console.log('ok: gather, reach, build, eat, night, determinism');
