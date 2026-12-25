/* ==========================================================================
   BONKFELL — ядро игры: сцена, герой, меню, кузница, интерфейс
   ========================================================================== */
"use strict";

// Фиксированный пул DOM-элементов для всплывающих цифр урона и «БОНК»:
// создаётся один раз при старте, в бою только переиспользуется по кругу.
const FLOAT_POOL_SIZE = 28;
const FLOAT_LIFETIME = 0.86;
const FLOAT_CLASS = {
  dmg: "", crit: " is-crit", hurt: " is-hurt", heal: " is-heal", xp: " is-xp",
  big: " is-big", coin: " is-coin", magnet: " is-magnet"
};

class Game {
  constructor() {
    this.canvas = $("game-canvas");
    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.clock = new THREE.Clock();
    this.keys = {};
    this.state = "menu";
    this.player = null;
    this.enemies = [];
    this.pickups = [];
    this.particles = [];
    this.projectiles = [];
    this.effects = [];
    this.orbitGroup = null;
    this.orbitBlades = [];
    this.floatCount = 0;
    this._floatEls = [];
    this._floatNodes = null;
    this._floatNext = 0;
    this._floatLayer = null;
    this._xpMergeCd = 0;
    this.enemySeq = 1;
    this.time = 0;
    this.score = 0;
    this.kills = 0;
    this.wave = 1;
    this.runCoins = 0;
    this.xpNeeded = typeof xpForLevel === "function" ? xpForLevel(1) : 6;
    this.waveTimer = WAVE_TIME;
    this.spawnTimer = 1;
    this.chestTimer = 24;
    this.bossTimer = BOSS_TIMES[0];
    this.nextBossIndex = 0;
    this.bossCount = 0;
    this.activeBoss = null;
    this.pendingLevelUps = 0;
    this.upgradeChoices = [];
    this.upgradeSource = "level";
    this.pendingVictory = false;
    this.isEndless = false;
    this.won = false;
    this.arenaRadius = ARENA_RADIUS;
    this.menuCamAngle = 0.7;
    this.audioUnlocked = false;
    this.shake = 0;
    this.buildKey = "";
    this.sharedMats = new Set();
    this.touchMove = { x: 0, y: 0 };
    this.stickActive = false;
    this.hitStop = 0;
    this.settingsReturn = null;

    this.meta = this.loadMeta();
    this.best = this.loadBest();
    this.settings = this.loadSettings();
    try {
      const savedHero = localStorage.getItem("bonkfell_hero");
      this.selectedHero = HEROES[savedHero] ? savedHero : "bjorn";
      SFX.muted = localStorage.getItem("bonkfell_muted") === "1";
    } catch { this.selectedHero = "bjorn"; }
  }

  /* ------------------------------ Хранилище ------------------------------ */
  loadMeta() {
    try {
      const raw = JSON.parse(localStorage.getItem("bonkfell_meta_v2") || "null");
      if (raw && typeof raw.coins === "number") {
        raw.levels = raw.levels || {};
        raw.coins = Math.max(0, Math.floor(raw.coins));
        return raw;
      }
    } catch { /* ignore */ }
    return { coins: 0, levels: {} };
  }
  saveMeta() {
    try { localStorage.setItem("bonkfell_meta_v2", JSON.stringify(this.meta)); } catch { /* ignore */ }
  }
  metaLvl(id) { return this.meta.levels[id] || 0; }
  loadBest() {
    try {
      const rec = JSON.parse(localStorage.getItem("bonkfell_best") || "null");
      if (rec && typeof rec.score === "number") return rec;
    } catch { /* ignore */ }
    return null;
  }
  saveBest() {
    const rec = { score: this.score, kills: this.kills, level: this.player?.level || 1, time: this.time, won: !!this.won };
    if (!this.best || rec.score > this.best.score) {
      this.best = rec;
      try { localStorage.setItem("bonkfell_best", JSON.stringify(rec)); } catch { /* ignore */ }
      return true;
    }
    return false;
  }

  /* ------------------------------ Запуск ------------------------------ */
  init() {
    try {
      Assets.init();
      this.sharedMats = new Set(Object.values(Assets.mat));
      this.createRenderer();
      this.createScene();
      this.applySettings();
      this.buildWorld();
      this.initFloatPool();
      this.bindInput();
      this.renderHeroPicks();
      this.resetRun(true);
      this.setState("menu");
      this.updateMenuBest();
      this.updateHeroUI();
      this.updateHUD(true);
      if (SFX.muted) $("btn-sound")?.classList.add("is-muted");
      window.__bonkfellReady = true;
      clearTimeout(window.__bonkfellBootTimer);
      $("loading")?.classList.add("is-hidden");
      // Загружаем KayKit-модели (асинхронно). После загрузки пересобираем меню.
      if (this.loadModels) {
        this.loadModels().then(() => {
          if (this.state === "menu" && this.modelsReady) {
            this.resetRun(true);
            this.updateHeroUI();
          }
        });
      }
      requestAnimationFrame(this.loop);
    } catch (err) {
      console.error(err);
      const load = $("loading");
      if (load) load.classList.add("is-error");
      const sub = $("loading-sub");
      if (sub) sub.textContent = "Не удалось запустить 3D-сцену. Проверь, что браузер поддерживает WebGL и рядом лежит three.min.js.";
    }
  }

  createRenderer() {
    const renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(window.innerWidth, window.innerHeight);
    // Для слабых ПК: без динамических теней, только круглые blob-тени.
    renderer.shadowMap.enabled = false;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.setClearColor(0x7db2d8, 1);
    this.renderer = renderer;
  }

  createScene() {
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0xa6d0e6, 0.0085);
    this.camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 280);
    this.camera.position.set(0, 24, 24);
    this.camera.lookAt(0, 0, 0);

    this.hemi = new THREE.HemisphereLight(0xd9f4ff, 0x5a6a3a, 1.02);
    this.scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight(0xfff1cf, 1.75);
    this.sun.position.set(18, 28, 14);
    this.sun.castShadow = false;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);

    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(150, 24, 16),
      new THREE.MeshBasicMaterial({ map: skyTex(), side: THREE.BackSide, fog: false })
    );
    this.scene.add(sky);

    const sunDisc = new THREE.Mesh(new THREE.SphereGeometry(8, 16, 12), new THREE.MeshBasicMaterial({ color: 0xfff4cf, fog: false }));
    sunDisc.position.set(62, 58, -82);
    this.scene.add(sunDisc);
  }

  buildWorld() {
    const g = Assets.geo, m = Assets.mat;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(150, 150, 1, 1), m.grass);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    const ringMat = new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(ARENA_RADIUS - 0.22, ARENA_RADIUS + 0.22, 80), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    this.scene.add(ring);
    const ring2 = new THREE.Mesh(new THREE.RingGeometry(ARENA_RADIUS - 0.7, ARENA_RADIUS - 0.56, 80), ringMat.clone());
    ring2.material.opacity = 0.16;
    ring2.rotation.x = -Math.PI / 2;
    ring2.position.y = 0.045;
    this.scene.add(ring2);

    // Камни по краю арены
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * TAU + rand(-0.05, 0.05);
      const r = ARENA_RADIUS + rand(1.3, 4.2);
      const w = rand(1.2, 2.9), h = rand(0.6, 2.2), dpt = rand(1.2, 2.8);
      const rock = boxMesh(m.rock, w, h, dpt, Math.cos(a) * r, h / 2 - 0.1, Math.sin(a) * r);
      rock.rotation.y = rand(0, Math.PI);
      rock.receiveShadow = true;
      this.scene.add(rock);
    }

    // Каменные обелиски с рунами
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + Math.PI / 4;
      const r = ARENA_RADIUS + 2.6;
      const ox = Math.cos(a) * r, oz = Math.sin(a) * r;
      const pillar = boxMesh(m.rock, 1.25, 4.4, 1.25, ox, 2.2, oz);
      pillar.rotation.y = -a;
      pillar.receiveShadow = true;
      this.scene.add(pillar);
      const cap = boxMesh(m.rock, 1.55, 0.35, 1.55, ox, 4.5, oz);
      cap.rotation.y = -a;
      this.scene.add(cap);
      const rune = boxMesh(m.rune, 0.34, 1.1, 0.12, ox - Math.sin(a) * 0.66, 2.5, oz + Math.cos(a) * 0.66, false);
      rune.rotation.y = -a;
      this.scene.add(rune);
    }

    // Деревья за ареной
    for (let i = 0; i < 34; i++) {
      const a = (i / 34) * TAU + rand(-0.08, 0.08);
      const r = rand(37, 50);
      this.makeTree(Math.cos(a) * r, Math.sin(a) * r, rand(0.85, 1.45));
    }
    // Пара деревьев внутри у самого края
    for (let i = 0; i < 5; i++) {
      const a = rand(0, TAU);
      const r = rand(29.5, 32);
      this.makeTree(Math.cos(a) * r, Math.sin(a) * r, rand(0.8, 1.05));
    }

    // Трава и цветы (без теней, только для настроения)
    const decor = new THREE.Group();
    for (let i = 0; i < 90; i++) {
      const a = rand(0, TAU), r = Math.sqrt(Math.random()) * (ARENA_RADIUS - 2);
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const tuft = boxMesh(m.leaves2, 0.14, rand(0.35, 0.65), 0.14, x, 0.2, z, false);
      tuft.rotation.y = rand(0, Math.PI);
      tuft.rotation.z = rand(-0.2, 0.2);
      decor.add(tuft);
    }
    const flowerMats = [m.flowerY, m.flowerW, m.flowerP];
    for (let i = 0; i < 46; i++) {
      const a = rand(0, TAU), r = Math.sqrt(Math.random()) * (ARENA_RADIUS - 2.5);
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const stem = boxMesh(m.leaves2, 0.06, 0.36, 0.06, x, 0.18, z, false);
      const head = boxMesh(pick(flowerMats), 0.22, 0.14, 0.22, x, 0.4, z, false);
      head.rotation.y = rand(0, Math.PI);
      decor.add(stem, head);
    }
    this.scene.add(decor);
  }

  makeTree(x, z, s = 1) {
    const m = Assets.mat, g = Assets.geo;
    const tree = new THREE.Group();
    const trunk = new THREE.Mesh(g.cyl, m.trunk);
    trunk.scale.set(0.34 * s, 2.2 * s, 0.34 * s);
    trunk.position.y = 1.1 * s;
    trunk.castShadow = true;
    tree.add(trunk);
    const leaves = boxMesh(m.leaves, 2.35 * s, 2.0 * s, 2.35 * s, 0, 2.85 * s, 0);
    leaves.rotation.y = rand(0, Math.PI);
    tree.add(leaves);
    const top = boxMesh(m.leaves2, 1.55 * s, 1.45 * s, 1.55 * s, rand(-0.15, 0.15) * s, 4.0 * s, rand(-0.15, 0.15) * s);
    top.rotation.y = rand(0, Math.PI);
    tree.add(top);
    tree.position.set(x, 0, z);
    this.scene.add(tree);
    return tree;
  }

  /* ------------------------------ Ввод ------------------------------ */
  bindInput() {
    window.addEventListener("resize", () => this.onResize());
    window.addEventListener("keydown", (e) => this.onKeyDown(e));
    window.addEventListener("keyup", (e) => this.onKeyUp(e));
    window.addEventListener("blur", () => { this.keys = {}; this.touchMove.x = 0; this.touchMove.y = 0; this.stickActive = false; $("touch-knob")?.style.setProperty("transform", "translate(0px,0px)"); });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && this.state === "playing") this.pauseGame();
    });

    const bind = (id, fn) => {
      const el = $(id);
      if (el) el.addEventListener("click", (e) => { e.preventDefault(); fn(); });
    };
    bind("btn-play", () => { SFX.ensure(); this.startGame(); });
    bind("btn-restart", () => { SFX.ensure(); this.startGame(); });
    bind("btn-pause", () => this.togglePause());
    bind("btn-resume", () => this.resumeGame());
    bind("btn-pause-restart", () => { SFX.ensure(); this.startGame(); });
    bind("btn-pause-menu", () => this.goToMenu());
    bind("btn-gameover-menu", () => this.goToMenu());
    bind("btn-victory-menu", () => this.goToMenu());
    bind("btn-continue", () => { SFX.ensure(); this.continueEndless(); });
    bind("btn-forge", () => { SFX.ensure(); this.openForge(); });
    bind("btn-forge-close", () => this.closeForge());
    bind("btn-sound", () => this.toggleSound());
    bind("btn-settings", () => this.openSettings());
    bind("btn-pause-settings", () => this.openSettings());
    bind("btn-settings-close", () => this.closeSettings());
    bind("btn-settings-close-x", () => this.closeSettings());
    bind("btn-settings-reset", () => this.resetBestRecord());
    bind("btn-settings-fullscreen", () => this.toggleFullscreen());

    // Мобильное управление
    const isCoarse = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
    if (isCoarse) document.body.classList.add("is-touch");
    window.addEventListener("touchstart", () => document.body.classList.add("is-touch"), { once: true, passive: true });

    const stick = $("touch-stick"), knob = $("touch-knob"), dashBtn = $("touch-dash");
    if (stick && knob) {
      const moveStick = (e) => {
        const rect = stick.getBoundingClientRect();
        const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
        let dx = e.clientX - cx, dy = e.clientY - cy;
        const max = rect.width * 0.34;
        const len = Math.hypot(dx, dy);
        if (len > max) { dx = (dx / len) * max; dy = (dy / len) * max; }
        knob.style.transform = `translate(${dx}px, ${dy}px)`;
        this.touchMove.x = dx / max;
        this.touchMove.y = dy / max;
      };
      stick.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        this.stickActive = true;
        try { stick.setPointerCapture(e.pointerId); } catch { /* ignore */ }
        SFX.ensure();
        moveStick(e);
      });
      stick.addEventListener("pointermove", (e) => { if (this.stickActive) moveStick(e); });
      const endStick = (e) => {
        this.stickActive = false;
        this.touchMove.x = 0; this.touchMove.y = 0;
        knob.style.transform = "translate(0px, 0px)";
        try { if (e && e.pointerId !== undefined) stick.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
      };
      stick.addEventListener("pointerup", endStick);
      stick.addEventListener("pointercancel", endStick);
      stick.addEventListener("lostpointercapture", endStick);
    }
    if (dashBtn) {
      dashBtn.addEventListener("pointerdown", (e) => { e.preventDefault(); SFX.ensure(); this.requestDash(); });
    }
  }

  onResize() {
    if (!this.renderer || !this.camera) return;
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  onKeyDown(e) {
    const k = e.code;
    this.keys[k] = true;
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(k)) e.preventDefault();
    if (!this.audioUnlocked) { SFX.ensure(); this.audioUnlocked = true; }
    if (e.repeat) return;

    if (k === "Enter" && this.state === "menu") { this.startGame(); return; }
    if ((k === "Enter" || k === "KeyR") && this.state === "gameover") { this.startGame(); return; }
    if (k === "KeyR" && this.state === "victory") { this.startGame(); return; }
    if (k === "KeyP" || k === "Escape") {
      if (this.state === "settings") this.closeSettings();
      else if (this.state === "playing") this.pauseGame();
      else if (this.state === "paused") this.resumeGame();
      else if (this.state === "forge") this.closeForge();
      return;
    }
    if (k === "KeyM") { this.toggleSound(); return; }
    if (this.state === "levelup") {
      if (k === "Digit1" || k === "Numpad1") this.chooseUpgrade(0);
      if (k === "Digit2" || k === "Numpad2") this.chooseUpgrade(1);
      if (k === "Digit3" || k === "Numpad3") this.chooseUpgrade(2);
      return;
    }
    if (this.state === "playing" && (k === "Space" || k === "ShiftLeft" || k === "ShiftRight")) this.requestDash();
  }
  onKeyUp(e) { this.keys[e.code] = false; }

  requestDash() {
    if (this.state === "playing" && this.player && this.player.alive) this.player.dashRequested = true;
  }

  toggleSound() {
    SFX.muted = !SFX.muted;
    $("btn-sound")?.classList.toggle("is-muted", SFX.muted);
    try { localStorage.setItem("bonkfell_muted", SFX.muted ? "1" : "0"); } catch { /* ignore */ }
    if (typeof Music !== "undefined") Music.applyGain();
    if (!SFX.muted) { SFX.ensure(); SFX.pickup(); }
  }

  /* ------------------------------ Настройки ------------------------------ */
  loadSettings() {
    const s = { ...DEFAULT_SETTINGS };
    try {
      const raw = JSON.parse(localStorage.getItem("bonkfell_settings_v1") || "null");
      if (raw && typeof raw === "object") {
        for (const k of Object.keys(DEFAULT_SETTINGS)) {
          if (typeof raw[k] === typeof DEFAULT_SETTINGS[k]) {
            s[k] = typeof raw[k] === "number" ? clamp(Math.round(raw[k]), 0, 100) : raw[k];
          }
        }
      }
    } catch { /* ignore */ }
    return s;
  }
  saveSettings() {
    try { localStorage.setItem("bonkfell_settings_v1", JSON.stringify(this.settings)); } catch { /* ignore */ }
  }
  applySettings() {
    const s = this.settings || DEFAULT_SETTINGS;
    if (typeof SFX !== "undefined" && SFX.setVolumes) SFX.setVolumes(s.sfxVol / 100, s.musicVol / 100);
    if (typeof Music !== "undefined") { Music.setEnabled(s.music); Music.applyGain(); }
    // Тени — дешёвые blob-тени (динамическую shadow map не включаем).
    this.showBlobs = s.shadows !== false;
    if (this.sun) this.sun.castShadow = false;
    if (this.renderer) this.renderer.shadowMap.enabled = false;
    if (!s.shake) this.shake = 0;
    const fps = $("fps-counter");
    if (fps) fps.classList.toggle("is-on", !!s.fps);
    const low = $("low-hp");
    if (low && !s.flashes) low.classList.remove("is-low");
    // Применяем видимость blob-теней к уже созданным объектам.
    if (this.player && this.player.shadow) this.player.shadow.visible = this.showBlobs;
    for (const e of this.enemies) if (e.shadow) e.shadow.visible = this.showBlobs;
  }
  openSettings() {
    if (this.state !== "menu" && this.state !== "paused") return;
    this.settingsReturn = this.state === "paused" ? "paused" : "menu";
    SFX.ensure();
    this.setState("settings");
    this.renderSettings();
    const note = $("settings-note"); if (note) note.textContent = "";
    this.updateFullscreenLabel();
  }
  closeSettings() {
    if (this.state !== "settings") return;
    this.saveSettings();
    SFX.pickup();
    const back = this.settingsReturn === "paused" ? "paused" : "menu";
    this.settingsReturn = null;
    this.setState(back);
  }
  renderSettings() {
    const box = $("settings-list");
    if (!box) return;
    const s = this.settings;
    box.innerHTML = SETTINGS_DEFS.map((def) => {
      const on = !!s[def.key];
      const dim = def.dimWhen && !s[def.dimWhen] ? " is-off" : "";
      if (def.type === "toggle") {
        return `<div class="setting-row${dim}" data-setting-row="${def.key}">
          <div class="setting-info"><strong class="setting-name">${def.name}</strong><span class="setting-desc">${def.desc || ""}</span></div>
          <button class="setting-toggle ${on ? "is-on" : ""}" type="button" role="switch" aria-checked="${on}" aria-label="${def.name}" data-set-toggle="${def.key}"></button>
        </div>`;
      }
      return `<div class="setting-row${dim}" data-setting-row="${def.key}">
        <div class="setting-info"><strong class="setting-name">${def.name}</strong><span class="setting-desc">${def.desc || ""}</span></div>
        <label class="setting-range"><input type="range" min="0" max="100" step="5" value="${s[def.key]}" data-set-range="${def.key}" aria-label="${def.name}"><output data-set-out="${def.key}">${s[def.key]}%</output></label>
      </div>`;
    }).join("");
    box.querySelectorAll("[data-set-toggle]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.setToggle;
        this.settings[key] = !this.settings[key];
        SFX.ensure();
        this.applySettings();
        this.saveSettings();
        this.renderSettings();
        SFX.pickup();
      });
    });
    box.querySelectorAll("[data-set-range]").forEach((inp) => {
      inp.addEventListener("input", () => {
        const key = inp.dataset.setRange;
        const val = clamp(Number(inp.value) || 0, 0, 100);
        this.settings[key] = val;
        const out = box.querySelector(`[data-set-out="${key}"]`);
        if (out) out.textContent = val + "%";
        this.applySettings();
      });
      inp.addEventListener("change", () => {
        this.saveSettings();
        SFX.ensure();
        SFX.pickup();
      });
    });
  }
  resetBestRecord() {
    this.best = null;
    try { localStorage.removeItem("bonkfell_best"); } catch { /* ignore */ }
    this.updateMenuBest();
    const note = $("settings-note"); if (note) note.textContent = "Рекорд сброшен — вперёд за новым!";
    SFX.buy();
  }
  updateFullscreenLabel() {
    const btn = $("btn-settings-fullscreen");
    if (btn) btn.textContent = document.fullscreenElement ? "ВЫЙТИ ИЗ ПОЛНОГО ЭКРАНА" : "ВО ВЕСЬ ЭКРАН";
  }
  toggleFullscreen() {
    const note = $("settings-note");
    try {
      if (!document.fullscreenElement) {
        const req = document.documentElement.requestFullscreen?.();
        if (req && req.catch) req.catch(() => { if (note) note.textContent = "Полный экран недоступен в этом браузере"; });
      } else {
        document.exitFullscreen?.();
      }
    } catch { if (note) note.textContent = "Полный экран недоступен в этом браузере"; }
  }

  /* ------------------------------ Музыка ------------------------------ */
  syncMusic() {
    if (typeof Music === "undefined") return;
    let mode = "menu";
    if (this.state === "playing") mode = (this.activeBoss && this.activeBoss.alive) ? "boss" : "battle";
    else if (this.state === "paused" || this.state === "levelup") mode = "quiet";
    else if (this.state === "gameover" || this.state === "victory") mode = "quiet";
    else if (this.state === "forge") mode = "forge";
    else if (this.state === "settings") mode = this.settingsReturn === "paused" ? "quiet" : "menu";
    Music.setMode(mode);
  }

  /* ------------------------------ Экраны и состояния ------------------------------ */
  showScreen(id) {
    const screens = ["screen-menu", "screen-levelup", "screen-pause", "screen-gameover", "screen-victory", "screen-forge", "screen-settings"];
    for (const s of screens) {
      const el = $(s);
      if (!el) continue;
      const on = s === id;
      el.classList.toggle("is-active", on);
      el.setAttribute("aria-hidden", on ? "false" : "true");
    }
    const hud = $("hud");
    const hudOn = ["playing", "paused", "levelup"].includes(this.state);
    if (hud) {
      hud.classList.toggle("is-active", hudOn);
      hud.setAttribute("aria-hidden", hudOn ? "false" : "true");
    }
  }

  setState(next) {
    this.state = next;
    const map = {
      menu: "screen-menu", playing: null, paused: "screen-pause", levelup: "screen-levelup",
      gameover: "screen-gameover", victory: "screen-victory", forge: "screen-forge", settings: "screen-settings"
    };
    this.showScreen(map[next] ?? null);
    if (next === "menu" || next === "forge" || next === "gameover" || next === "victory") {
      $("low-hp")?.classList.remove("is-low");
      if (next === "menu") this.resetFloatTexts();
    }
    this.syncMusic();
  }

  /* ------------------------------ Забег ------------------------------ */
  resetRun(keepMenu = false) {
    this.clearEntities();
    this.time = 0;
    this.score = 0;
    this.kills = 0;
    this.wave = 1;
    this.runCoins = 0;
    this.xpNeeded = typeof xpForLevel === "function" ? xpForLevel(1) : 6;
    this.waveTimer = WAVE_TIME;
    this.spawnTimer = keepMenu ? 999 : 0.9;
    this.chestTimer = 24;
    this.bossTimer = BOSS_TIMES[0];
    this.nextBossIndex = 0;
    this.bossCount = 0;
    this.activeBoss = null;
    this.pendingLevelUps = 0;
    this.upgradeChoices = [];
    this.upgradeSource = "level";
    this.pendingVictory = false;
    this.isEndless = false;
    this.won = false;
    this.shake = 0;
    this.hitStop = 0;
    this.buildKey = "";
    this.player = this.createPlayer();
    this.addWeapon(this.player.hero.weapon, 1);
    this.hideBossBar();
    if (keepMenu) this.spawnMenuCrowd(); else this.spawnWave(4);
    this.updateHUD(true);
  }

  clearEntities() {
    const remove = (obj, disposeMats = false) => {
      if (!obj) return;
      this.scene.remove(obj);
      if (disposeMats) obj.traverse((n) => {
        if (!n.isMesh) return;
        const mats = Array.isArray(n.material) ? n.material : [n.material];
        for (const mat of mats) {
          if (mat && !(mat.userData && mat.userData.fxPool) && !this.sharedMats.has(mat)) mat.dispose?.();
        }
      });
    };
    for (const e of this.enemies) remove(e.group);
    for (const p of this.pickups) remove(p.mesh);
    for (const p of this.particles) remove(p.mesh);
    for (const pr of this.projectiles) remove(pr.group);
    for (const fx of this.effects) this.removeEffect(fx);
    if (this.orbitGroup) remove(this.orbitGroup);
    if (this.player) remove(this.player.group, true);
    this.enemies = [];
    this.pickups = [];
    this.particles = [];
    this.projectiles = [];
    this.effects = [];
    this.orbitGroup = null;
    this.orbitBlades = [];
    this.orbitAngle = 0;
    this.player = null;
    this.activeBoss = null;
    this.resetFloatTexts();
    this._xpMergeCd = 0;
    this.hudTimer = 0;
    this.hitStop = 0;
    this._sfxAt = {};
    this._pmats = {};
    const fx = $("fx-layer");
    if (fx) { while (fx.firstChild) fx.removeChild(fx.firstChild); }
    this.hideBossBar();
  }

  createPlayer() {
    const h = HEROES[this.selectedHero] || HEROES.bjorn;
    const group = new THREE.Group();
    let model = null;
    let tool = null, toolMount = null, toolOrb = null;
    let rig = null, torso = null, head = null, face = null;
    let legL = null, legR = null, armL = null, armR = null, cape = null, capeMesh = null;
    let emblem = null, materials = {}, flashMats = [];

    const modelKey = (typeof HERO_MODEL_KEY !== "undefined" && HERO_MODEL_KEY[h.id]) || null;
    if (modelKey && this.modelsReady) {
      model = this.makeCharacterModel(modelKey, { scale: 1.05, yaw: 0 });
      if (model) {
        group.add(model.root);
        // Оружие крепим в кость правой руки, чтобы оно двигалось вместе с моделью.
        toolMount = new THREE.Group();
        // KayKit hand slot ориентирован специфично; подбираем нейтральный поворот.
        toolMount.rotation.set(-Math.PI / 2, 0, 0);
        toolMount.position.set(0, 0, 0);
        if (model.handR) model.handR.add(toolMount);
        else { toolMount.position.set(0.45, 1.0, 0.2); group.add(toolMount); }
        tool = this.buildHeroTool(h);
        toolMount.add(tool);
        toolOrb = tool.userData.orb || null;
        flashMats = model.flashMats || [];
        // фиктивные ссылки, чтобы старый код не падал
        rig = model.root; head = model.head; materials = { body: { emissive: { setHex(){} } } };
      }
    }

    if (!model) {
      const built = this.buildHeroModel(h);
      const bg = built;
      // переносим детей в group
      while (bg.group.children.length) group.add(bg.group.children[0]);
      rig = bg.rig; torso = bg.torso; head = bg.head; face = bg.face;
      legL = bg.legL; legR = bg.legR; armL = bg.armL; armR = bg.armR;
      cape = bg.cape; capeMesh = bg.capeMesh; tool = bg.tool; toolMount = bg.toolMount;
      toolOrb = bg.toolOrb; emblem = bg.emblem; materials = bg.materials; flashMats = bg.flashMats;
    }

    const shadow = shadowMesh(0.85);
    shadow.visible = this.showBlobs !== false;
    group.add(shadow);
    this.scene.add(group);

    const p = {
      group, rig, torso, head, face,
      leftLeg: legL, rightLeg: legR, leftArm: armL, rightArm: armR,
      legL, legR, armL, armR,
      cape, capeMesh, tool, toolMount,
      toolType: h.tool, toolOrb, shadow, emblem,
      materials, flashMats, hero: h, model,
      pos: new THREE.Vector3(0, 0, 0), vel: new THREE.Vector3(0, 0, 0), facing: 0,
      radius: 0.62, hp: 100, maxHp: 100, xp: 0, level: 1,
      moveSpeed: 8, damageMult: 1, critChance: 0.08, critMult: 1.8, attackSpeedMult: 1,
      pickupRadius: 4, armor: 1, regen: 0, goldMult: 1, revives: 0,
      attackTimer: 0, attackAnim: 0, attackKind: null, swing: null, invuln: 0, hurtFlash: 0, bob: 0, alive: true,
      weapons: {}, passives: {},
      dashCd: 0, dashCdMax: 2.4, dashTime: 0, dashDir: new THREE.Vector3(1, 0, 0), dashTrail: 0, dashRequested: false,
      yOff: 0, vy: 0, pushVX: 0, pushVZ: 0
    };
    this.applyHeroStats(p);
    return p;
  }

  applyHeroStats(p) {
    const h = p.hero, lv = this.meta.levels;
    p.maxHp = h.hp + (lv.vitality || 0) * 15;
    p.hp = p.maxHp;
    p.moveSpeed = h.speed * (1 + 0.04 * (lv.agility || 0));
    p.damageMult = h.damage * (1 + 0.08 * (lv.might || 0));
    p.critChance = h.crit + 0.04 * (lv.fortune || 0);
    p.pickupRadius = h.pickup * (1 + 0.15 * (lv.magnet || 0));
    p.goldMult = 1 + 0.12 * (lv.fortune || 0);
    p.revives = lv.revive || 0;
  }

  /* ------------------------------ Герои в меню ------------------------------ */
  renderHeroPicks() {
    const box = $("hero-picks");
    if (!box) return;
    box.innerHTML = HERO_LIST.map((h) => `
      <button class="hero-pick" type="button" data-hero="${h.id}" style="--pick-color:${h.color}" aria-pressed="false" title="${h.blurb}">
        <span class="hero-pick-ico">${iconSvg(h.icon)}</span>
        <span class="hero-pick-text">
          <span class="hero-pick-name">${h.name}</span>
          <span class="hero-pick-title">${h.title}</span>
          <span class="hero-pick-bonus">${h.bonus}</span>
        </span>
      </button>`).join("");
    box.querySelectorAll(".hero-pick").forEach((btn) => {
      btn.addEventListener("click", () => {
        SFX.ensure();
        this.selectHero(btn.dataset.hero);
      });
    });
  }

  selectHero(id) {
    if (!HEROES[id] || id === this.selectedHero || this.state !== "menu") return;
    this.selectedHero = id;
    try { localStorage.setItem("bonkfell_hero", id); } catch { /* ignore */ }
    SFX.pickup();
    this.resetRun(true);
    this.updateHeroUI();
  }

  updateHeroUI() {
    const h = HEROES[this.selectedHero] || HEROES.bjorn;
    const name = $("hero-name"); if (name) name.textContent = h.name;
    const title = $("hero-title"); if (title) title.textContent = h.title;
    const crest = $("hero-crest-icon"); if (crest) crest.innerHTML = iconSvg(h.icon);
    document.querySelectorAll(".hero-pick").forEach((btn) => {
      const on = btn.dataset.hero === h.id;
      btn.classList.toggle("is-selected", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
    });
    this.updateCoinsUI();
  }

  updateCoinsUI() {
    const mc = $("menu-coins"); if (mc) mc.textContent = String(this.meta.coins);
    const fc = $("forge-coins"); if (fc) fc.textContent = String(this.meta.coins);
  }

  /* ------------------------------ Кузница ------------------------------ */
  openForge() {
    if (this.state !== "menu") return;
    this.setState("forge");
    this.renderForge();
  }
  closeForge() {
    if (this.state !== "forge") return;
    this.setState("menu");
    this.updateHeroUI();
    this.updateMenuBest();
  }
  renderForge() {
    const box = $("forge-list");
    if (!box) return;
    this.updateCoinsUI();
    box.innerHTML = META_UPGRADES.map((def) => {
      const lvl = this.metaLvl(def.id);
      const maxed = lvl >= def.max;
      const cost = metaCost(def, lvl);
      const can = !maxed && this.meta.coins >= cost;
      const pips = Array.from({ length: def.max }, (_, i) => `<span class="forge-pip ${i < lvl ? "is-on" : ""}"></span>`).join("");
      return `
        <article class="forge-card ${maxed ? "is-maxed" : ""}" style="--forge-color:${def.color}">
          <span class="forge-ico">${iconSvg(def.icon)}</span>
          <div class="forge-info">
            <strong class="forge-name">${def.name}</strong>
            <span class="forge-desc">${def.desc}</span>
            <span class="forge-pips">${pips}</span>
          </div>
          <button class="forge-buy ${can ? "can-buy" : ""}" type="button" data-meta="${def.id}" ${can ? "" : "disabled"}>
            ${maxed ? "МАКС" : `КУПИТЬ<span class="buy-cost">${cost} зол.</span>`}
          </button>
        </article>`;
    }).join("");
    box.querySelectorAll("[data-meta]").forEach((btn) => {
      btn.addEventListener("click", () => this.buyMeta(btn.dataset.meta));
    });
  }
  buyMeta(id) {
    const def = META_UPGRADES.find((d) => d.id === id);
    if (!def) return;
    const lvl = this.metaLvl(id);
    if (lvl >= def.max) return;
    const cost = metaCost(def, lvl);
    if (this.meta.coins < cost) return;
    this.meta.coins -= cost;
    this.meta.levels[id] = lvl + 1;
    this.saveMeta();
    SFX.buy();
    this.renderForge();
    this.updateHeroUI();
  }

  /* ------------------------------ Старт / пауза / финал ------------------------------ */
  bankRunCoins() {
    const earned = this.runCoins;
    if (earned > 0) {
      this.meta.coins += earned;
      this.runCoins = 0;
      this.saveMeta();
      this.updateCoinsUI();
    }
    return earned;
  }

  startGame() {
    SFX.ensure();
    if (this.state === "playing" || this.state === "paused" || this.state === "levelup") this.bankRunCoins();
    this.resetRun(false);
    this.setState("playing");
    this.updateHeroUI();
    this.updateHUD(true);
    this.clock.getDelta();
    this.showBanner("ВОЛНА", "1", "Твари уже бегут. Держись!");
  }

  pauseGame() {
    if (this.state !== "playing") return;
    this.setState("paused");
    const pt = $("pause-time"); if (pt) pt.textContent = fmtTime(this.time);
    const pl = $("pause-level"); if (pl) pl.textContent = String(this.player?.level || 1);
    const pk = $("pause-kills"); if (pk) pk.textContent = String(this.kills);
  }
  resumeGame() {
    if (this.state !== "paused") return;
    this.setState("playing");
    this.clock.getDelta();
  }
  togglePause() {
    if (this.state === "playing") this.pauseGame();
    else if (this.state === "paused") this.resumeGame();
  }
  goToMenu() {
    this.bankRunCoins();
    this.resetRun(true);
    this.setState("menu");
    this.updateMenuBest();
    this.updateHeroUI();
  }

  fillResult(kind, earned, isNew) {
    const prefix = kind === "victory" ? "victory" : "result";
    const set = (id, val) => { const el = $(id); if (el) el.textContent = val; };
    set(`${prefix}-score`, String(this.score));
    set(`${prefix}-time`, fmtTime(this.time));
    set(`${prefix}-level`, String(this.player?.level || 1));
    set(`${prefix}-kills`, String(this.kills));
    const build = $(kind === "victory" ? "victory-build" : "result-build");
    if (build) this.renderBuildChips(build, this.getBuildSummary(), "Чистый забег без улучшений", "result");
    const coins = $(kind === "victory" ? "victory-coins" : "gameover-coins");
    if (coins) coins.textContent = `Золото за забег: +${earned}  •  В копилке: ${this.meta.coins}`;
    const best = $(kind === "victory" ? "victory-best" : "gameover-best");
    if (best && this.best) best.textContent = `Лучший забег: ${this.best.score} очков • ${fmtTime(this.best.time)} • ур. ${this.best.level}${this.best.won ? " • победа" : ""}`;
    const rec = $(kind === "victory" ? "victory-record" : "new-record");
    if (rec) rec.hidden = !isNew;
  }

  gameOver() {
    if (this.state === "gameover" || this.state === "victory") return;
    if (this.player) this.player.alive = false;
    this.setState("gameover");
    SFX.die();
    const earned = this.bankRunCoins();
    const isNew = this.saveBest();
    const quip = $("gameover-quip");
    if (quip) quip.textContent = pick([
      "Молот упал. Но эхо бонка ещё гремит над ареной.",
      "Орда оказалась чуть более упрямой, чем ты.",
      "Ничего, в кузнице уже готовят новые улучшения.",
      "Смерть — это просто повод начать забег ещё наглее."
    ]);
    this.fillResult("gameover", earned, isNew);
    this.updateMenuBest();
    this.updateHeroUI();
  }

  victory() {
    if (this.state !== "playing") return;
    const byLevel = !this.isEndless && this.player && this.player.level >= VICTORY_LEVEL;
    this.won = true;
    this.setState("victory");
    SFX.victory();
    const earned = this.bankRunCoins();
    const isNew = this.saveBest();
    const quip = $("victory-quip");
    if (quip) quip.textContent = byLevel
      ? pick([
        "Двадцать пятый уровень! Арена признала твоё мастерство. Легенда о твоём бонке переживёт века.",
        "Двадцать пятый уровень! Орда расступается перед тобой, но где-то там уже собирается новая…",
        "Двадцать пятый уровень! Вершина взята — но бесконечная орда только ждёт своего часа."
      ])
      : pick([
        "Древний голем рассыпался в щебень. Легенда о твоём бонке переживёт века.",
        "Арена очищена! Но где-то там уже собирается новая орда…",
        "Три минуты чистой ярости — и ты стоишь на горе щебня."
      ]);
    this.fillResult("victory", earned, isNew);
    this.updateMenuBest();
    this.updateHeroUI();
  }

  continueEndless() {
    if (this.state !== "victory") return;
    this.isEndless = true;
    this.won = true;
    this.pendingVictory = false;
    this.pendingLevelUps = 0;
    this.waveTimer = WAVE_TIME;
    this.spawnTimer = 1.2;
    this.bossTimer = ENDLESS_BOSS_INTERVAL;
    this.chestTimer = 18;
    this.setState("playing");
    this.clock.getDelta();
    this.showBanner("БЕСКОНЕЧНЫЙ ЗАБЕГ", "ДАЛЬШЕ!", "Боссы будут возвращаться. Сколько ты протянешь?");
    this.updateHUD(true);
  }

  updateMenuBest() {
    const el = $("menu-record-value");
    if (!el) return;
    if (!this.best) { el.textContent = "Пока пусто — самое время начать"; return; }
    el.textContent = `${this.best.score} очков • ${fmtTime(this.best.time)} • ур. ${this.best.level}${this.best.won ? " • победа" : ""}`;
  }

  /* ------------------------------ Сборка ------------------------------ */
  getBuildSummary() {
    const p = this.player;
    const items = [];
    if (!p) return items;
    for (const [id, w] of Object.entries(p.weapons || {})) {
      const def = WEAPONS[id];
      if (!def) continue;
      items.push({ id: "w_" + id, name: def.name, color: def.color, icon: def.icon, count: w.level, kind: "weapon" });
    }
    for (const [id, lvl] of Object.entries(p.passives || {})) {
      if (!lvl) continue;
      const def = PASSIVES[id];
      if (!def) continue;
      items.push({ id: "p_" + id, name: def.name, color: def.color, icon: def.icon, count: lvl, kind: "passive" });
    }
    return items;
  }

  renderBuildChips(container, summary, emptyText = "Пока пусто", mode = "hud") {
    if (!container) return;
    if (!summary.length) {
      container.innerHTML = mode === "hud"
        ? `<span class="build-empty"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2.5 5 5.5.8-4 3.9.9 5.6-4.9-2.6-4.9 2.6.9-5.6-4-3.9 5.5-.8z"/></svg>${emptyText}</span>`
        : `<span class="result-chip is-empty">${emptyText}</span>`;
      return;
    }
    container.innerHTML = summary.map((item) => {
      const cls = mode === "hud" ? "build-chip" : "result-chip";
      return `<span class="${cls}" style="--chip-color:${item.color}"><span class="chip-ico">${iconSvg(item.icon)}</span>${item.name}<span class="chip-lv">x${item.count}</span></span>`;
    }).join("");
  }

  /* ------------------------------ HUD ------------------------------ */
  updateHUD(forceBuild = false) {
    const p = this.player;
    if (!p) return;
    const hpPct = clamp((p.hp / p.maxHp) * 100, 0, 100);
    const xpPct = clamp((p.xp / this.xpNeeded) * 100, 0, 100);
    const hpFill = $("hp-fill"); if (hpFill) hpFill.style.width = hpPct + "%";
    const xpFill = $("xp-fill"); if (xpFill) xpFill.style.width = xpPct + "%";
    const hpText = $("hp-text"); if (hpText) hpText.textContent = `${Math.max(0, Math.ceil(p.hp))} / ${p.maxHp}`;
    const xpText = $("xp-text"); if (xpText) xpText.textContent = `${Math.floor(p.xp)} / ${this.xpNeeded} XP`;
    const hpTrack = $("hp-track"); if (hpTrack) hpTrack.setAttribute("aria-valuenow", String(Math.round(hpPct)));
    const xpTrack = $("xp-track"); if (xpTrack) xpTrack.setAttribute("aria-valuenow", String(Math.round(xpPct)));
    const lvl = $("hud-level"); if (lvl) lvl.textContent = String(p.level);
    const score = $("hud-score"); if (score) score.textContent = String(this.score);
    const kills = $("hud-kills"); if (kills) kills.textContent = String(this.kills);
    const coins = $("hud-coins"); if (coins) coins.textContent = String(this.runCoins);
    const timer = $("hud-timer"); if (timer) timer.textContent = fmtTime(this.time);

    const wave = $("wave-label");
    if (wave) wave.textContent = this.isEndless ? `ВОЛНА ${this.wave} • БЕСКОНЕЧНО` : `ВОЛНА ${Math.min(this.wave, MAX_WAVES)} / ${MAX_WAVES}`;

    const goal = $("hud-goal");
    if (goal) {
      let text = "";
      let danger = false;
      if (this.activeBoss && this.activeBoss.alive) {
        text = `БОСС: ${this.activeBoss.name}`;
        danger = true;
      } else if (this.isEndless) {
        text = "БЕСКОНЕЧНЫЙ РЕЖИМ";
      } else if (this.time < RUN_DURATION) {
        text = `ДО ФИНАЛА ${fmtTime(RUN_DURATION - this.time)}`;
        danger = RUN_DURATION - this.time <= 30;
      } else {
        text = "ФИНАЛЬНЫЙ БОСС ЖДЁТ";
        danger = true;
      }
      goal.textContent = text;
      goal.classList.toggle("is-danger", danger);
    }

    // Полоска HP босса всегда синхронизируется с активным экземпляром босса.
    this.updateBossBar();

    const low = $("low-hp");
    if (low) low.classList.toggle("is-low", (!this.settings || this.settings.flashes) && hpPct < 28 && this.state === "playing");

    const dashFill = $("dash-fill"), dashBox = $("dash-box"), dashText = $("dash-text");
    if (dashFill && dashBox) {
      const ready = p.dashCd <= 0;
      const pct = ready ? 100 : (1 - clamp(p.dashCd / p.dashCdMax, 0, 1)) * 100;
      dashFill.style.width = pct + "%";
      dashBox.classList.toggle("is-ready", ready);
      dashBox.classList.toggle("is-cooling", !ready);
      if (dashText) dashText.textContent = ready ? "ГОТОВ" : p.dashCd.toFixed(1) + "с";
    }

    const summary = this.getBuildSummary();
    const key = summary.map((i) => i.id + ":" + i.count).join("|");
    if (forceBuild || key !== this.buildKey) {
      this.buildKey = key;
      this.renderBuildChips($("build-list"), summary, "Пока пусто — выбери первый дар", "hud");
    }
  }

  /* ------------------------------ Баннер, босс, всплывающий текст ------------------------------ */
  showBanner(kicker, title, sub, boss = false) {
    const b = $("wave-banner");
    if (!b) return;
    const k = $("banner-kicker"); if (k) k.textContent = kicker;
    const t = $("banner-title"); if (t) t.textContent = title;
    const s = $("banner-sub"); if (s) s.textContent = sub || "";
    b.classList.toggle("is-boss", !!boss);
    b.classList.remove("is-visible");
    void b.offsetWidth;
    b.classList.add("is-visible");
  }

  showBossBar(enemy) {
    if (!enemy || !enemy.isBoss || !enemy.alive) return;
    this.activeBoss = enemy;
    const bar = $("boss-bar");
    if (!bar) return;
    bar.classList.add("is-active");
    bar.setAttribute("aria-hidden", "false");
    const name = $("boss-name"); if (name) name.textContent = enemy.name || "БОСС";
    this.updateBossBar();
    this.syncMusic();
  }
  hideBossBar() {
    const bar = $("boss-bar");
    if (bar) { bar.classList.remove("is-active"); bar.setAttribute("aria-hidden", "true"); }
    const fill = $("boss-fill"); if (fill) fill.style.width = "0%";
    const txt = $("boss-hp-text"); if (txt) txt.textContent = "0%";
    this.activeBoss = null;
    this.syncMusic();
  }
  updateBossBar() {
    const bar = $("boss-bar");
    if (!bar || !bar.classList.contains("is-active")) return;
    // Жёсткая привязка: только конкретный активный босс, без переключения на мобов.
    const boss = this.activeBoss;
    if (!boss || !boss.isBoss || !boss.alive || !(boss.maxHp > 0)) {
      this.hideBossBar();
      return;
    }
    const pct = Math.max(0, Math.min(100, (boss.hp / boss.maxHp) * 100));
    const fill = $("boss-fill"); if (fill) fill.style.width = pct + "%";
    const txt = $("boss-hp-text"); if (txt) txt.textContent = Math.ceil(pct) + "%";
    const name = $("boss-name"); if (name) name.textContent = boss.name || "БОСС";
  }

  showDamageFlash() {
    if (this.settings && !this.settings.flashes) return;
    const el = $("damage-flash");
    if (!el) return;
    el.classList.remove("is-hit");
    void el.offsetWidth;
    el.classList.add("is-hit");
  }

  /* Фиксированный пул всплывающего текста: 28 элементов создаются один раз при старте. */
  initFloatPool() {
    if (this._floatNodes) return;
    const nodes = [];
    for (let i = 0; i < FLOAT_POOL_SIZE; i++) {
      const el = document.createElement("div");
      el.className = "float-text";
      el.style.display = "none";
      el.setAttribute("aria-hidden", "true");
      el._floatLife = 0;
      el._floatActive = false;
      el._floatAlt = false;
      nodes.push(el);
    }
    this._floatNodes = nodes;
    this._floatEls = [];
    this._floatNext = 0;
    this._floatLayer = $("fx-layer");
  }

  resetFloatTexts() {
    const nodes = this._floatNodes;
    if (!nodes) return;
    for (let i = 0; i < nodes.length; i++) {
      const el = nodes[i];
      el._floatLife = 0;
      el._floatActive = false;
      el._floatAlt = false;
      el.style.display = "none";
      el.className = "float-text";
      el.textContent = "";
      if (el.parentNode) el.parentNode.removeChild(el);
    }
    if (this._floatEls) this._floatEls.length = 0;
    this._floatNext = 0;
    this.floatCount = 0;
  }

  // Освобождение узлов по таймеру жизни (вместо setTimeout на каждый хит).
  updateFloatingTexts(dt) {
    const active = this._floatEls;
    if (!active || !active.length) return;
    for (let i = active.length - 1; i >= 0; i--) {
      const el = active[i];
      el._floatLife -= dt;
      if (el._floatLife > 0) continue;
      el._floatLife = 0;
      el._floatActive = false;
      el.style.display = "none";
      active[i] = active[active.length - 1];
      active.pop();
    }
    this.floatCount = active.length;
  }

  spawnFloatingText(x, y, z, text, type = "dmg") {
    if (!this.camera) return;
    if (this.settings && !this.settings.damageNumbers && (type === "dmg" || type === "crit")) return;
    if (this.floatCount > 42 && type !== "hurt" && type !== "big" && type !== "heal") return;
    // Лимит цифр за кадр: при AoE-ударе по толпе не создаём десятки элементов разом.
    // Важные сообщения (БОНК, урон игроку, лечение) показываются всегда.
    const priority = type === "big" || type === "hurt" || type === "heal";
    if (!priority && this._frameTextBudget !== undefined) {
      if (this._frameTextBudget <= 0) return;
      this._frameTextBudget--;
    }
    const v = this._floatProj || (this._floatProj = new THREE.Vector3());
    v.set(x, y, z);
    v.project(this.camera);
    if (v.z > 1) return;
    const sx = (v.x * 0.5 + 0.5) * window.innerWidth;
    const sy = (-v.y * 0.5 + 0.5) * window.innerHeight;
    const layer = this._floatLayer || (this._floatLayer = $("fx-layer"));
    if (!layer) return;
    // Берём следующий готовый узел пула по кругу — без createElement/append-мусора.
    const nodes = this._floatNodes || (this.initFloatPool(), this._floatNodes);
    if (!nodes || !nodes.length) return;
    const el = nodes[this._floatNext];
    this._floatNext = (this._floatNext + 1) % nodes.length;
    const wasActive = el._floatActive === true;
    el._floatAlt = !el._floatAlt;
    el.className = "float-text" + (el._floatAlt ? " alt" : "") + (FLOAT_CLASS[type] || "");
    el.textContent = text;
    el.style.left = sx + "px";
    el.style.top = sy + "px";
    el.style.setProperty("--dx", `${rand(-24, 24)}px`);
    el.style.setProperty("--dy", `${rand(-92, -56)}px`);
    el.style.setProperty("--tilt", `${rand(-10, 10)}deg`);
    el.style.display = "block";
    if (el.parentNode !== layer) layer.appendChild(el);
    el._floatLife = FLOAT_LIFETIME;
    if (!wasActive) {
      el._floatActive = true;
      this._floatEls.push(el);
    }
    this.floatCount = this._floatEls.length;
  }

  /* ------------------------------ Камера и цикл ------------------------------ */
  updateCamera(dt) {
    const p = this.player;
    if (!p) return;
    const desired = this._camDesired || (this._camDesired = new THREE.Vector3());
    const look = this._camLook || (this._camLook = new THREE.Vector3());
    desired.set(p.pos.x + 14, 19, p.pos.z + 14);
    this.camera.position.lerp(desired, 1 - Math.pow(0.001, dt));
    look.set(p.pos.x, 1.2, p.pos.z);
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 2.2);
      this._shakeT = (this._shakeT || 0) + dt;
      const s = this.shake * 0.4;
      const t = this._shakeT;
      // Плавная синусоидальная тряска вместо покадрового random-джиттера.
      this.camera.position.x += Math.sin(t * 47) * s * 0.55 + Math.sin(t * 31 + 1.7) * s * 0.25;
      this.camera.position.y += Math.sin(t * 53 + 0.9) * s * 0.45;
      this.camera.position.z += Math.cos(t * 41 + 2.3) * s * 0.55 + Math.sin(t * 29 + 0.4) * s * 0.25;
      if (this.shake <= 0) this._shakeT = 0;
    }
    this.camera.lookAt(look);
    this.sun.position.set(p.pos.x + 18, 28, p.pos.z + 14);
    this.sun.target.position.set(p.pos.x, 0, p.pos.z);
    this.sun.target.updateMatrixWorld();
  }

  updateMenuScene(dt) {
    this.menuCamAngle += dt * 0.16;
    const r = 25.5;
    const cx = Math.cos(this.menuCamAngle) * r, cz = Math.sin(this.menuCamAngle) * r;
    this.camera.position.set(cx, 16.5 + Math.sin(this.menuCamAngle * 0.6) * 1.2, cz);
    this.camera.lookAt(0, 1.7, 0);
    const p = this.player;
    if (p && p.group) {
      p.group.visible = true;
      p.group.position.set(0, 0, 0);
      p.group.rotation.y = Math.atan2(cx, cz);
      const t = performance.now();
      this.poseHero(p, dt, 0, t, true);
    }
    this.sun.position.set(18, 28, 14);
    this.sun.target.position.set(0, 0, 0);
    this.sun.target.updateMatrixWorld();
    if (this.state === "forge") return;
    this.updateEnemies(dt, true);
    this.updatePickups(dt, true);
    this.updateParticles(dt);
    this.updateEffects(dt);
  }

  loop = () => {
    requestAnimationFrame(this.loop);
    const raw = this.clock.getDelta();
    const dt = Math.min(raw, 0.05);
    const ft = Math.min(raw, 0.25);
    this._fpsFrames = (this._fpsFrames || 0) + 1;
    this._fpsTime = (this._fpsTime || 0) + ft;
    if (this._fpsTime >= 0.5) {
      const fps = Math.round(this._fpsFrames / this._fpsTime);
      this._fpsFrames = 0; this._fpsTime = 0;
      if (this.settings && this.settings.fps) {
        const el = $("fps-counter");
        if (el) el.textContent = fps + " FPS";
      }
    }
    this.update(dt);
    this.renderer.render(this.scene, this.camera);
  };
}

// Обратная совместимость: старое имя флага бесконечного режима.
Object.defineProperty(Game.prototype, "endless", {
  get() { return !!this.isEndless; },
  set(v) { this.isEndless = !!v; },
  configurable: true
});

