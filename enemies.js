/* ==========================================================================
   BONKFELL — враги, боссы и их ИИ
   ========================================================================== */
"use strict";

// Временные объекты для процедурной поверх-анимации конечностей GLB-моделей.
const _batEuler = new THREE.Euler();
const _batQuat = new THREE.Quaternion();
const _enemyTint = new THREE.Color();
const _spawnProj = new THREE.Vector3();
const _noEnemyOpts = {};
const _popLandBurstOpts = { speed: 2.6, up: 2.4, size: 0.13, life: 0.3, gravity: 20 };

const BOSSES = [
  { name: "КОРОЛЬ СЛИЗНЕЙ", title: "ВЛАДЫКА ТОПИ", kind: "slime", hp: 620, speed: 2.7, radius: 1.9, dmg: 20, xp: 55, score: 900, scale: 2.55, slamRadius: 4.2, summonKind: "slime", summonCount: 4, color: 0x72d65a },
  { name: "ЖНЕЦ ДУШ", title: "КОСТЯНОЙ КОРОЛЬ", kind: "skeleton", hp: 800, speed: 3.0, radius: 1.7, dmg: 23, xp: 70, score: 1200, scale: 2.25, slamRadius: 4.6, summonKind: "bat", summonCount: 5, color: 0xb59cff },
  { name: "ДРЕВНИЙ ГОЛЕМ", title: "ПОСЛЕДНИЙ СТРАЖ АРЕНЫ", kind: "golem", hp: 1280, speed: 1.9, radius: 2.3, dmg: 27, xp: 100, score: 2200, scale: 2.95, slamRadius: 5.2, summonKind: "skeleton", summonCount: 4, color: 0xffc857, final: true }
];

function lerpAngle(a, b, t) {
  const d = ((((b - a + Math.PI) % TAU) + TAU) % TAU) - Math.PI;
  return a + d * t;
}
function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }

function limbGroup(mat, w, h, d, x, y, z, shadow = false) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const mesh = boxMesh(mat, w, h, d, 0, -h / 2, 0, shadow);
  g.add(mesh);
  return g;
}

Object.assign(Game.prototype, {
  /* ------------------------------ Модели врагов ------------------------------ */
  buildEnemyMesh(type) {
    const m = Assets.mat;
    const group = new THREE.Group();
    const parts = {};

    if (type === "slime") {
      const bg = new THREE.Group();
      const body = sphereMesh(m.slime, 0.78, 0, 0.62, 0, true);
      body.scale.set(0.78, 0.62, 0.78);
      const eyeL = sphereMesh(m.eyeDark, 0.1, -0.23, 0.74, 0.66);
      const eyeR = sphereMesh(m.eyeDark, 0.1, 0.23, 0.74, 0.66);
      const shineL = sphereMesh(m.flowerW, 0.035, -0.26, 0.78, 0.75);
      const shineR = sphereMesh(m.flowerW, 0.035, 0.2, 0.78, 0.75);
      const mouth = boxMesh(m.eyeDark, 0.2, 0.06, 0.08, 0, 0.47, 0.72, false);
      bg.add(body, eyeL, eyeR, shineL, shineR, mouth);
      group.add(bg);
      parts.bodyGroup = bg;
      parts.body = body;
    } else if (type === "skeleton") {
      const torso = boxMesh(m.skeleton, 0.56, 0.7, 0.34, 0, 1.22, 0, true);
      const rib1 = boxMesh(m.boneDark, 0.6, 0.07, 0.38, 0, 1.08, 0, false);
      const rib2 = boxMesh(m.boneDark, 0.6, 0.07, 0.38, 0, 1.26, 0, false);
      const pelvis = boxMesh(m.skeleton, 0.46, 0.22, 0.32, 0, 0.8, 0, false);
      const head = new THREE.Group();
      head.position.set(0, 1.92, 0);
      head.add(
        boxMesh(m.skeleton, 0.52, 0.48, 0.5, 0, 0, 0, true),
        boxMesh(m.skeleton, 0.38, 0.12, 0.4, 0, -0.28, 0.02, false),
        boxMesh(m.eyeDark, 0.11, 0.12, 0.06, -0.13, 0.04, 0.26, false),
        boxMesh(m.eyeDark, 0.11, 0.12, 0.06, 0.13, 0.04, 0.26, false)
      );
      const legL = limbGroup(m.skeleton, 0.16, 0.72, 0.18, -0.18, 0.76, 0);
      const legR = limbGroup(m.skeleton, 0.16, 0.72, 0.18, 0.18, 0.76, 0);
      legL.add(boxMesh(m.boot, 0.2, 0.14, 0.3, 0, -0.68, 0.06, false));
      legR.add(boxMesh(m.boot, 0.2, 0.14, 0.3, 0, -0.68, 0.06, false));
      const armL = limbGroup(m.skeleton, 0.14, 0.66, 0.16, -0.38, 1.52, 0);
      const armR = limbGroup(m.skeleton, 0.14, 0.66, 0.16, 0.38, 1.52, 0);
      const club = boxMesh(m.wood, 0.11, 0.64, 0.11, 0, -0.7, 0.16, false);
      club.rotation.x = -1.05;
      armR.add(club);
      group.add(torso, rib1, rib2, pelvis, head, legL, legR, armL, armR);
      parts.head = head; parts.legL = legL; parts.legR = legR; parts.armL = armL; parts.armR = armR;
    } else if (type === "bat") {
      // Наземный сине-фиолетовый монстр: тело приподнято над землёй, есть ноги для шага.
      const bg = new THREE.Group();
      const body = sphereMesh(m.bat, 0.36, 0, 0.66, 0, true);
      body.scale.set(0.36, 0.34, 0.42);
      const earL = coneMesh(m.bat, 0.1, 0.26, -0.16, 1.0, 0.02);
      earL.rotation.z = 0.25;
      const earR = coneMesh(m.bat, 0.1, 0.26, 0.16, 1.0, 0.02);
      earR.rotation.z = -0.25;
      const eyeL = boxMesh(m.eyeGold, 0.09, 0.08, 0.06, -0.12, 0.72, 0.37, false);
      const eyeR = boxMesh(m.eyeGold, 0.09, 0.08, 0.06, 0.12, 0.72, 0.37, false);
      const wingL = new THREE.Group();
      wingL.position.set(-0.26, 0.71, 0);
      wingL.add(boxMesh(m.batWing, 0.95, 0.05, 0.55, -0.45, 0, -0.05, false));
      const wingR = new THREE.Group();
      wingR.position.set(0.26, 0.71, 0);
      wingR.add(boxMesh(m.batWing, 0.95, 0.05, 0.55, 0.45, 0, -0.05, false));
      const legL = limbGroup(m.batWing, 0.14, 0.42, 0.16, -0.16, 0.46, 0);
      legL.add(boxMesh(m.bat, 0.2, 0.12, 0.3, 0, -0.4, 0.06, false));
      const legR = limbGroup(m.batWing, 0.14, 0.42, 0.16, 0.16, 0.46, 0);
      legR.add(boxMesh(m.bat, 0.2, 0.12, 0.3, 0, -0.4, 0.06, false));
      bg.add(body, earL, earR, eyeL, eyeR, wingL, wingR, legL, legR);
      group.add(bg);
      parts.bodyGroup = bg; parts.wingL = wingL; parts.wingR = wingR; parts.body = body;
      parts.legL = legL; parts.legR = legR;
    } else {
      // golem
      const torso = boxMesh(m.golem, 1.1, 1.0, 0.82, 0, 1.15, 0, true);
      const moss = boxMesh(m.leaves, 0.56, 0.16, 0.56, -0.24, 1.7, 0, false);
      const core = boxMesh(m.rune, 0.2, 0.3, 0.08, 0, 1.2, 0.42, false);
      const head = new THREE.Group();
      head.position.set(0, 1.95, 0);
      head.add(
        boxMesh(m.golem, 0.64, 0.52, 0.58, 0, 0, 0, true),
        boxMesh(m.eyeGold, 0.13, 0.1, 0.06, -0.15, 0.02, 0.3, false),
        boxMesh(m.eyeGold, 0.13, 0.1, 0.06, 0.15, 0.02, 0.3, false),
        boxMesh(m.rune, 0.07, 0.44, 0.06, 0.12, -0.05, 0.3, false)
      );
      const armL = limbGroup(m.golem, 0.44, 0.98, 0.48, -0.8, 1.5, 0);
      const armR = limbGroup(m.golem, 0.44, 0.98, 0.48, 0.8, 1.5, 0);
      armL.add(boxMesh(m.golemDark, 0.52, 0.36, 0.54, 0, -1.0, 0, false));
      armR.add(boxMesh(m.golemDark, 0.52, 0.36, 0.54, 0, -1.0, 0, false));
      const legL = limbGroup(m.golemDark, 0.38, 0.66, 0.42, -0.28, 0.68, 0);
      const legR = limbGroup(m.golemDark, 0.38, 0.66, 0.42, 0.28, 0.68, 0);
      group.add(torso, moss, core, head, armL, armR, legL, legR);
      parts.head = head; parts.legL = legL; parts.legR = legR; parts.armL = armL; parts.armR = armR;
    }
    return { group, parts };
  },

  buildBossMesh(def) {
    const m = Assets.mat;
    const { group, parts } = this.buildEnemyMesh(def.kind);
    const crown = new THREE.Group();
    const band = boxMesh(m.crown, 0.86, 0.16, 0.86, 0, 0, 0, false);
    crown.add(band);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU;
      const spike = coneMesh(m.crown, 0.13, 0.36, Math.cos(a) * 0.32, 0.24, Math.sin(a) * 0.32, false);
      crown.add(spike);
    }
    const crownY = def.kind === "slime" ? 1.42 : def.kind === "skeleton" ? 2.42 : 2.28;
    crown.position.y = crownY;
    group.add(crown);
    parts.crown = crown;

    const auraMat = new THREE.MeshBasicMaterial({ color: def.color, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
    const aura = new THREE.Mesh(Assets.geo.ring, auraMat);
    aura.rotation.x = -Math.PI / 2;
    aura.position.y = 0.06;
    aura.scale.setScalar((def.radius * 1.3) / def.scale);
    group.add(aura);
    parts.aura = aura;
    return { group, parts };
  },

  /* ------------------------------ Спавн ------------------------------ */
  spawnEnemy(type, x, z, opts = _noEnemyOpts) {
    const def = ENEMY_DEFS[type];
    if (!def) return null;
    const p = this.player;
    if (x === null || x === undefined) {
      let sx = 0, sz = 0;
      for (let tries = 0; tries < 14; tries++) {
        const ang = Math.random() * TAU;
        // Спавним за пределами видимости камеры (камера смотрит сверху-сбоку из +X,+Z).
        // Минимальная дистанция от игрока подобрана так, чтобы моб появлялся вне кадра.
        const minR = 30;
        const maxR = ARENA_RADIUS - 2.5;
        const r = rand(minR, Math.max(minR + 1, maxR));
        sx = (p ? p.pos.x : 0) + Math.cos(ang) * r;
        sz = (p ? p.pos.z : 0) + Math.sin(ang) * r;
        const d = Math.hypot(sx, sz);
        if (d > ARENA_RADIUS - 2.2) {
          const k = (ARENA_RADIUS - rand(2.6, 6.5)) / d;
          sx *= k; sz *= k;
        }
        const pd = p ? Math.hypot(sx - p.pos.x, sz - p.pos.z) : 999;
        // Доп. проверка: не в зоне видимости камеры (проекция в экранных координатах грубо).
        let onScreen = false;
        if (p && this.camera) {
          const v = _spawnProj.set(sx, 0, sz).project(this.camera);
          onScreen = Math.abs(v.x) < 1.15 && Math.abs(v.y) < 1.15 && v.z > -1 && v.z < 1;
        }
        if (pd >= minR - 2 && !onScreen) break;
      }
      if (p && Math.hypot(sx - p.pos.x, sz - p.pos.z) < 20) {
        const a = Math.atan2(sz - p.pos.z, sx - p.pos.x);
        const rr = Math.min(ARENA_RADIUS - 3, 31);
        sx = p.pos.x + Math.cos(a) * rr; sz = p.pos.z + Math.sin(a) * rr;
        const d = Math.hypot(sx, sz);
        if (d > ARENA_RADIUS - 2) { sx *= (ARENA_RADIUS - 2) / d; sz *= (ARENA_RADIUS - 2) / d; }
      }
      x = sx; z = sz;
    }
    const w = opts.wave ?? this.wave;
    const hpMul = 1 + 0.15 * (w - 1) + 0.016 * (w - 1) * (w - 1);
    const dmgMul = 1 + 0.07 * (w - 1);
    const spdMul = Math.min(1.35, 1 + 0.025 * (w - 1));
    const eliteChance = opts.eliteChance ?? (w >= 4 ? Math.min(0.16, 0.03 + (w - 3) * 0.02) : 0);
    const elite = !opts.noElite && Math.random() < eliteChance;

    // Пытаемся использовать KayKit-модель, иначе — процедурный меш.
    let group = new THREE.Group();
    let parts = {};
    let model = null;
    const modelKey = (typeof ENEMY_MODEL_KEY !== "undefined" && ENEMY_MODEL_KEY[type]) || null;
    if (modelKey && this.modelsReady && this.makeCharacterModel) {
      const scaleMul = type === "golem" ? 1.5 : type === "slime" ? 0.9 : 1.05;
      model = this.makeCharacterModel(modelKey, { scale: scaleMul, yaw: 0 });
      if (model) {
        // Ролевой тинт, чтобы тип читался (и отличался от героев).
        const tint = { slime: 0x7adf66, skeleton: 0xe8dcc8, bat: 0xa47cff, golem: 0x8f97a3 }[type] || 0xffffff;
        _enemyTint.setHex(tint);
        model.root.traverse((n) => {
          if (!n.isMesh || !n.material) return;
          const mats = Array.isArray(n.material) ? n.material : [n.material];
          for (const m of mats) {
            if (m.color) m.color.lerp(_enemyTint, 0.35);
            if (m.emissive) { m.emissive.setHex(0x000000); m.emissiveIntensity = 0.2; }
          }
        });
        group.add(model.root);
      }
    }
    if (!model) {
      const built = this.buildEnemyMesh(type);
      group = built.group;
      parts = built.parts;
    }
    const scale = def.scale * (elite ? 1.24 : 1);
    const baseY = def.hover || 0;
    group.scale.setScalar(scale * 0.3);
    group.position.set(x, baseY, z);
    group.rotation.y = rand(0, TAU);
    if (elite) {
      const ringMat = new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false });
      const ring = new THREE.Mesh(Assets.geo.ring, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.05;
      ring.scale.setScalar((def.radius * 1.35) / (model ? 1 : scale));
      group.add(ring);
      parts.eliteRing = ring;
    }
    // Простая круглая тень под моделью (дешевле динамических теней).
    const shadow = shadowMesh(def.radius * 0.9);
    shadow.position.y = 0.02;
    shadow.visible = this.showBlobs !== false;
    group.add(shadow);

    this.scene.add(group);

    const maxHp = Math.round(def.hp * hpMul * (elite ? 2.3 : 1));
    const e = {
      id: this.enemySeq++, type, def, name: def.name, group, parts, model, shadow, alive: true, elite, isBoss: false,
      pos: new THREE.Vector3(x, 0, z), baseY, scale, radius: def.radius * (elite ? 1.2 : 1),
      hp: maxHp, maxHp, speed: def.speed * spdMul * (elite ? 0.95 : 1) * rand(0.92, 1.08),
      dmg: def.dmg * dmgMul * (elite ? 1.25 : 1), xp: Math.round(def.xp * (elite ? 2.5 : 1)), score: Math.round(def.score * (elite ? 2.2 : 1)),
      knock: new THREE.Vector3(), hitFlash: 0, _flashOn: false, spawnT: 0, attackCd: rand(0, 0.4), orbitCd: 0, slowT: 0,
      walk: rand(0, 6), phase: rand(0, TAU), hover: def.hover, moveAmt: 1, menu: null,
      pop: 0, popV: 0, squash: 0, yOff: 0, vy: 0
    };
    this.enemies.push(e);
    return e;
  },

  spawnMenuCrowd() {
    const layout = [
      ["slime", 0.5, 6.4], ["skeleton", 1.55, 8.4], ["slime", 2.55, 5.4], ["golem", 3.5, 10.2],
      ["bat", 4.25, 7.2], ["skeleton", 5.15, 10.6], ["slime", 5.9, 7.0], ["bat", 0.95, 11.2]
    ];
    for (const [type, ang, rad] of layout) {
      const e = this.spawnEnemy(type, Math.cos(ang) * rad, Math.sin(ang) * rad, { noElite: true, wave: 1, eliteChance: 0 });
      if (!e) continue;
      e.spawnT = 1;
      e.group.scale.setScalar(e.scale);
      e.hp = e.maxHp = 99999;
      e.menu = { angle: ang, radius: rad, speed: rand(0.14, 0.28), dir: Math.random() < 0.5 ? 1 : -1 };
    }
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * TAU + 0.4;
      this.spawnPickup("xp", Math.cos(a) * rand(7, 11.5), Math.sin(a) * rand(7, 11.5), 1, true);
    }
    for (let i = 0; i < 5; i++) {
      const a = rand(0, TAU), r = rand(4.5, 12);
      this.spawnPickup("coin", Math.cos(a) * r, Math.sin(a) * r, 1, true);
    }
  },

  spawnWave(count) {
    for (let i = 0; i < count; i++) {
      const a = rand(0, TAU), r = rand(13, 23);
      this.spawnEnemy(this.pickEnemyType(1), Math.cos(a) * r, Math.sin(a) * r, { eliteChance: 0 });
    }
  },

  spawnBoss(index) {
    const def = BOSSES[index % BOSSES.length];
    const p = this.player;
    const cycle = Math.floor(this.bossCount / BOSSES.length);
    const isFinal = !this.isEndless && !!def.final && index === BOSSES.length - 1;
    const baseAng = Math.atan2(p.pos.z, p.pos.x);
    const ang = baseAng + Math.PI + rand(-0.45, 0.45);
    const r = ARENA_RADIUS - 5.5;
    const x = Math.cos(ang) * r, z = Math.sin(ang) * r;

    const { group, parts } = this.buildBossMesh(def);
    const scale = def.scale * (1 + 0.12 * cycle);
    group.scale.setScalar(scale * 0.4);
    group.position.set(x, 0, z);
    // Простая круглая тень под боссом.
    const shadow = shadowMesh(def.radius * 1.1);
    shadow.position.y = 0.02;
    shadow.visible = this.showBlobs !== false;
    group.add(shadow);
    this.scene.add(group);

    // Фиксируем maxHp один раз в момент спавна босса.
    const maxHp = Math.round(def.hp * (1 + 0.045 * (p.level - 1) + 0.5 * cycle));
    const e = {
      id: this.enemySeq++, type: def.kind, def: ENEMY_DEFS[def.kind], name: def.name, title: def.title, group, parts, shadow,
      alive: true, elite: false, isBoss: true, final: isFinal, isFinalBoss: isFinal, bossIndex: index, color: def.color,
      pos: new THREE.Vector3(x, 0, z), baseY: 0, scale, radius: def.radius * (1 + 0.1 * cycle),
      hp: maxHp, maxHp, speed: def.speed * (1 + 0.05 * cycle), dmg: def.dmg * (1 + 0.03 * (p.level - 1) + 0.25 * cycle),
      xp: def.xp, score: Math.round(def.score * (1 + 0.5 * cycle)), knock: new THREE.Vector3(), hitFlash: 0, _flashOn: false, spawnT: 0,
      attackCd: 1, orbitCd: 0, slowT: 0, walk: 0, phase: rand(0, TAU), hover: 0, moveAmt: 1, menu: null,
      pop: 0, popV: 0, squash: 0, yOff: 0, vy: 0,
      slamCd: 2.4, slamWindup: 0, slamRadius: def.slamRadius, summonCd: 6.5, summonKind: def.summonKind, summonCount: def.summonCount
    };
    this.enemies.push(e);
    this.showBossBar(e);
    this.bossCount++;
    if (this.isEndless) this.bossTimer = ENDLESS_BOSS_INTERVAL;
    else {
      this.nextBossIndex = index + 1;
      this.bossTimer = index + 1 < BOSS_TIMES.length ? BOSS_TIMES[index + 1] - BOSS_TIMES[index] : -1;
    }
    this.showBanner(isFinal ? "ФИНАЛЬНЫЙ БОСС" : "БОСС", def.name, def.title, true);
    SFX.boss();
    this.addShake(0.9);
    this.ringEffect(x, z, def.color, 7.5, 0.7, { opacity: 0.85, from: 0.1 });
    this.burst(x, 1, z, def.color, 24, { speed: 9, up: 8, size: 0.24, life: 0.7 });
    return e;
  },

  /* ------------------------------ Обновление врагов ------------------------------ */
  animateEnemy(e, dt, now) {
    const parts = e.parts || {};
    const amt = e.moveAmt ?? 1;
    if (e.type === "slime") {
      if (parts.bodyGroup) {
        const wob = Math.sin(e.walk * 2.2 + e.phase);
        parts.bodyGroup.scale.set(1 - wob * 0.05, 1 + wob * 0.09, 1 - wob * 0.05);
      }
    } else if (e.type === "skeleton") {
      const s = Math.sin(e.walk);
      if (parts.legL) parts.legL.rotation.x = s * 0.6 * amt;
      if (parts.legR) parts.legR.rotation.x = -s * 0.6 * amt;
      if (parts.armL) parts.armL.rotation.x = -s * 0.5 * amt;
      if (parts.armR) parts.armR.rotation.x = e.isBoss && e.slamWindup > 0 ? -2.6 : s * 0.5 * amt;
      if (parts.head) parts.head.rotation.z = Math.sin(e.walk * 0.5) * 0.06;
    } else if (e.type === "bat") {
      // Наземная ходьба: тело покачивается из стороны в сторону, ноги заметно шагают.
      const s = Math.sin(e.walk);
      const c = Math.cos(e.walk);
      const f = Math.sin(now * 12 + e.phase) * 0.28;
      if (parts.wingL) { parts.wingL.rotation.z = 0.22 + f; parts.wingL.rotation.x = -s * 0.3 * amt; }
      if (parts.wingR) { parts.wingR.rotation.z = -0.22 - f; parts.wingR.rotation.x = s * 0.3 * amt; }
      if (parts.legL) parts.legL.rotation.x = s * 0.85 * amt;
      if (parts.legR) parts.legR.rotation.x = -s * 0.85 * amt;
      if (parts.bodyGroup) {
        parts.bodyGroup.rotation.z = s * 0.13 * amt;
        parts.bodyGroup.rotation.x = 0.06 * amt + Math.abs(c) * 0.05 * amt;
        parts.bodyGroup.position.y = Math.abs(s) * 0.08 * amt;
      }
    } else {
      const s = Math.sin(e.walk * 0.8) * amt;
      if (parts.legL) parts.legL.rotation.x = s * 0.45;
      if (parts.legR) parts.legR.rotation.x = -s * 0.45;
      if (parts.armL) parts.armL.rotation.x = -s * 0.4;
      if (parts.armR) parts.armR.rotation.x = e.isBoss && e.slamWindup > 0 ? -2.7 : s * 0.4;
    }
    if (parts.crown) parts.crown.rotation.y = now * 0.6;
    if (parts.eliteRing) parts.eliteRing.rotation.z = now * 1.4;
  },

  /* Процедурная ходьба для GLB-модели сине-фиолетового монстра (bat):
     покачивание корпуса + подскок + шаг ногами поверх анимации скелета. */
  animateBatModel(e, now, movingAmt) {
    const m = e.model;
    if (!m || !m.root) return;
    const amt = clamp(movingAmt || 0, 0, 1);
    const s = Math.sin(e.walk);
    // Корпус: перевалка с боку на бок и лёгкий подскок на каждом шаге.
    m.root.position.y = Math.abs(s) * 0.07 * amt;
    m.root.rotation.z = s * 0.1 * amt;
    m.root.rotation.x = 0.05 * amt;
    // Ноги: широкий шаг вперёд-назад, колени подгибаются в фазе переноса.
    const swing = s * 0.85 * amt;
    if (m.legUL) m.legUL.quaternion.multiply(_batQuat.setFromEuler(_batEuler.set(swing, 0, 0)));
    if (m.legUR) m.legUR.quaternion.multiply(_batQuat.setFromEuler(_batEuler.set(-swing, 0, 0)));
    if (m.legLL) m.legLL.quaternion.multiply(_batQuat.setFromEuler(_batEuler.set(Math.max(0, -s) * 0.6 * amt, 0, 0)));
    if (m.legLR) m.legLR.quaternion.multiply(_batQuat.setFromEuler(_batEuler.set(Math.max(0, s) * 0.6 * amt, 0, 0)));
    // Руки в противофазе ногам — для живой походки.
    if (m.armL) m.armL.quaternion.multiply(_batQuat.setFromEuler(_batEuler.set(-swing * 0.5, 0, 0)));
    if (m.armR) m.armR.quaternion.multiply(_batQuat.setFromEuler(_batEuler.set(swing * 0.5, 0, 0)));
  },

  updateEnemies(dt, menuMode) {
    const now = performance.now() * 0.001;
    const p = this.player;
    const arr = this.enemies;

    for (let i = 0; i < arr.length; i++) {
      const e = arr[i];
      if (!e.alive) continue;
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
      if (e.orbitCd > 0) e.orbitCd -= dt;
      if (e.slowT > 0) e.slowT -= dt;
      if (e.squash > 0) e.squash = Math.max(0, e.squash - dt);
      if (e.spawnT < 1) e.spawnT = Math.min(1, e.spawnT + dt * 3.2);

      // Подброс от тяжёлого удара: враг летит по дуге и падает с пылью.
      if (e.popV > 0 || e.pop > 0) {
        e.pop += e.popV * dt;
        e.popV -= 32 * dt;
        if (e.pop <= 0) {
          e.pop = 0; e.popV = 0;
          if (!menuMode) this.burst(e.pos.x, 0.2, e.pos.z, 0xcdbf9a, 3, _popLandBurstOpts);
        }
      }

      if (menuMode) {
        if (e.menu) {
          const mn = e.menu;
          mn.angle += dt * mn.speed * mn.dir;
          const mx = Math.cos(mn.angle) * mn.radius, mz = Math.sin(mn.angle) * mn.radius;
          e.pos.set(mx, 0, mz);
          const bob = e.hover ? Math.sin(now * 3 + e.phase) * 0.3 : (e.type === "slime" ? Math.abs(Math.sin(now * 4 + e.phase)) * 0.2 : 0);
          e.group.position.set(mx, e.baseY + bob, mz);
          e.group.rotation.y = Math.atan2(-Math.sin(mn.angle) * mn.dir, Math.cos(mn.angle) * mn.dir);
          e.walk = now * 6 + e.phase;
          e.moveAmt = 1;
          e.group.scale.setScalar(e.scale);
          this.animateEnemy(e, dt, now);
        }
        continue;
      }
      if (!p || !p.alive) continue;

      const dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z;
      const dist = Math.hypot(dx, dz) || 0.0001;

      /* --- Босс: удар по площади и призыв прислужников --- */
      if (e.isBoss) {
        if (e.slamWindup > 0) {
          e.slamWindup -= dt;
          e.walk += dt * 8;
          if (e.slamWindup <= 0) {
            this.ringEffect(e.pos.x, e.pos.z, 0xff5a6a, e.slamRadius, 0.42, { opacity: 1, from: 0.2 });
            this.ringEffect(e.pos.x, e.pos.z, 0xffd0d8, e.slamRadius * 0.6, 0.3, { from: 0.1, y: 0.12 });
            this.burst(e.pos.x, 0.6, e.pos.z, 0xffb3a0, 20, { speed: 11, up: 6, size: 0.24, life: 0.55 });
            this.addShake(0.85);
            this.sfx("explode", 0.1);
            if (Math.hypot(p.pos.x - e.pos.x, p.pos.z - e.pos.z) < e.slamRadius + 0.2) this.damagePlayer(e.dmg, e);
            e.slamCd = rand(2.9, 4.1);
          }
        } else {
          if (e.slamCd > 0) e.slamCd -= dt;
          if (dist < e.slamRadius * 0.78 && e.slamCd <= 0) {
            e.slamWindup = 0.8;
            this.telegraphEffect(e.pos.x, e.pos.z, 0xff3b55, e.slamRadius, 0.8);
            SFX.tone(90, 0.5, "sawtooth", 0.07, 55);
          }
          if (e.summonCd > 0) e.summonCd -= dt;
          if (e.summonCd <= 0 && arr.length < MAX_ENEMIES - 8) {
            e.summonCd = rand(8.5, 11);
            for (let k = 0; k < e.summonCount; k++) {
              const a = (k / e.summonCount) * TAU + rand(0, 1);
              const sx = clamp(e.pos.x + Math.cos(a) * 3.4, -ARENA_RADIUS + 3, ARENA_RADIUS - 3);
              const sz = clamp(e.pos.z + Math.sin(a) * 3.4, -ARENA_RADIUS + 3, ARENA_RADIUS - 3);
              this.spawnEnemy(e.summonKind, sx, sz, { noElite: true, eliteChance: 0 });
            }
            this.burst(e.pos.x, 1.2, e.pos.z, e.color, 16, { speed: 8, up: 6, size: 0.22, life: 0.6 });
            this.ringEffect(e.pos.x, e.pos.z, e.color, 4.4, 0.45, { opacity: 0.8 });
            SFX.tone(220, 0.3, "triangle", 0.06, 330);
          }
        }
      }

      /* --- Движение --- */
      const windup = e.isBoss && e.slamWindup > 0;
      const speed = windup ? 0 : e.speed * (e.slowT > 0 ? 0.62 : 1);
      const dirX = dx / dist, dirZ = dz / dist;
      let vx = dirX * speed + e.knock.x;
      let vz = dirZ * speed + e.knock.z;
      const kd = Math.exp(-dt * 7);
      e.knock.x *= kd; e.knock.z *= kd;
      e.pos.x += vx * dt;
      e.pos.z += vz * dt;
      const pr = Math.hypot(e.pos.x, e.pos.z);
      const maxR = ARENA_RADIUS - e.radius * 0.6;
      if (pr > maxR) { e.pos.x *= maxR / pr; e.pos.z *= maxR / pr; }

      e.group.rotation.y = lerpAngle(e.group.rotation.y, Math.atan2(dx, dz), 1 - Math.exp(-dt * 8));
      e.moveAmt = windup ? 0 : 1;
      e.walk += dt * (3 + speed * 2.2) * e.moveAmt;

      /* --- Урон при касании --- */
      if (e.attackCd > 0) e.attackCd -= dt;
      const touch = e.radius + p.radius + 0.05;
      if (dist < touch && e.attackCd <= 0 && !windup) {
        if (p.invuln <= 0 && p.dashTime <= 0) {
          this.damagePlayer(e.dmg, e);
          e.attackCd = e.isBoss ? 0.9 : 0.85 + rand(0, 0.25);
          if (!e.isBoss) { e.knock.x -= dirX * 4; e.knock.z -= dirZ * 4; }
        }
      }

      /* --- Трансформ: появление, вспышка, сплющивание и подброс --- */
      /* --- Физика по вертикали (падение/подскок) --- */
      if (e.yOff === undefined) e.yOff = 0;
      if (e.vy === undefined) e.vy = 0;
      if (e.yOff > 0 || e.vy !== 0) {
        e.vy -= 30 * dt;
        e.yOff += e.vy * dt;
        if (e.yOff <= 0) { e.yOff = 0; e.vy = 0; }
      }

      /* --- Трансформ: появление, вспышка, сплющивание и подброс --- */
      const baseS = e.scale * (0.35 + 0.65 * easeOutCubic(e.spawnT));
      const sq = e.squash > 0 ? Math.sin((e.squash / 0.26) * Math.PI) : 0;
      const s = baseS * (1 + (e.model ? e.hitFlash * 0.25 : e.hitFlash * 0.9));
      const sxz = s * (1 + sq * 0.3);
      const sy = s * (1 - sq * 0.34);
      e.group.scale.set(sxz, sy, sxz);
      let px = e.pos.x, pz = e.pos.z;
      if (windup) { px += rand(-0.09, 0.09); pz += rand(-0.09, 0.09); }
      const bobY = e.hover ? Math.sin(now * 4.5 + e.phase) * 0.28 : (!e.model && e.type === "slime" ? Math.abs(Math.sin(e.walk * 1.4)) * 0.18 * e.moveAmt : 0);
      const gy = e.baseY + bobY + (e.pop || 0) + (e.yOff || 0);
      e.group.position.set(px, gy, pz);
      if (e.shadow) e.shadow.position.y = -gy + 0.02;

      // Визуал: GLB модель или процедурная анимация
      if (e.model) {
        if (e.model.mixer) e.model.mixer.update(dt);
        const movingAmt = windup ? 0 : (e.moveAmt || 0);
        // Для «bat» базовую анимацию держим в idle, а ходьбу (покачивание тела и шаг ног) ведём процедурно.
        const want = (e.type === "bat") ? "idle" : (menuMode ? "walk" : (movingAmt > 0.05 ? ((e.speed || 3) > 4.2 ? "run" : "walk") : "idle"));
        if (this.playModelAnim) this.playModelAnim(e.model, want, 0.18);
        // Вспышка урона по существующим материалам модели: без clone()/new Material на хит.
        // Переключаем emissive только при смене состояния вспышки, а не каждый кадр.
        const flashOn = e.hitFlash > 0.02;
        if (e._flashOn !== flashOn) {
          e._flashOn = flashOn;
          if (e.model.flashMats) {
            for (const m of e.model.flashMats) {
              if (m.emissive) m.emissive.setHex(flashOn ? 0xffffff : 0x000000);
              if (m.emissiveIntensity !== undefined) m.emissiveIntensity = flashOn ? 0.9 : 0.2;
            }
          }
        }
        // лёгкий наклон при движении
        if (e.model.root) {
          if (e.type === "bat") {
            this.animateBatModel(e, now, movingAmt);
          } else {
            e.model.root.rotation.x = lerp(e.model.root.rotation.x || 0, (windup ? 0 : (e.moveAmt || 0)) * 0.08, 0.2);
          }
          e.model.root.position.z = e.hitFlash > 0 ? -(e.hitFlash * 0.18) : lerp(e.model.root.position.z || 0, 0, 0.2);
        }
      } else {
        this.animateEnemy(e, dt, now);
      }
    }

    /* --- Расталкивание врагов --- */
    if (!menuMode) {
      for (let i = 0; i < arr.length; i++) {
        const a = arr[i];
        if (!a.alive || a.isBoss) continue;
        for (let j = i + 1; j < arr.length; j++) {
          const b = arr[j];
          if (!b.alive) continue;
          const ddx = b.pos.x - a.pos.x, ddz = b.pos.z - a.pos.z;
          const min = a.radius + b.radius;
          const d2 = ddx * ddx + ddz * ddz;
          if (d2 >= min * min || d2 < 0.0001) continue;
          const d = Math.sqrt(d2);
          const push = (min - d) / d;
          if (b.isBoss) { a.pos.x -= ddx * push; a.pos.z -= ddz * push; }
          else {
            a.pos.x -= ddx * push * 0.5; a.pos.z -= ddz * push * 0.5;
            b.pos.x += ddx * push * 0.5; b.pos.z += ddz * push * 0.5;
          }
        }
      }
    }

    // Чистим мёртвых на месте: без arr.some/filter и нового массива каждый кадр.
    let hasDead = false;
    for (let i = 0; i < arr.length; i++) {
      if (!arr[i].alive) { hasDead = true; break; }
    }
    if (hasDead) {
      let w = 0;
      for (let i = 0; i < arr.length; i++) {
        const e = arr[i];
        if (e.alive) arr[w++] = e;
      }
      arr.length = w;
    }
  }
});



