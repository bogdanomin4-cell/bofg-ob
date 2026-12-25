/* BONKFELL — загрузка KayKit GLB моделей и простая "физика" сущностей. */
"use strict";

// Общий пустой объект опций для горячих вызовов без настроек (не создаём `{}` каждый кадр).
const _noModelOpts = {};

const MODEL_ASSETS = {
  barbarian: "assets/kaykit/Barbarian.glb",
  rogue: "assets/kaykit/Rogue.glb",
  mage: "assets/kaykit/Mage.glb",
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

  resolveEntitySeparations() {
    // Раздвигаем врагов между собой и чуть отталкиваем от игрока, чтобы была «масса».
    const arr = this.enemies;
    const p = this.player;
    for (let i = 0; i < arr.length; i++) {
      const a = arr[i]; if (!a.alive) continue;
      for (let j = i + 1; j < arr.length; j++) {
        const b = arr[j]; if (!b.alive) continue;
        const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
        const minD = (a.radius || 0.5) + (b.radius || 0.5) * 0.55;
        const d2 = dx * dx + dz * dz;
        // Сначала отсекаем несоприкасающиеся пары без sqrt.
        if (d2 >= minD * minD) continue;
        let d = Math.sqrt(d2);
        if (d < 0.0001) d = 0.0001;
        const push = (minD - d) * 0.35;
        const nx = dx / d, nz = dz / d;
        const am = a.isBoss ? 0.05 : 1;
        const bm = b.isBoss ? 0.05 : 1;
        a.pos.x -= nx * push * am; a.pos.z -= nz * push * am;
        b.pos.x += nx * push * bm; b.pos.z += nz * push * bm;
      }
      if (p && p.alive) {
        const dx = a.pos.x - p.pos.x, dz = a.pos.z - p.pos.z;
        const minD = (a.radius || 0.5) + (p.radius || 0.6);
        const d2 = dx * dx + dz * dz;
        if (d2 <= 1e-8 || d2 >= minD * minD) continue;
        const d = Math.sqrt(d2);
        const push = (minD - d);
        const nx = dx / d, nz = dz / d;
        if (!a.isBoss) { a.pos.x += nx * push * 0.65; a.pos.z += nz * push * 0.65; }
        // героя слегка толкаем тоже (ощущение массы)
        p.pos.x -= nx * push * 0.12; p.pos.z -= nz * push * 0.12;
      }
    }
  },

  applyPlayerPhysics(p, dt) {
    if (!p) return;
    // вертикальная физика героя (на случай подбрасывания/приземления)
    p.vy = (p.vy || 0) - 36 * dt;
    p.yOff = (p.yOff || 0) + p.vy * dt;
    if (p.yOff < 0) {
      if ((p.vy || 0) < -4) { this.addShake(0.05); this.burst(p.pos.x, 0.2, p.pos.z, 0xcdbf9a, 4, { speed: 1.8, up: 1.8, size: 0.1, life: 0.28, gravity: 18 }); }
      p.yOff = 0; p.vy = 0;
    }
    // инерция после удара/толчка
    if (p.pushVX || p.pushVZ) {
      p.pos.x += (p.pushVX || 0) * dt;
      p.pos.z += (p.pushVZ || 0) * dt;
      const damp = Math.exp(-dt * 10);
      p.pushVX *= damp; p.pushVZ *= damp;
      if (Math.abs(p.pushVX) < 0.01) p.pushVX = 0;
      if (Math.abs(p.pushVZ) < 0.01) p.pushVZ = 0;
      const rr = Math.hypot(p.pos.x, p.pos.z);
      const maxR = ARENA_RADIUS - 0.8;
      if (rr > maxR) { p.pos.x *= maxR / rr; p.pos.z *= maxR / rr; }
    }
  }
});

const HERO_MODEL_KEY = { bjorn: "barbarian", skyla: "rogue", edda: "mage" };
const ENEMY_MODEL_KEY = { slime: "skelMinion", skeleton: "skelWarrior", bat: "skelRogue", golem: "skelMage" };
