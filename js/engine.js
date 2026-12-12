// Crown Dash — deterministic physics. Runs at a fixed 240 ticks per second.
// No DOM here: the same file runs in the browser and in the Node level checker.
import { B, DEF, T, SPEEDS, CORRIDOR, worldHit } from './objects.js';

export const TPS = 240;
export const DT = 1 / TPS;

// Vertical physics per mode (units per second / per second²). "Rel" values point away from the floor.
const P = {
  cube: { g: 2700, max: 900, jump: 600 },
  ship: { upA: 1650, upAfast: 2700, downA: 1500, downAfast: 2500, maxUp: 470, maxDown: 560 },
  ball: { g: 2400, max: 900, sw: 300 },
  ufo: { g: 1800, max: 650, jump: 470 },
  robot: { g: 2700, max: 900, jump: 440, boost: 0.24 },
  spider: { g: 2700, max: 900 },
  swing: { g: 1700, max: 620 },
};
// how strongly orbs and pads push each mode
const PUSH = [1, 0.62, 0.72, 0.74, 0, 0.92, 0.72, 0.72];
const SNAP = 9; // how far a block top can be above your feet and still let you land on it

const SOLID = 1, HAZARD = 2, PAD = 3, ORB = 4, PORTAL = 5, COIN = 6;
const KIND = { solid: SOLID, hazard: HAZARD, pad: PAD, orb: ORB, portal: PORTAL, coin: COIN };

export function parseLevel(src) {
  const L = typeof src === 'string' ? JSON.parse(src) : src;
  const objs = (L.o || []).map(a => ({ t: a[0], x: +a[1], y: +a[2], r: a[3] | 0, c: a[4], d: a[5] }))
    .filter(o => DEF[o.t] && isFinite(o.x) && isFinite(o.y));
  return {
    name: L.name || 'Untitled', desc: L.desc || '', song: L.song | 0,
    bg: L.bg || '#2a5bd7', gr: L.gr || '#1f43b8', ln: L.ln || '#ffffff',
    mode: L.mode | 0, speed: L.speed == null ? 1 : L.speed | 0, mini: L.mini | 0, grav: L.grav === -1 ? -1 : 1,
    objs,
  };
}

export function encodeLevel(lv) {
  return {
    v: 1, name: lv.name, desc: lv.desc || '', song: lv.song | 0, bg: lv.bg, gr: lv.gr, ln: lv.ln,
    mode: lv.mode | 0, speed: lv.speed | 0, mini: lv.mini | 0, grav: lv.grav === -1 ? -1 : 1,
    o: lv.objs.map(o => {
      const a = [o.t, +o.x.toFixed(2), +o.y.toFixed(2)];
      if (o.r || o.c != null) a.push(o.r | 0);
      if (o.c != null) a.push(o.c, o.d == null ? 0.5 : o.d);
      return a;
    }),
  };
}

// The end of a level is 12 blocks after the last object that matters.
export function levelEndX(objs) {
  let m = 20;
  for (const o of objs) { const d = DEF[o.t]; if (d.kind !== 'start' && d.kind !== 'trigger') m = Math.max(m, o.x + (d.w || 1)); }
  return (m + 12) * B;
}

export class Sim {
  constructor(level, opts = {}) {
    this.level = level;
    this.items = [];
    let ci = 0;
    for (const o of level.objs) {
      const d = DEF[o.t], k = KIND[d.kind];
      if (!k) continue;
      const h = worldHit(o);
      const it = { k, t: o.t, d, o, h, idx: -1, l: 0, r: 0, seen: -1 };
      if (h.k === 'rect') { it.l = h.l; it.r = h.r; it.b = h.b; it.tp = h.t; }
      else { it.l = h.cx - h.r; it.r = h.cx + h.r; it.cx = h.cx; it.cy = h.cy; it.rad = h.r; }
      if (k === PAD || k === ORB || k === COIN || k === PORTAL) it.idx = ci++;
      this.items.push(it);
    }
    this.nOnce = ci;
    // column buckets for fast lookups
    let maxCol = 0;
    for (const it of this.items) maxCol = Math.max(maxCol, Math.floor(it.r / B));
    this.cols = Array.from({ length: maxCol + 3 }, () => []);
    for (const it of this.items) {
      const a = Math.max(0, Math.floor(it.l / B)), b = Math.floor(it.r / B);
      for (let c = a; c <= b; c++) this.cols[c].push(it);
    }
    // solids first in each column so landing happens before hazard checks of the same tick
    for (const c of this.cols) c.sort((a, b) => a.k - b.k);
    // a block whose top (or bottom) is hidden under another block can't be landed on
    for (const it of this.items) {
      if (it.k !== SOLID) continue;
      const col = this.cols[Math.max(0, Math.floor((it.l + 1) / B))];
      for (const o of col) {
        if (o === it || o.k !== SOLID || o.l > it.l + 0.5 || o.r < it.r - 0.5) continue;
        if (Math.abs(o.b - it.tp) < 0.5) it.topHid = true;
        if (Math.abs(o.tp - it.b) < 0.5) it.botHid = true;
      }
    }
    this.endX = levelEndX(level.objs);
    this.coins = level.objs.filter(o => o.t === T.COIN).length;
    this.events = [];
    this.stamp = 0;
    this.start = opts.start || null;
    this.reset();
  }

  reset() {
    const L = this.level, s = this.start;
    this.p = {
      x: s ? (s.x + 0.5) * B : 0, y: s ? (s.y + 0.5) * B : 15, vy: 0,
      mode: s ? s.mode : L.mode, speed: s ? s.speed : L.speed, mini: s ? s.mini : L.mini, grav: s ? s.grav : L.grav,
      ground: true, held: false, pending: false, boost: 0,
      cf: 0, cc: 0, // corridor floor / ceiling (cc = 0 means no ceiling)
      dead: false, done: false, tick: 0, coins: 0,
    };
    this.used = new Uint8Array(this.nOnce);
    if (CORRIDOR[this.p.mode]) this.setCorridor(s && s.cy != null ? s.cy : this.p.y);
    const hs = this.half();
    if (!CORRIDOR[this.p.mode]) this.p.y = Math.max(this.p.y, hs);
    else this.p.y = this.p.grav === 1 ? this.p.cf + hs : this.p.cc - hs;
    this.events.length = 0;
  }

  half() { const p = this.p; return (p.mode === 4 ? 5 : 15) * (p.mini ? 0.6 : 1); }
  inner() { const p = this.p; return (p.mode === 4 ? 2.5 : 4.5) * (p.mini ? 0.6 : 1); }

  setCorridor(y) {
    const h = CORRIDOR[this.p.mode];
    if (!h) { this.p.cf = 0; this.p.cc = 0; return; }
    const f = Math.max(0, Math.round(y / B - h / 2));
    this.p.cf = f * B; this.p.cc = (f + h) * B;
  }

  snapshot() { return { p: Object.assign({}, this.p), used: this.used.slice() }; }
  restore(s) { Object.assign(this.p, s.p); this.used.set(s.used); this.events.length = 0; }

  // Can the player stand on the underside of things (ship slides on ceilings, UFO bonks)?
  ceilOK() { const m = this.p.mode; return m === 1 || m === 3 || m === 4 || m === 7; }

  die() { const p = this.p; if (p.dead) return; p.dead = true; this.events.push({ e: 'die', x: p.x, y: p.y }); }

  step(held) {
    const p = this.p;
    if (p.dead || p.done) return;
    p.tick++;
    this.stamp++;
    if (held && !p.held) p.pending = true;
    if (!held) p.pending = false;
    p.held = held;

    const g = p.grav, mode = p.mode;
    let vr = p.vy * g; // velocity away from the floor
    let acted = false;

    // ---- orbs fire on a click (or a held click that has not been used yet)
    if (p.pending && mode !== 4) {
      const o = this.touching(ORB);
      if (o) {
        const d = o.d, push = PUSH[mode];
        this.used[o.idx] = 1; p.pending = false; acted = true; p.ground = false;
        if (d.flip) {
          p.grav = -g;
          vr = d.jump ? d.v * push : -d.v * push * 0.9;
        } else vr = d.v * (d.v < 0 ? 1 : push);
        p.boost = 0;
        this.events.push({ e: 'orb', x: o.cx, y: o.cy, t: o.t });
      }
    } else if (p.pending && mode === 4) {
      const o = this.touching(ORB);
      if (o && o.d.flip) { this.used[o.idx] = 1; p.pending = false; p.grav = -g; this.events.push({ e: 'orb', x: o.cx, y: o.cy, t: o.t }); }
    }
    const G = p.grav;

    // ---- mode movement
    if (!acted) {
      switch (mode) {
        case 0: { // cube: hold to keep jumping
          const c = P.cube;
          if (p.ground && held) { vr = c.jump * (p.mini ? 0.84 : 1); p.ground = false; p.pending = false; this.events.push({ e: 'jump' }); }
          else vr = Math.max(vr - c.g * DT, -c.max);
          break;
        }
        case 1: { // ship
          const c = P.ship, m = p.mini ? 1.2 : 1;
          if (held) vr += (vr < 0 ? c.upAfast : c.upA) * m * DT;
          else vr -= (vr > 0 ? c.downAfast : c.downA) * m * DT;
          vr = Math.min(Math.max(vr, -c.maxDown * (p.mini ? 1.1 : 1)), c.maxUp * (p.mini ? 1.1 : 1));
          break;
        }
        case 2: { // ball: click to flip gravity while rolling
          const c = P.ball;
          if (p.ground && p.pending) {
            p.grav = -G; vr = -c.sw; p.ground = false; p.pending = false;
            this.events.push({ e: 'flip' });
          } else vr = Math.max(vr - c.g * DT, -c.max);
          break;
        }
        case 3: { // UFO: every click is a little hop
          const c = P.ufo;
          if (p.pending) { vr = c.jump * (p.mini ? 0.86 : 1); p.pending = false; p.ground = false; this.events.push({ e: 'jump' }); }
          else vr = Math.max(vr - c.g * DT, -c.max);
          break;
        }
        case 4: { // wave: straight diagonal lines
          const w = SPEEDS[p.speed] * (p.mini ? 2 : 1);
          vr = held ? w : -w;
          break;
        }
        case 5: { // robot: hold longer to jump higher
          const c = P.robot;
          if (p.ground && held) { vr = c.jump * (p.mini ? 0.85 : 1); p.boost = c.boost; p.ground = false; p.pending = false; this.events.push({ e: 'jump' }); }
          else if (p.boost > 0 && held) { p.boost -= DT; vr = Math.max(vr, c.jump * (p.mini ? 0.85 : 1)); }
          else { p.boost = 0; vr = Math.max(vr - c.g * DT, -c.max); }
          break;
        }
        case 6: { // spider: click to teleport to the other side
          const c = P.spider;
          if (p.ground && p.pending) { this.spiderJump(); p.pending = false; vr = 0; }
          else vr = Math.max(vr - c.g * DT, -c.max);
          break;
        }
        case 7: { // swing: click to flip gravity, even in the air
          const c = P.swing;
          if (p.pending) { p.grav = -G; vr = -vr * 0.55; p.pending = false; p.ground = false; this.events.push({ e: 'flip' }); }
          else vr = Math.max(vr - c.g * DT, -c.max);
          break;
        }
      }
    }
    p.vy = vr * p.grav;
    p.x += SPEEDS[p.speed] * DT;
    p.y += p.vy * DT;
    this.collide();
    this.after();
  }

  after() {
    const p = this.p;
    if (p.dead) return;
    this.interact();
    if (p.dead) return;
    if (p.y > 3000 || p.y < -60) this.die();
    if (p.x >= this.endX) { p.done = true; this.events.push({ e: 'win' }); }
  }

  // nearest object of a kind overlapping the player (uses the full hitbox)
  touching(kind) {
    const p = this.p, hs = 15 * (p.mini ? 0.6 : 1);
    const L = p.x - hs, R = p.x + hs, Bo = p.y - hs, To = p.y + hs;
    const c0 = Math.max(0, Math.floor(L / B) - 1), c1 = Math.min(this.cols.length - 1, Math.floor(R / B) + 1);
    for (let c = c0; c <= c1; c++) {
      for (const it of this.cols[c]) {
        if (it.k !== kind || this.used[it.idx]) continue;
        if (it.cx !== undefined ? circleBox(it.cx, it.cy, it.rad, L, R, Bo, To) : (R > it.l && L < it.r && To > it.b && Bo < it.tp)) return it;
      }
    }
    return null;
  }

  collide() {
    const p = this.p, hs = this.half(), inner = this.inner(), ceil = this.ceilOK();
    let g = p.grav;
    p.ground = false;
    const c0 = Math.max(0, Math.floor((p.x - hs) / B) - 1), c1 = Math.min(this.cols.length - 1, Math.floor((p.x + hs) / B) + 1);
    const stamp = this.stamp;
    for (let c = c0; c <= c1; c++) {
      const col = this.cols[c];
      for (let i = 0; i < col.length; i++) {
        const it = col[i];
        if (it.k !== SOLID) break; // solids are sorted first
        if (it.seen === stamp) continue;
        it.seen = stamp;
        const L = p.x - hs, R = p.x + hs, Bo = p.y - hs, To = p.y + hs;
        if (R <= it.l || L >= it.r || To <= it.b || Bo >= it.tp) continue;
        const vr = p.vy * g;
        if (g === 1) {
          if (vr <= 0 && !it.topHid && Bo >= it.tp - SNAP) { p.y = it.tp + hs; p.vy = 0; p.ground = true; continue; }
          if (ceil && vr >= 0 && !it.botHid && To <= it.b + SNAP) { p.y = it.b - hs; p.vy = 0; continue; }
        } else {
          if (vr <= 0 && !it.botHid && To <= it.b + SNAP) { p.y = it.b - hs; p.vy = 0; p.ground = true; continue; }
          if (ceil && vr >= 0 && !it.topHid && Bo >= it.tp - SNAP) { p.y = it.tp + hs; p.vy = 0; continue; }
        }
        if (p.x + inner > it.l && p.x - inner < it.r && p.y + inner > it.b && p.y - inner < it.tp) { this.die(); return; }
      }
    }
    // second pass: a snap must not have pushed the player's core into another block
    if (p.ground || p.vy === 0) {
      for (let c = c0; c <= c1; c++) {
        const col = this.cols[c];
        for (let i = 0; i < col.length; i++) {
          const it = col[i];
          if (it.k !== SOLID) break;
          if (p.x + inner > it.l && p.x - inner < it.r && p.y + inner > it.b && p.y - inner < it.tp) { this.die(); return; }
        }
      }
    }
    // ground and corridor
    if (p.cc) {
      if (p.y - hs < p.cf) { p.y = p.cf + hs; p.vy = 0; if (g === 1) p.ground = true; }
      if (p.y + hs > p.cc) { p.y = p.cc - hs; p.vy = 0; if (g === -1) p.ground = true; }
    } else if (p.y - hs < 0) {
      p.y = hs; p.vy = 0; if (g === 1) p.ground = true;
    }
  }

  interact() {
    const p = this.p, hs = this.half(), ih = 15 * (p.mini ? 0.6 : 1);
    const L = p.x - hs, R = p.x + hs, Bo = p.y - hs, To = p.y + hs;
    const iL = p.x - ih, iR = p.x + ih, iB = p.y - ih, iT = p.y + ih;
    const c0 = Math.max(0, Math.floor(L / B) - 1), c1 = Math.min(this.cols.length - 1, Math.floor(R / B) + 1);
    for (let c = c0; c <= c1; c++) {
      const col = this.cols[c];
      for (let i = 0; i < col.length; i++) {
        const it = col[i];
        if (it.k === SOLID) continue;
        if (it.k === HAZARD) {
          if (it.cx !== undefined ? circleBox(it.cx, it.cy, it.rad, L, R, Bo, To) : (R > it.l && L < it.r && To > it.b && Bo < it.tp)) { this.die(); return; }
          continue;
        }
        // pads, portals and coins use the full-size box even for the small wave
        if (!(it.cx !== undefined ? circleBox(it.cx, it.cy, it.rad, iL, iR, iB, iT) : (iR > it.l && iL < it.r && iT > it.b && iB < it.tp))) continue;
        if (it.idx < 0 || this.used[it.idx]) continue;
        if (it.k === PAD) {
          if (p.mode === 4 && !it.d.flip) continue;
          this.used[it.idx] = 1;
          const push = PUSH[p.mode] || 0.6;
          if (it.d.flip) { p.grav = -p.grav; p.vy = p.grav * it.d.v * push; }
          else p.vy = p.grav * it.d.v * push;
          p.ground = false; p.boost = 0; p.pending = false;
          this.events.push({ e: 'pad', x: (it.l + it.r) / 2, y: it.b, t: it.t });
        } else if (it.k === PORTAL) {
          this.used[it.idx] = 1;
          this.portal(it);
        } else if (it.k === COIN) {
          this.used[it.idx] = 1; p.coins++;
          this.events.push({ e: 'coin', x: it.cx, y: it.cy });
        } else if (it.k === ORB) {
          // orbs are handled at the start of the tick
        }
      }
    }
  }

  portal(it) {
    const p = this.p, e = it.d.eff, cy = (it.b + it.tp) / 2;
    const oldHalf = this.half();
    if (e.mode !== undefined) {
      const was = p.mode;
      p.mode = e.mode;
      if (was !== e.mode) {
        if (e.mode === 1 || e.mode === 3 || e.mode === 7) p.vy *= 0.5;
        if (e.mode === 4) p.vy = 0;
        p.boost = 0;
      }
      this.setCorridor(cy);
      if (p.cc) {
        const hs = this.half();
        if (p.y - hs < p.cf) p.y = p.cf + hs;
        if (p.y + hs > p.cc) p.y = p.cc - hs;
      }
    } else if (e.grav !== undefined) {
      if (p.grav !== e.grav) { p.grav = e.grav; p.vy *= 0.5; p.ground = false; }
    } else if (e.speed !== undefined) {
      p.speed = e.speed;
    } else if (e.mini !== undefined) {
      if (p.mini !== e.mini) {
        p.mini = e.mini;
        const hs = this.half();
        if (p.ground) p.y += (hs - oldHalf) * p.grav;
      }
    }
    this.events.push({ e: 'portal', x: (it.l + it.r) / 2, y: cy, t: it.t });
  }

  // Spider: jump straight to the nearest surface on the other side and flip gravity
  spiderJump() {
    const p = this.p, hs = this.half(), g = p.grav;
    const L = p.x - hs + 1, R = p.x + hs - 1;
    let best = g === 1 ? (p.cc || p.y + 600) : (p.cc ? p.cf : 0);
    const c0 = Math.max(0, Math.floor(L / B) - 1), c1 = Math.min(this.cols.length - 1, Math.floor(R / B) + 1);
    for (let c = c0; c <= c1; c++) {
      for (const it of this.cols[c]) {
        if (it.k !== SOLID || it.r <= L || it.l >= R) continue;
        if (g === 1 && it.b >= p.y + hs - 1 && it.b < best) best = it.b;
        if (g === -1 && it.tp <= p.y - hs + 1 && it.tp > best) best = it.tp;
      }
    }
    const fromY = p.y;
    p.y = g === 1 ? best - hs : best + hs;
    p.grav = -g; p.vy = 0; p.ground = false;
    this.events.push({ e: 'spider', x: p.x, y0: fromY, y1: p.y });
  }
}

function circleBox(cx, cy, r, L, R, Bo, To) {
  const nx = cx < L ? L : cx > R ? R : cx;
  const ny = cy < Bo ? Bo : cy > To ? To : cy;
  const dx = cx - nx, dy = cy - ny;
  return dx * dx + dy * dy < r * r;
}

// Seconds the level takes at its speeds (follows speed portals along the way)
export function levelSeconds(level) {
  const end = levelEndX(level.objs);
  const sp = level.objs.filter(o => DEF[o.t].kind === 'portal' && DEF[o.t].eff.speed !== undefined).sort((a, b) => a.x - b.x);
  let x = 0, s = level.speed, t = 0;
  for (const o of sp) { const px = (o.x + 0.5) * B; if (px > end) break; t += (px - x) / SPEEDS[s]; x = px; s = DEF[o.t].eff.speed; }
  return t + Math.max(0, end - x) / SPEEDS[s];
}

// Time (s) at which the player reaches world x, following speed portals (for music sync)
export function timeAtX(level, X) {
  const sp = level.objs.filter(o => DEF[o.t].kind === 'portal' && DEF[o.t].eff.speed !== undefined).sort((a, b) => a.x - b.x);
  let x = 0, s = level.speed, t = 0;
  for (const o of sp) { const px = (o.x + 0.5) * B; if (px >= X) break; t += (px - x) / SPEEDS[s]; x = px; s = DEF[o.t].eff.speed; }
  return t + (X - x) / SPEEDS[s];
}
