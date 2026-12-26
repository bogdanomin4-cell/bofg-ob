/* ==========================================================================
   BONKFELL — волны, спавн, кристаллы, монеты, сундуки и другие предметы
   ========================================================================== */
"use strict";

const WAVE_TAUNTS = {
  1: "Твари уже бегут. Держись!",
  2: "Скелеты почуяли живое мясо",
  3: "Небо темнеет. Летуны атакуют!",
  4: "Каменные големы вышли на охоту",
  5: "Орда густеет. Не стой на месте!",
  6: "Земля дрожит — их всё больше",
  7: "Держись, герой. Осталось немного",
  8: "Ад разверзся. Ещё чуть-чуть!",
  9: "БОСС ЭТАПА УЖЕ РЯДОМ"
};

Object.assign(Game.prototype, {
  pickEnemyType(forceWave) {
    const w = forceWave ?? this.wave;
    const table = [
      ["slime", Math.max(1.5, 10 - w * 0.8)],
      ["skeleton", w >= 2 ? 2 + w * 1.2 : 0],
      ["bat", w >= 3 ? 1.5 + w : 0],
      ["golem", w >= 4 ? 0.5 + (w - 3) * 0.35 : 0]
    ];
    let total = 0;
    for (const [, wt] of table) total += wt;
    let roll = Math.random() * total;
    for (const [type, wt] of table) {
      roll -= wt;
      if (roll <= 0) return type;
    }
    return "slime";
  },

  /* ------------------------------ Волны, боссы, сундуки ------------------------------ */
  updateSpawning(dt) {
    const p = this.player;

    // Переход на следующий этап: время этапа вышло (this.time — общее время забега).
    let stage = Math.max(1, Math.floor(this.stage || 1));
    if (this.time >= stage * STAGE_DURATION) {
      const next = Math.floor(this.time / STAGE_DURATION) + 1;
      this.stage = next;
      stage = next;
      this.wave = 1;
      this.waveTimer = WAVE_TIME;
      this.spawnTimer = 0.8;
      this.bossTimer = BOSS_TIMES[0];
      this.nextBossIndex = 0;
      this.bossCount = 0;
      this.hideBossBar();
      if (this.clearStageEnemies) this.clearStageEnemies();
      for (const pr of this.projectiles || []) { if (pr.group) this.scene.remove(pr.group); }
      this.projectiles = [];
      for (const fx of this.effects || []) this.removeEffect(fx);
      this.effects = [];
      this.chestTimer = Math.max(this.chestTimer, 14);
      if (this.buildWorld) this.buildWorld();
      this.showBanner("ЭТАП " + next, "НОВАЯ АРЕНА", `Враги стали сильнее. Сундуков больше — ищи добычу!`);
      SFX.tone(392, 0.16, "triangle", 0.05, 523);
      if (this.ringEffect && p) this.ringEffect(p.pos.x, p.pos.z, 0xffd166, 6.5, 0.7, { opacity: 0.9, from: 0.25 });
      this.updateHUD(true);
    }

    // Время внутри этапа
    const stageT = Math.max(0, this.time - (stage - 1) * STAGE_DURATION);
    const st = stage - 1;

    // Волны по 20 секунд
    const rawWave = Math.floor(stageT / WAVE_TIME) + 1;
    const wave = this.isEndless ? rawWave : Math.min(rawWave, MAX_WAVES);
    if (wave !== this.wave) {
      const prev = this.wave;
      this.wave = wave;
      if (wave > prev) {
        if (this.isEndless) this.showBanner("ВОЛНА", String(wave), "Бесконечная орда не кончается…");
        else this.showBanner("ВОЛНА", String(wave), WAVE_TAUNTS[wave] || "Держись!");
        SFX.tone(440, 0.14, "triangle", 0.045, 660);
      }
    }

    // Боссы по расписанию (таймер этапа)
    if (this.bossTimer > 0) {
      this.bossTimer -= dt;
      if (this.bossTimer <= 0) {
        if (this.isEndless) this.spawnBoss(this.bossCount);
        else if (this.nextBossIndex < BOSSES.length) this.spawnBoss(this.nextBossIndex);
        else this.bossTimer = -1;
      }
    }

    // Сундуки
    this.chestTimer -= dt;
    if (this.chestTimer <= 0) {
      this.chestTimer = rand(26, 34);
      if (!this.pickups.some((pk) => pk.kind === "chest")) {
        let cx = 0, cz = 0;
        for (let t = 0; t < 8; t++) {
          const a = rand(0, TAU), r = rand(8, 22);
          cx = clamp(p.pos.x + Math.cos(a) * r, -ARENA_RADIUS + 4, ARENA_RADIUS - 4);
          cz = clamp(p.pos.z + Math.sin(a) * r, -ARENA_RADIUS + 4, ARENA_RADIUS - 4);
          if (Math.hypot(cx - p.pos.x, cz - p.pos.z) > 6) break;
        }
        this.spawnPickup("chest", cx, cz, 1);
        this.ringEffect(cx, cz, 0xffc857, 3.5, 0.6, { opacity: 0.8 });
        this.burst(cx, 0.6, cz, 0xffd166, 12, { speed: 4, up: 7, size: 0.16, life: 0.7 });
        this.spawnFloatingText(cx, 2.6, cz, "СУНДУК!", "coin");
      }
    }

    // Обычный спавн врагов (с усилением от этапа)
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      const aliveCount = this.enemies.length;
      const cap = MAX_ENEMIES + Math.min(40, st * 10);
      if (aliveCount < cap) {
        const batch = 1 + Math.min(4, Math.floor(this.wave / 2.2)) + Math.min(3, st);
        const n = Math.min(batch, cap - aliveCount);
        for (let i = 0; i < n; i++) this.spawnEnemy(this.pickEnemyType());
      }
      const base = clamp(1.62 - this.wave * 0.12 - 0.06 * st, 0.3, 1.62);
      this.spawnTimer = base * rand(0.8, 1.2);
    }
  },

  /* ------------------------------ Предметы ------------------------------ */
  makePickupMesh(kind, value = 1) {
    const m = Assets.mat, g = Assets.geo;
    if (kind === "xp") {
      const mesh = new THREE.Mesh(g.octa, m.xp);
      mesh.scale.setScalar(value >= 3 ? 0.42 : 0.3);
      mesh.rotation.y = rand(0, TAU);
      return mesh;
    }
    if (kind === "coin") {
      const mesh = new THREE.Mesh(g.cyl, m.coin);
      mesh.scale.set(0.25, 0.07, 0.25);
      mesh.rotation.z = Math.PI / 2;
      return mesh;
    }
    if (kind === "heart") {
      const grp = new THREE.Group();
      grp.add(sphereMesh(m.heart, 0.2, -0.14, 0.1, 0, true), sphereMesh(m.heart, 0.2, 0.14, 0.1, 0, true));
      const tip = coneMesh(m.heart, 0.3, 0.42, 0, -0.2, 0, false);
      tip.rotation.x = Math.PI;
      grp.add(tip);
      return grp;
    }
    if (kind === "magnet") {
      const grp = new THREE.Group();
      const ring = new THREE.Mesh(g.torus, m.magnet);
      ring.scale.setScalar(0.36);
      ring.rotation.x = Math.PI / 2;
      const core = new THREE.Mesh(g.octa, m.orb);
      core.scale.setScalar(0.2);
      grp.add(ring, core);
      return grp;
    }
    // chest
    const grp = new THREE.Group();
    const glowMat = new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false });
    const glow = new THREE.Mesh(g.ring, glowMat);
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = 0.05;
    glow.scale.setScalar(1.9);
    grp.add(
      glow,
      boxMesh(m.chestWood, 1.05, 0.62, 0.72, 0, 0.31, 0, true),
      boxMesh(m.chestGold, 1.12, 0.3, 0.78, 0, 0.75, 0, true),
      boxMesh(m.chestDark, 0.14, 0.66, 0.76, -0.32, 0.36, 0, false),
      boxMesh(m.chestDark, 0.14, 0.66, 0.76, 0.32, 0.36, 0, false),
      boxMesh(m.gold, 0.22, 0.26, 0.1, 0, 0.58, 0.4, false)
    );
    return grp;
  },

  spawnPickup(kind, x, z, value = 1, decorative = false) {
    const mesh = this.makePickupMesh(kind, value);
    const baseY = kind === "chest" ? 0 : kind === "heart" ? 0.85 : kind === "magnet" ? 0.9 : 0.75;
    mesh.position.set(x, baseY, z);
    this.scene.add(mesh);
    const pk = {
      kind, mesh, pos: new THREE.Vector3(x, 0, z), value,
      // phase — фаза покачивания, age — реальный возраст предмета, ttl — срок жизни на арене.
      age: 0, phase: rand(0, 6), ttl: (decorative || kind === "chest") ? 0 : rand(5, 10),
      baseScale: mesh.scale.clone(),
      dead: false, removed: false, magnetized: false, speed: 0, baseY, decorative
    };
    this.pickups.push(pk);
    return pk;
  },

  dropLoot(e) {
    const p = this.player;
    const lim = ARENA_RADIUS - 1.4;
    // Кристаллы опыта
    const chunks = e.isBoss ? 12 : (e.xp >= 10 ? 3 : e.xp >= 4 ? 2 : 1);
    const per = Math.max(1, Math.round(e.xp / chunks));
    for (let i = 0; i < chunks; i++) {
      const a = rand(0, TAU), r = rand(0.3, e.isBoss ? 3.2 : 1.1);
      this.spawnPickup("xp", clamp(e.pos.x + Math.cos(a) * r, -lim, lim), clamp(e.pos.z + Math.sin(a) * r, -lim, lim), per);
    }
    // Монеты
    let coins = 0;
    if (e.isBoss) coins = e.final ? 20 : 12;
    else if (e.elite) coins = 3 + ((Math.random() * 2) | 0);
    else if (Math.random() < 0.34) coins = 1 + (Math.random() < 0.2 ? 1 : 0);
    for (let i = 0; i < coins; i++) {
      const a = rand(0, TAU), r = e.isBoss ? rand(0.8, 3.4) : rand(0.2, 1.2);
      this.spawnPickup("coin", clamp(e.pos.x + Math.cos(a) * r, -lim, lim), clamp(e.pos.z + Math.sin(a) * r, -lim, lim), 1);
    }
    // Сердце
    const hurt = p.hp < p.maxHp * 0.92;
    const heartChance = e.elite ? 0.22 : (hurt ? 0.055 : 0.012);
    if (e.isBoss || Math.random() < heartChance) {
      if (e.isBoss || hurt) {
        this.spawnPickup("heart", clamp(e.pos.x + rand(-1.4, 1.4), -lim, lim), clamp(e.pos.z + rand(-1.4, 1.4), -lim, lim), 1);
      }
    }
    // Магнит
    if (!e.isBoss && Math.random() < 0.013) {
      this.spawnPickup("magnet", clamp(e.pos.x + rand(-1, 1), -lim, lim), clamp(e.pos.z + rand(-1, 1), -lim, lim), 1);
    }
  },

  /* Гарантированно убирает меш предмета (и все дочерние элементы) со сцены.
     Материалы и геометрии из Assets общие для всех предметов — их не трогаем;
     собственные материалы (если появятся) освобождаем. */
  removePickup(pk) {
    if (!pk) return;
    pk.dead = true;
    if (pk.removed) return;
    pk.removed = true;
    const mesh = pk.mesh;
    if (!mesh) return;
    if (mesh.parent) mesh.parent.remove(mesh);
    this.scene.remove(mesh);
    mesh.visible = false;
    const sharedMats = this.sharedMats;
    mesh.traverse((n) => {
      if (!n) return;
      const mat = n.material;
      if (!mat) return;
      const list = Array.isArray(mat) ? mat : [mat];
      for (const m of list) {
        if (m && (!sharedMats || !sharedMats.has(m)) && m.dispose) m.dispose();
      }
    });
  },

  collectPickup(pk) {
    const p = this.player;
    if (pk.kind === "coin") {
      // «Золотая жила» и «Удача» умножают золото: дробная часть даёт шанс на лишнюю монету.
      const exact = pk.value * (p.goldMult || 1);
      let v = Math.floor(exact + 1e-6);
      if (Math.random() < exact - v) v += 1;
      if (v < 1) v = 1;
      this.runCoins += v;
      this.score += v * 5;
      this.spawnFloatingText(p.pos.x, 3.1, p.pos.z, "+" + v, "coin");
      this.sfx("coin", 0.05);
    } else if (pk.kind === "heart") {
      const heal = Math.min(p.maxHp - p.hp, Math.round(p.maxHp * 0.2));
      p.hp = Math.min(p.maxHp, p.hp + Math.max(0, heal));
      this.spawnFloatingText(p.pos.x, 3.1, p.pos.z, heal > 0 ? "+" + heal + " HP" : "ПОЛНОЕ HP", "heal");
      this.sfx("heal", 0.1);
      this.ringEffect(p.pos.x, p.pos.z, 0xff7d97, 2.2, 0.4, { opacity: 0.75 });
    } else if (pk.kind === "magnet") {
      p.magnetTime = 7;
      this.spawnFloatingText(p.pos.x, 3.2, p.pos.z, "МАГНИТ!", "magnet");
      this.sfx("pickup", 0.1);
      this.ringEffect(p.pos.x, p.pos.z, 0x62e9ff, 5.5, 0.5, { opacity: 0.85 });
    }
  },

  scaleXpPickup(pk) {
    // Крупный кристалл за объединённый опыт: меняем baseScale, иначе updatePickups
    // каждый кадр сбрасывает масштаб к исходному.
    const s = clamp(0.72 + (pk.value || 1) * 0.06, 0.72, 1.9);
    if (pk.baseScale) {
      if (!pk.origScale) pk.origScale = pk.baseScale.clone();
      pk.baseScale.copy(pk.origScale).multiplyScalar(s);
      pk.mesh.scale.copy(pk.baseScale);
    } else {
      pk.mesh.scale.setScalar(s);
    }
  },

  mergeXpPickups() {
    // Оптимизация: если кристаллов слишком много, объединяем близкие в один крупный,
    // а лишние (самые дальние) сливаем в ближайшие с суммированием ценности XP.
    const arr = this.pickups;
    let xpCount = 0;
    for (let i = 0; i < arr.length; i++) if (arr[i].kind === "xp" && !arr[i].dead && !arr[i].magnetized) xpCount++;
    if (xpCount <= 60) return;

    // 1) Близкие кристаллы в пределах одной ячейки сливаются в один.
    const cell = 2.2;
    const map = new Map();
    for (const pk of arr) {
      if (pk.dead || pk.kind !== "xp" || pk.magnetized) continue;
      const k = ((Math.round(pk.pos.x / cell) * 73856093) ^ (Math.round(pk.pos.z / cell) * 19349663)) | 0;
      let b = map.get(k);
      if (!b) { b = { keep: pk, value: 0, count: 0 }; map.set(k, b); }
      b.value += (pk.value || 1);
      b.count++;
      if (pk !== b.keep) this.removePickup(pk);
    }
    const alive = [];
    for (const b of map.values()) {
      if (b.count > 1) {
        b.keep.value = b.value;
        b.keep.age = 0; // даём игроку время забрать объединённый кристалл
        b.keep.ttl = Math.max(b.keep.ttl || 0, 8);
        this.scaleXpPickup(b.keep);
      }
      if (!b.keep.dead) alive.push(b.keep);
    }

    // 2) Если кристаллов всё ещё больше 60 — оставляем 45 ближайших к игроку,
    //    остальные (самые старые/дальние) удаляем, передавая их XP ближайшему кристаллу.
    const KEEP = 45;
    if (alive.length > 60) {
      const px = this.player ? this.player.pos.x : 0;
      const pz = this.player ? this.player.pos.z : 0;
      alive.sort((a, b) => {
        const da = (a.pos.x - px) * (a.pos.x - px) + (a.pos.z - pz) * (a.pos.z - pz);
        const db = (b.pos.x - px) * (b.pos.x - px) + (b.pos.z - pz) * (b.pos.z - pz);
        return da - db;
      });
      const leaders = alive.slice(0, KEEP);
      for (let i = KEEP; i < alive.length; i++) {
        const pk = alive[i];
        let best = leaders[0], bestD = Infinity;
        for (let j = 0; j < leaders.length; j++) {
          const L = leaders[j];
          const dx = L.pos.x - pk.pos.x, dz = L.pos.z - pk.pos.z;
          const d = dx * dx + dz * dz;
          if (d < bestD) { bestD = d; best = L; }
        }
        best.value += (pk.value || 1);
        best.age = 0;
        best.ttl = Math.max(best.ttl || 0, 8);
        this.scaleXpPickup(best);
        this.removePickup(pk);
      }
    }
  },

  updatePickups(dt, menuMode) {
    const now = performance.now() * 0.001;
    const p = this.player;
    const arr = this.pickups;
    if (!menuMode) {
      // Слияние кристаллов запускаем не каждый кадр, а раз в 0.25 c — меньше фризов.
      this._xpMergeCd = (this._xpMergeCd || 0) - dt;
      if (this._xpMergeCd <= 0) {
        this._xpMergeCd = 0.25;
        this.mergeXpPickups();
      }
    }
    for (let i = arr.length - 1; i >= 0; i--) {
      const pk = arr[i];
      if (pk.dead) {
        this.removePickup(pk);
        arr.splice(i, 1);
        continue;
      }
      pk.age += dt;
      const mesh = pk.mesh;

      if (menuMode || !p || pk.decorative) {
        mesh.position.y = pk.baseY + Math.sin(now * 2.4 + pk.phase * 1.3) * 0.14;
        mesh.rotation.y += dt * (pk.kind === "coin" ? 2.6 : 1.6);
        continue;
      }

      const dx = p.pos.x - pk.pos.x, dz = p.pos.z - pk.pos.z;
      const d = Math.hypot(dx, dz) || 0.0001;

      if (pk.kind === "chest") {
        mesh.position.y = Math.sin(now * 2.6) * 0.08;
        mesh.rotation.y = Math.sin(now * 0.9) * 0.25;
        // Увеличенный радиус: сундук срабатывает сразу при касании.
        if (d < 3.2) {
          this.removePickup(pk);
          arr.splice(i, 1);
          this.openChest(pk);
          if (this.state !== "playing") return;
        }
        continue;
      }

      const pr = p.pickupRadius * (pk.kind === "xp" ? 1 : 0.9) * (p.magnetTime > 0 ? 3 : 1);
      if (!pk.magnetized && (d < pr || (p.magnetTime > 0 && pk.kind === "xp"))) pk.magnetized = true;

      if (pk.magnetized) {
        // Притянутый предмет уже «в кармане» — он не истекает и не мигает.
        mesh.visible = true;
        mesh.scale.copy(pk.baseScale);
        pk.speed = Math.min(34, pk.speed + dt * 46);
        const step = pk.speed * dt;
        if (d <= step + 0.55) {
          // Сначала гарантированно убираем меш со сцены и из массива, затем начисляем награду:
          // даже если откроется экран уровня или предмет исчезнет в тот же кадр — «призраков» не останется.
          this.removePickup(pk);
          arr.splice(i, 1);
          if (pk.kind === "xp") {
            this.gainXp(pk.value);
            if (this.state !== "playing") return;
          } else {
            this.collectPickup(pk);
          }
          continue;
        }
        pk.pos.x += (dx / d) * step;
        pk.pos.z += (dz / d) * step;
        mesh.position.set(pk.pos.x, pk.baseY + Math.sin(now * 8 + pk.age) * 0.06, pk.pos.z);
        mesh.rotation.y += dt * 7;
      } else {
        // Срок жизни: не подобранный опыт, золото и бонусы исчезают через 15–20 секунд.
        if (pk.ttl > 0) {
          const rem = pk.ttl - pk.age;
          if (rem <= 0) {
            this.removePickup(pk);
            arr.splice(i, 1);
            const col = pk.kind === "xp" ? 0x7df0ff : pk.kind === "coin" ? 0xffc857 : pk.kind === "heart" ? 0xff5c7a : 0x62e9ff;
            this.burst(pk.pos.x, pk.baseY, pk.pos.z, col, 3, { speed: 1.8, up: 2.2, size: 0.1, life: 0.3, gravity: 6 });
            continue;
          }
          if (rem < 3) {
            // Последние 3 секунды предмет мигает и сжимается.
            const k = rem / 3;
            mesh.visible = Math.floor(pk.age * 9) % 2 === 0;
            mesh.scale.copy(pk.baseScale).multiplyScalar(0.55 + 0.45 * k);
          } else {
            mesh.visible = true;
            mesh.scale.copy(pk.baseScale);
          }
        }
        mesh.position.set(pk.pos.x, pk.baseY + Math.sin(now * 2.4 + pk.phase * 1.3) * 0.14, pk.pos.z);
        if (pk.kind === "xp") mesh.rotation.y += dt * 1.8;
        else if (pk.kind === "coin") mesh.rotation.y += dt * 2.6;
        else mesh.rotation.y += dt * 1.0;
      }
    }
    // Страховка: любой помеченный мёртвым предмет обязательно убираем со сцены,
    // а не просто выкидываем из массива (иначе меш навсегда остаётся «призраком»).
    // Компактим на месте — без arr.some/filter и нового массива каждый кадр.
    let hasDead = false;
    for (let i = 0; i < arr.length; i++) {
      if (arr[i].dead) { hasDead = true; break; }
    }
    if (hasDead) {
      for (let i = 0; i < arr.length; i++) {
        const pk = arr[i];
        if (pk.dead) { this.removePickup(pk); }
      }
      let w = 0;
      for (let i = 0; i < arr.length; i++) {
        const pk = arr[i];
        if (!pk.dead) arr[w++] = pk;
      }
      arr.length = w;
    }
  }
});
