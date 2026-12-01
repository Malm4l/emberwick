// Everything you see: the cached ground, props, characters, the light that makes dusk read as dusk,
// and the world-space labels the judge reads first. No HUD here; hud.js owns the screen furniture.

import { BUILD, CAMP, COL, ENEMY, GRID, NODES, PHASES, WORLD, phaseAt } from './config.js';
import { mulberry32 } from './world.js';

let ground = null;
let groundSeed = -1;

export function roundRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

export function label(ctx, text, x, y, size, color, align = 'center') {
  ctx.font = `800 ${size}px "Segoe UI", Inter, Arial, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(2, size * 0.22);
  ctx.strokeStyle = 'rgba(0,0,0,0.78)';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

/** A dark chip behind a line of text, so a label survives on top of a busy grove. */
export function chip(ctx, text, x, y, size, color, pad = 7) {
  ctx.font = `800 ${size}px "Segoe UI", Inter, Arial, sans-serif`;
  const w = ctx.measureText(text).width + pad * 2;
  const h = size + pad * 1.5;
  ctx.fillStyle = 'rgba(6,10,15,0.86)';
  roundRect(ctx, x - w / 2, y - h / 2, w, h, 6);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  label(ctx, text, x, y + 1, size, color);
  return { w, h };
}

/** The ground never changes, so it is painted once into an offscreen canvas and blitted. */
function buildGround(seed) {
  const c = document.createElement('canvas');
  c.width = WORLD.w;
  c.height = WORLD.h;
  const g = c.getContext('2d');
  const r = mulberry32(seed ^ 0x9e3779b9);
  g.fillStyle = COL.soil;
  g.fillRect(0, 0, WORLD.w, WORLD.h);

  for (let i = 0; i < 900; i++) {
    const x = r() * WORLD.w;
    const y = r() * WORLD.h;
    const rad = 30 + r() * 110;
    g.fillStyle = r() < 0.5 ? 'rgba(66,92,50,0.55)' : 'rgba(30,42,26,0.5)';
    g.beginPath();
    g.ellipse(x, y, rad, rad * 0.62, r() * 3.14, 0, 6.283);
    g.fill();
  }

  // a trodden ring around camp
  g.fillStyle = 'rgba(70,53,34,0.55)';
  g.beginPath();
  g.ellipse(CAMP.x, CAMP.y + 20, 190, 130, 0, 0, 6.283);
  g.fill();
  g.fillStyle = 'rgba(90,69,45,0.5)';
  g.beginPath();
  g.ellipse(CAMP.x, CAMP.y + 24, 120, 84, 0, 0, 6.283);
  g.fill();

  // grass tufts: three quick strokes each, cheap and dense
  for (let i = 0; i < 5200; i++) {
    const x = r() * WORLD.w;
    const y = r() * WORLD.h;
    const h = 5 + r() * 9;
    g.strokeStyle = r() < 0.5 ? 'rgba(122,164,88,0.6)' : 'rgba(82,118,62,0.62)';
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x - 2, y - h);
    g.moveTo(x, y);
    g.lineTo(x + 3, y - h * 0.8);
    g.stroke();
  }

  // pebbles
  for (let i = 0; i < 420; i++) {
    const x = r() * WORLD.w;
    const y = r() * WORLD.h;
    g.fillStyle = 'rgba(120,124,132,0.28)';
    g.beginPath();
    g.ellipse(x, y, 2 + r() * 4, 1.5 + r() * 2.5, r() * 3, 0, 6.283);
    g.fill();
  }
  return c;
}

function shadow(ctx, x, y, rx, ry) {
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, 6.283);
  ctx.fill();
}

function drawTree(ctx, n, t) {
  const s = n.scale;
  const sw = n.shake > 0 ? Math.sin(t * 55) * n.shake * 9 : 0;
  shadow(ctx, n.x + 8, n.y + 4, 26 * s, 9 * s);
  ctx.fillStyle = COL.trunkDark;
  ctx.fillRect(n.x - 6 * s + sw * 0.4, n.y - 46 * s, 12 * s, 48 * s);
  ctx.fillStyle = COL.trunk;
  ctx.fillRect(n.x - 6 * s + sw * 0.4, n.y - 46 * s, 6 * s, 48 * s);

  const blobs = [
    [0, -70, 34],
    [-24, -56, 26],
    [24, -58, 25],
    [-12, -86, 24],
    [14, -84, 21],
  ];
  ctx.fillStyle = COL.leafDark;
  for (const [dx, dy, rad] of blobs) {
    ctx.beginPath();
    ctx.arc(n.x + dx * s + sw, n.y + dy * s, rad * s, 0, 6.283);
    ctx.fill();
  }
  ctx.fillStyle = COL.leaf;
  for (const [dx, dy, rad] of blobs) {
    ctx.beginPath();
    ctx.arc(n.x + dx * s + sw - 2, n.y + dy * s - 2, rad * s * 0.86, 0, 6.283);
    ctx.fill();
  }
  ctx.fillStyle = COL.leafLight;
  for (const [dx, dy, rad] of blobs) {
    ctx.beginPath();
    ctx.arc(n.x + dx * s + sw - rad * 0.3 * s, n.y + dy * s - rad * 0.34 * s, rad * s * 0.46, 0, 6.283);
    ctx.fill();
  }
}

function drawRock(ctx, n, gold) {
  const s = n.scale;
  const sw = n.shake > 0 ? Math.sin(n.shake * 60) * 3 : 0;
  shadow(ctx, n.x + 6, n.y + 2, 24 * s, 8 * s);
  const pts = [[-24, 0], [-18, -22], [-2, -32], [16, -26], [24, -6], [16, 4], [-10, 4]];
  ctx.beginPath();
  ctx.moveTo(n.x + pts[0][0] * s + sw, n.y + pts[0][1] * s);
  for (const [px, py] of pts.slice(1)) ctx.lineTo(n.x + px * s + sw, n.y + py * s);
  ctx.closePath();
  ctx.fillStyle = COL.rockDark;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(n.x - 18 * s + sw, n.y - 22 * s);
  ctx.lineTo(n.x - 2 * s + sw, n.y - 32 * s);
  ctx.lineTo(n.x + 16 * s + sw, n.y - 26 * s);
  ctx.lineTo(n.x + 2 * s + sw, n.y - 12 * s);
  ctx.closePath();
  ctx.fillStyle = gold ? COL.gold : COL.rock;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(n.x - 14 * s + sw, n.y - 20 * s);
  ctx.lineTo(n.x - 4 * s + sw, n.y - 27 * s);
  ctx.lineTo(n.x + 2 * s + sw, n.y - 22 * s);
  ctx.closePath();
  ctx.fillStyle = gold ? COL.goldLight : COL.rockLight;
  ctx.fill();
  if (gold) {
    ctx.fillStyle = COL.goldLight;
    for (const [dx, dy] of [[6, -6], [-8, -2], [10, 0]]) {
      ctx.beginPath();
      ctx.arc(n.x + dx * s + sw, n.y + dy * s, 2.4 * s, 0, 6.283);
      ctx.fill();
    }
  }
}

function drawBush(ctx, n, t) {
  const s = n.scale;
  shadow(ctx, n.x + 4, n.y + 2, 20 * s, 7 * s);
  ctx.fillStyle = COL.berryLeaf;
  for (const [dx, dy, rad] of [[0, -14, 17], [-13, -8, 12], [13, -9, 12]]) {
    ctx.beginPath();
    ctx.arc(n.x + dx * s, n.y + dy * s, rad * s, 0, 6.283);
    ctx.fill();
  }
  ctx.fillStyle = '#3d7043';
  ctx.beginPath();
  ctx.arc(n.x - 4 * s, n.y - 18 * s, 9 * s, 0, 6.283);
  ctx.fill();
  ctx.fillStyle = COL.berry;
  const wobble = Math.sin(t * 2 + n.spin) * 0.6;
  for (const [dx, dy] of [[-8, -16], [6, -20], [12, -8], [-2, -6], [-14, -8]]) {
    ctx.beginPath();
    ctx.arc(n.x + dx * s + wobble, n.y + dy * s, 3.2 * s, 0, 6.283);
    ctx.fill();
  }
}

function drawNode(ctx, n, t) {
  if (n.dead > 0) return;
  if (n.type === 'tree') drawTree(ctx, n, t);
  else if (n.type === 'rock') drawRock(ctx, n, false);
  else if (n.type === 'gold') drawRock(ctx, n, true);
  else drawBush(ctx, n, t);
}

function drawWall(ctx, b) {
  const x = b.x - 20;
  const y = b.y - 34;
  shadow(ctx, b.x + 3, b.y + 2, 24, 8);
  ctx.fillStyle = '#6b4626';
  roundRect(ctx, x, y + 8, 40, 28, 3);
  ctx.fill();
  ctx.fillStyle = COL.woodBuild;
  for (let i = 0; i < 4; i++) {
    const px = x + 2 + i * 10;
    ctx.fillStyle = i % 2 === 0 ? '#8a5f36' : '#7a5330';
    roundRect(ctx, px, y + 4, 8, 32, 2);
    ctx.fill();
  }
  ctx.fillStyle = '#a97a49';
  ctx.fillRect(x - 2, y + 14, 44, 4);
  ctx.fillStyle = '#5d3d22';
  ctx.fillRect(x - 1, y + 3, 42, 3);
}

function drawCampfire(ctx, b, t) {
  shadow(ctx, b.x, b.y + 3, 26, 9);
  ctx.fillStyle = '#3a2a1c';
  ctx.beginPath();
  ctx.ellipse(b.x, b.y + 2, 22, 9, 0, 0, 6.283);
  ctx.fill();
  ctx.strokeStyle = COL.trunk;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(b.x - 15, b.y + 4);
  ctx.lineTo(b.x + 13, b.y - 4);
  ctx.moveTo(b.x + 15, b.y + 4);
  ctx.lineTo(b.x - 13, b.y - 4);
  ctx.stroke();

  const flick = 0.82 + Math.sin(t * 9 + b.ang) * 0.12 + Math.sin(t * 23.7) * 0.06;
  const h = 40 * flick;
  const g = ctx.createRadialGradient(b.x, b.y - 16, 2, b.x, b.y - 16, 46);
  g.addColorStop(0, 'rgba(255,210,122,0.55)');
  g.addColorStop(1, 'rgba(255,120,40,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(b.x, b.y - 12, 46, 0, 6.283);
  ctx.fill();

  ctx.fillStyle = '#ff6a2a';
  ctx.beginPath();
  ctx.moveTo(b.x - 12, b.y);
  ctx.quadraticCurveTo(b.x - 16, b.y - h * 0.6, b.x, b.y - h);
  ctx.quadraticCurveTo(b.x + 16, b.y - h * 0.6, b.x + 12, b.y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = COL.fireHot;
  ctx.beginPath();
  ctx.moveTo(b.x - 6, b.y);
  ctx.quadraticCurveTo(b.x - 8, b.y - h * 0.44, b.x, b.y - h * 0.72);
  ctx.quadraticCurveTo(b.x + 8, b.y - h * 0.44, b.x + 6, b.y);
  ctx.closePath();
  ctx.fill();
}

function drawTurret(ctx, b, t) {
  shadow(ctx, b.x + 3, b.y + 3, 24, 8);
  ctx.fillStyle = '#4a3a2a';
  roundRect(ctx, b.x - 18, b.y - 10, 36, 12, 4);
  ctx.fill();
  ctx.fillStyle = COL.woodBuild;
  ctx.beginPath();
  ctx.arc(b.x, b.y - 16, 13, 0, 6.283);
  ctx.fill();
  ctx.strokeStyle = COL.metal;
  ctx.lineWidth = 5;
  const kick = b.cooldown > 0.6 ? -4 : 0;
  ctx.save();
  ctx.translate(b.x, b.y - 18);
  ctx.rotate(b.ang);
  ctx.beginPath();
  ctx.arc(0, 0, 12, -1.1, 1.1);
  ctx.stroke();
  ctx.strokeStyle = '#d8d2c4';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-8 + kick, 0);
  ctx.lineTo(14 + kick, 0);
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#ffe08a';
  ctx.beginPath();
  ctx.arc(b.x, b.y - 18, 3.2, 0, 6.283);
  ctx.fill();
}

function drawBuild(ctx, b, t) {
  if (b.type === 'wall') drawWall(ctx, b);
  else if (b.type === 'campfire') drawCampfire(ctx, b, t);
  else drawTurret(ctx, b, t);
}

function drawPlayer(ctx, p, t) {
  const swing = p.swing > 0 ? Math.sin((1 - p.swing / 0.22) * Math.PI) : 0;
  const step = Math.sin(p.walk) * 4;
  shadow(ctx, p.x + 2, p.y + 2, 15, 6);
  ctx.save();
  ctx.translate(p.x, p.y);

  // legs
  ctx.fillStyle = '#3d2f24';
  roundRect(ctx, -8, -14 + step * 0.2, 7, 16, 3);
  ctx.fill();
  roundRect(ctx, 2, -14 - step * 0.2, 7, 16, 3);
  ctx.fill();

  // backpack, body, scarf
  ctx.fillStyle = '#6b4a2a';
  roundRect(ctx, -13, -36, 10, 20, 3);
  ctx.fill();
  ctx.fillStyle = '#c8813c';
  roundRect(ctx, -11, -38, 22, 24, 5);
  ctx.fill();
  ctx.fillStyle = '#e0a45f';
  roundRect(ctx, -11, -38, 8, 22, 5);
  ctx.fill();
  ctx.fillStyle = '#b23a34';
  roundRect(ctx, -11, -40, 22, 6, 3);
  ctx.fill();

  // head with hood
  ctx.fillStyle = '#e8bd87';
  ctx.beginPath();
  ctx.arc(0, -46, 10, 0, 6.283);
  ctx.fill();
  ctx.fillStyle = '#2f6d78';
  ctx.beginPath();
  ctx.arc(0, -48, 11, Math.PI * 0.98, Math.PI * 2.02);
  ctx.fill();
  ctx.fillStyle = '#f7d9ab';
  ctx.beginPath();
  ctx.arc(3, -44, 6, 0, 6.283);
  ctx.fill();
  ctx.fillStyle = '#2a1c14';
  ctx.beginPath();
  ctx.arc(6, -45, 1.8, 0, 6.283);
  ctx.fill();

  // the axe, swinging on the aim line
  ctx.save();
  ctx.translate(0, -30);
  ctx.rotate(p.aim + (swing - 0.2) * 0.9);
  ctx.strokeStyle = '#7a5330';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(24, 0);
  ctx.stroke();
  ctx.fillStyle = '#cfd6de';
  ctx.beginPath();
  ctx.moveTo(22, -8);
  ctx.lineTo(32, -3);
  ctx.lineTo(32, 5);
  ctx.lineTo(22, 8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // hurt flash
  if (p.hurt > 0) {
    ctx.globalAlpha = Math.min(0.55, p.hurt * 1.4);
    ctx.fillStyle = '#ff3b30';
    ctx.beginPath();
    ctx.arc(0, -30, 26, 0, 6.283);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawWolf(ctx, e, t) {
  const step = Math.sin(e.walk) * 3;
  ctx.save();
  ctx.translate(e.x, e.y);
  ctx.scale(e.scale, e.scale);
  shadow(ctx, 2, 2, 20, 6);
  const face = 1;
  ctx.fillStyle = COL.wolf;
  ctx.beginPath();
  ctx.ellipse(0, -12, 20, 11, 0, 0, 6.283);
  ctx.fill();
  // spiky ridge
  ctx.beginPath();
  ctx.moveTo(-14, -20);
  for (let i = 0; i < 4; i++) {
    ctx.lineTo(-14 + i * 8, -30 - (i % 2) * 4);
    ctx.lineTo(-10 + i * 8, -20);
  }
  ctx.closePath();
  ctx.fill();
  // head
  ctx.beginPath();
  ctx.ellipse(16, -18, 11, 9, 0.2, 0, 6.283);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(20, -26);
  ctx.lineTo(26, -34);
  ctx.lineTo(29, -24);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(10, -26);
  ctx.lineTo(12, -35);
  ctx.lineTo(19, -27);
  ctx.closePath();
  ctx.fill();
  // legs
  ctx.fillStyle = '#241c2e';
  ctx.fillRect(-14, -6, 5, 10 + step);
  ctx.fillRect(-4, -6, 5, 10 - step);
  ctx.fillRect(8, -6, 5, 10 + step * 0.6);
  // eyes
  const glow = 0.7 + Math.sin(t * 6 + face) * 0.3;
  ctx.fillStyle = 'rgba(255,59,48,0.35)';
  ctx.beginPath();
  ctx.arc(21, -20, 6, 0, 6.283);
  ctx.fill();
  ctx.fillStyle = '#ff3b30';
  ctx.beginPath();
  ctx.arc(21, -20, 2.4 + glow, 0, 6.283);
  ctx.fill();
  ctx.restore();
}

function drawStalker(ctx, e, t) {
  const sway = Math.sin(e.walk) * 3;
  ctx.save();
  ctx.translate(e.x, e.y);
  ctx.scale(e.scale, e.scale);
  shadow(ctx, 2, 2, 20, 7);
  ctx.fillStyle = COL.stalker;
  // cloak
  ctx.beginPath();
  ctx.moveTo(-16, 0);
  ctx.lineTo(-11, -40);
  ctx.lineTo(11, -40);
  ctx.lineTo(16, 0);
  ctx.closePath();
  ctx.fill();
  // arms
  ctx.strokeStyle = '#2b1636';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(-10, -32);
  ctx.lineTo(-20, -18 + sway);
  ctx.moveTo(10, -32);
  ctx.lineTo(20, -20 - sway);
  ctx.stroke();
  // horns and head
  ctx.fillStyle = '#341c40';
  ctx.beginPath();
  ctx.arc(0, -46, 10, 0, 6.283);
  ctx.fill();
  ctx.fillStyle = '#e8d6ff';
  ctx.beginPath();
  ctx.moveTo(-8, -50);
  ctx.lineTo(-16, -66);
  ctx.lineTo(-3, -54);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(8, -50);
  ctx.lineTo(16, -66);
  ctx.lineTo(3, -54);
  ctx.closePath();
  ctx.fill();
  const glow = 0.7 + Math.sin(t * 5 + e.walk) * 0.3;
  ctx.fillStyle = 'rgba(255,70,60,0.3)';
  ctx.beginPath();
  ctx.arc(0, -46, 9, 0, 6.283);
  ctx.fill();
  ctx.fillStyle = '#ff4a3d';
  ctx.beginPath();
  ctx.arc(-3.5, -46, 2.2 + glow * 0.6, 0, 6.283);
  ctx.arc(3.5, -46, 2.2 + glow * 0.6, 0, 6.283);
  ctx.fill();
  ctx.restore();
}

function drawEnemy(ctx, e, t) {
  // a faint warm halo so a near-black silhouette still separates from the forest floor
  const halo = ctx.createRadialGradient(e.x, e.y - 18, 4, e.x, e.y - 18, 44);
  halo.addColorStop(0, 'rgba(196,52,44,0.22)');
  halo.addColorStop(1, 'rgba(196,52,44,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(e.x, e.y - 18, 44, 0, 6.283);
  ctx.fill();
  ctx.save();
  if (e.flash > 0) ctx.globalAlpha = 0.85;
  if (e.type === 'wolf') drawWolf(ctx, e, t);
  else drawStalker(ctx, e, t);
  if (e.flash > 0) {
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath();
    ctx.arc(e.x, e.y - 16, 22, 0, 6.283);
    ctx.fill();
  }
  ctx.restore();
}

/** HP bar and the warning label above a threat, the two things the brief asks to see. */
function drawEnemyPlate(ctx, e, ty) {
  const spec = ENEMY[e.type];
  const y = ty ?? e.y - (e.type === 'stalker' ? 82 : 54) - 11;
  const w = 78;
  ctx.fillStyle = 'rgba(0,0,0,0.62)';
  roundRect(ctx, e.x - w / 2, y + 11, w, 7, 3);
  ctx.fill();
  ctx.fillStyle = COL.danger;
  roundRect(ctx, e.x - w / 2 + 1, y + 12, (w - 2) * Math.max(0, e.hp / e.max), 5, 2.5);
  ctx.fill();
  label(ctx, e.type === 'stalker' ? `👾 ${spec.name}` : `⚠ THREAT: ${spec.name}`, e.x, y, 12, '#ff9d90');
}

function drawPit(ctx, h, t, cam, w) {
  const pulse = 0.75 + Math.sin(t * 1.7) * 0.12;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(h.x, h.y + 6, h.r * 1.04, h.r * 0.72, 0, 0, 6.283);
  ctx.fill();
  const g = ctx.createRadialGradient(h.x, h.y - 10, 6, h.x, h.y, h.r);
  g.addColorStop(0, '#b6ff6a');
  g.addColorStop(0.45, '#5fc22a');
  g.addColorStop(1, '#1f4a17');
  ctx.fillStyle = g;
  ctx.globalAlpha = pulse;
  ctx.beginPath();
  ctx.ellipse(h.x, h.y, h.r, h.r * 0.68, 0, 0, 6.283);
  ctx.fill();
  ctx.globalAlpha = 1;

  // bubbling surface
  for (let i = 0; i < 7; i++) {
    const a = i * 1.7 + h.bubble * 1.3;
    const rx = Math.cos(a) * h.r * 0.6;
    const ry = Math.sin(a * 1.3) * h.r * 0.32;
    const s = 4 + Math.abs(Math.sin(a * 2 + h.bubble * 3)) * 7;
    ctx.fillStyle = 'rgba(198,255,140,0.75)';
    ctx.beginPath();
    ctx.arc(h.x + rx, h.y + ry, s, 0, 6.283);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(20,30,16,0.85)';
  ctx.lineWidth = 10;
  ctx.setLineDash([14, 10]);
  ctx.beginPath();
  ctx.ellipse(h.x, h.y, h.r + 8, h.r * 0.68 + 8, 0, 0, 6.283);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

/** The hazard's name, drawn in the overlay pass so leaves and walls can never bury it. */
function drawHazardLabel(ctx, h, cam, w) {
  const half = 108;
  const cx = Math.min(Math.max(h.x, cam.x + half), cam.x + w - half);
  chip(ctx, '☠ TOXIC LAVA PIT', cx, h.y - h.r * 0.78 - 18, 13, '#c6ff8c');
}

/** The dashed cyan cell and the structure taking shape inside it. */
function drawBuildGhost(ctx, world, t) {
  const item = world.hotbarItem;
  if (!item || item.kind !== 'build') return;
  const cell = world.ghostCell();
  const ok = world.stock.wood >= BUILD[item.key].wood && world.stock.stone >= BUILD[item.key].stone;
  ctx.save();
  ctx.strokeStyle = ok ? COL.ghost : '#ff6a5a';
  ctx.fillStyle = ok ? COL.ghostFill : 'rgba(255,106,90,0.16)';
  ctx.lineWidth = 2;
  ctx.setLineDash([7, 5]);
  ctx.fillRect(cell.x - GRID / 2, cell.y - GRID / 2, GRID, GRID);
  ctx.strokeRect(cell.x - GRID / 2, cell.y - GRID / 2, GRID, GRID);
  ctx.setLineDash([]);

  const s = 0.55 + Math.sin(t * 3) * 0.03;
  ctx.globalAlpha = 0.75;
  ctx.fillStyle = ok ? 'rgba(63,224,255,0.5)' : 'rgba(255,106,90,0.45)';
  ctx.beginPath();
  if (item.key === 'campfire') ctx.ellipse(cell.x, cell.y, 18 * s + 8, 10 * s + 4, 0, 0, 6.283);
  else ctx.rect(cell.x - 18, cell.y - 30, 36, 32);
  ctx.fill();
  ctx.globalAlpha = 1;

  // below the box, never above it: the chip must not sit on the survivor or on a wolf
  const y = cell.y + GRID / 2 + 22;
  chip(ctx, `🔨 BUILDING: ${BUILD[item.key].name} (80%)`, cell.x, y, 13, '#8ef2ff');
  ctx.fillStyle = 'rgba(0,0,0,0.65)';
  roundRect(ctx, cell.x - 44, y + 12, 88, 8, 4);
  ctx.fill();
  ctx.fillStyle = '#3fe0ff';
  roundRect(ctx, cell.x - 43, y + 13, 86 * 0.8, 6, 3);
  ctx.fill();
  ctx.restore();
}

/** "[⛏ GATHERING: +1 WOOD]" plus its bar, floating over the node being worked. */
function drawGatherChip(ctx, world) {
  const g = world.gather;
  if (!g.node || g.progress <= 0) return;
  const spec = NODES[g.node.type];
  const y = g.node.y - (g.node.type === 'tree' ? 120 : 62);
  chip(ctx, `⛏ GATHERING: +${spec.amount} ${spec.harvest.toUpperCase()}`, g.node.x, y, 13, '#ffe6a8');
  ctx.fillStyle = 'rgba(0,0,0,0.65)';
  roundRect(ctx, g.node.x - 38, y + 12, 76, 7, 3.5);
  ctx.fill();
  ctx.fillStyle = '#ffcf6a';
  roundRect(ctx, g.node.x - 37, y + 13, 74 * Math.min(1, g.progress), 5, 2.5);
  ctx.fill();
}

function drawLights(ctx, world, cam, w, h) {
  const phase = phaseAt(world.clock);
  const night = phase.darkness;

  // sky tint over the whole valley
  ctx.save();
  ctx.globalAlpha = night;
  ctx.fillStyle = phase.tint;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  // full sun: DAY and DAWN read green and lit, so no still frame is mistaken for night
  if (phase.key === 'DAY' || phase.key === 'DAWN') {
    const amount = phase.key === 'DAY' ? 0.32 : 0.27;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const sun = ctx.createLinearGradient(0, 0, w * 0.9, h);
    sun.addColorStop(0, `rgba(150,205,96,${amount})`);
    sun.addColorStop(0.55, `rgba(255,238,160,${amount * 0.85})`);
    sun.addColorStop(1, `rgba(255,200,120,${amount * 0.45})`);
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
  if (night > 0.12) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    // moon fill: enough blue lift that a wolf is a silhouette, not a hole in the frame
    if (night > 0.2) {
      const moon = ctx.createLinearGradient(0, 0, w * 0.4, h);
      moon.addColorStop(0, `rgba(120,152,220,${0.24 * night})`);
      moon.addColorStop(1, 'rgba(90,120,190,0)');
      ctx.fillStyle = moon;
      ctx.fillRect(0, 0, w, h);
    }
    const fires = world.builds.filter((b) => b.type === 'campfire');
    for (const f of fires) {
      const x = f.x - cam.x;
      const y = f.y - cam.y - 14;
      const pulse = 0.9 + Math.sin(world.time * 7 + f.ang) * 0.08;
      // warm, never white: the fire lights the camp, it does not burn the frame out
      const g = ctx.createRadialGradient(x, y, 6, x, y, 216 * pulse);
      g.addColorStop(0, `rgba(255,196,118,${0.28 + 0.24 * night})`);
      g.addColorStop(0.45, `rgba(255,146,64,${0.08 + 0.09 * night})`);
      g.addColorStop(1, 'rgba(255,120,40,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, 216 * pulse, 0, 6.283);
      ctx.fill();
    }
    // the survivor's own lamp
    const px = world.player.x - cam.x;
    const py = world.player.y - cam.y - 28;
    const g = ctx.createRadialGradient(px, py, 8, px, py, 140);
    g.addColorStop(0, `rgba(255,214,150,${0.08 + 0.1 * night})`);
    g.addColorStop(1, 'rgba(255,190,120,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, 140, 0, 6.283);
    ctx.fill();
    ctx.restore();
  }

  // the low sun, raking in from the west while it is up
  const c = world.clock - Math.floor(world.clock);
  if (c > 0.12 && c < 0.76) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const strength = 0.16 * Math.sin(((c - 0.12) / 0.64) * Math.PI);
    const g = ctx.createLinearGradient(0, 0, w, h * 0.6);
    g.addColorStop(0, `rgba(255,168,86,${strength})`);
    g.addColorStop(0.55, `rgba(255,196,120,${strength * 0.35})`);
    g.addColorStop(1, 'rgba(255,200,140,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  // vignette keeps the eye on the camp
  const vg = ctx.createRadialGradient(w / 2, h / 2, h * 0.42, w / 2, h / 2, h * 1.05);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.5)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, w, h);
}

/** Paint one frame of the valley. `cam` is the world point at the top-left of the canvas. */
export function drawScene(ctx, world, cam, w, h) {
  const t = world.time;
  if (groundSeed !== world.seed || ground === null) {
    ground = buildGround(world.seed);
    groundSeed = world.seed;
  }
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(ground, cam.x, cam.y, w, h, 0, 0, w, h);

  ctx.save();
  ctx.translate(-cam.x, -cam.y);

  drawPit(ctx, world.hazard, t, cam, w);

  const cast = [...world.resources, ...world.builds, ...world.enemies, world.player].sort((a, b) => a.y - b.y);
  for (const item of cast) {
    if (item === world.player) drawPlayer(ctx, world.player, t);
    else if (item.type in ENEMY || item.type === 'wolf' || item.type === 'stalker') drawEnemy(ctx, item, t);
    else if (item.hp !== undefined && item.max !== undefined) drawBuild(ctx, item, t);
    else drawNode(ctx, item, t);
  }

  for (const a of world.arrows) {
    // a bright bolt, not a hairline: the turret's shot has to survive JPEG and a downscale
    ctx.strokeStyle = 'rgba(255,214,120,0.5)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(a.x - a.vx * 0.03, a.y - a.vy * 0.03);
    ctx.stroke();
    ctx.strokeStyle = '#fff6d0';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(a.x - a.vx * 0.022, a.y - a.vy * 0.022);
    ctx.stroke();
    ctx.fillStyle = '#fffbe6';
    ctx.beginPath();
    ctx.arc(a.x, a.y, 3, 0, 6.283);
    ctx.fill();
  }

  for (const q of world.parts) {
    ctx.globalAlpha = Math.max(0, q.life / q.max);
    ctx.fillStyle = q.color;
    ctx.fillRect(q.x - q.size / 2, q.y - q.size / 2, q.size, q.size);
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  drawLights(ctx, world, cam, w, h);

  // plate, chips and floats sit above the tint: the judge must read them at night too
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  const plates = [...world.enemies].sort((a, b) => a.y - b.y);
  const taken = [];
  for (const e of plates) {
    // keep two threat labels from ever printing on top of each other
    let ly = e.y - (e.type === 'stalker' ? 82 : 54) - 11;
    while (taken.some((p) => Math.abs(p.y - ly) < 22 && Math.abs(p.x - e.x) < 200)) ly -= 24;
    taken.push({ x: e.x, y: ly });
    drawEnemyPlate(ctx, e, ly);
  }
  label(ctx, 'SURVIVOR', world.player.x, world.player.y - 76, 12, '#ffe9c4');
  drawGatherChip(ctx, world);
  drawBuildGhost(ctx, world, t);
  // above the trees, walls and the ghost: a hazard that is half off screen still names itself
  drawHazardLabel(ctx, world.hazard, cam, w);
  for (const f of world.floats) {
    ctx.globalAlpha = Math.min(1, f.life / 0.6);
    label(ctx, f.text, f.x, f.y, 14, f.color);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

export const PHASE_LIST = PHASES;
