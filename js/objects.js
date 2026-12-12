// Crown Dash — every object the game knows about.
// Positions in level files are in blocks (cell bottom-left); an object's center is (x + 0.5, y + 0.5) blocks.
// Hitboxes are in world units (1 block = 30) around the center, y pointing up, before rotation.

export const B = 30;

export const MODES = ['cube', 'ship', 'ball', 'ufo', 'wave', 'robot', 'spider', 'swing'];
export const MODE_NAMES = ['Cube', 'Ship', 'Ball', 'UFO', 'Wave', 'Robot', 'Spider', 'Swing'];
// height of the play corridor each mode gets after its portal (0 = no ceiling)
export const CORRIDOR = [0, 10, 8, 10, 10, 0, 8, 10];
export const SPEEDS = [251.16, 311.58, 387.42, 468.0, 576.0];
export const SPEED_NAMES = ['0.5x', '1x', '2x', '3x', '4x'];

export const T = {
  BLOCK: 1, BRICK: 2, SLAB: 3, THIN: 4, PILLAR: 5, GLASS: 6,
  SPIKE: 10, SMALL_SPIKE: 11, GROUND_SPIKES: 12, SAW: 13, BIG_SAW: 14,
  PAD_Y: 20, PAD_P: 21, PAD_R: 22, PAD_B: 23,
  ORB_Y: 30, ORB_P: 31, ORB_R: 32, ORB_B: 33, ORB_G: 34, ORB_K: 35,
  P_CUBE: 40, P_SHIP: 41, P_BALL: 42, P_UFO: 43, P_WAVE: 44, P_ROBOT: 45, P_SPIDER: 46, P_SWING: 47,
  G_NORMAL: 50, G_FLIP: 51, S_MINI: 52, S_BIG: 53,
  SP_0: 60, SP_1: 61, SP_2: 62, SP_3: 63, SP_4: 64,
  COIN: 70,
  D_ARROW: 80, D_DOT: 81, D_OUTLINE: 82, D_CHAIN: 83, D_CROSS: 84, D_GLOW: 85,
  TR_BG: 90, TR_GR: 91, TR_LN: 92,
  START: 99,
};

// kind: solid | hazard | pad | orb | portal | coin | deco | trigger | start
const rect = (x0, y0, x1, y1) => ({ k: 'rect', x0, y0, x1, y1 });
const circ = r => ({ k: 'circ', r });

export const DEF = {};
function def(t, o) { DEF[t] = Object.assign({ t, rot: false, w: 1, h: 1 }, o); }

def(T.BLOCK, { name: 'Block', kind: 'solid', hit: rect(-15, -15, 15, 15) });
def(T.BRICK, { name: 'Tile Block', kind: 'solid', hit: rect(-15, -15, 15, 15) });
def(T.GLASS, { name: 'Glass Block', kind: 'solid', hit: rect(-15, -15, 15, 15) });
def(T.PILLAR, { name: 'Filler', kind: 'solid', hit: rect(-15, -15, 15, 15) });
def(T.SLAB, { name: 'Half Block', kind: 'solid', rot: true, hit: rect(-15, -15, 15, 0) });
def(T.THIN, { name: 'Thin Platform', kind: 'solid', rot: true, hit: rect(-15, 7, 15, 15) });

def(T.SPIKE, { name: 'Spike', kind: 'hazard', rot: true, hit: rect(-4, -12, 4, 5) });
def(T.SMALL_SPIKE, { name: 'Small Spike', kind: 'hazard', rot: true, hit: rect(-4, -14, 4, -5) });
def(T.GROUND_SPIKES, { name: 'Spike Row', kind: 'hazard', rot: true, hit: rect(-13, -15, 13, -9) });
def(T.SAW, { name: 'Saw', kind: 'hazard', hit: circ(19), vr: 27 });
def(T.BIG_SAW, { name: 'Big Saw', kind: 'hazard', hit: circ(31), vr: 43, w: 3, h: 3 });

def(T.PAD_Y, { name: 'Yellow Pad', kind: 'pad', rot: true, hit: rect(-13, -15, 13, -7), col: '#ffd93b', v: 900 });
def(T.PAD_P, { name: 'Pink Pad', kind: 'pad', rot: true, hit: rect(-13, -15, 13, -7), col: '#ff5fd2', v: 560 });
def(T.PAD_R, { name: 'Red Pad', kind: 'pad', rot: true, hit: rect(-13, -15, 13, -7), col: '#ff4d4d', v: 1150 });
def(T.PAD_B, { name: 'Blue Pad', kind: 'pad', rot: true, hit: rect(-13, -15, 13, -7), col: '#38c8ff', v: 520, flip: true });

def(T.ORB_Y, { name: 'Yellow Orb', kind: 'orb', hit: circ(21), col: '#ffd93b', v: 600 });
def(T.ORB_P, { name: 'Pink Orb', kind: 'orb', hit: circ(21), col: '#ff5fd2', v: 440 });
def(T.ORB_R, { name: 'Red Orb', kind: 'orb', hit: circ(21), col: '#ff4d4d', v: 840 });
def(T.ORB_B, { name: 'Blue Orb', kind: 'orb', hit: circ(21), col: '#38c8ff', v: 260, flip: true });
def(T.ORB_G, { name: 'Green Orb', kind: 'orb', hit: circ(21), col: '#4dff7a', v: 600, flip: true, jump: true });
def(T.ORB_K, { name: 'Black Orb', kind: 'orb', hit: circ(21), col: '#20202a', v: -1300 });

const portal = rect(-11, -50, 11, 50);
const pdef = (t, name, col, eff) => def(t, { name, kind: 'portal', hit: portal, col, h: 3, eff });
pdef(T.P_CUBE, 'Cube Portal', '#4dff7a', { mode: 0 });
pdef(T.P_SHIP, 'Ship Portal', '#ff5fd2', { mode: 1 });
pdef(T.P_BALL, 'Ball Portal', '#ff7a2e', { mode: 2 });
pdef(T.P_UFO, 'UFO Portal', '#ffd93b', { mode: 3 });
pdef(T.P_WAVE, 'Wave Portal', '#38c8ff', { mode: 4 });
pdef(T.P_ROBOT, 'Robot Portal', '#f2f2f2', { mode: 5 });
pdef(T.P_SPIDER, 'Spider Portal', '#b15cff', { mode: 6 });
pdef(T.P_SWING, 'Swing Portal', '#ffe9a8', { mode: 7 });
pdef(T.G_NORMAL, 'Gravity Down', '#38c8ff', { grav: 1 });
pdef(T.G_FLIP, 'Gravity Up', '#ffd93b', { grav: -1 });
pdef(T.S_MINI, 'Mini Portal', '#ff5fd2', { mini: 1 });
pdef(T.S_BIG, 'Big Portal', '#4dff7a', { mini: 0 });
const sdef = (t, i, col) => def(t, { name: 'Speed ' + SPEED_NAMES[i], kind: 'portal', hit: rect(-14, -30, 14, 30), col, h: 2, eff: { speed: i } });
sdef(T.SP_0, 0, '#ffb13b'); sdef(T.SP_1, 1, '#38c8ff'); sdef(T.SP_2, 2, '#4dff7a'); sdef(T.SP_3, 3, '#ff5fd2'); sdef(T.SP_4, 4, '#ff4d4d');

def(T.COIN, { name: 'Coin', kind: 'coin', hit: circ(18) });

def(T.D_ARROW, { name: 'Arrow', kind: 'deco', rot: true });
def(T.D_DOT, { name: 'Light', kind: 'deco' });
def(T.D_OUTLINE, { name: 'Outline', kind: 'deco' });
def(T.D_CHAIN, { name: 'Chain', kind: 'deco', rot: true });
def(T.D_CROSS, { name: 'Cross', kind: 'deco' });
def(T.D_GLOW, { name: 'Glow', kind: 'deco' });

def(T.TR_BG, { name: 'Sky Color', kind: 'trigger', ch: 'bg' });
def(T.TR_GR, { name: 'Ground Color', kind: 'trigger', ch: 'gr' });
def(T.TR_LN, { name: 'Line Color', kind: 'trigger', ch: 'ln' });
def(T.START, { name: 'Start Here', kind: 'start' });

// Editor palette (order matters)
export const PALETTE = [
  { id: 'blocks', name: 'Blocks', items: [T.BLOCK, T.BRICK, T.GLASS, T.PILLAR, T.SLAB, T.THIN] },
  { id: 'hazards', name: 'Spikes', items: [T.SPIKE, T.SMALL_SPIKE, T.GROUND_SPIKES, T.SAW, T.BIG_SAW] },
  { id: 'jump', name: 'Orbs & Pads', items: [T.PAD_Y, T.PAD_P, T.PAD_R, T.PAD_B, T.ORB_Y, T.ORB_P, T.ORB_R, T.ORB_B, T.ORB_G, T.ORB_K] },
  { id: 'portals', name: 'Portals', items: [T.P_CUBE, T.P_SHIP, T.P_BALL, T.P_UFO, T.P_WAVE, T.P_ROBOT, T.P_SPIDER, T.P_SWING, T.G_NORMAL, T.G_FLIP, T.S_MINI, T.S_BIG] },
  { id: 'speed', name: 'Speed', items: [T.SP_0, T.SP_1, T.SP_2, T.SP_3, T.SP_4] },
  { id: 'deco', name: 'Deco', items: [T.COIN, T.D_ARROW, T.D_DOT, T.D_OUTLINE, T.D_CHAIN, T.D_CROSS, T.D_GLOW] },
  { id: 'trig', name: 'Colors', items: [T.TR_BG, T.TR_GR, T.TR_LN, T.START] },
];

// Rotate a local point (x, y up) by r quarter turns clockwise
export function rotPt(x, y, r) {
  switch (r & 3) {
    case 1: return [y, -x];
    case 2: return [-x, -y];
    case 3: return [-y, x];
    default: return [x, y];
  }
}

// World-space hitbox of an object: {k:'rect', l,r,b,t} or {k:'circ', cx, cy, r}
export function worldHit(o) {
  const d = DEF[o.t]; if (!d || !d.hit) return null;
  const cx = (o.x + 0.5) * B, cy = (o.y + 0.5) * B;
  if (d.hit.k === 'circ') return { k: 'circ', cx, cy, r: d.hit.r, l: cx - d.hit.r, r2: cx + d.hit.r };
  let { x0, y0, x1, y1 } = d.hit;
  if (o.r && d.rot) {
    const a = rotPt(x0, y0, o.r), b = rotPt(x1, y1, o.r);
    x0 = Math.min(a[0], b[0]); x1 = Math.max(a[0], b[0]); y0 = Math.min(a[1], b[1]); y1 = Math.max(a[1], b[1]);
  }
  return { k: 'rect', l: cx + x0, r: cx + x1, b: cy + y0, t: cy + y1 };
}

export const DIFFS = ['N/A', 'Easy', 'Normal', 'Hard', 'Harder', 'Insane', 'Demon'];
export const LENGTHS = ['Tiny', 'Short', 'Medium', 'Long', 'XL'];
export function lengthOf(seconds) {
  return seconds < 10 ? 0 : seconds < 30 ? 1 : seconds < 60 ? 2 : seconds < 120 ? 3 : 4;
}
