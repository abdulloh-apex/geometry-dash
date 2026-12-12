// Crown Dash level generator. Builds levels from patterns, one at a time, and keeps a pattern only
// if the beam-search bot can still get through. Every finished level is beatable.
import { Sim, parseLevel } from '../js/engine.js';
import { advance, startBeam, pathInputs, replay, solve } from '../js/solver.js';
import { T, B, SPEEDS, CORRIDOR } from '../js/objects.js';
import { SONGS } from '../js/audio.js';

export function rng(seed) {
  let s = (seed * 2654435761) >>> 0 || 1;
  const r = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; };
  r.int = (a, b) => a + Math.floor(r() * (b - a + 1));
  r.pick = arr => arr[Math.floor(r() * arr.length)];
  r.chance = p => r() < p;
  return r;
}

const PORTAL_OF = [T.P_CUBE, T.P_SHIP, T.P_BALL, T.P_UFO, T.P_WAVE, T.P_ROBOT, T.P_SPIDER, T.P_SWING];
const SPEED_OF = [T.SP_0, T.SP_1, T.SP_2, T.SP_3, T.SP_4];
const jumpLen = s => 4.6 * SPEEDS[s] / SPEEDS[1];

/* ------------------------------------------------------------------ patterns
   Each returns { o: [[type, x, y, rot]...], w } placed from column x. d = difficulty 1..6. */

const P = {};

// ---------- cube
P.cube = {
  spikes(r, x, d, s) {
    const max = s === 0 ? 2 : d >= 2 ? 3 : 2;
    const n = r.int(1, max);
    const o = []; for (let i = 0; i < n; i++) o.push([T.SPIKE, x + i, 0]);
    return { o, w: n };
  },
  smallSpikes(r, x, d) {
    const n = r.int(1, 3); const o = [];
    for (let i = 0; i < n; i++) o.push([T.SMALL_SPIKE, x + i, 0]);
    return { o, w: n };
  },
  step(r, x, d, s) {
    const h = d >= 2 && r.chance(0.5) ? 2 : 1, w = r.int(3, 7), o = [];
    for (let i = 0; i < w; i++) for (let y = 0; y < h; y++) o.push([y === h - 1 ? T.BLOCK : T.PILLAR, x + i, y]);
    if (d >= 3 && w >= 6) o.push([T.SPIKE, x + 3, h]);
    if (d >= 2 && r.chance(0.5)) o.push([T.SPIKE, x + w, 0]);
    return { o, w: w + 1 };
  },
  stairs(r, x, d) {
    const o = []; let cx = x;
    const steps = r.int(2, 3);
    for (let k = 0; k < steps; k++) {
      const h = Math.min(k + 1, 2), w = r.int(2, 3);
      for (let i = 0; i < w; i++) for (let y = 0; y < h; y++) o.push([y === h - 1 ? T.BLOCK : T.PILLAR, cx + i, y]);
      cx += w;
      if (k < steps - 1 && d >= 2) { o.push([T.SPIKE, cx, 0]); cx += 1; }
    }
    return { o, w: cx - x };
  },
  platforms(r, x, d, s) {
    const L = r.int(d <= 1 ? 5 : 7, d <= 1 ? 8 : 12), o = [];
    for (let i = 0; i < L; i++) o.push([T.SPIKE, x + i, 0]);
    let cx = x + 1; const gapMax = Math.max(1, Math.floor(jumpLen(s) - 2.4));
    const y = d >= 3 && r.chance(0.5) ? 2 : 1;
    while (cx < x + L - 1) {
      const w = r.int(2, 3);
      for (let i = 0; i < w && cx + i < x + L; i++) o.push([T.BLOCK, cx + i, y]);
      cx += w + r.int(1, Math.min(gapMax, d >= 3 ? 3 : 2));
    }
    return { o, w: L };
  },
  pad(r, x, d, s) {
    const o = [[T.PAD_Y, x, 0]];
    const n = Math.max(3, Math.floor(jumpLen(s) * 1.4) - r.int(1, 2));
    for (let i = 1; i <= n; i++) o.push([T.SPIKE, x + i, 0]);
    return { o, w: n + 1 };
  },
  padUp(r, x, d, s) {
    // pink pad onto a higher platform
    const o = [[T.PAD_P, x, 0]];
    const len = r.int(4, 6);
    for (let i = 3; i < 3 + len; i++) { o.push([T.BLOCK, x + i, 2]); o.push([T.PILLAR, x + i, 1]); o.push([T.PILLAR, x + i, 0]); }
    o.push([T.SPIKE, x + 1, 0]); o.push([T.SPIKE, x + 2, 0]);
    return { o, w: 3 + len };
  },
  orb(r, x, d, s) {
    const n = Math.max(4, Math.round(jumpLen(s) * 1.2)) + r.int(0, 1), o = [];
    for (let i = 0; i < n; i++) o.push([T.SPIKE, x + i, 0]);
    o.push([r.chance(0.3) && d >= 2 ? T.ORB_R : T.ORB_Y, x + 1, 2]);
    return { o, w: n };
  },
  pinkOrbs(r, x, d, s) {
    const k = r.int(2, 4), gap = Math.max(3, Math.round(jumpLen(s) * 0.75)), o = [];
    const n = k * gap + 2;
    for (let i = 0; i < n; i++) o.push([T.SPIKE, x + i, 0]);
    for (let j = 0; j < k; j++) o.push([T.ORB_P, x + 1 + j * gap, r.int(2, 3)]);
    return { o, w: n };
  },
  saw(r, x, d) {
    if (r.chance(0.5)) return { o: [[T.SAW, x, 0]], w: 1 };
    return { o: [[T.BIG_SAW, x + 1, -1]], w: 3 };
  },
  ceiling(r, x, d) {
    const L = r.int(5, 9), o = [];
    for (let i = 0; i < L; i++) { o.push([T.BLOCK, x + i, 3]); if (i % 2 === 1) o.push([T.SPIKE, x + i, 2, 2]); }
    return { o, w: L };
  },
  gravity(r, x, d, s) {
    // flip up, run under a ceiling, flip back
    const L = r.int(10, 16), o = [[T.G_FLIP, x, 1.5]];
    for (let i = 1; i <= L; i++) o.push([T.BLOCK, x + i, 4]);
    for (let i = 4; i < L - 2; i += r.int(4, 6)) o.push([T.SPIKE, x + i, 3, 2]);
    o.push([T.G_NORMAL, x + L - 1, 2]);
    return { o, w: L + 1 };
  },
  orbFlip(r, x, d, s) {
    // blue orb flips you onto a ceiling, blue pad brings you back
    const L = r.int(8, 12), o = [];
    for (let i = 0; i < 4; i++) o.push([T.SPIKE, x + i, 0]);
    o.push([T.ORB_B, x + 1, 2]);
    for (let i = 0; i < L; i++) o.push([T.BLOCK, x + i, 5]);
    o.push([T.PAD_B, x + L - 2, 4, 2]);
    for (let i = L - 3; i < L + 2; i++) o.push([T.SPIKE, x + i, 0]);
    return { o, w: L + 2 };
  },
};

// ---------- robot (higher, longer jumps)
P.robot = {
  spikes: P.cube.spikes,
  longPit(r, x, d, s) {
    const n = Math.round(jumpLen(s) * (0.85 + r() * 0.3)), o = [];
    for (let i = 0; i < n; i++) o.push([T.SPIKE, x + i, 0]);
    return { o, w: n };
  },
  tower(r, x, d) {
    const h = r.int(2, 4), w = r.int(2, 4), o = [];
    for (let i = 0; i < w; i++) for (let y = 0; y < h; y++) o.push([y === h - 1 ? T.BLOCK : T.PILLAR, x + i, y]);
    o.push([T.SPIKE, x + w, 0]);
    if (d >= 3) o.push([T.SPIKE, x + w + 1, 0]);
    return { o, w: w + 2 };
  },
  steps(r, x, d) {
    const o = []; let cx = x;
    for (let k = 0; k < 3; k++) {
      const h = [1, 3, 2][k] + (d >= 4 ? 1 : 0), w = 2;
      for (let i = 0; i < w; i++) for (let y = 0; y < h; y++) o.push([y === h - 1 ? T.BLOCK : T.PILLAR, cx + i, y]);
      cx += w; o.push([T.SPIKE, cx, 0]); cx += r.int(1, 2);
    }
    return { o, w: cx - x };
  },
  orb: P.cube.orb,
  saw: P.cube.saw,
};

// ---------- flying corridor modes (ship, ufo, swing): corridor floor 0, ceiling H
function gateCol(o, x, gy, gh, H, spikes) {
  for (let y = 0; y < H; y++) if (y < gy || y >= gy + gh) o.push([T.BLOCK, x, y]);
  if (spikes) {
    if (gy > 0) o.push([T.SPIKE, x, gy]);
    if (gy + gh < H) o.push([T.SPIKE, x, gy + gh - 1, 2]);
  }
}
function flyGap(mode, d) {
  const base = mode === 1 ? [5, 4, 4, 3, 3, 3] : [6, 5, 5, 4, 4, 3];
  return base[d - 1];
}
P.fly = {
  gate(r, x, d, s, m) {
    const H = CORRIDOR[m], gh = flyGap(m, d), o = [];
    const k = r.int(2, 4); let cx = x;
    let gy = r.int(1, H - gh - 1);
    for (let j = 0; j < k; j++) {
      gateCol(o, cx, gy, gh, H, d >= 4 && r.chance(0.4));
      if (r.chance(0.4)) gateCol(o, cx + 1, gy, gh, H, false);
      cx += Math.max(3, Math.round((6 - d * 0.5) * SPEEDS[s] / SPEEDS[1]));
      const shift = d <= 2 ? 3 : 5;
      gy = Math.min(H - gh - 1, Math.max(1, gy + r.int(-shift, shift)));
    }
    return { o, w: cx - x };
  },
  tunnel(r, x, d, s, m) {
    const H = CORRIDOR[m], gh = flyGap(m, d) + (m === 1 ? 0 : 1), o = [];
    const L = r.int(8, 16);
    let c = r.int(1, H - gh - 1);
    for (let i = 0; i < L; i++) {
      gateCol(o, x + i, c, gh, H, false);
      if (r.chance(d >= 4 ? 0.6 : 0.35)) c = Math.min(H - gh - 1, Math.max(1, c + r.pick([-1, 1])));
    }
    return { o, w: L };
  },
  spikeFloor(r, x, d, s, m) {
    const H = CORRIDOR[m], L = r.int(6, 12), o = [];
    for (let i = 0; i < L; i++) { o.push([T.GROUND_SPIKES, x + i, 0]); o.push([T.GROUND_SPIKES, x + i, H - 1, 2]); }
    if (L > 7) { const y = r.int(3, H - 4); o.push([T.BLOCK, x + (L >> 1), y]); o.push([T.BLOCK, x + (L >> 1) + 1, y]); }
    return { o, w: L };
  },
  blocks(r, x, d, s, m) {
    const H = CORRIDOR[m], o = []; let cx = x;
    for (let k = 0; k < r.int(2, 3); k++) {
      const y = r.int(2, H - 4), w = r.int(1, 3), h = r.int(1, 2);
      for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) o.push([T.BLOCK, cx + i, y + j]);
      if (d >= 3) { o.push([T.SAW, cx + w + 2, r.int(1, H - 2)]); }
      cx += w + r.int(4, 6);
    }
    return { o, w: cx - x };
  },
};

// ---------- wave: zig-zag tunnels
P.wave = {
  zigzag(r, x, d, s, m, mini) {
    const H = 10, gh = [5, 5, 4, 4, 3, 3][d - 1] + (mini ? 1 : 0), o = [];
    const L = r.int(12, 22), slope = mini ? 2 : 1;
    let c = r.int(1, H - gh - 1), dir = r.pick([-1, 1]), run = r.int(2, 4);
    for (let i = 0; i < L; i++) {
      gateCol(o, x + i, c, gh, H, false);
      if (--run <= 0) { dir = -dir; run = r.int(2, d >= 4 ? 3 : 5); }
      const n = c + dir * slope;
      if (n < 1 || n > H - gh - 1) { dir = -dir; run = r.int(2, 4); } else c = n;
    }
    return { o, w: L };
  },
  spikes(r, x, d, s, m) {
    const o = []; let cx = x;
    for (let k = 0; k < r.int(2, 4); k++) {
      const y = r.int(1, 8);
      o.push([T.SPIKE, cx, 0]); o.push([T.SPIKE, cx, 9, 2]);
      for (let j = 0; j < r.int(1, 3); j++) o.push([T.BLOCK, cx + 2, Math.min(8, y + j)]);
      cx += r.int(4, 6);
    }
    return { o, w: cx - x };
  },
};

// ---------- ball and spider (8 high)
P.ball = {
  floorSpikes(r, x, d) {
    const L = r.int(3, 6), o = [];
    for (let i = 0; i < L; i++) o.push([T.SPIKE, x + i, 0]);
    return { o, w: L };
  },
  ceilSpikes(r, x, d) {
    const L = r.int(3, 6), o = [];
    for (let i = 0; i < L; i++) o.push([T.SPIKE, x + i, 7, 2]);
    return { o, w: L };
  },
  both(r, x, d) {
    const L = r.int(4, 7), o = [];
    for (let i = 0; i < L; i++) o.push([T.SPIKE, x + i, 0]);
    for (let i = L + r.int(2, 3); i < 2 * L + 3; i++) o.push([T.SPIKE, x + i, 7, 2]);
    return { o, w: 2 * L + 3 };
  },
  middle(r, x, d) {
    const y = r.int(3, 4), L = r.int(4, 7), o = [];
    for (let i = 0; i < L; i++) o.push([T.BLOCK, x + i, y]);
    for (let i = 0; i < L; i++) { o.push([T.GROUND_SPIKES, x + i, 0]); o.push([T.GROUND_SPIKES, x + i, 7, 2]); }
    return { o, w: L };
  },
  orb(r, x, d) {
    const o = [];
    for (let i = 0; i < 6; i++) { o.push([T.SPIKE, x + i, 0]); o.push([T.SPIKE, x + i, 7, 2]); }
    o.push([T.ORB_Y, x + 1, 2]);
    return { o, w: 6 };
  },
};
P.spider = {
  floorSpikes: P.ball.floorSpikes,
  ceilSpikes: P.ball.ceilSpikes,
  both: P.ball.both,
  pillars(r, x, d) {
    const o = []; let cx = x;
    for (let k = 0; k < r.int(2, 3); k++) {
      const top = r.chance(0.5), h = r.int(2, 3);
      for (let j = 0; j < h; j++) o.push([T.BLOCK, cx, top ? 7 - j : j]);
      o.push([T.SPIKE, cx + 1, top ? 7 : 0, top ? 2 : 0]);
      cx += r.int(4, 5);
    }
    return { o, w: cx - x };
  },
};

const PATTERNS = {
  0: d => ['spikes', 'spikes', 'step', 'stairs', 'platforms', 'pad', 'orb', 'saw', ...(d >= 2 ? ['smallSpikes', 'padUp'] : []), ...(d >= 3 ? ['pinkOrbs', 'ceiling', 'gravity'] : []), ...(d >= 4 ? ['orbFlip'] : [])],
  1: () => ['gate', 'gate', 'tunnel', 'spikeFloor', 'blocks'],
  2: () => ['floorSpikes', 'ceilSpikes', 'both', 'middle', 'orb'],
  3: () => ['gate', 'gate', 'spikeFloor', 'blocks'],
  4: () => ['zigzag', 'zigzag', 'spikes'],
  5: () => ['spikes', 'longPit', 'tower', 'steps', 'orb', 'saw'],
  6: () => ['floorSpikes', 'ceilSpikes', 'both', 'pillars'],
  7: () => ['gate', 'spikeFloor', 'blocks', 'tunnel'],
};
function patFn(mode, name) {
  if (mode === 0) return P.cube[name];
  if (mode === 5) return P.robot[name];
  if (mode === 4) return P.wave[name];
  if (mode === 2) return P.ball[name];
  if (mode === 6) return P.spider[name];
  return P.fly[name];
}

const GAP = [0, 4.5, 4, 3.5, 3, 2.5, 2];
const DECIDE = [0, 8, 8, 6, 6, 5, 4];

/**
 * spec: { seed, diff 1..6, sections: [{ mode, speed, len, mini? }], colors: [[bg, gr, ln], ...], song, name }
 */
export function generate(spec) {
  const r = rng(spec.seed);
  const d = spec.diff;
  const K = spec.K || DECIDE[d];
  const objs = [];
  const head = { name: spec.name, song: spec.song | 0, bg: spec.colors[0][0], gr: spec.colors[0][1], ln: spec.colors[0][2], mode: 0, speed: spec.sections[0].speed, mini: 0, grav: 1 };
  const build = extra => parseLevel({ ...head, o: extra ? objs.concat(extra) : objs });
  let sim = new Sim(build());
  let beam = startBeam(sim);
  let cursor = 14;
  const bpm = SONGS[(spec.song | 0) % SONGS.length].bpm;
  const half = 60 / bpm / 2; // seconds per half beat
  let secX = 0, secT = 0, secSpeed = head.speed, placed = 0;
  // move a column forward so it lands on the music's half-beat grid
  const onBeat = col => {
    const t = secT + (col - secX) * B / SPEEDS[secSpeed];
    const tb = Math.ceil(t / half - 0.05) * half;
    return Math.round((secX + (tb - secT) * SPEEDS[secSpeed] / B) * 2) / 2;
  };
  const timeAt = col => secT + (col - secX) * B / SPEEDS[secSpeed];
  let prevMode = 0, prevSpeed = head.speed, prevMini = 0;
  let stamp = 1;

  const tryPlace = (list, untilBlock) => {
    sim = new Sim(build(list));
    const res = advance(sim, beam, untilBlock * B, { K, width: spec.width || 96, seed: stamp++ });
    if (res.ok && res.beam.length) { objs.push(...list); beam = res.beam; return true; }
    return false;
  };

  spec.sections.forEach((sec, si) => {
    const m = sec.mode, s = sec.speed, mini = sec.mini ? 1 : 0;
    // ---- transition
    if (si > 0 || m !== 0 || s !== head.speed) {
      const X = Math.max(cursor, 4) + (CORRIDOR[prevMode] ? 4 : 0);
      const t = [];
      if (CORRIDOR[prevMode]) for (let i = X - 4; i <= X + 4; i++) for (let y = 4; y < CORRIDOR[prevMode]; y++) t.push([T.BLOCK, i, y]);
      if (CORRIDOR[prevMode]) t.push([T.D_ARROW, X - 7, 5, 1]);
      t.push([T.G_NORMAL, X, 1.5]);
      if (m !== prevMode || si === 0) t.push([PORTAL_OF[m], X + 1, 1.5]);
      if (s !== prevSpeed) t.push([SPEED_OF[s], X + 2, 1.5]);
      if (mini !== prevMini) t.push([mini ? T.S_MINI : T.S_BIG, X + 3, 1.5]);
      const col = spec.colors[(si) % spec.colors.length];
      if (si > 0) { t.push([T.TR_BG, X, 8, 0, col[0], 0.6]); t.push([T.TR_GR, X, 9, 0, col[1], 0.6]); t.push([T.TR_LN, X, 10, 0, col[2], 0.6]); }
      // runway after the portals
      const after = X + 4 + (CORRIDOR[m] ? 4 : 3) + Math.ceil(jumpLen(s) * 0.5);
      if (!tryPlace(t, after - 1.5)) throw new Error(`transition failed at ${X} (section ${si})`);
      // new speed starts at the speed portal
      const sx = X + 2;
      secT = timeAt(sx); secX = sx; secSpeed = s;
      cursor = after;
      prevMode = m; prevSpeed = s; prevMini = mini;
    }
    // ---- patterns
    const endAt = cursor + sec.len;
    const names = PATTERNS[m](d);
    let fails = 0;
    while (cursor < endAt - 4) {
      cursor = onBeat(cursor);
      // the first patterns of a level are gentle
      const name = placed < 3 && m === 0 ? r.pick(['spikes', 'spikes', 'step', 'smallSpikes'].filter(n => n !== 'smallSpikes' || d >= 2)) : r.pick(names);
      const fn = patFn(m, name);
      if (!fn) continue;
      const pat = fn(r, cursor, d, s, m, mini);
      if (cursor + pat.w > endAt + 6) { fails++; if (fails > 40) break; continue; }
      const gap = Math.max(2, Math.round((GAP[d] + r() * 2) * SPEEDS[s] / SPEEDS[1] * (m === 0 || m === 5 ? 1 : 0.8)));
      const next = cursor + pat.w + gap;
      if (tryPlace(pat.o, onBeat(next) - 1.5)) { cursor = next; fails = 0; placed++; }
      else if (++fails > 25) { cursor += 2; fails = 0; tryPlace([], cursor - 1.5); }
    }
  });
  // ---- finish: back to cube on the ground for the ending
  if (CORRIDOR[prevMode] || prevMode !== 0) {
    const X = cursor + (CORRIDOR[prevMode] ? 4 : 0);
    const t = [];
    if (CORRIDOR[prevMode]) for (let i = X - 4; i <= X + 4; i++) for (let y = 4; y < CORRIDOR[prevMode]; y++) t.push([T.BLOCK, i, y]);
    t.push([T.G_NORMAL, X, 1.5], [T.P_CUBE, X + 1, 1.5]);
    if (!tryPlace(t, X + 8)) throw new Error('ending failed');
    cursor = X + 8;
  }
  // run the bot to the end
  sim = new Sim(build());
  const fin = advance(sim, beam, sim.endX + 1, { K, width: spec.width || 96, seed: 99 });
  if (!fin.ok) throw new Error('could not finish ' + spec.name);
  const win = fin.beam.find(b => b.snap.p.done) || fin.beam[0];
  const inputs = pathInputs(win.node);
  // second opinion: a fresh bot with finer timing must also beat it
  const again = solve(build(), { K: Math.max(3, K - 2), width: 160, seed: 5 });
  if (!again.ok) throw new Error(`recheck failed at block ${(again.failX / B).toFixed(1)}`);
  decorate(objs, r);
  placeCoins(build(), objs, inputs, r);
  const level = { v: 1, ...head, o: objs };
  return { level, inputs, seconds: inputs.length / 240 };
}

// lights on top of exposed blocks, chains under floating blocks
function decorate(objs, r) {
  const solid = new Set(), taken = new Set();
  for (const o of objs) { taken.add(o[1] + ',' + o[2]); if (o[0] === T.BLOCK || o[0] === T.PILLAR) solid.add(o[1] + ',' + o[2]); }
  const add = [];
  for (const o of objs) {
    if (o[0] !== T.BLOCK) continue;
    const [_, x, y] = o;
    if (y > 0 && !solid.has(x + ',' + (y - 1)) && !taken.has(x + ',' + (y - 1)) && r.chance(0.18) && y >= 3) add.push([T.D_CHAIN, x, y - 1]);
    if (!taken.has(x + ',' + (y + 1)) && r.chance(0.05) && y < 3) add.push([T.D_DOT, x, y + 1]);
  }
  objs.push(...add);
}

// three coins on the bot's path, in the air where possible
function placeCoins(level, objs, inputs, r) {
  const rp = replay(level, inputs);
  const pts = rp.pts;
  const n = pts.length;
  for (const f of [0.27, 0.55, 0.83]) {
    let best = null;
    for (let i = Math.floor(n * (f - 0.05)); i < Math.floor(n * (f + 0.05)); i++) {
      const p = pts[i]; if (!p) continue;
      if (!p.ground && (!best || Math.abs(p.y - 90) < Math.abs(best.y - 90))) best = p;
    }
    best = best || pts[Math.floor(n * f)];
    if (best) objs.push([T.COIN, +(best.x / B - 0.5).toFixed(2), +(best.y / B - 0.5).toFixed(2)]);
  }
}
