// The screen furniture, drawn straight onto the canvas so a still frame carries all of it:
// vitals top-left, the day/night dial top-centre, the base threat board top-right, and the five-slot
// hotbar bottom-centre. Every number is rendered at 16px or more with a hard outline.

import { BUILD, COL, HOTBAR, PLAYER, WORLD, phaseAt } from './config.js';
import { chip, label, roundRect } from './render.js';

function panel(ctx, x, y, w, h, edge = COL.panelEdge) {
  ctx.fillStyle = COL.panel;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = edge;
  ctx.lineWidth = 2;
  ctx.stroke();
}

function bar(ctx, x, y, w, h, ratio, color, glow = false) {
  ctx.fillStyle = 'rgba(255,255,255,0.13)';
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fill();
  const fill = Math.max(0, Math.min(1, ratio)) * (w - 4);
  if (fill > 0) {
    ctx.fillStyle = color;
    roundRect(ctx, x + 2, y + 2, fill, h - 4, (h - 4) / 2);
    ctx.fill();
    if (glow) {
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = '#ffffff';
      roundRect(ctx, x + 2, y + 2, fill, (h - 4) * 0.42, (h - 4) / 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.stroke();
}

/** ❤️ HEALTH and 🍖 HUNGER, the brief's first mandatory readout. */
function vitals(ctx, world) {
  const p = world.player;
  const x = 14;
  const y = 12;
  const w = 312;
  const h = 112;
  panel(ctx, x, y, w, h);
  label(ctx, 'SURVIVOR VITALS', x + 14, y + 20, 12, COL.textDim, 'left');

  label(ctx, `❤️ HEALTH: ${Math.round(p.hp)} / ${PLAYER.hpMax}`, x + 14, y + 46, 18, '#ffd9d4', 'left');
  bar(ctx, x + 14, y + 58, w - 28, 12, p.hp / PLAYER.hpMax, COL.health, true);

  label(ctx, `🍖 HUNGER: ${Math.round(p.hunger)} / ${PLAYER.hungerMax}`, x + 14, y + 84, 18, '#ffe6c2', 'left');
  bar(ctx, x + 14, y + 96, w - 28, 12, p.hunger / PLAYER.hungerMax, COL.hunger, true);
}

/** Sun dial, moon dial, arc, and the phase in words: "DAY 1 - DUSK (NIGHT APPROACHING)". */
function dayDial(ctx, world, w) {
  const phase = phaseAt(world.clock);
  const bw = 452;
  const bh = 66;
  const x = (w - bw) / 2;
  const y = 12;
  panel(ctx, x, y, bw, bh);

  const progress = world.clock - Math.floor(world.clock);
  const isNight = phase.key === 'NIGHT';
  label(ctx, '☀️', x + 24, y + 22, 20, isNight ? '#6f7a90' : '#ffd166');
  label(ctx, '🌙', x + bw - 24, y + 22, 20, isNight ? '#bcd4ff' : '#6d7590');

  // the phase has to read as a clock, not as a caption: DAWN, DAYLIGHT, DUSK, NIGHT
  const suffix = { DAWN: '(SUNRISE)', DAY: '(NOON)', DUSK: '(NIGHT APPROACHING)', NIGHT: '(DARKNESS FALLS)' }[phase.key];
  const name = phase.key === 'DAY' ? 'DAYLIGHT' : phase.key;
  const words = `DAY ${world.day} - ${name} ${suffix}`;
  label(ctx, words, x + bw / 2, y + 24, 17, '#ffffff');

  const ax = x + 48;
  const aw = bw - 96;
  const ay = y + 42;
  bar(ctx, ax, ay, aw, 12, progress, phase.key === 'NIGHT' ? '#5b79b8' : '#e9a35a', true);

  // the four phase ticks, so the dial reads as a cycle and not a loading bar
  for (const [key, at] of [['DAWN', 0], ['DAY', 0.14], ['DUSK', 0.52], ['NIGHT', 0.74]]) {
    const tx = ax + at * aw;
    ctx.fillStyle = phase.key === key ? '#ffe6a8' : 'rgba(255,255,255,0.4)';
    ctx.fillRect(tx, ay - 3, 2, 6);
  }
  const px = ax + Math.min(1, progress) * aw;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(px, ay + 6, 5, 0, 6.283);
  ctx.fill();
  ctx.fillStyle = '#0a0e14';
  ctx.beginPath();
  ctx.arc(px, ay + 6, 2, 0, 6.283);
  ctx.fill();

  label(ctx, 'DAWN', ax - 6, y + 60, 10, 'rgba(255,255,255,0.55)', 'left');
  label(ctx, 'NIGHT', ax + aw + 6, y + 60, 10, 'rgba(255,255,255,0.55)', 'right');
}

/** What the camp has standing and what is moving in the dark. */
function threatBoard(ctx, world, w) {
  const bw = 274;
  const x = w - bw - 14;
  const y = 12;
  panel(ctx, x, y, bw, 66);
  const walls = world.builds.filter((b) => b.type === 'wall').length;
  const turrets = world.builds.filter((b) => b.type === 'turret').length;
  const fires = world.builds.filter((b) => b.type === 'campfire').length;
  label(ctx, `🛡 BASE: ${walls} WALLS · ${turrets} TURRET · ${fires} FIRE`, x + 12, y + 24, 13, '#cfe3ff', 'left');
  const alarm = world.enemies.length > 0;
  label(ctx, `⚠ THREATS: ${world.enemies.length}`, x + 12, y + 47, 13, alarm ? '#ffb2a6' : '#a8e6b4', 'left');
  label(ctx, `☠ KILLS ${world.totals.kills}`, x + bw - 12, y + 47, 13, '#c8d3e2', 'right');
}

function hotbar(ctx, world, w, h) {
  const slotW = 96;
  const slotH = 80;
  const gap = 8;
  const total = HOTBAR.length * slotW + (HOTBAR.length - 1) * gap;
  const x0 = (w - total) / 2;
  const y = h - slotH - 18;

  label(ctx, '🎒 INVENTORY & BUILD HOTBAR', w / 2, y - 14, 13, COL.textDim);

  HOTBAR.forEach((item, i) => {
    const x = x0 + i * (slotW + gap);
    const selected = world.hotbar === i;
    const count = world.stock[item.key] ?? null;
    const cost = item.kind === 'build' ? BUILD[item.key] : null;
    const affordable = !cost || (world.stock.wood >= cost.wood && world.stock.stone >= cost.stone);

    ctx.fillStyle = selected ? 'rgba(24,48,64,0.94)' : COL.panel;
    roundRect(ctx, x, y, slotW, slotH, 9);
    ctx.fill();
    ctx.strokeStyle = selected ? '#3fe0ff' : affordable ? 'rgba(150,176,205,0.5)' : 'rgba(120,90,90,0.6)';
    ctx.lineWidth = selected ? 2.5 : 1.6;
    ctx.stroke();

    // slot number, the key you press
    label(ctx, String(item.slot), x + 9, y + 12, 11, selected ? '#3fe0ff' : 'rgba(255,255,255,0.45)', 'left');
    label(ctx, item.icon, x + slotW / 2, y + 30, 24, '#ffffff');
    label(ctx, item.name, x + slotW / 2, y + 52, 12, affordable ? '#e8eef7' : '#c79a9a');

    if (count !== null) label(ctx, `x${count}`, x + slotW / 2, y + 68, 15, '#ffe6a8');
    else {
      const text = cost ? `🪵${cost.wood} 🪨${cost.stone}` : 'READY';
      label(ctx, text, x + slotW / 2, y + 68, 12, affordable ? '#9fe6b6' : '#ff9b8c');
    }
  });
}

function hint(ctx, world, w, h) {
  const y = h - 98;
  label(ctx, 'WASD MOVE · MOUSE AIM · LMB GATHER / STRIKE', 16, y, 12, 'rgba(220,232,245,0.7)', 'left');
  label(ctx, '1-6 HOTBAR · 3 EAT · 4-6 BUILD · R PLACE', 16, y + 18, 12, 'rgba(220,232,245,0.55)', 'left');
}

function toast(ctx, world, w, h) {
  if (!world.toast || world.toast.life <= 0) return;
  const a = Math.min(1, world.toast.life / 0.6);
  ctx.globalAlpha = a;
  chip(ctx, world.toast.text, w / 2, h - 128, 15, world.toast.color ?? '#ffe6a8');
  ctx.globalAlpha = 1;
}

/** One call per frame, in screen space. */
export function drawHud(ctx, world, w, h) {
  vitals(ctx, world);
  dayDial(ctx, world, w);
  threatBoard(ctx, world, w);
  hotbar(ctx, world, w, h);
  hint(ctx, world, w, h);
  toast(ctx, world, w, h);
}

export { WORLD, COL };
