// The simulation: world generation, the player, resources, buildings, enemies, projectiles and the
// particle/floating-text layer. Nothing here draws; render.js reads this state and paints it.

import { BUILD, CAMP, DAY_SECONDS, ENEMY, GRID, HOTBAR, NODES, PLAYER, WORLD, phaseAt } from './config.js';

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

export class World {
  constructor(seed = 7) {
    this.seed = seed;
    this.reset(seed);
  }

  /** A fresh run. `seed` decides every random placement, so a shot pose replays byte for byte. */
  reset(seed = this.seed) {
    this.seed = seed;
    this.rng = mulberry32(seed);
    this.clock = 0.62; // dusk: the game opens with night coming
    this.day = 1;
    this.time = 0;
    this.paused = false;
    this.screenShake = 0;
    this.player = {
      x: CAMP.x + 26, y: CAMP.y + 34, vx: 0, vy: 0, facing: 1, aim: -0.5,
      hp: 88, hunger: 72, hurt: 0, swing: 0, walk: 0, dead: 0,
    };
    this.stock = { wood: 14, stone: 9, berries: 6 };
    this.hotbar = 3; // the wall slot starts hot: the build preview is live from frame one
    this.resources = [];
    this.builds = [];
    this.enemies = [];
    this.arrows = [];
    this.parts = [];
    this.floats = [];
    this.hazard = { x: CAMP.x + 330, y: CAMP.y + 150, r: 96, bubble: 0 };
    this.gather = { node: null, progress: 0 };
    this.totals = { wood: 0, stone: 0, berries: 0, built: 0, kills: 0 };
    this.audio = [];
    this.toast = null;
    this.wave = 0;
    this.idle = 0;
    this.spawnTimer = 4;
    this.generate();
    this.raiseCamp();
    this.openingPack();
  }

  /** Scatter nodes in rings around camp, keeping the clearing and the pit clear. */
  generate() {
    const r = this.rng;
    const keepOut = (x, y) => {
      if (dist(x, y, CAMP.x, CAMP.y) < 250) return false;
      if (dist(x, y, this.hazard.x, this.hazard.y) < this.hazard.r + 46) return false;
      return true;
    };
    const put = (type, x, y) => {
      const spec = NODES[type];
      this.resources.push({
        id: this.resources.length, type, x, y, hits: spec.hits, max: spec.hits,
        dead: 0, respawn: spec.respawn, shake: 0, scale: 0.85 + r() * 0.4, spin: r() * 6.28,
      });
    };
    // A readable grove right where the player wakes: the cover frame is built from these.
    put('tree', CAMP.x - 118, CAMP.y - 96);
    put('tree', CAMP.x + 132, CAMP.y - 74);
    put('tree', CAMP.x - 168, CAMP.y + 116);
    put('tree', CAMP.x + 214, CAMP.y + 128);
    put('rock', CAMP.x - 34, CAMP.y - 140);
    put('rock', CAMP.x + 196, CAMP.y - 156);
    put('rock', CAMP.x - 236, CAMP.y - 24);
    put('bush', CAMP.x - 92, CAMP.y + 158);
    put('bush', CAMP.x + 96, CAMP.y + 196);
    put('gold', CAMP.x + 300, CAMP.y - 210);
    put('tree', CAMP.x - 320, CAMP.y - 210);
    put('tree', CAMP.x + 400, CAMP.y + 40);
    put('rock', CAMP.x + 350, CAMP.y + 250);
    // Within the survivor's reach at the spawn point, so an untouched game gathers from second zero.
    put('tree', CAMP.x + 96, CAMP.y + 44);

    // Then the wider valley, thinning out toward the treeline.
    for (let i = 0; i < 120; i++) {
      const x = 90 + r() * (WORLD.w - 180);
      const y = 90 + r() * (WORLD.h - 180);
      if (!keepOut(x, y)) continue;
      const roll = r();
      put(roll < 0.52 ? 'tree' : roll < 0.78 ? 'rock' : roll < 0.93 ? 'bush' : 'gold', x, y);
    }
  }

  /** The starter base from the brief: campfire, three walls, one turret. */
  raiseCamp() {
    const add = (type, x, y, ang = 0) => {
      this.builds.push({ type, x, y, hp: BUILD[type].hp, max: BUILD[type].hp, ang, cooldown: 0, flash: 0, born: 1 });
    };
    add('campfire', CAMP.x - 44, CAMP.y + 8);
    add('wall', CAMP.x - 126, CAMP.y + 44);
    add('wall', CAMP.x - 126, CAMP.y + 84);
    add('wall', CAMP.x + 54, CAMP.y + 96);
    add('turret', CAMP.x + 62, CAMP.y - 22, 0.4);
  }

  phase() {
    return phaseAt(this.clock);
  }

  /** The selected hotbar entry, or null: the build ghost and HUD both read it. */
  get hotbarItem() {
    return HOTBAR[this.hotbar] ?? null;
  }

  /** HUD numbers the day/night banner reads: how far the sun is through its arc. */
  sunProgress() {
    return this.clock - Math.floor(this.clock);
  }

  spawnEnemy(type, x, y) {
    const spec = ENEMY[type];
    this.enemies.push({
      type, x, y, hp: spec.hp, max: spec.hp, atk: 0, walk: this.rng() * 6.28,
      flash: 0, hurt: 0, vx: 0, vy: 0, scale: 0.92 + this.rng() * 0.2,
    });
  }

  /** Enemies stay inside a ring just past the camera edge, the way a real threat arrives. */
  spawnWave(count = 1) {
    for (let i = 0; i < count; i++) {
      // the view is 1280x480, so the edge is its sides: spawn on that band, already in frame
      const side = this.rng() < 0.5 ? -1 : 1;
      const x = clamp(this.player.x + side * (556 + this.rng() * 70), 60, WORLD.w - 60);
      const y = clamp(this.player.y + (this.rng() * 2 - 1) * 186, 60, WORLD.h - 60);
      this.spawnEnemy(this.rng() < 0.32 ? 'stalker' : 'wolf', x, y);
    }
  }

  /** Three threats already walking in on the opening frame: the game is a live scene at second zero. */
  openingPack() {
    const p = this.player;
    this.spawnEnemy('wolf', p.x + 452, p.y + 44);
    this.spawnEnemy('stalker', p.x + 506, p.y + 158);
    this.spawnEnemy('wolf', p.x + 462, p.y + 96);
    this.spawnTimer = 6;
  }

  float(x, y, text, color) {
    this.floats.push({ x, y, text, color, life: 1.5, max: 1.5, vy: -26 });
  }

  burst(x, y, color, n = 8, spread = 70, size = 3) {
    for (let i = 0; i < n; i++) {
      const a = this.rng() * Math.PI * 2;
      const sp = 24 + this.rng() * spread;
      this.parts.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 18, color,
        life: 0.5 + this.rng() * 0.5, max: 1, size: size * (0.6 + this.rng()),
      });
    }
  }

  /** Nearest live node in front of the player, the one a held mouse gathers. */
  nodeInReach(anyFacing = false) {
    const p = this.player;
    let best = null;
    let bestScore = Infinity;
    for (const n of this.resources) {
      if (n.dead > 0) continue;
      const d = dist(p.x, p.y, n.x, n.y);
      if (d > PLAYER.reach) continue;
      const a = Math.atan2(n.y - p.y, n.x - p.x);
      const facing = Math.cos(a - p.aim);
      if (!anyFacing && facing < 0.1) continue;
      const score = d - facing * 30;
      if (score < bestScore) {
        bestScore = score;
        best = n;
      }
    }
    return best;
  }

  enemyInReach() {
    const p = this.player;
    let best = null;
    let bd = 70;
    for (const e of this.enemies) {
      const d = dist(p.x, p.y, e.x, e.y);
      if (d < bd + ENEMY[e.type].radius) {
        bd = d;
        best = e;
      }
    }
    return best;
  }

  /** The grid cell the build ghost sits in: in front of the player, snapped, or a shot's fixed cell. */
  ghostCell() {
    if (this.ghostAt) return this.ghostAt;
    const p = this.player;
    const gx = Math.round((p.x + Math.cos(p.aim) * 74) / GRID) * GRID;
    const gy = Math.round((p.y + Math.sin(p.aim) * 74) / GRID) * GRID;
    return { x: gx, y: gy };
  }

  canBuild(x, y, type) {
    for (const b of this.builds) if (dist(x, y, b.x, b.y) < 30) return false;
    for (const n of this.resources) if (n.dead === 0 && dist(x, y, n.x, n.y) < 34) return false;
    if (dist(x, y, this.hazard.x, this.hazard.y) < this.hazard.r) return false;
    return dist(x, y, this.player.x, this.player.y) < 170;
  }

  build(type) {
    const spec = BUILD[type];
    const cell = this.ghostCell();
    if (!this.canBuild(cell.x, cell.y, type)) {
      this.float(this.player.x, this.player.y - 54, 'BLOCKED', '#ff8a7a');
      return false;
    }
    if (this.stock.wood < spec.wood || this.stock.stone < spec.stone) {
      this.float(this.player.x, this.player.y - 54, 'NEED WOOD', '#ffce6a');
      return false;
    }
    this.stock.wood -= spec.wood;
    this.stock.stone -= spec.stone;
    this.builds.push({ type, x: cell.x, y: cell.y, hp: spec.hp, max: spec.hp, ang: this.rng() * 6.28, cooldown: 0, flash: 0, born: 0 });
    this.totals.built++;
    this.float(cell.x, cell.y - 40, `+1 ${spec.name}`, '#8ee6b4');
    this.burst(cell.x, cell.y, '#c8a06a', 10, 50, 3);
    return true;
  }

  eat() {
    if (this.stock.berries <= 0) {
      this.float(this.player.x, this.player.y - 56, 'NO BERRIES', '#ffce6a');
      return false;
    }
    this.stock.berries--;
    this.player.hunger = Math.min(PLAYER.hungerMax, this.player.hunger + 16);
    this.float(this.player.x, this.player.y - 56, '+16 HUNGER', '#8ef0a0');
    return true;
  }

  hitEnemy(e, damage) {
    e.hp -= damage;
    e.flash = 0.22;
    this.audio.push('hit');
    this.burst(e.x, e.y - 10, '#c93a35', 6, 50, 2.4);
    if (e.hp <= 0) {
      this.totals.kills++;
      this.burst(e.x, e.y, '#3b2233', 16, 110, 3.4);
      this.float(e.x, e.y - 30, `+${ENEMY[e.type].xp} SOUL`, '#b48cff');
      this.enemies = this.enemies.filter((x) => x !== e);
    }
  }

  /** One tap of the axe: the click that gathers, or the swing that lands on a wolf. */
  swing() {
    const p = this.player;
    if (p.dead > 0) return;
    p.swing = 0.22;
    const foe = this.enemyInReach();
    if (foe) {
      this.hitEnemy(foe, 14);
      this.screenShake = Math.max(this.screenShake, 3);
      return;
    }
    const node = this.nodeInReach();
    if (node) {
      this.chop(node);
    }
  }

  chop(node) {
    const spec = NODES[node.type];
    node.hits -= 1;
    node.shake = 0.3;
    this.audio.push('chop');
    this.burst(node.x, node.y - 26, node.type === 'rock' || node.type === 'gold' ? '#9aa0a8' : '#c08a4a', 7, 60, 2.6);
    this.floats.push({
      x: node.x, y: node.y - 52, text: `+${spec.amount} ${spec.harvest === 'berries' ? 'BERRY' : spec.harvest.toUpperCase()}`,
      color: '#ffe6a8', life: 1.4, max: 1.4, vy: -30,
    });
    this.stock[spec.harvest] = (this.stock[spec.harvest] ?? 0) + spec.amount;
    this.totals[spec.harvest] = (this.totals[spec.harvest] ?? 0) + spec.amount;
    if (node.hits <= 0) {
      node.dead = 0.001;
      node.hits = 0;
      this.burst(node.x, node.y - 20, '#7a5a34', 14, 90, 3);
    }
  }

  update(dt, input) {
    const p = this.player;
    this.time += dt;
    this.clock += dt / DAY_SECONDS;
    if (this.clock >= 1) {
      this.clock -= 1;
      this.day += 1;
      this.float(p.x, p.y - 70, `SURVIVED TO DAY ${this.day}`, '#ffe6a8');
    }
    this.screenShake = Math.max(0, this.screenShake - dt * 12);

    // --- movement
    const speed = PLAYER.speed * (p.hunger <= 0 ? 0.62 : 1);
    let mx = 0;
    let my = 0;
    if (input.up) my -= 1;
    if (input.down) my += 1;
    if (input.left) mx -= 1;
    if (input.right) mx += 1;
    if (p.dead > 0) {
      p.dead -= dt;
      if (p.dead <= 0) {
        p.hp = 62;
        p.hunger = Math.max(20, p.hunger);
        p.x = CAMP.x + 26;
        p.y = CAMP.y + 34;
        this.float(p.x, p.y - 60, 'BACK AT CAMP', '#8ecbff');
      }
    } else {
      const len = Math.hypot(mx, my) || 1;
      p.vx = (mx / len) * speed;
      p.vy = (my / len) * speed;
      p.x = clamp(p.x + p.vx * dt, 40, WORLD.w - 40);
      p.y = clamp(p.y + p.vy * dt, 40, WORLD.h - 40);
      if (mx !== 0) p.facing = mx > 0 ? 1 : -1;
      p.walk += Math.hypot(p.vx, p.vy) * dt * 0.06;
      p.swing = Math.max(0, p.swing - dt);
      p.hurt = Math.max(0, p.hurt - dt);
    }

    // --- solid things push back: the survivor cannot walk through a live node or a build
    if (p.dead <= 0) {
      for (const n of this.resources) {
        if (n.dead > 0) continue;
        const dd = dist(p.x, p.y, n.x, n.y);
        if (dd > 0 && dd < 19) {
          p.x += ((p.x - n.x) / dd) * (19 - dd);
          p.y += ((p.y - n.y) / dd) * (19 - dd);
        }
      }
      for (const b of this.builds) {
        const dd = dist(p.x, p.y, b.x, b.y);
        if (dd > 0 && dd < 25) {
          p.x += ((p.x - b.x) / dd) * (25 - dd);
          p.y += ((p.y - b.y) / dd) * (25 - dd);
        }
      }
      p.x = clamp(p.x, 40, WORLD.w - 40);
      p.y = clamp(p.y, 40, WORLD.h - 40);
    }

    // --- hunger, and what it costs when it empties
    p.hunger = Math.max(0, p.hunger - PLAYER.hungerDrain * dt);
    if (p.hunger <= 0) p.hp -= PLAYER.starveDamage * dt;

    // --- the pit
    if (dist(p.x, p.y, this.hazard.x, this.hazard.y) < this.hazard.r * 0.86) {
      p.hp -= 11 * dt;
      if (this.rng() < dt * 4) this.float(p.x, p.y - 40, 'TOXIC!', '#b6ff6a');
    }
    this.hazard.bubble += dt;

    if (p.hp <= 0 && p.dead <= 0) {
      p.hp = 0;
      p.dead = 2.2;
      this.burst(p.x, p.y, '#c04040', 20, 120, 3);
      this.screenShake = 8;
    }

    // --- gathering: hold both the aim and the button on a node; left alone, the survivor works
    //     whatever is within reach, so the opening frame is already a harvest
    this.idle = mx === 0 && my === 0 && !input.hold ? this.idle + dt : 0;
    let hold = !!input.hold;
    if (!hold && p.dead <= 0 && this.idle > 1.2) {
      const near = this.nodeInReach(true);
      if (near) {
        p.aim = Math.atan2(near.y - p.y, near.x - p.x);
        hold = true;
      }
    }
    const node = p.dead > 0 ? null : this.nodeInReach();
    if (node && hold) {
      if (this.gather.node !== node) {
        this.gather.node = node;
        this.gather.progress = 0;
      }
      this.gather.progress += dt / PLAYER.gatherSeconds;
      if (this.gather.progress >= 1) {
        this.gather.progress = 0;
        this.chop(node);
        p.swing = 0.2;
      }
    } else {
      this.gather.node = null;
      this.gather.progress = 0;
    }

    // --- nodes come back after their respawn clock
    for (const n of this.resources) {
      n.shake = Math.max(0, n.shake - dt);
      if (n.dead > 0) {
        n.dead += dt;
        if (n.dead > n.respawn) {
          n.dead = 0;
          n.hits = n.max;
        }
      }
    }

    // --- fire, turret and enemy AI
    for (const b of this.builds) {
      b.flash = Math.max(0, b.flash - dt);
      b.born = Math.min(1, b.born + dt * 3);
      if (b.type !== 'turret') continue;
      b.cooldown -= dt;
      if (b.cooldown > 0) continue;
      let target = null;
      let td = 320;
      for (const e of this.enemies) {
        const d = dist(b.x, b.y, e.x, e.y);
        if (d < td) {
          td = d;
          target = e;
        }
      }
      if (target) {
        b.cooldown = 0.75;
        b.ang = Math.atan2(target.y - b.y, target.x - b.x);
        const sp = 520;
        this.arrows.push({ x: b.x + Math.cos(b.ang) * 22, y: b.y - 16 + Math.sin(b.ang) * 22, vx: Math.cos(b.ang) * sp, vy: Math.sin(b.ang) * sp, life: 0.9 });
        this.burst(b.x, b.y - 18, '#ffd27a', 3, 30, 2);
      }
    }

    for (const a of this.arrows) {
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      a.life -= dt;
      for (const e of this.enemies) {
        if (dist(a.x, a.y, e.x, e.y) < ENEMY[e.type].radius + 6) {
          this.hitEnemy(e, 15);
          a.life = 0;
          break;
        }
      }
    }
    this.arrows = this.arrows.filter((a) => a.life > 0);

    for (const e of this.enemies) {
      const spec = ENEMY[e.type];
      e.flash = Math.max(0, e.flash - dt);
      e.atk = Math.max(0, e.atk - dt);
      const d = dist(e.x, e.y, p.x, p.y) || 1;
      if (p.dead > 0) continue;
      // A build in the way is chewed through first: walls hold the pack off the survivor
      // until their hp runs out, instead of the pack walking straight through them.
      let blocker = null;
      let blockerDist = 36;
      for (const b of this.builds) {
        const db = dist(e.x, e.y, b.x, b.y);
        if (db < blockerDist) {
          blockerDist = db;
          blocker = b;
        }
      }
      if (blocker) {
        if (e.atk <= 0) {
          e.atk = spec.cooldown;
          blocker.hp -= spec.damage;
          blocker.flash = 0.25;
          this.audio.push('hit');
          this.float(blocker.x, blocker.y - 46, `-${spec.damage}`, '#ffb2a6');
          this.burst(blocker.x, blocker.y - 10, '#c8a06a', 6, 50, 2.4);
          if (blocker.hp <= 0) {
            this.builds = this.builds.filter((x) => x !== blocker);
            this.float(blocker.x, blocker.y - 56, 'DESTROYED', '#ff7a6a');
            this.burst(blocker.x, blocker.y, '#8a5f36', 14, 90, 3);
          }
        }
        continue;
      }
      if (d > spec.reach) {
        const nx = (p.x - e.x) / d;
        const ny = (p.y - e.y) / d;
        e.x += nx * spec.speed * dt;
        e.y += ny * spec.speed * dt;
        e.walk += dt * spec.speed * 0.05;
      } else if (e.atk <= 0) {
        e.atk = spec.cooldown;
        p.hp -= spec.damage;
        p.hurt = 0.35;
        this.audio.push('hurt');
        this.screenShake = 5;
        this.float(p.x, p.y - 46, `-${spec.damage} HP`, '#ff7a6a');
        this.burst(p.x, p.y - 10, '#c93a35', 8, 60, 2.6);
      }
    }

    // keep the pack from stacking into one silhouette
    for (let i = 0; i < this.enemies.length; i++) {
      for (let j = i + 1; j < this.enemies.length; j++) {
        const a = this.enemies[i];
        const b = this.enemies[j];
        const d = dist(a.x, a.y, b.x, b.y);
        if (d > 0 && d < 34) {
          const push = (34 - d) / 2;
          const nx = (b.x - a.x) / d;
          const ny = (b.y - a.y) / d;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
        }
      }
    }

    // --- the night brings more, and the day keeps a floor of two
    this.spawnTimer -= dt;
    const night = this.phase().key === 'NIGHT' || this.phase().key === 'DUSK';
    const floor = night ? 3 : 2;
    if (this.spawnTimer <= 0 && this.enemies.length < floor + (night ? 2 : 0)) {
      this.spawnWave(1);
      this.spawnTimer = night ? 5 : 11;
    }

    // --- particles and floating text
    for (const q of this.parts) {
      q.life -= dt;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.vy += 190 * dt;
    }
    this.parts = this.parts.filter((q) => q.life > 0);
    for (const f of this.floats) {
      f.life -= dt;
      f.y += f.vy * dt;
    }
    this.floats = this.floats.filter((f) => f.life > 0);
  }
}
