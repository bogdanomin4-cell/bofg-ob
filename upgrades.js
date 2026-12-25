/* ==========================================================================
   BONKFELL — опыт, уровни, выбор улучшений, сундуки и запуск игры
   ========================================================================== */
"use strict";

const xpForLevel = (lvl) => Math.floor(6 + (lvl - 1) * 5 + Math.pow(lvl - 1, 1.65));

Object.assign(Game.prototype, {
  gainXp(v) {
    const p = this.player;
    if (!p || this.state !== "playing") return;
    p.xp += v;
    this.score += v;
    if (p.xp < this.xpNeeded) return;
    while (p.xp >= this.xpNeeded) {
      p.xp -= this.xpNeeded;
      p.level++;
      // Каждый новый уровень немного лечит героя — классика выживалок.
      p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.12);
      this.xpNeeded = xpForLevel(p.level);
      this.pendingLevelUps++;
    }
    this.sfx("level", 0.2);
    this.ringEffect(p.pos.x, p.pos.z, 0xffe08a, 6, 0.6, { opacity: 0.9, from: 0.1 });
    this.burst(p.pos.x, 1.2, p.pos.z, 0xffe08a, 22, { speed: 8, up: 9, size: 0.2, life: 0.7 });
    this.spawnFloatingText(p.pos.x, 3.6, p.pos.z, "УРОВЕНЬ " + p.level + "!", "heal");
    if (this.checkLevelVictory()) return;
    this.openUpgradeScreen("level");
  },

  openChest(pk) {
    const p = this.player;
    if (!p || this.state !== "playing") return;
    const cx = pk.pos.x, cz = pk.pos.z;
    this.score += 150;
    SFX.chest();
    this.addShake(0.35);
    this.burst(cx, 0.9, cz, 0xffd166, 26, { speed: 8, up: 10, size: 0.2, life: 0.8 });
    this.burst(cx, 0.9, cz, 0xfff3c4, 12, { speed: 5, up: 11, size: 0.16, life: 0.9 });
    this.ringEffect(cx, cz, 0xffd166, 5.5, 0.6, { opacity: 0.95, from: 0.1 });
    this.spawnFloatingText(cx, 2.6, cz, "+150", "coin");
    this.openUpgradeScreen("chest");
  },

  rollUpgradeChoices(source) {
    const p = this.player;
    const pool = [];
    const weaponCount = Object.keys(p.weapons).length;
    const weaponBonus = source === "chest" ? 1.35 : 1.1;

    for (const def of WEAPON_LIST) {
      const cur = p.weapons[def.id] ? p.weapons[def.id].level : 0;
      if (cur >= def.maxLvl) continue;
      if (cur === 0 && weaponCount >= 5) continue;
      const rarity = def.rarity;
      let weight = RARITY_WEIGHT[rarity] * weaponBonus;
      if (cur === 0) weight *= 1.45;
      if (source === "chest") weight *= rarity === "epic" ? 2.4 : rarity === "rare" ? 1.5 : 0.6;
      const isNew = cur === 0;
      const nextLvl = cur + 1;
      let desc, tag;
      if (isNew) {
        desc = `${def.desc} <b>Урон: ${Math.round(def.damage(1))}</b>.`;
        tag = "НОВОЕ ОРУЖИЕ";
      } else {
        desc = `${def.perk} <b>Урон: ${Math.round(def.damage(cur))} → ${Math.round(def.damage(nextLvl))}</b>.`;
        tag = `УРОВЕНЬ ${cur} → ${nextLvl}`;
      }
      pool.push({
        type: "weapon", id: def.id, rarity, icon: def.icon,
        title: isNew ? def.name : `${def.name} ур. ${nextLvl}`,
        desc, tag, curLvl: cur, maxLvl: def.maxLvl, isNew, weight
      });
    }

    for (const def of Object.values(PASSIVES)) {
      const cur = p.passives[def.id] || 0;
      if (cur >= def.max) continue;
      let weight = RARITY_WEIGHT[def.rarity] * 0.9;
      if (source === "chest") weight *= def.rarity === "epic" ? 2.6 : def.rarity === "rare" ? 1.6 : 0.6;
      pool.push({
        type: "passive", id: def.id, rarity: def.rarity, icon: def.icon, title: def.name,
        desc: def.desc, tag: `УРОВЕНЬ ${cur} → ${cur + 1}`, curLvl: cur, maxLvl: def.max, isNew: false, weight
      });
    }

    const choices = [];
    while (choices.length < 3 && pool.length) {
      let total = 0;
      for (const c of pool) total += c.weight;
      let roll = Math.random() * total;
      let idx = 0;
      for (let i = 0; i < pool.length; i++) {
        roll -= pool[i].weight;
        if (roll <= 0) { idx = i; break; }
      }
      choices.push(pool.splice(idx, 1)[0]);
    }

    const fallbacks = [
      { type: "bonus", id: "heal", rarity: "common", icon: "heart", title: "Глоток жизни", desc: "Восстановить <b>35% здоровья</b> и получить <b>+150 очков</b>.", tag: "БОНУС", curLvl: 0, maxLvl: 0, isNew: false, weight: 1 },
      { type: "bonus", id: "gold", rarity: "rare", icon: "coin", title: "Кошель удачи", desc: "Получить <b>+15 золота</b> и <b>+300 очков</b>.", tag: "БОНУС", curLvl: 0, maxLvl: 0, isNew: false, weight: 1 },
      { type: "bonus", id: "power", rarity: "epic", icon: "sword", title: "Жажда битвы", desc: "Получить <b>+400 очков</b> и <b>+10% урона</b> до конца забега.", tag: "БОНУС", curLvl: 0, maxLvl: 0, isNew: false, weight: 1 }
    ];
    let fi = 0;
    while (choices.length < 3) {
      const fb = fallbacks[fi % fallbacks.length];
      choices.push({ ...fb, id: fi < fallbacks.length ? fb.id : fb.id + "_" + fi });
      fi++;
    }
    return choices;
  },

  /* Финальная победа по уровню: на 25-м уровне (если не выбран бесконечный режим)
     сразу открываем окно победы, не показывая экран выбора улучшения. */
  checkLevelVictory() {
    const p = this.player;
    if (!p || this.isEndless || p.level < VICTORY_LEVEL) return false;
    if (this.state !== "playing") return false;
    this.pendingLevelUps = 0;
    this.pendingVictory = true;
    this.victory();
    return true;
  },

  openUpgradeScreen(source) {
    const p = this.player;
    if (!p) return;
    this.upgradeSource = source;
    this.upgradeChoices = this.rollUpgradeChoices(source);

    const kicker = $("levelup-kicker"), title = $("levelup-title"), desc = $("levelup-desc"), foot = $("levelup-foot");
    if (source === "chest") {
      if (kicker) kicker.textContent = "СУНДУК ОТКРЫТ";
      if (title) title.innerHTML = "СОКРОВИЩА <em>!</em>";
      if (desc) desc.textContent = "В сундуке оказался редкий дар. Выбери один — он останется до конца забега.";
    } else {
      if (kicker) kicker.textContent = "ОПЫТ СОБРАН";
      if (title) title.innerHTML = `НОВЫЙ УРОВЕНЬ <em id="levelup-number">${p.level}</em>`;
      if (desc) desc.textContent = "Выбери дар. Он останется с тобой до конца забега.";
    }

    const box = $("upgrade-cards");
    if (box) {
      box.innerHTML = this.upgradeChoices.map((c, i) => {
        let pips = "";
        if (c.maxLvl > 0) {
          let out = "";
          for (let k = 1; k <= c.maxLvl; k++) {
            const cls = k <= c.curLvl ? "is-on" : k === c.curLvl + 1 ? "is-next" : "";
            out += `<span class="card-pip ${cls}"></span>`;
          }
          pips = `<span class="card-pips">${out}</span>`;
        }
        return `<button class="upgrade-card rarity-${c.rarity}" type="button" data-idx="${i}" style="--delay:${i * 0.07}s">
          <span class="card-top">
            <span class="card-icon">${iconSvg(c.icon)}</span>
            <span class="card-meta">
              <span class="card-rarity">${RARITY_LABEL[c.rarity] || "Дар"}</span>
              <span class="card-key">${i + 1}</span>
            </span>
          </span>
          <span class="card-title">${c.title}</span>
          <span class="card-desc">${c.desc}</span>
          <span class="card-footer"><span class="card-tag">${c.tag}</span>${pips}</span>
        </button>`;
      }).join("");
      box.querySelectorAll(".upgrade-card").forEach((btn) => {
        btn.addEventListener("click", () => this.chooseUpgrade(Number(btn.dataset.idx)));
      });
    }
    if (foot) foot.innerHTML = "Нажми <kbd>1</kbd> <kbd>2</kbd> или <kbd>3</kbd> — или кликни по карте";
    this.setState("levelup");
  },

  applyUpgrade(choice) {
    const p = this.player;
    if (!p || !choice) return;
    if (choice.type === "weapon") {
      const def = WEAPONS[choice.id];
      if (!p.weapons[choice.id]) {
        this.addWeapon(choice.id, 1);
        this.spawnFloatingText(p.pos.x, 3.6, p.pos.z, def.name + "!", "heal");
      } else {
        this.addWeapon(choice.id, 1);
        this.spawnFloatingText(p.pos.x, 3.6, p.pos.z, def.short + " ур." + p.weapons[choice.id].level, "heal");
      }
    } else if (choice.type === "passive") {
      const def = PASSIVES[choice.id];
      p.passives[choice.id] = (p.passives[choice.id] || 0) + 1;
      def.apply(p);
      p.hp = Math.min(p.hp, p.maxHp);
      this.spawnFloatingText(p.pos.x, 3.6, p.pos.z, def.name + "!", "heal");
    } else {
      if (choice.id === "heal") {
        p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.35);
        this.score += 150;
      } else if (choice.id === "gold") {
        this.runCoins += 15;
        this.score += 300;
      } else {
        p.damageMult *= 1.1;
        this.score += 400;
      }
    }
    this.burst(p.pos.x, 1.4, p.pos.z, 0xffe08a, 14, { speed: 7, up: 8, size: 0.18, life: 0.55 });
    this.ringEffect(p.pos.x, p.pos.z, 0xffe08a, 3.6, 0.45, { opacity: 0.8, from: 0.15 });
  },

  chooseUpgrade(i) {
    if (this.state !== "levelup") return;
    const choice = this.upgradeChoices[i];
    if (!choice) return;
    SFX.pickup();
    this.applyUpgrade(choice);
    this.updateHUD(true);
    if (this.upgradeSource === "level") this.pendingLevelUps = Math.max(0, this.pendingLevelUps - 1);
    if (this.pendingLevelUps > 0) {
      this.openUpgradeScreen("level");
      return;
    }
    if (this.pendingVictory) {
      this.setState("playing");
      this.victory();
      return;
    }
    this.setState("playing");
    this.clock.getDelta();
  }
});

/* ------------------------------ Запуск ------------------------------ */
(function bootBonkfell() {
  const start = () => {
    const load = $("loading"), sub = $("loading-sub");
    if (typeof THREE === "undefined") {
      if (sub) sub.textContent = "Не найден three.min.js. Проверь, что файл лежит рядом с index.html.";
      if (load) load.classList.add("is-error");
      return;
    }
    try {
      const game = new Game();
      window.__bonkfell = game;
      game.init();
    } catch (err) {
      console.error(err);
      if (sub) sub.textContent = "Ошибка запуска: " + (err && err.message ? err.message : err);
      if (load) load.classList.add("is-error");
    }
  };
  if (document.readyState === "loading") window.addEventListener("DOMContentLoaded", start);
  else start();
})();
