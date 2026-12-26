/* ==========================================================================
   BONKFELL — механики из Go Next!: активные способности героев, прыжки,
   двойной прыжок и «нырок», подкат, взрывные бочки, ядовитые лужи, смерчи,
   проклятые обелиски и таймеры. Подключается после combat.js / hero.js.
   ========================================================================== */
"use strict";

// Переиспользуемые опции удара для механик (без аллокаций в горячем пути).
const _mechKnock = { x: 0, z: 0 };
const _mechHeavyOpts = { kind: "ability", heavy: true, launch: 5.4, knock: _mechKnock };
const _mechQuietOpts = { kind: "poison", silent: true, silentHit: true, knock: _mechKnock };
const _mechDiveOpts = { kind: "hammer", heavy: true, launch: 4.4, knock: _mechKnock };
const _mechBarrelOpts = { kind: "fire", heavy: true, launch: 5.4, knock: _mechKnock };
const _mechLightningOpts = { kind: "lightning", knock: _mechKnock };

Object.assign(Game.prototype, {
  /* ------------------------------ Забег и очистка ------------------------------ */

  emptyMech() {
    return { barrels: [], obelisks: [], pools: [], tornadoes: [], visuals: [], timed: [] };
  },

  initMechanicsRun(keepMenu = false) {
    this.curseLevel = 0;
    if (!this.mech) this.mech = this.emptyMech();
    this.mech.timed.length = 0;
    this._nearObelisk = null;
    const p = this.player;
    if (p) {
      p.abilityCd = 0;
      p.jumpsLeft = p.maxJumps || 2;
      p.jumpRequested = false;
      p.diving = false;
      p.slideTime = 0;
      p.slideCd = 0;
      p.diveCd = 0;
      p.airTime = 0;
      p.yOff = 0;
      p.vy = 0;
      p.critBuffT = 0;
    }
    if (keepMenu) return;
    this.spawnBarrels(14);
    this.spawnObelisks();
  },

  clearMechanicEntities() {
    const m = this.mech;
    if (!m) return;
    const kill = (obj, mats) => {
      if (!obj) return;
      if (obj.parent) obj.parent.remove(obj);
      if (mats) for (const mat of mats) if (mat && mat.dispose) mat.dispose();
    };
    for (const b of m.barrels || []) kill(b.group, b.mats);
    for (const o of m.obelisks || []) kill(o.group, o.mats);
    for (const pool of m.pools || []) { kill(pool.mesh, [pool.mesh && pool.mesh.material]); kill(pool.mesh2, [pool.mesh2 && pool.mesh2.material]); }
    for (const t of m.tornadoes || []) kill(t.group, t.mats);
    for (const v of m.visuals || []) kill(v.obj, v.mats);
    this.mech = this.emptyMech();
    this.curseLevel = 0;
    this._nearObelisk = null;
  },

  // Освобождает только «свои» материалы группы (помеченные userData.ownMat).
  disposeOwnMats(root) {
    if (!root || !root.traverse) return;
    root.traverse((n) => {
      if (!n.isMesh) return;
      const mats = Array.isArray(n.material) ? n.material : [n.material];
      for (const mat of mats) if (mat && mat.userData && mat.userData.ownMat && mat.dispose) mat.dispose();
    });
  },

  // Отложенное событие: используется способностями (серии молний, ударные волны).
  addTimedEvent(t, fn) {
    if (!this.mech) return;
    this.mech.timed.push({ t, fn });
  },

  // Короткоживущий визуальный объект с покадровой анимацией (монетка, золотой дождь).
  addVisual(obj, dur, update, mats = []) {
    if (!this.mech) return;
    this.scene.add(obj);
    this.mech.visuals.push({ obj, t: 0, dur, update, mats });
  },

  /* ------------------------------ Паркур: прыжок, нырок, подкат ------------------------------ */

  requestJump() {
    const p = this.player;
    if (this.state !== "playing" || !p || !p.alive) return;
    p.jumpRequested = true;
  },

  requestDive() {
    const p = this.player;
    if (this.state !== "playing" || !p || !p.alive) return;
    if ((p.yOff || 0) < 0.35 || p.diving || (p.diveCd || 0) > 0) return;
    p.diving = true;
    p.vy = -24;
    p.diveCd = 0.9;
    // Нырок идёт с ускорением вперёд по направлению ввода или взгляда.
    let dx = p.moveX || 0, dz = p.moveZ || 0;
    if (Math.hypot(dx, dz) < 0.1) { dx = p.faceX || 0; dz = p.faceZ ?? 1; }
    const l = Math.hypot(dx, dz) || 1;
    p.pushVX = (p.pushVX || 0) + (dx / l) * 6.0;
    p.pushVZ = (p.pushVZ || 0) + (dz / l) * 6.0;
    this.sfx("dive", 0.08);
  },

  requestSlide() {
    const p = this.player;
    if (this.state !== "playing" || !p || !p.alive) return;
    if (p.slideTime > 0 || (p.slideCd || 0) > 0 || p.dashTime > 0) return;
    if ((p.yOff || 0) > 0.35) return;
    let dx = p.moveX || 0, dz = p.moveZ || 0;
    if (Math.hypot(dx, dz) < 0.1) { dx = p.faceX || 0; dz = p.faceZ ?? 1; }
    const l = Math.hypot(dx, dz) || 1;
    p.slideDir.set(dx / l, 0, dz / l);
    p.slideTime = 0.42;
    p.slideCd = p.slideCdMax || 1.5;
    p.invuln = Math.max(p.invuln || 0, 0.2);
    if (p.swing) p.swing = null;
    if (p.dashTime > 0) p.dashTime = 0;
    this.sfx("dash", 0.1);
    this.ringEffect(p.pos.x, p.pos.z, 0xffe08a, 1.7, 0.24, { opacity: 0.65, from: 0.3, y: 0.08 });
  },

  handleJump(p) {
    if (!p.jumpRequested) return;
    p.jumpRequested = false;
    if ((p.jumpsLeft || 0) <= 0) return;
    const first = (p.yOff || 0) <= 0.02 && !p.diving;
    p.jumpsLeft--;
    p.diving = false;
    p.vy = first ? 11.2 : 10.4;
    this.sfx("jump", 0.08);
    this.ringEffect(p.pos.x, p.pos.z, first ? 0xcdbf9a : 0x9fe8ff, first ? 1.6 : 2.0, 0.28, { opacity: 0.7, from: 0.3 });
    this.burst(p.pos.x, 0.15, p.pos.z, first ? 0xcdbf9a : 0x9fe8ff, 7, { speed: 2.8, up: 2.0, size: 0.13, life: 0.3, gravity: 12 });
  },

  // Хук из applyPlayerPhysics: приземление сбрасывает прыжки и запускает «нырок».
  onPlayerLand(p, impact) {
    if (!p || !p.alive) return;
    p.jumpsLeft = p.maxJumps || 2;
    p.airTime = 0;
    if (p.diving) {
      p.diving = false;
      const px = p.pos.x, pz = p.pos.z;
      const R = 4.6;
      const dmg = 12 + (p.level || 1) * 1.6;
      p.invuln = Math.max(p.invuln || 0, 0.25);
      this.ringEffect(px, pz, 0xffe08a, R + 0.6, 0.4, { opacity: 0.95, from: 0.1 });
      this.ringEffect(px, pz, 0xffffff, R * 0.55, 0.28, { opacity: 0.75, from: 0.15, y: 0.12 });
      this.burst(px, 0.35, pz, 0xcdbf9a, 16, { speed: 8, up: 4.5, size: 0.18, life: 0.45, gravity: 18 });
      this.addShake(0.6);
      this.sfx("slam", 0.06);
      for (const e of this.enemies) {
        if (!e.alive) continue;
        const dx = e.pos.x - px, dz = e.pos.z - pz;
        const d = Math.hypot(dx, dz);
        if (d > R + e.radius) continue;
        const l = d || 1;
        _mechKnock.x = (dx / l) * 11; _mechKnock.z = (dz / l) * 11;
        this.damageEnemy(e, dmg, _mechDiveOpts);
        if (e.alive) e.stunT = Math.max(e.stunT || 0, e.isBoss ? 0.25 : 0.7);
      }
      this.detonateBarrelsNear(px, pz, R * 0.8);
    } else if (impact > 9) {
      this.burst(p.pos.x, 0.2, p.pos.z, 0xcdbf9a, 7, { speed: 3.4, up: 2.4, size: 0.14, life: 0.34, gravity: 18 });
    }
  },

  /* ------------------------------ Главный апдейт механик ------------------------------ */

  updateMechanics(dt) {
    const m = this.mech;
    if (!m) return;
    const p = this.player;
    if (p && p.alive) {
      p.slideCd = Math.max(0, (p.slideCd || 0) - dt);
      p.diveCd = Math.max(0, (p.diveCd || 0) - dt);
      if (p.critBuffT > 0) p.critBuffT = Math.max(0, p.critBuffT - dt);
      this.handleJump(p);
    }
    this.updateTimed(dt);
    this.updateBarrels(dt);
    this.updateObelisks(dt);
    this.updatePools(dt);
    this.updateTornadoes(dt);
    this.updatePoison(dt);
    this.updateVisuals(dt);
  },

  updateTimed(dt) {
    const timed = this.mech.timed;
    if (!timed.length) return;
    const due = [];
    let w = 0;
    const n = timed.length;
    for (let i = 0; i < n; i++) {
      const ev = timed[i];
      ev.t -= dt;
      if (ev.t <= 0) due.push(ev); else timed[w++] = ev;
    }
    timed.length = w;
    for (const ev of due) {
      // Колбэк может добавить новые события через addTimedEvent — они уже не потеряются.
      try { ev.fn(); } catch (err) { console.error(err); }
    }
  },

  updateVisuals(dt) {
    const vis = this.mech.visuals;
    if (!vis.length) return;
    let w = 0;
    for (let i = 0; i < vis.length; i++) {
      const v = vis[i];
      v.t += dt;
      const k = clamp(v.t / v.dur, 0, 1);
      v.update(v.obj, k, dt);
      if (v.t >= v.dur) {
        if (v.obj.parent) v.obj.parent.remove(v.obj);
        for (const mat of v.mats) if (mat && mat.dispose) mat.dispose();
        continue;
      }
      vis[w++] = v;
    }
    vis.length = w;
  },

  /* ------------------------------ Взрывные бочки ------------------------------ */

  spawnBarrels(count = 14) {
    const m = this.mech;
    const wood = 0x8a5a2d, dark = 0x3b4252;
    const pickPos = () => {
      for (let tries = 0; tries < 30; tries++) {
        const a = Math.random() * TAU;
        const r = 10 + Math.random() * (ARENA_RADIUS - 20);
        const x = Math.cos(a) * r, z = Math.sin(a) * r;
        if (Math.hypot(x, z) < 8) continue;
        let ok = true;
        for (const o of this.obstacles || []) {
          if (Math.hypot(x - o.x, z - o.z) < o.r + 2.0) { ok = false; break; }
        }
        if (!ok) continue;
        for (const b of m.barrels) if (Math.hypot(x - b.x, z - b.z) < 5) { ok = false; break; }
        for (const o of m.obelisks) if (Math.hypot(x - o.x, z - o.z) < 4) { ok = false; break; }
        if (ok) return { x, z };
      }
      return null;
    };
    for (let i = 0; i < count; i++) {
      const pos = pickPos();
      if (!pos) continue;
      const bodyMat = new THREE.MeshLambertMaterial({ color: wood, emissive: 0x2a1606, emissiveIntensity: 0.35 });
      const hoopMat = new THREE.MeshLambertMaterial({ color: dark });
      const fuseMat = new THREE.MeshBasicMaterial({ color: 0xffb347 });
      const ringMat = new THREE.MeshBasicMaterial({ color: 0xff6a3d, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide });
      const group = new THREE.Group();
      const body = new THREE.Mesh(Assets.geo.cyl, bodyMat);
      body.scale.set(0.56, 1.18, 0.56); body.position.y = 0.6; body.castShadow = true;
      const cap = new THREE.Mesh(Assets.geo.cyl, bodyMat);
      cap.scale.set(0.5, 0.08, 0.5); cap.position.y = 1.2;
      const h1 = new THREE.Mesh(Assets.geo.torusThick, hoopMat);
      h1.scale.setScalar(0.57); h1.rotation.x = Math.PI / 2; h1.position.y = 0.3;
      const h2 = new THREE.Mesh(Assets.geo.torusThick, hoopMat);
      h2.scale.setScalar(0.57); h2.rotation.x = Math.PI / 2; h2.position.y = 0.92;
      const fuse = new THREE.Mesh(Assets.geo.octa, fuseMat);
      fuse.scale.set(0.16, 0.22, 0.16); fuse.position.set(0.12, 1.34, 0);
      const ring = new THREE.Mesh(Assets.geo.ring, ringMat);
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.07; ring.scale.setScalar(1.25); ring.renderOrder = 1;
      group.add(body, cap, h1, h2, fuse, ring);
      group.position.set(pos.x, 0, pos.z);
      group.rotation.y = Math.random() * TAU;
      this.scene.add(group);
      m.barrels.push({
        group, x: pos.x, z: pos.z, r: 0.62, fuse: 0, exploded: false,
        ring, fuseMesh: fuse, mats: [bodyMat, hoopMat, fuseMat, ringMat], phase: Math.random() * TAU
      });
    }
  },

  igniteBarrel(b, delay = 0.42) {
    if (!b || b.exploded || b.fuse > 0) return;
    b.fuse = delay;
    this.sfx("fire", 0.05);
  },

  // Детонирует бочки в радиусе (вызывается ударом молота, способностями, взрывами).
  detonateBarrelsNear(x, z, radius) {
    const m = this.mech;
    if (!m || !m.barrels || !m.barrels.length) return;
    for (const b of m.barrels) {
      if (b.exploded || b.fuse > 0) continue;
      if (Math.hypot(b.x - x, b.z - z) <= radius + b.r) this.igniteBarrel(b, 0.14);
    }
  },

  updateBarrels(dt) {
    const m = this.mech;
    const now = this.time || 0;
    for (const b of m.barrels) {
      if (b.exploded) continue;
      if (b.fuse > 0) {
        b.fuse -= dt;
        const f = clamp(1 - b.fuse / 0.42, 0, 1);
        b.group.rotation.z = Math.sin(b.fuse * 70) * 0.1;
        b.ring.scale.setScalar(1.25 + 0.55 * f + Math.sin(now * 40) * 0.12);
        b.ring.material.opacity = 0.4 + 0.45 * f;
        if (b.fuseMesh) b.fuseMesh.scale.setScalar(0.18 + 0.1 * Math.sin(now * 50));
        if (b.fuse <= 0) this.explodeBarrel(b);
      } else {
        b.ring.material.opacity = 0.2 + 0.12 * Math.sin(now * 2.4 + b.phase);
        b.ring.scale.setScalar(1.25 + 0.1 * Math.sin(now * 2.4 + b.phase));
      }
    }
  },

  explodeBarrel(b) {
    if (!b || b.exploded) return;
    b.exploded = true;
    if (b.group.parent) b.group.parent.remove(b.group);
    for (const mat of b.mats) if (mat && mat.dispose) mat.dispose();
    const x = b.x, z = b.z;
    const radius = 4.5;
    const stage = Math.max(1, this.stage || 1);
    const dmg = 26 + (stage - 1) * 6;
    this.explosionEffect(x, z, radius, 0xff8a3d);
    this.scorchEffect(x, z, radius * 0.8, 0.9);
    this.addShake(0.55);
    this.sfx("explode", 0.04);
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const dx = e.pos.x - x, dz = e.pos.z - z;
      const d = Math.hypot(dx, dz);
      if (d > radius + e.radius) continue;
      const l = d || 1;
      const fall = clamp(1 - d / (radius + 1), 0.35, 1);
      _mechKnock.x = (dx / l) * 12 * fall; _mechKnock.z = (dz / l) * 12 * fall;
      this.damageEnemy(e, dmg * fall, _mechBarrelOpts);
    }
    // Цепная реакция: соседние бочки подрываются с небольшой задержкой.
    for (const o of this.mech.barrels) {
      if (o.exploded || o === b || o.fuse > 0) continue;
      const d = Math.hypot(o.x - x, o.z - z);
      if (d < 5.4) this.igniteBarrel(o, 0.15 + d * 0.03);
    }
    // Героя отбрасывает взрывной волной, но не ранит.
    const p = this.player;
    if (p && p.alive) {
      const dx = p.pos.x - x, dz = p.pos.z - z, d = Math.hypot(dx, dz);
      if (d < radius) {
        const l = d || 1;
        p.pushVX = (p.pushVX || 0) + (dx / l) * 8;
        p.pushVZ = (p.pushVZ || 0) + (dz / l) * 8;
        if ((p.yOff || 0) < 0.6) p.vy = Math.max(p.vy || 0, 4.4);
      }
    }
  },

  /* ------------------------------ Проклятые обелиски ------------------------------ */

  spawnObelisks() {
    const m = this.mech;
    const count = 2;
    for (let i = 0; i < count; i++) {
      let pos = null;
      for (let tries = 0; tries < 40 && !pos; tries++) {
        const a = Math.random() * TAU;
        const r = 17 + Math.random() * (ARENA_RADIUS - 34);
        const x = Math.cos(a) * r, z = Math.sin(a) * r;
        if (Math.hypot(x, z) < 15) continue;
        let ok = true;
        for (const o of this.obstacles || []) if (Math.hypot(x - o.x, z - o.z) < o.r + 2.6) { ok = false; break; }
        if (!ok) continue;
        for (const b of m.barrels) if (Math.hypot(x - b.x, z - b.z) < 4) { ok = false; break; }
        for (const o of m.obelisks) if (Math.hypot(x - o.x, z - o.z) < 14) { ok = false; break; }
        if (ok) pos = { x, z };
      }
      if (!pos) continue;
      const stoneMat = new THREE.MeshLambertMaterial({ color: 0x3a2f4f, emissive: 0x1a0f2e, emissiveIntensity: 0.5 });
      const runeMat = new THREE.MeshBasicMaterial({ color: 0xc084fc });
      const ringMat = new THREE.MeshBasicMaterial({ color: 0x9b5cff, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide });
      const ring2Mat = new THREE.MeshBasicMaterial({ color: 0xe2c6ff, transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide });
      const group = new THREE.Group();
      const base = new THREE.Mesh(Assets.geo.cyl, stoneMat);
      base.scale.set(1.2, 0.34, 1.2); base.position.y = 0.17; base.castShadow = true;
      const pillar = new THREE.Mesh(Assets.geo.box, stoneMat);
      pillar.scale.set(0.84, 2.5, 0.84); pillar.position.y = 1.58; pillar.rotation.y = Math.PI / 4; pillar.castShadow = true;
      const cap = new THREE.Mesh(Assets.geo.box, stoneMat);
      cap.scale.set(1.05, 0.26, 1.05); cap.position.y = 2.92; cap.rotation.y = Math.PI / 4;
      const rune = new THREE.Mesh(Assets.geo.octa, runeMat);
      rune.scale.set(0.42, 0.64, 0.42); rune.position.y = 3.9;
      const ring = new THREE.Mesh(Assets.geo.ring, ringMat);
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.07; ring.scale.setScalar(3.1); ring.renderOrder = 1;
      const ring2 = new THREE.Mesh(Assets.geo.ring, ring2Mat);
      ring2.rotation.x = -Math.PI / 2; ring2.position.y = 0.08; ring2.scale.setScalar(1.5); ring2.renderOrder = 1;
      group.add(base, pillar, cap, rune, ring, ring2);
      group.position.set(pos.x, 0, pos.z);
      this.scene.add(group);
      m.obelisks.push({
        group, x: pos.x, z: pos.z, r: 0.8, rune, rings: [ring, ring2], used: false,
        mats: [stoneMat, runeMat, ringMat, ring2Mat], phase: Math.random() * TAU
      });
    }
  },

  updateObelisks(dt) {
    const m = this.mech;
    const now = this.time || 0;
    const p = this.player;
    let near = null, nearD = 3.0;
    for (const o of m.obelisks) {
      if (o.used) continue;
      o.rune.rotation.y += dt * 1.8;
      o.rune.position.y = 3.9 + Math.sin(now * 2.2 + o.phase) * 0.18;
      const pulse = 0.5 + 0.5 * Math.sin(now * 3 + o.phase);
      o.rings[0].scale.setScalar(3.0 + pulse * 0.7);
      o.rings[0].material.opacity = 0.28 + pulse * 0.26;
      o.rings[1].scale.setScalar(1.4 + (1 - pulse) * 0.5);
      o.rings[1].material.opacity = 0.22 + (1 - pulse) * 0.26;
      if (p && p.alive) {
        const d = Math.hypot(p.pos.x - o.x, p.pos.z - o.z);
        if (d < nearD) { nearD = d; near = o; }
      }
    }
    this._nearObelisk = near;
  },

  tryActivateObelisk() {
    const m = this.mech;
    const p = this.player;
    if (!m || this.state !== "playing" || !p || !p.alive) return false;
    let best = null, bestD = 3.0;
    for (const o of m.obelisks) {
      if (o.used) continue;
      const d = Math.hypot(p.pos.x - o.x, p.pos.z - o.z);
      if (d < bestD) { bestD = d; best = o; }
    }
    if (!best) return false;
    best.used = true;
    this._nearObelisk = null;
    this.curseLevel = (this.curseLevel || 0) + 1;
    if (best.group.parent) best.group.parent.remove(best.group);
    for (const mat of best.mats) if (mat && mat.dispose) mat.dispose();
    const x = best.x, z = best.z;
    this.ringEffect(x, z, 0xc084fc, 7.4, 0.7, { opacity: 0.95, from: 0.1 });
    this.ringEffect(x, z, 0x2b1038, 4.6, 0.55, { opacity: 0.8, from: 0.2 });
    this.burst(x, 1.4, z, 0xc084fc, 26, { speed: 8, up: 9, size: 0.2, life: 0.7 });
    this.addShake(0.5);
    this.sfx("level", 0.1);
    p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.25);
    this.spawnFloatingText(x, 3.4, z, "ПРОКЛЯТИЕ " + this.curseLevel, "hurt");
    this.showBanner("ПРОКЛЯТЫЙ ОБЕЛИСК", `Проклятий: ${this.curseLevel}`, "Враги крепче, но твой урон растёт: +12% за каждое проклятие");
    if (this.saveRunSnapshot) this.saveRunSnapshot();
    return true;
  },

  /* ------------------------------ Лужи: яд и огонь ------------------------------ */

  spawnPool(opts) {
    const m = this.mech;
    if (!m) return null;
    const burn = !!opts.burn;
    const mat = new THREE.MeshBasicMaterial({ color: opts.color ?? 0x6fe04a, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide });
    const mat2 = new THREE.MeshBasicMaterial({ color: burn ? 0xffc04d : 0xb6ff8a, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(Assets.geo.circle, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(opts.x, 0.055 + Math.random() * 0.008, opts.z);
    mesh.scale.setScalar(opts.r * 0.55);
    mesh.renderOrder = 1;
    const mesh2 = new THREE.Mesh(Assets.geo.circle, mat2);
    mesh2.rotation.x = -Math.PI / 2;
    mesh2.position.set(opts.x, 0.068, opts.z);
    mesh2.scale.setScalar(opts.r * 0.34);
    mesh2.renderOrder = 2;
    this.scene.add(mesh);
    this.scene.add(mesh2);
    const pool = {
      mesh, mesh2, x: opts.x, z: opts.z, r: opts.r, life: opts.life, maxLife: opts.life,
      dmg: opts.dmg, tick: 0.05, tickEvery: opts.tickEvery || 0.45, slow: opts.slow || 1,
      burn, grow: 0, phase: Math.random() * TAU
    };
    m.pools.push(pool);
    return pool;
  },

  updatePools(dt) {
    const m = this.mech;
    const list = m.pools;
    if (!list.length) return;
    const now = this.time || 0;
    let write = 0;
    for (let i = 0; i < list.length; i++) {
      const pool = list[i];
      pool.life -= dt;
      if (pool.life <= 0) {
        this.scene.remove(pool.mesh); this.scene.remove(pool.mesh2);
        pool.mesh.material.dispose(); pool.mesh2.material.dispose();
        continue;
      }
      pool.grow = Math.min(1, pool.grow + dt * 5);
      const fade = Math.min(1, (pool.life / pool.maxLife) * 4);
      const pulse = 0.92 + 0.08 * Math.sin(now * 6 + pool.phase);
      pool.mesh.scale.setScalar(pool.r * (0.55 + 0.45 * pool.grow) * pulse);
      pool.mesh2.scale.setScalar(pool.r * 0.34 * (0.85 + 0.15 * Math.sin(now * 4.2 + pool.phase)));
      pool.mesh.material.opacity = (pool.burn ? 0.32 : 0.34) * fade;
      pool.mesh2.material.opacity = (pool.burn ? 0.28 : 0.26) * fade;
      pool.tick -= dt;
      if (pool.tick <= 0) {
        pool.tick = pool.tickEvery;
        for (const e of this.enemies) {
          if (!e.alive) continue;
          const dx = e.pos.x - pool.x, dz = e.pos.z - pool.z;
          const rr = pool.r + e.radius * 0.55;
          if (dx * dx + dz * dz > rr * rr) continue;
          _mechKnock.x = 0; _mechKnock.z = 0;
          this.damageEnemy(e, pool.dmg, _mechQuietOpts);
          if (!e.alive) continue;
          if (pool.slow > 1) e.slowT = Math.max(e.slowT || 0, 0.95 * pool.slow);
          else if (pool.burn) e.slowT = Math.max(e.slowT || 0, 0.25);
        }
        if (Math.random() < 0.85) {
          const a = Math.random() * TAU, rr = Math.sqrt(Math.random()) * pool.r;
          this.spawnParticle(pool.x + Math.cos(a) * rr, 0.2, pool.z + Math.sin(a) * rr,
            rand(-0.3, 0.3), rand(0.8, 1.8), rand(-0.3, 0.3), pool.burn ? 0xffb347 : 0x9df07a, rand(0.1, 0.18), 0.5, 3);
        }
      }
      list[write++] = pool;
    }
    list.length = write;
  },

  // Разбитие склянки чумного доктора: лужа + первый тик урона по тем, кто рядом.
  breakFlask(pr) {
    const x = clamp(pr.pos.x, -ARENA_RADIUS + 1.2, ARENA_RADIUS - 1.2);
    const z = clamp(pr.pos.z, -ARENA_RADIUS + 1.2, ARENA_RADIUS - 1.2);
    this.ringEffect(x, z, 0x9df07a, pr.poolRadius + 0.5, 0.34, { opacity: 0.9, from: 0.2 });
    this.burst(x, 0.5, z, 0x9df07a, 10, { speed: 5.5, up: 5, size: 0.16, life: 0.4 });
    this.sfx("poison", 0.06);
    this.spawnPool({ x, z, r: pr.poolRadius, life: pr.poolLife, dmg: pr.damage, slow: pr.slow || 1, color: 0x6fe04a });
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (Math.hypot(e.pos.x - x, e.pos.z - z) > pr.poolRadius + e.radius * 0.55) continue;
      _mechKnock.x = 0; _mechKnock.z = 0;
      this.damageEnemy(e, pr.damage, _mechQuietOpts);
      if (e.alive) e.slowT = Math.max(e.slowT || 0, 0.9 * (pr.slow || 1));
    }
  },

  // Доп. тик яда от способности Мора «Моровая вспышка».
  updatePoison(dt) {
    for (const e of this.enemies) {
      if (!e.alive || !(e.poisonT > 0)) continue;
      e.poisonT -= dt;
      e.poisonTick = (e.poisonTick || 0) - dt;
      if (e.poisonTick <= 0) {
        e.poisonTick = 0.6;
        _mechKnock.x = 0; _mechKnock.z = 0;
        this.spawnParticle(e.pos.x + rand(-0.3, 0.3), (e.baseY || 0) + 1.05, e.pos.z + rand(-0.3, 0.3),
          rand(-0.4, 0.4), rand(0.8, 1.6), rand(-0.4, 0.4), 0x9df07a, rand(0.12, 0.2), 0.45, 2);
        this.damageEnemy(e, e.poisonDmg || 4, _mechQuietOpts);
      }
    }
  },

  /* ------------------------------ Смерчи Скайлы ------------------------------ */

  spawnTornado(x, z, dx, dz, p) {
    const mats = [];
    const mkMat = (color, opacity) => {
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });
      mat.userData.base = opacity;
      mats.push(mat);
      return mat;
    };
    const group = new THREE.Group();
    const layers = [];
    const n = 5;
    for (let i = 0; i < n; i++) {
      const mat = mkMat(i % 2 ? 0x9df7d0 : 0xd9fff0, 0.32 - i * 0.035);
      const cone = new THREE.Mesh(Assets.geo.cone, mat);
      const r = 0.5 + i * 0.34;
      const h = 0.85;
      cone.scale.set(r, h, r);
      cone.rotation.x = Math.PI;
      cone.position.y = 0.1 + i * 0.52 + h * 0.5;
      cone.userData.baseY = cone.position.y;
      group.add(cone);
      layers.push(cone);
    }
    const ringMat = mkMat(0x9df7d0, 0.4);
    const ring = new THREE.Mesh(Assets.geo.ring, ringMat);
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.07; ring.scale.setScalar(2.4); ring.renderOrder = 1;
    group.add(ring);
    group.position.set(x, 0, z);
    this.scene.add(group);
    this.mech.tornadoes.push({
      group, mats, layers, ring, x, z, dx, dz,
      life: 4.2, age: 0, spin: 0, tick: 0, radius: 3.4,
      dmg: 8 + (p.level || 1) * 1.5, pull: 26
    });
  },

  updateTornadoes(dt) {
    const list = this.mech.tornadoes;
    if (!list.length) return;
    let write = 0;
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      t.life -= dt; t.age += dt; t.spin += dt;
      if (t.life <= 0) {
        this.scene.remove(t.group);
        for (const mt of t.mats) mt.dispose();
        continue;
      }
      const fade = Math.min(1, t.life / 0.6) * Math.min(1, t.age / 0.25);
      // Смерч катится вперёд, слегка петляя и постепенно замедляясь.
      const spd = 8.4 * Math.max(0.4, 1 - t.age * 0.15);
      t.x += t.dx * spd * dt + Math.sin(t.age * 5.1) * 0.8 * dt;
      t.z += t.dz * spd * dt + Math.cos(t.age * 4.3) * 0.8 * dt;
      const rr = Math.hypot(t.x, t.z);
      if (rr > ARENA_RADIUS - 2.5) { const k = (ARENA_RADIUS - 2.5) / rr; t.x *= k; t.z *= k; }
      t.group.position.set(t.x, 0, t.z);
      for (let idx = 0; idx < t.layers.length; idx++) {
        const l = t.layers[idx];
        l.rotation.y = t.spin * (6 + idx * 1.4) * ((idx % 2) ? -1 : 1);
        l.position.x = Math.sin(t.age * (5 + idx) + idx) * (0.08 + idx * 0.06);
        l.position.z = Math.cos(t.age * (4.2 + idx) + idx) * (0.08 + idx * 0.06);
        l.material.opacity = l.material.userData.base * fade;
      }
      t.ring.material.opacity = 0.4 * fade;
      if (Math.random() < 0.75) {
        const a = Math.random() * TAU, r = 0.4 + Math.random() * 2.2;
        this.spawnParticle(t.x + Math.cos(a) * r, 0.2 + Math.random() * 1.8, t.z + Math.sin(a) * r,
          -Math.sin(a) * 5 + t.dx * 6, rand(0.6, 2.2), Math.cos(a) * 5 + t.dz * 6,
          Math.random() > 0.5 ? 0x9df7d0 : 0xffffff, rand(0.08, 0.16), 0.32, 1);
      }
      t.tick -= dt;
      const doHit = t.tick <= 0;
      if (doHit) t.tick = 0.28;
      for (const e of this.enemies) {
        if (!e.alive) continue;
        const dx = t.x - e.pos.x, dz = t.z - e.pos.z;
        const d = Math.hypot(dx, dz);
        if (d > t.radius + e.radius + 1.4) continue;
        const l = d || 1;
        if (!e.isBoss) {
          const pull = t.pull * (0.45 + 0.55 * (1 - Math.min(1, d / (t.radius + 1))));
          e.knock.x += (dx / l) * pull * dt - (dz / l) * 9 * dt;
          e.knock.z += (dz / l) * pull * dt + (dx / l) * 9 * dt;
        }
        if (doHit && d < t.radius + e.radius * 0.5) {
          _mechKnock.x = (-dz / l) * 2.2; _mechKnock.z = (dx / l) * 2.2;
          this.damageEnemy(e, t.dmg, _mechQuietOpts);
          _mechKnock.x = 0; _mechKnock.z = 0;
          if (e.alive && e.isBoss) e.slowT = Math.max(e.slowT || 0, 0.8);
        }
      }
      list[write++] = t;
    }
    list.length = write;
  },

  /* ------------------------------ Активные способности ------------------------------ */

  useAbility() {
    const p = this.player;
    if (this.state !== "playing" || !p || !p.alive) return false;
    const ab = p.hero && p.hero.ability;
    if (!ab) return false;
    if ((p.abilityCd || 0) > 0) {
      // Короткий отказ, чтобы нажатие не проходило впустую.
      this.spawnFloatingText(p.pos.x, 3.0, p.pos.z, (p.abilityCd).toFixed(1) + "с", "dmg");
      return false;
    }
    if (this.castAbility(ab, p) === false) return false;
    p.abilityCd = Math.max(1.5, p.abilityCdMax || ab.cooldown);
    p.attackAnim = Math.max(p.attackAnim || 0, 0.38);
    p.attackKind = "cast";
    this.sfx("ability", 0.1);
    this.ringEffect(p.pos.x, p.pos.z, 0xffe08a, 2.8, 0.36, { opacity: 0.85, from: 0.15 });
    this.addShake(0.18);
    return true;
  },

  castAbility(ab, p) {
    const px = p.pos.x, pz = p.pos.z;
    const lvl = p.level || 1;
    switch (ab.id) {
      case "quake": {
        // БЬОРН — «Землетрясение»: мощный удар по земле, оглушает и подбрасывает.
        p.vy = Math.max(p.vy || 0, 4.4);
        const R = 6.6;
        this.ringEffect(px, pz, 0xffc857, R + 0.4, 0.42, { opacity: 0.95, from: 0.1 });
        this.ringEffect(px, pz, 0xfff3cf, 4.2, 0.3, { opacity: 0.8, from: 0.15, y: 0.12 });
        this.burst(px, 0.5, pz, 0xffc857, 26, { speed: 11, up: 6, size: 0.22, life: 0.55 });
        this.addShake(0.9);
        this.sfx("slam", 0.08);
        const dmg = 26 + lvl * 2.4;
        for (const e of this.enemies) {
          if (!e.alive) continue;
          const dx = e.pos.x - px, dz = e.pos.z - pz;
          const d = Math.hypot(dx, dz);
          if (d > R + e.radius) continue;
          const l = d || 1;
          _mechKnock.x = (dx / l) * 13; _mechKnock.z = (dz / l) * 13;
          this.damageEnemy(e, dmg, _mechHeavyOpts);
          if (e.alive) e.stunT = Math.max(e.stunT || 0, e.isBoss ? 0.5 : 1.2);
        }
        this.detonateBarrelsNear(px, pz, R * 0.85);
        return true;
      }

      case "tornado": {
        // СКАЙЛА — «Ветряной смерч»: вихрь едет вперёд, затягивает и режет врагов.
        let fx = p.faceX || 0, fz = p.faceZ ?? 1;
        if (Math.hypot(p.moveX || 0, p.moveZ || 0) > 0.15) { fx = p.moveX; fz = p.moveZ; }
        const fl = Math.hypot(fx, fz) || 1;
        const dx = fx / fl, dz = fz / fl;
        this.spawnTornado(px + dx * 1.5, pz + dz * 1.5, dx, dz, p);
        this.sfx("whoosh", 0.1);
        return true;
      }

      case "storm": {
        // ЭДДА — «Гроза»: серия молний с неба по случайным врагам вокруг героя.
        const strikes = 8 + Math.floor(lvl / 3);
        const dmg = 16 + lvl * 1.8;
        for (let i = 0; i < strikes; i++) {
          const delay = 0.05 + i * 0.09;
          this.addTimedEvent(delay, () => {
            if (this.state !== "playing" || !this.player || !this.player.alive) return;
            const pp = this.player;
            const cand = this.nearestEnemies(pp.pos.x, pp.pos.z, 15, 14).filter((e) => e.alive);
            if (!cand.length) {
              // Врагов рядом нет — бьём для красоты чуть в стороне.
              const a = Math.random() * TAU, r = rand(3.5, 7.5);
              const x = pp.pos.x + Math.cos(a) * r, z = pp.pos.z + Math.sin(a) * r;
              this.lightningStrike(pp.pos.x, pp.pos.z, x, z, { life: 0.2, color: 0xb59cff });
              this.ringEffect(x, z, 0xb59cff, 2.2, 0.26, { opacity: 0.9 });
              return;
            }
            const target = cand[Math.floor(Math.random() * cand.length)];
            this.drawLightning(pp.pos.x, pp.pos.z, target.pos.x, target.pos.z);
            this.ringEffect(target.pos.x, target.pos.z, 0xb59cff, 2.4, 0.26, { opacity: 0.9, from: 0.15 });
            _mechKnock.x = rand(-1.5, 1.5); _mechKnock.z = rand(-1.5, 1.5);
            this.damageEnemy(target, dmg, _mechLightningOpts);
            _mechKnock.x = 0; _mechKnock.z = 0;
            if (target.alive) target.stunT = Math.max(target.stunT || 0, target.isBoss ? 0.25 : 0.55);
            this.sfx("bolt", 0.05);
          });
        }
        this.addShake(0.35);
        return true;
      }

      case "cointoss": {
        // ДОН БОНК — «Орёл или решка»: орёл лечит и усиливает крит, решка — золотой дождь.
        const heads = Math.random() < 0.55;
        if (heads) {
          p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.28);
          p.critBuffT = 8;
          p.critBuffAmt = 0.25;
          this.spawnFloatingText(px, 3.9, pz, "ОРЁЛ! +28% HP", "heal");
          this.ringEffect(px, pz, 0xffd166, 6.5, 0.6, { opacity: 0.95, from: 0.1 });
          this.ringEffect(px, pz, 0xfff3c4, 3.6, 0.4, { opacity: 0.8, from: 0.15, y: 0.12 });
          this.burst(px, 1.6, pz, 0xffd166, 26, { speed: 7, up: 10, size: 0.2, life: 0.8 });
          this.sfx("heal", 0.1);
          this.runCoins += 8;
          this.score += 200;
        } else {
          const R = 7.0;
          this.spawnFloatingText(px, 3.9, pz, "РЕШКА! ЗОЛОТОЙ ДОЖДЬ", "crit");
          this.ringEffect(px, pz, 0xffb347, R + 1.0, 0.5, { opacity: 0.95, from: 0.1 });
          this.burst(px, 1.4, pz, 0xffd166, 34, { speed: 12, up: 12, size: 0.24, life: 0.85 });
          this.addShake(0.8);
          this.sfx("explode", 0.06);
          const dmg = 30 + lvl * 2.6;
          for (const e of this.enemies) {
            if (!e.alive) continue;
            const dx = e.pos.x - px, dz = e.pos.z - pz;
            const d = Math.hypot(dx, dz);
            if (d > R + e.radius) continue;
            const l = d || 1;
            _mechKnock.x = (dx / l) * 11; _mechKnock.z = (dz / l) * 11;
            this.damageEnemy(e, dmg, _mechHeavyOpts);
            if (e.alive) e.stunT = Math.max(e.stunT || 0, e.isBoss ? 0.35 : 0.8);
            if (Math.random() < 0.35) this.spawnPickup("xp", e.pos.x, e.pos.z, 1);
          }
          this.detonateBarrelsNear(px, pz, R * 0.8);
        }
        this.spawnTossCoin(px, pz, heads);
        return true;
      }

      case "olympus": {
        // ЗЕВУС — «Гнев Олимпа»: кольцо громовых ударов вокруг героя, оглушает орду.
        const dmg = 32 + lvl * 2.6;
        const R = 7.0;
        this.ringEffect(px, pz, 0x8fd3ff, R + 1.2, 0.55, { opacity: 0.95, from: 0.08 });
        this.ringEffect(px, pz, 0xffffff, R * 0.55, 0.34, { opacity: 0.8, from: 0.12, y: 0.12 });
        this.addShake(0.85);
        const strike = (x, z, delay, power) => {
          this.addTimedEvent(delay, () => {
            if (this.state !== "playing" || !this.player || !this.player.alive) return;
            const cx = clamp(x, -ARENA_RADIUS + 1, ARENA_RADIUS - 1);
            const cz = clamp(z, -ARENA_RADIUS + 1, ARENA_RADIUS - 1);
            this.lightningStrike(px, pz, cx, cz, { life: 0.22, color: 0x8fd3ff });
            this.ringEffect(cx, cz, 0x8fd3ff, 2.9, 0.3, { opacity: 0.95, from: 0.15 });
            this.ringEffect(cx, cz, 0xffffff, 1.5, 0.2, { opacity: 0.85, from: 0.12, y: 0.12 });
            this.burst(cx, 0.9, cz, 0xcfefff, 12, { speed: 8, up: 6, size: 0.2, life: 0.45 });
            this.addShake(0.3);
            this.sfx("thunder", 0.06);
            for (const e of this.enemies) {
              if (!e.alive) continue;
              const dx = e.pos.x - cx, dz = e.pos.z - cz;
              const d = Math.hypot(dx, dz);
              if (d > 3.2 + e.radius) continue;
              const l = d || 1;
              _mechKnock.x = (dx / l) * 6.5; _mechKnock.z = (dz / l) * 6.5;
              this.damageEnemy(e, dmg * power, _mechLightningOpts);
              _mechKnock.x = 0; _mechKnock.z = 0;
              if (e.alive) e.stunT = Math.max(e.stunT || 0, e.isBoss ? 0.5 : 1.3);
            }
            this.detonateBarrelsNear(cx, cz, 2.4);
          });
        };
        strike(px, pz, 0.04, 1.25);
        const n = 8;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU + rand(-0.12, 0.12);
          const rr = i % 2 === 0 ? 4.4 : 6.0;
          strike(px + Math.cos(a) * rr, pz + Math.sin(a) * rr, 0.14 + i * 0.075, 0.85);
        }
        return true;
      }

      case "nova": {
        // МОР — «Моровая вспышка»: волна чумы отравляет, замедляет и отбрасывает врагов.
        const R = 6.8;
        const dmg = 18 + lvl * 2.0;
        this.ringEffect(px, pz, 0x9df07a, R + 0.8, 0.55, { opacity: 0.95, from: 0.1 });
        this.ringEffect(px, pz, 0xd9ffc4, 4.2, 0.38, { opacity: 0.8, from: 0.15, y: 0.12 });
        this.ringEffect(px, pz, 0x5a3d8a, R * 0.7, 0.6, { opacity: 0.55, from: 0.2, y: 0.085 });
        this.burst(px, 0.7, pz, 0x9df07a, 30, { speed: 11, up: 5, size: 0.22, life: 0.65 });
        this.burst(px, 0.5, pz, 0x5a3d8a, 14, { speed: 7, up: 4, size: 0.2, life: 0.55 });
        this.addShake(0.6);
        this.sfx("poison", 0.08);
        this.sfx("slam", 0.1);
        const poisonDmg = 3 + lvl * 0.5;
        for (const e of this.enemies) {
          if (!e.alive) continue;
          const dx = e.pos.x - px, dz = e.pos.z - pz;
          const d = Math.hypot(dx, dz);
          if (d > R + e.radius) continue;
          const l = d || 1;
          _mechKnock.x = (dx / l) * 8.5; _mechKnock.z = (dz / l) * 8.5;
          this.damageEnemy(e, dmg, _mechQuietOpts);
          _mechKnock.x = 0; _mechKnock.z = 0;
          if (e.alive) {
            e.slowT = Math.max(e.slowT || 0, 3.2 * (e.isBoss ? 0.4 : 1));
            e.poisonT = Math.max(e.poisonT || 0, 4.0 * (e.isBoss ? 0.5 : 1));
            e.poisonDmg = Math.max(e.poisonDmg || 0, poisonDmg);
            e.poisonTick = 0.3;
          }
        }
        this.spawnPool({ x: px, z: pz, r: 4.2, life: 4.5, dmg: 5 + lvl * 0.6, slow: 1.3, color: 0x6fe04a });
        this.detonateBarrelsNear(px, pz, R * 0.8);
        return true;
      }
    }
    return false;
  },

  // Подброшенная монетка Дона и «золотой дождь» при решке (чисто визуал).
  spawnTossCoin(px, pz, heads) {
    const mat = new THREE.MeshLambertMaterial({ color: 0xffd166, emissive: heads ? 0x7a5a00 : 0x7a2a00, emissiveIntensity: 0.7 });
    const grp = new THREE.Group();
    const disk = new THREE.Mesh(Assets.geo.cyl, mat);
    disk.scale.set(0.56, 0.12, 0.56);
    const rim = new THREE.Mesh(Assets.geo.torusThick, mat);
    rim.scale.setScalar(0.56);
    grp.add(disk, rim);
    grp.position.set(px, 2.2, pz);
    this.addVisual(grp, 1.1, (obj, k) => {
      const y = 2.2 + Math.sin(Math.min(1, k * 1.25) * Math.PI) * 3.6;
      obj.position.y = y;
      obj.rotation.y = k * 26;
      obj.rotation.x = Math.sin(k * 20) * 0.5;
      obj.scale.setScalar(k > 0.82 ? Math.max(0.01, 1 - (k - 0.82) / 0.18) : 1);
    }, [mat]);
    if (heads) return;
    const rainMat = new THREE.MeshLambertMaterial({ color: 0xffd166, emissive: 0x5a3a00, emissiveIntensity: 0.6 });
    const rain = new THREE.Group();
    const drops = [];
    for (let i = 0; i < 22; i++) {
      const a = Math.random() * TAU, r = 1.2 + Math.sqrt(Math.random()) * 5.6;
      const c = new THREE.Mesh(Assets.geo.cyl, rainMat);
      c.scale.set(0.26, 0.06, 0.26);
      c.userData.x = px + Math.cos(a) * r;
      c.userData.z = pz + Math.sin(a) * r;
      c.userData.delay = Math.random() * 0.45;
      c.userData.dur = 0.5 + Math.random() * 0.25;
      c.position.set(c.userData.x, 12, c.userData.z);
      c.visible = false;
      drops.push(c);
      rain.add(c);
    }
    this.addVisual(rain, 1.3, (obj, k, dt) => {
      for (const c of drops) {
        const u = (k * 1.3 - c.userData.delay) / c.userData.dur;
        if (u < 0) { c.visible = false; continue; }
        c.visible = u < 1;
        c.position.y = (1 - Math.min(1, u)) * 10 + 0.2;
        c.rotation.y += dt * 16;
        c.rotation.x = Math.PI / 2;
        const s = u > 0.9 ? Math.max(0.01, (1 - u) * 10) : 1;
        c.scale.set(0.26 * s, 0.06, 0.26 * s);
      }
    }, [rainMat]);
  }
});
