/* ==========================================================================
   BONKFELL — бой, оружие, урон, боссы
   ========================================================================== */
"use strict";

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
    const count = w.def.count(w.level);
    for (let i = 0; i < count; i++) {
      const blade = new THREE.Group();
      const glow = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), Assets.mat.orbit);
      glow.castShadow = true;
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), Assets.mat.orbitCore);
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
    const desired = def.count(lvl);
    if (this.orbitBlades.length !== desired) this.syncOrbit();
    const radius = def.radius(lvl);
    const dmg = def.damage(lvl) * p.damageMult;
    this.orbitAngle = (this.orbitAngle || 0) + dt * 1.8;
    const n = this.orbitBlades.length || 1;
    for (let i = 0; i < n; i++) {
      const ang = this.orbitAngle + (i / n) * TAU;
      const x = p.pos.x + Math.cos(ang) * radius;
      const z = p.pos.z + Math.sin(ang) * radius;
      const b = this.orbitBlades[i];
      b.position.set(x, 0.9 + Math.sin(this.orbitAngle * 2 + i) * 0.18, z);
      b.rotation.y += dt * 6;
      b.rotation.x += dt * 2.5;
      for (const e of this.enemies) {
        if (!e.alive) continue;
        if (Math.hypot(e.pos.x - x, e.pos.z - z) > e.radius + 0.62) continue;
        if (nowMs() - (b.userData.hitAt || 0) < def.hitCd * 1000) continue;
        b.userData.hitAt = nowMs();
        this.damageEnemy(e, dmg, { knock: { x: Math.cos(ang) * 3.2, z: Math.sin(ang) * 3.2 }, kind: "orbit" });
        this.sfx("hit", 0.05);
      }
    }
  },

  nearestEnemies(x, z, maxDist, count) {
    const out = [];
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const d = Math.hypot(e.pos.x - x, e.pos.z - z);
      if (d <= maxDist) out.push({ e, d });
    }
    out.sort((a, b) => a.d - b.d);
    return out.slice(0, count).map((o) => o.e);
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
    for (const w of Object.values(p.weapons)) {
      const def = w.def, lvl = w.level;
      if (w.id === "orbit") {
        this.updateOrbit(dt, w, def, lvl);
        continue;
      }
      w.timer -= dt * p.attackSpeedMult;
      if (w.timer > 0) continue;
      if (w.id === "hammer") this.fireHammer(w, def, lvl);
      else if (w.id === "boomerang") this.fireBoomerang(w, def, lvl);
      else if (w.id === "lightning") this.castLightning(w, def, lvl);
      else if (w.id === "fireball") this.castFireball(w, def, lvl);
    }
  },

  fireHammer(w, def, lvl) {
    const p = this.player;
    if (!p || p.swing) { w.timer = 0.05; return; }
    const range = def.range(lvl);
    const targets = this.nearestEnemies(p.pos.x, p.pos.z, range + 1.7, 1);
    if (!targets.length) { w.timer = 0.05; return; }
    const cd = def.cooldown(lvl);
    // Замах занимает почти весь кулдаун (но не больше 0.56 с) — так скорость атаки
    // ускоряет и сам взмах, а урон не теряется из-за анимации.
    const dur = clamp((cd / Math.max(0.5, p.attackSpeedMult)) * 0.92, 0.3, 0.56);
    w.timer = Math.max(cd, dur * p.attackSpeedMult);
    const ang = Math.atan2(targets[0].pos.x - p.pos.x, targets[0].pos.z - p.pos.z);
    p.faceX = Math.sin(ang);
    p.faceZ = Math.cos(ang);
    p.swing = { t: 0, dur, range, dmg: def.damage(lvl), ang, hitDone: false, target: targets[0], w };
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
      const d = Math.hypot(dx, dz);
      if (d > range + e.radius + 0.35) continue;
      const l = d || 1;
      // Чем ближе враг к эпицентру, тем сильнее отбрасывает.
      const k = 1.3 - 0.45 * clamp(d / (range + 0.5), 0, 1);
      const hpBefore = e.hp;
      const dealt = this.damageEnemy(e, sw.dmg, {
        knock: { x: (dx / l) * 9.4 * k, z: (dz / l) * 9.4 * k },
        kind: "hammer", silentHit: true, heavy: true,
        launch: e.isBoss ? 0 : 4.4 + 2.4 * k
      });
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

    this.sfx("smash", 0.03);
    if (hits > 0) this.sfx("bonk", 0.05);
    this.addShake(hits > 0 ? 0.62 + Math.min(0.45, hits * 0.07) : 0.32);
    // Хит-стоп и всплывающая надпись
    const stop = hits > 0 ? Math.min(0.115, 0.07 + hits * 0.009) : 0.03;
    this.hitStop = Math.max(this.hitStop || 0, stop);
    if (hits > 0 && (hits >= 2 || kills > 0 || critHit || Math.random() < 0.3)) {
      this.spawnFloatingText(fxX, 2.7, fxZ, hits >= 4 || kills >= 2 ? "БОНК!!!" : hits >= 2 ? "БОНК!" : "БОНК", "big");
    }
  },

  fireBoomerang(w, def, lvl) {
    const p = this.player;
    const range = def.range(lvl);
    const targets = this.nearestEnemies(p.pos.x, p.pos.z, range + 5, 1);
    if (!targets.length) { w.timer = 0.05; return; }
    w.timer = def.cooldown(lvl);
    p.attackAnim = 0.32; p.attackKind = "throw";
    const count = def.count(lvl);
    const baseAng = Math.atan2(targets[0].pos.x - p.pos.x, targets[0].pos.z - p.pos.z);
    const spread = count === 1 ? [0] : count === 2 ? [-0.22, 0.22] : [-0.32, 0, 0.32];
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
        returnVel: 0, life: 1.6, maxLife: 1.6, damage: def.damage(lvl), range: def.range(lvl),
        hitSet: new Set(), radius: 0.8, dead: false
      });
    }
    this.sfx("throw");
  },

  castLightning(w, def, lvl) {
    const p = this.player;
    const targets = this.nearestEnemies(p.pos.x, p.pos.z, def.range, def.targets(lvl));
    if (!targets.length) { w.timer = 0.1; return; }
    w.timer = def.cooldown(lvl);
    p.attackAnim = 0.38; p.attackKind = "cast";
    const dmg = def.damage(lvl);
    const hitSet = new Set();
    let last = { x: p.pos.x, z: p.pos.z };
    for (const e of targets) {
      this.drawLightning(last.x, last.z, e.pos.x, e.pos.z);
      this.damageEnemy(e, dmg, { kind: "lightning", knock: { x: (e.pos.x - last.x) * 0.18, z: (e.pos.z - last.z) * 0.18 } });
      hitSet.add(e.id);
      last = { x: e.pos.x, z: e.pos.z };
    }
    this.ringEffect(last.x, last.z, 0x9ad7ff, 1.7, 0.26, { opacity: 0.95 });
    this.sfx("bolt");
  },

  castFireball(w, def, lvl) {
    const p = this.player;
    const count = def.count(lvl);
    const targets = this.nearestEnemies(p.pos.x, p.pos.z, 22, count);
    if (!targets.length) { w.timer = 0.1; return; }
    w.timer = def.cooldown(lvl);
    p.attackAnim = 0.32; p.attackKind = "throw";
    const dmg = def.damage(lvl);
    const radius = def.radius(lvl);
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
        life: 2.3, damage: dmg, radius, boom: radius, homing: 6.2, dead: false
      });
    }
    this.sfx("fire");
  },

  updateProjectiles(dt) {
    if (!this.projectiles.length) return;
    const remain = [];
    for (const pr of this.projectiles) {
      pr.life -= dt;
      if (pr.life <= 0) { this.scene.remove(pr.group); continue; }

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
        for (const e of this.enemies) {
          if (!e.alive || pr.hitSet.has(e.id)) continue;
          if (Math.hypot(e.pos.x - pr.pos.x, e.pos.z - pr.pos.z) > e.radius + pr.radius) continue;
          pr.hitSet.add(e.id);
          this.damageEnemy(e, pr.damage, { kind: "boomerang", knock: { x: pr.vel.x * 0.07, z: pr.vel.z * 0.07 } });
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
          if (Math.hypot(e.pos.x - pr.pos.x, e.pos.z - pr.pos.z) <= e.radius + 0.8) { boom = true; break; }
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
            this.damageEnemy(e, pr.damage, { kind: "fire", knock: { x: (e.pos.x - pr.pos.x) / l * 4.5, z: (e.pos.z - pr.pos.z) / l * 4.5 } });
          }
          this.sfx("explode");
          this.scene.remove(pr.group);
          continue;
        }
      }
      remain.push(pr);
    }
    this.projectiles = remain;
  },

  /* ------------------------------ Урон ------------------------------ */
  damageEnemy(e, amount, opts = {}) {
    if (!e.alive) return 0;
    let dmg = amount * (this.player ? this.player.damageMult : 1);
    let crit = false;
    if (this.player && Math.random() < this.player.critChance) {
      crit = true;
      dmg *= this.player.critMult;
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
      if (!opts.noBurst) this.burst(e.pos.x, (e.baseY || 0) + 0.9, e.pos.z, crit ? 0xfff0a8 : 0xffe2a8, crit ? 4 : 2, { speed: 3.2, up: 2.4, size: 0.08, life: 0.22, gravity: 10 });
    }
    const showNum = !opts.silent && (crit || e.isBoss || e.hp <= 0 || Math.random() < 0.55);
    if (showNum) {
      const txt = crit ? Math.round(dmg) + "!" : String(Math.round(dmg));
      this.spawnFloatingText(e.pos.x, e.baseY + e.scale * 2.1, e.pos.z, txt, crit ? "crit" : "dmg");
    }
    if (!opts.silentHit) this.sfx("hit", 0.05);
    this.updateBossBar(e);
    if (e.hp <= 0) this.killEnemy(e, opts);
    return dmg;
  },
  killEnemy(e, opts = {}) {
    if (!e.alive) return;
    e.alive = false;
    this.scene.remove(e.group);
    this.kills++;
    this.score += e.score;
    const color = e.isBoss ? e.color : e.elite ? 0xffd166 : parseInt((e.def && e.def.color ? e.def.color : "#ffffff").slice(1), 16);
    this.burst(e.pos.x, e.baseY + 0.9, e.pos.z, color, e.isBoss ? 40 : e.elite ? 18 : 9, {
      speed: e.isBoss ? 12 : 7, up: e.isBoss ? 9 : 6, size: e.isBoss ? 0.28 : 0.17, life: 0.55
    });
    if (opts.kind === "hammer" && !e.isBoss) {
      // Отдельная россыпь щебня и золотых искр для добивания молотом.
      this.burst(e.pos.x, e.baseY + 0.8, e.pos.z, 0xfff0c2, 6, { speed: 9.5, up: 8, size: 0.2, life: 0.5 });
      this.burst(e.pos.x, e.baseY + 0.5, e.pos.z, 0x9a8f7a, 5, { speed: 6, up: 4, size: 0.2, life: 0.6, gravity: 24 });
    }
    this.dropLoot(e);
    if (e.isBoss) this.onBossDeath(e);
  },

  onBossDeath(e) {
    this.hideBossBar();
    this.addShake(0.8);
    this.sfx("bossDown");
    this.showBanner("БОСС ПОВЕРЖЕН", e.name.toUpperCase(), `+${e.score} очков. Забери добычу.`);
    this.spawnPickup("chest", clamp(e.pos.x + 1.2, -ARENA_RADIUS + 2, ARENA_RADIUS - 2), clamp(e.pos.z, -ARENA_RADIUS + 2, ARENA_RADIUS - 2), 1);
    this.spawnPickup("heart", clamp(e.pos.x - 1.2, -ARENA_RADIUS + 2, ARENA_RADIUS - 2), clamp(e.pos.z, -ARENA_RADIUS + 2, ARENA_RADIUS - 2), 1);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU;
      this.spawnPickup("xp", clamp(e.pos.x + Math.cos(a) * 2.2, -ARENA_RADIUS + 2, ARENA_RADIUS - 2), clamp(e.pos.z + Math.sin(a) * 2.2, -ARENA_RADIUS + 2, ARENA_RADIUS - 2), 3);
    }
    this.bossIndex++;
    if (!this.endless && e.def && e.def.final) {
      this.pendingVictory = true;
    } else {
      this.bossTimer = 90;
    }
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

  drawLightning(x1, z1, x2, z2) {
    const pts = [];
    const segs = 7;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const x = lerp(x1, x2, t) + (i === 0 || i === segs ? 0 : rand(-0.55, 0.55));
      const z = lerp(z1, z2, t) + (i === 0 || i === segs ? 0 : rand(-0.55, 0.55));
      pts.push(new THREE.Vector3(x, 2.4 - Math.abs(t - 0.5) * 1.5 + rand(-0.15, 0.15), z));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({ color: 0xd8f5ff, transparent: true, opacity: 0.95 });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.effects.push({ mesh: line, life: 0.14, max: 0.14, update: (fx, k) => { fx.mesh.material.opacity = 0.95 * (1 - k); }, onRemove: (m) => { m.geometry.dispose(); m.material.dispose(); } });
    this.burst(x2, 1.0, z2, 0x9ad7ff, 7, { speed: 5.5, up: 5.5, size: 0.14, life: 0.32, gravity: 8 });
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
