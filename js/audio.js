// Crown Dash — all music is made live in the browser with Web Audio (no sound files).
// Each song is a seed + tempo + key; the arrangement repeats every 64 bars.

export const SONGS = [
  { name: 'Sunrise Run', bpm: 128, root: 45, minor: false, prog: [0, 5, 3, 4], style: 0, seed: 11 },
  { name: 'Neon Highway', bpm: 132, root: 47, minor: true, prog: [0, 5, 2, 6], style: 1, seed: 23 },
  { name: 'Cloud Hopper', bpm: 140, root: 43, minor: false, prog: [0, 4, 5, 3], style: 0, seed: 37 },
  { name: 'Rubber Streets', bpm: 136, root: 41, minor: false, prog: [0, 3, 4, 4], style: 2, seed: 41 },
  { name: 'Gear Grinder', bpm: 142, root: 44, minor: true, prog: [0, 6, 5, 4], style: 1, seed: 53 },
  { name: 'Zigzag Fever', bpm: 150, root: 46, minor: true, prog: [0, 3, 4, 2], style: 3, seed: 67 },
  { name: 'Steel Heart', bpm: 145, root: 40, minor: true, prog: [0, 5, 6, 4], style: 2, seed: 71 },
  { name: 'Spider Silk', bpm: 155, root: 42, minor: true, prog: [0, 2, 5, 4], style: 3, seed: 89 },
  { name: 'Overdrive', bpm: 160, root: 45, minor: true, prog: [0, 6, 3, 4], style: 1, seed: 97 },
  { name: 'Crown of Fire', bpm: 170, root: 43, minor: true, prog: [0, 1, 5, 4], style: 3, seed: 113 },
  { name: 'Candy Pop', bpm: 124, root: 48, minor: false, prog: [0, 5, 1, 4], style: 0, seed: 131 },
  { name: 'Deep Space', bpm: 118, root: 38, minor: true, prog: [0, 5, 3, 6], style: 2, seed: 149 },
];
export const PRACTICE_SONG = { name: 'Practice', bpm: 100, root: 45, minor: false, prog: [0, 3, 5, 4], style: 4, seed: 7 };
export const MENU_SONG = { name: 'Menu', bpm: 112, root: 43, minor: false, prog: [0, 5, 3, 4], style: 5, seed: 3 };

const MAJOR = [0, 2, 4, 5, 7, 9, 11], MINOR = [0, 2, 3, 5, 7, 8, 10];
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; }; }

// pre-compute the patterns of a song
function compose(song) {
  const r = rng(song.seed * 7 + 1);
  const scale = song.minor ? MINOR : MAJOR;
  const deg = (d, oct = 0) => song.root + scale[((d % 7) + 7) % 7] + 12 * (Math.floor(d / 7) + oct);
  // lead motif: 2 bars of 16ths, notes as scale degrees relative to chord root (or -1 rest)
  const motif = [];
  for (let i = 0; i < 32; i++) {
    const strong = i % 4 === 0, rest = !strong && r() < 0.42;
    motif.push(rest ? -1 : [0, 2, 4, 7, 4, 2, 5, 3][Math.floor(r() * 8)] + (r() < 0.15 ? 1 : 0));
  }
  const arp = [0, 2, 4, 7, 4, 2, 4, 7].map(x => x + (r() < 0.2 ? 7 : 0));
  const bassRhythm = [1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 0].map(x => x && r() < 0.85 ? 1 : 0);
  bassRhythm[0] = 1;
  return { scale, deg, motif, arp, bassRhythm };
}

class Music {
  constructor() {
    this.ctx = null; this.song = null; this.timer = null; this.vol = 0.8; this.sfxVol = 0.9;
  }

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return this.ctx; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    const ctx = this.ctx = new AC({ latencyHint: 'interactive' });
    this.master = ctx.createDynamicsCompressor();
    this.master.threshold.value = -14; this.master.ratio.value = 4;
    this.master.connect(ctx.destination);
    this.musicGain = ctx.createGain(); this.musicGain.gain.value = this.vol * 0.55; this.musicGain.connect(this.master);
    this.duck = ctx.createGain(); this.duck.connect(this.musicGain);
    this.sfxGain = ctx.createGain(); this.sfxGain.gain.value = this.sfxVol; this.sfxGain.connect(this.master);
    // shared noise buffer
    const nb = ctx.createBuffer(1, ctx.sampleRate * 1, ctx.sampleRate), d = nb.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noise = nb;
    return ctx;
  }

  setVolume(m, s) {
    this.vol = m; this.sfxVol = s;
    if (this.ctx) { this.musicGain.gain.setTargetAtTime(m * 0.55, this.ctx.currentTime, 0.05); this.sfxGain.gain.setTargetAtTime(s, this.ctx.currentTime, 0.05); }
  }

  // start a song from `offset` seconds in
  play(song, offset = 0) {
    if (!this.init()) return;
    this.stop(true);
    this.song = song; this.comp = compose(song);
    const ctx = this.ctx;
    this.spb = 60 / song.bpm / 4; // seconds per 16th
    this.t0 = ctx.currentTime + 0.05 - offset; // song time 0
    this.step = Math.max(0, Math.ceil((offset) / this.spb));
    this.gen = (this.gen || 0) + 1;
    this.musicGain.gain.cancelScheduledValues(ctx.currentTime);
    this.musicGain.gain.setValueAtTime(this.vol * 0.55, ctx.currentTime);
    const gen = this.gen;
    const tick = () => {
      if (gen !== this.gen) return;
      const ahead = ctx.currentTime + 0.14;
      while (this.t0 + this.step * this.spb < ahead) { this.schedule(this.step, this.t0 + this.step * this.spb); this.step++; }
    };
    tick();
    this.timer = setInterval(tick, 30);
  }

  stop(now) {
    this.gen = (this.gen || 0) + 1;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (this.ctx && this.song && !now) {
      const t = this.ctx.currentTime;
      this.musicGain.gain.cancelScheduledValues(t);
      this.musicGain.gain.setValueAtTime(this.musicGain.gain.value, t);
      this.musicGain.gain.linearRampToValueAtTime(0, t + 0.25);
    }
    if (this.ctx && now) { this.musicGain.gain.cancelScheduledValues(this.ctx.currentTime); }
    this.song = null;
  }

  pause() { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend(); }
  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); }

  // 0..1 kick-synced pulse for visuals
  pulse() {
    if (!this.ctx || !this.song) return 0;
    const beat = (this.ctx.currentTime - this.t0) / (this.spb * 4);
    if (beat < 0) return 0;
    const ph = beat % 1;
    const bar = Math.floor(beat / 4) % 64;
    if (this.song.style === 4 || this.song.style === 5) return Math.exp(-ph * 5) * 0.35;
    if (bar < 8 || (bar >= 24 && bar < 32)) return Math.exp(-ph * 5) * 0.3;
    return Math.exp(-ph * 5);
  }

  schedule(step, t) {
    const S = this.song, C = this.comp;
    const bar = Math.floor(step / 16) % 64, s = step % 16, beat = Math.floor(s / 4);
    const chord = S.prog[Math.floor(step / 16) % S.prog.length];
    const calm = S.style === 4 || S.style === 5;
    const intro = bar < 8, brk = bar >= 24 && bar < 32, drop = bar >= 32 && bar < 48, build = bar >= 30 && bar < 32;
    // drums
    if (!calm) {
      const fourFloor = S.style !== 2;
      if (!intro && !brk) {
        if (fourFloor ? s % 4 === 0 : (s === 0 || s === 10 || (s === 6 && bar % 2))) this.kick(t);
        if (S.style === 2 ? s === 8 : (s === 4 || s === 12)) this.snare(t, 0.55);
        if (S.style === 3 && s % 2 === 0 && (s === 6 || s === 14)) this.snare(t, 0.25);
        if (s % 2 === 0) this.hat(t, s % 4 === 2 ? 0.22 : 0.1, s % 4 === 2 && S.style !== 1 ? 0.09 : 0.03);
        else if (drop || S.style === 3) this.hat(t, 0.06, 0.02);
      } else if (intro) {
        if (s % 4 === 2) this.hat(t, 0.12, 0.03);
        if (bar >= 4 && s === 0) this.kick(t, 0.6);
      }
      if (build && (bar === 31 ? s % 2 === 0 : s % 4 === 0)) this.snare(t, 0.2 + (s / 16) * 0.4);
    } else {
      if (S.style === 5 && s === 0 && bar % 2 === 0) this.kick(t, 0.35);
      if (s % 4 === 2) this.hat(t, 0.05, 0.02);
    }
    // bass
    if (!intro || bar >= 4) {
      if (calm ? s % 8 === 0 : C.bassRhythm[s]) this.bass(t, mtof(C.deg(chord, -1)), this.spb * (calm ? 7 : 1.6), calm ? 0.22 : 0.32);
    }
    // pad on every bar
    if (s === 0) {
      const notes = [C.deg(chord), C.deg(chord + 2), C.deg(chord + 4)];
      this.pad(t, notes.map(mtof), this.spb * 16, brk || intro || calm ? 0.07 : 0.045);
    }
    // arp
    if ((calm && s % 2 === 0) || (!calm && (intro || brk || bar >= 8))) {
      if (!calm || s % 2 === 0) {
        const n = C.arp[s % 8];
        this.pluck(t, mtof(C.deg(chord + n, calm ? 0 : 1)), calm ? 0.06 : (drop ? 0.06 : 0.08));
      }
    }
    // lead
    if (!calm && (drop || bar >= 56 || (bar >= 16 && bar < 24))) {
      const m = C.motif[(step % 32)];
      if (m >= 0) this.lead(t, mtof(C.deg(chord + m, 1)), this.spb * 1.8, drop ? 0.11 : 0.07);
    }
  }

  env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }

  kick(t, v = 1) {
    const ctx = this.ctx, o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    this.env(g, t, 0.003, 0.9 * v, 0.28);
    o.connect(g); g.connect(this.musicGain); o.start(t); o.stop(t + 0.32);
    // sidechain feel
    this.duck.gain.cancelScheduledValues(t);
    this.duck.gain.setValueAtTime(0.35, t); this.duck.gain.linearRampToValueAtTime(1, t + 0.2);
  }
  snare(t, v = 0.5) {
    const ctx = this.ctx, n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    n.buffer = this.noise; f.type = 'bandpass'; f.frequency.value = 1900; f.Q.value = 0.8;
    this.env(g, t, 0.002, v, 0.16);
    n.connect(f); f.connect(g); g.connect(this.musicGain); n.start(t, Math.random() * 0.5); n.stop(t + 0.2);
    const o = ctx.createOscillator(), g2 = ctx.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(140, t + 0.08);
    this.env(g2, t, 0.002, v * 0.6, 0.08); o.connect(g2); g2.connect(this.musicGain); o.start(t); o.stop(t + 0.12);
  }
  hat(t, v, d) {
    const ctx = this.ctx, n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    n.buffer = this.noise; f.type = 'highpass'; f.frequency.value = 7500;
    this.env(g, t, 0.001, v, d);
    n.connect(f); f.connect(g); g.connect(this.musicGain); n.start(t, Math.random() * 0.5); n.stop(t + d + 0.02);
  }
  bass(t, freq, len, v) {
    const ctx = this.ctx, o = ctx.createOscillator(), o2 = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'sawtooth'; o.frequency.value = freq; o2.type = 'square'; o2.frequency.value = freq / 2;
    f.type = 'lowpass'; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(220, t + len); f.Q.value = 4;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.01); g.gain.setValueAtTime(v, t + len * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(f); o2.connect(f); f.connect(g); g.connect(this.duck);
    o.start(t); o2.start(t); o.stop(t + len + 0.02); o2.stop(t + len + 0.02);
  }
  pad(t, freqs, len, v) {
    const ctx = this.ctx, f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = 'lowpass'; f.frequency.value = 1100;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + len * 0.15); g.gain.setValueAtTime(v, t + len * 0.8); g.gain.linearRampToValueAtTime(0.0001, t + len);
    f.connect(g); g.connect(this.duck);
    for (const fr of freqs) for (const det of [-8, 8]) {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = fr; o.detune.value = det;
      o.connect(f); o.start(t); o.stop(t + len + 0.05);
    }
  }
  pluck(t, freq, v) {
    const ctx = this.ctx, o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'square'; o.frequency.value = freq;
    f.type = 'lowpass'; f.frequency.setValueAtTime(4200, t); f.frequency.exponentialRampToValueAtTime(500, t + 0.16);
    this.env(g, t, 0.003, v, 0.18);
    o.connect(f); f.connect(g); g.connect(this.duck); o.start(t); o.stop(t + 0.22);
  }
  lead(t, freq, len, v) {
    const ctx = this.ctx, f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = 'lowpass'; f.frequency.value = 3200; f.Q.value = 2;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.012); g.gain.setValueAtTime(v * 0.8, t + len * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    f.connect(g); g.connect(this.musicGain);
    for (const det of [-10, 10]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = freq; o.detune.value = det; o.connect(f); o.start(t); o.stop(t + len + 0.02); }
  }

  // ---------- sound effects
  sfx(name) {
    if (!this.init()) return;
    const ctx = this.ctx, t = ctx.currentTime + 0.005, out = this.sfxGain;
    const tone = (type, f0, f1, dur, v, delay = 0) => {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type;
      o.frequency.setValueAtTime(f0, t + delay); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + delay + dur);
      this.env(g, t + delay, 0.004, v, dur); o.connect(g); g.connect(out); o.start(t + delay); o.stop(t + delay + dur + 0.05);
    };
    if (name === 'die') {
      const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      n.buffer = this.noise; f.type = 'lowpass'; f.frequency.setValueAtTime(3000, t); f.frequency.exponentialRampToValueAtTime(200, t + 0.4);
      this.env(g, t, 0.003, 0.7, 0.42); n.connect(f); f.connect(g); g.connect(out); n.start(t); n.stop(t + 0.5);
      tone('square', 300, 60, 0.3, 0.25);
    } else if (name === 'win') {
      [0, 4, 7, 12, 16].forEach((n, i) => tone('square', mtof(72 + n), 0, 0.22, 0.16, i * 0.09));
      tone('triangle', mtof(48), 0, 0.8, 0.3, 0.45);
    } else if (name === 'coin') {
      tone('square', 1320, 0, 0.08, 0.15); tone('square', 1760, 0, 0.18, 0.15, 0.07);
    } else if (name === 'check') {
      tone('triangle', 880, 0, 0.1, 0.25); tone('triangle', 1320, 0, 0.12, 0.2, 0.06);
    } else if (name === 'click') {
      tone('triangle', 660, 520, 0.05, 0.18);
    } else if (name === 'back') {
      tone('triangle', 440, 330, 0.06, 0.16);
    } else if (name === 'place') {
      tone('triangle', 520, 0, 0.04, 0.12);
    } else if (name === 'delete') {
      tone('square', 220, 140, 0.06, 0.1);
    } else if (name === 'star') {
      [0, 7, 12].forEach((n, i) => tone('triangle', mtof(79 + n), 0, 0.2, 0.2, i * 0.07));
    }
  }
}

export const music = new Music();
