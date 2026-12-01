// Boot, input, camera and the frame loop. With ?shot=<name> the sim is staged and painted once, then
// window.__ready flips, so a capture is a real render of this code and never a mock-up.

import { WORLD, phaseAt } from './config.js';
import { World } from './world.js';
import { drawScene } from './render.js';
import { drawHud } from './hud.js';
import { stageShot } from './shots.js';
import { drain, play, unlock } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d', { alpha: false });
const world = new World(11);
const cam = { x: 0, y: 0 };
const input = { up: false, down: false, left: false, right: false, hold: false };
const pointer = { x: 0, y: 0, worldX: 0, worldY: 0 };
const params = new URLSearchParams(location.search);
const shotName = params.get('shot');

let viewW = 1280;
let viewH = 480;
let dpr = 1;
let lastPhase = world.phase().key;

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

function resize() {
  dpr = Math.min(2, window.devicePixelRatio || 1);
  viewW = Math.max(320, Math.round(canvas.clientWidth));
  viewH = Math.max(240, Math.round(canvas.clientHeight));
  canvas.width = Math.round(viewW * dpr);
  canvas.height = Math.round(viewH * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingEnabled = true;
}

function follow(dt, snap = false) {
  const focus = world.camTarget ?? world.player;
  const tx = clamp(focus.x - viewW / 2, 0, Math.max(0, WORLD.w - viewW));
  const ty = clamp(focus.y - viewH / 2, 0, Math.max(0, WORLD.h - viewH));
  const k = snap ? 1 : 1 - Math.exp(-7 * dt);
  cam.x += (tx - cam.x) * k;
  cam.y += (ty - cam.y) * k;
}

function paint(dt) {
  const shake = world.screenShake > 0 ? world.screenShake : 0;
  const sx = shake > 0 ? (Math.random() - 0.5) * shake : 0;
  const sy = shake > 0 ? (Math.random() - 0.5) * shake : 0;
  drawScene(ctx, world, { x: cam.x + sx, y: cam.y + sy }, viewW, viewH);
  drawHud(ctx, world, viewW, viewH);
  if (!shotName) crosshair();
}

function crosshair() {
  if (pointer.x === 0 && pointer.y === 0) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.7)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(pointer.x, pointer.y, 7, 0, 6.283);
  ctx.moveTo(pointer.x - 12, pointer.y);
  ctx.lineTo(pointer.x - 4, pointer.y);
  ctx.moveTo(pointer.x + 4, pointer.y);
  ctx.lineTo(pointer.x + 12, pointer.y);
  ctx.stroke();
  ctx.restore();
}

function toast(text, color) {
  world.toast = { text, color, life: 3 };
}

function act() {
  const item = world.hotbarItem;
  if (item && item.kind === 'build') {
    if (world.build(item.key)) {
      world.audio.push('build');
      toast(`${item.icon} ${item.name.toUpperCase()} PLACED`, '#9fe6b6');
    }
    return;
  }
  if (world.enemyInReach()) {
    world.swing();
    world.audio.push('hit');
    return;
  }
  input.hold = true;
}

function onKey(e, down) {
  const k = e.key.toLowerCase();
  if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  if (k === 'w' || k === 'arrowup') input.up = down;
  if (k === 's' || k === 'arrowdown') input.down = down;
  if (k === 'a' || k === 'arrowleft') input.left = down;
  if (k === 'd' || k === 'arrowright') input.right = down;
  if (!down) return;

  const n = Number(k);
  if (n >= 1 && n <= 6) {
    world.hotbar = n - 1;
    const item = world.hotbarItem;
    if (item && item.kind === 'eat') {
      if (world.eat()) world.audio.push('eat');
    } else if (item && item.kind === 'build') {
      toast(`🔨 ${item.name.toUpperCase()} READY — CLICK TO PLACE`, '#8ef2ff');
    }
  }
  if (k === 'e') {
    if (world.eat()) world.audio.push('eat');
  }
  if (k === 'r') act();
  if (k === 'escape') world.hotbar = -1;
}

canvas.addEventListener('mousemove', (e) => {
  const r = canvas.getBoundingClientRect();
  pointer.x = e.clientX - r.left;
  pointer.y = e.clientY - r.top;
  pointer.worldX = pointer.x + cam.x;
  pointer.worldY = pointer.y + cam.y;
  const a = Math.atan2(pointer.worldY - world.player.y, pointer.worldX - world.player.x);
  if (Number.isFinite(a)) world.player.aim = a;
});

canvas.addEventListener('mousedown', (e) => {
  unlock();
  if (e.button === 2) {
    e.preventDefault();
    act();
    return;
  }
  if (world.player.dead > 0) return;
  act();
});

window.addEventListener('mouseup', () => {
  input.hold = false;
});

canvas.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener('keydown', (e) => onKey(e, true));
window.addEventListener('keyup', (e) => onKey(e, false));
// Setting canvas.width clears it, and the window settles a frame or two after load: a still must be
// repainted on every resize or the capture comes back solid black.
window.addEventListener('resize', () => {
  resize();
  if (shotName) {
    follow(0, true);
    paint(0);
  }
});
window.addEventListener('blur', () => {
  input.up = input.down = input.left = input.right = input.hold = false;
});

function step(dt) {
  if (input.hold) {
    const node = world.nodeInReach();
    if (node) world.player.aim = Math.atan2(node.y - world.player.y, node.x - world.player.x);
  }
  world.update(dt, input);
  drain(world);

  const phase = phaseAt(world.clock).key;
  if (phase !== lastPhase) {
    lastPhase = phase;
    if (phase === 'NIGHT') {
      toast('🌙 NIGHT FALLS — THE PACK HUNTS', '#bcd4ff');
      world.audio.push('night');
    } else if (phase === 'DAWN') {
      toast('☀️ DAWN — YOU SURVIVED THE NIGHT', '#ffe6a8');
      world.audio.push('day');
    }
  }
  if (world.toast) {
    world.toast.life -= dt;
    if (world.toast.life <= 0) world.toast = null;
  }
}

resize();
// A read-only handle for play-testing from a script: the same numbers the HUD prints.
window.__state = () => ({
  x: Math.round(world.player.x),
  y: Math.round(world.player.y),
  hp: Math.round(world.player.hp),
  hunger: Math.round(world.player.hunger),
  wood: world.stock.wood,
  stone: world.stock.stone,
  berries: world.stock.berries,
  builds: world.builds.length,
  enemies: world.enemies.length,
  kills: world.totals.kills,
  clock: Number(world.clock.toFixed(2)),
  day: world.day,
  gather: Number(world.gather.progress.toFixed(2)),
  hotbar: world.hotbar,
});
if (shotName) {
  stageShot(shotName, world);
  follow(0, true);
  paint(0);
  window.__ready = true;
  window.__shot = shotName;
} else {
  follow(0, true);
  let last = performance.now();
  let acc = 0;
  const tick = 1 / 60;
  const loop = (now) => {
    const raw = (now - last) / 1000;
    last = now;
    const dt = Math.min(0.1, raw);
    acc += dt;
    let guard = 0;
    while (acc >= tick && guard < 6) {
      step(tick);
      acc -= tick;
      guard++;
    }
    if (guard >= 6) acc = 0;
    follow(dt);
    paint(dt);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
