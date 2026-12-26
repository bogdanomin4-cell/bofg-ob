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

const ARENA_RADIUS = 67.5;
const RUN_DURATION = 180;
const WAVE_TIME = 20;
const MAX_WAVES = 9;
const STAGE_DURATION = RUN_DURATION;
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
  fist: '<path d="M6 11V8a2 2 0 0 1 4 0v2-4a2 2 0 0 1 4 0v4-3a2 2 0 0 1 4 0v3-1a2 2 0 0 1 4 0v5c0 4-3 7-7 7h-1c-3 0-5-1.5-7-4l-2-3a2 2 0 0 1 3-2z" fill="currentColor" transform="translate(-1.5 0) scale(.92)"/>',
  // Новые иконки: оружие и способности героев из Go Next!
  cointoss: '<circle cx="12" cy="12" r="7.4" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="M12 7.6v8.8M9.5 10.3h3.9a1.7 1.7 0 0 1 0 3.4h-2.8a1.7 1.7 0 0 0 0 3.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M2.4 7.2 5 5M2 16.8 4.6 19M21.6 7.2 19 5M22 16.8 19.4 19" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" opacity=".55"/>',
  flask: '<path d="M9 2.5h6v2h-1v3.1l4.6 8.7A2.6 2.6 0 0 1 16.3 20H7.7a2.6 2.6 0 0 1-2.3-3.7L10 7.6V4.5H9z" fill="currentColor"/><path d="M8.1 14.4h7.8l1.8 3.2a1.2 1.2 0 0 1-1 1.9H7.4a1.2 1.2 0 0 1-1-1.9z" fill="#0b1122" opacity=".45"/><circle cx="10.8" cy="16.8" r="1" fill="#fff" opacity=".7"/><circle cx="13.7" cy="15.6" r=".7" fill="#fff" opacity=".6"/>',
  spear: '<path d="M12 1.4 15.8 8l-2.8 1.4v8.2l5.4 2.6v1.8L12 20.2 5.6 22v-1.8L11 17.6V9.4L8.2 8z" fill="currentColor"/><path d="M12 4.4v14.8" stroke="#fff" stroke-width="1.1" opacity=".35"/>',
  poison: '<path d="M12 2.2c3.2 4.1 6.6 7.2 6.6 11.6A6.6 6.6 0 0 1 12 20.4a6.6 6.6 0 0 1-6.6-6.6C5.4 9.4 8.8 6.3 12 2.2z" fill="currentColor"/><circle cx="9.8" cy="13" r="1.5" fill="#0b1122" opacity=".6"/><circle cx="14.2" cy="13" r="1.5" fill="#0b1122" opacity=".6"/><path d="M10 16.6h4l-.6 1.6h-2.8z" fill="#0b1122" opacity=".6"/>',
  jump: '<path d="M12 2.6 18.2 9h-4.4v7.2h-3.6V9H5.8z" fill="currentColor"/><path d="M4.5 19.2h15v2.2h-15z" fill="currentColor" opacity=".55"/>',
  curse: '<path d="M12 2 21 19.5H3z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="M12 8.2v5.6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="16.6" r="1.3" fill="currentColor"/>',
  quake: '<path d="M2 15.5 6.2 11l3.4 3.2L12 9l2.4 4.6L17.4 11 22 15.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M3 19h18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  tornado: '<path d="M4 5h16l-3 3.6H7zM6.4 10h11.2l-2.6 3H9zM9.4 14.6h5.2L12 21z" fill="currentColor"/>',
  storm: '<path d="M7.2 15.2a4.2 4.2 0 0 1 .6-8.3 5.6 5.6 0 0 1 10.6 1.7 3.4 3.4 0 0 1-.4 6.6z" fill="currentColor" opacity=".65"/><path d="M12.8 11.4 9 16.6h2.8l-1 4.6 4.2-5.8h-3z" fill="currentColor"/>'
};
const iconSvg = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ICONS.bolt}</svg>`;

/* ------------------------------ Герои ------------------------------ */
// Каждый герой, как в Go Next!: своё стартовое оружие, пассивка (mods) и активная способность (ability).
// mods применяются в applyHeroStats: hp, damage, crit, moveMult, armorTake, goldMult, pickupMult, regen, dashCdMult, cdrMult.
const HEROES = {
  bjorn: {
    id: "bjorn", name: "БЬОРН", title: "Громобой", icon: "hammer", tool: "hammer", weapon: "hammer",
    hp: 120, speed: 7.6, damage: 1.0, crit: 0.08, pickup: 3.8, color: "#ffc857",
    bonus: "+20% HP • Молот • Толстокожий",
    blurb: "Здоровяк с молотом. Бьёт по всем вокруг и прощает ошибки.",
    armor: "#4b6288", accent: "#89a6d4", hair: "#5a3825", skin: "#e8c39a", eye: "#3b5f96", style: "bjorn",
    mods: { armorTake: 0.86 },
    passive: { name: "Толстокожий", desc: "-14% получаемого урона" },
    ability: { id: "quake", name: "Землетрясение", desc: "Сокрушительный удар по земле: отбрасывает и оглушает всех врагов вокруг.", cooldown: 11, icon: "quake" }
  },
  skyla: {
    id: "skyla", name: "СКАЙЛА", title: "Ветряная", icon: "boomerang", tool: "boomerang", weapon: "boomerang",
    hp: 92, speed: 9.0, damage: 0.95, crit: 0.16, pickup: 4.6, color: "#7bf0b0",
    bonus: "+15% скорость • Бумеранг • Рывок",
    blurb: "Быстрая охотница. Бумеранг прошивает врагов и возвращается обратно.",
    armor: "#2f6b5f", accent: "#8ee6c8", hair: "#d8a34a", skin: "#f0c9a4", eye: "#2f8f6a", style: "skyla",
    mods: { moveMult: 1.1, dashCdMult: 0.72 },
    passive: { name: "Ветрогонка", desc: "+10% скорость бега, рывок быстрее" },
    ability: { id: "tornado", name: "Ветряной смерч", desc: "Запускает смерч вперёд: он затягивает врагов и режет их.", cooldown: 12, icon: "tornado" }
  },
  edda: {
    id: "edda", name: "ЭДДА", title: "Громовержец", icon: "bolt", tool: "staff", weapon: "lightning",
    hp: 86, speed: 8.0, damage: 1.15, crit: 0.10, pickup: 4.0, color: "#b59cff",
    bonus: "+15% урон • Молния • Чаще способность",
    blurb: "Хрупкая, но смертоносная. Молнии бьют сразу по нескольким целям.",
    armor: "#4a3b7a", accent: "#b59cff", hair: "#e8e3ff", skin: "#d9b28f", eye: "#6a4fd0", style: "edda",
    mods: { crit: 0.06, cdrMult: 0.85 },
    passive: { name: "Громоотвод", desc: "+6% крит, способность быстрее" },
    ability: { id: "storm", name: "Гроза", desc: "Серия молний с неба бьёт по случайным врагам вокруг героя.", cooldown: 12, icon: "bolt" }
  },
  don: {
    id: "don", name: "ДОН БОНК", title: "Джентльмен удачи", icon: "cointoss", tool: "coin", weapon: "coin",
    hp: 96, speed: 8.6, damage: 1.0, crit: 0.18, pickup: 4.2, color: "#ffd166",
    bonus: "+18% крит • Монетка • +25% золота",
    blurb: "Гангстер, решающий всё жребием. Монетка рикошетит по врагам, а «Орёл или решка» может озолотить — или взорвать всё вокруг.",
    armor: "#6b2f3a", accent: "#ffd166", hair: "#2a1c1a", skin: "#e6bd95", eye: "#7a4a1f", style: "don",
    mods: { crit: 0.06, goldMult: 1.25 },
    passive: { name: "Удача игрока", desc: "+6% крит, +25% золота" },
    ability: { id: "cointoss", name: "Орёл или решка", desc: "Подбрасывает монету: орёл лечит и усиливает крит, решка взрывает врагов золотым дождём.", cooldown: 14, icon: "cointoss" }
  },
  zeus: {
    id: "zeus", name: "ЗЕВУС", title: "Качок Олимпа", icon: "spear", tool: "spear", weapon: "spear",
    hp: 124, speed: 7.9, damage: 1.1, crit: 0.08, pickup: 3.8, color: "#8fd3ff",
    bonus: "+10% урон • Копьё-молния • +20 HP",
    blurb: "Зевс из 80-х: гантели, гром и идеальный пресс. Копьё-молния прошивает врагов насквозь, а «Гнев Олимпа» устраивает грозу.",
    armor: "#2d5d8c", accent: "#ffe08a", hair: "#f2e7c4", skin: "#e8c39a", eye: "#3fa9ff", style: "zeus",
    mods: { damage: 1.08, hp: 20 },
    passive: { name: "Культурист", desc: "+20 HP, +8% урона" },
    ability: { id: "olympus", name: "Гнев Олимпа", desc: "Обрушивает удары грома на врагов вокруг и оглушает их.", cooldown: 13, icon: "storm" }
  },
  mor: {
    id: "mor", name: "МОР", title: "Чумной доктор", icon: "flask", tool: "flask", weapon: "flask",
    hp: 90, speed: 8.4, damage: 1.05, crit: 0.1, pickup: 4.7, color: "#9df07a",
    bonus: "+10% урон • Яд • Реген",
    blurb: "Маска с клювом, склянка с заразой и железные нервы. Ядовитые лужи замедляют и разъедают орду, а «Моровая вспышка» травит всех вокруг.",
    armor: "#2f3d36", accent: "#9df07a", hair: "#1b2320", skin: "#d8c9b0", eye: "#9df07a", style: "mor",
    mods: { pickupMult: 1.15, regen: 0.5, damage: 1.05 },
    passive: { name: "Иммунитет", desc: "+0.5 HP/с, +15% радиус сбора" },
    ability: { id: "nova", name: "Моровая вспышка", desc: "Волна чумы отравляет, замедляет и отбрасывает всех врагов рядом.", cooldown: 12, icon: "poison" }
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
  },
  coin: {
    id: "coin", name: "Гульден удачи", short: "Монетка", icon: "cointoss", color: "#ffd166", rarity: "rare", maxLvl: 6,
    desc: "Монетка летит к врагу и рикошетит от него к следующему. Каждый отскок — ещё один удар.",
    perk: "+5 к урону и +1 рикошет (на 3 и 5 уровне).",
    cooldown: (l) => 1.5 * Math.pow(0.94, l - 1),
    damage: (l) => 9 + 5 * l,
    bounces: (l) => 2 + Math.floor(l / 2),
    range: 14
  },
  spear: {
    id: "spear", name: "Копьё Олимпа", short: "Копьё", icon: "spear", color: "#8fd3ff", rarity: "rare", maxLvl: 6,
    desc: "Копьё-молния прошивает врагов насквозь и перескакивает разрядом на соседей.",
    perk: "+7 к урону и дальше бросок. На 4 уровне — второе копьё.",
    cooldown: (l) => 1.75 * Math.pow(0.94, l - 1),
    damage: (l) => 13 + 7 * l,
    count: (l) => 1 + (l >= 4 ? 1 : 0),
    range: 17
  },
  flask: {
    id: "flask", name: "Чумная склянка", short: "Склянка", icon: "flask", color: "#9df07a", rarity: "rare", maxLvl: 6,
    desc: "Бросает склянку с заразой: лужа на земле травит и замедляет врагов.",
    perk: "+3 к урону в тик, больше радиус и время лужи. На 4 уровне — вторая склянка.",
    cooldown: (l) => 2.3 * Math.pow(0.95, l - 1),
    damage: (l) => 5 + 3 * l,
    count: (l) => 1 + (l >= 4 ? 1 : 0),
    radius: (l) => 2.6 + 0.16 * (l - 1),
    poolLife: (l) => 3.0 + 0.3 * l,
    range: 14
  }
};
const WEAPON_LIST = Object.values(WEAPONS);

/* Эволюции оружия (как в Go Next!): открываются карточкой, когда оружие прокачано до максимума. */
const EVOLUTIONS = {
  hammer: { name: "БОНК-БУРЯ", short: "Буря", icon: "quake", desc: "Молот становится огромным: шире удар, сильнее отбрасывание, а по земле бежит вторая ударная волна.", dmg: 1.5, cd: 0.82, rangeAdd: 1.6, wave: true },
  boomerang: { name: "Ураганный серп", short: "Серп", icon: "tornado", desc: "Бумерангов больше, они летят дальше и возвращаются быстрее.", dmg: 1.45, cd: 0.82, rangeMul: 1.35, extra: 1 },
  lightning: { name: "Гнев Тора", short: "Гнев", icon: "storm", desc: "Молнии бьют по большему числу целей и оглушают врагов.", dmg: 1.5, cd: 0.8, targetsAdd: 2, stun: 0.7 },
  orbit: { name: "Клинковорот", short: "Вихрь", icon: "orbit", desc: "Клинков больше, орбита шире, удары чаще и больнее.", dmg: 1.5, radiusAdd: 0.9, extra: 2, hitCd: 0.4 },
  fireball: { name: "Метеоритный дождь", short: "Метеор", icon: "fire", desc: "Шаров больше, взрыв шире, а огонь оставляет горящую землю.", dmg: 1.5, cd: 0.85, extra: 1, radiusAdd: 0.7, burn: true },
  coin: { name: "Золотой дождь", short: "Дождь", icon: "cointoss", desc: "Монетка рикошетит почти бесконечно, а с врагов звенит золото.", dmg: 1.5, cd: 0.85, bouncesAdd: 6, gold: true },
  spear: { name: "Копьё Зевса", short: "Зевс", icon: "bolt", desc: "Копьё прошивает всю орду, а разряды перескакивают на трёх соседей.", dmg: 1.5, cd: 0.82, extra: 1, chainAdd: 2 },
  flask: { name: "Чумной котёл", short: "Котёл", icon: "poison", desc: "Склянок больше, лужи шире и живут дольше, отрава сильнее замедляет.", dmg: 1.55, cd: 0.85, extra: 1, radiusAdd: 1.0, lifeAdd: 2.0 }
};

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
const EQUIP_RARITY_COLOR = { common: "#d8d4c8", rare: "#62e9ff", epic: "#b388ff", legendary: "#ffc857" };

/* ------------------------------ Экипировка (лут из сундуков) ------------------------------ */
// tool: тип оружия в руках (hammer | boomerang | staff). stats — бонусы к статам героя.
const EQUIP_WEAPONS = [
  { id: "w_oak_maul", name: "Дубовый молот", kind: "weapon", tool: "hammer", icon: "hammer", color: "#ffc857", rarity: "common", stats: { dmg: 0.10 } },
  { id: "w_iron_hammer", name: "Железный молот", kind: "weapon", tool: "hammer", icon: "hammer", color: "#ffd166", rarity: "rare", stats: { dmg: 0.20, crit: 0.04 } },
  { id: "w_storm_hammer", name: "Молот бури", kind: "weapon", tool: "hammer", icon: "hammer", color: "#ffe08a", rarity: "epic", stats: { dmg: 0.32, atkSpeed: 0.10, crit: 0.06 } },
  { id: "w_blood_hammer", name: "Кровавый молот", kind: "weapon", tool: "hammer", icon: "hammer", color: "#ff8a6a", rarity: "legendary", stats: { dmg: 0.45, crit: 0.10, atkSpeed: 0.08 } },
  { id: "w_gale_boomerang", name: "Бумеранг ветра", kind: "weapon", tool: "boomerang", icon: "boomerang", color: "#7bf0b0", rarity: "common", stats: { dmg: 0.10, atkSpeed: 0.06 } },
  { id: "w_falcon_boomerang", name: "Соколиный вихрь", kind: "weapon", tool: "boomerang", icon: "boomerang", color: "#8ff5c4", rarity: "rare", stats: { dmg: 0.18, crit: 0.05, move: 0.05 } },
  { id: "w_tempest_boomerang", name: "Бумеранг бури", kind: "weapon", tool: "boomerang", icon: "boomerang", color: "#a8ffd8", rarity: "epic", stats: { dmg: 0.28, atkSpeed: 0.12, pickup: 0.10 } },
  { id: "w_sky_boomerang", name: "Бумеранг небес", kind: "weapon", tool: "boomerang", icon: "boomerang", color: "#d6ffe8", rarity: "legendary", stats: { dmg: 0.40, atkSpeed: 0.15, crit: 0.08, move: 0.08 } },
  { id: "w_apprentice_staff", name: "Посох ученика", kind: "weapon", tool: "staff", icon: "bolt", color: "#b59cff", rarity: "common", stats: { dmg: 0.12 } },
  { id: "w_rune_staff", name: "Рунный посох", kind: "weapon", tool: "staff", icon: "bolt", color: "#c4adff", rarity: "rare", stats: { dmg: 0.22, regen: 0.4 } },
  { id: "w_archmage_staff", name: "Посох архимага", kind: "weapon", tool: "staff", icon: "bolt", color: "#d9c8ff", rarity: "epic", stats: { dmg: 0.34, atkSpeed: 0.10, pickup: 0.15 } },
  { id: "w_star_staff", name: "Звёздный посох", kind: "weapon", tool: "staff", icon: "bolt", color: "#f0e6ff", rarity: "legendary", stats: { dmg: 0.42, atkSpeed: 0.15, crit: 0.08, pickup: 0.20 } },
  { id: "w_lucky_coin", name: "Счастливый гульден", kind: "weapon", tool: "coin", icon: "cointoss", color: "#ffd166", rarity: "rare", stats: { dmg: 0.12, crit: 0.06 } },
  { id: "w_thunder_spear", name: "Копьё грома", kind: "weapon", tool: "spear", icon: "spear", color: "#8fd3ff", rarity: "epic", stats: { dmg: 0.28, atkSpeed: 0.08, crit: 0.04 } },
  { id: "w_plague_flask", name: "Чумная склянка", kind: "weapon", tool: "flask", icon: "flask", color: "#9df07a", rarity: "epic", stats: { dmg: 0.26, regen: 0.5, pickup: 0.10 } }
];
const EQUIP_ARMORS = [
  { id: "a_linen", name: "Льняная куртка", kind: "armor", icon: "shield", color: "#d8d4c8", rarity: "common", stats: { hp: 15 } },
  { id: "a_leather", name: "Кожаный доспех", kind: "armor", icon: "shield", color: "#c9a06a", rarity: "common", stats: { hp: 20, armorTake: 0.96 } },
  { id: "a_studded", name: "Клёпаная куртка", kind: "armor", icon: "shield", color: "#a9c6e8", rarity: "rare", stats: { hp: 30, armorTake: 0.94 } },
  { id: "a_chain", name: "Кольчуга", kind: "armor", icon: "shield", color: "#b8c6d6", rarity: "rare", stats: { hp: 35, armorTake: 0.90 } },
  { id: "a_ranger", name: "Плащ следопыта", kind: "armor", icon: "boot", color: "#7bf0b0", rarity: "rare", stats: { move: 0.08, crit: 0.04 } },
  { id: "a_plate", name: "Стальная кираса", kind: "armor", icon: "shield", color: "#9fb8d8", rarity: "epic", stats: { hp: 55, armorTake: 0.86, move: -0.04 } },
  { id: "a_robe", name: "Мантия мудреца", kind: "armor", icon: "bolt", color: "#b59cff", rarity: "epic", stats: { hp: 25, atkSpeed: 0.10, pickup: 0.20 } },
  { id: "a_dragon", name: "Чешуя дракона", kind: "armor", icon: "shield", color: "#ff9a5a", rarity: "legendary", stats: { hp: 80, armorTake: 0.82, regen: 0.6 } },
  { id: "a_titan", name: "Броня титана", kind: "armor", icon: "shield", color: "#ffc857", rarity: "legendary", stats: { hp: 100, armorTake: 0.80, move: -0.05, dmg: 0.10 } }
];
const EQUIP_ITEMS = EQUIP_WEAPONS.concat(EQUIP_ARMORS);
const EQUIP_BY_ID = {};
for (const it of EQUIP_ITEMS) EQUIP_BY_ID[it.id] = it;
function equipDesc(item) {
  const s = (item && item.stats) || {};
  const parts = [];
  if (s.dmg) parts.push(`+${Math.round(s.dmg * 100)}% урона`);
  if (s.atkSpeed) parts.push(`+${Math.round(s.atkSpeed * 100)}% скорости атаки`);
  if (s.move) parts.push(`${s.move > 0 ? "+" : ""}${Math.round(s.move * 100)}% скорости бега`);
  if (s.hp) parts.push(`+${s.hp} к макс. HP`);
  if (s.crit) parts.push(`+${Math.round(s.crit * 100)}% крита`);
  if (s.critMult) parts.push(`+${s.critMult} к крит. урону`);
  if (s.pickup) parts.push(`+${Math.round(s.pickup * 100)}% радиуса сбора`);
  if (s.regen) parts.push(`+${s.regen} HP/с`);
  if (s.armorTake) parts.push(`-${Math.round((1 - s.armorTake) * 100)}% получаемого урона`);
  return parts.join(" • ");
}
function heroBaseEquip(h) {
  const tool = (h && h.tool) || "hammer";
  const names = { hammer: "Молот героя", boomerang: "Бумеранг героя", staff: "Посох героя", coin: "Монетка героя", spear: "Копьё героя", flask: "Склянка героя" };
  return {
    id: "base_" + tool, name: names[tool] || "Оружие героя",
    kind: "weapon", tool, icon: (h && h.icon) || "hammer", color: (h && h.color) || "#ffc857", rarity: "common", stats: {}, base: true
  };
}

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
  noise(dur = 0.15, vol = 0.06, freq = 1200, when = 0, type = "lowpass", freqEnd = null, q = 0.9, offset = null) {
    if (this.muted) return;
    this.ensure();
    if (!this.ctx || !this.master) return;
    if (!this.noiseBuf) {
      const len = Math.floor(this.ctx.sampleRate * 1.2);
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
    f.Q.value = q;
    f.frequency.setValueAtTime(Math.max(40, freq), t);
    if (freqEnd) f.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(Math.max(0.0002, vol), t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.sfxBus || this.master);
    src.start(t, offset === null ? Math.random() * 0.45 : offset, dur + 0.04);
  },
  swing() { this.noise(0.1, 0.045, 900, 0, "bandpass"); this.tone(300, 0.08, "sine", 0.025, 130); },
  whoosh() { this.noise(0.24, 0.05, 360, 0, "bandpass", 1900); this.tone(120, 0.22, "sine", 0.03, 300); },
  // Плотный «мясной» удар: низкий толчок тела + щелчок + короткий хруст.
  // pitch слегка гуляет на каждом попадании, поэтому серия ударов не звучит одинаково.
  impact(pitch = 1, weight = 1) {
    if (this.muted) return;
    this.ensure();
    if (!this.ctx || !this.master) return;
    const p = pitch;
    const w = weight;
    const t = this.ctx.currentTime;
    // Толчок и низкая «масса» тела.
    this.tone(148 * p, 0.085 + 0.02 * w, "sine", 0.125 * w, 54 * p, 0);
    this.tone(96 * p, 0.07 + 0.025 * w, "triangle", 0.068 * w, 42 * p, 0.004);
    this.tone(235 * p, 0.032, "triangle", 0.036 * w, 110 * p, 0);
    // Хруст/шлепок в середине и звонкий срез для читаемости атаки.
    this.noise(0.055 + 0.02 * w, 0.095 * w, 1050 * p, 0, "bandpass", 520 * p, 0.85);
    this.noise(0.032, 0.045 * w, 3200 * p, 0, "highpass", null, 0.7);
    if (w > 1.15) this.noise(0.16, 0.06 * w, 380 * p, 0.008, "lowpass", 140 * p, 0.7);
  },
  smash() {
    const p = 1 + rand(-0.055, 0.055);
    this.impact(p * 0.92, 1.28);
    this.tone(76 * p, 0.34, "sine", 0.14, 29 * p, 0.01);
    this.noise(0.26, 0.085, 420 * p, 0.01, "lowpass", 130 * p, 0.8);
    this.noise(0.07, 0.045, 2100 * p, 0.015, "highpass", null, 0.7);
  },
  bonk() {
    const p = 1 + rand(-0.07, 0.07);
    this.impact(p, 1.16);
    // Короткий деревянно-металлический резонанс молота.
    this.tone(350 * p, 0.065, "triangle", 0.028, 210 * p, 0.012);
    this.noise(0.085, 0.055, 1900 * p, 0.006, "bandpass", 900 * p, 1.15);
  },
  hit() {
    const p = 1 + rand(-0.075, 0.075);
    this.impact(p, 0.88);
  },
  kill() {
    const p = 1 + rand(-0.08, 0.08);
    this.impact(p * 0.9, 1.02);
    this.tone(132 * p, 0.16, "triangle", 0.06, 48 * p, 0.01);
    this.noise(0.12, 0.05, 1500 * p, 0.01, "bandpass", 700 * p, 0.9);
  },
  throw() {
    const p = 1 + rand(-0.07, 0.07);
    this.noise(0.2, 0.055, 520 * p, 0, "bandpass", 1900 * p, 0.8);
    this.tone(250 * p, 0.15, "triangle", 0.035, 540 * p);
  },
  bolt() {
    const p = 1 + rand(-0.08, 0.08);
    this.noise(0.11, 0.06, 2900 * p, 0, "bandpass", 1200 * p, 1.3);
    this.tone(920 * p, 0.09, "sawtooth", 0.03, 210 * p);
    this.tone(520 * p, 0.14, "sine", 0.04, 1500 * p, 0.01);
  },
  fire() {
    const p = 1 + rand(-0.06, 0.06);
    this.noise(0.3, 0.07, 320 * p, 0, "lowpass", 1100 * p, 0.8);
    this.noise(0.16, 0.035, 1700 * p, 0.02, "bandpass", 700 * p, 0.9);
    this.tone(112 * p, 0.24, "sine", 0.045, 58 * p);
  },
  slam() {
    const p = 1 + rand(-0.055, 0.055);
    this.impact(p * 0.78, 1.35);
    this.tone(58 * p, 0.42, "sine", 0.16, 24 * p, 0.01);
    this.noise(0.32, 0.09, 300 * p, 0, "lowpass", 90 * p, 0.8);
    this.noise(0.055, 0.05, 2600 * p, 0.018, "highpass", null, 0.7);
  },
  bossDown() {
    const p = 1 + rand(-0.05, 0.05);
    this.impact(p * 0.8, 1.4);
    this.tone(150 * p, 0.85, "sawtooth", 0.075, 36 * p, 0.02);
    this.tone(72 * p, 0.95, "triangle", 0.09, 26 * p, 0.04);
    this.noise(0.7, 0.08, 340 * p, 0.02, "lowpass", 95 * p, 0.8);
  },
  pickup() { this.tone(880, 0.07, "sine", 0.035, 1250); },
  coin() { this.tone(1320, 0.06, "square", 0.028, 1760); this.tone(1760, 0.09, "square", 0.022, 2200, 0.05); },
  heal() { [520, 660, 880].forEach((f, i) => this.tone(f, 0.12, "sine", 0.05, f * 1.04, i * 0.07)); },
  level() { [440, 660, 880, 1100].forEach((f, i) => this.tone(f, 0.14, "square", 0.045, f * 1.02, i * 0.07)); },
  hurt() { this.tone(150, 0.17, "sawtooth", 0.085, 55); this.noise(0.1, 0.05, 500); },
  die() { this.tone(190, 0.5, "sawtooth", 0.08, 35); this.tone(90, 0.65, "triangle", 0.06, 25, 0.05); },
  chest() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.13, "triangle", 0.06, f * 1.01, i * 0.06)); this.noise(0.25, 0.025, 4000, 0.15, "highpass"); },
  thunder() { this.noise(0.26, 0.11, 1900, 0, "bandpass"); this.tone(95, 0.22, "sawtooth", 0.08, 38); },
  explode() { const p = 1 + rand(-0.06, 0.06); this.impact(p * 0.85, 1.2); this.noise(0.32, 0.11, 620 * p, 0, "lowpass", 180 * p, 0.8); this.tone(84 * p, 0.28, "triangle", 0.09, 32 * p, 0.012); },
  dash() { this.noise(0.15, 0.045, 1300, 0, "bandpass"); this.tone(520, 0.12, "sine", 0.028, 180); },
  jump() { this.tone(320, 0.12, "sine", 0.05, 640); this.noise(0.07, 0.022, 1500, 0, "bandpass"); },
  dive() { this.tone(560, 0.16, "triangle", 0.05, 110); this.noise(0.14, 0.045, 900, 0, "lowpass", 190); },
  ability() { [392, 587, 880].forEach((f, i) => this.tone(f, 0.16, "triangle", 0.05, f * 1.02, i * 0.05)); },
  poison() { this.noise(0.22, 0.05, 420, 0, "bandpass", 230); this.tone(140, 0.2, "sine", 0.038, 88); },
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
  { key: "music", type: "toggle", name: "Фоновая музыка", desc: "Спокойный lo-fi эмбиент: мягкие клавиши, тёплый бас и винил." },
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
