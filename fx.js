/* ==========================================================================
   BONKFELL — частицы и визуальные эффекты
   ========================================================================== */
"use strict";

Object.assign(Game.prototype, {
  particleMat(color) {
    this._pmats = this._pmats || {};
    if (!this._pmats[color]) this._pmats[color] = new THREE.MeshBasicMaterial({ color });
    return this._pmats[color];
  },

  spawnParticle(x, y, z, vx, vy, vz, color, size, life, gravity = 16) {
    if (!this.scene) return;
    if (this.settings && this.settings.particles === false) return;
    if (this.particles.length >= MAX_PARTICLES) {
      const old = this.particles.shift();
      if (old) this.scene.remove(old.mesh);
    }
    const mesh = new THREE.Mesh(Assets.geo.box, this.particleMat(color));
    mesh.scale.setScalar(size);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3));
    this.scene.add(mesh);
    this.particles.push({
      mesh, vx, vy, vz, size, life, maxLife: life, gravity,
      rx: rand(-9, 9), ry: rand(-9, 9), rz: rand(-9, 9)
    });
  },

  burst(x, y, z, color, count = 8, opts = {}) {
    if (this.settings && this.settings.particles === false) return;
    const speed = opts.speed ?? 6;
    const up = opts.up ?? 5;
    const size = opts.size ?? 0.16;
    const life = opts.life ?? 0.5;
    for (let i = 0; i < count; i++) {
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
        this.scene.remove(p.mesh);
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
  addEffect(mesh, life, update, opts = {}) {
    if (!this.scene) return null;
    this.scene.add(mesh);
    const fx = { mesh, life, maxLife: life, update, ownMat: opts.ownMat !== false, ownGeo: !!opts.ownGeo };
    this.effects.push(fx);
    return fx;
  },

  removeEffect(fx) {
    if (!fx) return;
    this.scene.remove(fx.mesh);
    if (fx.ownMat) {
      fx.mesh.traverse((n) => { if (n.isMesh && n.material && n.material.dispose) n.material.dispose(); });
    }
    if (fx.ownGeo) {
      fx.mesh.traverse((n) => { if (n.isMesh && n.geometry && n.geometry.dispose) n.geometry.dispose(); });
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
  ringEffect(x, z, color, radius, life = 0.36, opts = {}) {
    const baseOpacity = opts.opacity ?? 0.9;
    const mat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: baseOpacity, side: THREE.DoubleSide, depthWrite: false
    });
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
    });
  },

  /** Заполненный круг (телеграф удара босса). */
  telegraphEffect(x, z, color, radius, life) {
    const mat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false
    });
    const mesh = new THREE.Mesh(Assets.geo.circle, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.07, z);
    mesh.scale.setScalar(radius);
    mesh.renderOrder = 1;
    this.addEffect(mesh, life, (fx, k) => {
      fx.mesh.material.opacity = 0.18 + 0.34 * k;
      fx.mesh.scale.setScalar(radius * lerp(0.55, 1, Math.min(1, k * 1.6)));
    });
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffe0e4, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false
    });
    const ring = new THREE.Mesh(Assets.geo.ring, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.1, z);
    ring.scale.setScalar(radius);
    this.addEffect(ring, life, (fx, k) => {
      fx.mesh.material.opacity = 0.85 * (1 - k * 0.5);
      fx.mesh.rotation.z += 0.02;
    });
  },

  /** Ломаная молния с неба в точку (x, z). */
  boltEffect(x, z, color = 0x9ad7ff, life = 0.24) {
    const group = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95 });
    const segs = 7;
    const pts = [];
    const top = new THREE.Vector3(x + rand(-3.2, 3.2), 13, z + rand(-3.2, 3.2));
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const jitter = (1 - t) * 1.5;
      pts.push(new THREE.Vector3(
        lerp(top.x, x, t) + rand(-jitter, jitter),
        lerp(top.y, 0.25, t),
        lerp(top.z, z, t) + rand(-jitter, jitter)
      ));
    }
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < segs; i++) {
      const a = pts[i], b = pts[i + 1];
      const dir = new THREE.Vector3().subVectors(b, a);
      const len = dir.length();
      if (len < 0.001) continue;
      const seg = new THREE.Mesh(Assets.geo.box, mat);
      seg.scale.set(i === segs - 1 ? 0.2 : 0.13, len, i === segs - 1 ? 0.2 : 0.13);
      seg.position.copy(a).addScaledVector(dir, 0.5);
      seg.quaternion.setFromUnitVectors(up, dir.normalize());
      group.add(seg);
    }
    const core = new THREE.Mesh(Assets.geo.sphere, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }));
    core.scale.setScalar(0.42);
    core.position.set(x, 0.5, z);
    group.add(core);
    this.addEffect(group, life, (fx, k) => {
      const fade = 1 - k;
      fx.mesh.children.forEach((c) => { c.material.opacity = (c === core ? 0.85 : 0.95) * fade; });
      fx.mesh.visible = k < 0.7 || Math.floor(k * 30) % 2 === 0;
    }, { ownMat: true });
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
    const outer = clamp(range * 0.9, 2.2, 3.5);
    const group = new THREE.Group();
    group.position.set(p.pos.x, 0.5, p.pos.z);
    group.rotation.y = ang;
    group.userData.ang = ang;
    const mk = (inner, out, color, opacity, start, len) => {
      const geo = new THREE.RingGeometry(inner, out, 22, 1, start, len);
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
      const m = new THREE.Mesh(geo, mat);
      m.rotation.y = -Math.PI / 2;
      return m;
    };
    // Локальный угол 0 → вперёд (+Z), π/2 → вверх (+Y), >π/2 → назад-вверх.
    // Узкий серп от замаха над головой до земли перед героем.
    const wide = mk(outer * 0.52, outer, 0xffa62e, 0.3, 0.24, 1.62);
    const core = mk(outer * 0.8, outer * 0.98, 0xffe7a0, 0.42, 0.52, 1.18);
    group.add(wide, core);
    this.addEffect(group, 0.24, (fx, k) => {
      const e = 1 - Math.pow(1 - k, 2);
      fx.mesh.scale.setScalar(lerp(0.88, 1.06, e));
      fx.mesh.rotation.y = fx.mesh.userData.ang + lerp(0.26, -0.14, e);
      fx.mesh.children[0].material.opacity = 0.3 * (1 - k);
      fx.mesh.children[1].material.opacity = 0.42 * (1 - k) * (1 - k * 0.8);
    }, { ownMat: true, ownGeo: true });
  },

  /** Тёмный след на земле в месте удара — быстро тает. */
  scorchEffect(x, z, radius, life = 0.85) {
    const mat = new THREE.MeshBasicMaterial({ color: 0x231810, transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false });
    const mesh = new THREE.Mesh(Assets.geo.circle, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.055, z);
    mesh.scale.setScalar(radius * 0.8);
    mesh.renderOrder = 1;
    this.addEffect(mesh, life, (fx, k) => {
      const e = 1 - Math.pow(1 - k, 3);
      fx.mesh.scale.setScalar(radius * (0.5 + 0.5 * e));
      fx.mesh.material.opacity = 0.4 * (1 - k);
    });
  },

  /** Отдача/тряска камеры. */
  addShake(amount) {
    if (this.settings && this.settings.shake === false) return;
    this.shake = Math.min(2.2, Math.max(this.shake, 0) + amount);
  },

  /** Ограничитель частоты звуков, чтобы толпа врагов не превращалась в кашу. */
  sfx(name, gap = 0.045) {
    this._sfxAt = this._sfxAt || {};
    const now = performance.now();
    if (now - (this._sfxAt[name] || 0) < gap * 1000) return;
    this._sfxAt[name] = now;
    if (SFX[name]) SFX[name]();
  }
});
