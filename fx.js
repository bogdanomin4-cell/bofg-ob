/* ==========================================================================
   BONKFELL — частицы и визуальные эффекты
   ========================================================================== */
"use strict";

// Жёсткий лимит одновременных визуальных эффектов (кольца, телеграфы, трейлы, молнии).
const MAX_EFFECTS = 48;
// Лимиты спавна за один кадр, чтобы AoE-удар по толпе не создавал лавину частиц и цифр.
const MAX_PARTICLES_PER_FRAME = 72;
const MAX_TEXTS_PER_FRAME = 6;
// Общий пустой объект опций: не создаём `{}` на каждый вызов эффекта без настроек.
const _fxNoOpts = {};

/* ------------------------- Кэш и пулы ресурсов эффектов ------------------------- */
// Геометрии и материалы создаются один раз и переиспользуются между эффектами,
// меняются только position / scale / rotation / opacity / color.
const FX_CACHE = {
  inited: false,
  trailWideGeo: null,
  trailCoreGeo: null,
  matPools: Object.create(null),
  particleMats: Object.create(null),
  particlePool: [],
  particleStatePool: [],
  trailPool: [],
  lightningPool: [],
  scratch: null
};

function fxInit() {
  if (FX_CACHE.inited) return;
  FX_CACHE.inited = true;
  FX_CACHE.trailWideGeo = new THREE.RingGeometry(0.52, 1.0, 22, 1, 0.24, 1.62);
  FX_CACHE.trailCoreGeo = new THREE.RingGeometry(0.8, 0.98, 22, 1, 0.52, 1.18);

  const V = () => new THREE.Vector3();
  const pts = [];
  for (let i = 0; i < 10; i++) pts.push(V());
  FX_CACHE.scratch = {
    up: new THREE.Vector3(0, 1, 0),
    dir: V(), ref: V(), u: V(), v: V(), mid: V(), segDir: V(),
    q: new THREE.Quaternion(),
    skyA: V(), skyB: V(), from: V(), to: V(), arcA: V(), arcB: V(),
    pts,
    boltTop: V(), boltA: V(), boltB: V(), boltDir: V(),
    zero: new THREE.Vector3(0, 0, 0)
  };
}

function acquireFxMat(key, color, opacity) {
  const pool = FX_CACHE.matPools[key] || (FX_CACHE.matPools[key] = []);
  let mat = pool.pop();
  if (!mat) {
    if (key === "bolt" || key === "boltCore") {
      mat = new THREE.MeshBasicMaterial({ transparent: true });
    } else {
      // Универсальный плоский материал для колец, телеграфов и подпалин.
      mat = new THREE.MeshBasicMaterial({
        transparent: true, side: THREE.DoubleSide, depthWrite: false
      });
    }
    mat.userData.fxPool = true;
  }
  mat.color.setHex(color);
  mat.opacity = opacity;
  return mat;
}

function releaseFxMat(key, mat) {
  if (!mat) return;
  const pool = FX_CACHE.matPools[key] || (FX_CACHE.matPools[key] = []);
  if (pool.length < 64) pool.push(mat);
  else if (mat.dispose) mat.dispose();
}

function acquireParticleMesh(game, mat) {
  let mesh = FX_CACHE.particlePool.pop();
  if (!mesh) mesh = new THREE.Mesh(Assets.geo.box, mat);
  else mesh.material = mat;
  mesh.visible = true;
  return mesh;
}

function releaseParticleMesh(game, mesh) {
  if (!mesh) return;
  if (game && game.scene) game.scene.remove(mesh);
  mesh.visible = false;
  if (FX_CACHE.particlePool.length < 300) FX_CACHE.particlePool.push(mesh);
}

function acquireParticleState() {
  let st = FX_CACHE.particleStatePool.pop();
  if (!st) {
    st = { mesh: null, vx: 0, vy: 0, vz: 0, size: 0, life: 0, maxLife: 0, gravity: 0, rx: 0, ry: 0, rz: 0 };
  }
  return st;
}

function releaseParticleState(st) {
  if (!st) return;
  st.mesh = null;
  if (FX_CACHE.particleStatePool.length < MAX_PARTICLES) FX_CACHE.particleStatePool.push(st);
}

/* ------------------------- Пулы трейлов и молний ------------------------- */
function acquireTrailBundle() {
  fxInit();
  let b = FX_CACHE.trailPool.pop();
  if (b) return b;
  const group = new THREE.Group();
  const mk = (geo, color, opacity) => {
    const mat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity, side: THREE.DoubleSide,
      depthWrite: false, blending: THREE.AdditiveBlending
    });
    mat.userData.fxPool = true;
    const m = new THREE.Mesh(geo, mat);
    m.rotation.y = -Math.PI / 2;
    group.add(m);
    return m;
  };
  const wide = mk(FX_CACHE.trailWideGeo, 0xffa62e, 0.3);
  const core = mk(FX_CACHE.trailCoreGeo, 0xffe7a0, 0.42);
  return { group, wide, core, wideMat: wide.material, coreMat: core.material };
}

function releaseTrailBundle(b) {
  if (!b) return;
  if (!b.group.parent) b.group.visible = false;
  if (FX_CACHE.trailPool.length < 6) {
    FX_CACHE.trailPool.push(b);
  } else {
    if (b.wideMat.dispose) b.wideMat.dispose();
    if (b.coreMat.dispose) b.coreMat.dispose();
  }
}

function acquireLightningBundle() {
  fxInit();
  let b = FX_CACHE.lightningPool.pop();
  if (b) return b;
  const group = new THREE.Group();
  const mk = (color, opacity, base) => {
    const mat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity, fog: false,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
    });
    mat.userData.fxPool = true;
    return { mat, base };
  };
  const mats = {
    glow: mk(0x7fdcff, 0.34, 0.34),
    halo: mk(0x7fdcff, 0.85, 0.85),
    core: mk(0xffffff, 1, 1),
    flash: mk(0xe6fbff, 0.95, 0.95)
  };
  const flash = new THREE.Mesh(Assets.geo.sphere, mats.flash.mat);
  flash.renderOrder = 5;
  group.add(flash);
  // Готовые наборы слоёв лучей: переиспользуются на каждый разряд без аллокаций массивов.
  const layers = {
    sky: [
      { mat: mats.glow.mat, w: 0.8 }, { mat: mats.halo.mat, w: 0.34 }, { mat: mats.core.mat, w: 0.13 }
    ],
    branch: [
      { mat: mats.halo.mat, w: 0.2 }, { mat: mats.core.mat, w: 0.085 }
    ],
    arc: [
      { mat: mats.glow.mat, w: 0.42 }, { mat: mats.halo.mat, w: 0.22 }, { mat: mats.core.mat, w: 0.1 }
    ]
  };
  return { group, mats, flash, segs: [], used: 0, color: 0, layers };
}

function releaseLightningBundle(b) {
  if (!b) return;
  b.group.visible = false;
  for (const s of b.segs) s.visible = false;
  b.flash.visible = false;
  if (FX_CACHE.lightningPool.length < 12) {
    FX_CACHE.lightningPool.push(b);
  } else {
    for (const k of ["glow", "halo", "core", "flash"]) {
      const m = b.mats[k].mat;
      if (m && m.dispose) m.dispose();
    }
  }
}

Object.assign(Game.prototype, {
  particleMat(color) {
    let mat = FX_CACHE.particleMats[color];
    if (!mat) mat = FX_CACHE.particleMats[color] = new THREE.MeshBasicMaterial({ color });
    return mat;
  },

  spawnParticle(x, y, z, vx, vy, vz, color, size, life, gravity = 16) {
    if (!this.scene) return;
    if (this.settings && this.settings.particles === false) return;
    if (this._frameParticleBudget !== undefined) {
      if (this._frameParticleBudget <= 0) return;
      this._frameParticleBudget--;
    }
    if (this.particles.length >= MAX_PARTICLES) {
      const old = this.particles.shift();
      if (old) { releaseParticleMesh(this, old.mesh); releaseParticleState(old); }
    }
    const mesh = acquireParticleMesh(this, this.particleMat(color));
    mesh.scale.setScalar(size);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3));
    this.scene.add(mesh);
    const st = acquireParticleState();
    st.mesh = mesh; st.vx = vx; st.vy = vy; st.vz = vz;
    st.size = size; st.life = life; st.maxLife = life; st.gravity = gravity;
    st.rx = rand(-9, 9); st.ry = rand(-9, 9); st.rz = rand(-9, 9);
    this.particles.push(st);
  },

  burst(x, y, z, color, count = 8, opts = _fxNoOpts) {
    if (this.settings && this.settings.particles === false) return;
    if (this._frameParticleBudget !== undefined && this._frameParticleBudget <= 0) return;
    const speed = opts.speed ?? 6;
    const up = opts.up ?? 5;
    const size = opts.size ?? 0.16;
    const life = opts.life ?? 0.5;
    for (let i = 0; i < count; i++) {
      if (this._frameParticleBudget !== undefined && this._frameParticleBudget <= 0) break;
      const a = rand(0, TAU);
      const sp = speed * rand(0.35, 1);
      this.spawnParticle(
        x + rand(-0.2, 0.2), y + rand(-0.1, 0.25), z + rand(-0.2, 0.2),
        Math.cos(a) * sp, up * rand(0.4, 1.1), Math.sin(a) * sp,
        color, size * rand(0.7, 1.35), life * rand(0.7, 1.2), opts.gravity ?? 16
      );
    }
  },

  updateParticles(dt) {
    const arr = this.particles;
    for (let i = arr.length - 1; i >= 0; i--) {
      const p = arr[i];
      p.life -= dt;
      if (p.life <= 0) {
        releaseParticleMesh(this, p.mesh);
        releaseParticleState(p);
        arr.splice(i, 1);
        continue;
      }
      p.vy -= p.gravity * dt;
      const m = p.mesh;
      m.position.x += p.vx * dt;
      m.position.y += p.vy * dt;
      m.position.z += p.vz * dt;
      if (m.position.y < 0.07) {
        m.position.y = 0.07;
        p.vy = Math.abs(p.vy) * 0.32;
        p.vx *= 0.62;
        p.vz *= 0.62;
      }
      m.rotation.x += p.rx * dt;
      m.rotation.y += p.ry * dt;
      m.rotation.z += p.rz * dt;
      const k = clamp(p.life / p.maxLife, 0, 1);
      m.scale.setScalar(p.size * (0.35 + 0.65 * k));
    }
  },

  /* ------------------------------ Эффекты ------------------------------ */
  addEffect(mesh, life, update, opts = _fxNoOpts) {
    if (!this.scene) return null;
    // Если эффектов уже слишком много — убираем самые старые, не копим визуальный мусор.
    while (this.effects.length >= MAX_EFFECTS) {
      const old = this.effects.shift();
      this.removeEffect(old);
    }
    this.scene.add(mesh);
    const fx = {
      mesh, life, maxLife: life, update,
      ownMat: opts.ownMat !== false, ownGeo: !!opts.ownGeo,
      onRemove: opts.onRemove || null
    };
    this.effects.push(fx);
    return fx;
  },

  removeEffect(fx) {
    if (!fx) return;
    const mesh = fx.mesh;
    if (mesh) {
      this.scene.remove(mesh);
      if (mesh.parent) mesh.parent.remove(mesh);
      // Пуловые эффекты не владеют материалами/геометрией — не тратим кадр на обход и Set.
      if (fx.ownMat || fx.ownGeo) {
        const mats = new Set();
        const geos = new Set();
        mesh.traverse((n) => {
          if (!n) return;
          const m = n.material;
          if (Array.isArray(m)) { for (const mm of m) if (mm) mats.add(mm); }
          else if (m) mats.add(m);
          if (n.geometry) geos.add(n.geometry);
        });
        if (fx.ownMat) for (const mat of mats) { if (mat.dispose) mat.dispose(); }
        if (fx.ownGeo) for (const geo of geos) { if (geo.dispose) geo.dispose(); }
      }
    }
    // Пуловые ресурсы возвращаются в пул, уникальные — освобождаются здесь.
    if (typeof fx.onRemove === "function") {
      try { fx.onRemove(mesh); } catch (e) { /* ignore */ }
    }
  },

  updateEffects(dt) {
    const arr = this.effects;
    for (let i = arr.length - 1; i >= 0; i--) {
      const fx = arr[i];
      fx.life -= dt;
      const k = clamp(1 - fx.life / fx.maxLife, 0, 1);
      if (fx.update) fx.update(fx, k, dt);
      if (fx.life <= 0) {
        this.removeEffect(fx);
        arr.splice(i, 1);
      }
    }
  },

  /** Расходящееся кольцо на земле. */
  ringEffect(x, z, color, radius, life = 0.36, opts = _fxNoOpts) {
    fxInit();
    const baseOpacity = opts.opacity ?? 0.9;
    const mat = acquireFxMat("flat", color, baseOpacity);
    const mesh = new THREE.Mesh(Assets.geo.ring, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, opts.y ?? 0.09, z);
    const from = opts.from ?? 0.25;
    mesh.scale.setScalar(radius * from);
    mesh.renderOrder = 2;
    this.addEffect(mesh, life, (fx, k) => {
      const e = 1 - Math.pow(1 - k, 2.4);
      fx.mesh.scale.setScalar(radius * lerp(from, 1, e));
      fx.mesh.material.opacity = baseOpacity * (1 - k) * (1 - k * 0.3);
    }, { ownMat: false, onRemove: () => releaseFxMat("flat", mat) });
  },

  /** Заполненный круг (телеграф удара босса). */
  telegraphEffect(x, z, color, radius, life) {
    fxInit();
    const mat = acquireFxMat("flat", color, 0.3);
    const mesh = new THREE.Mesh(Assets.geo.circle, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.07, z);
    mesh.scale.setScalar(radius);
    mesh.renderOrder = 1;
    this.addEffect(mesh, life, (fx, k) => {
      fx.mesh.material.opacity = 0.18 + 0.34 * k;
      fx.mesh.scale.setScalar(radius * lerp(0.55, 1, Math.min(1, k * 1.6)));
    }, { ownMat: false, onRemove: () => releaseFxMat("flat", mat) });
    const ringMat = acquireFxMat("flat", 0xffe0e4, 0.85);
    const ring = new THREE.Mesh(Assets.geo.ring, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.1, z);
    ring.scale.setScalar(radius);
    this.addEffect(ring, life, (fx, k) => {
      fx.mesh.material.opacity = 0.85 * (1 - k * 0.5);
      fx.mesh.rotation.z += 0.02;
    }, { ownMat: false, onRemove: () => releaseFxMat("flat", ringMat) });
  },

  /** Ломаная молния с неба в точку (x, z). */
  boltEffect(x, z, color = 0x9ad7ff, life = 0.24) {
    fxInit();
    const S = FX_CACHE.scratch;
    const group = new THREE.Group();
    const mat = acquireFxMat("bolt", color, 0.95);
    const coreMat = acquireFxMat("boltCore", 0xffffff, 0.85);
    const segs = 7;
    const top = S.boltTop.set(x + rand(-3.2, 3.2), 13, z + rand(-3.2, 3.2));
    const pts = S.pts;
    S.boltB.set(x, 0.25, z);
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const jitter = (1 - t) * 1.5;
      pts[i].set(
        lerp(top.x, x, t) + rand(-jitter, jitter),
        lerp(top.y, 0.25, t),
        lerp(top.z, z, t) + rand(-jitter, jitter)
      );
    }
    for (let i = 0; i < segs; i++) {
      const a = pts[i], b = pts[i + 1];
      const dir = S.boltDir.subVectors(b, a);
      const len = dir.length();
      if (len < 0.001) continue;
      const seg = new THREE.Mesh(Assets.geo.box, mat);
      seg.scale.set(i === segs - 1 ? 0.2 : 0.13, len, i === segs - 1 ? 0.2 : 0.13);
      seg.position.copy(a).addScaledVector(dir, 0.5);
      seg.quaternion.setFromUnitVectors(S.up, dir.normalize());
      group.add(seg);
    }
    const core = new THREE.Mesh(Assets.geo.sphere, coreMat);
    core.scale.setScalar(0.42);
    core.position.set(x, 0.5, z);
    group.add(core);
    this.addEffect(group, life, (fx, k) => {
      const fade = 1 - k;
      fx.mesh.children.forEach((c) => { c.material.opacity = (c === core ? 0.85 : 0.95) * fade; });
      fx.mesh.visible = k < 0.7 || Math.floor(k * 30) % 2 === 0;
    }, {
      ownMat: false,
      onRemove: () => {
        releaseFxMat("bolt", mat);
        releaseFxMat("boltCore", coreMat);
      }
    });
  },

  /** Яркий разряд «Искры богов»: ломаный луч с неба и дуга от источника к цели,
      светящаяся сердцевина и вспышка в точке удара. Держится 0.15–0.25 с. */
  lightningStrike(x1, z1, x2, z2, opts = _fxNoOpts) {
    if (!this.scene) return null;
    fxInit();
    const S = FX_CACHE.scratch;
    const life = clamp(opts.life ?? 0.22, 0.15, 0.25);
    const color = opts.color ?? 0x7fdcff;

    const b = acquireLightningBundle();
    b.group.visible = true;
    b.used = 0;
    b.mats.glow.mat.color.setHex(color); b.mats.glow.mat.opacity = b.mats.glow.base;
    b.mats.halo.mat.color.setHex(color); b.mats.halo.mat.opacity = b.mats.halo.base;
    b.mats.core.mat.color.setHex(0xffffff); b.mats.core.mat.opacity = b.mats.core.base;
    b.mats.flash.mat.color.setHex(0xe6fbff); b.mats.flash.mat.opacity = b.mats.flash.base;
    b.flash.visible = true;
    b.flash.position.set(x2, 0.95, z2);
    b.flash.scale.setScalar(0.8);

    const geoBox = Assets.geo.box;
    const up = S.up;

    // Ломаная «балка» из коробок: широкое аддитивное свечение + тонкая яркая сердцевина.
    const addBeam = (a, bpt, segs, jitter, layers) => {
      S.dir.subVectors(bpt, a);
      const len = S.dir.length();
      if (len < 0.001) return;
      if (Math.abs(S.dir.y / len) > 0.92) S.ref.set(1, 0, 0);
      else S.ref.copy(up);
      S.u.crossVectors(S.dir, S.ref).normalize();
      S.v.crossVectors(S.dir, S.u).normalize();
      const pts = S.pts;
      pts[0].copy(a);
      for (let i = 1; i < segs; i++) {
        const t = i / segs;
        const f = jitter * Math.sin(t * Math.PI);
        pts[i].lerpVectors(a, bpt, t)
          .addScaledVector(S.u, rand(-f, f))
          .addScaledVector(S.v, rand(-f, f));
      }
      pts[segs].copy(bpt);
      for (let i = 0; i < segs; i++) {
        S.segDir.subVectors(pts[i + 1], pts[i]);
        const segLen = S.segDir.length();
        if (segLen < 0.001) continue;
        S.segDir.multiplyScalar(1 / segLen);
        S.mid.addVectors(pts[i], pts[i + 1]).multiplyScalar(0.5);
        S.q.setFromUnitVectors(up, S.segDir);
        for (const layer of layers) {
          let seg;
          if (b.used < b.segs.length) {
            seg = b.segs[b.used];
          } else {
            seg = new THREE.Mesh(geoBox, layer.mat);
            seg.renderOrder = 4;
            seg.frustumCulled = false;
            b.segs.push(seg);
            b.group.add(seg);
          }
          b.used++;
          seg.material = layer.mat;
          seg.visible = true;
          seg.position.copy(S.mid);
          seg.quaternion.copy(S.q);
          seg.scale.set(layer.w, segLen + layer.w * 0.6, layer.w);
        }
      }
    };

    // 1) Основной разряд с неба в цель.
    S.skyA.set(x2 + rand(-2.4, 2.4), 13.5, z2 + rand(-2.4, 2.4));
    S.skyB.set(x2, 0.7, z2);
    addBeam(S.skyA, S.skyB, 8, 1.15, b.layers.sky);
    // Пара коротких ответвлений для «живой» формы молнии.
    for (let i = 0; i < 2; i++) {
      const t = rand(0.42, 0.72);
      S.from.lerpVectors(S.skyA, S.skyB, t);
      S.to.set(
        S.from.x + rand(-2.6, 2.6),
        Math.max(0.35, S.from.y - rand(1.8, 3.4)),
        S.from.z + rand(-2.4, 2.4)
      );
      addBeam(S.from, S.to, 3, 0.55, b.layers.branch);
    }

    // 2) Дуга от игрока (или предыдущей цели цепочки) к цели.
    const dxc = x2 - x1, dzc = z2 - z1;
    const distC = Math.hypot(dxc, dzc);
    if (distC > 0.4) {
      S.arcA.set(x1, 1.45, z1);
      S.arcB.set(x2, 0.95, z2);
      addBeam(S.arcA, S.arcB, clamp(Math.round(distC / 2), 3, 6), 0.5, b.layers.arc);
    }

    // Прячем неиспользованные сегменты из прошлого запуска.
    for (let i = b.used; i < b.segs.length; i++) b.segs[i].visible = false;
    // Возвращаем вспышку поверх сегментов, чтобы renderOrder не зависел от порядка добавления.
    b.flash.visible = true;

    return this.addEffect(b.group, life, (fx, k) => {
      const fade = Math.pow(1 - k, 1.35);
      // Короткое мерцание в начале, затем плавное угасание.
      const flicker = k < 0.28 ? 1 : (Math.floor(k * 38) % 2 === 0 ? 0.55 : 1);
      const mul = fade * flicker;
      b.mats.glow.mat.opacity = Math.min(1, b.mats.glow.base * mul);
      b.mats.halo.mat.opacity = Math.min(1, b.mats.halo.base * mul);
      b.mats.core.mat.opacity = Math.min(1, b.mats.core.base * mul);
      b.mats.flash.mat.opacity = Math.min(1, b.mats.flash.base * mul);
      const pop = 1 - Math.pow(1 - k, 2.2);
      b.flash.scale.setScalar(lerp(0.8, 1.85, pop));
    }, { ownMat: false, onRemove: () => releaseLightningBundle(b) });
  },

  /** Вспышка-взрыв (без света, чтобы не просаживать FPS). */
  explosionEffect(x, z, radius, color = 0xff8a3d) {
    this.ringEffect(x, z, color, radius, 0.32, { opacity: 0.95, from: 0.2 });
    this.ringEffect(x, z, 0xfff0a0, radius * 0.62, 0.22, { opacity: 0.85, from: 0.15, y: 0.12 });
    this.burst(x, 0.8, z, color, 14, { speed: radius * 1.6, up: 7, size: 0.22, life: 0.5 });
    this.burst(x, 0.9, z, 0xfff0a0, 7, { speed: radius * 1.1, up: 8, size: 0.16, life: 0.4 });
  },

  /** Золотой след от замаха молота: вертикальная дуга в плоскости удара. */
  hammerTrailEffect(p, ang, range) {
    fxInit();
    const outer = clamp(range * 0.9, 2.2, 3.5);
    const b = acquireTrailBundle();
    const group = b.group;
    group.position.set(p.pos.x, 0.5, p.pos.z);
    group.rotation.y = ang;
    group.userData.ang = ang;
    group.scale.setScalar(outer * 0.88);
    group.visible = true;
    b.wideMat.opacity = 0.3;
    b.coreMat.opacity = 0.42;
    this.addEffect(group, 0.24, (fx, k) => {
      const e = 1 - Math.pow(1 - k, 2);
      fx.mesh.scale.setScalar(outer * lerp(0.88, 1.06, e));
      fx.mesh.rotation.y = fx.mesh.userData.ang + lerp(0.26, -0.14, e);
      b.wideMat.opacity = 0.3 * (1 - k);
      b.coreMat.opacity = 0.42 * (1 - k) * (1 - k * 0.8);
    }, { ownMat: false, onRemove: () => releaseTrailBundle(b) });
  },

  /** Тёмный след на земле в месте удара — быстро тает. */
  scorchEffect(x, z, radius, life = 0.85) {
    fxInit();
    const mat = acquireFxMat("flat", 0x231810, 0.4);
    const mesh = new THREE.Mesh(Assets.geo.circle, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.055, z);
    mesh.scale.setScalar(radius * 0.8);
    mesh.renderOrder = 1;
    this.addEffect(mesh, life, (fx, k) => {
      const e = 1 - Math.pow(1 - k, 3);
      fx.mesh.scale.setScalar(radius * (0.5 + 0.5 * e));
      fx.mesh.material.opacity = 0.4 * (1 - k);
    }, { ownMat: false, onRemove: () => releaseFxMat("flat", mat) });
  },

  /** Отдача/тряска камеры. */
  addShake(amount) {
    if (this.settings && this.settings.shake === false) return;
    this.shake = Math.min(2.2, Math.max(this.shake, 0) + amount);
  },

  /** Ограничитель частоты звуков: одинаковый удар не чаще раза в 50 мс,
      чтобы AoE по толпе не запускал десятки осцилляторов в одном кадре. */
  sfx(name, gap = 0.05) {
    this._sfxAt = this._sfxAt || {};
    const now = performance.now();
    const gapMs = Math.max(0.05, gap) * 1000;
    if (now - (this._sfxAt[name] || 0) < gapMs) return;
    this._sfxAt[name] = now;
    if (SFX[name]) SFX[name]();
  }
});
