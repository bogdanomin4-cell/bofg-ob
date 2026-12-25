/* ==========================================================================
   BONKFELL — данные, звук, иконки и общие 3D-ресурсы
   ========================================================================== */
"use strict";

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (min, max) => min + Math.random() * (max - min);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];
const $ = (id) => document.getElementById(id);
const fmtTime = (t) => {
  const s = Math.max(0, Math.floor(t));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

const ARENA_RADIUS = 34;
const RUN_DURATION = 180;
const WAVE_TIME = 20;
const MAX_WAVES = 9;
const VICTORY_LEVEL = 25;
const BOSS_TIMES = [55, 115, 175];
const ENDLESS_BOSS_INTERVAL = 75;
const MAX_ENEMIES = 110;
const MAX_PARTICLES = 240;

/* ------------------------------ Иконки ------------------------------ */
const ICONS = {
  hammer: '<path d="M3 7h11l5 4v4H3z" fill="currentColor"/><path d="M3 7h4v8H3z" fill="#fff" opacity=".35"/><path d="M8.5 15h4l2 6.5h-5.5z" fill="currentColor" opacity=".78"/>',
  boomerang: '<path d="M3.5 4.5c8.5.4 14.6 5 17 15.2l-4.2 1.2c-1.7-6.7-5.6-10.3-13.3-11.9z" fill="currentColor"/><path d="M5 6.8c5.5.6 9.6 3.2 12 8.2" fill="none" stroke="#fff" stroke-width="1.2" opacity=".35" stroke-linecap="round"/>',
  bolt: '<path d="M13.5 1.5 4 13.5h6.2L9 22.5l9.5-12.6h-6.2z" fill="currentColor"/>',
  fire: '<path d="M12.6 2c.6 3.7 4.9 5.2 4.9 10.3A5.6 5.6 0 0 1 12 18a5.6 5.6 0 0 1-5.5-5.7c0-1.8.8-3 1.8-4.6.1 1.7.8 2.7 1.7 3.2-.2-3.2.9-6.2 2.6-8.9z" fill="currentColor"/><path d="M12 12.2c.9 1.3 2 2 2 3.6a2 2 0 0 1-4 0c0-1.2.8-2.2 2-3.6z" fill="#fff" opacity=".45"/>',
  orbit: '<path d="M12 3.5a8.5 8.5 0 1 0 8.3 10.3h-2.6A6 6 0 1 1 12 6.1z" fill="currentColor"/><path d="M17.5 3.5 21 7l-3.5 3.5L14 7z" fill="currentColor"/>',
  sword: '<path d="M4.2 19.8 6 15l9.6-9.6 2.9 2.9L8.9 18z" fill="currentColor"/><path d="M15.2 3.8 19 2l3 3-1.8 3.8z" fill="currentColor" opacity=".8"/>',
  hourglass: '<path d="M5.5 2.5h13v3.2L14 12l4.5 6.3v3.2h-13v-3.2L10 12 5.5 5.7z" fill="currentColor"/><path d="M8.4 5.2h7.2L12 9.5zM12 14.5l3.6 4.3H8.4z" fill="#0b1122" opacity=".65"/>',
  boot: '<path d="M6 2.5h6v9.2l6.5 3.2V20H6z" fill="currentColor"/><path d="M6 18.2h12.5V20H6z" fill="#fff" opacity=".35"/>',
  heart: '<path d="M12 21.2S3.6 16 3.6 9.9A4.7 4.7 0 0 1 12 6.8a4.7 4.7 0 0 1 8.4 3.1c0 6.1-8.4 11.3-8.4 11.3z" fill="currentColor"/>',
  magnet: '<path d="M5 3h4.2v9.2a2.8 2.8 0 0 0 5.6 0V3H19v9.2a7 7 0 0 1-14 0z" fill="currentColor"/><path d="M5 3h4.2v3H5zM14.8 3H19v3h-4.2z" fill="#fff" opacity=".5"/>',
  crit: '<path d="M12 2.2 14.7 8.5 21.5 9.3l-5.1 4.6 1.5 6.7L12 17.2 6.1 20.6l1.5-6.7L2.5 9.3l6.8-.8z" fill="currentColor"/>',
  shield: '<path d="M12 2 20 5v6c0 5-3.4 9-8 11-4.6-2-8-6-8-11V5z" fill="currentColor"/><path d="M12 5v13c3-1.6 5-4.5 5-7.8V7z" fill="#fff" opacity=".25"/>',
  plus: '<path d="M10 3h4v7h7v4h-7v7h-4v-7H3v-4h7z" fill="currentColor"/>',
  coin: '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="M12 6.5v11M9 9.2h4.6a1.9 1.9 0 0 1 0 3.8H10.4a1.9 1.9 0 0 0 0 3.8H15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  chest: '<path d="M3.5 10.5h17V20h-17z" fill="currentColor"/><path d="M3.5 10.5 6 5h12l2.5 5.5z" fill="currentColor" opacity=".75"/><path d="M10.2 12.5h3.6v4.2h-3.6z" fill="#fff" opacity=".55"/>',
  fist: '<path d="M6 11V8a2 2 0 0 1 4 0v2-4a2 2 0 0 1 4 0v4-3a2 2 0 0 1 4 0v3-1a2 2 0 0 1 4 0v5c0 4-3 7-7 7h-1c-3 0-5-1.5-7-4l-2-3a2 2 0 0 1 3-2z" fill="currentColor" transform="translate(-1.5 0) scale(.92)"/>'
};
const iconSvg = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ICONS.bolt}</svg>`;

/* ------------------------------ Герои ------------------------------ */
const HEROES = {
  bjorn: {
    id: "bjorn", name: "БЬОРН", title: "Громобой", icon: "hammer", tool: "hammer", weapon: "hammer",
    hp: 120, speed: 7.6, damage: 1.0, crit: 0.08, pickup: 3.8, color: "#ffc857",
    bonus: "+20% HP • Молот",
    blurb: "Здоровяк с молотом. Бьёт по всем вокруг и прощает ошибки.",
    armor: "#4b6288", accent: "#89a6d4", hair: "#5a3825", skin: "#e8c39a", eye: "#3b5f96", style: "bjorn"
  },
  skyla: {
    id: "skyla", name: "СКАЙЛА", title: "Ветряная", icon: "boomerang", tool: "boomerang", weapon: "boomerang",
    hp: 92, speed: 9.0, damage: 0.95, crit: 0.16, pickup: 4.6, color: "#7bf0b0",
    bonus: "+15% скорость • Бумеранг",
    blurb: "Быстрая охотница. Бумеранг прошивает врагов и возвращается обратно.",
    armor: "#2f6b5f", accent: "#8ee6c8", hair: "#d8a34a", skin: "#f0c9a4", eye: "#2f8f6a", style: "skyla"
  },
  edda: {
    id: "edda", name: "ЭДДА", title: "Громовержец", icon: "bolt", tool: "staff", weapon: "lightning",
    hp: 86, speed: 8.0, damage: 1.15, crit: 0.10, pickup: 4.0, color: "#b59cff",
    bonus: "+15% урон • Молния",
    blurb: "Хрупкая, но смертоносная. Молнии бьют сразу по нескольким целям.",
    armor: "#4a3b7a", accent: "#b59cff", hair: "#e8e3ff", skin: "#d9b28f", eye: "#6a4fd0", style: "edda"
  }
};
const HERO_LIST = Object.values(HEROES);

/* ------------------------------ Оружие ------------------------------ */
const WEAPONS = {
  hammer: {
    id: "hammer", name: "Громобой", short: "Молот", icon: "hammer", color: "#ffc857", rarity: "common", maxLvl: 6,
    desc: "Сокрушительный удар по всем врагам рядом с героем.",
    perk: "+6 к урону, шире удар и быстрее взмах.",
    cooldown: (l) => 0.82 * Math.pow(0.93, l - 1),
    damage: (l) => 14 + 6 * l,
    range: (l) => 3.2 + 0.22 * (l - 1)
  },
  boomerang: {
    id: "boomerang", name: "Ветер-бумеранг", short: "Бумеранг", icon: "boomerang", color: "#7bf0b0", rarity: "rare", maxLvl: 6,
    desc: "Летит сквозь врагов и возвращается к герою. Бьёт дважды за полёт.",
    perk: "+5 к урону, дальше полёт и быстрее возврат.",
    cooldown: (l) => 1.55 * Math.pow(0.94, l - 1),
    damage: (l) => 11 + 5 * l,
    range: (l) => 10.5 + 0.7 * (l - 1),
    count: (l) => 1 + (l >= 4 ? 1 : 0) + (l >= 6 ? 1 : 0)
  },
  lightning: {
    id: "lightning", name: "Искра богов", short: "Молния", icon: "bolt", color: "#9ad7ff", rarity: "rare", maxLvl: 6,
    desc: "Разряд с небес бьёт по ближайшим врагам. На 2/4/6 уровне — ещё одна цель.",
    perk: "+9 к урону и чаще разряды.",
    cooldown: (l) => 2.15 * Math.pow(0.94, l - 1),
    damage: (l) => 18 + 9 * l,
    targets: (l) => 1 + Math.floor(l / 2),
    range: 15
  },
  orbit: {
    id: "orbit", name: "Клинки вихря", short: "Клинки", icon: "orbit", color: "#62e9ff", rarity: "rare", maxLvl: 6,
    desc: "Светящиеся клинки кружат вокруг героя и рубят всё, что подходит близко.",
    perk: "+3 к урону и шире орбита. На 2/4/6 уровне — ещё один клинок.",
    cooldown: () => 0,
    damage: (l) => 7 + 3 * l,
    count: (l) => 2 + Math.floor(l / 2),
    radius: (l) => 3.3 + 0.12 * (l - 1),
    hitCd: 0.55
  },
  fireball: {
    id: "fireball", name: "Огненный шар", short: "Огонь", icon: "fire", color: "#ff7a45", rarity: "epic", maxLvl: 6,
    desc: "Самонаводящийся шар врезается во врага и взрывается по площади.",
    perk: "+8 к урону и больше радиус взрыва. На 3/5 уровне — ещё один шар.",
    cooldown: (l) => 1.9 * Math.pow(0.95, l - 1),
    damage: (l) => 16 + 8 * l,
    count: (l) => 1 + Math.floor((l - 1) / 2),
    radius: (l) => 2.2 + 0.12 * (l - 1)
  }
};
const WEAPON_LIST = Object.values(WEAPONS);

/* ------------------------------ Пассивные дары ------------------------------ */
const PASSIVES = {
  might: { id: "might", name: "Ярость", desc: "+15% ко всему урону.", max: 5, rarity: "common", color: "#ff8a3d", icon: "sword", apply: (p) => { p.damageMult *= 1.15; } },
  haste: { id: "haste", name: "Разгон", desc: "+9% к скорости атаки.", max: 5, rarity: "common", color: "#ffd166", icon: "hourglass", apply: (p) => { p.attackSpeedMult *= 1.09; } },
  boots: { id: "boots", name: "Быстрые ноги", desc: "+7% к скорости передвижения.", max: 5, rarity: "rare", color: "#7bf0b0", icon: "boot", apply: (p) => { p.moveSpeed *= 1.07; } },
  vitality: { id: "vitality", name: "Здоровяк", desc: "+20 к макс. HP и сразу +20 HP.", max: 5, rarity: "common", color: "#8dffb8", icon: "heart", apply: (p) => { p.maxHp += 20; p.hp = Math.min(p.maxHp, p.hp + 20); } },
  magnet: { id: "magnet", name: "Магнетизм", desc: "+25% к радиусу сбора кристаллов.", max: 5, rarity: "common", color: "#62e9ff", icon: "magnet", apply: (p) => { p.pickupRadius *= 1.25; } },
  crit: { id: "crit", name: "Хладнокровие", desc: "+6% к шансу критического удара.", max: 5, rarity: "rare", color: "#ffe08a", icon: "crit", apply: (p) => { p.critChance = Math.min(0.75, p.critChance + 0.06); } },
  armor: { id: "armor", name: "Толстая шкура", desc: "-7% получаемого урона.", max: 5, rarity: "rare", color: "#a9c6e8", icon: "shield", apply: (p) => { p.armor *= 0.93; } },
  regen: { id: "regen", name: "Живучесть", desc: "+0.6 HP в секунду.", max: 5, rarity: "epic", color: "#8dffb8", icon: "plus", apply: (p) => { p.regen += 0.6; } },
  greed: { id: "greed", name: "Золотая жила", desc: "+20% золота с врагов.", max: 5, rarity: "common", color: "#ffc857", icon: "coin", apply: (p) => { p.goldMult += 0.2; } }
};
const RARITY_WEIGHT = { common: 10, rare: 5.5, epic: 2.8, legendary: 1 };
const RARITY_LABEL = { common: "Обычное", rare: "Редкое", epic: "Эпик", legendary: "Легенда" };

/* ------------------------------ Кузница ------------------------------ */
const META_UPGRADES = [
  { id: "vitality", name: "Живучесть", desc: "+15 к максимальному здоровью за уровень.", max: 5, baseCost: 50, costMul: 1.65, icon: "heart", color: "#ff6b78" },
  { id: "might", name: "Мощь", desc: "+8% ко всему урону за уровень.", max: 5, baseCost: 60, costMul: 1.65, icon: "sword", color: "#ff8a3d" },
  { id: "agility", name: "Ловкость", desc: "+4% к скорости бега за уровень.", max: 5, baseCost: 55, costMul: 1.65, icon: "boot", color: "#7bf0b0" },
  { id: "magnet", name: "Чутьё", desc: "+15% к радиусу сбора кристаллов за уровень.", max: 5, baseCost: 45, costMul: 1.6, icon: "magnet", color: "#62e9ff" },
  { id: "fortune", name: "Удача", desc: "+12% золота и +4% шанса крита за уровень.", max: 5, baseCost: 65, costMul: 1.7, icon: "crit", color: "#ffe08a" },
  { id: "revive", name: "Второе дыхание", desc: "+1 возрождение за забег с половиной здоровья.", max: 2, baseCost: 180, costMul: 2.2, icon: "plus", color: "#8dffb8" }
];
const metaCost = (def, lvl) => Math.round((def.baseCost * Math.pow(def.costMul, lvl)) / 5) * 5;

/* ------------------------------ Враги ------------------------------ */
const ENEMY_DEFS = {
  slime: { type: "slime", name: "Слизень", hp: 18, speed: 2.8, radius: 0.72, dmg: 8, xp: 2, score: 12, scale: 0.95, hover: 0, color: "#72d65a" },
  skeleton: { type: "skeleton", name: "Скелет", hp: 36, speed: 2.35, radius: 0.8, dmg: 10, xp: 3, score: 18, scale: 1.0, hover: 0, color: "#d8d3c8" },
  bat: { type: "bat", name: "Летун", hp: 14, speed: 4.2, radius: 0.6, dmg: 7, xp: 2, score: 15, scale: 0.9, hover: 0, color: "#a070ff" },
  golem: { type: "golem", name: "Голем", hp: 170, speed: 1.45, radius: 0.95, dmg: 18, xp: 12, score: 90, scale: 1.45, hover: 0, color: "#8a8f98" }
};

/* ------------------------------ Звук (WebAudio) ------------------------------ */
const SFX = {
  ctx: null, master: null, sfxBus: null, musicBus: null, muted: false, noiseBuf: null,
  sfxVol: 0.85, musicVol: 0.6,
  ensure() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!this.ctx) {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.9;
      this.master.connect(this.ctx.destination);
      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = this.sfxVol;
      this.sfxBus.connect(this.master);
      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = this.musicVol;
      this.musicBus.connect(this.master);
    }
    if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
    if (typeof Music !== "undefined" && Music.attach) Music.attach();
  },
  setVolumes(sfxVol, musicVol) {
    this.sfxVol = clamp(sfxVol, 0, 1);
    this.musicVol = clamp(musicVol, 0, 1);
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    try {
      if (this.sfxBus) this.sfxBus.gain.setTargetAtTime(this.sfxVol, t, 0.04);
      if (this.musicBus) this.musicBus.gain.setTargetAtTime(this.musicVol, t, 0.04);
    } catch { /* ignore */ }
  },
  tone(freq = 220, dur = 0.12, type = "square", vol = 0.08, slide = null, when = 0) {
    if (this.muted) return;
    this.ensure();
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(30, freq), t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.sfxBus || this.master);
    o.start(t);
    o.stop(t + dur + 0.03);
  },
  noise(dur = 0.15, vol = 0.06, freq = 1200, when = 0, type = "lowpass", freqEnd = null) {
    if (this.muted) return;
    this.ensure();
    if (!this.ctx || !this.master) return;
    if (!this.noiseBuf) {
      const len = Math.floor(this.ctx.sampleRate * 0.5);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
    }
    const t = this.ctx.currentTime + when;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (freqEnd) f.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(Math.max(0.0002, vol), t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.sfxBus || this.master);
    src.start(t);
    src.stop(t + dur + 0.03);
  },
  swing() { this.noise(0.1, 0.045, 900, 0, "bandpass"); this.tone(300, 0.08, "sine", 0.025, 130); },
  whoosh() { this.noise(0.24, 0.05, 360, 0, "bandpass", 1900); this.tone(120, 0.22, "sine", 0.03, 300); },
  smash() {
    this.tone(96, 0.3, "sawtooth", 0.12, 34);
    this.tone(56, 0.36, "triangle", 0.11, 27, 0.02);
    this.noise(0.24, 0.11, 460);
    this.noise(0.06, 0.055, 2600, 0.01, "highpass");
  },
  bonk() { this.tone(125, 0.16, "sawtooth", 0.1, 48); this.tone(72, 0.2, "triangle", 0.09, 36, 0.015); this.noise(0.12, 0.08, 700); },
  hit() { this.tone(210, 0.05, "square", 0.032, 120); },
  kill() { this.tone(150, 0.11, "triangle", 0.055, 60); this.noise(0.1, 0.045, 1500, 0, "bandpass"); },
  pickup() { this.tone(880, 0.07, "sine", 0.035, 1250); },
  coin() { this.tone(1320, 0.06, "square", 0.028, 1760); this.tone(1760, 0.09, "square", 0.022, 2200, 0.05); },
  heal() { [520, 660, 880].forEach((f, i) => this.tone(f, 0.12, "sine", 0.05, f * 1.04, i * 0.07)); },
  level() { [440, 660, 880, 1100].forEach((f, i) => this.tone(f, 0.14, "square", 0.045, f * 1.02, i * 0.07)); },
  hurt() { this.tone(150, 0.17, "sawtooth", 0.085, 55); this.noise(0.1, 0.05, 500); },
  die() { this.tone(190, 0.5, "sawtooth", 0.08, 35); this.tone(90, 0.65, "triangle", 0.06, 25, 0.05); },
  chest() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.13, "triangle", 0.06, f * 1.01, i * 0.06)); this.noise(0.25, 0.025, 4000, 0.15, "highpass"); },
  thunder() { this.noise(0.26, 0.11, 1900, 0, "bandpass"); this.tone(95, 0.22, "sawtooth", 0.08, 38); },
  explode() { this.noise(0.3, 0.12, 650); this.tone(85, 0.26, "triangle", 0.1, 34); },
  dash() { this.noise(0.15, 0.045, 1300, 0, "bandpass"); this.tone(520, 0.12, "sine", 0.028, 180); },
  boss() { this.tone(70, 0.7, "sawtooth", 0.11, 38); this.tone(105, 0.6, "square", 0.05, 55, 0.08); this.noise(0.5, 0.07, 320); },
  revive() { [392, 523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.18, "triangle", 0.06, f * 1.01, i * 0.07)); },
  buy() { this.tone(660, 0.08, "square", 0.04, 880); this.tone(990, 0.12, "triangle", 0.05, 1320, 0.07); },
  victory() { [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => this.tone(f, 0.24, "triangle", 0.07, f * 1.01, i * 0.11)); this.noise(0.5, 0.03, 5000, 0.3, "highpass"); }
};

/* ------------------------------ Настройки ------------------------------ */
const DEFAULT_SETTINGS = {
  music: true, musicVol: 60, sfxVol: 85,
  shake: true, damageNumbers: true, particles: true, shadows: true, flashes: true, fps: false
};
const SETTINGS_DEFS = [
  { key: "music", type: "toggle", name: "Фоновая музыка", desc: "Процедурный саундтрек: меню, бой и боссы." },
  { key: "musicVol", type: "range", name: "Громкость музыки", desc: "Отдельная громкость саундтрека.", dimWhen: "music" },
  { key: "sfxVol", type: "range", name: "Громкость эффектов", desc: "Удары, взрывы, подбор предметов." },
  { key: "shake", type: "toggle", name: "Тряска камеры", desc: "Отдача от ударов, боссов и взрывов." },
  { key: "damageNumbers", type: "toggle", name: "Цифры урона", desc: "Всплывающие числа урона над врагами." },
  { key: "particles", type: "toggle", name: "Частицы и искры", desc: "Выключи, если игра тормозит на слабом ПК." },
  { key: "shadows", type: "toggle", name: "Тени", desc: "Мягкие тени от солнца на арене." },
  { key: "flashes", type: "toggle", name: "Экранные вспышки", desc: "Красная рамка при уроне и низком здоровье." },
  { key: "fps", type: "toggle", name: "Счётчик FPS", desc: "Показывать кадры в секунду в HUD." }
];

/* ------------------------------ Текстуры и общие 3D-ресурсы ------------------------------ */
const TEX = {};
function makeCanvas(w, h, draw) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  return c;
}
function makeTex(w, h, draw, opts = {}) {
  const t = new THREE.CanvasTexture(makeCanvas(w, h, draw));
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.wrapS = opts.wrapS ?? THREE.RepeatWrapping;
  t.wrapT = opts.wrapT ?? THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  if (opts.repeat) t.repeat.set(opts.repeat[0], opts.repeat[1]);
  return t;
}
function grassTex() {
  return TEX.grass || (TEX.grass = makeTex(64, 64, (ctx) => {
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
      const n = Math.abs((Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1);
      let r = 58, g = 120, b = 54;
      if (n > 0.8) { r = 78; g = 150; b = 66; }
      else if (n > 0.58) { r = 48; g = 104; b = 45; }
      else if (n > 0.36) { r = 64; g = 130; b = 57; }
      if ((x * 7 + y * 13) % 61 === 0) { r = 228; g = 206; b = 92; }
      else if ((x * 5 + y * 11) % 67 === 0) { r = 236; g = 234; b = 224; }
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(x, y, 1, 1);
    }
  }, { repeat: [20, 20] }));
}
/* Лицо рисуется только для передней пластины головы. style: bjorn | skyla | edda */
function faceTex(skin = "#e8c39a", eye = "#1a1a2a", style = "") {
  const k = "face_" + skin + "_" + eye + "_" + style; if (TEX[k]) return TEX[k];
  return TEX[k] = makeTex(32, 32, (ctx) => {
    ctx.fillStyle = skin; ctx.fillRect(0, 0, 32, 32);
    // лёгкая тень у висков и румянец
    ctx.fillStyle = "rgba(120,70,50,0.14)";
    ctx.fillRect(0, 0, 3, 32); ctx.fillRect(29, 0, 3, 32); ctx.fillRect(0, 0, 32, 2);
    ctx.fillStyle = "rgba(214,110,92,0.26)";
    ctx.fillRect(5, 19, 5, 3); ctx.fillRect(22, 19, 5, 3);
    // брови
    const brow = style === "edda" ? "#b9b0e0" : style === "skyla" ? "#9a5f24" : "#3d2416";
    ctx.fillStyle = brow;
    if (style === "bjorn") {
      ctx.fillRect(6, 8, 9, 3); ctx.fillRect(17, 8, 9, 3);
      ctx.fillRect(8, 11, 5, 1.4); ctx.fillRect(19, 11, 5, 1.4);
    } else if (style === "skyla") {
      ctx.fillRect(7, 9, 8, 1.8); ctx.fillRect(17, 9, 8, 1.8);
      ctx.fillRect(22, 7, 3, 1.6);
    } else {
      ctx.fillRect(7, 9, 8, 1.6); ctx.fillRect(17, 9, 8, 1.6);
      ctx.fillRect(9, 7.4, 4, 1.2); ctx.fillRect(19, 7.4, 4, 1.2);
    }
    // глаза: белок, радужка, зрачок, блик
    for (const ex of [10.5, 21.5]) {
      ctx.fillStyle = "#ffffff"; ctx.fillRect(ex - 3.5, 12.5, 7, 5.5);
      ctx.fillStyle = eye; ctx.fillRect(ex - 2, 12.8, 4, 5);
      ctx.fillStyle = "#10101c"; ctx.fillRect(ex - 0.9, 14.2, 2.2, 2.8);
      ctx.fillStyle = "#ffffff"; ctx.fillRect(ex - 1.9, 13, 1.6, 1.6);
      if (style === "skyla") {
        ctx.fillStyle = "#3a2418"; ctx.fillRect(ex - 4.6, 11.6, 2, 1.5); ctx.fillRect(ex + 2.6, 11.6, 2, 1.5);
      }
    }
    // нос
    ctx.fillStyle = "rgba(135,80,58,0.5)";
    ctx.fillRect(15, 17, 2, 4); ctx.fillRect(13.6, 20.6, 4.8, 1.4);
    // рот и усы/борода
    if (style === "bjorn") {
      ctx.fillStyle = "#6d2f2a"; ctx.fillRect(11, 25, 10, 2.4);
      ctx.fillStyle = "#fff4da"; ctx.fillRect(12.6, 24.2, 6.8, 1.5);
    } else if (style === "skyla") {
      ctx.fillStyle = "#a83a48"; ctx.fillRect(12, 24.6, 8, 2); ctx.fillRect(11, 23.8, 2, 1.4); ctx.fillRect(19, 23.8, 2, 1.4);
    } else {
      ctx.fillStyle = "#8a3a46"; ctx.fillRect(13, 25, 6, 1.8); ctx.fillRect(12, 24, 1.8, 1.4); ctx.fillRect(18.2, 24, 1.8, 1.4);
    }
  }, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping });
}
function armorTex(base = "#5a6a86", accent = "#8ea0bf") {
  const k = "armor_" + base + "_" + accent; if (TEX[k]) return TEX[k];
  return TEX[k] = makeTex(16, 16, (ctx) => {
    ctx.fillStyle = base; ctx.fillRect(0, 0, 16, 16);
    for (let y = 0; y < 16; y += 4) for (let x = 0; x < 16; x += 4) {
      ctx.fillStyle = ((x + y) / 4) % 2 === 0 ? accent : base;
      ctx.fillRect(x, y, 4, 4);
      ctx.fillStyle = "#ffffff18"; ctx.fillRect(x, y, 4, 1);
      ctx.fillStyle = "#00000025"; ctx.fillRect(x, y + 3, 4, 1);
    }
  }, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping });
}
function monsterTex(base = "#6a8a4a", dark = "#355028") {
  const k = "mon_" + base + "_" + dark; if (TEX[k]) return TEX[k];
  return TEX[k] = makeTex(16, 16, (ctx) => {
    ctx.fillStyle = base; ctx.fillRect(0, 0, 16, 16);
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? dark : "#ffffff12";
      ctx.fillRect((Math.random() * 16) | 0, (Math.random() * 16) | 0, 1, 1);
    }
  }, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping });
}
function stoneTex() {
  if (TEX.stone) return TEX.stone;
  return TEX.stone = makeTex(16, 16, (ctx) => {
    ctx.fillStyle = "#7a7f86"; ctx.fillRect(0, 0, 16, 16);
    for (let i = 0; i < 50; i++) {
      const v = 90 + ((Math.random() * 50) | 0);
      ctx.fillStyle = `rgb(${v},${v + 2},${v + 8})`;
      ctx.fillRect((Math.random() * 16) | 0, (Math.random() * 16) | 0, 2, 2);
    }
    ctx.fillStyle = "#00000020";
    ctx.fillRect(0, 0, 16, 1); ctx.fillRect(0, 15, 16, 1); ctx.fillRect(0, 0, 1, 16); ctx.fillRect(15, 0, 1, 16);
  }, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping });
}
function skyTex() {
  if (TEX.sky) return TEX.sky;
  return TEX.sky = makeTex(8, 128, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#3f8fd6");
    g.addColorStop(0.42, "#7cc3ee");
    g.addColorStop(0.72, "#c8ecff");
    g.addColorStop(1, "#f2f6d8");
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  }, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping });
}

const Assets = {
  ready: false,
  geo: {}, mat: {},
  init() {
    if (this.ready) return;
    this.ready = true;
    const g = this.geo, m = this.mat;
    g.box = new THREE.BoxGeometry(1, 1, 1);
    g.sphere = new THREE.SphereGeometry(1, 10, 8);
    g.octa = new THREE.OctahedronGeometry(1, 0);
    g.cone = new THREE.ConeGeometry(1, 1, 6);
    g.cyl = new THREE.CylinderGeometry(1, 1, 1, 8);
    g.ring = new THREE.RingGeometry(0.84, 1.0, 36);
    g.circle = new THREE.CircleGeometry(1, 18);
    g.torus = new THREE.TorusGeometry(1, 0.03, 6, 48);
    g.torusThick = new THREE.TorusGeometry(1, 0.09, 8, 28);
    g.facePlane = new THREE.PlaneGeometry(0.6, 0.56);

    m.grass = new THREE.MeshLambertMaterial({ map: grassTex() });
    m.trunk = new THREE.MeshLambertMaterial({ color: 0x7a4f2d });
    m.leaves = new THREE.MeshLambertMaterial({ map: monsterTex("#5fa04a", "#3d7a33") });
    m.leaves2 = new THREE.MeshLambertMaterial({ map: monsterTex("#4f8f52", "#356b3c") });
    m.rock = new THREE.MeshLambertMaterial({ map: stoneTex() });
    m.rune = new THREE.MeshBasicMaterial({ color: 0x8ff7ff });
    m.runeDim = new THREE.MeshLambertMaterial({ color: 0x596782, emissive: 0x163848, emissiveIntensity: 0.8 });
    m.flowerY = new THREE.MeshBasicMaterial({ color: 0xffd166 });
    m.flowerW = new THREE.MeshBasicMaterial({ color: 0xfff4da });
    m.flowerP = new THREE.MeshBasicMaterial({ color: 0xff8fb3 });

    m.slime = new THREE.MeshLambertMaterial({ map: monsterTex("#72d65a", "#3d8a33") });
    m.skeleton = new THREE.MeshLambertMaterial({ map: monsterTex("#e3ded2", "#a8a296") });
    m.boneDark = new THREE.MeshLambertMaterial({ color: 0x77726a });
    m.bat = new THREE.MeshLambertMaterial({ map: monsterTex("#8b5cf6", "#4c2a9a") });
    m.batWing = new THREE.MeshLambertMaterial({ color: 0x5b35b8, side: THREE.DoubleSide });
    m.golem = new THREE.MeshLambertMaterial({ map: monsterTex("#8a8f98", "#5b616a") });
    m.golemDark = new THREE.MeshLambertMaterial({ color: 0x4c515b });
    m.eyeDark = new THREE.MeshBasicMaterial({ color: 0x15151c });
    m.eyeRed = new THREE.MeshBasicMaterial({ color: 0xff4a5a });
    m.eyeGold = new THREE.MeshBasicMaterial({ color: 0xffc857 });
    m.crown = new THREE.MeshLambertMaterial({ color: 0xffc857, emissive: 0x7a4a00, emissiveIntensity: 0.5 });
    m.shadow = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.2, depthWrite: false });

    m.xp = new THREE.MeshLambertMaterial({ color: 0x7df0ff, emissive: 0x2ad0ff, emissiveIntensity: 0.95 });
    m.heart = new THREE.MeshLambertMaterial({ color: 0xff5c7a, emissive: 0x8a1230, emissiveIntensity: 0.8 });
    m.coin = new THREE.MeshLambertMaterial({ color: 0xffc857, emissive: 0x6b4300, emissiveIntensity: 0.7 });
    m.magnet = new THREE.MeshLambertMaterial({ color: 0x5bc8ff, emissive: 0x1a6a9a, emissiveIntensity: 0.8 });
    m.chestWood = new THREE.MeshLambertMaterial({ color: 0x9a6338 });
    m.chestGold = new THREE.MeshLambertMaterial({ color: 0xffc857, emissive: 0x5a3a00, emissiveIntensity: 0.45 });
    m.chestDark = new THREE.MeshLambertMaterial({ color: 0x4a2e1c });

    m.boomerang = new THREE.MeshLambertMaterial({ color: 0x7bf0b0, emissive: 0x1f8f5f, emissiveIntensity: 0.65 });
    m.fire = new THREE.MeshBasicMaterial({ color: 0xff8a3d });
    m.fireCore = new THREE.MeshBasicMaterial({ color: 0xfff0a0 });
    m.orbit = new THREE.MeshLambertMaterial({ color: 0x62e9ff, emissive: 0x1a8fb0, emissiveIntensity: 0.8 });
    m.orbitCore = new THREE.MeshBasicMaterial({ color: 0xe8fdff });

    m.wood = new THREE.MeshLambertMaterial({ color: 0x8a5a2d });
    m.stone = new THREE.MeshLambertMaterial({ map: stoneTex() });
    m.gold = new THREE.MeshLambertMaterial({ color: 0xffcf6d, emissive: 0x4a2f00, emissiveIntensity: 0.3 });
    m.orb = new THREE.MeshBasicMaterial({ color: 0xaef0ff });
    m.orbPurple = new THREE.MeshBasicMaterial({ color: 0xd9c8ff });
    m.belt = new THREE.MeshLambertMaterial({ color: 0x2f3445 });
    m.boot = new THREE.MeshLambertMaterial({ color: 0x5b3a28 });
  }
};

function boxMesh(mat, w, h, d, x = 0, y = 0, z = 0, shadow = true) {
  const mesh = new THREE.Mesh(Assets.geo.box, mat);
  mesh.scale.set(w, h, d);
  mesh.position.set(x, y, z);
  mesh.castShadow = shadow;
  mesh.receiveShadow = false;
  return mesh;
}
function sphereMesh(mat, r, x = 0, y = 0, z = 0, shadow = false) {
  const mesh = new THREE.Mesh(Assets.geo.sphere, mat);
  mesh.scale.setScalar(r);
  mesh.position.set(x, y, z);
  mesh.castShadow = shadow;
  return mesh;
}
function coneMesh(mat, r, h, x = 0, y = 0, z = 0, shadow = false) {
  const mesh = new THREE.Mesh(Assets.geo.cone, mat);
  mesh.scale.set(r, h, r);
  mesh.position.set(x, y, z);
  mesh.castShadow = shadow;
  return mesh;
}
function shadowMesh(r) {
  const s = new THREE.Mesh(Assets.geo.circle, Assets.mat.shadow);
  s.rotation.x = -Math.PI / 2;
  s.scale.setScalar(r);
  s.position.y = 0.025;
  s.renderOrder = 1;
  return s;
}
