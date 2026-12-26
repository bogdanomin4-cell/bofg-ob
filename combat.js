/* ==========================================================================
   BONKFELL — бой, оружие, урон, боссы
   ========================================================================== */
"use strict";

// Переиспользуемые объекты горячего пути боя: никаких аллокаций на каждого врага.
const _nearestOut = [];
const _nearestD2 = [];
const _noHitOpts = {};
const _orbitHitOpts = { kind: "orbit", knock: { x: 0, z: 0 } };
const _hammerHitOpts = { kind: "hammer", silentHit: true, heavy: true, launch: 0, knock: { x: 0, z: 0 } };
const _lightningHitOpts = { kind: "lightning", knock: { x: 0, z: 0 } };
const _boomerangHitOpts = { kind: "boomerang", knock: { x: 0, z: 0 } };
const _fireHitOpts = { kind: "fire", knock: { x: 0, z: 0 } };
const _coinHitOpts = { kind: "coin", knock: { x: 0, z: 0 } };
const _spearHitOpts = { kind: "spear", knock: { x: 0, z: 0 } };
const _poisonHitOpts = { kind: "poison", silent: true, silentHit: true, knock: { x: 0, z: 0 } };
const _boomerangSpread = [[0], [-0.22, 0.22], [-0.32, 0, 0.32], [-0.42, -0.14, 0.14, 0.42]];
// Постоянные конфиги эффектов, вызываемых из циклов по врагам: не создаём их на каждый хит.
const _hitBurstOpts = { speed: 3.2, up: 2.4, size: 0.08, life: 0.22, gravity: 10 };
const _lightningStrikeOpts = { life: 0.22 };
const _lightningRing1Opts = { opacity: 0.95, from: 0.2 };
const _lightningRing2Opts = { opacity: 0.85, from: 0.15, y: 0.12 };
const _lightningBurstOpts = { speed: 6, up: 6.5, size: 0.15, life: 0.4, gravity: 9 };
const _deathBurstOpts = { speed: 7, up: 6, size: 0.17, life: 0.55 };
const _bossDeathBurstOpts = { speed: 12, up: 9, size: 0.28, life: 0.55 };
const _hammerKillBurst1Opts = { speed: 9.5, up: 8, size: 0.2, life: 0.5 };
const _hammerKillBurst2Opts = { speed: 6, up: 4, size: 0.2, life: 0.6, gravity: 24 };
const _deathColorCache = Object.create(null);

Object.assign(Game.prototype, {
  /* ------------------------------ Оружие ------------------------------ */
  addWeapon(id, lvl = 1) {
    const p = this.player;
    if (!p) return;
    const def = WEAPONS[id];
    if (!def) return;
    if (p.weapons[id]) {
      p.weapons[id].level = Math.min(def.maxLvl, p.weapons[id].level + 1);
    } else {
      p.weapons[id] = { id, level: lvl, timer: rand(0.05, 0.3), def };
    }
    if (id === "orbit") this.syncOrbit();
    if (this.refreshBuildPreview) this.refreshBuildPreview();
  },

  syncOrbit() {
    const p = this.player;
    const w = p && p.weapons.orbit;
    if (this.orbitGroup) {
      this.scene.remove(this.orbitGroup);
      this.orbitGroup = null;
      this.orbitBlades = [];
    }
    if (!w) return;
    this.orbitGroup = new THREE.Group();
    this.scene.add(this.orbitGroup);
    const evo = w.evolved && typeof EVOLUTIONS !== "undefined" ? EVOLUTIONS.orbit : null;
    const count = w.def.count(w.level) + (evo ? (evo.extra || 0) : 0);
    for (let i = 0; i < count; i++) {
      const blade = new THREE.Group();
      const glow = new THREE.Mesh(Assets.geo.sphere, Assets.mat.orbit);
      glow.scale.setScalar(0.3);
      glow.castShadow = true;
      const core = new THREE.Mesh(Assets.geo.sphere, Assets.mat.orbitCore);
      core.scale.setScalar(0.16);
      const ring = new THREE.Mesh(Assets.geo.torus, Assets.mat.orbit);
      ring.rotation.x = Math.PI / 2;
      ring.scale.setScalar(0.34);
      blade.add(glow, core, ring);
      blade.userData = { hitAt: 0 };
      this.orbitBlades.push(blade);
      this.orbitGroup.add(blade);
    }
  },

  updateOrbit(dt, w, def, lvl) {
    const p = this.player;
    if (!this.orbitGroup) this.syncOrbit();
    const evo = w.evolved && typeof EVOLUTIONS !== "undefined" ? EVOLUTIONS.orbit : null;
    const desired = def.count(lvl) + (evo ? (evo.extra || 0) : 0);
    if (this.orbitBlades.length !== desired) this.syncOrbit();
    const radius = def.radius(lvl) + (evo ? (evo.radiusAdd || 0) : 0);
    const dmg = def.damage(lvl) * (evo ? evo.dmg : 1) * p.damageMult;
    const hitNow = performance.now();
    const hitCdMs = (evo ? evo.hitCd : def.hitCd) * 1000;
    this.orbitAngle = (this.orbitAngle || 0) + dt * 1.8;
    const n = this.orbitBlades.length || 1;
    for (let i = 0; i < n; i++) {
      const ang = this.orbitAngle + (i / n) * TAU;
      const cosA = Math.cos(ang), sinA = Math.sin(ang);
      const x = p.pos.x + cosA * radius;
      const z = p.pos.z + sinA * radius;
      const b = this.orbitBlades[i];
      b.position.set(x, 0.9 + Math.sin(this.orbitAngle * 2 + i) * 0.18, z);
      b.rotation.y += dt * 6;
      b.rotation.x += dt * 2.5;
      _orbitHitOpts.knock.x = cosA * 3.2;
      _orbitHitOpts.knock.z = sinA * 3.2;
      for (const e of this.enemies) {
        if (!e.alive) continue;
        const dx = e.pos.x - x, dz = e.pos.z - z;
        const hitR = e.radius + 0.62;
        if (dx * dx + dz * dz > hitR * hitR) continue;
        if (hitNow - (b.userData.hitAt || 0) < hitCdMs) continue;
        b.userData.hitAt = hitNow;
        this.damageEnemy(e, dmg, _orbitHitOpts);
        this.sfx("hit", 0.05);
      }
    }
  },

  // Возвращает ближайших живых врагов без создания временных массивов/обёрток:
  // результат пишется в общий буфер (вызывающий использует его сразу же).
  nearestEnemies(x, z, maxDist, count) {
    const out = _nearestOut;
    out.length = 0;
    if (!(count > 0) || !(maxDist >= 0)) return out;
    const maxD2 = maxDist * maxDist;
    const d2s = _nearestD2;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const dx = e.pos.x - x, dz = e.pos.z - z;
      const d2 = dx * dx + dz * dz;
      if (d2 > maxD2) continue;
      const len = out.length;
      if (len < count) {
        let i = len;
        while (i > 0 && d2s[i - 1] > d2) {
          out[i] = out[i - 1];
          d2s[i] = d2s[i - 1];
          i--;
        }
        out[i] = e;
        d2s[i] = d2;
      } else if (d2 < d2s[count - 1]) {
        let i = count - 1;
        while (i > 0 && d2s[i - 1] > d2) {
          out[i] = out[i - 1];
          d2s[i] = d2s[i - 1];
          i--;
        }
        out[i] = e;
        d2s[i] = d2;
      }
    }
    return out;
  },

  /* ------------------------------ Обновление оружия ------------------------------ */
  updateWeapons(dt) {
    const p = this.player;
    if (!p) return;
    // «Живой» удар молотом: замах → хлёст → урон в момент касания → отдача.
    const sw = p.swing;
    if (sw) {
      sw.t += dt;
      if (!sw.hitDone && sw.target && sw.target.alive) {
        const a = Math.atan2(sw.target.pos.x - p.pos.x, sw.target.pos.z - p.pos.z);
        sw.ang = lerpAngle(sw.ang, a, 1 - Math.exp(-dt * 7));
      }
      if (!sw.hitDone && sw.t >= sw.dur * 0.44) {
        sw.hitDone = true;
        this.resolveHammerImpact(p, sw);
      }
      if (sw.t >= sw.dur) p.swing = null;
    }
    for (const id in p.weapons) {
      const w = p.weapons[id];
      const def = w.def, lvl = w.level;
      if (w.id === "orbit") {
        this.updateOrbit(dt, w, def, lvl);
        continue;
      }
      // Эволюция оружия (макс. уровень + карточка «ЭВОЛЮЦИЯ»): быстрее и злее.
      const evo = w.evolved && typeof EVOLUTIONS !== "undefined" ? EVOLUTIONS[w.id] : null;
      w.timer -= dt * p.attackSpeedMult * (evo ? 1.18 : 1);
      if (w.timer > 0) continue;
      if (w.id === "hammer") this.fireHammer(w, def, lvl);
      else if (w.id === "boomerang") this.fireBoomerang(w, def, lvl);
      else if (w.id === "lightning") this.castLightning(w, def, lvl);
      else if (w.id === "fireball") this.castFireball(w, def, lvl);
      else if (w.id === "coin") this.fireCoin(w, def, lvl);
      else if (w.id === "spear") this.fireSpear(w, def, lvl);
      else if (w.id === "flask") this.castFlask(w, def, lvl);
    }
  },

  fireHammer(w, def, lvl) {
    const p = this.player;
    if (!p || p.swing) { w.timer = 0.05; return; }
    const evo = w.evolved && typeof EVOLUTIONS !== "undefined" ? EVOLUTIONS.hammer : null;
    const range = def.range(lvl) + (evo ? (evo.rangeAdd || 0) : 0);
    const targets = this.nearestEnemies(p.pos.x, p.pos.z, range + 1.7, 1);
    if (!targets.length) { w.timer = 0.05; return; }
    const cd = def.cooldown(lvl) * (evo ? evo.cd : 1);
    // Замах занимает почти весь кулдаун (но не больше 0.56 с) — так скорость атаки
    // ускоряет и сам взмах, а урон не теряется из-за анимации.
    const dur = clamp((cd / Math.max(0.5, p.attackSpeedMult)) * 0.92, 0.3, 0.56);
    w.timer = Math.max(cd, dur * p.attackSpeedMult);
    const ang = Math.atan2(targets[0].pos.x - p.pos.x, targets[0].pos.z - p.pos.z);
    p.faceX = Math.sin(ang);
    p.faceZ = Math.cos(ang);
    p.swing = { t: 0, dur, range, dmg: def.damage(lvl) * (evo ? evo.dmg : 1), ang, hitDone: false, target: targets[0], w, evo };
    this.sfx("whoosh", 0.05);
  },

  /* Урон и физика в момент касания молота о землю. */
  resolveHammerImpact(p, sw) {
    const ang = sw.ang;
    const range = sw.range;
    p.facing = ang;
    p.faceX = Math.sin(ang);
    p.faceZ = Math.cos(ang);
    p.group.rotation.y = ang;

    const fxX = p.pos.x + Math.sin(ang) * Math.min(range * 0.5, 1.9);
    const fxZ = p.pos.z + Math.cos(ang) * Math.min(range * 0.5, 1.9);

    let hits = 0, kills = 0, critHit = false;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z;
      const maxD = range + e.radius + 0.35;
      const d2 = dx * dx + dz * dz;
      if (d2 > maxD * maxD) continue;
      const d = Math.hypot(dx, dz);
      const l = d || 1;
      // Чем ближе враг к эпицентру, тем сильнее отбрасывает.
      const k = 1.3 - 0.45 * clamp(d / (range + 0.5), 0, 1);
      const hpBefore = e.hp;
      _hammerHitOpts.knock.x = (dx / l) * 9.4 * k;
      _hammerHitOpts.knock.z = (dz / l) * 9.4 * k;
      _hammerHitOpts.launch = e.isBoss ? 0 : 4.4 + 2.4 * k;
      const dealt = this.damageEnemy(e, sw.dmg, _hammerHitOpts);
      if (dealt > sw.dmg * p.damageMult * 1.3) critHit = true;
      hits++;
      if (hpBefore > 0 && !e.alive) kills++;
    }

    /* Визуал и звук удара */
    this.hammerTrailEffect(p, ang, range);
    this.ringEffect(fxX, fxZ, 0xffd166, range + 0.8, 0.36, { opacity: 0.92, from: 0.16 });
    this.ringEffect(p.pos.x, p.pos.z, 0xfff0c2, range * 0.82, 0.25, { opacity: 0.66, from: 0.12, y: 0.12 });
    if (hits > 0) this.ringEffect(fxX, fxZ, 0xfff6d6, range * 0.55, 0.2, { opacity: 0.85, from: 0.3, y: 0.14 });
    this.scorchEffect(fxX, fxZ, range * 0.56, 0.9);

    // Пыль и камешки из-под молота
    this.burst(fxX, 0.3, fxZ, 0xcdbf9a, hits > 0 ? 12 : 7, { speed: 6.8, up: 5.2, size: 0.19, life: 0.52, gravity: 22 });
    this.burst(fxX, 0.25, fxZ, 0x8f8574, 5, { speed: 4.2, up: 2.4, size: 0.22, life: 0.6, gravity: 24 });
    if (hits > 0) {
      this.burst(fxX, 0.9, fxZ, 0xffd166, Math.min(16, 6 + hits * 2), { speed: 10.5, up: 8, size: 0.18, life: 0.42 });
      this.burst(fxX, 0.6, fxZ, 0xfff3cf, Math.min(10, 3 + hits), { speed: 7.5, up: 3.2, size: 0.14, life: 0.34, gravity: 12 });
    }

    // Взрывоопасные бочки рядом с ударом детонируют (цепная реакция — mechanics.js).
    if (this.detonateBarrelsNear) this.detonateBarrelsNear(fxX, fxZ, range * 0.6 + 0.9);

    // Эволюция «БОНК-БУРЯ»: по земле бежит вторая ударная волна с задержкой.
    if (sw.evo && sw.evo.wave && this.addTimedEvent) {
      const px = p.pos.x, pz = p.pos.z, r2 = sw.range * 0.9, d2 = sw.dmg * 0.6;
      this.addTimedEvent(0.2, () => {
        if (this.state !== "playing" || !this.player || !this.player.alive) return;
        this.ringEffect(px, pz, 0xffd166, r2 + 1.2, 0.34, { opacity: 0.9, from: 0.14 });
        this.ringEffect(px, pz, 0xfff3cf, r2 * 0.7, 0.24, { opacity: 0.6, from: 0.12, y: 0.1 });
        this.burst(px, 0.4, pz, 0xffd166, 12, { speed: 9, up: 4, size: 0.17, life: 0.4 });
        for (const e of this.enemies) {
          if (!e.alive) continue;
          const dx = e.pos.x - px, dz = e.pos.z - pz;
          const maxD = r2 + e.radius + 0.3;
          if (dx * dx + dz * dz > maxD * maxD) continue;
          const l = Math.hypot(dx, dz) || 1;
          _hammerHitOpts.knock.x = (dx / l) * 7.5;
          _hammerHitOpts.knock.z = (dz / l) * 7.5;
          _hammerHitOpts.launch = e.isBoss ? 0 : 3.6;
          this.damageEnemy(e, d2, _hammerHitOpts);
        }
        this.addShake(0.34);
        this.sfx("slam", 0.08);
        if (this.detonateBarrelsNear) this.detonateBarrelsNear(px, pz, r2);
      });
    }

    this.sfx("smash", 0.03);
    if (hits > 0) this.sfx("bonk", 0.05);
    this.addShake(hits > 0 ? 0.62 + Math.min(0.45, hits * 0.07) : 0.32);
    // Хит-стоп и всплывающая надпись (короткий, чтобы не ощущался как лаг).
    const stop = hits > 0 ? Math.min(0.028, 0.016 + hits * 0.003) : 0.012;
    this.hitStop = Math.max(this.hitStop || 0, stop);
    if (hits > 0 && (hits >= 2 || kills > 0 || critHit || Math.random() < 0.3)) {
      this.spawnFloatingText(fxX, 2.7, fxZ, hits >= 4 || kills >= 2 ? "БОНК!!!" : hits >= 2 ? "БОНК!" : "БОНК", "big");
    }
  },

  fireBoomerang(w, def, lvl) {
    const p = this.player;
    const evo = w.evolved && typeof EVOLUTIONS !== "undefined" ? EVOLUTIONS.boomerang : null;
    const range = def.range(lvl) * (evo ? evo.rangeMul : 1);
    const targets = this.nearestEnemies(p.pos.x, p.pos.z, range + 5, 1);
    if (!targets.length) { w.timer = 0.05; return; }
    w.timer = def.cooldown(lvl) * (evo ? evo.cd : 1);
    p.attackAnim = 0.32; p.attackKind = "throw";
    const count = def.count(lvl) + (evo ? (evo.extra || 0) : 0);
    const baseAng = Math.atan2(targets[0].pos.x - p.pos.x, targets[0].pos.z - p.pos.z);
    const spread = _boomerangSpread[clamp(count - 1, 0, 3)];
    const flight = 1.6 * (evo ? evo.rangeMul : 1);
    for (let i = 0; i < spread.length; i++) {
      const ang = baseAng + spread[i];
      const group = new THREE.Group();
      const blade1 = boxMesh(Assets.mat.boomerang, 0.95, 0.15, 0.2, -0.26, 0, 0, false);
      blade1.rotation.z = 0.62;
      const blade2 = boxMesh(Assets.mat.boomerang, 0.95, 0.15, 0.2, -0.26, 0, 0, false);
      blade2.rotation.z = -0.62;
      group.add(blade1, blade2);
      group.position.set(p.pos.x, 1.2, p.pos.z);
      this.scene.add(group);
      this.projectiles.push({
        kind: "boomerang", group,
        pos: new THREE.Vector3(p.pos.x, 1.2, p.pos.z),
        vel: new THREE.Vector3(Math.sin(ang) * 15, 0, Math.cos(ang) * 15),
        returnVel: 0, life: flight, maxLife: flight, damage: def.damage(lvl) * (evo ? evo.dmg : 1), range,
        hitSet: new Set(), radius: 0.8, dead: false
      });
    }
    this.sfx("throw");
  },

  castLightning(w, def, lvl) {
    const p = this.player;
    const evo = w.evolved && typeof EVOLUTIONS !== "undefined" ? EVOLUTIONS.lightning : null;
    const targets = this.nearestEnemies(p.pos.x, p.pos.z, def.range, def.targets(lvl) + (evo ? (evo.targetsAdd || 0) : 0));
    if (!targets.length) { w.timer = 0.1; return; }
    w.timer = def.cooldown(lvl) * (evo ? evo.cd : 1);
    p.attackAnim = 0.38; p.attackKind = "cast";
    const dmg = def.damage(lvl) * (evo ? evo.dmg : 1);
    let lastX = p.pos.x, lastZ = p.pos.z;
    for (let i = 0; i < targets.length; i++) {
      const e = targets[i];
      this.drawLightning(lastX, lastZ, e.pos.x, e.pos.z);
      _lightningHitOpts.knock.x = (e.pos.x - lastX) * 0.18;
      _lightningHitOpts.knock.z = (e.pos.z - lastZ) * 0.18;
      this.damageEnemy(e, dmg, _lightningHitOpts);
      if (evo && evo.stun) e.stunT = Math.max(e.stunT || 0, evo.stun * (e.isBoss ? 0.35 : 1));
      lastX = e.pos.x;
      lastZ = e.pos.z;
    }
    this.sfx("bolt");
  },

  castFireball(w, def, lvl) {
    const p = this.player;
    const evo = w.evolved && typeof EVOLUTIONS !== "undefined" ? EVOLUTIONS.fireball : null;
    const count = def.count(lvl) + (evo ? (evo.extra || 0) : 0);
    const targets = this.nearestEnemies(p.pos.x, p.pos.z, 22, count);
    if (!targets.length) { w.timer = 0.1; return; }
    w.timer = def.cooldown(lvl) * (evo ? evo.cd : 1);
    p.attackAnim = 0.32; p.attackKind = "throw";
    const dmg = def.damage(lvl) * (evo ? evo.dmg : 1);
    const radius = def.radius(lvl) + (evo ? (evo.radiusAdd || 0) : 0);
    for (let i = 0; i < count; i++) {
      const t = targets[i] || targets[targets.length - 1];
      const ang = Math.atan2(t.pos.x - p.pos.x, t.pos.z - p.pos.z) + rand(-0.2, 0.2);
      const group = new THREE.Group();
      const core = new THREE.Mesh(Assets.geo.sphere, Assets.mat.fireCore);
      core.scale.setScalar(0.34);
      const shell = new THREE.Mesh(Assets.geo.sphere, Assets.mat.fire);
      shell.scale.setScalar(0.46);
      group.add(shell, core);
      group.position.set(p.pos.x, 1.4, p.pos.z);
      this.scene.add(group);
      this.projectiles.push({
        kind: "fireball", group, pos: new THREE.Vector3(p.pos.x, 1.4, p.pos.z),
        vel: new THREE.Vector3(Math.sin(ang) * 11.5, 0, Math.cos(ang) * 11.5),
        life: 2.3, damage: dmg, radius, boom: radius, homing: 6.2, dead: false, burn: !!(evo && evo.burn)
      });
    }
    this.sfx("fire");
  },

  /* ------------------------------ Новые оружия героев ------------------------------ */
  // Гульден удачи: монетка летит к цели и рикошетит от врага к врагу.
  fireCoin(w, def, lvl) {
    const p = this.player;
    const evo = w.evolved && typeof EVOLUTIONS !== "undefined" ? EVOLUTIONS.coin : null;
    const targets = this.nearestEnemies(p.pos.x, p.pos.z, def.range || 14, 1);
    if (!targets.length) { w.timer = 0.06; return; }
    w.timer = def.cooldown(lvl) * (evo ? evo.cd : 1);
    p.attackAnim = 0.32; p.attackKind = "throw";
    const t = targets[0];
    const ang = Math.atan2(t.pos.x - p.pos.x, t.pos.z - p.pos.z);
    const group = new THREE.Group();
    const disk = new THREE.Mesh(Assets.geo.cyl, Assets.mat.gold);
    disk.scale.set(0.46, 0.1, 0.46); disk.rotation.x = Math.PI / 2; disk.castShadow = true;
    const rim = new THREE.Mesh(Assets.geo.torusThick, Assets.mat.gold);
    rim.scale.setScalar(0.46);
    const star = new THREE.Mesh(Assets.geo.octa, Assets.mat.orb);
    star.scale.set(0.2, 0.2, 0.14); star.position.z = 0.08;
    group.add(disk, rim, star);
    group.position.set(p.pos.x, 1.35, p.pos.z);
    this.scene.add(group);
    this.projectiles.push({
      kind: "coin", group, pos: new THREE.Vector3(p.pos.x, 1.35, p.pos.z),
      vel: new THREE.Vector3(Math.sin(ang) * 17, 0, Math.cos(ang) * 17),
      life: 2.6, maxLife: 2.6, damage: def.damage(lvl) * (evo ? evo.dmg : 1),
      bouncesLeft: def.bounces(lvl) + (evo ? (evo.bouncesAdd || 0) : 0) - 1,
      gold: !!(evo && evo.gold), hitSet: new Set(), radius: 0.8, dead: false
    });
    this.sfx("coin");
  },

  // Копьё Олимпа: прошивает врагов насквозь, на каждом попадании бьёт разрядом по соседям.
  fireSpear(w, def, lvl) {
    const p = this.player;
    const evo = w.evolved && typeof EVOLUTIONS !== "undefined" ? EVOLUTIONS.spear : null;
    const count = def.count(lvl) + (evo ? (evo.extra || 0) : 0);
    const targets = this.nearestEnemies(p.pos.x, p.pos.z, def.range || 17, count);
    if (!targets.length) { w.timer = 0.06; return; }
    w.timer = def.cooldown(lvl) * (evo ? evo.cd : 1);
    p.attackAnim = 0.32; p.attackKind = "throw";
    const baseAng = Math.atan2(targets[0].pos.x - p.pos.x, targets[0].pos.z - p.pos.z);
    const spread = count <= 1 ? [0] : count === 2 ? [-0.2, 0.2] : [-0.3, 0, 0.3];
    for (let i = 0; i < spread.length; i++) {
      const ang = baseAng + spread[i];
      const group = new THREE.Group();
      const shaft = new THREE.Mesh(Assets.geo.cyl, Assets.mat.wood);
      shaft.scale.set(0.07, 2.2, 0.07); shaft.rotation.x = Math.PI / 2; shaft.position.z = -0.4;
      const tipMat = Assets.mat.orb;
      const tip = new THREE.Mesh(Assets.geo.cone, tipMat);
      tip.scale.set(0.24, 0.8, 0.24); tip.rotation.x = Math.PI / 2; tip.position.z = 0.95;
      const guard = boxMesh(Assets.mat.gold, 0.42, 0.1, 0.12, 0, 0, 0.56, false);
      group.add(shaft, tip, guard);
      group.position.set(p.pos.x, 1.35, p.pos.z);
      group.rotation.y = ang;
      this.scene.add(group);
      this.projectiles.push({
        kind: "spear", group, pos: new THREE.Vector3(p.pos.x, 1.35, p.pos.z),
        vel: new THREE.Vector3(Math.sin(ang) * 21, 0, Math.cos(ang) * 21),
        life: 1.25, maxLife: 1.25, damage: def.damage(lvl) * (evo ? evo.dmg : 1),
        pierceLeft: 99, chain: 1 + (evo ? (evo.chainAdd || 0) : 0),
        centerHits: 0, hitSet: new Set(), radius: 0.9, dead: false
      });
    }
    this.sfx("throw");
  },

  // Чумная склянка: бросок по дуге, при падении разбивается и оставляет ядовитую лужу.
  castFlask(w, def, lvl) {
    const p = this.player;
    const evo = w.evolved && typeof EVOLUTIONS !== "undefined" ? EVOLUTIONS.flask : null;
    const count = def.count(lvl) + (evo ? (evo.extra || 0) : 0);
    let targets = this.nearestEnemies(p.pos.x, p.pos.z, def.range || 14, count);
    // Если врагов рядом нет — бросаем вперёд по направлению взгляда.
    if (!targets.length) { w.timer = 0.12; return; }
    w.timer = def.cooldown(lvl) * (evo ? evo.cd : 1);
    p.attackAnim = 0.32; p.attackKind = "throw";
    const radius = def.radius(lvl) + (evo ? (evo.radiusAdd || 0) : 0);
    const poolLife = def.poolLife(lvl) + (evo ? (evo.lifeAdd || 0) : 0);
    for (let i = 0; i < count; i++) {
      const t = targets[i] || targets[targets.length - 1];
      const ang = Math.atan2(t.pos.x - p.pos.x, t.pos.z - p.pos.z) + rand(-0.15, 0.15);
      const dist = clamp(Math.hypot(t.pos.x - p.pos.x, t.pos.z - p.pos.z) + rand(-0.4, 0.4), 3.2, 13);
      const tx = clamp(p.pos.x + Math.sin(ang) * dist, -ARENA_RADIUS + 1.5, ARENA_RADIUS - 1.5);
      const tz = clamp(p.pos.z + Math.cos(ang) * dist, -ARENA_RADIUS + 1.5, ARENA_RADIUS - 1.5);
      const flight = 0.62;
      const group = new THREE.Group();
      const glass = new THREE.MeshLambertMaterial({ color: 0xcfe8dd, transparent: true, opacity: 0.5 });
      const brew = new THREE.MeshBasicMaterial({ color: 0x9df07a });
      // Материалы склянки свои — при разбитии/удалении их нужно освободить вручную.
      glass.userData.ownMat = true;
      brew.userData.ownMat = true;
      const bulb = new THREE.Mesh(Assets.geo.sphere, glass); bulb.scale.setScalar(0.34);
      const liquid = new THREE.Mesh(Assets.geo.sphere, brew); liquid.scale.setScalar(0.23); liquid.position.y = -0.05;
      const neck = new THREE.Mesh(Assets.geo.cyl, glass); neck.scale.set(0.12, 0.3, 0.12); neck.position.y = 0.34;
      group.add(bulb, liquid, neck);
      group.position.set(p.pos.x, 1.5, p.pos.z);
      this.scene.add(group);
      const vx = (tx - p.pos.x) / flight, vz = (tz - p.pos.z) / flight;
      const vy = (0.25 - 1.5 + 0.5 * 22 * flight * flight) / flight;
      this.projectiles.push({
        kind: "flask", group, pos: new THREE.Vector3(p.pos.x, 1.5, p.pos.z),
        vel: new THREE.Vector3(vx, vy, vz), grav: 22,
        life: flight + 0.5, maxLife: flight + 0.5, damage: def.damage(lvl) * (evo ? evo.dmg : 1),
        poolRadius: radius, poolLife, slow: evo ? 1.4 : 1.0, radius: 0.5, dead: false
      });
    }
    this.sfx("throw");
  },

  updateProjectiles(dt) {
    const list = this.projectiles;
    if (!list.length) return;
    // Компактим массив на месте: без нового массива на каждый кадр.
    let write = 0;
    for (let i = 0; i < list.length; i++) {
      const pr = list[i];
      pr.life -= dt;
      if (pr.life <= 0) {
        if (this.disposeOwnMats) this.disposeOwnMats(pr.group);
        this.scene.remove(pr.group);
        continue;
      }

      if (pr.kind === "boomerang") {
        if (pr.life < pr.maxLife * 0.45) {
          const dx = this.player.pos.x - pr.pos.x, dz = this.player.pos.z - pr.pos.z;
          const d = Math.hypot(dx, dz) || 1;
          pr.returnVel = Math.min(24, pr.returnVel + dt * 36);
          pr.vel.x = (dx / d) * pr.returnVel;
          pr.vel.z = (dz / d) * pr.returnVel;
          if (d < 1.1) { this.scene.remove(pr.group); continue; }
        }
        pr.pos.x += pr.vel.x * dt;
        pr.pos.z += pr.vel.z * dt;
        pr.group.position.copy(pr.pos);
        pr.group.rotation.y += dt * 18;
        _boomerangHitOpts.knock.x = pr.vel.x * 0.07;
        _boomerangHitOpts.knock.z = pr.vel.z * 0.07;
        for (const e of this.enemies) {
          if (!e.alive || pr.hitSet.has(e.id)) continue;
          if (Math.hypot(e.pos.x - pr.pos.x, e.pos.z - pr.pos.z) > e.radius + pr.radius) continue;
          pr.hitSet.add(e.id);
          this.damageEnemy(e, pr.damage, _boomerangHitOpts);
        }
      } else if (pr.kind === "fireball") {
        const near = this.nearestEnemies(pr.pos.x, pr.pos.z, 12, 1)[0];
        if (near) {
          const desired = Math.atan2(near.pos.x - pr.pos.x, near.pos.z - pr.pos.z);
          const cur = Math.atan2(pr.vel.x, pr.vel.z);
          const ang = lerpAngle(cur, desired, 1 - Math.exp(-dt * pr.homing));
          const spd = Math.hypot(pr.vel.x, pr.vel.z) || 1;
          pr.vel.x = Math.sin(ang) * spd;
          pr.vel.z = Math.cos(ang) * spd;
        }
        pr.pos.x += pr.vel.x * dt;
        pr.pos.z += pr.vel.z * dt;
        pr.group.position.copy(pr.pos);
        pr.group.rotation.y += dt * 6;
        pr.group.rotation.x += dt * 4;
        this.spawnParticle(pr.pos.x + rand(-0.1, 0.1), pr.pos.y + rand(-0.1, 0.1), pr.pos.z + rand(-0.1, 0.1), rand(-0.6, 0.6), rand(0.2, 1.2), rand(-0.6, 0.6), Math.random() > 0.4 ? 0xff8a3d : 0xffd166, rand(0.12, 0.2), 0.35, 2);
        let boom = false;
        for (const e of this.enemies) {
          if (!e.alive) continue;
          const dx = e.pos.x - pr.pos.x, dz = e.pos.z - pr.pos.z;
          const hitR = e.radius + 0.8;
          if (dx * dx + dz * dz <= hitR * hitR) { boom = true; break; }
        }
        if (boom) {
          this.ringEffect(pr.pos.x, pr.pos.z, 0xff8a3d, pr.boom, 0.32, { opacity: 0.95 });
          this.burst(pr.pos.x, 0.8, pr.pos.z, 0xff8a3d, 12, { speed: 8, up: 7, size: 0.2, life: 0.5 });
          this.burst(pr.pos.x, 0.8, pr.pos.z, 0xffd166, 10, { speed: 6, up: 4, size: 0.15, life: 0.42 });
          for (const e of this.enemies) {
            if (!e.alive) continue;
            const d = Math.hypot(e.pos.x - pr.pos.x, e.pos.z - pr.pos.z);
            if (d > pr.boom + e.radius) continue;
            const l = d || 1;
            _fireHitOpts.knock.x = (e.pos.x - pr.pos.x) / l * 4.5;
            _fireHitOpts.knock.z = (e.pos.z - pr.pos.z) / l * 4.5;
            this.damageEnemy(e, pr.damage, _fireHitOpts);
          }
          this.sfx("explode");
          // Эволюция «Метеоритный дождь»: огонь оставляет горящую землю.
          if (pr.burn && this.spawnPool) {
            this.spawnPool({ x: pr.pos.x, z: pr.pos.z, r: pr.boom * 0.72, life: 2.6, dmg: pr.damage * 0.22, slow: 1, color: 0xff8a3d, burn: true });
          }
          if (this.detonateBarrelsNear) this.detonateBarrelsNear(pr.pos.x, pr.pos.z, pr.boom * 0.8);
          this.scene.remove(pr.group);
          continue;
        }
      } else if (pr.kind === "coin") {
        // Гульден удачи: летит к цели, рикошетит от врага к врагу.
        pr.pos.x += pr.vel.x * dt;
        pr.pos.z += pr.vel.z * dt;
        pr.group.position.copy(pr.pos);
        pr.group.rotation.y += dt * 18;
        pr.group.rotation.x = 0.35 + Math.sin(pr.life * 22) * 0.25;
        if (Math.random() < 0.35) this.spawnParticle(pr.pos.x, pr.pos.y, pr.pos.z, rand(-0.4, 0.4), rand(0.2, 0.8), rand(-0.4, 0.4), 0xffd166, 0.11, 0.25, 1);
        let hit = null, hitD = Infinity;
        for (const e of this.enemies) {
          if (!e.alive || pr.hitSet.has(e.id)) continue;
          const d = Math.hypot(e.pos.x - pr.pos.x, e.pos.z - pr.pos.z);
          if (d <= e.radius + pr.radius && d < hitD) { hit = e; hitD = d; }
        }
        if (hit) {
          pr.hitSet.add(hit.id);
          _coinHitOpts.knock.x = pr.vel.x * 0.16;
          _coinHitOpts.knock.z = pr.vel.z * 0.16;
          this.damageEnemy(hit, pr.damage, _coinHitOpts);
          this.sfx("coin", 0.06);
          this.burst(hit.pos.x, (hit.baseY || 0) + 1.0, hit.pos.z, 0xffd166, 6, { speed: 4, up: 3, size: 0.14, life: 0.3 });
          if (pr.gold && Math.random() < 0.5) {
            // «Золотой дождь»: с врагов звенит золото.
            const ga = Math.random() * TAU;
            this.spawnPickup("coin", clamp(hit.pos.x + Math.cos(ga) * 0.6, -ARENA_RADIUS + 2, ARENA_RADIUS - 2), clamp(hit.pos.z + Math.sin(ga) * 0.6, -ARENA_RADIUS + 2, ARENA_RADIUS - 2), 1);
          }
          if (pr.bouncesLeft > 0) {
            pr.bouncesLeft--;
            const next = this.nearestEnemies(pr.pos.x, pr.pos.z, 11, 6).find((o) => o.alive && !pr.hitSet.has(o.id));
            if (next) {
              const ang = Math.atan2(next.pos.x - pr.pos.x, next.pos.z - pr.pos.z);
              const spd = Math.hypot(pr.vel.x, pr.vel.z) || 17;
              pr.vel.x = Math.sin(ang) * spd;
              pr.vel.z = Math.cos(ang) * spd;
              pr.life = Math.min(pr.maxLife, Math.max(pr.life, 0.8));
              this.ringEffect(pr.pos.x, pr.pos.z, 0xffd166, 1.3, 0.2, { opacity: 0.7, from: 0.3, y: 0.5 });
            } else {
              pr.life = Math.min(pr.life, 0.18);
            }
          } else {
            pr.life = Math.min(pr.life, 0.1);
          }
        }
      } else if (pr.kind === "spear") {
        // Копьё Олимпа: прошивает врагов насквозь, разряд перескакивает на соседей.
        pr.pos.x += pr.vel.x * dt;
        pr.pos.z += pr.vel.z * dt;
        pr.group.position.copy(pr.pos);
        pr.group.rotation.z += dt * 6;
        if (Math.random() < 0.55) this.spawnParticle(pr.pos.x + rand(-0.3, 0.3), pr.pos.y + rand(-0.2, 0.2), pr.pos.z + rand(-0.3, 0.3), rand(-1, 1), rand(-0.2, 1.0), rand(-1, 1), 0x8fd3ff, 0.12, 0.22, 1);
        for (const e of this.enemies) {
          if (!e.alive || pr.hitSet.has(e.id)) continue;
          const d = Math.hypot(e.pos.x - pr.pos.x, e.pos.z - pr.pos.z);
          if (d > e.radius + pr.radius) continue;
          pr.hitSet.add(e.id);
          pr.centerHits = (pr.centerHits || 0) + 1;
          _spearHitOpts.knock.x = pr.vel.x * 0.09;
          _spearHitOpts.knock.z = pr.vel.z * 0.09;
          this.damageEnemy(e, pr.damage, _spearHitOpts);
          this.burst(pr.pos.x, 1.2, pr.pos.z, 0xbfe9ff, 7, { speed: 5, up: 4, size: 0.15, life: 0.32 });
          const chain = pr.chain || 0;
          if (chain > 0) {
            const near = this.nearestEnemies(e.pos.x, e.pos.z, 6.5, chain + 2).filter((o) => o !== e && !pr.hitSet.has(o.id));
            let lastX = e.pos.x, lastZ = e.pos.z;
            for (let c = 0; c < chain && c < near.length; c++) {
              const o = near[c];
              if (!o.alive) continue;
              if (this.lightningStrike) this.lightningStrike(lastX, lastZ, o.pos.x, o.pos.z, { life: 0.18, color: 0x8fd3ff });
              lastX = o.pos.x; lastZ = o.pos.z;
              _spearHitOpts.knock.x = 0; _spearHitOpts.knock.z = 0;
              this.damageEnemy(o, pr.damage * 0.45, _spearHitOpts);
              if (o.alive) o.slowT = Math.max(o.slowT || 0, 0.5);
            }
            this.sfx("bolt", 0.05);
          }
          // Босса копьё не прошивает насквозь.
          if (e.isBoss) pr.life = Math.min(pr.life, 0.05);
        }
      } else if (pr.kind === "flask") {
        // Чумная склянка: летит по дуге и разбивается о землю.
        pr.vel.y -= (pr.grav || 22) * dt;
        pr.pos.x += pr.vel.x * dt;
        pr.pos.y += pr.vel.y * dt;
        pr.pos.z += pr.vel.z * dt;
        pr.group.position.copy(pr.pos);
        pr.group.rotation.x += dt * 7;
        pr.group.rotation.z += dt * 5;
        if (Math.random() < 0.4) this.spawnParticle(pr.pos.x, pr.pos.y, pr.pos.z, rand(-0.3, 0.3), rand(0, 0.6), rand(-0.3, 0.3), 0x9df07a, 0.09, 0.3, 2);
        if (pr.pos.y <= 0.3) {
          if (this.breakFlask) this.breakFlask(pr);
          if (this.disposeOwnMats) this.disposeOwnMats(pr.group);
          this.scene.remove(pr.group);
          continue;
        }
      }
      list[write++] = pr;
    }
    list.length = write;
  },

  /* ------------------------------ Урон ------------------------------ */
  damageEnemy(e, amount, opts) {
    if (!opts) opts = _noHitOpts;
    if (!e.alive) return 0;
    let dmg = amount * (this.player ? this.player.damageMult : 1);
    // Проклятые обелиски: +12% урона героя за каждое проклятие.
    if ((this.curseLevel || 0) > 0) dmg *= 1 + 0.12 * this.curseLevel;
    let crit = false;
    if (this.player) {
      // «Орёл» Дона временно повышает шанс крита (critBuffT / critBuffAmt).
      const cc = this.player.critChance + ((this.player.critBuffT || 0) > 0 ? (this.player.critBuffAmt || 0) : 0);
      if (Math.random() < cc) {
        crit = true;
        dmg *= this.player.critMult;
      }
    }
    dmg = Math.max(1, dmg);
    e.hp -= dmg;
    e.hitFlash = 0.12;
    if (opts.knock) {
      const km = e.isBoss ? 0.12 : 1;
      e.knock.x += opts.knock.x * km;
      e.knock.z += opts.knock.z * km;
    } else if (this.player) {
      // Базовое отбрасывание от героя, если оружие не задало своё.
      const dx = e.pos.x - this.player.pos.x;
      const dz = e.pos.z - this.player.pos.z;
      const l = Math.hypot(dx, dz) || 1;
      const km = e.isBoss ? 0.1 : 1;
      const force = (opts.kind === "fire" || opts.kind === "lightning") ? 2.8 : 2.0;
      e.knock.x += (dx / l) * force * km;
      e.knock.z += (dz / l) * force * km;
    }
    if (opts.heavy) {
      // Тяжёлый удар: врага расплющивает, а не-босса подбрасывает в воздух.
      e.squash = 0.26;
      e.hitFlash = 0.16;
      if (!e.isBoss && opts.launch) e.popV = Math.max(e.popV || 0, opts.launch);
    }
    // Микро-тряска и лёгкий визуальный отклик на попадание.
    if (!opts.silentHit) {
      this.addShake(crit ? 0.08 : 0.04);
      if (!opts.noBurst) this.burst(e.pos.x, (e.baseY || 0) + 0.9, e.pos.z, crit ? 0xfff0a8 : 0xffe2a8, crit ? 4 : 2, _hitBurstOpts);
    }
    const showNum = !opts.silent && (crit || e.isBoss || e.hp <= 0 || Math.random() < 0.55);
    if (showNum) {
      const txt = crit ? Math.round(dmg) + "!" : String(Math.round(dmg));
      this.spawnFloatingText(e.pos.x, e.baseY + e.scale * 2.1, e.pos.z, txt, crit ? "crit" : "dmg");
    }
    if (!opts.silentHit) this.sfx("hit", 0.05);
    if (e.isBoss && e === this.activeBoss) this.updateBossBar();
    if (e.hp <= 0) this.killEnemy(e, opts);
    return dmg;
  },
  killEnemy(e, opts = _noHitOpts) {
    if (!e.alive) return;
    e.alive = false;
    this.scene.remove(e.group);
    this.kills++;
    this.score += e.score;
    if (!e.isBoss) this.sfx("kill", 0.07);
    const color = e.isBoss ? e.color : e.elite ? 0xffd166 : this._enemyDefColor(e);
    this.burst(e.pos.x, e.baseY + 0.9, e.pos.z, color, e.isBoss ? 40 : e.elite ? 18 : 9,
      e.isBoss ? _bossDeathBurstOpts : _deathBurstOpts);
    if (opts.kind === "hammer" && !e.isBoss) {
      // Отдельная россыпь щебня и золотых искр для добивания молотом.
      this.burst(e.pos.x, e.baseY + 0.8, e.pos.z, 0xfff0c2, 6, _hammerKillBurst1Opts);
      this.burst(e.pos.x, e.baseY + 0.5, e.pos.z, 0x9a8f7a, 5, _hammerKillBurst2Opts);
    }
    this.dropLoot(e);
    if (e.isBoss) this.onBossDeath(e);
  },

  onBossDeath(e) {
    if (this.activeBoss === e) this.hideBossBar();
    this.addShake(0.8);
    this.sfx("bossDown");
    this.showBanner("БОСС ПОВЕРЖЕН", e.name.toUpperCase(), `+${e.score} очков. Забери добычу.`);
    this.spawnPickup("chest", clamp(e.pos.x + 1.2, -ARENA_RADIUS + 2, ARENA_RADIUS - 2), clamp(e.pos.z, -ARENA_RADIUS + 2, ARENA_RADIUS - 2), 1);
    this.spawnPickup("heart", clamp(e.pos.x - 1.2, -ARENA_RADIUS + 2, ARENA_RADIUS - 2), clamp(e.pos.z, -ARENA_RADIUS + 2, ARENA_RADIUS - 2), 1);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU;
      this.spawnPickup("xp", clamp(e.pos.x + Math.cos(a) * 2.2, -ARENA_RADIUS + 2, ARENA_RADIUS - 2), clamp(e.pos.z + Math.sin(a) * 2.2, -ARENA_RADIUS + 2, ARENA_RADIUS - 2), 3);
    }
    // Этапы бесконечны: финального босса больше нет, победу по уровню/боссу не запускаем.
    // Таймер следующего босса уже выставлен в spawnBoss (расписание этапа или бесконечный режим).
    this.bossIndex++;
  },

  bossShockwave(e, radius) {
    this.ringEffect(e.pos.x, e.pos.z, e.color || 0xff8a5a, radius, 0.42, { opacity: 0.95 });
    this.ringEffect(e.pos.x, e.pos.z, 0xffffff, radius * 0.55, 0.24, { opacity: 0.6 });
    this.burst(e.pos.x, 0.6, e.pos.z, e.color || 0xff8a5a, 16, { speed: 7, up: 5, size: 0.2, life: 0.5 });
    const p = this.player;
    if (p && p.alive) {
      const d = Math.hypot(p.pos.x - e.pos.x, p.pos.z - e.pos.z);
      if (d < radius + p.radius) this.damagePlayer(e.dmg * 1.4, e.pos);
    }
  },

  bossSlam(e) {
    if (!e || !e.alive) return;
    const radius = e.slamRadius || 4.8;
    this.bossShockwave(e, radius);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU;
      this.spawnParticle(e.pos.x + Math.cos(a) * radius * 0.75, 0.3, e.pos.z + Math.sin(a) * radius * 0.75, Math.cos(a) * 3, rand(1, 4), Math.sin(a) * 3, 0xc8b07a, rand(0.18, 0.3), 0.6, 12);
    }
    this.sfx("slam");
    this.addShake(0.45);
  },

  // Числовой цвет смерти врага по def.color с кэшем: без parseInt/slice на каждый килл.
  _enemyDefColor(e) {
    const hex = (e.def && e.def.color) ? e.def.color : "#ffffff";
    let c = _deathColorCache[hex];
    if (c === undefined) c = _deathColorCache[hex] = parseInt(hex.slice(1), 16);
    return c;
  },

  drawLightning(x1, z1, x2, z2) {
    // Яркий 3D-разряд: молния с неба + дуга от источника/предыдущей цели к цели + вспышка.
    if (this.lightningStrike) this.lightningStrike(x1, z1, x2, z2, _lightningStrikeOpts);
    // Кольца и блик на земле в точке попадания.
    this.ringEffect(x2, z2, 0x9ad7ff, 2.15, 0.24, _lightningRing1Opts);
    this.ringEffect(x2, z2, 0xffffff, 1.2, 0.2, _lightningRing2Opts);
    this.burst(x2, 1.0, z2, 0xbfeeff, 9, _lightningBurstOpts);
  },

  damagePlayer(amount, sourcePos = null) {
    const p = this.player;
    if (!p || !p.alive || p.invuln > 0 || this.state !== "playing") return;
    const dmg = Math.max(1, amount * p.armor);
    p.hp -= dmg;
    p.hurtFlash = 0.35;
    p.invuln = 0.65;
    this.addShake(0.35);
    this.showDamageFlash();
    this.sfx("hurt");
    this.spawnFloatingText(p.pos.x, 2.6, p.pos.z, "-" + Math.round(dmg), "hurt");
    // физический толчок игрока от удара
    if (sourcePos) {
      const dx = p.pos.x - sourcePos.x, dz = p.pos.z - sourcePos.z;
      const d = Math.hypot(dx, dz) || 1;
      p.pushVX = (p.pushVX || 0) + (dx / d) * 7.5;
      p.pushVZ = (p.pushVZ || 0) + (dz / d) * 7.5;
      p.vy = Math.max(p.vy || 0, 2.5);
    } else {
      p.vy = Math.max(p.vy || 0, 1.5);
    }
    this.burst(p.pos.x, 1.2, p.pos.z, 0xff4d6d, 10, { speed: 5.2, up: 5.2, size: 0.14, life: 0.35 });
    if (p.hp <= 0) {
      p.hp = 0;
      if (p.revives > 0) {
        p.revives--;
        p.hp = p.maxHp * 0.45;
        p.invuln = 2.2;
        this.spawnFloatingText(p.pos.x, 3.2, p.pos.z, "ВТОРОЙ ШАНС!", "heal");
        this.ringEffect(p.pos.x, p.pos.z, 0x8dffb8, 3.5, 0.5, { opacity: 0.9 });
        this.sfx("level");
        return;
      }
      this.gameOver();
    }
  },

  /* ------------------------------ Утилиты ------------------------------ */
  pointSegDist(px, pz, ax, az, bx, bz) {
    const abx = bx - ax, abz = bz - az;
    const ab2 = abx * abx + abz * abz || 1;
    let t = ((px - ax) * abx + (pz - az) * abz) / ab2;
    t = clamp(t, 0, 1);
    const cx = ax + abx * t, cz = az + abz * t;
    return Math.hypot(px - cx, pz - cz);
  }
});
