import * as THREE from "three";

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (min, max) => min + Math.random() * (max - min);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];

const $ = (id) => document.getElementById(id);

const SFX = {
  ctx: null, muted: false,
  ensure() {
    if (this.muted) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!this.ctx) this.ctx = new AC();
    if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
  },
  tone(freq = 220, dur = 0.12, type = "square", vol = 0.08, slide = null, when = 0) {
    if (this.muted) return;
    this.ensure();
    if (!this.ctx) return;
    const t = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(40, freq), t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.ctx.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  },
  hit() { this.tone(180, 0.09, "square", 0.07, 70); },
  bonk() { this.tone(110, 0.18, "sawtooth", 0.12, 45); this.tone(70, 0.22, "triangle", 0.08, 35, 0.02); },
  pickup() { this.tone(880, 0.08, "sine", 0.05, 1200); },
  level() { [440, 660, 880, 1100].forEach((f, i) => this.tone(f, 0.14, "square", 0.05, f * 1.02, i * 0.07)); },
  hurt() { this.tone(140, 0.16, "sawtooth", 0.09, 55); },
  die() { this.tone(180, 0.5, "sawtooth", 0.08, 35); this.tone(90, 0.6, "triangle", 0.06, 25, 0.05); }
};

function makeCanvas(w, h, draw) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const ctx = c.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  draw(ctx, w, h);
  return c;
}

function makeTex(w, h, draw, opts = {}) {
  const t = new THREE.CanvasTexture(makeCanvas(w, h, draw));
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.wrapS = opts.wrapS ?? THREE.RepeatWrapping;
  t.wrapT = opts.wrapT ?? THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  if (opts.repeat) t.repeat.set(opts.repeat[0], opts.repeat[1]);
  return t;
}

const TEX = {};
function grassTex() {
  return TEX.grass || (TEX.grass = makeTex(64, 64, (ctx, w, h) => {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const n = (Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
        const v = Math.abs(n);
        let r = 58, g = 120, b = 54;
        if (v > 0.78) { r = 74; g = 145; b = 64; }
        else if (v > 0.55) { r = 48; g = 102; b = 44; }
        else if (v > 0.35) { r = 63; g = 128; b = 56; }
        if ((x + y) % 16 === 0 && v > 0.6) { r = 90; g = 82; b = 58; }
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }, { repeat: [18, 18] }));
}

function faceTex(skin = "#e8c39a", eye = "#1a1a2a") {
  const k = 'face_'+skin+'_'+eye; if (TEX[k]) return TEX[k];
  return TEX[k] = makeTex(16, 16, (ctx) => {
    ctx.fillStyle = skin; ctx.fillRect(0, 0, 16, 16);
    ctx.fillStyle = "#00000022";
    for (let i = 0; i < 18; i++) ctx.fillRect((Math.random()*16)|0, (Math.random()*16)|0, 1, 1);
    ctx.fillStyle = eye;
    ctx.fillRect(4, 5, 2, 2); ctx.fillRect(10, 5, 2, 2);
    ctx.fillStyle = "#fff"; ctx.fillRect(4, 5, 1, 1); ctx.fillRect(10, 5, 1, 1);
    ctx.fillStyle = "#8a4a3a"; ctx.fillRect(5, 11, 6, 1); ctx.fillRect(6, 12, 4, 1);
    ctx.fillStyle = "#c98a74"; ctx.fillRect(3, 3, 10, 1);
  }, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping });
}

function armorTex(base = "#5a6a86", accent = "#8ea0bf") {
  const k = 'armor_'+base+'_'+accent; if (TEX[k]) return TEX[k];
  return TEX[k] = makeTex(16, 16, (ctx) => {
    ctx.fillStyle = base; ctx.fillRect(0, 0, 16, 16);
    for (let y = 0; y < 16; y += 4) {
      for (let x = 0; x < 16; x += 4) {
        ctx.fillStyle = ((x+y)/4)%2===0 ? accent : base;
        ctx.fillRect(x, y, 4, 4);
        ctx.fillStyle = "#ffffff18"; ctx.fillRect(x, y, 4, 1);
        ctx.fillStyle = "#00000025"; ctx.fillRect(x, y+3, 4, 1);
      }
    }
  }, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping });
}

function monsterTex(base = "#6a8a4a", dark = "#355028") {
  const k = 'mon_'+base+'_'+dark; if (TEX[k]) return TEX[k];
  return TEX[k] = makeTex(16, 16, (ctx) => {
    ctx.fillStyle = base; ctx.fillRect(0, 0, 16, 16);
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? dark : "#ffffff12";
      ctx.fillRect((Math.random()*16)|0, (Math.random()*16)|0, 1, 1);
    }
  }, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping });
}

function stoneTex() {
  if (TEX.stone) return TEX.stone;
  return TEX.stone = makeTex(16, 16, (ctx) => {
    ctx.fillStyle = "#7a7f86"; ctx.fillRect(0, 0, 16, 16);
    for (let i = 0; i < 50; i++) {
      const v = 90 + ((Math.random()*50)|0);
      ctx.fillStyle = `rgb(${v},${v+2},${v+8})`;
      ctx.fillRect((Math.random()*16)|0, (Math.random()*16)|0, 2, 2);
    }
    ctx.fillStyle = "#00000020";
    ctx.fillRect(0,0,16,1); ctx.fillRect(0,15,16,1); ctx.fillRect(0,0,1,16); ctx.fillRect(15,0,1,16);
  }, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping });
}
const LEVELUP_CARDS = [
  { id: "damage", name: "+Урон", desc: "Удары наносят больше урона.", color: "#ff8a3d", apply(g){ g.player.damageMult *= 1.22; } },
  { id: "speed",  name: "+Скорость атаки", desc: "Молот бьёт чаще.", color: "#ffd166", apply(g){ g.player.attackCooldown = Math.max(0.22, g.player.attackCooldown * 0.82); } },
  { id: "move",   name: "+Скорость бега", desc: "Быстрее бегай по арене.", color: "#7bf0b0", apply(g){ g.player.moveSpeed *= 1.15; } },
  { id: "radius", name: "+Размер дубины", desc: "Радиус удара становится шире.", color: "#62e9ff", apply(g){ g.player.attackRange *= 1.18; g.player.hammerScale *= 1.08; g.refreshHammerScale(); } },
  { id: "heal",   name: "Лечение", desc: "Восстанавливает здоровье и даёт +макс HP.", color: "#8dffb8", apply(g){ g.player.maxHp += 12; g.player.hp = Math.min(g.player.maxHp, g.player.hp + Math.max(24, g.player.maxHp * 0.35)); } },
];

class Game {
  constructor() {
    this.canvas = $("game-canvas");
    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.clock = new THREE.Clock();
    this.keys = {};
    this.state = "menu"; // menu | playing | paused | levelup | gameover
    this.player = null;
    this.enemies = [];
    this.crystals = [];
    this.particles = [];
    this.floatTexts = [];
    this.time = 0;
    this.score = 0;
    this.kills = 0;
    this.wave = 1;
    this.spawnTimer = 0;
    this.bossTimer = 35;
    this.waveBannerTimer = 0;
    this.shake = 0;
    this.xpNeeded = 8;
    this.pendingLevelUps = 0;
    this.best = this.loadBest();
    this.arenaRadius = 34;
    this.ground = null;
    this.sun = null;
    this.hemi = null;
    this.menuCamAngle = 0;
    this.audioUnlocked = false;
  }

  loadBest() {
    try { return JSON.parse(localStorage.getItem("bonkfell_best") || "null"); } catch { return null; }
  }
  saveBest() {
    const rec = { score: this.score, kills: this.kills, level: this.player?.level || 1, time: this.time };
    if (!this.best || rec.score > this.best.score) {
      this.best = rec;
      try { localStorage.setItem("bonkfell_best", JSON.stringify(rec)); } catch {}
      return true;
    }
    return false;
  }

  init() {
    this.createRenderer();
    this.createScene();
    this.bindInput();
    this.buildWorld();
    this.resetRun(true);
    this.showScreen("screen-menu");
    this.updateMenuBest();
    this.updateHUD();
    window.__bonkfellReady = true;
    const loading = $("loading");
    if (loading) loading.classList.add("is-hidden");
    requestAnimationFrame(this.loop);
  }

  createRenderer() {
    const canvas = this.canvas || document.createElement("canvas");
    this.canvas = canvas;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.setClearColor(0x7db2d8, 1);
    this.renderer = renderer;
  }

  createScene() {
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x8ab7d8, 0.012);
    this.camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 220);
    this.camera.position.set(0, 24, 24);
    this.camera.lookAt(0, 0, 0);

    this.hemi = new THREE.HemisphereLight(0xcff2ff, 0x5a6a3a, 1.05);
    this.scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight(0xfff1cf, 1.65);
    this.sun.position.set(18, 28, 14);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const d = 34;
    this.sun.shadow.camera.left = -d;
    this.sun.shadow.camera.right = d;
    this.sun.shadow.camera.top = d;
    this.sun.shadow.camera.bottom = -d;
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 90;
    this.sun.shadow.bias = -0.0005;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);

    // soft sky dome
    const skyGeo = new THREE.SphereGeometry(120, 16, 12);
    const skyMat = new THREE.MeshBasicMaterial({ color: 0x89c5e8, side: THREE.BackSide, fog: false });
    const sky = new THREE.Mesh(skyGeo, skyMat);
    sky.userData.keep = true;
    this.scene.add(sky);
  }

  buildWorld() {
    // Ground
    const groundGeo = new THREE.PlaneGeometry(120, 120, 1, 1);
    const groundMat = new THREE.MeshLambertMaterial({ map: grassTex() });
    this.ground = new THREE.Mesh(groundGeo, groundMat);
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.receiveShadow = true;
    this.ground.userData.keep = true;
    this.scene.add(this.ground);

    // Arena ring stones / props
    const stoneMat = new THREE.MeshLambertMaterial({ map: stoneTex() });
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      const r = this.arenaRadius + rand(1.5, 4.5);
      const rock = new THREE.Mesh(new THREE.BoxGeometry(rand(1.2,2.8), rand(0.5,1.6), rand(1.2,2.6)), stoneMat);
      rock.position.set(Math.cos(a) * r, rock.geometry.parameters.height / 2 - 0.1, Math.sin(a) * r);
      rock.rotation.y = rand(0, Math.PI);
      rock.castShadow = true;
      rock.receiveShadow = true;
      rock.userData.keep = true;
      this.scene.add(rock);
    }
    // A few trees
    for (let i = 0; i < 18; i++) {
      const a = rand(0, Math.PI * 2);
      const r = rand(10, this.arenaRadius - 3);
      this.makeTree(Math.cos(a) * r, Math.sin(a) * r);
    }
  }

  makeTree(x, z) {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.55, 1.8, 6), new THREE.MeshLambertMaterial({ color: 0x7a4f2d }));
    trunk.position.y = 0.9; trunk.castShadow = true; trunk.receiveShadow = true;
    const leaves = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.2, 2.2), new THREE.MeshLambertMaterial({ map: monsterTex("#5fa04a", "#3d7a33") }));
    leaves.position.y = 2.5; leaves.castShadow = true; leaves.receiveShadow = true;
    const leaves2 = leaves.clone();
    leaves2.scale.set(0.7,0.7,0.7); leaves2.position.y = 3.7;
    g.add(trunk, leaves, leaves2);
    g.position.set(x, 0, z);
    g.userData.keep = true;
    this.scene.add(g);
    return g;
  }
  // ---------- Entity creation ----------
  spawnEnemy(forceType=null) {
    const t = forceType || this.pickEnemyType();
    const def = this.enemyDef(t);
    const angle = Math.random() * Math.PI * 2;
    const dist = this.arenaRadius - 2 + rand(1, 6);
    const x = this.player.pos.x + Math.cos(angle) * dist;
    const z = this.player.pos.z + Math.sin(angle) * dist;
    const pos = new THREE.Vector3(clamp(x,-this.arenaRadius+1,this.arenaRadius-1),0,clamp(z,-this.arenaRadius+1,this.arenaRadius-1));

    const g = new THREE.Group();
    g.position.copy(pos);

    let bodyMat, headMat;
    if (t === "slime") { bodyMat = new THREE.MeshLambertMaterial({ map: makeSlimeTexture() }); headMat = bodyMat; }
    else if (t === "skeleton") { bodyMat = new THREE.MeshLambertMaterial({ map: makeBoneTexture() }); headMat = bodyMat; }
    else { bodyMat = new THREE.MeshLambertMaterial({ map: makeGolemTexture() }); headMat = bodyMat; }

    const body = new THREE.Mesh(new THREE.BoxGeometry(def.size[0], def.size[1], def.size[2]), bodyMat);
    body.position.y = def.size[1]/2;
    body.castShadow = true; body.receiveShadow = true;
    g.add(body);

    // eyes / face details
    if (t === "slime") {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.12,0.12,0.05), new THREE.MeshBasicMaterial({color:0x111111}));
      const e1 = eye.clone(); e1.position.set(-0.18, def.size[1]*0.62, def.size[2]/2+0.01); g.add(e1);
      const e2 = eye.clone(); e2.position.set(0.18, def.size[1]*0.62, def.size[2]/2+0.01); g.add(e2);
    } else if (t === "skeleton") {
      const head = new THREE.Mesh(new THREE.BoxGeometry(def.size[0]*0.7, def.size[0]*0.7, def.size[0]*0.7), headMat);
      head.position.y = def.size[1] + def.size[0]*0.35; head.castShadow = true; g.add(head);
      const armGeo = new THREE.BoxGeometry(0.18,0.7,0.18);
      const a1 = new THREE.Mesh(armGeo, bodyMat); a1.position.set(-def.size[0]*0.65, def.size[1]*0.7, 0); g.add(a1);
      const a2 = new THREE.Mesh(armGeo, bodyMat); a2.position.set(def.size[0]*0.65, def.size[1]*0.7, 0); g.add(a2);
    } else {
      const head = new THREE.Mesh(new THREE.BoxGeometry(def.size[0]*0.65, def.size[0]*0.55, def.size[0]*0.6), headMat);
      head.position.y = def.size[1] + def.size[0]*0.28; head.castShadow = true; g.add(head);
      const armGeo = new THREE.BoxGeometry(0.45,1.2,0.45);
      const a1 = new THREE.Mesh(armGeo, bodyMat); a1.position.set(-def.size[0]*0.7, def.size[1]*0.65, 0); g.add(a1);
      const a2 = new THREE.Mesh(armGeo, bodyMat); a2.position.set(def.size[0]*0.7, def.size[1]*0.65, 0); g.add(a2);
      const eyeMat = new THREE.MeshBasicMaterial({color:0xff8a50});
      const e1 = new THREE.Mesh(new THREE.BoxGeometry(0.14,0.14,0.05), eyeMat); e1.position.set(-0.2, def.size[1]+def.size[0]*0.28, def.size[0]*0.31); g.add(e1);
      const e2 = e1.clone(); e2.position.x = 0.2; g.add(e2);
    }

    const shadow = new THREE.Mesh(new THREE.CircleGeometry(def.radius*0.9, 12), new THREE.MeshBasicMaterial({color:0x000000, transparent:true, opacity:0.2}));
    shadow.rotation.x = -Math.PI/2; shadow.position.y = 0.02; g.add(shadow);

    this.world.add(g);
    this.enemies.push({
      type:t, mesh:g, body,
      pos:pos.clone(), vel:new THREE.Vector3(),
      hp:def.hp, maxHp:def.hp, speed:def.speed, radius:def.radius,
      damage:def.damage, xp:def.xp, score:def.score,
      hitFlash:0, dead:false, bob:Math.random()*Math.PI*2, squash:1
    });
  }

  enemyDef(type) {
    const waveMul = 1 + (this.wave - 1) * 0.08;
    if (type === "slime") return { hp: 26*waveMul, speed: 2.4+this.wave*0.03, radius:0.7, damage:8, xp:4, score:12, size:[0.9,0.7,0.9] };
    if (type === "skeleton") return { hp: 48*waveMul, speed: 2.9+this.wave*0.03, radius:0.8, damage:12, xp:7, score:22, size:[0.8,1.2,0.7] };
    if (type === "golem") return { hp: 180*waveMul, speed: 1.45+this.wave*0.015, radius:1.35, damage:20, xp:20, score:80, size:[1.8,1.8,1.6] };
    return { hp: 40, speed: 2.2, radius:0.8, damage:10, xp:5, score:10, size:[0.9,1,0.9] };
  }

  pickEnemyType() {
    const r = Math.random();
    if (this.wave < 2) return "slime";
    if (this.wave < 4) return r < 0.7 ? "slime" : "skeleton";
    if (this.wave < 7) return r < 0.45 ? "slime" : (r < 0.9 ? "skeleton" : "golem");
    return r < 0.25 ? "slime" : (r < 0.75 ? "skeleton" : "golem");
  }

  spawnCrystal(pos, value=1) {
    const g = new THREE.Group();
    g.position.copy(pos);
    g.position.y = 0.6;
    const mat = new THREE.MeshLambertMaterial({ color: 0x76f7ff, emissive: 0x2ad7ff, emissiveIntensity: 0.55 });
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), mat);
    gem.castShadow = true;
    g.add(gem);
    const glow = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), new THREE.MeshBasicMaterial({ color:0xa8fbff, transparent:true, opacity:0.35 }));
    g.add(glow);
    this.world.add(g);
    this.crystals.push({ mesh:g, gem, pos:g.position.clone(), vel:new THREE.Vector3(rand(-1,1),0,rand(-1,1)), value, bob:Math.random()*Math.PI*2, dead:false });
  }

  spawnParticles(pos, color=0xffcc66, count=10, spread=1, speed=4, up=2.5, size=0.18, life=0.7) {
    for (let i=0;i<count;i++) {
      const mat = new THREE.MeshBasicMaterial({ color, transparent:true, opacity:1 });
      const m = new THREE.Mesh(new THREE.BoxGeometry(size,size,size), mat);
      m.position.copy(pos);
      m.position.y += 0.4 + Math.random()*0.6;
      m.rotation.set(Math.random()*Math.PI,Math.random()*Math.PI,Math.random()*Math.PI);
      this.world.add(m);
      const vel = new THREE.Vector3((Math.random()-0.5)*spread*speed, Math.random()*up + 0.8, (Math.random()-0.5)*spread*speed);
      this.particles.push({ mesh:m, vel, life: life*(0.6+Math.random()*0.6), maxLife:life, spin:new THREE.Vector3(rand(-6,6),rand(-6,6),rand(-6,6)), dead:false });
    }
  }

  bindInput() {
    window.addEventListener("resize", () => this.onResize());
    window.addEventListener("keydown", (e) => this.onKeyDown(e));
    window.addEventListener("keyup", (e) => this.onKeyUp(e));
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && this.state === "playing") this.pauseGame();
    });

    const bind = (id, fn) => { const el = $(id); if (el) el.addEventListener("click", (e) => { e.preventDefault(); fn(); }); };
    bind("btn-play", () => { SFX.ensure(); this.startGame(); });
    bind("btn-restart", () => { SFX.ensure(); this.startGame(); });
    bind("btn-pause", () => this.togglePause());
    bind("btn-resume", () => this.resumeGame());
    bind("btn-pause-restart", () => { SFX.ensure(); this.startGame(); });
    bind("btn-pause-menu", () => this.goToMenu());
    bind("btn-gameover-menu", () => this.goToMenu());
    bind("btn-sound", () => {
      SFX.muted = !SFX.muted;
      const b = $("btn-sound");
      if (b) b.classList.toggle("is-muted", SFX.muted);
      if (!SFX.muted) SFX.ensure();
    });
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
    if (["ArrowUp","ArrowDown","ArrowLeft","ArrowRight","Space"].includes(k)) e.preventDefault();

    if (!this.audioUnlocked) { SFX.ensure(); this.audioUnlocked = true; }

    if (k === "Enter" && this.state === "menu") this.startGame();
    if ((k === "Enter" || k === "KeyR") && this.state === "gameover") this.startGame();
    if (k === "KeyP" || k === "Escape") {
      if (this.state === "playing") this.pauseGame();
      else if (this.state === "paused") this.resumeGame();
    }
    if (k === "KeyM") { SFX.muted = !SFX.muted; const b = $("btn-sound"); if (b) b.classList.toggle("is-muted", SFX.muted); }
    if (this.state === "levelup") {
      if (k === "Digit1" || k === "Numpad1") this.chooseUpgrade(0);
      if (k === "Digit2" || k === "Numpad2") this.chooseUpgrade(1);
      if (k === "Digit3" || k === "Numpad3") this.chooseUpgrade(2);
    }
  }
  onKeyUp(e) { this.keys[e.code] = false; }

  showScreen(id) {
    const screens = ["screen-menu", "screen-levelup", "screen-pause", "screen-gameover"];
    for (const s of screens) {
      const el = $(s);
      if (!el) continue;
      const on = s === id;
      el.classList.toggle("is-active", on);
      el.setAttribute("aria-hidden", on ? "false" : "true");
    }
    const hud = $("hud");
    const hudOn = id === null || id === "hud" || this.state === "playing" || this.state === "paused" || this.state === "levelup";
    if (hud) {
      hud.classList.toggle("is-active", this.state !== "menu");
      hud.setAttribute("aria-hidden", this.state === "menu" ? "true" : "false");
    }
  }

  setState(next) {
    this.state = next;
    if (next === "menu") this.showScreen("screen-menu");
    else if (next === "playing") this.showScreen(null);
    else if (next === "paused") this.showScreen("screen-pause");
    else if (next === "levelup") this.showScreen("screen-levelup");
    else if (next === "gameover") this.showScreen("screen-gameover");
  }

  resetRun(keepMenu = false) {
    this.clearEntities();
    this.time = 0;
    this.score = 0;
    this.kills = 0;
    this.wave = 1;
    this.spawnTimer = 1.2;
    this.bossTimer = 35;
    this.waveBannerTimer = 0;
    this.shake = 0;
    this.xpNeeded = 8;
    this.pendingLevelUps = 0;
    this.upgradeChoices = [];
    this.player = this.createPlayer();
    this.player.upgrades = [];
    this.updateHUD();
    this.hideBossBar();
    if (!keepMenu) this.spawnWave(5);
    else this.spawnWave(3);
  }

  clearEntities() {
    const kill = (obj) => {
      if (!obj) return;
      this.scene.remove(obj);
      obj.traverse((n) => {
        if (n.isMesh) {
          if (n.geometry) n.geometry.dispose();
          if (n.material) {
            if (Array.isArray(n.material)) n.material.forEach(m => { m.dispose(); });
            else { n.material.dispose(); }
          }
        }
      });
    };
    for (const e of this.enemies) kill(e.group);
    for (const c of this.crystals) kill(c.mesh);
    for (const p of this.particles) kill(p.mesh);
    this.enemies = [];
    this.crystals = [];
    this.particles = [];
    if (this.player && this.player.group) kill(this.player.group);
  }

  createPlayer() {
    const group = new THREE.Group();
    group.position.set(0, 0, 0);

    const bodyMat = new THREE.MeshLambertMaterial({ map: armorTex("#4b6288", "#89a6d4") });
    const darkMat = new THREE.MeshLambertMaterial({ color: 0x2f3445 });
    const skinMat = new THREE.MeshLambertMaterial({ map: faceTex() });
    const bootMat = new THREE.MeshLambertMaterial({ color: 0x5b3a28 });

    const torso = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.1, 0.7), bodyMat);
    torso.position.y = 1.45; torso.castShadow = true; torso.receiveShadow = true;
    group.add(torso);

    const belt = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.2, 0.75), darkMat);
    belt.position.y = 0.95; belt.castShadow = true;
    group.add(belt);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.72, 0.72), skinMat);
    head.position.y = 2.35; head.castShadow = true; head.receiveShadow = true;
    group.add(head);

    const hair = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.25, 0.78), new THREE.MeshLambertMaterial({ color: 0x5a3825 }));
    hair.position.y = 2.72; hair.castShadow = true;
    group.add(hair);

    const legGeo = new THREE.BoxGeometry(0.28, 0.85, 0.3);
    const leftLeg = new THREE.Mesh(legGeo, darkMat); leftLeg.position.set(-0.22, 0.42, 0); leftLeg.castShadow = true; group.add(leftLeg);
    const rightLeg = new THREE.Mesh(legGeo, darkMat); rightLeg.position.set(0.22, 0.42, 0); rightLeg.castShadow = true; group.add(rightLeg);

    const bootGeo = new THREE.BoxGeometry(0.32, 0.22, 0.42);
    const lb = new THREE.Mesh(bootGeo, bootMat); lb.position.set(-0.22, 0.1, 0.05); lb.castShadow = true; group.add(lb);
    const rb = new THREE.Mesh(bootGeo, bootMat); rb.position.set(0.22, 0.1, 0.05); rb.castShadow = true; group.add(rb);

    const armGeo = new THREE.BoxGeometry(0.24, 0.8, 0.24);
    const leftArm = new THREE.Mesh(armGeo, skinMat); leftArm.position.set(-0.7, 1.45, 0); leftArm.castShadow = true; group.add(leftArm);
    const rightArm = new THREE.Mesh(armGeo, skinMat); rightArm.position.set(0.7, 1.45, 0); rightArm.castShadow = true; group.add(rightArm);

    // Hammer
    const hammer = new THREE.Group();
    hammer.position.set(0.95, 1.35, 0.25);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.1, 6), new THREE.MeshLambertMaterial({ color: 0x8a5a2d }));
    handle.position.y = 0.9; handle.castShadow = true;
    hammer.add(handle);
    const headMat2 = new THREE.MeshLambertMaterial({ map: stoneTex() });
    const hammerHead = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.72, 0.72), headMat2);
    hammerHead.position.y = 1.95; hammerHead.castShadow = true; hammerHead.receiveShadow = true;
    hammer.add(hammerHead);
    const capMat = new THREE.MeshLambertMaterial({ color: 0xffcf6d });
    const cap1 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.76, 0.76), capMat); cap1.position.set(-0.58, 1.95, 0); hammer.add(cap1);
    const cap2 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.76, 0.76), capMat); cap2.position.set(0.58, 1.95, 0); hammer.add(cap2);
    const glow = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.18, 0.78), new THREE.MeshBasicMaterial({ color: 0xfff0a0, transparent: true, opacity: 0.18 }));
    glow.position.y = 1.95; hammer.add(glow);
    group.add(hammer);

    // Shadow blob
    const shadowBlob = new THREE.Mesh(new THREE.CircleGeometry(0.8, 16), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22 }));
    shadowBlob.rotation.x = -Math.PI / 2;
    shadowBlob.position.y = 0.02;
    group.add(shadowBlob);

    this.scene.add(group);

    return {
      group, torso, head, hair, leftLeg, rightLeg, leftArm, rightArm, hammer, shadowBlob,
      pos: new THREE.Vector3(0, 0, 0),
      vel: new THREE.Vector3(0, 0, 0),
      dir: new THREE.Vector3(0, 0, 1),
      hp: 100, maxHp: 100, xp: 0, level: 1,
      radius: 0.9,
      moveSpeed: 8.2,
      attackRange: 3.1,
      attackCooldown: 0.78,
      attackTimer: 0.2,
      attackAnim: 0,
      damageMult: 1,
      hammerScale: 1,
      invuln: 0,
      hurtFlash: 0,
      bob: 0,
      alive: true,
      upgrades: []
    };
  }

  refreshHammerScale() {
    if (!this.player || !this.player.hammer) return;
    const s = this.player.hammerScale;
    this.player.hammer.scale.set(s, s, s);
  }

  startGame() {
    this.resetRun(false);
    this.setState("playing");
    this.showWaveBanner("ВОЛНА 1", "Твари лезут из чащи!", false);
    SFX.ensure();
  }

  pauseGame() {
    if (this.state !== "playing") return;
    this.setState("paused");
    $("pause-time").textContent = this.formatTime(this.time);
    $("pause-level").textContent = String(this.player.level);
    $("pause-kills").textContent = String(this.kills);
  }

  resumeGame() {
    if (this.state !== "paused") return;
    this.setState("playing");
  }

  togglePause() {
    if (this.state === "playing") this.pauseGame();
    else if (this.state === "paused") this.resumeGame();
  }

  goToMenu() {
    this.resetRun(true);
    this.setState("menu");
    this.updateMenuBest();
  }

  gameOver() {
    if (this.state === "gameover") return;
    this.player.alive = false;
    this.setState("gameover");
    SFX.die();
    const isNew = this.saveBest();
    $("result-score").textContent = String(this.score);
    $("result-time").textContent = this.formatTime(this.time);
    $("result-level").textContent = String(this.player.level);
    $("result-kills").textContent = String(this.kills);
    const best = this.best;
    $("gameover-best").textContent = best ? `Лучший забег: ${best.score} очков • ${this.formatTime(best.time)} • ур. ${best.level}` : "";
    const nr = $("new-record");
    if (nr) nr.hidden = !isNew;
    const build = $("result-build");
    if (build) {
      build.innerHTML = "";
      const chips = this.getBuildSummary();
      if (!chips.length) {
        const span = document.createElement("span");
        span.className = "result-chip is-empty";
        span.textContent = "Чистый забег без улучшений";
        build.appendChild(span);
      } else {
        for (const c of chips) {
          const span = document.createElement("span");
          span.className = "result-chip";
          span.style.setProperty("--chip-color", c.color);
          span.innerHTML = `<span class="chip-ico">✦</span>${c.name} <span class="chip-lv">x${c.count}</span>`;
          build.appendChild(span);
        }
      }
    }
    this.updateMenuBest();
  }

  updateMenuBest() {
    const el = $("menu-record-value");
    if (!el) return;
    if (!this.best) { el.textContent = "Пока пусто — самое время начать"; return; }
    el.textContent = `${this.best.score} очков • ${this.formatTime(this.best.time)} • ур. ${this.best.level}`;
  }

  getBuildSummary() {
    const map = new Map();
    for (const id of (this.player?.upgrades || [])) {
      const def = LEVELUP_CARDS.find(c => c.id === id);
      if (!def) continue;
      const prev = map.get(id) || { id, name: def.name, color: def.color, count: 0 };
      prev.count++; map.set(id, prev);
    }
    return [...map.values()];
  }

  // ---------------- spawning ----------------
  enemyDef(type) {
    if (type === "slime") return { type, name:"Слизень", hp: 26, speed: 2.8, radius: 0.75, xp: 2, score: 12, dmg: 8, color:"#72d65a", dark:"#3d8a33", scale:0.9 };
    if (type === "skeleton") return { type, name:"Скелет", hp: 44, speed: 2.35, radius: 0.85, xp: 3, score: 18, dmg: 10, color:"#d8d3c8", dark:"#8f8a82", scale:1.0 };
    if (type === "golem") return { type, name:"Голем", hp: 220, speed: 1.45, radius: 1.45, xp: 12, score: 90, dmg: 18, color:"#8a8f98", dark:"#5b616a", scale:1.7, boss:true };
    return this.enemyDef("slime");
  }

  makeEnemy(type, pos) {
    const def = this.enemyDef(type);
    const g = new THREE.Group();
    g.position.copy(pos);

    const mat = new THREE.MeshLambertMaterial({ map: monsterTex(def.color, def.dark) });
    const dark = new THREE.MeshLambertMaterial({ color: def.dark });

    if (type === "slime") {
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.9, 1.1), mat);
      body.position.y = 0.45; body.castShadow = true; body.receiveShadow = true; g.add(body);
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.35, 0.8), mat);
      top.position.y = 1.0; top.castShadow = true; g.add(top);
      const eye1 = new THREE.Mesh(new THREE.BoxGeometry(0.12,0.12,0.1), new THREE.MeshBasicMaterial({color:0x1a1a1a}));
      eye1.position.set(-0.2,0.62,0.56); g.add(eye1);
      const eye2 = eye1.clone(); eye2.position.x = 0.2; g.add(eye2);
    } else if (type === "skeleton") {
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.1, 0.5), mat);
      torso.position.y = 1.25; torso.castShadow = true; g.add(torso);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.65,0.65,0.65), mat);
      head.position.y = 2.15; head.castShadow = true; g.add(head);
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff4a5a });
      const e1 = new THREE.Mesh(new THREE.BoxGeometry(0.12,0.12,0.08), eyeMat); e1.position.set(-0.15,2.18,0.34); g.add(e1);
      const e2 = e1.clone(); e2.position.x = 0.15; g.add(e2);
      const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.7,0.25,0.45), dark); pelvis.position.y = 0.68; pelvis.castShadow = true; g.add(pelvis);
      const legGeo = new THREE.BoxGeometry(0.18,0.75,0.18);
      const l1 = new THREE.Mesh(legGeo, mat); l1.position.set(-0.2,0.35,0); l1.castShadow = true; g.add(l1);
      const l2 = new THREE.Mesh(legGeo, mat); l2.position.set(0.2,0.35,0); l2.castShadow = true; g.add(l2);
      const armGeo = new THREE.BoxGeometry(0.16,0.8,0.16);
      const a1 = new THREE.Mesh(armGeo, mat); a1.position.set(-0.6,1.25,0); a1.rotation.z = 0.35; a1.castShadow = true; g.add(a1);
      const a2 = new THREE.Mesh(armGeo, mat); a2.position.set(0.6,1.25,0); a2.rotation.z = -0.35; a2.castShadow = true; g.add(a2);
    } else { // golem
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.7, 1.2), mat);
      body.position.y = 1.55; body.castShadow = true; body.receiveShadow = true; g.add(body);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.9,0.7,0.8), mat);
      head.position.y = 2.75; head.castShadow = true; g.add(head);
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffb35a });
      const e1 = new THREE.Mesh(new THREE.BoxGeometry(0.18,0.12,0.08), eyeMat); e1.position.set(-0.2,2.78,0.42); g.add(e1);
      const e2 = e1.clone(); e2.position.x = 0.2; g.add(e2);
      const armGeo = new THREE.BoxGeometry(0.55,1.5,0.55);
      const a1 = new THREE.Mesh(armGeo, dark); a1.position.set(-1.25,1.35,0); a1.castShadow = true; g.add(a1);
      const a2 = new THREE.Mesh(armGeo, dark); a2.position.set(1.25,1.35,0); a2.castShadow = true; g.add(a2);
      const legGeo = new THREE.BoxGeometry(0.55,1.0,0.6);
      const l1 = new THREE.Mesh(legGeo, dark); l1.position.set(-0.45,0.5,0); l1.castShadow = true; g.add(l1);
      const l2 = new THREE.Mesh(legGeo, dark); l2.position.set(0.45,0.5,0); l2.castShadow = true; g.add(l2);
      const rune = new THREE.Mesh(new THREE.BoxGeometry(0.5,0.5,0.1), new THREE.MeshBasicMaterial({ color:0x8ff7ff }));
      rune.position.set(0,1.55,0.62); g.add(rune);
    }

    // shadow blob
    const blob = new THREE.Mesh(new THREE.CircleGeometry(def.radius * 0.9, 14), new THREE.MeshBasicMaterial({ color:0x000000, transparent:true, opacity:0.18 }));
    blob.rotation.x = -Math.PI/2; blob.position.y = 0.02; g.add(blob);

    g.scale.setScalar(def.scale);
    this.scene.add(g);

    return {
      group: g,
      type,
      def,
      pos: pos.clone(),
      vel: new THREE.Vector3(),
      hp: def.hp,
      maxHp: def.hp,
      radius: def.radius * def.scale,
      speed: def.speed * (1 + this.wave * 0.015),
      dmg: def.dmg,
      xp: def.xp,
      score: def.score,
      alive: true,
      hitFlash: 0,
      attackCd: rand(0.2, 0.8),
      wobble: rand(0, Math.PI * 2),
      deadTime: 0,
    };
  }

  spawnEnemy(type) {
    const a = rand(0, Math.PI * 2);
    const r = rand(this.arenaRadius - 2, this.arenaRadius + 7);
    const pos = new THREE.Vector3(Math.cos(a)*r, 0, Math.sin(a)*r);
    // Keep away from player a bit
    if (this.player && pos.distanceTo(this.player.pos) < 8) {
      pos.set(this.player.pos.x + Math.cos(a)*12, 0, this.player.pos.z + Math.sin(a)*12);
    }
    const e = this.makeEnemy(type, pos);
    this.enemies.push(e);
    return e;
  }

  spawnWave(count = 4) {
    for (let i = 0; i < count; i++) {
      const type = this.pickEnemyType();
      this.spawnEnemy(type);
    }
  }

  pickEnemyType() {
    const w = this.wave;
    const r = Math.random();
    if (w < 2) return "slime";
    if (w < 4) return r < 0.7 ? "slime" : "skeleton";
    if (w < 6) return r < 0.45 ? "slime" : "skeleton";
    return r < 0.28 ? "slime" : (r < 0.82 ? "skeleton" : "golem");
  }

  spawnBoss() {
    const boss = this.spawnEnemy("golem");
    boss.hp = Math.round(boss.hp * (1 + this.wave * 0.08));
    boss.maxHp = boss.hp;
    boss.speed *= 0.95;
    boss.score += 120;
    boss.xp += 10;
    boss.isBoss = true;
    boss.group.scale.multiplyScalar(1.15);
    boss.radius *= 1.15;
    this.showBossBar(boss);
    this.showWaveBanner("БОСС!", "Древний голем вышел из чащи", true);
    SFX.bonk();
  }

  // ---------------- update loop ----------------
  loop = () => {
    requestAnimationFrame(this.loop);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.update(dt);
    this.renderer.render(this.scene, this.camera);
  };

  update(dt) {
    if (this.state === "menu") {
      this.menuCamAngle += dt * 0.18;
      const r = 26;
      this.camera.position.set(Math.cos(this.menuCamAngle)*r, 18 + Math.sin(this.menuCamAngle*0.6)*1.5, Math.sin(this.menuCamAngle)*r);
      this.camera.lookAt(0, 1.5, 0);
      if (this.player && this.player.group) {
        this.player.group.visible = true;
        this.player.group.position.set(0, 0, 0);
        this.player.group.rotation.y = this.menuCamAngle + Math.PI;
        this.player.hammer.rotation.z = Math.sin(performance.now()*0.002) * 0.25;
      }
      // Idle enemies in menu for vibe
      this.updateEnemies(dt, true);
      this.updateCrystals(dt, true);
      this.updateParticles(dt);
      return;
    }

    if (this.state === "paused" || this.state === "levelup" || this.state === "gameover") {
      // keep subtle camera shake decay and render only
      this.shake = Math.max(0, this.shake - dt * 4);
      return;
    }

    if (this.state !== "playing") return;

    this.time += dt;
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.wave += 1;
      const count = 3 + Math.min(10, Math.floor(this.wave * 0.8));
      this.spawnWave(count);
      this.spawnTimer = clamp(3.2 - this.wave * 0.06, 1.2, 3.2);
      this.showWaveBanner(`ВОЛНА ${this.wave}`, pick([
        "Твари почуяли запах героя.",
        "Им всё ещё мало.",
        "Бей сильнее.",
        "Орда становится злее!",
        "Кто-то позвал подкрепление."
      ]), false);
      if (this.wave % 3 === 0) this.spawnEnemy("golem");
    }

    this.bossTimer -= dt;
    if (this.bossTimer <= 0) {
      this.spawnBoss();
      this.bossTimer = 45;
    }

    this.updatePlayer(dt);
    this.updateEnemies(dt, false);
    this.updateCrystals(dt, false);
    this.updateParticles(dt);
    this.updateCamera(dt);
    this.updateHUD();

    if (this.player.hp <= 0) this.gameOver();
  }

  updatePlayer(dt) {
    const p = this.player;
    if (!p || !p.alive) return;

    // Input relative to camera (isometric-ish)
    const up = (this.keys["KeyW"] || this.keys["ArrowUp"]) ? 1 : 0;
    const down = (this.keys["KeyS"] || this.keys["ArrowDown"]) ? 1 : 0;
    const left = (this.keys["KeyA"] || this.keys["ArrowLeft"]) ? 1 : 0;
    const right = (this.keys["KeyD"] || this.keys["ArrowRight"]) ? 1 : 0;
    let ix = right - left;
    let iz = down - up;

    // Map to world using camera yaw around Y
    const camDir = new THREE.Vector3();
    this.camera.getWorldDirection(camDir);
    camDir.y = 0; camDir.normalize();
    const camRight = new THREE.Vector3().crossVectors(camDir, new THREE.Vector3(0,1,0)).normalize().multiplyScalar(-1);
    // Simpler: fixed isometric mapping matching camera angle
    // For our camera (+x,+y,+z) looking at origin, screen-up corresponds to (-x,0,-z).
    const move = new THREE.Vector3(0,0,0);
    // Use fixed basis aligned with camera projection for intuitive WASD
    const forward = new THREE.Vector3(-1,0,-1).normalize();
    const rightV = new THREE.Vector3(1,0,-1).normalize();
    move.addScaledVector(forward, up - down);
    move.addScaledVector(rightV, right - left);

    if (move.lengthSq() > 0) {
      move.normalize();
      p.vel.x = move.x * p.moveSpeed;
      p.vel.z = move.z * p.moveSpeed;
      // face move direction
      const targetYaw = Math.atan2(move.x, move.z);
      let dyaw = targetYaw - p.group.rotation.y;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      p.group.rotation.y += dyaw * Math.min(1, dt * 12);
      p.bob += dt * 10;
    } else {
      p.vel.x = lerp(p.vel.x, 0, Math.min(1, dt * 10));
      p.vel.z = lerp(p.vel.z, 0, Math.min(1, dt * 10));
      p.bob += dt * 2;
    }

    p.pos.x += p.vel.x * dt;
    p.pos.z += p.vel.z * dt;

    // arena bounds
    const len = Math.hypot(p.pos.x, p.pos.z);
    const maxR = this.arenaRadius - 0.8;
    if (len > maxR) {
      const s = maxR / len;
      p.pos.x *= s; p.pos.z *= s;
    }

    p.group.position.set(p.pos.x, 0, p.pos.z);

    // walk bob
    const moving = Math.hypot(p.vel.x, p.vel.z) > 0.4;
    const bob = Math.sin(p.bob) * (moving ? 0.08 : 0.02);
    p.torso.position.y = 1.45 + bob;
    p.head.position.y = 2.35 + bob * 1.1;
    p.hair.position.y = 2.72 + bob * 1.1;
    p.leftArm.position.y = 1.45 + bob * 0.8;
    p.rightArm.position.y = 1.45 + bob * 0.8;
    p.leftLeg.scale.y = 1 + Math.sin(p.bob) * (moving ? 0.12 : 0.02);
    p.rightLeg.scale.y = 1 - Math.sin(p.bob) * (moving ? 0.12 : 0.02);
    p.leftLeg.position.y = 0.42;
    p.rightLeg.position.y = 0.42;

    // attack cooldown / animation
    p.attackTimer -= dt;
    if (p.attackAnim > 0) {
      p.attackAnim -= dt;
      const t = 1 - clamp(p.attackAnim / 0.22, 0, 1);
      const swing = Math.sin(t * Math.PI);
      p.hammer.rotation.x = -0.6 + swing * 1.9;
      p.hammer.rotation.z = -0.1 + swing * 0.2;
      p.hammer.position.y = 1.35 + swing * 0.15;
    } else {
      p.hammer.rotation.x = lerp(p.hammer.rotation.x, -0.25, dt * 8);
      p.hammer.rotation.z = lerp(p.hammer.rotation.z, 0, dt * 8);
      p.hammer.position.y = lerp(p.hammer.position.y, 1.35, dt * 8);
    }

    if (p.attackTimer <= 0) {
      this.performAttack();
    }

    // hurt flash
    if (p.hurtFlash > 0) {
      p.hurtFlash -= dt;
      const on = Math.sin(p.hurtFlash * 40) > 0;
      p.torso.material.emissive = new THREE.Color(on ? 0xff3333 : 0x000000);
      p.head.material.emissive = new THREE.Color(on ? 0xff3333 : 0x000000);
    } else {
      p.torso.material.emissive = new THREE.Color(0x000000);
      p.head.material.emissive = new THREE.Color(0x000000);
    }

    if (p.invuln > 0) p.invuln -= dt;
  }

  performAttack() {
    const p = this.player;
    const range = p.attackRange;
    let hitAny = false;
    let killedAny = false;

    // Find targets in radius in front/around (circle attack feels good)
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const dx = e.pos.x - p.pos.x;
      const dz = e.pos.z - p.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= range + e.radius) {
        hitAny = true;
        const dmg = Math.round((12 + p.level * 2) * p.damageMult);
        e.hp -= dmg;
        e.hitFlash = 0.12;
        // knockback
        const nx = dist > 0.001 ? dx / dist : (Math.random()-0.5);
        const nz = dist > 0.001 ? dz / dist : (Math.random()-0.5);
        const kb = 8 + p.attackRange * 0.8;
        e.vel.x += nx * kb;
        e.vel.z += nz * kb;
        // squash/stretch "bonk"
        e.group.scale.setScalar(e.def.scale * 1.15);
        e.group.scale.y = e.def.scale * 0.72;
        this.spawnHitParticles(e.pos.x, 0.8, e.pos.z, e.def.color, 6);
        this.spawnFloatingText(e.pos.x, 1.6, e.pos.z, String(dmg), false);
        if (e.hp <= 0) {
          this.killEnemy(e);
          killedAny = true;
        }
      }
    }

    p.attackTimer = p.attackCooldown;
    p.attackAnim = 0.22;
    if (hitAny) {
      this.shake = Math.max(this.shake, killedAny ? 0.45 : 0.2);
      SFX.bonk();
    } else {
      // small whoosh feel by subtle anim only; no spam sound
    }
  }

  updateEnemies(dt, idleOnly) {
    const p = this.player;
    for (const e of this.enemies) {
      if (!e.alive) {
        // death pop animation
        e.deadTime += dt;
        const t = clamp(e.deadTime / 0.25, 0, 1);
        e.group.scale.setScalar(e.def.scale * (1 - t));
        e.group.position.y = -t * 0.3;
        continue;
      }

      // wobble
      e.wobble += dt * 6;

      // movement toward player
      if (p && p.alive && !idleOnly) {
        const dx = p.pos.x - e.pos.x;
        const dz = p.pos.z - e.pos.z;
        const dist = Math.hypot(dx, dz) || 0.001;
        const nx = dx / dist;
        const nz = dz / dist;

        // desired velocity toward player
        const desiredX = nx * e.speed;
        const desiredZ = nz * e.speed;
        // blend with knockback velocity
        e.vel.x = lerp(e.vel.x, desiredX, Math.min(1, dt * 2.2));
        e.vel.z = lerp(e.vel.z, desiredZ, Math.min(1, dt * 2.2));

        e.pos.x += e.vel.x * dt;
        e.pos.z += e.vel.z * dt;

        // face player
        e.group.rotation.y = Math.atan2(nx, nz);

        // touch damage
        const touchDist = dist;
        if (touchDist < e.radius + p.radius) {
          e.attackCd -= dt;
          if (e.attackCd <= 0) {
            this.damagePlayer(e.dmg);
            e.attackCd = 0.7;
            // push enemy back a bit
            e.vel.x -= nx * 4;
            e.vel.z -= nz * 4;
          }
        } else {
          e.attackCd -= dt * 0.5;
        }
      } else {
        // idle/menu wander
        e.group.rotation.y += dt * 0.3;
        e.pos.x += Math.sin(e.wobble * 0.3) * dt * 0.2;
        e.pos.z += Math.cos(e.wobble * 0.3) * dt * 0.2;
      }

      // bounds
      const len = Math.hypot(e.pos.x, e.pos.z);
      const maxR = this.arenaRadius + 1;
      if (len > maxR) { const s = maxR/len; e.pos.x *= s; e.pos.z *= s; }

      // bob animation
      const bob = Math.sin(e.wobble) * 0.08;
      e.group.position.set(e.pos.x, Math.max(0, bob), e.pos.z);
      // recover squash
      e.group.scale.x = lerp(e.group.scale.x, e.def.scale, dt * 8);
      e.group.scale.y = lerp(e.group.scale.y, e.def.scale, dt * 8);
      e.group.scale.z = lerp(e.group.scale.z, e.def.scale, dt * 8);

      // hit flash
      if (e.hitFlash > 0) {
        e.hitFlash -= dt;
        e.group.traverse((n) => { if (n.isMesh && n.material && n.material.color) n.material.emissive && n.material.emissive.setHex(0xff6666); });
      } else {
        e.group.traverse((n) => { if (n.isMesh && n.material && n.material.emissive) n.material.emissive.setHex(0x000000); });
      }
    }

    // cleanup dead enemies after pop
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e.alive && e.deadTime > 0.28) {
        this.scene.remove(e.group);
        e.group.traverse((n) => { if (n.isMesh) { n.geometry?.dispose?.(); n.material?.dispose?.(); } });
        this.enemies.splice(i, 1);
      }
    }

    // update boss bar
    this.updateBossBar();
  }

  damagePlayer(amount) {
    const p = this.player;
    if (!p || !p.alive || p.invuln > 0 || this.state !== "playing") return;
    p.hp -= amount;
    p.hurtFlash = 0.25;
    p.invuln = 0.45;
    this.shake = Math.max(this.shake, 0.35);
    SFX.hurt();
    this.showDamageFlash();
    this.spawnFloatingText(p.pos.x, 2.2, p.pos.z, "-" + amount, true);
    if (p.hp <= 0) {
      p.hp = 0;
      this.updateHUD();
      // death explosion
      this.spawnHitParticles(p.pos.x, 1, p.pos.z, "#ff6b6b", 16);
    }
  }

  killEnemy(e) {
    if (!e.alive) return;
    e.alive = false;
    e.deadTime = 0;
    this.kills++;
    this.score += e.score;
    SFX.hit();
    this.spawnHitParticles(e.pos.x, 0.8, e.pos.z, e.def.color, 10);
    this.spawnCrystal(e.pos.x, e.pos.z, e.xp);
    if (e.isBoss) this.hideBossBar();
  }

  spawnCrystal(x, z, value) {
    const geo = new THREE.OctahedronGeometry(0.28, 0);
    const mat = new THREE.MeshLambertMaterial({ color: 0x7df0ff, emissive: 0x2ad0ff, emissiveIntensity: 0.9 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, 0.55, z);
    mesh.castShadow = true;
    this.scene.add(mesh);
    const glow = new THREE.PointLight(0x5de8ff, 0.8, 4);
    glow.position.y = 0.2;
    mesh.add(glow);
    this.crystals.push({ mesh, pos: mesh.position, value, vel: new THREE.Vector3(rand(-1,1), 0, rand(-1,1)), bob: rand(0,Math.PI*2), dead:false });
  }

  updateCrystals(dt, idleOnly) {
    const p = this.player;
    for (const c of this.crystals) {
      if (c.dead) continue;
      c.bob += dt * 4;
      c.mesh.rotation.y += dt * 2.5;
      c.mesh.position.y = 0.55 + Math.sin(c.bob) * 0.12;

      if (!idleOnly && p && p.alive) {
        const dx = p.pos.x - c.mesh.position.x;
        const dz = p.pos.z - c.mesh.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 4.2) {
          const pull = (1 - dist / 4.2) * 18;
          c.mesh.position.x += (dx / (dist || 1)) * pull * dt;
          c.mesh.position.z += (dz / (dist || 1)) * pull * dt;
        }
        if (dist < 1.0) {
          c.dead = true;
          this.collectCrystal(c.value);
        }
      }
    }
    for (let i = this.crystals.length - 1; i >= 0; i--) {
      if (this.crystals[i].dead) {
        const c = this.crystals[i];
        this.scene.remove(c.mesh);
        c.mesh.traverse((n)=>{ if(n.isMesh){ n.geometry?.dispose?.(); n.material?.dispose?.(); }});
        this.crystals.splice(i, 1);
      }
    }
  }

  collectCrystal(value) {
    const p = this.player;
    p.xp += value;
    this.score += value * 2;
    SFX.pickup();
    this.spawnFloatingText(p.pos.x, 2.0, p.pos.z, `+${value}xp`, false, true);
    while (p.xp >= this.xpNeeded) {
      p.xp -= this.xpNeeded;
      p.level += 1;
      this.xpNeeded = Math.round(this.xpNeeded * 1.35 + 2);
      this.pendingLevelUps++;
    }
    if (this.pendingLevelUps > 0 && this.state === "playing") {
      this.openLevelUp();
    }
  }

  openLevelUp() {
    if (this.state !== "playing") return;
    this.pendingLevelUps--;
    this.setState("levelup");
    SFX.level();
    const box = $("upgrade-cards");
    if (!box) return;
    box.innerHTML = "";
    const pool = [...LEVELUP_CARDS];
    // shuffle
    for (let i = pool.length - 1; i > 0; i--) { const j = (Math.random()*(i+1))|0; [pool[i],pool[j]]=[pool[j],pool[i]]; }
    this.upgradeChoices = pool.slice(0,3);
    const labels = ["Обычное","Редкое","Эпик"];
    this.upgradeChoices.forEach((card, idx) => {
      const btn = document.createElement("button");
      btn.className = `upgrade-card rarity-${idx===2?"epic":idx===1?"rare":"common"}`;
      btn.style.setProperty("--delay", `${idx*0.07}s`);
      btn.innerHTML = `
        <div class="card-top">
          <div class="card-icon" style="color:${card.color}"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M13 2 4 14h6l-1 8 9-12h-6z"/></svg></div>
          <div class="card-meta"><span class="card-rarity">${labels[idx]||"Дар"}</span><span class="card-key">${idx+1}</span></div>
        </div>
        <h3 class="card-title">${card.name}</h3>
        <p class="card-desc">${card.desc}</p>
        <div class="card-footer"><span>Взять дар</span><span class="card-pips">${[0,1,2].map(i=>`<span class="card-pip ${i<=idx?'is-on':''}"></span>`).join('')}</span></div>
      `;
      btn.addEventListener("click", () => this.chooseUpgrade(idx));
      box.appendChild(btn);
    });
    $("levelup-number").textContent = String(this.player.level);
  }

  chooseUpgrade(idx) {
    if (this.state !== "levelup") return;
    const card = this.upgradeChoices[idx];
    if (!card) return;
    card.apply(this);
    this.player.upgrades = this.player.upgrades || [];
    this.player.upgrades.push(card.id);
    this.spawnFloatingText(this.player.pos.x, 2.2, this.player.pos.z, card.name, false);
    SFX.pickup();

    if (this.pendingLevelUps > 0) {
      // open next
      this.setState("playing"); // briefly switch so openLevelUp guard passes
      this.openLevelUp();
      return;
    }
    this.setState("playing");
  }

  spawnHitParticles(x, y, z, color = "#ffcc66", count = 8) {
    for (let i = 0; i < count; i++) {
      const size = rand(0.12, 0.28);
      const geo = new THREE.BoxGeometry(size, size, size);
      const mat = new THREE.MeshLambertMaterial({ color: new THREE.Color(color), emissive: new THREE.Color(color), emissiveIntensity: 0.2 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x + rand(-0.2,0.2), y + rand(-0.1,0.3), z + rand(-0.2,0.2));
      mesh.castShadow = true;
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(rand(-4,4), rand(2,6), rand(-4,4)),
        life: rand(0.35, 0.8),
        maxLife: 0,
        rot: new THREE.Vector3(rand(-8,8), rand(-8,8), rand(-8,8))
      });
      this.particles[this.particles.length-1].maxLife = this.particles[this.particles.length-1].life;
    }
  }

  updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.vel.y -= 14 * dt;
      p.mesh.position.x += p.vel.x * dt;
      p.mesh.position.y += p.vel.y * dt;
      p.mesh.position.z += p.vel.z * dt;
      p.mesh.rotation.x += p.rot.x * dt;
      p.mesh.rotation.y += p.rot.y * dt;
      if (p.mesh.position.y < 0.1) { p.mesh.position.y = 0.1; p.vel.y *= -0.35; p.vel.x *= 0.7; p.vel.z *= 0.7; }
      const t = clamp(p.life / (p.maxLife || 0.6), 0, 1);
      p.mesh.scale.setScalar(Math.max(0.05, t));
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        p.mesh.geometry?.dispose?.();
        p.mesh.material?.dispose?.();
        this.particles.splice(i, 1);
      }
    }
  }

  updateCamera(dt) {
    const p = this.player;
    if (!p) return;
    const target = new THREE.Vector3(p.pos.x, 0, p.pos.z);
    const desired = new THREE.Vector3(target.x + 14, 19, target.z + 14);
    this.camera.position.lerp(desired, 1 - Math.pow(0.001, dt));
    const look = new THREE.Vector3(target.x, 1.2, target.z);

    // shake
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 1.8);
      const s = this.shake * 0.6;
      this.camera.position.x += (Math.random() - 0.5) * s;
      this.camera.position.y += (Math.random() - 0.5) * s;
      this.camera.position.z += (Math.random() - 0.5) * s;
    }

    this.camera.lookAt(look);
    // keep sun following player for shadows
    this.sun.position.set(p.pos.x + 18, 28, p.pos.z + 14);
    this.sun.target.position.set(p.pos.x, 0, p.pos.z);
    this.sun.target.updateMatrixWorld();
  }

  // ---------------- UI ----------------
  formatTime(t) {
    const m = Math.floor(t / 60);
    const s = Math.floor(t % 60);
    return `${String(m).padStart(2,"0")}:${String(s).padStart(2,"0")}`;
  }

  updateHUD() {
    if (!this.player) return;
    const p = this.player;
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
    const timer = $("hud-timer"); if (timer) timer.textContent = this.formatTime(this.time);
    const wave = $("wave-label"); if (wave) wave.textContent = `ВОЛНА ${this.wave}`;

    // low hp vignette
    const low = $("low-hp");
    if (low) low.classList.toggle("is-low", hpPct < 28 && this.state === "playing");

    // build chips
    const buildList = $("build-list");
    if (buildList) {
      const summary = this.getBuildSummary();
      buildList.innerHTML = "";
      if (!summary.length) {
        buildList.innerHTML = `<span class="build-empty"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2.5 5 5.5.8-4 3.9.9 5.6-4.9-2.6-4.9 2.6.9-5.6-4-3.9 5.5-.8z"/></svg>Пока пусто — выбери первый дар</span>`;
      } else {
        for (const item of summary) {
          const el = document.createElement("span");
          el.className = "build-chip";
          el.style.setProperty("--chip-color", item.color);
          el.innerHTML = `<span class="chip-ico"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M13 2 4 14h6l-1 8 9-12h-6z"/></svg></span>${item.name}<span class="chip-lv">x${item.count}</span>`;
          buildList.appendChild(el);
        }
      }
    }
  }

  showWaveBanner(kicker, sub, boss = false) {
    const b = $("wave-banner");
    if (!b) return;
    $("banner-kicker").textContent = boss ? "ОПАСНОСТЬ" : "ВОЛНА";
    $("banner-title").textContent = kicker.replace("ВОЛНА ", "");
    $("banner-sub").textContent = sub;
    b.classList.toggle("is-boss", !!boss);
    b.classList.remove("is-visible");
    // restart animation
    void b.offsetWidth;
    b.classList.add("is-visible");
  }

  showBossBar(enemy) {
    const bar = $("boss-bar");
    if (!bar) return;
    bar.classList.add("is-active");
    $("boss-name").textContent = "ДРЕВНИЙ ГОЛЕМ";
    this.updateBossBar(enemy);
  }
  hideBossBar() {
    const bar = $("boss-bar");
    if (bar) bar.classList.remove("is-active");
  }
  updateBossBar(forced) {
    const bar = $("boss-bar");
    if (!bar || !bar.classList.contains("is-active")) return;
    const boss = forced || this.enemies.find(e => e.alive && e.isBoss);
    if (!boss) { this.hideBossBar(); return; }
    const pct = clamp((boss.hp / boss.maxHp) * 100, 0, 100);
    const fill = $("boss-fill"); if (fill) fill.style.width = pct + "%";
    const txt = $("boss-hp-text"); if (txt) txt.textContent = Math.ceil(pct) + "%";
  }

  showDamageFlash() {
    const el = $("damage-flash");
    if (!el) return;
    el.classList.remove("is-hit");
    void el.offsetWidth;
    el.classList.add("is-hit");
  }

  spawnFloatingText(x, y, z, text, hurt = false, xp = false) {
    // Project 3D position to screen
    const v = new THREE.Vector3(x, y, z);
    v.project(this.camera);
    const sx = (v.x * 0.5 + 0.5) * window.innerWidth;
    const sy = (-v.y * 0.5 + 0.5) * window.innerHeight;
    const el = document.createElement("div");
    el.className = "float-text" + (hurt ? " is-hurt" : xp ? " is-xp" : " is-crit");
    el.textContent = text;
    el.style.left = sx + "px";
    el.style.top = sy + "px";
    el.style.setProperty("--dx", `${rand(-24,24)}px`);
    el.style.setProperty("--dy", `${rand(-90,-55)}px`);
    el.style.setProperty("--tilt", `${rand(-10,10)}deg`);
    $("fx-layer")?.appendChild(el);
    setTimeout(() => el.remove(), 900);
  }
}

const game = new Game();
game.init();
