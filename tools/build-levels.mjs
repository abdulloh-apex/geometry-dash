// Builds the main levels (data/official.json) and the starter community levels (data/community.json).
// Every level is beaten by the bot before it is saved.  Run: node tools/build-levels.mjs [official|community|all]
import { writeFileSync } from 'node:fs';
import { generate, rng } from './levelgen.mjs';
import { parseLevel, levelSeconds } from '../js/engine.js';

const THEMES = {
  blue: [['#2a5bd7', '#1f43b8', '#ffffff'], ['#1e88e5', '#1565c0', '#bdf3ff'], ['#3949ab', '#283593', '#ffffff']],
  purple: [['#7b2fd1', '#5a1fa8', '#ffffff'], ['#9c27b0', '#6a1b9a', '#ffd1ff'], ['#4a2fbd', '#331f8f', '#ffffff']],
  pink: [['#d12f8f', '#a01d6b', '#ffffff'], ['#e8457a', '#b52d58', '#ffe1ea'], ['#c2185b', '#880e4f', '#ffffff']],
  green: [['#1f9e4a', '#157a37', '#ffffff'], ['#2e9e8f', '#1f776c', '#d9fff8'], ['#43a047', '#2e7d32', '#ffffff']],
  orange: [['#e0761f', '#b85b12', '#ffffff'], ['#f4a024', '#c47d12', '#fff3c4'], ['#e65100', '#b33f00', '#ffffff']],
  red: [['#c9302c', '#94201d', '#ffffff'], ['#b71c1c', '#7f1010', '#ffd0d0'], ['#8e1d3a', '#5e1027', '#ffffff']],
  dark: [['#1b1b3a', '#11112a', '#7df9ff'], ['#2a1b3d', '#1b1029', '#ff7df5'], ['#0f2a2f', '#0a1c20', '#7dffb2']],
  teal: [['#119e9e', '#0b7676', '#ffffff'], ['#00838f', '#005f68', '#c6fbff'], ['#26a69a', '#1a7a71', '#ffffff']],
  gold: [['#b8860b', '#8a6408', '#fff6d0'], ['#c99a2e', '#97721d', '#ffffff'], ['#6d4c1d', '#4a3313', '#ffd76a']],
};

const S = (mode, speed, len, mini) => ({ mode, speed, len, mini });
// mode: 0 cube 1 ship 2 ball 3 ufo 4 wave 5 robot 6 spider 7 swing     speed: 0 slow 1 normal 2 fast 3 faster 4 fastest
export const OFFICIAL = [
  { id: 1, name: 'First Jump', diff: 1, song: 0, theme: 'blue', sections: [S(0, 1, 260), S(0, 1, 260)] },
  { id: 2, name: 'Neon Road', diff: 1, song: 1, theme: 'purple', sections: [S(0, 1, 240), S(1, 1, 150), S(0, 1, 180)] },
  { id: 3, name: 'Sky Cruise', diff: 2, song: 2, theme: 'teal', sections: [S(0, 1, 180), S(1, 1, 180), S(0, 2, 160), S(1, 2, 140)] },
  { id: 4, name: 'Bounce Town', diff: 2, song: 3, theme: 'orange', sections: [S(0, 1, 160), S(2, 1, 180), S(0, 1, 140), S(3, 1, 160)] },
  { id: 5, name: 'Gravity Mill', diff: 3, song: 4, theme: 'green', sections: [S(0, 2, 170), S(3, 2, 160), S(2, 2, 160), S(1, 2, 160)] },
  { id: 6, name: 'Zig Zag', diff: 3, song: 5, theme: 'pink', sections: [S(0, 1, 140), S(4, 1, 200), S(0, 2, 160), S(4, 2, 170)] },
  { id: 7, name: 'Iron Steps', diff: 4, song: 6, theme: 'gold', sections: [S(5, 2, 200), S(1, 2, 170), S(6, 2, 170), S(5, 3, 180)] },
  { id: 8, name: 'Web Runner', diff: 4, song: 7, theme: 'dark', sections: [S(6, 2, 170), S(7, 2, 200), S(4, 2, 140, 1), S(0, 3, 180)] },
  { id: 9, name: 'Overdrive', diff: 5, song: 8, theme: 'red', sections: [S(0, 3, 170), S(1, 3, 170), S(2, 3, 140), S(4, 3, 170), S(3, 3, 160), S(5, 3, 150)] },
  { id: 10, name: 'Crown Inferno', diff: 6, song: 9, theme: 'red', sections: [S(0, 3, 170), S(4, 4, 170, 1), S(1, 3, 170, 1), S(6, 3, 160), S(7, 4, 170), S(0, 4, 230)] },
];
export const STARS = [0, 2, 3, 4, 6, 8, 10];

function make(spec, tries = 12) {
  for (let t = 0; t < tries; t++) {
    try {
      const g = generate({ ...spec, seed: spec.seed + t * 7919, colors: THEMES[spec.theme] });
      return g;
    } catch (e) { console.log('  retry', spec.name, '-', e.message); }
  }
  throw new Error('gave up on ' + spec.name);
}

function official() {
  const out = [];
  for (const o of OFFICIAL) {
    const t0 = Date.now();
    const g = make({ ...o, seed: o.id * 1013 });
    const lv = parseLevel(g.level);
    out.push({ id: o.id, name: o.name, diff: o.diff, stars: STARS[o.diff], song: o.song, data: g.level });
    console.log(`${o.name}: ${g.level.o.length} objects, ${levelSeconds(lv).toFixed(0)}s, built in ${Date.now() - t0}ms`);
  }
  writeFileSync(new URL('../data/official.json', import.meta.url), JSON.stringify(out));
}

const NAMES = ['Pulse Factory', 'Cyber Hop', 'Midnight Drive', 'Lava Lamp', 'Frostbyte', 'Toxic Garden', 'Starfall', 'Retro Rush',
  'Bubblegum Skies', 'Prism Run', 'Ocean Floor', 'Clockwork', 'Paper Planes', 'Jelly Jump', 'Voltage', 'Shadow Steps', 'Candy Cloud',
  'Echo Chamber', 'Neon Jungle', 'Moon Base', 'Hyperloop', 'Ember', 'Glitch City', 'Pixel Storm', 'Velvet Night', 'Spiral',
  'Aurora', 'Turbo Tower', 'Sugar Rush', 'Iceberg', 'Rocket Garden', 'Lightspeed', 'Comet Tail', 'Zen Mode', 'Chaos Theory',
  'Tidal Wave', 'Firefly', 'Gearbox', 'Skyline', 'Overclock', 'Breeze', 'Cosmic Cube', 'Laser Lane', 'Mango Tango'];
const CREATORS = ['VoltBit', 'Kairo', 'Mintyx', 'ZenPixel', 'NovaJump', 'Lumex', 'Craftyy', 'Rexol', 'Skyzer', 'Bloxer', 'Pyronix',
  'Tazo', 'Orbit88', 'Kiwiq', 'Drexl', 'Sorabeam', 'Quillo', 'Vexa', 'Jumpstar', 'Mellow', 'Fizzbo', 'Trixel'];
const DESC = ['My first level, hope you like it!', 'Took me a week. Have fun!', 'Fast and fun. Watch out for the orbs.',
  'A chill level with nice colors.', 'Can you get all 3 coins?', 'Hardest thing I have built so far.', 'Short and sweet.',
  'Lots of portals in this one.', 'Inspired by night drives.', 'Try practice mode first!', 'Good luck :)', 'Update: fixed some spikes.',
  'Made this for my friends.', 'Wave part is the best part.', ''];

function community(count = 40) {
  const r = rng(424242);
  const out = [];
  const themes = Object.keys(THEMES);
  const used = new Set();
  for (let i = 0; i < count; i++) {
    let name; do { name = r.pick(NAMES); } while (used.has(name)); used.add(name);
    const diff = r.pick([1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 5, 6]);
    const nSec = r.int(1, diff >= 3 ? 5 : 3);
    const modes = diff === 1 ? [0, 0, 1, 2] : diff === 2 ? [0, 1, 2, 3, 5] : [0, 1, 2, 3, 4, 5, 6, 7];
    const speeds = [[1], [1, 1, 0], [1, 2], [1, 2, 2], [2, 3], [3, 3, 2], [3, 4]][diff];
    const sections = [];
    let first = true;
    for (let k = 0; k < nSec; k++) {
      const mode = first ? r.pick([0, 0, 0, ...modes]) : r.pick(modes);
      first = false;
      sections.push(S(mode, r.pick(speeds), r.int(90, 200), diff >= 4 && (mode === 1 || mode === 4) && r.chance(0.4) ? 1 : 0));
    }
    const spec = { name, diff, song: r.int(0, 11), theme: r.pick(themes), sections, seed: 9000 + i * 31 };
    const t0 = Date.now();
    try {
      const g = make(spec, 6);
      const secs = levelSeconds(parseLevel(g.level));
      const plays = Math.round((40 + r() * 900) / (diff * 0.6 + 0.4));
      out.push({
        name, author: r.pick(CREATORS), desc: r.pick(DESC), diff, song: spec.song, data: { ...g.level, desc: '' },
        seconds: secs, objects: g.level.o.length, plays, likes: Math.round(plays * (0.04 + r() * 0.12)),
        completions: Math.round(plays * (0.5 - diff * 0.07) * (0.6 + r() * 0.4)), featured: r.chance(0.35), ageDays: r.int(1, 40),
      });
      console.log(`${name} (${diff}): ${g.level.o.length} objects, ${secs.toFixed(0)}s, ${Date.now() - t0}ms`);
    } catch (e) { console.log('skip', name, e.message); }
  }
  writeFileSync(new URL('../data/community.json', import.meta.url), JSON.stringify(out));
}

const what = process.argv[2] || 'all';
if (what === 'official' || what === 'all') official();
if (what === 'community' || what === 'all') community();
