/* ==========================================================================
   BONKFELL — процедурная фоновая музыка (WebAudio, без внешних файлов)
   Спокойный lo-fi / эмбиент: мягкие клавиши, тёплый бас, подушка-пад,
   редкая мелодия, деликатные ударные и виниловый треск.
   ========================================================================== */
"use strict";

const Music = {
  ctx: null, bus: null, timer: null, attached: false,
  baseMode: "menu", pending: null, ducked: false,
  step: 0, bar: 0, nextTime: 0, stepDur: 0.208, enabled: true,
  reverb: null, wetIn: null, vinyl: null,

  MODES: {
    menu:   { bpm: 72, gain: 0.56, drums: 0, keys: 1.00, bass: 0.62, pad: 0.90, arp: 0.55, lead: 0.34, vinyl: 1.00 },
    forge:  { bpm: 68, gain: 0.54, drums: 0, keys: 0.94, bass: 0.56, pad: 1.00, arp: 0.30, lead: 0.22, vinyl: 1.10 },
    battle: { bpm: 84, gain: 0.62, drums: 1, keys: 0.86, bass: 0.82, pad: 0.72, arp: 0.52, lead: 0.42, vinyl: 0.85 },
    boss:   { bpm: 96, gain: 0.66, drums: 2, keys: 0.90, bass: 1.00, pad: 0.78, arp: 0.58, lead: 0.48, vinyl: 0.75 }
  },

  // 8 тактов в духе Dm9 — BbΔ — FΔ — CΔ — Am9 — Dm9 — BbΔ — A7sus4
  CHORDS: [
    { root: 38, tones: [53, 57, 60, 64] },
    { root: 34, tones: [53, 57, 62, 65] },
    { root: 41, tones: [52, 57, 60, 64] },
    { root: 36, tones: [52, 55, 59, 62] },
    { root: 33, tones: [52, 55, 59, 60] },
    { root: 38, tones: [53, 57, 60, 64] },
    { root: 34, tones: [53, 57, 62, 65] },
    { root: 33, tones: [57, 62, 64, 67] }
  ],

  // Редкая ненавязчивая мелодия: [шаг 16-й доли, MIDI-нота, длительность в шагах]
  LEAD: [
    [[0, 72, 5], [8, 69, 6]],
    [[2, 74, 4], [8, 77, 6]],
    [[0, 76, 6], [8, 72, 6]],
    [[2, 72, 4], [8, 67, 6]],
    [[0, 69, 6], [8, 72, 4], [12, 74, 4]],
    [[0, 77, 6], [8, 74, 6]],
    [[2, 72, 6], [10, 74, 5]],
    [[0, 76, 8], [10, 74, 6]]
  ],

  // Басовый рисунок: [шаг, смещение в полутонах от тоники, длительность в шагах]
  BASS: [[0, 0, 5], [6, 0, 4], [10, 7, 5], [14, 0, 3]],
  // Мягкое арпеджио: индекс тона аккорда на шаге (или -1)
  ARP: [-1, -1, 1, -1, 2, -1, 3, -1, -1, -1, 2, -1, 1, -1, 2, -1],

  attach() {
    if (this.attached || !SFX.ctx || !SFX.musicBus) return;
    const ctx = this.ctx = SFX.ctx;
    this.bus = ctx.createGain();
    this.bus.gain.value = 0;
    this.bus.connect(SFX.musicBus);
    // Мягкая «комнатная» реверберация для тёплого эмбиентного хвоста.
    try {
      this.reverb = ctx.createConvolver();
      this.reverb.buffer = this.buildImpulse(ctx);
      this.wetIn = ctx.createGain();
      this.wetIn.gain.value = 0.24;
      this.reverb.connect(this.wetIn).connect(this.bus);
    } catch { this.reverb = null; this.wetIn = null; }
    this.buildVinyl();
    this.attached = true;
    this.nextTime = 0;
    this.step = 0; this.bar = 0;
    this.stepDur = 60 / this.MODES[this.baseMode].bpm / 4;
    this.applyGain();
    if (this.timer) clearInterval(this.timer);
    this.timer = setInterval(() => this.tick(), 45);
  },

  buildImpulse(ctx) {
    const dur = 1.5, sr = ctx.sampleRate, len = Math.floor(sr * dur);
    const buf = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const x = Math.random() * 2 - 1;
        lp = lp * 0.74 + x * 0.26;
        d[i] = lp * Math.pow(1 - i / len, 2.6);
      }
    }
    return buf;
  },

  buildVinyl() {
    const ctx = this.ctx;
    if (!ctx || !this.bus) return;
    try {
      const sr = ctx.sampleRate, len = Math.floor(sr * 2.0);
      const buf = ctx.createBuffer(1, len, sr);
      const d = buf.getChannelData(0);
      let brown = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        brown = brown * 0.88 + w * 0.12;
        d[i] = brown * 0.5 + w * 0.05;
        if (Math.random() < 0.00022) {
          const pop = (Math.random() * 2 - 1) * 0.85;
          for (let k = 0; k < 36 && i + k < len; k++) d[i + k] += pop * Math.exp(-k / 6.5);
        }
      }
      const src = ctx.createBufferSource();
      src.buffer = buf; src.loop = true;
      const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 1200;
      const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 5200;
      const g = ctx.createGain(); g.gain.value = 0;
      src.connect(hp).connect(lp).connect(g).connect(this.bus);
      src.start();
      this.vinyl = { src, g };
    } catch { this.vinyl = null; }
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
    const live = this.enabled && !SFX.muted;
    let target = 0;
    if (live && M) target = M.gain * (this.ducked ? 0.22 : 1);
    try { this.bus.gain.setTargetAtTime(target, this.ctx.currentTime, 0.18); }
    catch { this.bus.gain.value = target; }
    if (this.vinyl) {
      const vTarget = live && M ? 0.015 * M.vinyl * (this.ducked ? 0.45 : 1) : 0;
      try { this.vinyl.g.gain.setTargetAtTime(vTarget, this.ctx.currentTime, 0.25); }
      catch { this.vinyl.g.gain.value = vTarget; }
    }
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
    // Лёгкий lo-fi свинг на слабых 16-х.
    const tt = t + ((st & 1) ? sd * 0.14 : 0);

    /* --- Тёплый сабовый бас --- */
    for (let i = 0; i < this.BASS.length; i++) {
      const b = this.BASS[i];
      if (b[0] !== st) continue;
      const n = chord.root + b[1];
      const dur = sd * b[2];
      this.tone(tt, this.mtof(n), dur, "sine", 0.105 * M.bass, { attack: 0.03, sustain: 0.62, lp: 420 });
      this.tone(tt, this.mtof(n), dur * 0.85, "triangle", 0.048 * M.bass, { attack: 0.028, sustain: 0.45, lp: 520 });
    }

    /* --- Мягкие lo-fi клавиши (электро-пиано) --- */
    if (st === 0) {
      const dur = sd * 13.5;
      for (let i = 0; i < chord.tones.length; i++) {
        this.keys(tt + i * 0.012, chord.tones[i], dur * (0.84 + i * 0.03), 0.05 * M.keys, 0.32);
      }
    } else if (st === 7) {
      this.keys(tt, chord.tones[2], sd * 5.6, 0.034 * M.keys, 0.4);
      this.keys(tt + 0.022, chord.tones[3], sd * 5.0, 0.03 * M.keys, 0.4);
    } else if (st === 11 && (bar & 1)) {
      this.keys(tt, chord.tones[3], sd * 4.4, 0.028 * M.keys, 0.45);
    }

    /* --- Воздушное арпеджио --- */
    if (M.arp > 0) {
      const idx = this.ARP[st];
      if (idx >= 0) {
        const note = chord.tones[idx] + 12;
        const pan = (st % 4 === 0) ? -0.22 : 0.22;
        this.tone(tt, this.mtof(note), sd * 2.8, "sine", 0.04 * M.arp, { attack: 0.014, sustain: 0.3, lp: 3400, send: 0.58, pan });
        this.tone(tt, this.mtof(note), sd * 2.3, "triangle", 0.02 * M.arp, { attack: 0.016, sustain: 0.25, lp: 2500, send: 0.5, pan: -pan });
      }
    }

    /* --- Редкая мелодия --- */
    if (M.lead > 0) {
      const notes = this.LEAD[bar % 8];
      for (let i = 0; i < notes.length; i++) {
        const n = notes[i];
        if (n[0] !== st) continue;
        const f = this.mtof(n[1]);
        const dur = sd * n[2] * 0.95;
        this.tone(tt, f, dur, "sine", 0.058 * M.lead, { attack: 0.07, sustain: 0.62, lp: 2400, vibrato: 5.2, send: 0.62 });
        this.tone(tt, f, dur * 0.9, "triangle", 0.028 * M.lead, { attack: 0.05, sustain: 0.5, lp: 1900, detune: -5, send: 0.52 });
        this.tone(tt + 0.015, f * 2, dur * 0.55, "sine", 0.017 * M.lead, { attack: 0.04, sustain: 0.35, send: 0.66 });
      }
    }

    /* --- Подушка-пад в начале такта --- */
    if (st === 0) {
      const dur = sd * 16.2;
      const padN = Math.min(3, chord.tones.length);
      for (let i = 0; i < padN; i++) {
        const f = this.mtof(chord.tones[i]);
        this.tone(t + i * 0.09, f, dur, "triangle", 0.03 * M.pad, { attack: 1.0, sustain: 0.82, lp: 1050, detune: -4 - i, send: 0.42 });
        this.tone(t + i * 0.09, f, dur, "sawtooth", 0.01 * M.pad, { attack: 1.35, sustain: 0.78, lp: 680, detune: 6 + i, send: 0.38 });
      }
    }

    /* --- Деликатные lo-fi ударные --- */
    if (M.drums) {
      const kHit = st === 0 || st === 10 || (M.drums === 2 && (st === 6 || st === 15));
      const rareHit = M.drums === 1 && st === 7 && (bar & 1);
      if (kHit || rareHit) this.kick(tt, rareHit ? 0.26 : (M.drums === 2 ? 0.46 : 0.4));
      if (st === 4 || st === 12) this.rim(tt, M.drums === 2 ? 0.17 : 0.14);
      if ((st & 1) === 0) this.hat(tt, st % 4 === 2 ? 0.04 : 0.026);
      else if ((st & 3) === 3) this.hat(tt, 0.02);
    }

    /* --- Виниловый треск --- */
    if (this.vinyl && M.vinyl > 0 && Math.random() < 0.34 * M.vinyl) {
      this.noise(t + Math.random() * sd * 0.85, 0.012 + Math.random() * 0.02, 0.012 + Math.random() * 0.02 * M.vinyl, 1700 + Math.random() * 3400, "highpass");
    }
  },

  /* Мягкое электро-пиано: треугольник + синусный обертон + стеклянный призвук. */
  keys(t, midi, dur, vol, send = 0.32) {
    const f = this.mtof(midi);
    const det = (Math.random() * 2 - 1) * 3.2;
    this.tone(t, f, dur, "triangle", vol, { attack: 0.026, sustain: 0.46, lp: 1850, detune: det, send });
    this.tone(t, f, dur * 0.82, "sine", vol * 0.56, { attack: 0.04, sustain: 0.4, send, detune: det * 0.5 });
    this.tone(t, f * 2.004, dur * 0.62, "sine", vol * 0.22, { attack: 0.02, sustain: 0.28, lp: 3200, send });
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
    const a = opts.attack ?? 0.015;
    const v = Math.max(0.0003, vol);
    const end = t + Math.max(dur, a + 0.05);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + a);
    if (opts.sustain) {
      const span = Math.max(0.02, dur - a);
      const ts = t + a + Math.min(0.9, span * 0.35);
      if (ts < end - 0.03) g.gain.exponentialRampToValueAtTime(Math.max(0.0003, v * opts.sustain), ts);
    }
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    let node = o;
    if (opts.lp) {
      const f = ctx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.setValueAtTime(opts.lp, t);
      f.Q.value = opts.q ?? 0.55;
      node.connect(f);
      node = f;
    }
    node.connect(g);
    let out = g;
    if (opts.pan && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.setValueAtTime(clamp(opts.pan, -1, 1), t);
      g.connect(p);
      out = p;
    }
    out.connect(this.bus);
    if (opts.send && this.reverb) {
      const s = ctx.createGain();
      s.gain.value = opts.send;
      out.connect(s).connect(this.reverb);
    }
    if (opts.vibrato) {
      const lfo = ctx.createOscillator(), lg = ctx.createGain();
      lfo.frequency.setValueAtTime(opts.vibrato, t);
      lg.gain.setValueAtTime(opts.vibDepth ?? 6, t);
      lfo.connect(lg).connect(o.detune);
      lfo.start(t); lfo.stop(end + 0.05);
    }
    o.start(t);
    o.stop(end + 0.05);
  },

  noise(t, dur, vol, freq, type = "bandpass", send = 0) {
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
    f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = 0.9;
    const g = ctx.createGain();
    g.gain.setValueAtTime(Math.max(0.0003, vol), t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.bus);
    if (send && this.reverb) {
      const s = ctx.createGain();
      s.gain.value = send;
      g.connect(s).connect(this.reverb);
    }
    src.start(t, Math.random() * 0.18, dur + 0.03);
  },

  kick(t, vol = 0.4) {
    const ctx = this.ctx;
    if (!ctx || !this.bus) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(112, t);
    o.frequency.exponentialRampToValueAtTime(46, t + 0.1);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0003, vol), t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
    o.connect(g).connect(this.bus);
    o.start(t); o.stop(t + 0.28);
    this.noise(t, 0.018, vol * 0.12, 1700, "bandpass");
  },
  rim(t, vol = 0.14) {
    this.noise(t, 0.07, vol, 1700, "bandpass", 0.32);
    this.tone(t, 210, 0.07, "triangle", vol * 0.5, { attack: 0.004, lp: 1300, send: 0.26 });
  },
  hat(t, vol = 0.03) { this.noise(t, 0.034, vol, 7000, "highpass"); }
};
