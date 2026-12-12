// Crown Dash — everything saved on this device.
const KEY = 'cd_save_v1';
const LKEY = 'cd_levels_v1';

const defaults = () => ({
  icon: { c1: '#7dff4d', c2: '#38c8ff', d: 0 },
  music: 0.8, sfx: 0.9,
  lowDetail: false, showPercent: true, autoCheck: false, showFps: false,
  progress: {},   // key -> { n: best normal %, p: best practice %, done, coins: [0,0,0], att, jumps }
  stats: { jumps: 0, attempts: 0, completed: 0 },
  seen: 0,
});

function load() {
  try { return Object.assign(defaults(), JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { return defaults(); }
}
export const S = load();
export const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };

export function prog(key) {
  if (!S.progress[key]) S.progress[key] = { n: 0, p: 0, done: false, coins: [0, 0, 0], att: 0, jumps: 0 };
  return S.progress[key];
}

/* ---------- my levels (made in the editor) ---------- */
let LV = null;
function loadLevels() {
  if (LV) return LV;
  try { LV = JSON.parse(localStorage.getItem(LKEY) || '[]'); } catch (e) { LV = []; }
  if (!Array.isArray(LV)) LV = [];
  return LV;
}
export const myLevels = () => loadLevels();
export function saveLevels() {
  try { localStorage.setItem(LKEY, JSON.stringify(LV)); return true; }
  catch (e) { return false; }
}
export function newLevel(name) {
  const l = {
    key: 'L' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36),
    name: name || 'My Level', desc: '', diff: 0, created: Date.now(), updated: Date.now(),
    onlineId: null, public: true, verified: null,
    data: { v: 1, name: name || 'My Level', song: 0, bg: '#2a5bd7', gr: '#1f43b8', ln: '#ffffff', mode: 0, speed: 1, mini: 0, grav: 1, o: [] },
  };
  loadLevels().unshift(l); saveLevels();
  return l;
}
export function getLevel(key) { return loadLevels().find(l => l.key === key); }
export function deleteLevel(key) { LV = loadLevels().filter(l => l.key !== key); saveLevels(); }

// a short fingerprint of a level so "verified" resets after edits
export function hashLevel(data) {
  const s = JSON.stringify(data.o) + data.mode + data.speed + data.mini + data.grav;
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36);
}
