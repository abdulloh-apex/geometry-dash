// Crown Dash — one play session (normal or practice).
import { Sim, DT, timeAtX } from './engine.js';
import { B, DEF, T, SPEEDS } from './objects.js';
import { music, SONGS, PRACTICE_SONG } from './audio.js';
import { S, save, prog } from './store.js';

const $ = id => document.getElementById(id);
const DTMS = DT * 1000;

export class Game {
  constructor(app) {
    this.app = app;
    this.r = app.renderer;
    this.onKeyDown = this.onKeyDown.bind(this);
    this.onKeyUp = this.onKeyUp.bind(this);
    this.onDown = this.onDown.bind(this);
    this.onUp = this.onUp.bind(this);
    this.onVis = () => { if (document.hidden && this.active && !this.paused && !this.finished) this.pause(); };
    $('hudPause').onclick = e => { e.stopPropagation(); this.pause(); };
    $('cpAdd').onpointerdown = e => { e.stopPropagation(); this.addCheckpoint(); };
    $('cpDel').onpointerdown = e => { e.stopPropagation(); this.removeCheckpoint(); };
    $('pResume').onclick = () => this.resume();
    $('pRestart').onclick = () => { this.resume(true); this.restart(true); };
    $('pPractice').onclick = () => { this.resume(true); this.setPractice(!this.practice); };
    $('pExit').onclick = () => this.exit();
    $('cReplay').onclick = () => { $('complete').classList.add('hidden'); this.restart(true); };
    $('cExit').onclick = () => this.exit();
    $('pMusic').oninput = e => { S.music = +e.target.value; music.setVolume(S.music, S.sfx); save(); };
    $('pSfx').oninput = e => { S.sfx = +e.target.value; music.setVolume(S.music, S.sfx); save(); };
  }

  /** o: { level, key, title, song, practice, verify, fromEditor, start, online, official, onExit } */
  start(o) {
    this.o = o;
    this.level = o.level;
    this.sim = new Sim(o.level, { start: o.start || null });
    this.r.setLevel(o.level);
    this.practice = !!o.practice;
    this.attempt = 1;
    this.jumps = 0;
    this.checkpoints = [];
    this.best = 0;
    this.finished = false;
    this.paused = false;
    this.active = true;
    this.deadT = 0; this.winT = 0;
    this.held = false; this.queue = [];
    this.vis = { angle: 0, phase: 0, x: 0, y: 0 };
    this.camY = -90;
    this.startX = this.sim.p.x;
    this.runStart = performance.now();
    this.maxPct = 0;
    this.coinOrder = this.level.objs.map((o2, i) => ({ o: o2, i })).filter(c => DEF[c.o.t].kind === 'coin');
    // once-index of each coin, in the order coins appear
    let ci = 0; const onceIdx = new Map();
    for (const ob of this.level.objs) { const k = DEF[ob.t].kind; if (k === 'pad' || k === 'orb' || k === 'coin' || k === 'portal') onceIdx.set(ob, ci++); }
    this.coins = this.level.objs.filter(ob => ob.t === T.COIN).sort((a, b) => a.x - b.x).map(ob => onceIdx.get(ob));
    this.pr = o.key ? prog(o.key) : null;
    $('hud').classList.remove('hidden');
    $('pause').classList.add('hidden');
    $('complete').classList.add('hidden');
    $('pctWrap').classList.toggle('hidden', !S.showPercent);
    $('pPractice').textContent = this.practice ? 'Normal Mode' : 'Practice Mode';
    $('pExit').textContent = o.fromEditor ? 'Back to Editor' : 'Exit';
    $('pTitle').textContent = o.title || this.level.name;
    this.updatePracticeUi();
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    const cv = this.r.cv;
    cv.addEventListener('pointerdown', this.onDown);
    window.addEventListener('pointerup', this.onUp);
    window.addEventListener('pointercancel', this.onUp);
    document.addEventListener('visibilitychange', this.onVis);
    this.pointers = new Set();
    this.beginAttempt(true);
  }

  stop() {
    this.active = false;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.r.cv.removeEventListener('pointerdown', this.onDown);
    window.removeEventListener('pointerup', this.onUp);
    window.removeEventListener('pointercancel', this.onUp);
    document.removeEventListener('visibilitychange', this.onVis);
    $('hud').classList.add('hidden');
    $('pause').classList.add('hidden');
    $('complete').classList.add('hidden');
    music.resume();
    music.stop();
  }

  exit(result) {
    if (!this.finished) this.recordAttemptEnd(false);
    if (this.o.online && this.best > 0 && !this.finished) this.o.online(this.best, false);
    this.stop();
    if (this.o.onExit) this.o.onExit(result || { completed: false, best: this.best });
  }

  // ---------- input
  evTime(e) { const t = e && e.timeStamp; const now = performance.now(); return t && Math.abs(t - now) < 1000 ? t : now; }
  press(t) { this.queue.push({ t, down: true }); }
  release(t) { this.queue.push({ t, down: false }); }
  onKeyDown(e) {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    const k = e.code;
    if (k === 'Escape' || k === 'KeyP') { e.preventDefault(); if (this.finished) return; this.paused ? this.resume() : this.pause(); return; }
    if (this.paused) { if (k === 'Space' || k === 'Enter') { e.preventDefault(); this.resume(); } return; }
    if (k === 'Space' || k === 'ArrowUp' || k === 'KeyW' || k === 'Enter') { e.preventDefault(); if (!e.repeat) { this.keyHeld = true; this.press(this.evTime(e)); } }
    else if (k === 'KeyZ' && this.practice) this.addCheckpoint();
    else if (k === 'KeyX' && this.practice) this.removeCheckpoint();
    else if (k === 'KeyR' && !this.finished) this.restart(true);
  }
  onKeyUp(e) {
    const k = e.code;
    if (k === 'Space' || k === 'ArrowUp' || k === 'KeyW' || k === 'Enter') { this.keyHeld = false; if (!this.pointers.size) this.release(this.evTime(e)); }
  }
  onDown(e) {
    if (this.paused || this.finished) return;
    e.preventDefault();
    this.pointers.add(e.pointerId);
    try { this.r.cv.setPointerCapture(e.pointerId); } catch (err) {}
    music.init();
    if (this.pointers.size === 1 && !this.keyHeld) this.press(this.evTime(e));
  }
  onUp(e) {
    if (!this.pointers.has(e.pointerId)) return;
    this.pointers.delete(e.pointerId);
    if (!this.pointers.size && !this.keyHeld) this.release(this.evTime(e));
  }

  // ---------- flow
  beginAttempt(first) {
    const sim = this.sim;
    this.held = this.keyHeld || this.pointers.size > 0;
    this.queue.length = 0;
    this.r.trail.length = 0;
    this.r.parts.clear();
    this.deadT = 0;
    this.clock = performance.now();
    this.prev = { x: sim.p.x, y: sim.p.y };
    this.vis.angle = 0;
    if (this.practice) {
      if (first || !music.song || music.song !== PRACTICE_SONG) music.play(PRACTICE_SONG, 0);
    } else {
      music.play(SONGS[this.level.song % SONGS.length], timeAtX(this.level, sim.p.x));
    }
    if (first) { this.camY = -90; if (sim.p.cc) this.camY = this.targetCamY(); this.r.vis.cf = sim.p.cf; this.r.vis.cc = sim.p.cc; }
  }

  restart(resetPractice) {
    if (this.finished) { this.finished = false; $('complete').classList.add('hidden'); }
    this.recordAttemptEnd(false);
    if (resetPractice) this.checkpoints = [];
    this.updatePracticeUi();
    this.attempt++;
    this.sim.reset();
    this.runStart = performance.now();
    this.maxPct = 0;
    this.beginAttempt(true);
  }

  setPractice(on) {
    this.practice = on;
    this.checkpoints = [];
    $('pPractice').textContent = on ? 'Normal Mode' : 'Practice Mode';
    this.updatePracticeUi();
    this.recordAttemptEnd(false);
    this.attempt++;
    this.sim.reset();
    this.beginAttempt(true);
  }

  updatePracticeUi() {
    $('practiceBar').classList.toggle('hidden', !this.practice);
    $('hud').classList.toggle('practice', !!this.practice);
  }

  pause() {
    if (this.paused || this.finished) return;
    this.paused = true;
    music.pause();
    $('pMusic').value = S.music; $('pSfx').value = S.sfx;
    $('pPct').textContent = this.pr ? `Best: ${this.pr.n}%  ·  Practice: ${this.pr.p}%` : '';
    $('pause').classList.remove('hidden');
  }
  resume(silent) {
    if (!this.paused) return;
    this.paused = false;
    $('pause').classList.add('hidden');
    music.resume();
    this.clock = performance.now();
    this.queue.length = 0;
    this.held = this.keyHeld || this.pointers.size > 0;
  }

  addCheckpoint() {
    if (!this.practice || this.sim.p.dead || this.finished) return;
    const p = this.sim.p;
    this.checkpoints.push({ snap: this.sim.snapshot(), x: p.x, y: p.y, camY: this.camY });
    music.sfx('check');
  }
  removeCheckpoint() {
    if (!this.practice) return;
    this.checkpoints.pop();
    music.sfx('back');
  }

  pct() { return Math.max(0, Math.min(100, Math.floor((this.sim.p.x / this.sim.endX) * 100))); }

  recordAttemptEnd(completed) {
    const pc = completed ? 100 : this.maxPct;
    if (!this.practice) this.best = Math.max(this.best, pc);
    if (!this.pr || this.o.fromEditor) return;
    if (this.practice) this.pr.p = Math.max(this.pr.p, pc);
    else this.pr.n = Math.max(this.pr.n, pc);
    save();
  }

  // ---------- frame
  viewH() {
    const a = this.r.cv.clientWidth / Math.max(1, this.r.cv.clientHeight);
    return Math.max(340, 470 / a);
  }

  targetCamY(dt) {
    const p = this.sim.p, vh = this.viewH();
    if (p.cc) return (p.cf + p.cc) / 2 - vh / 2;
    let t = this.camY;
    const lo = t + vh * 0.32, hi = t + vh * 0.62;
    if (p.y < lo) t = p.y - vh * 0.32;
    if (p.y > hi) t = p.y - vh * 0.62;
    return Math.max(-90, t);
  }

  update(now, dt) {
    if (!this.active) return;
    const sim = this.sim, p = sim.p;
    if (!this.paused && !this.finished && !p.dead && !p.done) {
      if (now - this.clock > 250) this.clock = now - DTMS; // after a hitch, don't fast-forward
      let steps = 0;
      while (this.clock + DTMS <= now && steps < 120) {
        const tEnd = this.clock + DTMS;
        let pressed = false, releaseAfter = false;
        while (this.queue.length && this.queue[0].t <= tEnd) {
          const e = this.queue.shift();
          if (e.down) { this.held = true; pressed = true; }
          else if (pressed) releaseAfter = true; else this.held = false;
        }
        this.prev.x = p.x; this.prev.y = p.y;
        const wasGround = p.ground;
        if (this.auto) this.held = !!this.auto[p.tick];
        sim.step(this.held);
        if (releaseAfter) this.held = false;
        this.clock = tEnd; steps++;
        this.handleEvents(wasGround);
        if (p.dead || p.done) break;
        // auto checkpoints in practice: every 2.5s on the ground
        if (this.practice && S.autoCheck && p.ground && p.tick % 600 === 0) this.addCheckpoint();
      }
      const pc = this.pct();
      if (pc > this.maxPct) this.maxPct = pc;
    }

    // death & win timers
    if (p.dead && !this.paused) {
      this.deadT += dt;
      if (this.deadT > (this.practice ? 0.55 : 0.95)) this.respawn();
    }
    if (p.done && !this.finished) this.win();

    this.draw(now, dt);
  }

  handleEvents(wasGround) {
    const ev = this.sim.events, r = this.r, icon = S.icon;
    for (const e of ev) {
      switch (e.e) {
        case 'jump': this.jumps++; break;
        case 'orb': r.ring(e.x, e.y, DEF[e.t].col, 8, 40, 0.3, 4); this.jumps++; break;
        case 'pad': r.ring(e.x, e.y + 6, DEF[e.t].col, 6, 34, 0.3, 4);
          for (let i = 0; i < 8; i++) r.parts.emit(e.x + (Math.random() - 0.5) * 24, e.y + 4, (Math.random() - 0.5) * 60, 120 + Math.random() * 160, 0.4, 3, DEF[e.t].col, 300); break;
        case 'portal': r.ring(e.x, e.y, DEF[e.t].col, 10, 70, 0.4, 3); break;
        case 'coin': {
          for (let i = 0; i < 16; i++) { const a = Math.random() * 6.28; r.parts.emit(e.x, e.y, Math.cos(a) * 200, Math.sin(a) * 200, 0.5, 4, '#ffcf33'); }
          r.ring(e.x, e.y, '#ffcf33', 10, 50, 0.4, 4);
          music.sfx('coin');
          break;
        }
        case 'spider': for (let y = Math.min(e.y0, e.y1); y < Math.max(e.y0, e.y1); y += 8) r.parts.emit(e.x, y, -40, 0, 0.25, 4, icon.c2); this.jumps++; break;
        case 'flip': this.jumps++; break;
        case 'die': this.onDie(e); break;
      }
    }
    ev.length = 0;
  }

  onDie(e) {
    this.r.explode(e.x, e.y, S.icon.c1, S.icon.c2);
    this.app.shake(0.25);
    music.sfx('die');
    if (!this.practice) music.stop();
    S.stats.attempts++;
    const pc = this.pct();
    if (!this.o.fromEditor && this.pr) {
      const old = this.practice ? this.pr.p : this.pr.n;
      if (pc > old && pc > 0) this.app.toast(`New Best! ${pc}%`, 1100, 'best');
    }
    this.recordAttemptEnd(false);
  }

  respawn() {
    const sim = this.sim;
    this.attempt++;
    if (this.practice && this.checkpoints.length) {
      const c = this.checkpoints[this.checkpoints.length - 1];
      sim.restore(c.snap);
      this.camY = c.camY;
    } else {
      sim.reset();
      this.runStart = performance.now();
      this.maxPct = 0;
    }
    this.r.vis.cf = sim.p.cf; this.r.vis.cc = sim.p.cc;
    this.beginAttempt(false);
  }

  win() {
    this.finished = true;
    this.winT = 0;
    const sim = this.sim, p = sim.p;
    music.stop();
    music.sfx('win');
    for (let i = 0; i < 60; i++) { const a = Math.random() * 6.28, sp = 100 + Math.random() * 400; this.r.parts.emit(p.x + 200, p.y + 60, Math.cos(a) * sp, Math.sin(a) * sp, 1 + Math.random(), 5, ['#ffd93b', '#ff5fd2', '#38c8ff', '#7dff4d', '#fff'][i % 5], 250); }
    const coinsGot = this.coins.map(i => sim.used[i] ? 1 : 0);
    let newStars = 0, newCoins = 0;
    if (!this.o.fromEditor) {
      S.stats.completed++;
      if (this.pr) {
        if (!this.practice) {
          if (!this.pr.done && this.o.official) newStars = this.o.official.stars;
          this.pr.done = true;
          coinsGot.forEach((g, i) => { if (g && !this.pr.coins[i]) { this.pr.coins[i] = 1; newCoins++; } });
        }
      }
      this.recordAttemptEnd(true);
    }
    const secs = (performance.now() - this.runStart) / 1000;
    setTimeout(() => {
      if (!this.active) return;
      $('cTitle').textContent = this.practice ? 'Practice Complete!' : 'Level Complete!';
      $('cStats').innerHTML = `<div><b>${this.attempt}</b><span>Attempts</span></div><div><b>${this.jumps}</b><span>Jumps</span></div><div><b>${Math.floor(secs / 60)}:${String(Math.floor(secs % 60)).padStart(2, '0')}</b><span>Time</span></div>`;
      $('cCoins').innerHTML = this.coins.length ? this.coins.map((ix, i) => `<i class="coin ${coinsGot[i] && !this.practice ? 'got' : ''}"></i>`).join('') : '';
      $('cReward').innerHTML = newStars ? `<span class="star">★</span> +${newStars} stars` : (newCoins ? `+${newCoins} coin${newCoins > 1 ? 's' : ''}` : '');
      if (newStars) music.sfx('star');
      $('cReplay').textContent = 'Replay';
      $('cExit').textContent = this.o.fromEditor ? (this.o.verify ? 'Done' : 'Back to Editor') : 'Menu';
      $('complete').classList.remove('hidden');
      if (this.o.onWin) this.o.onWin({ practice: this.practice, coins: coinsGot });
    }, 1100);
    if (this.o.online && !this.practice) this.o.online(100, true);
  }

  draw(now, dt) {
    const sim = this.sim, p = sim.p, r = this.r;
    const vh = this.viewH();
    let x = p.x, y = p.y;
    if (!p.dead && !this.paused && !this.finished && Math.abs(p.y - this.prev.y) < 40) {
      const a = Math.min(1, (now - this.clock) / DTMS);
      x = this.prev.x + (p.x - this.prev.x) * Math.max(0, a);
      y = this.prev.y + (p.y - this.prev.y) * Math.max(0, a);
    }
    // finished: keep flying right
    if (this.finished) { this.winT += dt; x = p.x + this.winT * SPEEDS[p.speed]; }
    // camera
    const tcy = this.targetCamY();
    if (!p.dead || this.deadT < 0.05) this.camY += (tcy - this.camY) * (1 - Math.exp(-dt * (p.cc ? 7 : 5)));
    const viewW = vh * (r.W / r.H);
    const camX = (this.finished ? p.x : x) - viewW * 0.32;
    // visual rotation
    const v = this.vis;
    if (!this.paused && !p.dead) {
      if (p.mode === 0) {
        if (!p.ground) v.angle += p.grav * 7.0 * dt * (p.mini ? 1.15 : 1);
        else { const tgt = Math.round(v.angle / (Math.PI / 2)) * (Math.PI / 2); v.angle += (tgt - v.angle) * Math.min(1, dt * 28); }
      } else if (p.mode === 2) v.angle += p.grav * SPEEDS[p.speed] / 15 * dt;
      else if (p.mode === 1 || p.mode === 4 || p.mode === 7) {
        const A = Math.atan2(-p.vy, SPEEDS[p.speed]) * (p.mode === 4 ? 1 : p.mode === 7 ? 0.5 : 0.85);
        v.angle = p.mode === 4 ? A : (p.grav === -1 ? -A : A);
      } else if (p.mode === 3) v.angle = Math.max(-0.3, Math.min(0.3, -p.vy / 1600)) * p.grav;
      else v.angle = 0;
      if (p.ground) v.phase += dt * SPEEDS[p.speed] / 9;
    }
    // ground dust
    if (!p.dead && p.ground && (p.mode === 0 || p.mode === 5 || p.mode === 2 || p.mode === 6) && !r.lowDetail && Math.random() < 0.5) {
      const hs = 15 * (p.mini ? 0.6 : 1);
      r.parts.emit(x - hs, y - hs * p.grav, -60 - Math.random() * 60, (20 + Math.random() * 40) * p.grav, 0.3, 3, S.icon.c1, 0);
    }
    r.parts.update(dt);
    if (!this.paused) this.app.updateShake(dt);
    const sh = this.app.shakeOff();
    const pc = this.pct();
    r.frame({
      camX: camX + sh[0], camY: this.camY + sh[1], viewH: vh, px: x, dt: this.paused ? 0 : dt,
      time: now / 1000, pulse: this.paused ? 0 : music.pulse(), used: sim.used,
      player: { x, y, mode: p.mode, mini: p.mini, grav: p.grav, angle: v.angle, phase: v.phase, ground: p.ground, dead: p.dead, held: this.held, cf: p.cf, cc: p.cc, hidden: this.finished && this.winT > 0.35 },
      icon: S.icon, attempt: this.attempt, attemptX: this.startX + 140,
      checkpoints: this.practice ? this.checkpoints : null,
      coinGhost: idx => this.practice || (this.pr && this.coins.indexOf(idx) >= 0 && this.pr.coins[this.coins.indexOf(idx)]),
    });
    $('barFill').style.transform = `scaleX(${pc / 100})`;
    $('pct').textContent = pc + '%';
    if (S.showFps) this.app.fps(dt);
  }
}
