// Crown Dash — beam-search bot. Proves a level can be beaten and records a winning input path.
import { Sim, DT } from './engine.js';
import { B } from './objects.js';

function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; }; }

// key that groups near-identical states so the beam keeps variety
function key(sim) {
  const p = sim.p;
  let h = 0;
  const u = sim.used;
  for (let i = 0; i < u.length; i++) if (u[i]) h = (h * 31 + i + 1) | 0;
  return `${p.mode}${p.grav}${p.mini}${p.speed}|${Math.round(p.y / 2)}|${Math.round(p.vy / 25)}|${p.ground ? 1 : 0}${p.held ? 1 : 0}${p.pending ? 1 : 0}|${Math.round(p.boost * 60)}|${p.cf},${p.cc}|${h}`;
}

/**
 * Run the beam forward until every survivor reaches `untilX` (world units), the level ends, or all die.
 * beam: [{ snap, node }]  node: { parent, act, n } (n = ticks this action was held for)
 */
export function advance(sim, beam, untilX, { K = 4, width = 128, seed = 1 } = {}) {
  const rand = rng(seed);
  let cur = beam;
  let deepestX = 0;
  while (cur.length) {
    const next = [], seen = new Set();
    let allPast = true;
    for (const b of cur) {
      if (b.snap.p.x < untilX && !b.snap.p.done) { allPast = false; break; }
    }
    if (allPast) return { beam: cur, ok: true, deepestX };
    for (const b of cur) {
      if (b.snap.p.x >= untilX || b.snap.p.done) { // already there
        const k = 'done' + next.length;
        next.push(b); seen.add(k); continue;
      }
      for (let act = 0; act < 2; act++) {
        sim.restore(b.snap);
        // skip pointless branches: on the ground not holding and not touching anything is the same as before
        let n = 0;
        for (; n < K; n++) {
          sim.step(act === 1);
          if (sim.p.dead || sim.p.done) break;
        }
        if (sim.p.x > deepestX) deepestX = sim.p.x;
        if (sim.p.dead) continue;
        const k = key(sim);
        if (seen.has(k)) continue;
        seen.add(k);
        next.push({ snap: sim.snapshot(), node: { parent: b.node, act, n: sim.p.done ? n + 1 : K } });
      }
    }
    if (next.length > width) {
      // keep variety: shuffle, then take round-robin from height buckets
      for (let i = next.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); const t = next[i]; next[i] = next[j]; next[j] = t; }
      const buckets = new Map();
      for (const b of next) {
        const p = b.snap.p, k = p.mode * 1000 + (p.grav > 0 ? 500 : 0) + Math.round(p.y / 12);
        let a = buckets.get(k); if (!a) buckets.set(k, a = []); a.push(b);
      }
      const lists = [...buckets.values()], out = [];
      for (let i = 0; out.length < width; i++) {
        let any = false;
        for (const a of lists) if (i < a.length) { out.push(a[i]); any = true; if (out.length >= width) break; }
        if (!any) break;
      }
      cur = out;
      continue;
    }
    cur = next;
  }
  return { beam: [], ok: false, deepestX };
}

export function startBeam(sim) {
  sim.reset();
  return [{ snap: sim.snapshot(), node: null }];
}

// Full solve from the start. Returns { ok, failX, inputs (per tick 0/1) }
export function solve(level, opts = {}) {
  const sim = new Sim(level);
  const r = advance(sim, startBeam(sim), sim.endX + 1, opts);
  if (!r.ok) return { ok: false, failX: r.deepestX, endX: sim.endX };
  const win = r.beam.find(b => b.snap.p.done) || r.beam[0];
  return { ok: true, inputs: pathInputs(win.node), endX: sim.endX };
}

export function pathInputs(node) {
  const acts = [];
  for (let n = node; n; n = n.parent) acts.push(n);
  acts.reverse();
  const out = [];
  for (const a of acts) for (let i = 0; i < a.n; i++) out.push(a.act);
  return out;
}

// Replay inputs and record the player's position every tick
export function replay(level, inputs) {
  const sim = new Sim(level);
  const pts = [];
  for (const a of inputs) {
    sim.step(a === 1);
    pts.push({ x: sim.p.x, y: sim.p.y, mode: sim.p.mode, ground: sim.p.ground, dead: sim.p.dead, done: sim.p.done });
    if (sim.p.dead || sim.p.done) break;
  }
  return { pts, dead: sim.p.dead, done: sim.p.done, coins: sim.p.coins };
}

export { B, DT };
