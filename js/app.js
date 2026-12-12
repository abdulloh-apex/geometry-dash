// Crown Dash — app shell: screens, menus, online browsing, my levels.
import { Renderer, hexToRgb } from './render.js';
import { Game } from './game.js';
import { Editor } from './editor.js';
import { music, SONGS, MENU_SONG } from './audio.js';
import { S, save, prog, myLevels, newLevel, getLevel, deleteLevel, saveLevels, hashLevel } from './store.js';
import * as On from './online.js';
import { iconCanvas, drawPlayer, COLORS, DESIGNS } from './icons.js';
import { DIFFS, LENGTHS, lengthOf, MODE_NAMES, T, DEF } from './objects.js';
import { parseLevel, levelSeconds } from './engine.js';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const VB = '<svg class="vb" viewBox="0 0 24 24" aria-label="Verified"><path d="M12 1l2.6 2.2 3.4-.3.9 3.3 3 1.7-1.2 3.2 1.2 3.2-3 1.7-.9 3.3-3.4-.3L12 23l-2.6-2.2-3.4.3-.9-3.3-3-1.7 1.2-3.2L2.1 9.7l3-1.7.9-3.3 3.4.3z" fill="#1d9bf0"/><path d="M7.5 12.5l3 3 6-6.5" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const fmt = n => n >= 10000 ? (n / 1000).toFixed(0) + 'k' : n >= 1000 ? (n / 1000).toFixed(1) + 'k' : String(n | 0);

// ---------- difficulty badges (simple faces)
const DCOL = ['#8a8a9a', '#3aa6ff', '#46e06a', '#ffb13b', '#ff4d5e', '#ff5fd2', '#a3122a'];
export function face(d) {
  const c = DCOL[d] || DCOL[0];
  const eyes = {
    0: '<rect x="20" y="27" width="7" height="7" rx="2"/><rect x="37" y="27" width="7" height="7" rx="2"/><rect x="22" y="40" width="20" height="4" rx="2"/>',
    1: '<circle cx="24" cy="29" r="4"/><circle cx="40" cy="29" r="4"/><path d="M21 38q11 10 22 0" stroke="#000" stroke-width="4" fill="none" stroke-linecap="round"/>',
    2: '<circle cx="24" cy="29" r="4"/><circle cx="40" cy="29" r="4"/><path d="M22 40q10 5 20 0" stroke="#000" stroke-width="4" fill="none" stroke-linecap="round"/>',
    3: '<path d="M18 25l10 4M46 25l-10 4" stroke="#000" stroke-width="4" stroke-linecap="round"/><circle cx="24" cy="31" r="3.5"/><circle cx="40" cy="31" r="3.5"/><rect x="23" y="40" width="18" height="4" rx="2"/>',
    4: '<path d="M17 24l11 6M47 24l-11 6" stroke="#000" stroke-width="4.5" stroke-linecap="round"/><circle cx="24" cy="32" r="3.5"/><circle cx="40" cy="32" r="3.5"/><path d="M22 45q10-6 20 0" stroke="#000" stroke-width="4" fill="none" stroke-linecap="round"/>',
    5: '<path d="M16 23l12 7M48 23l-12 7" stroke="#000" stroke-width="5" stroke-linecap="round"/><circle cx="24" cy="32" r="4" fill="#fff"/><circle cx="40" cy="32" r="4" fill="#fff"/><path d="M21 44h22l-4 4h-14z"/>',
    6: '<path d="M16 23l12 7M48 23l-12 7" stroke="#000" stroke-width="5" stroke-linecap="round"/><circle cx="24" cy="32" r="4" fill="#ffd93b"/><circle cx="40" cy="32" r="4" fill="#ffd93b"/><path d="M20 42h24l-3 6-3-3-3 3-3-3-3 3-3-3-3 3z" fill="#fff"/>',
  }[d] || '';
  const horns = d === 6 ? '<path d="M10 16L6 2l14 8zM54 16l4-14-14 8z" fill="#ffd93b" stroke="#000" stroke-width="2.5" stroke-linejoin="round"/>' : '';
  const ring = d >= 5 ? `<rect x="4" y="8" width="56" height="52" rx="14" fill="none" stroke="#ffd93b" stroke-width="3"/>` : '';
  return `<svg class="face" viewBox="0 0 64 64">${horns}<rect x="8" y="12" width="48" height="46" rx="12" fill="${c}" stroke="#000" stroke-width="3.5"/>${ring}<g fill="#000">${eyes}</g></svg>`;
}

class App {
  constructor() {
    this.cv = $('cv');
    this.renderer = new Renderer(this.cv);
    this.renderer.lowDetail = S.lowDetail;
    this.game = new Game(this);
    this.editor = new Editor(this);
    this.scene = 'menu';
    this.stack = [];
    this.official = [];
    this.lvIndex = 0;
    this.shakeT = 0; this.shakeAmp = 0;
    this.menuBg = new MenuBg(this);
    music.setVolume(S.music, S.sfx);
    window.addEventListener('resize', () => this.onResize());
    document.addEventListener('pointerdown', () => this.unlockAudio(), { capture: true });
    document.addEventListener('keydown', () => this.unlockAudio(), { capture: true });
    document.querySelectorAll('[data-back]').forEach(b => b.onclick = () => { music.sfx('back'); this.back(); });
    this.cv.addEventListener('contextmenu', e => e.preventDefault());
    this.bind();
    this.last = performance.now();
    requestAnimationFrame(t => this.loop(t));
  }

  unlockAudio() {
    if (this.audioOn) return;
    this.audioOn = true;
    music.init();
    if (this.scene === 'menu' && !music.song) music.play(MENU_SONG, 0);
  }

  onResize() {
    this.renderer.resize();
    if (this.scene === 'game' || this.scene === 'editor') this.checkRotate();
  }

  loop(now) {
    const dt = Math.max(0, Math.min(0.05, (now - this.last) / 1000));
    this.last = now;
    if (this.scene === 'game') this.game.update(now, dt);
    else if (this.scene === 'editor') this.editor.update(now, dt);
    else this.menuBg.update(now, dt);
    requestAnimationFrame(t => this.loop(t));
  }

  // ---------- helpers
  toast(msg, ms = 1800, cls = '') {
    const t = $('toast');
    t.textContent = msg; t.className = 'show ' + cls;
    clearTimeout(this.toastT); this.toastT = setTimeout(() => { t.className = cls; }, ms);
  }
  modal(html, setup) {
    $('modalBody').innerHTML = html;
    $('modal').classList.add('show');
    if (setup) setup($('modalBody'));
  }
  closeModal() { $('modal').classList.remove('show'); $('modalBody').innerHTML = ''; }
  shake(a) { this.shakeAmp = a; this.shakeT = a; }
  updateShake(dt) { this.shakeT = Math.max(0, this.shakeT - dt); }
  shakeOff() { if (this.shakeT <= 0) return [0, 0]; const k = this.shakeT / Math.max(0.01, this.shakeAmp) * 6; return [(Math.random() - 0.5) * k, (Math.random() - 0.5) * k]; }
  fps(dt) {
    this.fpsN = (this.fpsN || 0) + 1; this.fpsT = (this.fpsT || 0) + dt;
    if (this.fpsT > 0.5) { $('fps').textContent = Math.round(this.fpsN / this.fpsT) + ' FPS'; $('fps').classList.remove('hidden'); this.fpsN = 0; this.fpsT = 0; }
  }
  checkRotate() {
    const portrait = innerHeight > innerWidth * 1.1 && matchMedia('(pointer: coarse)').matches;
    $('rotate').classList.toggle('hidden', !portrait || this.rotDismissed);
  }

  // ---------- screens
  show(id, push = true) {
    document.querySelectorAll('.screen').forEach(s => s.classList.add('hidden'));
    if (push && this.cur && this.cur !== id) this.stack.push(this.cur);
    this.cur = id;
    if (id) $(id).classList.remove('hidden');
    const enter = this['enter_' + id.replace('scr-', '')];
    if (enter) enter.call(this);
  }
  back() {
    const prev = this.stack.pop() || 'scr-menu';
    this.show(prev, false);
  }
  showScene(s) {
    this.scene = s;
    if (s === 'menu') {
      document.querySelectorAll('.screen').forEach(x => x.classList.add('hidden'));
      if (this.cur) $(this.cur).classList.remove('hidden');
      this.menuBg.enter();
      $('rotate').classList.add('hidden');
    } else {
      document.querySelectorAll('.screen').forEach(x => x.classList.add('hidden'));
      this.checkRotate();
    }
  }

  bind() {
    // name
    $('nameGo').onclick = () => this.submitName();
    $('nameIn').onkeydown = e => { if (e.key === 'Enter') this.submitName(); };
    $('nameSkip').onclick = () => { this.offline = true; this.show('scr-menu', false); };
    // menu
    $('mPlay').onclick = () => { music.sfx('click'); this.show('scr-levels'); };
    $('mCreate').onclick = () => { music.sfx('click'); this.show('scr-create'); };
    $('mOnline').onclick = () => { music.sfx('click'); this.show('scr-online'); };
    $('mIcons').onclick = () => { music.sfx('click'); this.show('scr-icons'); };
    $('mSettings').onclick = () => { music.sfx('click'); this.show('scr-settings'); };
    $('meChip').onclick = () => { music.sfx('click'); this.show('scr-settings'); };
    // levels
    $('lvPrev').onclick = () => { this.lvIndex = (this.lvIndex + this.official.length - 1) % this.official.length; music.sfx('click'); this.renderLevelCard(); };
    $('lvNext').onclick = () => { this.lvIndex = (this.lvIndex + 1) % this.official.length; music.sfx('click'); this.renderLevelCard(); };
    let sx = null;
    $('lvCard').addEventListener('pointerdown', e => { sx = e.clientX; });
    $('lvCard').addEventListener('pointerup', e => { if (sx != null && Math.abs(e.clientX - sx) > 50) { (e.clientX < sx ? $('lvNext') : $('lvPrev')).click(); this.swiped = true; } sx = null; });
    window.addEventListener('keydown', e => {
      if (this.cur === 'scr-levels' && this.scene === 'menu') {
        if (e.key === 'ArrowLeft') $('lvPrev').click();
        if (e.key === 'ArrowRight') $('lvNext').click();
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.playOfficial(false); }
      }
      if (e.key === 'Escape' && this.scene === 'menu' && !$('modal').classList.contains('show') && this.cur !== 'scr-menu' && this.cur !== 'scr-name') this.back();
      if (e.key === 'Escape' && $('modal').classList.contains('show')) this.closeModal();
    });
    // create
    $('crNew').onclick = () => this.newLevelDialog();
    // online
    $('onForm').onsubmit = e => { e.preventDefault(); this.onQuery = $('onQ').value.trim(); if (this.onQuery && this.onSort === 'mine') this.onSort = 'recent'; this.syncTabs(); this.loadOnline(true); $('onQ').blur(); };
    $('onTabs').onclick = e => { const b = e.target.closest('button'); if (!b) return; this.onSort = b.dataset.s; if (this.onSort !== 'mine') { /* keep query */ } else { $('onQ').value = ''; this.onQuery = ''; } this.syncTabs(); this.loadOnline(true); };
    $('onDiff').innerHTML = `<button data-d="0" class="on">All</button>` + [1, 2, 3, 4, 5, 6].map(d => `<button data-d="${d}">${face(d)}${DIFFS[d]}</button>`).join('');
    $('onDiff').onclick = e => { const b = e.target.closest('button'); if (!b) return; this.onDiffSel = +b.dataset.d; [...$('onDiff').children].forEach(c => c.classList.toggle('on', c === b)); this.loadOnline(true); };
    $('onMore').onclick = () => this.loadOnline(false);
    // settings
    $('sMusic').oninput = e => { S.music = +e.target.value; music.setVolume(S.music, S.sfx); save(); };
    $('sSfx').oninput = e => { S.sfx = +e.target.value; music.setVolume(S.music, S.sfx); save(); };
    $('sPct').onchange = e => { S.showPercent = e.target.checked; save(); };
    $('sAuto').onchange = e => { S.autoCheck = e.target.checked; save(); };
    $('sLow').onchange = e => { S.lowDetail = e.target.checked; this.renderer.lowDetail = S.lowDetail; save(); };
    $('sFps').onchange = e => { S.showFps = e.target.checked; $('fps').classList.toggle('hidden', !S.showFps); save(); };
    $('sRename').onclick = () => this.renameDialog();
    $('rotOk').onclick = () => { this.rotDismissed = true; $('rotate').classList.add('hidden'); };
    $('modal').addEventListener('pointerdown', e => { if (e.target === $('modal')) this.closeModal(); });
    On.net.onChange(() => this.updateMe());
  }

  // ---------- boot
  async boot() {
    try {
      const r = await fetch('data/official.json');
      this.official = await r.json();
    } catch (e) { this.official = []; }
    $('boot').classList.add('gone');
    setTimeout(() => $('boot').remove(), 400);
    this.menuBg.enter();
    const params = new URLSearchParams(location.search);
    const lid = parseInt(params.get('level'), 10);
    if (!On.hasName()) { this.show('scr-name', false); setTimeout(() => $('nameIn').focus(), 100); this.afterName = lid ? () => this.openInfo(lid) : null; }
    else {
      this.show('scr-menu', false);
      if (lid) this.openInfo(lid);
      On.syncMe();
    }
    this.updateMe();
  }

  async submitName() {
    const v = $('nameIn').value;
    $('nameErr').textContent = '';
    const err = On.nameError(v);
    if (err) { $('nameErr').textContent = On.NAME_MSG[err]; return; }
    $('nameGo').disabled = true; $('nameGo').textContent = 'Saving...';
    const r = await On.setName(v);
    $('nameGo').disabled = false; $('nameGo').textContent = "Let's Go!";
    if (!r.ok) {
      $('nameErr').textContent = On.NAME_MSG[r.error] || On.NAME_MSG.auth;
      if (r.error === 'net') $('nameSkip').classList.remove('hidden');
      return;
    }
    music.sfx('star');
    this.toast('Welcome, ' + r.name + '!');
    this.show('scr-menu', false);
    this.updateMe();
    if (this.afterName) { const f = this.afterName; this.afterName = null; f(); }
  }

  renameDialog() {
    this.modal(`<h3>Change name</h3><p class="muted">This changes your name in all of Abdulloh's games.</p>
      <label class="col"><input id="rnIn" maxlength="16" value="${esc(On.net.me ? On.net.me.name : '')}"></label><p class="err" id="rnErr"></p>
      <div class="btns"><button class="btn ghost" id="rnNo">Cancel</button><button class="btn" id="rnOk">Save</button></div>`, m => {
      m.querySelector('#rnNo').onclick = () => this.closeModal();
      const go = async () => {
        const v = m.querySelector('#rnIn').value; const e = On.nameError(v);
        if (e) { m.querySelector('#rnErr').textContent = On.NAME_MSG[e]; return; }
        m.querySelector('#rnOk').disabled = true;
        const r = await On.setName(v);
        m.querySelector('#rnOk').disabled = false;
        if (!r.ok) { m.querySelector('#rnErr').textContent = On.NAME_MSG[r.error] || On.NAME_MSG.auth; return; }
        this.closeModal(); this.toast('Name saved!'); this.updateMe(); this.enter_settings && this.cur === 'scr-settings' && this.enter_settings();
      };
      m.querySelector('#rnOk').onclick = go;
      m.querySelector('#rnIn').onkeydown = e => { if (e.key === 'Enter') go(); };
      setTimeout(() => m.querySelector('#rnIn').focus(), 50);
    });
  }

  updateMe() {
    const me = On.net.me;
    $('meName').textContent = me && On.hasName() ? me.name : 'Player';
    $('meCheck').classList.toggle('hidden', !(me && me.verified));
    iconCanvas($('meIcon'), 0, S.icon.c1, S.icon.c2, S.icon.d);
    iconCanvas($('mIconPrev'), 0, S.icon.c1, S.icon.c2, S.icon.d);
    let stars = 0, coins = 0;
    for (const o of this.official) { const p = S.progress['o' + o.id]; if (p && p.done) stars += o.stars; }
    for (const k in S.progress) coins += (S.progress[k].coins || []).reduce((a, b) => a + b, 0);
    $('mStars').textContent = stars; $('mCoins').textContent = coins;
  }

  // ---------- menu screens
  enter_menu() { this.updateMe(); }

  enter_levels() { this.renderLevelCard(); }
  renderLevelCard() {
    const L = this.official[this.lvIndex];
    if (!L) { $('lvCard').innerHTML = '<p>Levels did not load. Check your internet and reload.</p>'; return; }
    const p = S.progress['o' + L.id] || { n: 0, p: 0, coins: [0, 0, 0] };
    const theme = L.data.bg;
    const card = $('lvCard');
    card.style.background = `linear-gradient(135deg, ${theme}, ${L.data.gr})`;
    card.innerHTML = `${face(L.diff)}
      <div class="ttl">${esc(L.name)}</div>
      <div class="meta"><span>${DIFFS[L.diff]}</span><span class="st"><i class="i-star"></i>${L.stars}</span><span class="coins">${[0, 1, 2].map(i => `<i class="${p.coins && p.coins[i] ? 'got' : ''}"></i>`).join('')}</span>${p.done ? '<span class="done-tag">✓ Complete</span>' : ''}</div>
      <div class="bars">
        <div class="pbar"><i style="transform:scaleX(${p.n / 100})"></i><span>Normal ${p.n}%</span></div>
        <div class="pbar p"><i style="transform:scaleX(${p.p / 100})"></i><span>Practice ${p.p}%</span></div>
      </div>
      <div class="acts"><button class="btn big" id="lvPlay">▶ Play</button><button class="btn alt" id="lvPractice">Practice</button></div>`;
    $('lvDots').innerHTML = this.official.map((_, i) => `<i class="${i === this.lvIndex ? 'on' : ''}"></i>`).join('');
    $('lvPlay').onclick = e => { e.stopPropagation(); this.playOfficial(false); };
    $('lvPractice').onclick = e => { e.stopPropagation(); this.playOfficial(true); };
    card.onclick = () => { if (this.swiped) { this.swiped = false; return; } this.playOfficial(false); };
    this.menuBg.tint = [hexToRgb(L.data.bg), hexToRgb(L.data.gr)];
  }

  playOfficial(practice) {
    const L = this.official[this.lvIndex];
    if (!L) return;
    music.sfx('click');
    const level = parseLevel(L.data);
    level.song = L.song;
    prog('o' + L.id);
    this.playLevel({
      level, key: 'o' + L.id, title: L.name, practice, official: { stars: L.stars, id: L.id },
      onExit: () => { this.showScene('menu'); this.show('scr-levels', false); this.updateMe(); },
    });
  }

  playLevel(o) {
    this.goFull();
    this.showScene('game');
    this.game.start(o);
  }

  goFull() {
    if (!matchMedia('(pointer: coarse)').matches) return;
    try {
      const el = document.documentElement;
      if (!document.fullscreenElement && el.requestFullscreen) el.requestFullscreen({ navigationUI: 'hide' }).then(() => {
        if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {});
      }).catch(() => {});
    } catch (e) {}
  }

  // ---------- icons
  enter_icons() {
    const ic = S.icon;
    const prev = $('icPrev');
    prev.innerHTML = MODE_NAMES.map(() => '<canvas></canvas>').join('');
    [...prev.children].forEach((c, i) => iconCanvas(c, i, ic.c1, ic.c2, ic.d));
    $('icDesigns').innerHTML = DESIGNS.map((n, i) => `<button title="${n}" class="${i === ic.d ? 'on' : ''}" data-i="${i}"><canvas></canvas></button>`).join('');
    [...$('icDesigns').children].forEach((b, i) => { iconCanvas(b.firstChild, 0, ic.c1, ic.c2, i); b.onclick = () => { S.icon.d = i; save(); music.sfx('click'); this.enter_icons(); this.updateMe(); }; });
    const cols = (id, key) => {
      $(id).innerHTML = COLORS.map(c => `<button style="background:${c}" class="${c === ic[key] ? 'on' : ''}" data-c="${c}"></button>`).join('');
      [...$(id).children].forEach(b => b.onclick = () => { S.icon[key] = b.dataset.c; save(); music.sfx('click'); this.enter_icons(); this.updateMe(); });
    };
    cols('icC1', 'c1'); cols('icC2', 'c2');
  }

  // ---------- settings
  enter_settings() {
    $('sMusic').value = S.music; $('sSfx').value = S.sfx;
    $('sPct').checked = S.showPercent; $('sAuto').checked = S.autoCheck; $('sLow').checked = S.lowDetail; $('sFps').checked = S.showFps;
    $('sName').textContent = On.hasName() ? On.net.me.name : '(none)';
    let stars = 0, coins = 0, done = 0;
    for (const o of this.official) { const p = S.progress['o' + o.id]; if (p && p.done) { stars += o.stars; done++; } }
    for (const k in S.progress) coins += (S.progress[k].coins || []).reduce((a, b) => a + b, 0);
    $('sStats').innerHTML = `<div><b>${stars}</b><span>Stars</span></div><div><b>${coins}</b><span>Coins</span></div><div><b>${done}/${this.official.length}</b><span>Main levels</span></div><div><b>${fmt(S.stats.attempts)}</b><span>Attempts</span></div><div><b>${fmt(S.stats.completed)}</b><span>Completed</span></div>`;
  }

  // ---------- my levels
  enter_create() {
    const list = myLevels();
    const el = $('crList');
    if (!list.length) { el.innerHTML = `<div class="empty">You have no levels yet.<br>Tap <b>+ New Level</b> to build your first one!</div>`; return; }
    el.innerHTML = list.map(l => {
      const n = (l.data.o || []).length;
      const st = l.onlineId ? `<span class="tag ${l.public ? 'pub' : 'priv'}">${l.public ? 'Public' : 'Private'} · ID ${l.onlineId}</span>` : '<span class="tag">Not uploaded</span>';
      const p = S.progress['m' + l.key];
      return `<div class="item" data-k="${l.key}">${face(l.diff || 0)}
        <div class="nm">${esc(l.name)}</div><div class="side">${st}</div>
        <div class="nums"><span>${n} objects</span>${p && p.n ? `<span>Best ${p.n}%</span>` : ''}${l.verified && l.verified === hashLevel(l.data) ? '<span class="done-tag">✓ Verified</span>' : ''}</div>
        <div class="acts"><button class="btn small" data-a="edit">Edit</button><button class="btn small alt" data-a="play">Play</button><button class="btn small gold" data-a="up">${l.onlineId ? 'Update' : 'Upload'}</button><button class="btn small ghost" data-a="more">•••</button></div>
      </div>`;
    }).join('');
    el.onclick = e => {
      const b = e.target.closest('button[data-a]'); const it = e.target.closest('.item'); if (!it) return;
      const l = getLevel(it.dataset.k); if (!l) return;
      const a = b ? b.dataset.a : 'edit';
      music.sfx('click');
      if (a === 'edit') this.openEditor(l);
      else if (a === 'play') this.playMine(l, false);
      else if (a === 'up') this.uploadDialog(l);
      else if (a === 'more') this.levelMenu(l);
    };
  }

  newLevelDialog() {
    this.modal(`<h3>New Level</h3><label class="col">Name <input id="nlName" maxlength="24" placeholder="My Level"></label>
      <div class="btns"><button class="btn ghost" id="nlNo">Cancel</button><button class="btn" id="nlOk">Create</button></div>`, m => {
      const go = () => { const name = m.querySelector('#nlName').value.trim() || 'My Level'; const l = newLevel(name); this.closeModal(); this.openEditor(l); };
      m.querySelector('#nlNo').onclick = () => this.closeModal();
      m.querySelector('#nlOk').onclick = go;
      m.querySelector('#nlName').onkeydown = e => { if (e.key === 'Enter') go(); };
      setTimeout(() => m.querySelector('#nlName').focus(), 50);
    });
  }

  openEditor(l) {
    music.stop();
    this.showScene('editor');
    this.editor.open(l, () => { this.showScene('menu'); this.show('scr-create', false); });
  }

  playMine(l, practice, verify, onWin) {
    const level = parseLevel(l.data);
    if (level.objs.length < 1) { this.toast('This level is empty. Edit it first!'); return; }
    this.playLevel({
      level, key: verify ? null : 'm' + l.key, title: l.name, practice, verify, fromEditor: !!verify,
      onWin,
      onExit: () => { this.showScene('menu'); this.show('scr-create', false); if (verify && l.verified === hashLevel(l.data)) this.uploadDialog(l); },
    });
  }

  levelMenu(l) {
    this.modal(`<h3>${esc(l.name)}</h3>
      <div class="btns" style="justify-content:stretch;display:grid;gap:10px">
        <button class="btn alt" id="lmRename">Rename</button>
        <button class="btn alt" id="lmCopy">Make a copy</button>
        <button class="btn alt" id="lmPractice">Play in practice</button>
        ${l.onlineId ? `<button class="btn alt" id="lmLink">Copy share link</button>` : ''}
        <button class="btn danger" id="lmDel">Delete level</button>
        <button class="btn ghost" id="lmClose">Close</button>
      </div>`, m => {
      m.querySelector('#lmClose').onclick = () => this.closeModal();
      m.querySelector('#lmPractice').onclick = () => { this.closeModal(); this.playMine(l, true); };
      m.querySelector('#lmRename').onclick = () => {
        const v = prompt('Level name', l.name);
        if (v && v.trim()) { l.name = v.trim().slice(0, 24); l.data.name = l.name; saveLevels(); this.closeModal(); this.enter_create(); }
      };
      m.querySelector('#lmCopy').onclick = () => {
        const c = newLevel(l.name.slice(0, 19) + ' copy'); c.data = JSON.parse(JSON.stringify(l.data)); c.data.name = c.name; c.desc = l.desc; saveLevels();
        this.closeModal(); this.enter_create(); this.toast('Copy made');
      };
      const link = m.querySelector('#lmLink');
      if (link) link.onclick = () => { this.copyLink(l.onlineId); };
      m.querySelector('#lmDel').onclick = async () => {
        if (!confirm(`Delete "${l.name}"? ${l.onlineId ? 'It will also be removed online.' : ''}`)) return;
        if (l.onlineId) { try { await On.removeLevel(l.onlineId); } catch (e) {} }
        deleteLevel(l.key); this.closeModal(); this.enter_create(); this.toast('Level deleted');
      };
    });
  }

  copyLink(id) {
    const url = location.origin + location.pathname + '?level=' + id;
    const done = () => this.toast('Link copied!');
    if (navigator.share && matchMedia('(pointer: coarse)').matches) navigator.share({ title: 'Crown Dash level', url }).catch(() => {});
    else if (navigator.clipboard) navigator.clipboard.writeText(url).then(done, () => prompt('Copy this link', url));
    else prompt('Copy this link', url);
  }

  uploadDialog(l) {
    const verified = l.verified && l.verified === hashLevel(l.data);
    const lv = parseLevel(l.data);
    const n = lv.objs.length;
    let diff = l.diff || 0, pub = l.public !== false;
    if (!On.hasName()) { this.toast('Pick a player name first'); this.renameDialog(); return; }
    this.modal(`<h3>${l.onlineId ? 'Update' : 'Upload'} "${esc(l.name)}"</h3>
      <div class="checks">
        <div class="check ${n >= 5 ? 'done' : ''}"><span class="ok">${n >= 5 ? '✓' : '1'}</span><span class="sp">Has at least 5 objects (${n})</span></div>
        <div class="check ${verified ? 'done' : ''}"><span class="ok">${verified ? '✓' : '2'}</span><span class="sp">Beat it from the start in normal mode</span>${verified ? '' : '<button class="btn small alt" id="upVerify">Verify</button>'}</div>
      </div>
      <label class="col">Description <input id="upDesc" maxlength="150" value="${esc(l.desc || '')}" placeholder="Say something about your level"></label>
      <label class="col">How hard is it?</label>
      <div class="diffpick" id="upDiff">${[1, 2, 3, 4, 5, 6].map(d => `<button data-d="${d}" class="${d === diff ? 'on' : ''}">${face(d)}${DIFFS[d]}</button>`).join('')}</div>
      <label class="col">Who can play it?</label>
      <div class="seg" id="upPub"><button data-p="1" class="${pub ? 'on' : ''}">Public</button><button data-p="0" class="${pub ? '' : 'on'}">Private</button></div>
      <p class="muted tiny" id="upPubHelp">${pub ? 'Everyone can find it in Online Levels.' : 'Hidden from search. Only people you send the link to can play it.'}</p>
      <p class="err" id="upErr"></p>
      <div class="btns">
        ${l.onlineId ? '<button class="btn danger small" id="upRemove">Remove online</button>' : ''}
        <button class="btn ghost" id="upNo">Cancel</button><button class="btn gold" id="upGo" ${verified && n >= 5 ? '' : 'disabled'}>${l.onlineId ? 'Update' : 'Upload'}</button>
      </div>`, m => {
      m.querySelector('#upNo').onclick = () => this.closeModal();
      m.querySelector('#upDiff').onclick = e => { const b = e.target.closest('button'); if (!b) return; diff = +b.dataset.d; [...m.querySelector('#upDiff').children].forEach(c => c.classList.toggle('on', c === b)); };
      m.querySelector('#upPub').onclick = e => {
        const b = e.target.closest('button'); if (!b) return; pub = b.dataset.p === '1';
        [...m.querySelector('#upPub').children].forEach(c => c.classList.toggle('on', c === b));
        m.querySelector('#upPubHelp').textContent = pub ? 'Everyone can find it in Online Levels.' : 'Hidden from search. Only people you send the link to can play it.';
      };
      const ver = m.querySelector('#upVerify');
      if (ver) ver.onclick = () => {
        this.closeModal();
        l.desc = m.querySelector('#upDesc').value.trim();
        this.toast('Beat your level to verify it!', 2200);
        this.playMine(l, false, true, () => { l.verified = hashLevel(l.data); saveLevels(); });
      };
      const rem = m.querySelector('#upRemove');
      if (rem) rem.onclick = async () => {
        if (!confirm('Remove this level from Online Levels?')) return;
        const r = await On.removeLevel(l.onlineId).catch(() => null);
        if (r && r.ok) { l.onlineId = null; saveLevels(); this.closeModal(); this.enter_create(); this.toast('Removed from online'); }
        else m.querySelector('#upErr').textContent = 'Could not remove it. Try again.';
      };
      m.querySelector('#upGo').onclick = async () => {
        if (!diff) { m.querySelector('#upErr').textContent = 'Pick how hard your level is.'; return; }
        const btn = m.querySelector('#upGo'); btn.disabled = true; btn.textContent = 'Uploading...';
        l.desc = m.querySelector('#upDesc').value.trim(); l.diff = diff; l.public = pub;
        const coins = lv.objs.filter(o => o.t === T.COIN).length;
        const data = { ...l.data, name: l.name, desc: l.desc };
        let r = null;
        try { r = await On.upload({ onlineId: l.onlineId, name: l.name, desc: l.desc, data, song: lv.song, diff, len: lengthOf(levelSeconds(lv)), objects: n, coins, public: pub }); } catch (e) { r = { ok: false, error: 'net' }; }
        btn.disabled = false; btn.textContent = l.onlineId ? 'Update' : 'Upload';
        if (r && r.ok) {
          l.onlineId = r.id; saveLevels();
          this.closeModal(); this.enter_create();
          music.sfx('star');
          this.toast(`Uploaded! Level ID ${r.id}`, 2600);
        } else {
          const msg = { noname: 'Pick a player name first.', rude: 'Please change the name or description. Keep it friendly!', slow: 'Wait a few seconds and try again.', big: 'This level is too big to upload.', many: 'You uploaded a lot of levels already. Remove some first.', net: "Can't reach the internet right now.", auth: 'Your player was not found. Try changing your name.', notyours: 'This level belongs to someone else.', empty: 'Add more objects first.' };
          m.querySelector('#upErr').textContent = msg[r && r.error] || 'Upload did not work. Try again.';
          if (r && r.error === 'notyours') { l.onlineId = null; saveLevels(); }
        }
      };
    });
  }

  // ---------- online
  enter_online() {
    if (!this.onSort) { this.onSort = 'featured'; this.onDiffSel = 0; this.onQuery = ''; }
    this.syncTabs();
    if (!this.onLoaded) this.loadOnline(true);
  }
  syncTabs() { [...$('onTabs').children].forEach(b => b.classList.toggle('on', b.dataset.s === this.onSort)); $('onDiff').classList.toggle('hidden', this.onSort === 'mine'); }
  async loadOnline(reset) {
    const el = $('onList');
    const token = this.onToken = (this.onToken || 0) + 1;
    if (reset) { this.onPage = 0; el.innerHTML = '<div class="spinner"></div>'; $('onMore').classList.add('hidden'); }
    else { this.onPage++; $('onMore').disabled = true; }
    let r;
    try {
      if (this.onSort === 'mine') {
        if (!On.net.me) r = { rows: [] };
        else { const m = await On.myUploads(); r = { rows: (m && m.rows) || [], more: false }; }
      } else r = await On.search({ q: this.onQuery, sort: this.onSort, diff: this.onDiffSel || null, page: this.onPage });
    } catch (e) { r = null; }
    // server not reachable (or not set up yet): show the starter levels that ship with the game
    if ((!r || !Array.isArray(r.rows)) && this.onSort !== 'mine') r = await this.localSearch();
    if (token !== this.onToken) return;
    $('onMore').disabled = false;
    if (!r || !Array.isArray(r.rows)) {
      el.innerHTML = `<div class="empty">Can't load levels right now.<br>Check your internet and try again.</div>`;
      return;
    }
    this.onLoaded = true;
    const html = r.rows.map(c => this.cardHtml(c)).join('');
    if (reset) el.innerHTML = html || `<div class="empty">${this.onSort === 'mine' ? 'You have not uploaded any levels yet.' : 'No levels found.'}</div>`;
    else el.insertAdjacentHTML('beforeend', html);
    $('onMore').classList.toggle('hidden', !r.more);
    el.onclick = e => { const it = e.target.closest('.item'); if (it) { music.sfx('click'); this.openInfo(+it.dataset.id); } };
  }
  cardHtml(c) {
    const tags = [c.featured ? '<span class="tag feat">★ Featured</span>' : '', c.public === false ? '<span class="tag priv">Private</span>' : ''].join('');
    const p = S.progress['n' + c.id];
    return `<div class="item" data-id="${c.id}">${face(c.diff)}
      <div class="nm">${esc(c.name)}</div><div class="side">${tags}</div>
      <div class="by">by <b>${esc(c.author)}</b>${c.verified ? VB : ''}</div>
      <div class="nums"><span>${DIFFS[c.diff]}</span><span>${LENGTHS[c.len] || ''}</span><span>▶ ${fmt(c.plays)}</span><span>♥ ${fmt(c.likes)}</span>${c.coins ? `<span class="coins">${Array.from({ length: c.coins }, (_, i) => `<i class="${p && p.coins && p.coins[i] ? 'got' : ''}"></i>`).join('')}</span>` : ''}${p && p.done ? '<span class="done-tag">✓</span>' : p && p.n ? `<span>${p.n}%</span>` : ''}</div>
    </div>`;
  }

  async openInfo(id) {
    this.show('scr-info');
    const body = $('infoBody');
    body.innerHTML = '<div class="spinner"></div>';
    let r;
    try { r = await On.getLevel(id); } catch (e) { r = null; }
    if (!r || (!r.ok && r.error !== 'missing')) r = await this.localGet(id) || r;
    if (!r || !r.ok) { body.innerHTML = `<div class="empty">${r && r.error === 'missing' ? 'This level does not exist anymore.' : "Can't load this level right now."}</div>`; return; }
    const c = r.level;
    let data;
    try { data = JSON.parse(r.data); } catch (e) { body.innerHTML = '<div class="empty">This level is broken.</div>'; return; }
    const lv = parseLevel(data);
    lv.song = c.song;
    const p = prog('n' + c.id);
    const secs = levelSeconds(lv);
    const song = SONGS[c.song % SONGS.length];
    body.innerHTML = `<div class="panel head">${face(c.diff)}
        <h1>${esc(c.name)}</h1>
        <div class="by">by <b>${esc(c.author)}</b>${c.verified ? VB : ''}<span class="muted">· ID ${c.id}</span></div>
        <div class="muted">${DIFFS[c.diff]}${c.featured ? ' · ★ Featured' : ''}${c.public ? '' : ' · Private'}</div>
        ${c.desc ? `<p class="desc">${esc(c.desc)}</p>` : ''}
      </div>
      <div class="acts">
        <button class="btn big" id="infPlay">▶ Play</button>
        <button class="btn alt" id="infPractice">Practice</button>
        <button class="btn ghost like ${r.liked ? 'on' : ''}" id="infLike">♥ ${r.liked ? 'Liked' : 'Like'}</button>
        <button class="btn ghost" id="infShare">Share</button>
      </div>
      <div class="grid">
        <div><b>${fmt(c.plays)}</b><span>Plays</span></div><div><b id="infLikes">${fmt(c.likes)}</b><span>Likes</span></div>
        <div><b>${LENGTHS[c.len]}</b><span>${Math.round(secs)} seconds</span></div><div><b>${esc(song.name)}</b><span>Song</span></div>
        <div><b>${fmt(c.objects)}</b><span>Objects</span></div><div><b>${p.done ? '✓' : p.n + '%'}</b><span>Your best</span></div>
      </div>
      <div class="pbar"><i style="transform:scaleX(${p.n / 100})"></i><span>Normal ${p.n}%</span></div>
      <div class="pbar p" style="margin:6px 0 24px"><i style="transform:scaleX(${p.p / 100})"></i><span>Practice ${p.p}%</span></div>`;
    const play = practice => {
      music.sfx('click');
      this.playLevel({
        level: lv, key: 'n' + c.id, title: c.name, practice,
        online: r.offline ? null : (pc, done) => On.played(c.id, pc, done),
        onExit: () => { this.showScene('menu'); this.openInfoAgain(c.id); },
      });
    };
    $('infPlay').onclick = () => play(false);
    $('infPractice').onclick = () => play(true);
    $('infShare').onclick = () => this.copyLink(c.id);
    $('infLike').onclick = async () => {
      if (!On.net.me) { this.toast('Pick a player name first'); return; }
      if (r.offline) { this.toast('Likes need the internet'); return; }
      const b = $('infLike'); b.disabled = true;
      const x = await On.like(c.id).catch(() => null);
      b.disabled = false;
      if (x && x.ok) { b.classList.toggle('on', x.liked); b.textContent = x.liked ? '♥ Liked' : '♥ Like'; $('infLikes').textContent = fmt(x.likes); if (x.liked) music.sfx('coin'); }
      else this.toast("Couldn't save your like");
    };
  }
  // ---------- starter levels bundled with the game (used when the server can't be reached)
  async localLevels() {
    if (this.local) return this.local;
    try {
      const list = await (await fetch('data/community.json')).json();
      const now = Date.now();
      this.local = list.map((l, i) => ({
        card: { id: 1001 + i, name: l.name, desc: l.desc, author: l.author, author_id: null, verified: false, song: l.song, diff: l.diff,
          len: lengthOf(l.seconds), objects: l.objects, coins: (l.data.o || []).filter(o => o[0] === T.COIN).length, plays: l.plays, likes: l.likes,
          completions: l.completions, featured: l.featured, public: true, created: new Date(now - l.ageDays * 864e5).toISOString() },
        data: l.data,
      }));
    } catch (e) { this.local = []; }
    return this.local;
  }
  async localSearch() {
    const all = await this.localLevels();
    const q = (this.onQuery || '').toLowerCase();
    let rows = all.map(x => x.card).filter(c => (!q || c.name.toLowerCase().includes(q) || c.author.toLowerCase().includes(q) || String(c.id) === q) && (!this.onDiffSel || c.diff === this.onDiffSel));
    if (this.onSort === 'featured' && !q) rows = rows.filter(c => c.featured);
    const key = { liked: c => -c.likes, played: c => -c.plays }[this.onSort] || (c => -Date.parse(c.created));
    rows.sort((a, b) => key(a) - key(b));
    const per = 12, start = this.onPage * per;
    this.offlineList = true;
    return { rows: rows.slice(start, start + per), more: rows.length > start + per };
  }
  async localGet(id) {
    const all = await this.localLevels();
    const x = all.find(l => l.card.id === id);
    return x ? { ok: true, level: x.card, data: JSON.stringify(x.data), liked: false, offline: true } : null;
  }

  openInfoAgain(id) {
    // return to the info page without stacking it twice
    this.stack = this.stack.filter(s => s !== 'scr-info');
    this.cur = null;
    this.stack.push('scr-online');
    this.show('scr-info', false);
    this.openInfo(id).then(() => { if (this.stack[this.stack.length - 1] === 'scr-info') this.stack.pop(); });
  }
}

// ---------- animated menu background
class MenuBg {
  constructor(app) {
    this.app = app; this.t = 0;
    this.level = parseLevel({ o: [], bg: '#2a5bd7', gr: '#1f43b8', ln: '#ffffff' });
    this.p = { x: 0, y: 15, vy: 0, ground: true, angle: 0 };
    this.palette = [['#2a5bd7', '#1f43b8'], ['#7b2fd1', '#5a1fa8'], ['#d12f8f', '#a01d6b'], ['#e0761f', '#b85b12'], ['#1f9e4a', '#157a37'], ['#119e9e', '#0b7676']];
    this.tint = null;
  }
  enter() {
    this.app.renderer.setLevel(this.level);
    this.app.renderer.vis.cf = 0; this.app.renderer.vis.cc = 0;
    if (this.app.audioOn && (!music.song || music.song !== MENU_SONG)) music.play(MENU_SONG, 0);
  }
  update(now, dt) {
    const r = this.app.renderer;
    this.t += dt;
    const p = this.p, sp = 311.58;
    p.x += sp * dt;
    if (p.ground && Math.random() < dt * 1.3) { p.vy = 600; p.ground = false; }
    p.vy -= 2700 * dt; p.y += p.vy * dt;
    if (p.y < 15) { p.y = 15; p.vy = 0; p.ground = true; }
    if (!p.ground) p.angle += 7 * dt; else p.angle += ((Math.round(p.angle / (Math.PI / 2)) * Math.PI / 2) - p.angle) * Math.min(1, dt * 28);
    const k = (this.t / 6) % this.palette.length, i = Math.floor(k), f = k - i;
    const a = this.palette[i], b = this.palette[(i + 1) % this.palette.length];
    const mixc = (x, y) => { const A = hexToRgb(x), Bc = hexToRgb(y); return A.map((v, j) => v + (Bc[j] - v) * f); };
    let bg = mixc(a[0], b[0]), gr = mixc(a[1], b[1]);
    if (this.tint && this.app.cur === 'scr-levels') { bg = this.tint[0]; gr = this.tint[1]; }
    const vh = 340, viewW = vh * r.W / r.H;
    if (!r.lowDetail && p.ground && Math.random() < 0.5) r.parts.emit(p.x - 15, 0, -60, 30, 0.3, 3, S.icon.c1, 0);
    r.parts.update(dt);
    r.frame({
      camX: p.x - viewW * 0.25, camY: -100, viewH: vh, dt, time: now / 1000, pulse: music.pulse() * 0.6,
      colors: { bg, gr, ln: [255, 255, 255] },
      player: this.app.cur === 'scr-menu' ? { x: p.x, y: p.y, mode: 0, grav: 1, angle: p.angle, ground: p.ground, cf: 0, cc: 0 } : null,
      icon: S.icon,
    });
  }
}

const app = new App();
window.crownDash = app;
app.boot();
