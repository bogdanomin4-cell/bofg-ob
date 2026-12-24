/* ==========================================================================
   BONKFELL — процедурная фоновая музыка (WebAudio, без внешних файлов)
   ========================================================================== */
"use strict";

const Music = {
  ctx: null, bus: null, timer: null, attached: false,
  baseMode: "menu", pending: null, ducked: false,
  step: 0, bar: 0, nextTime: 0, stepDur: 0.12, enabled: true,

  MODES: {
    menu:   { bpm: 92,  gain: 0.50, drums: 0, bass: 0.70, arp: 0.40, lead: 0.30, pad: 0.95 },
    forge:  { bpm: 92,  gain: 0.50, drums: 0, bass: 0.65, arp: 0.50, lead: 0.18, pad: 1.00 },
    battle: { bpm: 132, gain: 0.60, drums: 1, bass: 1.00, arp: 0.70, lead: 0.60, pad: 0.50 },
    boss:   { bpm: 146, gain: 0.66, drums: 2, bass: 1.08, arp: 0.80, lead: 0.70, pad: 0.50 }
  },

  // 8 тактов: Dm — Bb — F — C — Dm — Bb — Gm — A
  CHORDS: [
    { root: 38, tones: [62, 65, 69] },
    { root: 34, tones: [58, 62, 65] },
    { root: 41, tones: [60, 65, 69] },
    { root: 36, tones: [60, 64, 67] },
    { root: 38, tones: [62, 65, 69] },
    { root: 34, tones: [58, 62, 65] },
    { root: 43, tones: [58, 62, 67] },
    { root: 33, tones: [57, 61, 64] }
  ],

  LEAD: [
    [[0, 69, 2], [2, 74, 2], [4, 72, 2], [6, 69, 2], [8, 67, 2], [10, 69, 2], [12, 65, 2], [14, 67, 2]],
    [[0, 70, 2], [2, 74, 2], [4, 77, 2], [6, 74, 2], [8, 72, 2], [10, 70, 2], [12, 69, 2], [14, 70, 2]],
    [[0, 72, 2], [2, 77, 2], [4, 76, 2], [6, 72, 2], [8, 69, 2], [10, 72, 2], [12, 74, 2], [14, 72, 2]],
    [[0, 67, 2], [2, 72, 2], [4, 76, 2], [6, 79, 2], [8, 76, 2], [10, 74, 2], [12, 72, 2], [14, 67, 2]],
    [[0, 74, 2], [2, 77, 2], [4, 76, 2], [6, 74, 2], [8, 72, 2], [10, 69, 2], [12, 72, 2], [14, 74, 2]],
    [[0, 77, 2], [2, 74, 2], [4, 70, 2], [6, 74, 2], [8, 77, 2], [10, 79, 2], [12, 77, 2], [14, 74, 2]],
    [[0, 74, 2], [2, 70, 2], [4, 67, 2], [6, 70, 2], [8, 74, 2], [10, 72, 2], [12, 70, 2], [14, 67, 2]],
    [[0, 69, 2], [2, 73, 2], [4, 76, 2], [6, 73, 2], [8, 69, 2], [10, 64, 2], [12, 61, 2], [14, 64, 2]]
  ],

  attach() {
    if (this.attached || !SFX.ctx || !SFX.musicBus) return;
    this.ctx = SFX.ctx;
    this.bus = this.ctx.createGain();
    this.bus.gain.value = 0;
    this.bus.connect(SFX.musicBus);
    this.attached = true;
    this.nextTime = 0;
    this.step = 0; this.bar = 0;
    this.applyGain();
    if (this.timer) clearInterval(this.timer);
    this.timer = setInterval(() => this.tick(), 45);
  },

  setMode(mode) {
    if (mode === "quiet") { this.ducked = true; this.applyGain(); return; }
    const wasDucked = this.ducked;
    this.ducked = false;
    if (mode === this.baseMode) { this.pending = null; if (wasDucked) this.applyGain(); return; }
    if (this.baseMode === "silent" || mode === "silent") {
      this.baseMode = mode; this.pending = null; this.step = 0; this.bar = 0; this.nextTime = 0;
      this.applyGain();
      return;
    }
    // Смену настроения применяем на границе такта — без резких скачков.
    this.pending = mode;
    this.applyGain();
  },

  setEnabled(on) {
    const was = this.enabled;
    this.enabled = !!on;
    if (!this.enabled || !was) { this.step = 0; this.bar = 0; this.nextTime = 0; }
    this.applyGain();
  },

  applyGain() {
    if (!this.bus || !this.ctx) return;
    const M = this.MODES[this.baseMode];
    let target = 0;
    if (this.enabled && M) target = M.gain * (this.ducked ? 0.22 : 1) * (SFX.muted ? 0 : 1);
    try { this.bus.gain.setTargetAtTime(target, this.ctx.currentTime, 0.14); }
    catch { this.bus.gain.value = target; }
  },

  tick() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== "running") return;
    if (!this.enabled || this.baseMode === "silent") { this.nextTime = 0; return; }
    const now = ctx.currentTime;
    if (!this.nextTime || this.nextTime < now - 0.08) {
      this.nextTime = now + 0.08;
      if (this.step % 16 !== 0) { this.step = 0; this.bar = 0; }
    }
    let guard = 0;
    while (this.nextTime < now + 0.22 && guard++ < 16) {
      const st = this.step % 16;
      // Смену настроения применяем на границе такта — без резких скачков.
      if (st === 0) {
        if (this.pending) { this.baseMode = this.pending; this.pending = null; this.applyGain(); }
        this.stepDur = 60 / this.MODES[this.baseMode].bpm / 4;
      }
      const bar = this.bar % 8;
      try { this.scheduleStep(st, bar, this.nextTime, this.baseMode); } catch (e) { /* музыка не должна ломать игру */ }
      this.nextTime += this.stepDur;
      this.step++;
      if (this.step % 16 === 0) this.bar++;
    }
  },

  scheduleStep(st, bar, t, mode) {
    const M = this.MODES[mode];
    if (!M) return;
    const chord = this.CHORDS[bar % 8];
    const sd = this.stepDur;

    // --- Бас ---
    if (st % 2 === 0) {
      const bPat = [0, 0, 7, 0, 12, 0, 7, 10];
      const n = chord.root + bPat[(st / 2) % 8];
      this.tone(t, this.mtof(n), sd * 1.8, "sawtooth", 0.085 * M.bass, { lp: 520, sustain: 0.55 });
      this.tone(t, this.mtof(n), sd * 1.6, "triangle", 0.07 * M.bass, {});
    } else if (M.drums >= 1 && st % 4 === 3) {
      this.tone(t, this.mtof(chord.root + 12), sd * 0.9, "triangle", 0.05 * M.bass, { lp: 700 });
    }

    // --- Арпеджио ---
    if (M.arp > 0) {
      const aMask = M.drums ? [1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 0, 1] : [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 0];
      if (aMask[st]) {
        const seq = [0, 1, 2, 1, 2, 0, 1, 2, 0, 2, 1, 2, 1, 0, 2, 1];
        const note = chord.tones[seq[st]] + 12 + (st % 8 === 6 ? 12 : 0);
        this.tone(t, this.mtof(note), sd * 1.1, "square", 0.032 * M.arp, { lp: 2600 });
      }
    }

    // --- Мелодия ---
    if (M.lead > 0) {
      const notes = this.LEAD[bar % 8];
      for (let i = 0; i < notes.length; i++) {
        const n = notes[i];
        if (n[0] !== st) continue;
        const f = this.mtof(n[1] + (mode === "boss" ? -12 : 0));
        this.tone(t, f, sd * n[2] * 0.92, "square", 0.042 * M.lead, { lp: 2200, sustain: 0.6, detune: 4 });
        this.tone(t, f, sd * n[2] * 0.92, "triangle", 0.07 * M.lead, { sustain: 0.65 });
      }
    }

    // --- Ударные ---
    if (M.drums) {
      const kPat = M.drums === 2
        ? [1, 0, 0, 1, 1, 0, 1, 0, 1, 0, 0, 1, 1, 0, 1, 1]
        : [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 1, 0];
      if (kPat[st]) this.kick(t, 0.72);
      if (st === 4 || st === 12) this.snare(t, 0.34);
      if (st % 2 === 0) this.hat(t, 0.085);
      else if (M.drums === 2) this.hat(t, 0.045);
      if (M.drums === 2 && (st === 14 || st === 15)) this.snare(t, 0.2);
    }

    // --- Пад (аккорд) в начале такта ---
    if (st === 0) {
      for (let i = 0; i < chord.tones.length; i++) {
        const f = this.mtof(chord.tones[i]);
        this.tone(t, f, sd * 16 * 0.96, "triangle", 0.038 * M.pad, { attack: 0.22, sustain: 0.72, lp: 1200, detune: -6 });
        this.tone(t, f, sd * 16 * 0.96, "sawtooth", 0.017 * M.pad, { attack: 0.32, sustain: 0.72, lp: 900, detune: 7 });
      }
    }
  },

  mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); },

  tone(t, freq, dur, type, vol, opts = {}) {
    const ctx = this.ctx;
    if (!ctx || !this.bus) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(20, freq), t);
    if (opts.detune) o.detune.setValueAtTime(opts.detune, t);
    const a = opts.attack ?? 0.008;
    const v = Math.max(0.0003, vol);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + a);
    if (opts.sustain) {
      const ts = t + Math.max(a + 0.03, Math.min(dur * 0.5, 0.2));
      if (ts < t + dur) g.gain.exponentialRampToValueAtTime(Math.max(0.0003, v * opts.sustain), ts);
    }
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(dur, a + 0.04));
    let node = o;
    if (opts.lp) {
      const f = ctx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.setValueAtTime(opts.lp, t);
      node.connect(f);
      node = f;
    }
    node.connect(g).connect(this.bus);
    o.start(t);
    o.stop(t + Math.max(dur, a + 0.04) + 0.04);
  },

  noise(t, dur, vol, freq, type = "bandpass") {
    const ctx = this.ctx;
    if (!ctx || !this.bus) return;
    if (!this._noise) {
      const len = Math.floor(ctx.sampleRate * 0.4);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this._noise = buf;
    }
    const src = ctx.createBufferSource();
    src.buffer = this._noise;
    const f = ctx.createBiquadFilter();
    f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = 1.1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(Math.max(0.0003, vol), t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.bus);
    src.start(t);
    src.stop(t + dur + 0.03);
  },

  kick(t, vol = 0.72) {
    const ctx = this.ctx;
    if (!ctx || !this.bus) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(44, t + 0.11);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(g).connect(this.bus);
    o.start(t); o.stop(t + 0.25);
    this.noise(t, 0.02, vol * 0.22, 2400, "bandpass");
  },
  snare(t, vol = 0.34) {
    this.noise(t, 0.13, vol, 1900, "bandpass");
    this.tone(t, 190, 0.08, "triangle", vol * 0.5);
  },
  hat(t, vol = 0.085) { this.noise(t, 0.035, vol, 7500, "highpass"); }
};
