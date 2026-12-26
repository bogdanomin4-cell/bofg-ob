/* ==========================================================================
   BONKFELL — главный цикл и управление героем
   ========================================================================== */
"use strict";

Object.assign(Game.prototype, {
  update(dt) {
    // Всплывающие цифры живут по собственному таймеру пула (в т.ч. на паузе).
    if (this.updateFloatingTexts) this.updateFloatingTexts(dt);
    // Сундуки с лутом должны анимироваться и вне состояния «playing» (меню, пауза, выбор добычи).
    if (this.state !== "playing" && this.updateLootChests) this.updateLootChests(dt, true);
    // Покадровые бюджеты эффектов: сбрасываются раз в кадр до любых обновлений.
    this._frameParticleBudget = MAX_PARTICLES_PER_FRAME;
    this._frameTextBudget = MAX_TEXTS_PER_FRAME;
    if (this.state === "playing") {
      this.time += dt;
      // Хит-стоп: короткая (не более ~30 мс) мягкая пауза после тяжёлого попадания.
      let wdt = dt;
      if (this.hitStop > 0) {
        if (this.hitStop > 0.03) this.hitStop = 0.03;
        this.hitStop = Math.max(0, this.hitStop - dt);
        wdt = dt * 0.08;
      }
      this.updatePlayer(wdt);
      // Механики из Go Next!: способность, бочки, лужи, смерчи, обелиски, таймеры.
      if (this.updateMechanics) this.updateMechanics(wdt);
      this.updateSpawning(wdt);
      this.updateWeapons(wdt);
      if (this.state === "playing") this.updateProjectiles(wdt);
      if (this.state === "playing") this.updateEnemies(wdt, false);
      if (this.state === "playing") {
        if (this.resolveEntitySeparations) this.resolveEntitySeparations();
        if (this.applyPlayerPhysics) this.applyPlayerPhysics(this.player, wdt);
      }
      if (this.state === "playing") this.updatePickups(wdt, false);
      if (this.state === "playing" && this.updateLootChests) this.updateLootChests(wdt, false);
      this.updateParticles(wdt);
      this.updateEffects(wdt);
      this.updateCamera(dt);
      this.hudTimer = (this.hudTimer || 0) + dt;
      if (this.hudTimer >= 0.08) {
        this.hudTimer = 0;
        this.updateHUD();
      }
      return;
    }
    if (this.state === "menu" || this.state === "forge" || this.state === "achievements" || this.state === "choose") {
      this.updateMenuScene(dt);
      return;
    }
    if (this.state === "settings") {
      if (this.settingsReturn !== "paused") this.updateMenuScene(dt);
      return;
    }
    if (this.state === "gameover" || this.state === "victory") {
      this.updateParticles(dt);
      this.updateEffects(dt);
      this.updateCamera(dt);
    }
  },

  updatePlayer(dt) {
    const p = this.player;
    if (!p || !p.alive) return;
    const nowMs = performance.now();

    if (p.invuln > 0) p.invuln -= dt;
    if (p.hurtFlash > 0) p.hurtFlash -= dt;
    if (p.magnetTime > 0) p.magnetTime -= dt;
    if (p.dashCd > 0) p.dashCd -= dt;
    if (p.abilityCd > 0) p.abilityCd = Math.max(0, p.abilityCd - dt);
    if (p.attackAnim > 0) p.attackAnim -= dt;
    if (p.regen > 0) p.hp = Math.min(p.maxHp, p.hp + p.regen * dt);

    /* --- Ввод: WASD / стрелки / мобильный стик --- */
    let ix = 0, iy = 0;
    const k = this.keys;
    if (k.KeyA || k.ArrowLeft) ix -= 1;
    if (k.KeyD || k.ArrowRight) ix += 1;
    if (k.KeyW || k.ArrowUp) iy += 1;
    if (k.KeyS || k.ArrowDown) iy -= 1;
    ix += this.touchMove.x;
    iy -= this.touchMove.y;
    const len = Math.hypot(ix, iy);
    let mx = 0, mz = 0;
    if (len > 0.08) {
      const n = Math.min(1, len) / len;
      const nx = ix * n, ny = iy * n;
      // Экранные оси повёрнуты вместе с камерой (вид по диагонали).
      mx = (nx - ny) * Math.SQRT1_2;
      mz = (-nx - ny) * Math.SQRT1_2;
    }
    // Запоминаем направление ввода: его использует подкат (C) для выбора направления.
    p.moveX = mx; p.moveZ = mz;

    /* --- Рывок --- */
    if (p.dashRequested) {
      p.dashRequested = false;
      if (p.dashCd <= 0) {
        let dx = mx, dz = mz;
        if (Math.hypot(dx, dz) < 0.1) {
          const fx = p.faceX ?? 0, fz = p.faceZ ?? 1;
          const fl = Math.hypot(fx, fz) || 1;
          dx = fx / fl; dz = fz / fl;
        }
        const dl = Math.hypot(dx, dz) || 1;
        p.dashDir.set(dx / dl, 0, dz / dl);
        p.dashTime = 0.17;
        p.dashCd = p.dashCdMax;
        p.invuln = Math.max(p.invuln, 0.26);
        p.dashTrail = 0;
        if (p.swing) p.swing = null; // рывок сбивает замах молота
        this.sfx("dash", 0.1);
        this.ringEffect(p.pos.x, p.pos.z, 0x62e9ff, 1.9, 0.28, { opacity: 0.75 });
      }
    }

    /* --- Движение --- */
    // Во время замаха и удара молотом герой упирается ногами и двигается медленнее.
    // В прыжке герой чуть быстрее и сохраняет воздушный контроль.
    const speed = p.moveSpeed * (p.swing ? 0.42 : 1) * ((p.yOff || 0) > 0.05 ? 1.06 : 1);
    if (p.diving) {
      // «Нырок»: герой камнем падает вперёд, сохраняя разгон.
      const acc = 1 - Math.exp(-dt * 10);
      p.vel.x = lerp(p.vel.x, (p.faceX || 0) * p.moveSpeed * 1.85, acc);
      p.vel.z = lerp(p.vel.z, (p.faceZ ?? 1) * p.moveSpeed * 1.85, acc);
      this.moveCircle(p.pos, p.vel.x * dt, p.vel.z * dt, p.radius || 0.62);
    } else if (p.slideTime > 0) {
      // Подкат: низкий быстрый рывок вперёд с пылью из-под ног.
      p.slideTime -= dt;
      const slideSpeed = p.moveSpeed * 2.45;
      p.vel.x = p.slideDir.x * slideSpeed;
      p.vel.z = p.slideDir.z * slideSpeed;
      this.moveCircle(p.pos, p.vel.x * dt, p.vel.z * dt, p.radius || 0.62);
      p.faceX = p.slideDir.x;
      p.faceZ = p.slideDir.z;
      p.slideTrail -= dt;
      if (p.slideTrail <= 0) {
        p.slideTrail = 0.035;
        this.spawnParticle(
          p.pos.x + rand(-0.3, 0.3), 0.15, p.pos.z + rand(-0.3, 0.3),
          -p.slideDir.x * rand(0.5, 1.6), rand(0.4, 1.4), -p.slideDir.z * rand(0.5, 1.6),
          0xcdbf9a, rand(0.16, 0.26), 0.34, 9
        );
      }
      if (p.slideTime <= 0) p.slideTime = 0;
    } else if (p.dashTime > 0) {
      p.dashTime -= dt;
      p.vel.x = p.dashDir.x * p.moveSpeed * 3.3;
      p.vel.z = p.dashDir.z * p.moveSpeed * 3.3;
      // Рывок двигаем подшагами с коллизией против деревьев/камней и границы арены.
      this.moveCircle(p.pos, p.vel.x * dt, p.vel.z * dt, p.radius || 0.62);
      p.faceX = p.dashDir.x;
      p.faceZ = p.dashDir.z;
      p.dashTrail -= dt;
      if (p.dashTrail <= 0) {
        p.dashTrail = 0.022;
        this.spawnParticle(
          p.pos.x + rand(-0.35, 0.35), rand(0.4, 2.2), p.pos.z + rand(-0.35, 0.35),
          rand(-0.8, 0.8), rand(0.4, 1.8), rand(-0.8, 0.8), 0x62e9ff, rand(0.16, 0.3), 0.34, 4
        );
      }
    } else {
      const accel = 1 - Math.exp(-dt * 14);
      p.vel.x = lerp(p.vel.x, mx * speed, accel);
      p.vel.z = lerp(p.vel.z, mz * speed, accel);
      this.moveCircle(p.pos, p.vel.x * dt, p.vel.z * dt, p.radius || 0.62);
      if (Math.hypot(mx, mz) > 0.1) { p.faceX = mx; p.faceZ = mz; }
    }

    const spdNow = Math.hypot(p.vel.x, p.vel.z);
    // Плавный поворот: во время удара — к цели, при движении — по вектору движения,
    // в стойке — к направлению взгляда (автонаведение/последнее движение).
    let wantFacing = p.facing;
    if (p.swing) {
      wantFacing = p.swing.ang;
    } else if (spdNow > 0.2 && Math.hypot(mx, mz) > 0.1) {
      wantFacing = Math.atan2(mx, mz);
      p.faceX = mx; p.faceZ = mz;
    } else if (p.faceX !== undefined && Math.hypot(p.faceX, p.faceZ) > 0.01) {
      wantFacing = Math.atan2(p.faceX, p.faceZ);
    }
    const turnSpeed = p.swing ? 26 : (spdNow > 0.2 ? 14 : 8);
    p.facing = lerpAngle(p.facing, wantFacing, 1 - Math.exp(-dt * turnSpeed));
    p.group.position.set(p.pos.x, 0, p.pos.z);
    p.group.rotation.y = p.facing;

    /* --- Анимация героя: походка, плащ, замах и «живой» удар --- */
    const moving = clamp(spdNow / Math.max(1, p.moveSpeed), 0, 1.25);
    p.bob += dt * (4 + moving * 11);
    this.poseHero(p, dt, moving, nowMs, false);

    /* --- Вспышка урона и мигание неуязвимости --- */
    const flashOn = p.hurtFlash > 0 && Math.floor(nowMs / 55) % 2 === 0;
    const flashHex = flashOn ? 0xaa2233 : 0x000000;
    // Меняем emissive у существующих материалов только при смене состояния вспышки.
    if (p._flashHex !== flashHex) {
      p._flashHex = flashHex;
      if (p.flashMats) {
        for (const mat of p.flashMats) mat.emissive.setHex(flashHex);
      }
    }
    p.group.visible = !(p.invuln > 0 && p.dashTime <= 0 && Math.floor(nowMs / 70) % 2 === 0);
  }
});
