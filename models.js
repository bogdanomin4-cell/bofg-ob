/* BONKFELL — загрузка KayKit GLB моделей и простая "физика" сущностей. */
"use strict";

// Общий пустой объект опций для горячих вызовов без настроек (не создаём `{}` каждый кадр).
const _noModelOpts = {};

const MODEL_ASSETS = {
  barbarian: "assets/kaykit/Barbarian.glb",
  rogue: "assets/kaykit/Rogue.glb",
  mage: "assets/kaykit/Mage.glb",
  knight: "assets/kaykit/Knight.glb",
  rogueHooded: "assets/kaykit/Rogue_Hooded.glb",
  skelMinion: "assets/kaykit/Skeleton_Minion.glb",
  skelWarrior: "assets/kaykit/Skeleton_Warrior.glb",
  skelRogue: "assets/kaykit/Skeleton_Rogue.glb",
  skelMage: "assets/kaykit/Skeleton_Mage.glb",
  animBasic: "assets/kaykit/Rig_Medium_MovementBasic.glb",
  animGeneral: "assets/kaykit/Rig_Medium_General.glb"
};

function cloneSkinned(source) {
  const clone = source.clone(true);
  const srcSkinned = [];
  const dstSkinned = [];
  source.traverse((n) => { if (n.isSkinnedMesh) srcSkinned.push(n); });
  clone.traverse((n) => { if (n.isSkinnedMesh) dstSkinned.push(n); });
  const srcBones = [];
  const dstBones = [];
  source.traverse((n) => { if (n.isBone) srcBones.push(n); });
  clone.traverse((n) => { if (n.isBone) dstBones.push(n); });
  const boneMap = new Map();
  for (let i = 0; i < srcBones.length; i++) boneMap.set(srcBones[i], dstBones[i]);
  for (let i = 0; i < srcSkinned.length; i++) {
    const src = srcSkinned[i], dst = dstSkinned[i];
    const bones = src.skeleton.bones.map((b) => boneMap.get(b) || b);
    dst.bind(new THREE.Skeleton(bones, src.skeleton.boneInverses.map((m) => m.clone())), dst.matrixWorld);
  }
  // Отдельный материал для каждого меша клона (включая нескиннинговые шляпы, капюшоны и плащи),
  // чтобы тинт и вспышка урона одного врага не красили остальных врагов того же типа.
  clone.traverse((n) => {
    if (!n.isMesh || !n.material) return;
    if (Array.isArray(n.material)) n.material = n.material.map((m) => m.clone());
    else n.material = n.material.clone();
  });
  return clone;
}

function findBone(root, name) {
  let out = null;
  root.traverse((n) => { if (!out && n.isBone && n.name === name) out = n; });
  return out;
}
function findBoneLike(root, patterns) {
  let out = null;
  root.traverse((n) => {
    if (out || !n.isBone) return;
    const nm = (n.name || "").toLowerCase();
    for (const p of patterns) if (nm.includes(p)) { out = n; return; }
  });
  return out;
}

Object.assign(Game.prototype, {
  async loadModels() {
    if (this.modelsReady || this.modelsLoading) return this.modelsPromise;
    this.modelsLoading = true;
    this.modelsPromise = (async () => {
      if (typeof THREE.GLTFLoader !== "function") throw new Error("GLTFLoader missing");
      const loader = new THREE.GLTFLoader();
      const b64toBuf = (b64) => {
        const bin = atob(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        return bytes.buffer;
      };
      const loadOne = (url, dataName) => new Promise((resolve, reject) => {
        // Предпочитаем встроенные base64 (надёжно для file://)
        const b64 = window.MODEL_DATA && window.MODEL_DATA[dataName];
        if (b64) {
          try {
            loader.parse(b64toBuf(b64), "", resolve, reject);
            return;
          } catch (e) { console.warn("[bonkfell] b64 parse failed", dataName, e); }
        }
        loader.load(url, resolve, undefined, reject);
      });
      const entries = Object.entries(MODEL_ASSETS);
      const results = await Promise.all(entries.map(async ([k, url]) => {
        try {
          const fileName = url.split("/").pop().replace(/\.glb$/i, "");
          return [k, await loadOne(url, fileName)];
        }
        catch (e) { console.warn("[bonkfell] model load failed:", url, e); return [k, null]; }
      }));
      const map = {};
      for (const [k, v] of results) map[k] = v;

      const clips = {};
      const takeClips = (gltf) => {
        if (!gltf || !gltf.animations) return;
        for (const c of gltf.animations) clips[c.name] = c;
      };
      takeClips(map.animBasic);
      takeClips(map.animGeneral);
      this.animClips = clips;
      this.modelTemplates = map;
      this.modelsReady = true;
      console.log("[bonkfell] models ready:", Object.keys(map).filter(k => map[k]).join(", "), "clips:", Object.keys(clips).join(","));
    })().catch((e) => {
      console.warn("[bonkfell] models disabled:", e);
      this.modelsReady = false;
    }).finally(() => { this.modelsLoading = false; });
    return this.modelsPromise;
  },

  makeCharacterModel(key, opts = _noModelOpts) {
    const tpl = this.modelTemplates && this.modelTemplates[key];
    if (!tpl || !tpl.scene) return null;
    const root = cloneSkinned(tpl.scene);
    root.traverse((n) => {
      if (n.isMesh) {
        n.castShadow = true;
        n.receiveShadow = false;
        n.frustumCulled = false;
        if (n.material) {
          const mats = Array.isArray(n.material) ? n.material : [n.material];
          for (const m of mats) {
            if (m.map) { m.map.colorSpace = THREE.SRGBColorSpace; }
            m.metalness = 0; m.roughness = 0.9;
            if ("emissive" in m) { m.emissive = new THREE.Color(0x000000); m.emissiveIntensity = 0; }
          }
        }
      }
    });
    const scale = opts.scale || 1;
    root.scale.setScalar(scale);
    // KayKit модели смотрят в -Z в glTF? проверим по факту; поворот подправим при сборке
    root.rotation.y = opts.yaw || 0;
    root.position.set(0, opts.y || 0, 0);

    // Собираем материалы для вспышки урона
    const flashMats = [];
    root.traverse((n) => {
      if (!n.isMesh || !n.material) return;
      const mats = Array.isArray(n.material) ? n.material : [n.material];
      for (const m of mats) if (m && m.emissive) flashMats.push(m);
    });

    const mixer = new THREE.AnimationMixer(root);
    const actions = {};
    const bind = (name, clipName, opts2 = {}) => {
      const clip = this.animClips && this.animClips[clipName];
      if (!clip) return null;
      const a = mixer.clipAction(clip);
      a.clampWhenFinished = !!opts2.clamp;
      if (opts2.loop !== undefined) a.loop = opts2.loop;
      if (opts2.timeScale) a.timeScale = opts2.timeScale;
      actions[name] = a;
      return a;
    };
    bind("idle", "Idle_A", { loop: THREE.LoopRepeat });
    bind("idle2", "Idle_B", { loop: THREE.LoopRepeat });
    bind("walk", "Walking_A", { loop: THREE.LoopRepeat });
    bind("run", "Running_A", { loop: THREE.LoopRepeat });
    bind("hit", "Hit_A", { loop: THREE.LoopOnce, clamp: true });
    bind("hitb", "Hit_B", { loop: THREE.LoopOnce, clamp: true });
    bind("death", "Death_A", { loop: THREE.LoopOnce, clamp: true });
    bind("spawn", "Spawn_Ground", { loop: THREE.LoopOnce, clamp: true });
    bind("throw", "Throw", { loop: THREE.LoopOnce, clamp: true });
    bind("use", "Use_Item", { loop: THREE.LoopOnce, clamp: true });
    bind("interact", "Interact", { loop: THREE.LoopOnce, clamp: true });
    bind("jump", "Jump_Start", { loop: THREE.LoopOnce, clamp: true });

    // стартовая анимация
    if (actions.idle) { actions.idle.enabled = true; actions.idle.play(); }
    else if (actions.walk) { actions.walk.enabled = true; actions.walk.play(); }

    const handR = findBone(root, "handslotr") || findBone(root, "handslot.r") || findBone(root, "handr") || findBone(root, "hand.r") || findBoneLike(root, ["handslotr", "handslot.r", "handr", "hand.r", "right_hand", "righthand"]);
    const handL = findBone(root, "handslotl") || findBone(root, "handslot.l") || findBone(root, "handl") || findBone(root, "hand.l") || findBoneLike(root, ["handslotl", "handslot.l", "handl", "hand.l", "left_hand", "lefthand"]);
    const head = findBone(root, "head") || findBoneLike(root, ["head"]);
    const armR = findBone(root, "upperarmr") || findBone(root, "upperarm.r") || findBoneLike(root, ["upperarmr", "upperarm.r", "upper_arm.r"]);
    const armL = findBone(root, "upperarml") || findBone(root, "upperarm.l") || findBoneLike(root, ["upperarml", "upperarm.l", "upper_arm.l"]);
    // Кости ног нужны для процедурной анимации ходьбы наземных монстров.
    const legUL = findBone(root, "upperlegl") || findBone(root, "upperleg.l") || findBoneLike(root, ["upperlegl", "upperleg.l"]);
    const legUR = findBone(root, "upperlegr") || findBone(root, "upperleg.r") || findBoneLike(root, ["upperlegr", "upperleg.r"]);
    const legLL = findBone(root, "lowerlegl") || findBone(root, "lowerleg.l") || findBoneLike(root, ["lowerlegl", "lowerleg.l"]);
    const legLR = findBone(root, "lowerlegr") || findBone(root, "lowerleg.r") || findBoneLike(root, ["lowerlegr", "lowerleg.r"]);
    const hips = findBone(root, "hips") || findBoneLike(root, ["hips"]);
    const spine = findBone(root, "spine") || findBoneLike(root, ["spine"]);

    return {
      root, mixer, actions, flashMats, handR, handL, head, armR, armL,
      legUL, legUR, legLL, legLR, hips, spine,
      current: actions.idle ? "idle" : "walk"
    };
  },

  playModelAnim(model, name, fade = 0.18, opts = _noModelOpts) {
    if (!model || !model.actions) return null;
    const next = model.actions[name];
    if (!next) return null;
    if (model.current === name && next.isRunning()) return next;
    const prev = model.current ? model.actions[model.current] : null;
    if (prev && prev !== next) prev.fadeOut(fade);
    next.reset();
    next.enabled = true;
    next.fadeIn(fade);
    if (opts.timeScale) next.timeScale = opts.timeScale;
    if (opts.loop !== undefined) { next.loop = opts.loop; next.clampWhenFinished = opts.loop === THREE.LoopOnce; }
    next.play();
    model.current = name;
    return next;
  },

  updateEntityModel(entity, dt, moving, isHurt) {
    const m = entity.model;
    if (!m) return;
    if (m.mixer) m.mixer.update(dt);
    // Простое переключение idle/walk/run
    if (entity.dead || (entity.hp !== undefined && entity.hp <= 0 && entity.alive === false)) return;
    if (entity.isDying) return;
    const spd = moving || 0;
    const want = spd > 0.65 ? "run" : spd > 0.08 ? "walk" : "idle";
    if (m.actions[want]) this.playModelAnim(m, want, 0.18);
    // лёгкая «физическая» отдача телом при ударе
    if (entity.hitFlash > 0) {
      m.root.position.z = -(entity.hitFlash * 0.18);
    } else {
      m.root.position.z = lerp(m.root.position.z || 0, 0, 0.25);
    }
  },

  /* ------------------------------ Физика (простая, аркадная) ------------------------------ */
  applyPhysicsStep(entity, dt, opts = _noModelOpts) {
    // Вертикальная физика (прыжок/подброс)
    const groundY = opts.groundY || 0;
    const gravity = opts.gravity ?? 34;
    entity.vy = (entity.vy || 0) - gravity * dt;
    entity.yOff = (entity.yOff || 0) + entity.vy * dt;
    if (entity.yOff <= groundY) {
      if ((entity.vy || 0) < -5 && opts.onLand) opts.onLand(entity);
      entity.yOff = groundY;
      entity.vy = 0;
    }
    // Горизонтальное затухание knockback/импульса вынесено в caller (у врагов уже есть knock)
  },

  /* ------------------------------ Коллизии с миром ------------------------------ */

  // Выталкивает круг (pos.x, pos.z) радиуса radius из деревьев/камней и возвращает в арену.
  resolveWorldCollisions(pos, radius, maxR = null) {
    const obs = this.obstacles;
    if (obs && obs.length) {
      for (let pass = 0; pass < 2; pass++) {
        let hit = false;
        for (let i = 0; i < obs.length; i++) {
          const o = obs[i];
          const dx = pos.x - o.x, dz = pos.z - o.z;
          const minD = radius + o.r;
          const d2 = dx * dx + dz * dz;
          if (d2 >= minD * minD) continue;
          hit = true;
          const d = Math.sqrt(d2);
          if (d < 1e-4) {
            // Центры совпали — выталкиваем к центру арены (или в +X, если и там центр).
            const c = Math.hypot(pos.x, pos.z);
            const fx = c > 1e-4 ? -pos.x / c : 1, fz = c > 1e-4 ? -pos.z / c : 0;
            pos.x = o.x + fx * minD; pos.z = o.z + fz * minD;
          } else {
            const k = minD / d;
            pos.x = o.x + dx * k; pos.z = o.z + dz * k;
          }
        }
        if (!hit) break;
      }
    }
    const limit = maxR != null ? maxR : ARENA_RADIUS - Math.max(0.8, radius * 0.9);
    const rr = Math.hypot(pos.x, pos.z);
    if (rr > limit) { pos.x *= limit / rr; pos.z *= limit / rr; }
  },

  // Перемещение круга с подшагами: исключает «протыкание» препятствий на рывке и при высоком dt.
  moveCircle(pos, dx, dz, radius, maxR = null) {
    const r = radius || 0.5;
    const dist = Math.hypot(dx, dz);
    if (dist < 1e-7) { this.resolveWorldCollisions(pos, r, maxR); return; }
    const steps = Math.max(1, Math.ceil(dist / Math.max(0.2, r * 0.55)));
    const sx = dx / steps, sz = dz / steps;
    for (let i = 0; i < steps; i++) {
      pos.x += sx; pos.z += sz;
      this.resolveWorldCollisions(pos, r, maxR);
    }
  },

  resolveEntitySeparations() {
    // Раздвигаем врагов по массам (крупные/боссы тяжёлые), затем выталкиваем из препятствий.
    const arr = this.enemies;
    const p = this.player;
    if (arr) {
      for (let i = 0; i < arr.length; i++) {
        const a = arr[i]; if (!a.alive) continue;
        const ra = a.radius || 0.5;
        const ma = a.isBoss ? 14 : Math.max(0.4, (ra * ra) / 0.36);
        const invA = 1 / ma;
        for (let j = i + 1; j < arr.length; j++) {
          const b = arr[j]; if (!b.alive) continue;
          const rb = b.radius || 0.5;
          const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
          const minD = ra + rb;
          const d2 = dx * dx + dz * dz;
          // Сначала отсекаем несоприкасающиеся пары без sqrt.
          if (d2 >= minD * minD) continue;
          const mb = b.isBoss ? 14 : Math.max(0.4, (rb * rb) / 0.36);
          const invB = 1 / mb, sum = invA + invB;
          let d = Math.sqrt(d2), nx, nz;
          if (d < 1e-4) {
            const ang = (i * 2.399 + j * 4.917 + (this.time || 0)) % TAU;
            nx = Math.cos(ang); nz = Math.sin(ang);
          } else { nx = dx / d; nz = dz / d; }
          const push = (minD - d) * 0.62;
          const pa = push * (invA / sum), pb = push * (invB / sum);
          a.pos.x -= nx * pa; a.pos.z -= nz * pa;
          b.pos.x += nx * pb; b.pos.z += nz * pb;
        }
        if (p && p.alive) {
          const pr = p.radius || 0.62;
          const dx = a.pos.x - p.pos.x, dz = a.pos.z - p.pos.z;
          const minD = ra + pr;
          const d2 = dx * dx + dz * dz;
          if (d2 < minD * minD) {
            const mp = Math.max(0.4, (pr * pr) / 0.36);
            const invP = 1 / mp, sum = invP + invA;
            let d = Math.sqrt(d2), nx, nz;
            if (d < 1e-4) {
              const ang = i * 1.87 + 0.6;
              nx = Math.cos(ang); nz = Math.sin(ang);
            } else { nx = dx / d; nz = dz / d; }
            const push = (minD - d) * 0.72;
            const pp = push * (invP / sum), pe = push * (invA / sum);
            p.pos.x -= nx * pp; p.pos.z -= nz * pp;
            a.pos.x += nx * pe; a.pos.z += nz * pe;
          }
        }
      }
    }
    // Финальная проверка мира: никто не остаётся внутри камня/дерева или за кольцом.
    if (p && p.alive) this.resolveWorldCollisions(p.pos, p.radius || 0.62);
    if (arr) {
      for (let i = 0; i < arr.length; i++) {
        const e = arr[i];
        if (e && e.alive) this.resolveWorldCollisions(e.pos, e.radius || 0.5);
      }
    }
  },

  applyPlayerPhysics(p, dt) {
    if (!p) return;
    // вертикальная физика героя: прыжки, двойной прыжок и «нырок» с ударной волной.
    const wasAir = (p.yOff || 0) > 0.001;
    p.vy = (p.vy || 0) - 36 * dt;
    p.yOff = (p.yOff || 0) + p.vy * dt;
    if (p.yOff < 0) {
      const impact = -(p.vy || 0);
      if (impact > 4) { this.addShake(0.05); this.burst(p.pos.x, 0.2, p.pos.z, 0xcdbf9a, 4, { speed: 1.8, up: 1.8, size: 0.1, life: 0.28, gravity: 18 }); }
      p.yOff = 0; p.vy = 0;
      // Приземление: сброс прыжков и «нырок» с ударной волной (механика из Go Next!).
      if (wasAir && this.onPlayerLand) this.onPlayerLand(p, impact);
    } else if (p.yOff > 0.001) {
      p.airTime = (p.airTime || 0) + dt;
    }
    // инерция после удара/толчка — с учётом препятствий и подшагов
    if (p.pushVX || p.pushVZ) {
      const pr = p.radius || 0.62;
      this.moveCircle(p.pos, (p.pushVX || 0) * dt, (p.pushVZ || 0) * dt, pr);
      const damp = Math.exp(-dt * 10);
      p.pushVX *= damp; p.pushVZ *= damp;
      if (Math.abs(p.pushVX) < 0.01) p.pushVX = 0;
      if (Math.abs(p.pushVZ) < 0.01) p.pushVZ = 0;
    }
  }
});

const HERO_MODEL_KEY = { bjorn: "barbarian", skyla: "rogue", edda: "mage", don: "knight", zeus: "knight", mor: "rogueHooded" };
const ENEMY_MODEL_KEY = { slime: "skelMinion", skeleton: "skelWarrior", bat: "skelRogue", golem: "skelMage" };
