// Crown Dash — level editor.
import { B, DEF, T, PALETTE, MODES, MODE_NAMES, SPEED_NAMES, CORRIDOR } from './objects.js';
import { parseLevel, encodeLevel, levelEndX } from './engine.js';
import { Renderer } from './render.js';
import { SONGS, music } from './audio.js';
import { S, save, saveLevels, hashLevel } from './store.js';

const $ = id => document.getElementById(id);
const MAX_OBJ = 10000;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const COLOR_PRESETS = ['#2a5bd7', '#1e88e5', '#7b2fd1', '#9c27b0', '#d12f8f', '#e8457a', '#c9302c', '#e0761f', '#f4a024', '#b8860b',
  '#1f9e4a', '#43a047', '#119e9e', '#00838f', '#1b1b3a', '#2a1b3d', '#0f2a2f', '#000000', '#ffffff', '#7df9ff'];

let iconR = null;
function objIcon(cv, t) {
  if (!iconR) { const c = document.createElement('canvas'); c.width = 96; c.height = 96; c.style.width = '48px'; c.style.height = '48px'; iconR = new Renderer(c, { bare: true }); iconR.W = 96; iconR.H = 96; }
  const d = DEF[t];
  const big = d.vr ? d.vr * 2.3 / 30 : Math.max(d.w || 1, d.h || 1);
  const o = [t, 0, 0, 0]; if (d.kind === 'trigger') o.push('#ffd93b', 0.5);
  iconR.setLevel(parseLevel({ o: [o], ln: '#ffffff' }));
  const vh = big > 1 ? 34 * big : 40;
  iconR.cv.width = 96; iconR.cv.height = 96; iconR.W = 96; iconR.H = 96;
  iconR.frame({ camX: 15 - vh / 2, camY: 15 - vh / 2, viewH: vh, editor: true, time: 0.3, colors: { bg: [0, 0, 0], gr: [0, 0, 0], ln: [255, 255, 255] } });
  cv.width = 96; cv.height = 96;
  cv.getContext('2d').drawImage(iconR.cv, 0, 0);
}

export class Editor {
  constructor(app) {
    this.app = app;
    this.r = app.renderer;
    this.mode = 'build';
    this.cat = 0;
    this.sel = T.BLOCK;
    this.selection = new Set();
    this.swipe = false;
    this.undo = []; this.redo = [];
    this.bindUi();
    this.onKey = this.onKey.bind(this);
    this.onDown = this.onDown.bind(this);
    this.onMove = this.onMove.bind(this);
    this.onUp = this.onUp.bind(this);
    this.onWheel = this.onWheel.bind(this);
  }

  bindUi() {
    $('edExit').onclick = () => this.close();
    $('edUndo').onclick = () => this.doUndo();
    $('edRedo').onclick = () => this.doRedo();
    $('edPlay').onclick = () => this.playtest();
    $('edSettings').onclick = () => this.openSettings();
    $('edZoomIn').onclick = () => this.zoom(0.8);
    $('edZoomOut').onclick = () => this.zoom(1.25);
    $('edSwipe').onclick = () => { this.swipe = !this.swipe; $('edSwipe').classList.toggle('on', this.swipe); };
    for (const m of ['build', 'edit', 'delete']) $('edM_' + m).onclick = () => this.setMode(m);
    // edit actions
    $('eaRotL').onclick = () => this.rotateSel(-1);
    $('eaRotR').onclick = () => this.rotateSel(1);
    $('eaL').onclick = () => this.moveSel(-1, 0);
    $('eaR').onclick = () => this.moveSel(1, 0);
    $('eaU').onclick = () => this.moveSel(0, 1);
    $('eaD').onclick = () => this.moveSel(0, -1);
    $('eaHalf').onclick = () => { this.half = !this.half; $('eaHalf').classList.toggle('on', this.half); };
    $('eaCopy').onclick = () => this.duplicate();
    $('eaDel').onclick = () => this.deleteSel();
    $('eaNone').onclick = () => { this.selection.clear(); this.updateEditBar(); };
    $('eaAll').onclick = () => { this.objs.forEach(o => this.selection.add(o)); this.updateEditBar(); };
    $('eaColor').onclick = () => this.openTrigger();
    // tabs + palette
    const tabs = $('edTabs');
    tabs.innerHTML = PALETTE.map((c, i) => `<button data-i="${i}">${c.name}</button>`).join('');
    tabs.onclick = e => { const b = e.target.closest('button'); if (b) { this.cat = +b.dataset.i; this.buildPalette(); } };
  }

  buildPalette() {
    [...$('edTabs').children].forEach((b, i) => b.classList.toggle('on', i === this.cat));
    const pal = $('edPal');
    pal.innerHTML = '';
    for (const t of PALETTE[this.cat].items) {
      const b = document.createElement('button');
      b.className = 'pal' + (t === this.sel ? ' on' : '');
      b.title = DEF[t].name;
      const cv = document.createElement('canvas'); b.appendChild(cv);
      const lab = document.createElement('span'); lab.textContent = DEF[t].name; b.appendChild(lab);
      b.onclick = () => { this.sel = t; [...pal.children].forEach(c => c.classList.remove('on')); b.classList.add('on'); if (this.mode !== 'build') this.setMode('build'); music.sfx('click'); };
      pal.appendChild(b);
      objIcon(cv, t);
    }
  }

  open(lvl, onClose) {
    this.lvl = lvl; this.onClose = onClose;
    this.objs = parseLevel(lvl.data).objs;
    this.undo = []; this.redo = [];
    this.selection.clear();
    this.viewH = 380;
    this.camX = lvl.editCam ? lvl.editCam[0] : -90; this.camY = -this.viewH * 0.36;
    this.active = true;
    $('editor').classList.remove('hidden');
    $('edName').textContent = lvl.name;
    this.buildPalette();
    this.setMode(this.mode);
    this.rebuild();
    const cv = this.r.cv;
    cv.addEventListener('pointerdown', this.onDown);
    window.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerup', this.onUp);
    window.addEventListener('pointercancel', this.onUp);
    cv.addEventListener('wheel', this.onWheel, { passive: false });
    window.addEventListener('keydown', this.onKey);
    this.pts = new Map();
    this.updateUndoUi();
  }

  hide() {
    this.active = false;
    $('editor').classList.add('hidden');
    const cv = this.r.cv;
    cv.removeEventListener('pointerdown', this.onDown);
    window.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerup', this.onUp);
    window.removeEventListener('pointercancel', this.onUp);
    cv.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('keydown', this.onKey);
  }

  close() {
    this.commit(true);
    this.hide();
    if (this.onClose) this.onClose();
  }

  // ---------- data
  levelData() {
    const d = this.lvl.data;
    return encodeLevel({ ...parseLevel(d), name: this.lvl.name, objs: this.objs });
  }
  commit(now) {
    clearTimeout(this.saveT);
    const doSave = () => {
      this.lvl.data = this.levelData();
      this.lvl.updated = Date.now();
      this.lvl.editCam = [Math.round(this.camX)];
      if (!saveLevels()) this.app.toast('Storage is full. Delete an old level to save.', 2600);
    };
    if (now) doSave(); else this.saveT = setTimeout(doSave, 600);
  }
  snapshot() {
    this.undo.push(JSON.stringify(encodeLevel({ ...parseLevel(this.lvl.data), objs: this.objs }).o));
    if (this.undo.length > 80) this.undo.shift();
    this.redo.length = 0;
    this.updateUndoUi();
  }
  restoreFrom(json) {
    this.objs = parseLevel({ o: JSON.parse(json) }).objs;
    this.selection.clear();
    this.changed(false);
  }
  doUndo() { if (!this.undo.length) return; this.redo.push(JSON.stringify(encodeLevel({ ...parseLevel(this.lvl.data), objs: this.objs }).o)); this.restoreFrom(this.undo.pop()); this.updateUndoUi(); }
  doRedo() { if (!this.redo.length) return; this.undo.push(JSON.stringify(encodeLevel({ ...parseLevel(this.lvl.data), objs: this.objs }).o)); this.restoreFrom(this.redo.pop()); this.updateUndoUi(); }
  updateUndoUi() { $('edUndo').disabled = !this.undo.length; $('edRedo').disabled = !this.redo.length; }

  changed(snap = true) {
    this.rebuild();
    this.commit(false);
    this.updateEditBar();
    $('edCount').textContent = this.objs.length + ' objects';
  }
  rebuild() {
    const base = parseLevel(this.lvl.data);
    this.level = { ...base, objs: this.objs };
    this.r.setLevel(this.level);
    $('edCount').textContent = this.objs.length + ' objects';
  }

  // ---------- modes
  setMode(m) {
    this.mode = m;
    for (const k of ['build', 'edit', 'delete']) $('edM_' + k).classList.toggle('on', k === m);
    $('edBuild').classList.toggle('hidden', m !== 'build');
    $('edEdit').classList.toggle('hidden', m !== 'edit');
    $('edDeleteHint').classList.toggle('hidden', m !== 'delete');
    if (m !== 'edit') this.selection.clear();
    this.updateEditBar();
  }
  updateEditBar() {
    const n = this.selection.size;
    $('eaInfo').textContent = n ? (n === 1 ? DEF[[...this.selection][0].t].name : n + ' selected') : 'Tap objects to select';
    const one = n === 1 ? [...this.selection][0] : null;
    $('eaColor').classList.toggle('hidden', !(one && DEF[one.t].kind === 'trigger'));
    for (const id of ['eaRotL', 'eaRotR', 'eaL', 'eaR', 'eaU', 'eaD', 'eaCopy', 'eaDel', 'eaNone']) $(id).disabled = !n;
  }

  // ---------- coordinates
  scale() { return this.r.H / this.viewH; }
  toWorld(cx, cy) {
    const rect = this.r.cv.getBoundingClientRect();
    const px = (cx - rect.left) * this.r.dpr, py = (cy - rect.top) * this.r.dpr;
    const s = this.scale();
    return { x: this.camX + px / s, y: this.camY + (this.r.H - py) / s };
  }
  zoom(f, cx, cy) {
    const before = cx != null ? this.toWorld(cx, cy) : null;
    this.viewH = Math.max(140, Math.min(1400, this.viewH * f));
    if (before) { const after = this.toWorld(cx, cy); this.camX += before.x - after.x; this.camY += before.y - after.y; }
    this.clampCam();
  }
  clampCam() { this.camX = Math.max(-600, this.camX); this.camY = Math.max(-200, Math.min(3000, this.camY)); }

  // objects under a world point, top-most first
  hitAt(wx, wy) {
    const out = [];
    for (let i = this.objs.length - 1; i >= 0; i--) {
      const o = this.objs[i], d = DEF[o.t];
      const hw = (d.w || 1) / 2, hh = (d.h || 1) / 2, cx = o.x + 0.5, cy = o.y + 0.5;
      if (wx / B >= cx - hw && wx / B <= cx + hw && wy / B >= cy - hh && wy / B <= cy + hh) out.push(o);
    }
    // prefer small things over blocks
    out.sort((a, b) => (DEF[a.t].kind === 'solid') - (DEF[b.t].kind === 'solid'));
    return out;
  }

  place(cx, cy) {
    if (this.objs.length >= MAX_OBJ) { this.app.toast('That is the most objects a level can have.'); return false; }
    const t = this.sel;
    if (this.objs.some(o => o.t === t && o.x === cx && o.y === cy)) return false;
    const d = DEF[t];
    const o = { t, x: cx, y: cy, r: 0 };
    if (d.kind === 'trigger') { o.c = this.lastColor || '#e8457a'; o.d = 0.5; }
    if (t === T.COIN && this.objs.filter(q => q.t === T.COIN).length >= 3) { this.app.toast('A level can have up to 3 coins.'); return false; }
    if (t === T.START) { this.objs = this.objs.filter(q => q.t !== T.START); }
    this.objs.push(o);
    return true;
  }
  remove(o) { const i = this.objs.indexOf(o); if (i >= 0) { this.objs.splice(i, 1); this.selection.delete(o); return true; } return false; }

  // ---------- pointer input
  onDown(e) {
    if (!this.active) return;
    e.preventDefault();
    this.r.cv.setPointerCapture && this.r.cv.setPointerCapture(e.pointerId);
    this.pts.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY });
    if (this.pts.size === 2) { this.gesture = { kind: 'pinch', ...this.pinchInfo() }; return; }
    const w = this.toWorld(e.clientX, e.clientY);
    const pan = e.button === 1 || e.button === 2;
    this.gesture = { kind: pan ? 'pan' : 'maybe', id: e.pointerId, w0: w, moved: false, cam0: [this.camX, this.camY], cells: new Set() };
    if (!pan && this.mode === 'edit') {
      const hit = this.hitAt(w.x, w.y);
      if (hit.length && this.selection.has(hit[0])) this.gesture = { ...this.gesture, kind: 'drag', last: { x: Math.round(w.x / B * 2) / 2, y: Math.round(w.y / B * 2) / 2 }, snapped: false };
    }
    if (!pan && this.swipe && this.gesture.kind === 'maybe') {
      this.gesture.kind = this.mode === 'edit' ? 'rect' : 'swipe';
      if (this.gesture.kind === 'swipe') { this.snapshot(); this.swipeAt(w); }
    }
  }
  pinchInfo() {
    const [a, b] = [...this.pts.values()];
    return { d: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, vh: this.viewH, cam: [this.camX, this.camY] };
  }
  onMove(e) {
    if (!this.active) return;
    const p = this.pts.get(e.pointerId);
    if (p) { p.x = e.clientX; p.y = e.clientY; }
    else { this.hover = this.toWorld(e.clientX, e.clientY); return; }
    const g = this.gesture; if (!g) return;
    if (g.kind === 'pinch' && this.pts.size >= 2) {
      const now = this.pinchInfo();
      const before = this.toWorld(now.cx, now.cy);
      this.viewH = Math.max(140, Math.min(1400, g.vh * g.d / Math.max(10, now.d)));
      const after = this.toWorld(now.cx, now.cy);
      this.camX += before.x - after.x; this.camY += before.y - after.y;
      const s = this.scale() / this.r.dpr;
      this.camX -= (now.cx - g.cx) / s; this.camY += (now.cy - g.cy) / s;
      g.cx = now.cx; g.cy = now.cy;
      this.clampCam();
      return;
    }
    if (e.pointerId !== g.id) return;
    const dist = Math.hypot(e.clientX - p.sx, e.clientY - p.sy);
    if (g.kind === 'maybe' && dist > 8) g.kind = 'pan';
    if (g.kind === 'pan') {
      const s = this.scale() / this.r.dpr;
      this.camX = g.cam0[0] - (e.clientX - p.sx) / s;
      this.camY = g.cam0[1] + (e.clientY - p.sy) / s;
      this.clampCam();
    } else if (g.kind === 'swipe') this.swipeAt(this.toWorld(e.clientX, e.clientY));
    else if (g.kind === 'rect') g.w1 = this.toWorld(e.clientX, e.clientY);
    else if (g.kind === 'drag') {
      const w = this.toWorld(e.clientX, e.clientY);
      const step = this.half ? 2 : 1;
      const nx = Math.round(w.x / B * step) / step, ny = Math.round(w.y / B * step) / step;
      const dx = nx - g.last.x, dy = ny - g.last.y;
      if (dx || dy) {
        if (!g.snapped) { this.snapshot(); g.snapped = true; }
        for (const o of this.selection) { o.x += dx; o.y += dy; }
        g.last = { x: nx, y: ny };
        this.rebuild();
      }
    }
  }
  onUp(e) {
    if (!this.active) return;
    const p = this.pts.get(e.pointerId);
    this.pts.delete(e.pointerId);
    const g = this.gesture;
    if (!g) return;
    if (g.kind === 'pinch') { if (this.pts.size === 0) this.gesture = null; return; }
    if (e.pointerId !== g.id) return;
    this.gesture = null;
    const w = this.toWorld(e.clientX, e.clientY);
    if (g.kind === 'maybe') this.tap(w, e.shiftKey);
    else if (g.kind === 'swipe') this.changed();
    else if (g.kind === 'drag' && g.snapped) this.changed();
    else if (g.kind === 'rect' && g.w1) {
      const x0 = Math.min(g.w0.x, g.w1.x) / B, x1 = Math.max(g.w0.x, g.w1.x) / B, y0 = Math.min(g.w0.y, g.w1.y) / B, y1 = Math.max(g.w0.y, g.w1.y) / B;
      if (!e.shiftKey) this.selection.clear();
      for (const o of this.objs) if (o.x + 0.5 >= x0 && o.x + 0.5 <= x1 && o.y + 0.5 >= y0 && o.y + 0.5 <= y1) this.selection.add(o);
      this.updateEditBar();
    }
  }
  tap(w, shift) {
    const cx = Math.floor(w.x / B), cy = Math.floor(w.y / B);
    if (this.mode === 'build') {
      if (cy < -1) return;
      this.snapshot();
      if (this.place(cx, cy)) { music.sfx('place'); this.changed(); } else { this.undo.pop(); this.updateUndoUi(); }
    } else if (this.mode === 'delete') {
      const hit = this.hitAt(w.x, w.y);
      if (hit.length) { this.snapshot(); this.remove(hit[0]); music.sfx('delete'); this.changed(); }
    } else {
      const hit = this.hitAt(w.x, w.y);
      if (!shift && !this.swipe) this.selection.clear();
      if (hit.length) {
        // tapping again cycles through stacked objects
        const o = hit.find(h => !this.selection.has(h)) || hit[0];
        if (this.selection.has(o) && (shift || this.swipe)) this.selection.delete(o); else this.selection.add(o);
        music.sfx('click');
      }
      this.updateEditBar();
    }
  }
  swipeAt(w) {
    const cx = Math.floor(w.x / B), cy = Math.floor(w.y / B);
    const k = cx + ',' + cy;
    if (this.gesture.cells.has(k)) return;
    this.gesture.cells.add(k);
    if (this.mode === 'build') { if (cy >= -1 && this.place(cx, cy)) { this.rebuild(); music.sfx('place'); } }
    else if (this.mode === 'delete') { const hit = this.hitAt(w.x, w.y); if (hit.length) { this.remove(hit[0]); this.rebuild(); } }
  }
  onWheel(e) {
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) this.zoom(e.deltaY > 0 ? 1.1 : 0.9, e.clientX, e.clientY);
    else { const s = this.scale() / this.r.dpr; this.camX += (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) / s; if (e.shiftKey) this.camY -= e.deltaY / s; this.clampCam(); }
  }
  onKey(e) {
    if (!this.active || $('modal').classList.contains('show')) return;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT')) return;
    const k = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey;
    if (ctrl && k === 'z') { e.preventDefault(); e.shiftKey ? this.doRedo() : this.doUndo(); }
    else if (ctrl && k === 'y') { e.preventDefault(); this.doRedo(); }
    else if (ctrl && k === 'd') { e.preventDefault(); this.duplicate(); }
    else if (ctrl && k === 'a') { e.preventDefault(); this.setMode('edit'); this.objs.forEach(o => this.selection.add(o)); this.updateEditBar(); }
    else if (k === '1') this.setMode('build');
    else if (k === '2') this.setMode('edit');
    else if (k === '3') this.setMode('delete');
    else if (k === 'delete' || k === 'backspace') this.deleteSel();
    else if (k === 'r') this.rotateSel(e.shiftKey ? -1 : 1);
    else if (k === 'arrowleft') { e.preventDefault(); if (this.selection.size) this.moveSel(-1, 0); else this.camX -= 60; }
    else if (k === 'arrowright') { e.preventDefault(); if (this.selection.size) this.moveSel(1, 0); else this.camX += 60; }
    else if (k === 'arrowup') { e.preventDefault(); if (this.selection.size) this.moveSel(0, 1); else this.camY += 60; }
    else if (k === 'arrowdown') { e.preventDefault(); if (this.selection.size) this.moveSel(0, -1); else this.camY -= 60; }
    else if (k === 'escape') { this.selection.clear(); this.updateEditBar(); }
  }

  // ---------- edit actions
  rotateSel(dir) {
    if (!this.selection.size) return;
    this.snapshot();
    const sel = [...this.selection];
    if (sel.length === 1) { const o = sel[0]; if (DEF[o.t].rot) o.r = ((o.r || 0) + dir + 4) & 3; }
    else {
      // rotate the group around its center
      const cx = sel.reduce((a, o) => a + o.x, 0) / sel.length, cy = sel.reduce((a, o) => a + o.y, 0) / sel.length;
      const px = Math.round(cx * 2) / 2, py = Math.round(cy * 2) / 2;
      for (const o of sel) {
        const dx = o.x - px, dy = o.y - py;
        o.x = px + (dir > 0 ? dy : -dy); o.y = py + (dir > 0 ? -dx : dx);
        if (DEF[o.t].rot) o.r = ((o.r || 0) + dir + 4) & 3;
      }
    }
    this.changed();
  }
  moveSel(dx, dy) {
    if (!this.selection.size) return;
    this.snapshot();
    const k = this.half ? 0.5 : 1;
    for (const o of this.selection) { o.x += dx * k; o.y += dy * k; }
    this.changed();
  }
  duplicate() {
    if (!this.selection.size) return;
    if (this.objs.length + this.selection.size > MAX_OBJ) { this.app.toast('Too many objects.'); return; }
    this.snapshot();
    const sel = [...this.selection];
    const minX = Math.min(...sel.map(o => o.x)), maxX = Math.max(...sel.map(o => o.x));
    const w = Math.floor(maxX - minX) + 1;
    this.selection.clear();
    for (const o of sel) { const c = { ...o, x: o.x + w }; this.objs.push(c); this.selection.add(c); }
    this.camX += w * B * 0.5;
    this.changed();
  }
  deleteSel() {
    if (!this.selection.size) return;
    this.snapshot();
    const del = this.selection;
    this.objs = this.objs.filter(o => !del.has(o));
    this.selection = new Set();
    music.sfx('delete');
    this.changed();
  }

  // ---------- modals
  openTrigger() {
    const o = [...this.selection][0]; if (!o) return;
    const d = DEF[o.t];
    this.app.modal(`<h3>${esc(d.name)}</h3>
      <p class="muted">Changes the ${d.ch === 'bg' ? 'sky' : d.ch === 'gr' ? 'ground' : 'line and outline'} color when the player passes it.</p>
      <div class="swatches">${COLOR_PRESETS.map(c => `<button class="sw" data-c="${c}" style="background:${c}"></button>`).join('')}</div>
      <label class="row">Color <input type="color" id="trC" value="${o.c || '#ffffff'}"></label>
      <label class="row">Fade time <input type="range" id="trD" min="0" max="3" step="0.1" value="${o.d ?? 0.5}"><b id="trDv">${o.d ?? 0.5}s</b></label>
      <div class="btns"><button class="btn" id="trOk">Done</button></div>`, m => {
      m.querySelectorAll('.sw').forEach(b => b.onclick = () => { m.querySelector('#trC').value = b.dataset.c; });
      m.querySelector('#trD').oninput = e => { m.querySelector('#trDv').textContent = e.target.value + 's'; };
      m.querySelector('#trOk').onclick = () => {
        this.snapshot();
        o.c = m.querySelector('#trC').value; o.d = +m.querySelector('#trD').value; this.lastColor = o.c;
        this.app.closeModal(); this.changed();
      };
    });
  }

  openSettings() {
    const L = this.lvl, d = parseLevel(L.data);
    const sw = (id, val) => `<div class="colrow"><input type="color" id="${id}" value="${val}"><div class="swatches small">${COLOR_PRESETS.map(c => `<button class="sw" data-for="${id}" data-c="${c}" style="background:${c}"></button>`).join('')}</div></div>`;
    this.app.modal(`<h3>Level Settings</h3>
      <label class="col">Name <input id="lsName" maxlength="24" value="${esc(L.name)}"></label>
      <label class="col">Description <input id="lsDesc" maxlength="150" value="${esc(L.desc || '')}" placeholder="Tell players about your level"></label>
      <label class="col">Song <span class="songrow"><select id="lsSong">${SONGS.map((s, i) => `<option value="${i}" ${i === d.song ? 'selected' : ''}>${esc(s.name)} · ${s.bpm} BPM</option>`).join('')}</select><button class="btn small" id="lsHear">▶</button></span></label>
      <div class="grid2">
        <label class="col">Start as <select id="lsMode">${MODE_NAMES.map((n, i) => `<option value="${i}" ${i === d.mode ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        <label class="col">Start speed <select id="lsSpeed">${SPEED_NAMES.map((n, i) => `<option value="${i}" ${i === d.speed ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      </div>
      <label class="row"><input type="checkbox" id="lsMini" ${d.mini ? 'checked' : ''}> Start mini</label>
      <label class="row"><input type="checkbox" id="lsGrav" ${d.grav === -1 ? 'checked' : ''}> Start upside down</label>
      <label class="col">Sky color ${sw('lsBg', d.bg)}</label>
      <label class="col">Ground color ${sw('lsGr', d.gr)}</label>
      <label class="col">Line color ${sw('lsLn', d.ln)}</label>
      <div class="btns"><button class="btn ghost" id="lsCancel">Cancel</button><button class="btn" id="lsOk">Save</button></div>`, m => {
      let hearing = false;
      m.querySelector('#lsHear').onclick = () => {
        hearing = !hearing;
        if (hearing) { music.play(SONGS[+m.querySelector('#lsSong').value], 30); m.querySelector('#lsHear').textContent = '■'; }
        else { music.stop(); m.querySelector('#lsHear').textContent = '▶'; }
      };
      m.querySelector('#lsSong').onchange = () => { if (hearing) music.play(SONGS[+m.querySelector('#lsSong').value], 30); };
      m.querySelectorAll('.sw').forEach(b => b.onclick = e => { e.preventDefault(); m.querySelector('#' + b.dataset.for).value = b.dataset.c; });
      m.querySelector('#lsCancel').onclick = () => { music.stop(); this.app.closeModal(); };
      m.querySelector('#lsOk').onclick = () => {
        music.stop();
        const name = m.querySelector('#lsName').value.trim() || 'My Level';
        L.name = name; L.desc = m.querySelector('#lsDesc').value.trim();
        const nd = parseLevel(L.data);
        Object.assign(nd, {
          name, song: +m.querySelector('#lsSong').value, mode: +m.querySelector('#lsMode').value, speed: +m.querySelector('#lsSpeed').value,
          mini: m.querySelector('#lsMini').checked ? 1 : 0, grav: m.querySelector('#lsGrav').checked ? -1 : 1,
          bg: m.querySelector('#lsBg').value, gr: m.querySelector('#lsGr').value, ln: m.querySelector('#lsLn').value,
        });
        nd.objs = this.objs;
        L.data = encodeLevel(nd);
        $('edName').textContent = L.name;
        this.app.closeModal();
        this.changed();
      };
    });
  }

  // ---------- playtest
  startPos() {
    const st = this.objs.find(o => o.t === T.START);
    if (!st) return null;
    // work out mode/speed/size/gravity from the portals before the start
    const base = parseLevel(this.lvl.data);
    const s = { x: st.x, y: st.y, mode: base.mode, speed: base.speed, mini: base.mini, grav: base.grav, cy: null };
    const before = this.objs.filter(o => DEF[o.t].kind === 'portal' && o.x < st.x).sort((a, b) => a.x - b.x);
    for (const o of before) {
      const e = DEF[o.t].eff;
      if (e.mode !== undefined) { s.mode = e.mode; s.cy = (o.y + 0.5) * B; }
      if (e.speed !== undefined) s.speed = e.speed;
      if (e.mini !== undefined) s.mini = e.mini;
      if (e.grav !== undefined) s.grav = e.grav;
    }
    if (!CORRIDOR[s.mode]) s.cy = null;
    return s;
  }

  playtest() {
    this.commit(true);
    this.hide();
    const level = parseLevel(this.levelData());
    if (!level.objs.some(o => DEF[o.t].kind !== 'trigger' && DEF[o.t].kind !== 'start')) { this.app.toast('Add some objects first!'); this.open(this.lvl, this.onClose); return; }
    this.app.playLevel({
      level, title: this.lvl.name, fromEditor: true, start: this.startPos(),
      onExit: () => { this.app.showScene('editor'); this.open(this.lvl, this.onClose); },
    });
  }

  // ---------- drawing
  update(now, dt) {
    if (!this.active) return;
    const r = this.r;
    const s = r.H / this.viewH;
    r.parts.update(dt);
    r.frame({
      camX: this.camX, camY: this.camY, viewH: this.viewH, editor: true, dt, time: now / 1000, pulse: 0,
      editorOverlay: (ctx, X, Y, s2, W, H) => this.overlay(ctx, X, Y, s2, W, H),
    });
  }

  overlay(ctx, X, Y, s, W, H) {
    const camX = this.camX, camY = this.camY, viewW = W / s;
    // grid
    ctx.lineWidth = 1;
    const x0 = Math.floor(camX / B), x1 = Math.ceil((camX + viewW) / B), y0 = Math.floor(camY / B), y1 = Math.ceil((camY + this.viewH) / B);
    if (s > 0.6) {
      ctx.strokeStyle = 'rgba(255,255,255,0.07)'; ctx.beginPath();
      for (let x = x0; x <= x1; x++) { ctx.moveTo(X(x * B), 0); ctx.lineTo(X(x * B), H); }
      for (let y = Math.max(0, y0); y <= y1; y++) { ctx.moveTo(0, Y(y * B)); ctx.lineTo(W, Y(y * B)); }
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.beginPath();
    for (let x = Math.ceil(x0 / 10) * 10; x <= x1; x += 10) { ctx.moveTo(X(x * B), 0); ctx.lineTo(X(x * B), Y(0)); }
    ctx.stroke();
    // start line and end line
    ctx.setLineDash([8, 6]);
    ctx.strokeStyle = '#4dff7a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(X(0), 0); ctx.lineTo(X(0), Y(0)); ctx.stroke();
    const endX = levelEndX(this.objs);
    ctx.strokeStyle = '#ffd93b'; ctx.beginPath(); ctx.moveTo(X(endX), 0); ctx.lineTo(X(endX), Y(0)); ctx.stroke();
    // corridor guides after portals
    const portals = this.objs.filter(o => DEF[o.t].kind === 'portal' && DEF[o.t].eff.mode !== undefined).sort((a, b) => a.x - b.x);
    const base = parseLevel(this.lvl.data);
    const segs = [];
    if (CORRIDOR[base.mode]) segs.push({ x: 0, mode: base.mode, cy: 15 });
    portals.forEach(o => segs.push({ x: o.x * B + B / 2, mode: DEF[o.t].eff.mode, cy: (o.y + 0.5) * B }));
    ctx.lineWidth = 2;
    for (let i = 0; i < segs.length; i++) {
      const sg = segs[i], h = CORRIDOR[sg.mode]; if (!h) continue;
      const nx = i + 1 < segs.length ? segs[i + 1].x : endX;
      const f = Math.max(0, Math.round(sg.cy / B - h / 2)) * B, c = f + h * B;
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath(); ctx.moveTo(X(sg.x), Y(f)); ctx.lineTo(X(nx), Y(f)); ctx.moveTo(X(sg.x), Y(c)); ctx.lineTo(X(nx), Y(c)); ctx.stroke();
    }
    ctx.setLineDash([]);
    // selection
    if (this.selection.size) {
      ctx.strokeStyle = '#4dff7a'; ctx.lineWidth = 2; ctx.fillStyle = 'rgba(77,255,122,0.15)';
      for (const o of this.selection) {
        const d = DEF[o.t], hw = (d.w || 1) / 2 * B, hh = (d.h || 1) / 2 * B, cx = (o.x + 0.5) * B, cy = (o.y + 0.5) * B;
        ctx.fillRect(X(cx - hw), Y(cy + hh), hw * 2 * s, hh * 2 * s);
        ctx.strokeRect(X(cx - hw), Y(cy + hh), hw * 2 * s, hh * 2 * s);
      }
    }
    // drag box
    const g = this.gesture;
    if (g && g.kind === 'rect' && g.w1) {
      ctx.strokeStyle = '#fff'; ctx.setLineDash([5, 4]); ctx.lineWidth = 1.5;
      ctx.strokeRect(X(Math.min(g.w0.x, g.w1.x)), Y(Math.max(g.w0.y, g.w1.y)), Math.abs(g.w1.x - g.w0.x) * s, Math.abs(g.w1.y - g.w0.y) * s);
      ctx.setLineDash([]);
    }
    // hover cell (mouse)
    if (this.hover && this.mode === 'build' && !this.pts.size) {
      const cx = Math.floor(this.hover.x / B), cy = Math.floor(this.hover.y / B);
      if (cy >= -1) { ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1.5; ctx.strokeRect(X(cx * B), Y((cy + 1) * B), B * s, B * s); }
    }
  }
}
