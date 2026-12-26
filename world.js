/* ==========================================================================
   BONKFELL — мир и графика: средневековый городок в духе Go Next!
   Переопределяет только рендерер, сцену, карту (buildWorld), деревья и мини-карту.
   Модели героев, врагов, предметов и оружия не затрагиваются.
   ========================================================================== */
"use strict";

(function () {
  const TAU_W = Math.PI * 2;
  const R_WALL = 70.0;      // осевая линия кольцевой стены (арена x2)
  const WALL_H = 4.75;
  const WALL_T = 1.7;
  const WALL_SEGS = 166;
  const PATH_ANGLES = [0, Math.PI / 2, Math.PI, Math.PI * 1.5];
  const PATH_W = 3.8;
  const PATH_END = 70.4;
  const PLAZA_R = 10.8;
  const GATE_ANGLE = 4.2 / R_WALL; // проём стены под ворота (в радианах)
  const MAP_R = 78.5;       // радиус карты в метрах для мини-карты

  const TEX = {};           // текстуры мира
  const MAT = {};           // материалы мира (не входят в Assets.mat / sharedMats)
  const GEO = {};           // геометрии мира
  let inited = false;

  /* ------------------------------ Утилиты ------------------------------ */
  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  const hs = (x, y) => {
    const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };

  function tex(key, w, h, draw, opts) {
    if (TEX[key]) return TEX[key];
    return (TEX[key] = makeTex(w, h, draw, opts));
  }
  function repTex(key, src, rx, ry) {
    if (TEX[key]) return TEX[key];
    const t = src.clone();
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.NearestFilter;
    t.minFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    t.repeat.set(rx, ry);
    t.needsUpdate = true;
    return (TEX[key] = t);
  }
  function lam(opts) { return new THREE.MeshLambertMaterial(opts); }
  function bas(opts) { return new THREE.MeshBasicMaterial(opts); }

  // Масштабирует UV готовой геометрии (чтобы пиксельная текстура не растягивалась).
  function scaleUV(geo, su, sv) {
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
    uv.needsUpdate = true;
    return geo;
  }

  /* ------------------------------ Текстуры: земля и камень ------------------------------ */
  function grassW() {
    return tex("grassW", 64, 64, (ctx) => {
      ctx.fillStyle = "#58783f"; ctx.fillRect(0, 0, 64, 64);
      const pal = ["#5d7f44", "#54743c", "#628647", "#4e6d38", "#597a40"];
      for (let y = 0; y < 64; y += 2) for (let x = 0; x < 64; x += 2) {
        const v = hs(x * 0.7, y * 0.7);
        ctx.fillStyle = pal[(v * pal.length) | 0];
        ctx.fillRect(x, y, 2, 2);
        if (v > 0.86) { ctx.fillStyle = "#6e9150"; ctx.fillRect(x, y, 1, 1); }
      }
      // мягкие тёмные пятнышки мха
      for (let i = 0; i < 14; i++) {
        const x = (hs(i, 1) * 62) | 0, y = (hs(i, 2) * 62) | 0;
        ctx.fillStyle = "rgba(54,84,44,0.55)";
        ctx.fillRect(x, y, 3, 2); ctx.fillRect(x + 1, y - 1, 2, 1);
      }
      // редкие светлые травинки и цветочные точки
      for (let i = 0; i < 26; i++) {
        const x = (hs(i, 3) * 64) | 0, y = (hs(i, 4) * 64) | 0;
        ctx.fillStyle = i % 3 === 0 ? "#86a85c" : "#4a6836";
        ctx.fillRect(x, y, 1, 2);
      }
      for (let i = 0; i < 5; i++) {
        const x = (hs(i, 7) * 64) | 0, y = (hs(i, 8) * 64) | 0;
        ctx.fillStyle = ["#e8d98a", "#f0ead8", "#e5b3c2", "#f0ead8", "#e8d98a"][i];
        ctx.fillRect(x, y, 1, 1);
      }
    });
  }

  function cobbleW() {
    return tex("cobbleW", 64, 64, (ctx) => {
      ctx.fillStyle = "#3c3c38"; ctx.fillRect(0, 0, 64, 64);
      const pal = ["#8b877c", "#827f75", "#938e82", "#7b7a71", "#88857b", "#98938a", "#807d73"];
      const rows = 6, rh = 64 / rows;
      for (let r = 0; r < rows; r++) {
        const off = r % 2 ? 6 : 0;
        const y = Math.round(r * rh);
        let x = -off;
        let k = 0;
        while (x < 64) {
          const w = 9 + ((hs(r * 3.1 + k, 1.7) * 4) | 0);
          const c = pal[(hs(r + k * 0.73, 3.3) * pal.length) | 0];
          const xx = x + 1, yy = y + 1, ww = w - 2, hh = Math.round(rh) - 2;
          ctx.fillStyle = c; ctx.fillRect(xx, yy, ww, hh);
          // скосы-уголки, чтобы камни выглядели округлыми
          ctx.fillStyle = "#3c3c38";
          ctx.fillRect(xx, yy, 1, 1); ctx.fillRect(xx + ww - 1, yy, 1, 1);
          ctx.fillRect(xx, yy + hh - 1, 1, 1); ctx.fillRect(xx + ww - 1, yy + hh - 1, 1, 1);
          // блик сверху и тень снизу
          ctx.fillStyle = "rgba(214,210,196,0.28)"; ctx.fillRect(xx + 1, yy, ww - 2, 1);
          ctx.fillStyle = "rgba(20,20,22,0.34)"; ctx.fillRect(xx + 1, yy + hh - 1, ww - 2, 1);
          ctx.fillStyle = "rgba(20,20,22,0.18)"; ctx.fillRect(xx + ww - 1, yy + 1, 1, hh - 2);
          x += w; k++;
        }
      }
    });
  }

  function stoneW() {
    return tex("stoneW", 64, 64, (ctx) => {
      ctx.fillStyle = "#4f5254"; ctx.fillRect(0, 0, 64, 64);
      const pal = ["#8d8f8c", "#95958f", "#868986", "#9b9992", "#8a8d8f", "#7f8384", "#92938d"];
      const rows = 4, rh = 16;
      for (let r = 0; r < rows; r++) {
        const off = r % 2 ? 9 : 0;
        const y = r * rh;
        let x = -off, k = 0;
        while (x < 64) {
          const w = 17 + ((hs(r * 2.3 + k, 5.1) * 6) | 0);
          const xx = x + 1, yy = y + 1, ww = w - 2, hh = rh - 2;
          ctx.fillStyle = pal[(hs(r * 1.9 + k * 0.61, 4.2) * pal.length) | 0];
          ctx.fillRect(xx, yy, ww, hh);
          ctx.fillStyle = "rgba(228,226,214,0.30)"; ctx.fillRect(xx, yy, ww, 1);
          ctx.fillStyle = "rgba(24,26,30,0.32)"; ctx.fillRect(xx, yy + hh - 1, ww, 1);
          ctx.fillStyle = "rgba(24,26,30,0.22)"; ctx.fillRect(xx + ww - 1, yy + 1, 1, hh - 2);
          // мелкие крапинки-выбоины
          for (let i = 0; i < 3; i++) {
            const px = xx + 2 + ((hs(r * 7 + k * 3 + i, 9.2) * (ww - 4)) | 0);
            const py = yy + 2 + ((hs(r * 5 + k * 2 + i, 2.7) * (hh - 4)) | 0);
            ctx.fillStyle = i % 2 ? "rgba(40,42,46,0.30)" : "rgba(210,208,198,0.22)";
            ctx.fillRect(px, py, 2, 1);
          }
          x += w; k++;
        }
      }
    });
  }

  function rockW() {
    return tex("rockW", 32, 32, (ctx) => {
      ctx.fillStyle = "#8a8d8c"; ctx.fillRect(0, 0, 32, 32);
      for (let y = 0; y < 32; y += 2) for (let x = 0; x < 32; x += 2) {
        const v = hs(x + 40, y + 11);
        ctx.fillStyle = v > 0.72 ? "#9da09b" : v > 0.4 ? "#868a89" : v > 0.18 ? "#7a7f80" : "#6e7476";
        ctx.fillRect(x, y, 2, 2);
      }
      ctx.fillStyle = "rgba(92,112,68,0.5)";
      for (let i = 0; i < 6; i++) ctx.fillRect((hs(i, 31) * 30) | 0, 24 + ((hs(i, 37) * 6) | 0), 4, 2);
    });
  }

  /* ------------------------------ Текстуры: штукатурка, кровля, дерево ------------------------------ */
  function halfTimber(key, plaster, plasterHi, plasterLo, beam, beamHi) {
    return tex(key, 64, 64, (ctx) => {
      ctx.fillStyle = plaster; ctx.fillRect(0, 0, 64, 64);
      for (let y = 0; y < 64; y += 4) for (let x = 0; x < 64; x += 4) {
        const v = hs(x * 0.31 + key.length, y * 0.37);
        if (v > 0.72) { ctx.fillStyle = plasterHi; ctx.fillRect(x, y, 4, 3); }
        else if (v < 0.2) { ctx.fillStyle = plasterLo; ctx.fillRect(x + 1, y + 1, 3, 2); }
      }
      // диагональная балка (из нижнего левого угла в правый верхний)
      for (let y = 0; y < 64; y++) {
        const x = 64 - y;
        ctx.fillStyle = beam; ctx.fillRect(x - 3, y, 6, 1);
        ctx.fillStyle = beamHi; ctx.fillRect(x - 3, y, 1, 1);
        ctx.fillStyle = "rgba(20,12,8,0.35)"; ctx.fillRect(x + 2, y, 1, 1);
      }
      // вертикальные стойки по краям тайла
      ctx.fillStyle = beam;
      ctx.fillRect(0, 0, 6, 64); ctx.fillRect(58, 0, 6, 64);
      ctx.fillStyle = beamHi;
      ctx.fillRect(1, 0, 1, 64); ctx.fillRect(59, 0, 1, 64);
      ctx.fillStyle = "rgba(16,10,6,0.4)";
      ctx.fillRect(5, 0, 1, 64); ctx.fillRect(63, 0, 1, 64);
      // горизонтальные балки сверху и снизу
      ctx.fillStyle = beam;
      ctx.fillRect(0, 0, 64, 5); ctx.fillRect(0, 59, 64, 5);
      ctx.fillStyle = beamHi;
      ctx.fillRect(0, 1, 64, 1); ctx.fillRect(0, 60, 64, 1);
      ctx.fillStyle = "rgba(16,10,6,0.4)";
      ctx.fillRect(0, 4, 64, 1); ctx.fillRect(0, 63, 64, 1);
    });
  }

  function roofSlateW() {
    return tex("roofSlateW", 64, 64, (ctx) => {
      ctx.fillStyle = "#333d46"; ctx.fillRect(0, 0, 64, 64);
      const pal = ["#46535e", "#3e4a55", "#4d5a66", "#3a4650", "#44505b", "#525f6b"];
      const rows = 8, rh = 8;
      for (let r = 0; r < rows; r++) {
        const off = r % 2 ? 4 : 0;
        const y = r * rh;
        for (let x = -off; x < 64; x += 8) {
          ctx.fillStyle = pal[(hs(r * 1.3 + x * 0.21, 8.4) * pal.length) | 0];
          ctx.fillRect(x + 1, y, 7, rh - 1);
          ctx.fillStyle = "rgba(200,214,226,0.24)"; ctx.fillRect(x + 1, y, 7, 1);
          ctx.fillStyle = "rgba(12,16,22,0.42)"; ctx.fillRect(x + 1, y + rh - 1, 7, 1);
        }
      }
    });
  }

  function roofTileW() {
    return tex("roofTileW", 64, 64, (ctx) => {
      ctx.fillStyle = "#5e3c2d"; ctx.fillRect(0, 0, 64, 64);
      const pal = ["#8c5a43", "#95614a", "#82523b", "#9b6b52", "#7a4c38", "#8f6047"];
      const rows = 8, rh = 8;
      for (let r = 0; r < rows; r++) {
        const off = r % 2 ? 4 : 0;
        const y = r * rh;
        for (let x = -off; x < 64; x += 8) {
          ctx.fillStyle = pal[(hs(r * 1.7 + x * 0.17, 3.9) * pal.length) | 0];
          ctx.fillRect(x + 1, y, 7, rh - 1);
          ctx.fillStyle = "rgba(236,186,150,0.28)"; ctx.fillRect(x + 1, y, 7, 1);
          ctx.fillStyle = "rgba(40,20,12,0.45)"; ctx.fillRect(x + 1, y + rh - 1, 7, 1);
        }
      }
    });
  }

  function planksW() {
    return tex("planksW", 32, 32, (ctx) => {
      ctx.fillStyle = "#3c2717"; ctx.fillRect(0, 0, 32, 32);
      const pal = ["#7c5433", "#734c2e", "#845b38", "#6c472b", "#885f3b"];
      for (let r = 0; r < 4; r++) {
        const y = r * 8;
        ctx.fillStyle = pal[(hs(r, 1.9) * pal.length) | 0];
        ctx.fillRect(0, y + 1, 32, 6);
        ctx.fillStyle = "rgba(236,200,150,0.18)"; ctx.fillRect(0, y + 1, 32, 1);
        ctx.fillStyle = "rgba(18,10,6,0.32)"; ctx.fillRect(0, y + 7, 32, 1);
        for (let i = 0; i < 2; i++) {
          const x = (hs(r * 3 + i, 4.4) * 26) | 0;
          ctx.fillStyle = "rgba(30,18,10,0.4)"; ctx.fillRect(x, y + 3 + i, 4, 1);
        }
      }
    });
  }

  function barkW() {
    return tex("barkW", 32, 32, (ctx) => {
      ctx.fillStyle = "#4d3524"; ctx.fillRect(0, 0, 32, 32);
      for (let x = 0; x < 32; x++) {
        const v = hs(x, 1.3);
        ctx.fillStyle = v > 0.6 ? "#5d4029" : v > 0.3 ? "#44301f" : "#3a281a";
        ctx.fillRect(x, 0, 1, 32);
        for (let i = 0; i < 3; i++) {
          const y = (hs(x, i + 5) * 30) | 0;
          ctx.fillStyle = "rgba(20,12,8,0.45)"; ctx.fillRect(x, y, 1, 3);
        }
      }
    });
  }

  /* ------------------------------ Текстуры: окна, двери, ткань, природа, небо ------------------------------ */
  function windowW() {
    return tex("windowW", 32, 32, (ctx) => {
      ctx.fillStyle = "#33241a"; ctx.fillRect(0, 0, 32, 32);      // тёмная рама
      ctx.fillStyle = "#6b4b30"; ctx.fillRect(0, 0, 32, 2);       // верхняя перекладина
      ctx.fillStyle = "#20150e"; ctx.fillRect(0, 29, 32, 3);      // подоконник
      // тёплое свечение за стеклом
      const g = ctx.createLinearGradient(0, 4, 0, 28);
      g.addColorStop(0, "#ffe9b0"); g.addColorStop(0.5, "#ffcf78"); g.addColorStop(1, "#f4a94e");
      ctx.fillStyle = g; ctx.fillRect(4, 4, 24, 25);
      ctx.fillStyle = "rgba(255,246,214,0.55)"; ctx.fillRect(6, 6, 8, 8);
      // переплёт
      ctx.fillStyle = "#33241a";
      ctx.fillRect(15, 4, 2, 25); ctx.fillRect(4, 15, 24, 2);
      ctx.fillStyle = "rgba(70,40,16,0.35)"; ctx.fillRect(17, 4, 1, 25); ctx.fillRect(4, 17, 24, 1);
      // ставни по бокам
      ctx.fillStyle = "#4a3523"; ctx.fillRect(0, 3, 4, 26); ctx.fillRect(28, 3, 4, 26);
      ctx.fillStyle = "#2b1c12"; ctx.fillRect(0, 3, 4, 1); ctx.fillRect(28, 3, 4, 1);
      ctx.fillRect(1, 8, 2, 1); ctx.fillRect(1, 14, 2, 1); ctx.fillRect(1, 20, 2, 1);
      ctx.fillRect(29, 8, 2, 1); ctx.fillRect(29, 14, 2, 1); ctx.fillRect(29, 20, 2, 1);
    });
  }

  function doorW() {
    return tex("doorW", 32, 48, (ctx) => {
      ctx.fillStyle = "#33241a"; ctx.fillRect(0, 0, 32, 48);
      const pal = ["#5f3d24", "#55351f", "#69452a", "#4d301c"];
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = pal[i]; ctx.fillRect(3 + i * 6.5, 3, 6, 45);
        ctx.fillStyle = "rgba(200,150,96,0.18)"; ctx.fillRect(4 + i * 6.5, 3, 1, 45);
      }
      ctx.fillStyle = "#2a2c31"; ctx.fillRect(2, 10, 28, 3); ctx.fillRect(2, 35, 28, 3);
      ctx.fillStyle = "#565b63"; ctx.fillRect(2, 10, 28, 1); ctx.fillRect(2, 35, 28, 1);
      ctx.fillStyle = "#e1b24f"; ctx.fillRect(23, 24, 3, 3); ctx.fillRect(24, 25, 1, 2);
      // каменный портал
      ctx.fillStyle = "#8b8c86"; ctx.fillRect(0, 0, 3, 48); ctx.fillRect(29, 0, 3, 48);
      ctx.fillStyle = "#a3a39a"; ctx.fillRect(0, 0, 3, 2); ctx.fillRect(29, 0, 3, 2);
    });
  }

  function gateW() {
    return tex("gateW", 48, 48, (ctx) => {
      ctx.fillStyle = "#33241a"; ctx.fillRect(0, 0, 48, 48);
      // створки из тёмных досок
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = i % 2 ? "#4f3623" : "#553a26";
        ctx.fillRect(2 + i * 7.4, 2, 6.6, 46);
        ctx.fillStyle = "rgba(210,160,100,0.16)"; ctx.fillRect(3 + i * 7.4, 2, 1, 46);
        ctx.fillStyle = "rgba(10,6,4,0.4)"; ctx.fillRect(8 + i * 7.4, 2, 1, 46);
      }
      // центральный стык створок
      ctx.fillStyle = "#1d130c"; ctx.fillRect(22, 0, 4, 48);
      ctx.fillStyle = "#6b4a30"; ctx.fillRect(23, 0, 2, 48);
      // железные полосы с заклёпками
      for (const y of [9, 27, 40]) {
        ctx.fillStyle = "#26282d"; ctx.fillRect(0, y, 48, 4);
        ctx.fillStyle = "#5b6068"; ctx.fillRect(0, y, 48, 1);
        ctx.fillStyle = "#c9a04a";
        for (let x = 4; x < 48; x += 8) ctx.fillRect(x, y + 1, 2, 2);
      }
      // кольца-ручки
      ctx.fillStyle = "#c9a04a"; ctx.fillRect(17, 24, 3, 3); ctx.fillRect(28, 24, 3, 3);
      // тёмный верх под аркой
      ctx.fillStyle = "rgba(10,8,8,0.45)"; ctx.fillRect(0, 0, 48, 4);
    });
  }

  function bannerW(key, base, dark, light, emblem) {
    return tex(key, 24, 48, (ctx) => {
      ctx.fillStyle = base; ctx.fillRect(0, 0, 24, 48);
      ctx.fillStyle = dark; ctx.fillRect(0, 0, 2, 48); ctx.fillRect(22, 0, 2, 48);
      ctx.fillStyle = "rgba(0,0,0,0.22)"; ctx.fillRect(2, 2, 3, 46); ctx.fillRect(19, 2, 3, 46);
      ctx.fillStyle = light; ctx.fillRect(1, 1, 22, 3); ctx.fillRect(1, 44, 22, 2);
      ctx.fillRect(2, 6, 1, 36); ctx.fillRect(21, 6, 1, 36);
      // герб-ромб
      ctx.fillStyle = emblem;
      for (let i = 0; i < 8; i++) {
        const w = i < 4 ? 2 + i : 2 + (7 - i);
        ctx.fillRect(12 - w, 15 + i * 2, w * 2, 2);
      }
      ctx.fillStyle = light; ctx.fillRect(11, 21, 2, 4); ctx.fillStyle = emblem; ctx.fillRect(11, 18, 2, 2);
      // зубчатый низ
      ctx.fillStyle = "rgba(0,0,0,0.5)";
      ctx.fillRect(3, 46, 3, 2); ctx.fillRect(9, 46, 3, 2); ctx.fillRect(15, 46, 3, 2); ctx.fillRect(20, 46, 2, 2);
    });
  }

  function awningW(key, c1, c2, c3) {
    return tex(key, 64, 32, (ctx) => {
      for (let x = 0; x < 64; x += 8) {
        ctx.fillStyle = (x / 8) % 2 === 0 ? c1 : c2;
        ctx.fillRect(x, 0, 8, 32);
        ctx.fillStyle = "rgba(255,255,255,0.2)"; ctx.fillRect(x, 0, 8, 2);
        ctx.fillStyle = "rgba(0,0,0,0.22)"; ctx.fillRect(x, 29, 8, 3);
      }
      ctx.fillStyle = c3; ctx.fillRect(0, 26, 64, 2);
    });
  }

  function mushroomW() {
    return tex("mushroomW", 32, 32, (ctx) => {
      ctx.fillStyle = "#c5362f"; ctx.fillRect(0, 0, 32, 32);
      ctx.fillStyle = "rgba(255,150,120,0.25)"; ctx.fillRect(0, 0, 32, 8);
      ctx.fillStyle = "#f3ead9";
      const spots = [[4, 10, 5, 4], [18, 7, 4, 4], [11, 17, 5, 4], [24, 18, 4, 5], [3, 21, 3, 3], [15, 25, 4, 3], [27, 5, 3, 3]];
      for (const [x, y, w, h] of spots) {
        ctx.fillRect(x, y, w, h); ctx.fillRect(x + 1, y - 1, w - 2, 1); ctx.fillRect(x + 1, y + h, w - 2, 1);
      }
      ctx.fillStyle = "rgba(120,24,22,0.45)"; ctx.fillRect(0, 29, 32, 3);
    });
  }

  function waterW() {
    return tex("waterW", 32, 32, (ctx) => {
      ctx.fillStyle = "#2f5364"; ctx.fillRect(0, 0, 32, 32);
      for (let i = 0; i < 16; i++) {
        const x = (hs(i, 6) * 28) | 0, y = (hs(i, 9) * 30) | 0;
        ctx.fillStyle = i % 3 === 0 ? "#5c93a8" : i % 3 === 1 ? "#3f6e84" : "#7bb2c2";
        ctx.fillRect(x, y, 3 + (i % 3), 1);
      }
    });
  }

  function lanternW() {
    return tex("lanternW", 16, 16, (ctx) => {
      ctx.fillStyle = "#2b2119"; ctx.fillRect(0, 0, 16, 16);
      ctx.fillStyle = "#ffcf72"; ctx.fillRect(3, 3, 10, 11);
      ctx.fillStyle = "#fff0bd"; ctx.fillRect(5, 5, 6, 7);
      ctx.fillStyle = "#2b2119"; ctx.fillRect(7, 3, 2, 11); ctx.fillRect(3, 8, 10, 1);
    });
  }

  function leafW(key, base, dark, light, dark2) {
    return tex(key, 32, 32, (ctx) => {
      ctx.fillStyle = base; ctx.fillRect(0, 0, 32, 32);
      for (let i = 0; i < 34; i++) {
        const x = (hs(i, 1.1 + dark.length) * 30) | 0, y = (hs(i, 2.7 + base.length) * 30) | 0;
        ctx.fillStyle = i % 3 === 0 ? light : i % 3 === 1 ? dark : dark2;
        ctx.fillRect(x, y, 2, 2);
        if (i % 4 === 0) ctx.fillRect(x + 2, y + 1, 1, 1);
      }
      // нижняя часть кроны темнее
      ctx.fillStyle = "rgba(20,40,20,0.22)"; ctx.fillRect(0, 22, 32, 10);
    });
  }

  function skyW() {
    return tex("skyW", 256, 128, (ctx) => {
      const g = ctx.createLinearGradient(0, 0, 0, 128);
      g.addColorStop(0.00, "#587490");
      g.addColorStop(0.14, "#7892a8");
      g.addColorStop(0.28, "#9fb3be");
      g.addColorStop(0.40, "#bfcac8");
      g.addColorStop(0.47, "#dcd6c8");
      g.addColorStop(0.50, "#f1d5b6");
      g.addColorStop(0.55, "#d9b49c");
      g.addColorStop(0.70, "#9c8a82");
      g.addColorStop(1.00, "#6f6864");
      ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 128);
      // слоистые пиксельные облака (заворачиваются по горизонтали)
      const cloud = (cx, cy, s, col) => {
        ctx.fillStyle = col;
        for (const ox of [-256, 0, 256]) {
          const x = cx + ox;
          ctx.fillRect(x - 20 * s, cy, 40 * s, 4 * s);
          ctx.fillRect(x - 14 * s, cy - 3 * s, 26 * s, 4 * s);
          ctx.fillRect(x - 7 * s, cy - 6 * s, 16 * s, 4 * s);
          ctx.fillRect(x + 1 * s, cy - 8 * s, 8 * s, 3 * s);
          ctx.fillRect(x - 26 * s, cy + 3 * s, 52 * s, 2 * s);
        }
      };
      const clouds = [
        [30, 28, 1.4, "rgba(226,236,242,0.34)"], [96, 18, 1.0, "rgba(232,240,244,0.28)"],
        [150, 34, 1.7, "rgba(214,226,236,0.32)"], [214, 22, 1.2, "rgba(230,238,242,0.30)"],
        [64, 46, 1.3, "rgba(244,232,218,0.42)"], [128, 50, 1.8, "rgba(247,224,202,0.48)"],
        [196, 44, 1.5, "rgba(246,228,208,0.40)"], [242, 52, 1.2, "rgba(245,218,194,0.36)"],
        [10, 52, 1.1, "rgba(246,224,204,0.36)"]
      ];
      for (const [cx, cy, s, col] of clouds) cloud(cx, cy, s, col);
      // тёплые блики у горизонта
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = "rgba(255,226,192,0.22)";
        ctx.fillRect([18, 74, 132, 182, 226, 48][i], 56 + (i % 2) * 2, 26 + (i % 3) * 8, 2);
      }
    }, { wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping });
  }

  /* ------------------------------ Геометрии мира ------------------------------ */
  // Двускатная призма: конёк вдоль X, основание в YZ (z ∈ [-0.5, 0.5], y=0 → конёк y=1)
  function prismGeo() {
    if (GEO.prism) return GEO.prism;
    const A = [-0.5, 0, 0.5], B = [0.5, 0, 0.5], C = [0.5, 0, -0.5], D = [-0.5, 0, -0.5], R0 = [-0.5, 1, 0], R1 = [0.5, 1, 0];
    const p = [], uvs = [];
    const tri = (a, b, c, uvA, uvB, uvC) => { p.push(...a, ...b, ...c); uvs.push(...uvA, ...uvB, ...uvC); };
    const xs = (v) => v + 0.5;
    // склон +Z
    tri(A, B, R1, [xs(-0.5), 0], [xs(0.5), 0], [xs(0.5), 1]);
    tri(A, R1, R0, [xs(-0.5), 0], [xs(0.5), 1], [xs(-0.5), 1]);
    // склон -Z
    tri(C, D, R0, [xs(0.5), 0], [xs(-0.5), 0], [xs(-0.5), 1]);
    tri(C, R0, R1, [xs(0.5), 0], [xs(-0.5), 1], [xs(0.5), 1]);
    // фронтоны
    tri(B, C, R1, [C[2] + 0.5, 0], [B[2] + 0.5, 0], [0.5, 1]);
    tri(D, A, R0, [A[2] + 0.5, 0], [D[2] + 0.5, 0], [0.5, 1]);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    g.computeVertexNormals();
    return (GEO.prism = g);
  }

  function boulderGeo() {
    if (GEO.boulder) return GEO.boulder;
    return (GEO.boulder = new THREE.SphereGeometry(1, 7, 5));
  }

  /* ------------------------------ Инициализация материалов ------------------------------ */
  function ensureInit() {
    if (inited) return;
    inited = true;
    const g = Assets.geo;

    MAT.grass = lam({ map: repTex("grassRep", grassW(), 92, 92) });
    MAT.cobble = lam({ map: cobbleW() });
    MAT.cobblePlaza = lam({ map: repTex("cobblePlazaRep", cobbleW(), 7, 7) });
    MAT.cobbleDark = lam({ map: repTex("cobbleDarkRep", cobbleW(), 2, 6), color: 0x8f8e8a });
    MAT.curb = lam({ color: 0x5d5c57 });
    MAT.stone = lam({ map: stoneW() });
    MAT.stoneDark = lam({ map: repTex("stoneDarkRep", stoneW(), 2, 1), color: 0x9aa0a2 });
    MAT.rock = lam({ map: rockW(), flatShading: true });
    MAT.prismCream = lam({ map: halfTimber("htCream", "#d9c9a4", "#e5d7b6", "#cdbb93", "#4c3626", "#624936") });
    MAT.prismOchre = lam({ map: halfTimber("htOchre", "#d2b077", "#debf8b", "#c5a169", "#46301f", "#5c422d") });
    MAT.plasterCream = lam({ map: TEX.htCream });
    MAT.plasterOchre = lam({ map: TEX.htOchre });
    MAT.plasterPale = lam({ map: halfTimber("htPale", "#cfcbc0", "#dcd8ce", "#c2bdb1", "#4a3728", "#604a38") });
    MAT.roofSlate = lam({ map: roofSlateW() });
    MAT.roofTile = lam({ map: roofTileW() });
    MAT.roofSlateCone = lam({ map: repTex("roofSlateCone", roofSlateW(), 6, 2) });
    MAT.roofTileCone = lam({ map: repTex("roofTileCone", roofTileW(), 6, 2) });
    MAT.ridge = lam({ color: 0x2f353c });
    MAT.ridgeTile = lam({ color: 0x57372a });
    MAT.wood = lam({ map: planksW() });
    MAT.woodDark = lam({ color: 0x4b3321 });
    MAT.woodLight = lam({ color: 0x8a6038 });
    MAT.iron = lam({ color: 0x30343a });
    MAT.gold = lam({ color: 0xe0b352, emissive: 0x3a2600, emissiveIntensity: 0.35 });
    MAT.window = bas({ map: windowW() });
    MAT.door = lam({ map: doorW() });
    MAT.gate = lam({ map: gateW() });
    MAT.stoneCyl = lam({ map: repTex("stoneCylRep", stoneW(), 5, 1) });
    MAT.stoneSkirt = lam({ map: repTex("stoneSkirtRep", stoneW(), 56, 1), side: THREE.DoubleSide, color: 0xb9bcbc });
    MAT.crate = lam({ map: repTex("crateRep", planksW(), 1, 1), color: 0xb99a78 });
    MAT.produceR = lam({ color: 0xb8433a });
    MAT.produceG = lam({ color: 0x6c9a48 });
    MAT.produceO = lam({ color: 0xd08a3c });
    MAT.produceY = lam({ color: 0xd9c05a });
    MAT.brazierGlow = bas({ color: 0xff9a44, transparent: true, opacity: 0.14, depthWrite: false });
    MAT.bannerRed = bas({ map: bannerW("bannerRed", "#a0262d", "#7a1a21", "#f0c25a", "#f3c85f"), side: THREE.DoubleSide });
    MAT.bannerBlue = bas({ map: bannerW("bannerBlue", "#2e4b7c", "#1f3459", "#f0c25a", "#f3c85f"), side: THREE.DoubleSide });
    MAT.bannerGreen = bas({ map: bannerW("bannerGreen", "#3f6a3c", "#2c4c2a", "#f0c25a", "#f3c85f"), side: THREE.DoubleSide });
    MAT.awningRed = lam({ map: repTex("awnRedRep", awningW("awnRed", "#b0473c", "#e8dcc4", "#7e2f28"), 3, 1), side: THREE.DoubleSide });
    MAT.awningBlue = lam({ map: repTex("awnBlueRep", awningW("awnBlue", "#3d6294", "#e8dcc4", "#2a4669"), 3, 1), side: THREE.DoubleSide });
    MAT.awningGreen = lam({ map: repTex("awnGreenRep", awningW("awnGreen", "#4e7d4b", "#e8dcc4", "#355a34"), 3, 1), side: THREE.DoubleSide });
    MAT.water = bas({ map: waterW() });
    MAT.lantern = bas({ map: lanternW() });
    MAT.fire = bas({ color: 0xff9a3c });
    MAT.fireCore = bas({ color: 0xffe9a8 });
    MAT.trunk = lam({ map: barkW() });
    MAT.leafA = lam({ map: leafW("leafA", "#5f9a43", "#3f7a31", "#7fb356", "#4f8a3a") });
    MAT.leafB = lam({ map: leafW("leafB", "#4f873a", "#3a6c2c", "#69a04a", "#427a33") });
    MAT.leafC = lam({ map: leafW("leafC", "#6ea64a", "#4d8236", "#8abb5f", "#5a9340") });
    MAT.leaves = [MAT.leafA, MAT.leafB, MAT.leafC];
    MAT.mushCap = lam({ map: mushroomW() });
    MAT.mushStalk = lam({ color: 0xe6dcc4 });
    MAT.tuft = lam({ color: 0x5f8a44 });
    MAT.flower = bas({ color: 0xffffff });
    MAT.sun = bas({ color: 0xfff0d2, fog: false, transparent: true, opacity: 0.85 });

    // Общие геометрии (единичные, масштабируются через mesh.scale).
    GEO.wallSeg = scaleUV(new THREE.BoxGeometry(1, 1, 1), 1, 2);
    GEO.merlon = scaleUV(new THREE.BoxGeometry(1, 1, 1), 0.55, 0.32);
    GEO.housePost = null;
    GEO.towerCyl = scaleUV(new THREE.CylinderGeometry(1, 1, 1, 16, 1, false), 8, 5);
    GEO.cyl = new THREE.CylinderGeometry(1, 1, 1, 10, 1, false);
    GEO.tuft = new THREE.ConeGeometry(1, 1, 4);
    GEO.mushCapGeo = new THREE.SphereGeometry(1, 10, 6, 0, TAU_W, 0, Math.PI * 0.62);
    GEO.towerCrown = new THREE.CylinderGeometry(3.34, 3.12, 0.78, 16, 1, false);
    GEO.tuft = GEO.tuft || new THREE.ConeGeometry(1, 1, 4);
    void g;
  }

  /* ------------------------------ Хелперы-меши ------------------------------ */
  function addBox(parent, mat, w, h, d, x, y, z, ry = 0, rx = 0, rz = 0) {
    const m = new THREE.Mesh(Assets.geo.box, mat);
    m.scale.set(w, h, d); m.position.set(x, y, z);
    if (ry) m.rotation.y = ry; if (rx) m.rotation.x = rx; if (rz) m.rotation.z = rz;
    parent.add(m);
    return m;
  }
  // Коробка с тайлингом UV (для штукатурки, кровли, досок).
  function tiledBox(parent, mat, w, h, d, x, y, z, su, sv, ry = 0, rx = 0, rz = 0) {
    const geo = scaleUV(new THREE.BoxGeometry(w, h, d), su, sv);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (ry) m.rotation.y = ry; if (rx) m.rotation.x = rx; if (rz) m.rotation.z = rz;
    parent.add(m);
    return m;
  }
  function addCyl(parent, mat, sx, sy, sz, x, y, z, geo = null) {
    const m = new THREE.Mesh(geo || GEO.cyl, mat);
    m.scale.set(sx, sy, sz); m.position.set(x, y, z);
    parent.add(m);
    return m;
  }
  function addSphere(parent, mat, sx, sy, sz, x, y, z) {
    const m = new THREE.Mesh(Assets.geo.sphere, mat);
    m.scale.set(sx, sy, sz); m.position.set(x, y, z);
    parent.add(m);
    return m;
  }

  const FACING = (a) => -a - Math.PI / 2; // локальный +Z смотрит в центр из точки под углом a

  /* ------------------------------ Дома ------------------------------ */
  function makeHouse(o) {
    const g = new THREE.Group();
    g.position.set(o.x, 0, o.z);
    g.rotation.y = o.ry;
    const { w, d, h } = o, roofH = o.roofH;
    const roofMat = o.roofMat, ridgeMat = o.roofTile ? MAT.ridgeTile : MAT.ridge;
    const baseY = 0.5 + h;

    // цоколь и корпус
    addBox(g, MAT.stoneDark, w + 0.16, 0.6, d + 0.16, 0, 0.3, 0);
    tiledBox(g, o.wallMat, w, h, d, 0, 0.5 + h / 2, 0, Math.max(1, Math.round(w / 2.5)), Math.max(1, Math.round(h / 2.4)));

    if (o.roofStyle === "eaves") {
      // конёк вдоль фасада (X): скаты к зрителю и от него
      const prism = new THREE.Mesh(prismGeo(), o.wallMat);
      prism.scale.set(w, roofH, d); prism.position.set(0, baseY, 0); g.add(prism);
      const ov = 0.55, half = d / 2 + ov;
      const ang = Math.atan2(roofH, half), len = Math.hypot(half, roofH);
      const sy = Math.max(1, Math.round(len / 2.6));
      tiledBox(g, roofMat, w + 0.8, 0.16, len + 0.12, 0, baseY + roofH / 2 + 0.06 * Math.cos(ang), half / 2 + 0.06 * Math.sin(ang), Math.max(1, Math.round((w + 0.8) / 2.8)), sy, 0, ang, 0);
      tiledBox(g, roofMat, w + 0.8, 0.16, len + 0.12, 0, baseY + roofH / 2 + 0.06 * Math.cos(ang), -half / 2 - 0.06 * Math.sin(ang), Math.max(1, Math.round((w + 0.8) / 2.8)), sy, 0, -ang, 0);
      addBox(g, ridgeMat, w + 0.95, 0.22, 0.34, 0, baseY + roofH + 0.08, 0);
    } else {
      // фронтон на фасад: конёк вдоль Z, скаты к бокам
      const prism = new THREE.Mesh(prismGeo(), o.wallMat);
      prism.scale.set(d, roofH, w); prism.rotation.y = Math.PI / 2; prism.position.set(0, baseY, 0); g.add(prism);
      const ov = 0.55, half = w / 2 + ov;
      const ang = Math.atan2(roofH, half), len = Math.hypot(half, roofH);
      const sx = Math.max(1, Math.round(len / 2.6));
      tiledBox(g, roofMat, len + 0.12, 0.16, d + 0.8, half / 2 + 0.06 * Math.sin(ang), baseY + roofH / 2 + 0.06 * Math.cos(ang), 0, Math.max(1, Math.round((d + 0.8) / 2.8)), sx, 0, 0, -ang);
      tiledBox(g, roofMat, len + 0.12, 0.16, d + 0.8, -half / 2 - 0.06 * Math.sin(ang), baseY + roofH / 2 + 0.06 * Math.cos(ang), 0, Math.max(1, Math.round((d + 0.8) / 2.8)), sx, 0, 0, ang);
      addBox(g, ridgeMat, 0.34, 0.22, d + 0.95, 0, baseY + roofH + 0.08, 0);
    }

    // труба
    const chx = o.roofStyle === "eaves" ? w * 0.28 : -w * 0.2;
    addBox(g, MAT.stoneDark, 0.64, 1.7, 0.64, chx, baseY + roofH * 0.68, -d * 0.16);
    addBox(g, MAT.iron, 0.82, 0.18, 0.82, chx, baseY + roofH * 0.68 + 0.9, -d * 0.16);

    if (o.detail) {
      // угловые стойки и межэтажная балка на фасаде
      addBox(g, MAT.woodDark, 0.2, h, 0.2, -(w / 2 - 0.06), 0.5 + h / 2, d / 2 + 0.03);
      addBox(g, MAT.woodDark, 0.2, h, 0.2, (w / 2 - 0.06), 0.5 + h / 2, d / 2 + 0.03);
      addBox(g, MAT.woodDark, w + 0.22, 0.22, 0.2, 0, 0.5 + h * 0.5, d / 2 + 0.06);

      // окна верхнего яруса
      const nWin = w > 5.5 ? 3 : 2;
      const wy = 0.5 + h * 0.73;
      for (let i = 0; i < nWin; i++) {
        const t = nWin === 1 ? 0.5 : i / (nWin - 1);
        const wx = lerp(-w * 0.3, w * 0.3, t);
        addBox(g, MAT.window, 0.88, 1.04, 0.14, wx, wy, d / 2 + 0.1);
      }
      // дверь, крыльцо и окно первого этажа
      const side = o.doorSide || 1;
      const dx = -side * w * 0.25;
      addBox(g, MAT.door, 1.0, 2.0, 0.16, dx, 1.5, d / 2 + 0.11);
      addBox(g, MAT.stoneDark, 1.4, 0.16, 0.62, dx, 0.08, d / 2 + 0.44);
      addBox(g, MAT.window, 0.88, 1.04, 0.14, side * w * 0.24, 2.06, d / 2 + 0.1);
      if (o.roofStyle === "gable") addBox(g, MAT.window, 0.74, 0.88, 0.14, 0, baseY + roofH * 0.4, d / 2 + 0.08);
      // тёплый блик-фонарь у двери
      addBox(g, MAT.lantern, 0.26, 0.34, 0.26, dx + side * 0.78, 2.5, d / 2 + 0.18);
    }
    return g;
  }

  /* ------------------------------ Прилавки, колодец, фонари, жаровни, знамёна ------------------------------ */
  function makeStall(o) {
    const g = new THREE.Group();
    g.position.set(o.x, 0, o.z); g.rotation.y = o.ry;
    const awn = o.awnMat || MAT.awningRed;
    addBox(g, MAT.wood, 2.9, 0.92, 0.9, 0, 0.52, 0.22);
    addBox(g, MAT.woodLight, 3.15, 0.13, 1.08, 0, 1.04, 0.22);
    for (const [px, pz] of [[-1.4, -0.42], [1.4, -0.42], [-1.4, 0.86], [1.4, 0.86]]) {
      addBox(g, MAT.woodDark, 0.14, 2.3, 0.14, px, 1.15, pz);
    }
    const ang = 0.4;
    tiledBox(g, awn, 3.35, 0.09, 1.5, 0, 2.42, 0.22 + 0.68, 1, 1, 0, ang);
    tiledBox(g, awn, 3.35, 0.09, 1.5, 0, 2.42, 0.22 - 0.68, 1, 1, 0, -ang);
    addBox(g, MAT.woodDark, 3.5, 0.12, 0.14, 0, 2.72, 0.22);
    // товары на прилавке и ящики рядом
    addBox(g, MAT.crate, 0.52, 0.34, 0.5, -0.95, 1.28, 0.22);
    addBox(g, MAT.produceR, 0.14, 0.16, 0.14, -1.05, 1.53, 0.14);
    addBox(g, MAT.produceR, 0.14, 0.16, 0.14, -0.86, 1.53, 0.28);
    addBox(g, MAT.produceG, 0.14, 0.16, 0.14, -0.95, 1.53, 0.36);
    addBox(g, MAT.crate, 0.5, 0.4, 0.46, 0.05, 1.31, 0.26);
    addBox(g, MAT.produceO, 0.16, 0.16, 0.16, 0.05, 1.59, 0.26);
    addBox(g, MAT.produceY, 0.15, 0.15, 0.15, 0.22, 1.28, 0.04);
    addBox(g, MAT.crate, 0.56, 0.44, 0.52, 1.0, 1.33, 0.24);
    addBox(g, MAT.produceG, 0.15, 0.15, 0.15, 0.9, 1.62, 0.2);
    addBox(g, MAT.produceG, 0.15, 0.15, 0.15, 1.12, 1.62, 0.3);
    addBox(g, MAT.wood, 0.8, 0.62, 0.72, 2.05, 0.31, 0.55, 0.3);
    addBox(g, MAT.wood, 0.72, 0.56, 0.68, 2.1, 0.9, 0.5, -0.2);
    return g;
  }

  function makeWell(o) {
    const g = new THREE.Group();
    g.position.set(o.x, 0, o.z); g.rotation.y = o.ry;
    addCyl(g, MAT.stoneCyl, 1.55, 1.02, 1.55, 0, 0.51, 0);
    addCyl(g, MAT.stoneDark, 1.68, 0.16, 1.68, 0, 1.06, 0);
    addCyl(g, MAT.water, 1.25, 0.1, 1.25, 0, 0.9, 0);
    addBox(g, MAT.wood, 0.17, 2.9, 0.17, -1.42, 1.45, 0);
    addBox(g, MAT.wood, 0.17, 2.9, 0.17, 1.42, 1.45, 0);
    addBox(g, MAT.wood, 3.25, 0.15, 0.15, 0, 2.62, 0);
    const ang = 0.56;
    tiledBox(g, MAT.roofSlate, 3.8, 0.1, 1.3, 0, 2.98, 0.3, 2, 1, 0, ang);
    tiledBox(g, MAT.roofSlate, 3.8, 0.1, 1.3, 0, 2.98, -0.3, 2, 1, 0, -ang);
    addBox(g, MAT.ridge, 3.9, 0.14, 0.22, 0, 3.27, 0);
    addBox(g, MAT.woodDark, 0.04, 0.55, 0.04, 0.55, 2.3, 0);
    addBox(g, MAT.wood, 0.36, 0.38, 0.36, 0.55, 1.86, 0);
    addBox(g, MAT.iron, 0.06, 0.7, 0.06, -0.9, 2.2, 0.35, 0, 0, 0.9);
    return g;
  }

  function makeLamp(o) {
    const g = new THREE.Group();
    g.position.set(o.x, 0, o.z); g.rotation.y = o.ry;
    addBox(g, MAT.stoneDark, 0.36, 0.26, 0.36, 0, 0.13, 0);
    addCyl(g, MAT.iron, 0.075, 2.95, 0.075, 0, 1.55, 0);
    addBox(g, MAT.iron, 0.78, 0.08, 0.08, 0.3, 2.92, 0);
    addBox(g, MAT.iron, 0.06, 0.3, 0.06, 0.64, 2.76, 0);
    addBox(g, MAT.lantern, 0.34, 0.42, 0.34, 0.64, 2.58, 0);
    addBox(g, MAT.iron, 0.42, 0.09, 0.42, 0.64, 2.84, 0);
    addBox(g, MAT.iron, 0.38, 0.08, 0.38, 0.64, 2.33, 0);
    return g;
  }

  function makeBrazier(o) {
    const g = new THREE.Group();
    g.position.set(o.x, 0, o.z);
    addCyl(g, MAT.stoneCyl, 0.6, 0.95, 0.6, 0, 0.48, 0);
    addCyl(g, MAT.iron, 0.72, 0.2, 0.72, 0, 1.05, 0);
    const f = new THREE.Mesh(Assets.geo.cone, MAT.fire);
    f.scale.set(0.52, 1.25, 0.52); f.position.y = 1.7; g.add(f);
    const f2 = new THREE.Mesh(Assets.geo.cone, MAT.fireCore);
    f2.scale.set(0.28, 0.82, 0.28); f2.position.set(0.06, 1.56, 0.04); g.add(f2);
    addSphere(g, MAT.fire, 0.3, 0.36, 0.3, -0.28, 1.36, 0.1);
    addSphere(g, MAT.fireCore, 0.16, 0.2, 0.16, -0.24, 1.34, 0.14);
    // тёплый отсвет на земле
    const glow = new THREE.Mesh(Assets.geo.circle, MAT.brazierGlow);
    glow.rotation.x = -Math.PI / 2; glow.scale.setScalar(2.2); glow.position.y = 0.05; g.add(glow);
    return g;
  }

  function addBanner(parent, a, mat, rOff = 0) {
    const r = R_WALL - WALL_T / 2 - 0.1 - rOff;
    const ry = FACING(a);
    const cloth = new THREE.Mesh(Assets.geo.box, mat);
    cloth.scale.set(1.06, 2.55, 0.06);
    cloth.position.set(Math.cos(a) * r, 3.0, Math.sin(a) * r);
    cloth.rotation.y = ry;
    parent.add(cloth);
    const pole = addBox(parent, MAT.woodDark, 1.42, 0.11, 0.14, Math.cos(a) * (r - 0.02), 4.38, Math.sin(a) * (r - 0.02));
    pole.rotation.y = a + Math.PI / 2;
    const tip = addSphere(parent, MAT.gold, 0.11, 0.11, 0.11, Math.cos(a) * (r - 0.02) + Math.cos(a + Math.PI / 2) * 0.74, 4.38, Math.sin(a) * (r - 0.02) + Math.sin(a + Math.PI / 2) * 0.74);
    void tip; void mat;
  }

  /* ------------------------------ Деревья в стиле Go Next ------------------------------ */
  function makeTreeW(x, z, s = 1, collide = false, radius = null, detail = true) {
    const tree = new THREE.Group();
    const seed = hs(x * 1.37 + 9.1, z * 2.11 + 4.7) * TAU_W;
    const cs = Math.cos(seed), sn = Math.sin(seed);
    const trunk = new THREE.Mesh(Assets.geo.cyl, MAT.trunk);
    trunk.scale.set(0.43 * s, 3.0 * s, 0.43 * s);
    trunk.position.y = 1.5 * s;
    tree.add(trunk);
    const flare = new THREE.Mesh(Assets.geo.cone, MAT.trunk);
    flare.scale.set(0.76 * s, 1.15 * s, 0.76 * s);
    flare.position.y = 0.56 * s;
    tree.add(flare);
    const blobs = detail ? [
      [0, 4.35, 0, 1.95, 0], [1.22, 3.86, 0.5, 1.35, 1], [-1.18, 3.96, -0.42, 1.32, 2],
      [0.2, 3.9, -1.12, 1.24, 1], [-0.22, 5.24, 0.18, 1.32, 2], [0.42, 3.86, 1.05, 1.16, 0]
    ] : [
      [0, 4.35, 0, 1.95, 0], [1.16, 3.95, 0.35, 1.35, 1], [-1.05, 4.1, -0.3, 1.3, 2]
    ];
    const mi0 = (Math.abs(x * 7 + z * 13) | 0) % 3;
    for (let i = 0; i < blobs.length; i++) {
      const [bx, by, bz, br, mi] = blobs[i];
      const b = new THREE.Mesh(Assets.geo.sphere, MAT.leaves[(mi + mi0) % 3]);
      const jit = 0.9 + hs(x + i * 3.7, z + i * 1.9 + s) * 0.22;
      b.scale.set(br * 1.08 * s * jit, br * 0.9 * s * jit, br * 1.08 * s * jit);
      b.position.set((bx * cs - bz * sn) * s, by * s, (bx * sn + bz * cs) * s);
      b.rotation.y = seed + i;
      tree.add(b);
    }
    if (detail) {
      const sh = shadowMesh(1.62 * s);
      sh.position.y = 0.035;
      tree.add(sh);
    }
    tree.position.set(x, 0, z);
    // Деревья этапа живут в группе мира, чтобы корректно пересобираться при смене этапа.
    const parent = (this.worldGroup && this.worldGroup.parent === this.scene) ? this.worldGroup : this.scene;
    parent.add(tree);
    if (collide) {
      this.obstacles.push({ kind: "tree", x, z, r: radius != null ? radius : 0.6 * s + 0.14 });
    }
    return tree;
  }

  /* ------------------------------ Крепостная стена ------------------------------ */
  function angleNearGate(a, limit) {
    for (let i = 0; i < PATH_ANGLES.length; i++) {
      const d = Math.abs(Math.atan2(Math.sin(a - PATH_ANGLES[i]), Math.cos(a - PATH_ANGLES[i])));
      if (d < limit) return true;
    }
    return false;
  }

  function buildWall(scene) {
    const segs = [];
    for (let i = 0; i < WALL_SEGS; i++) {
      const a = ((i + 0.5) / WALL_SEGS) * TAU_W;
      if (!angleNearGate(a, GATE_ANGLE)) segs.push(a);
    }
    const dummy = new THREE.Object3D();
    const segLen = (TAU_W * R_WALL / WALL_SEGS) * 1.06;

    const segGeo = scaleUV(new THREE.BoxGeometry(segLen, WALL_H, WALL_T), 1, 2);
    const segMesh = new THREE.InstancedMesh(segGeo, MAT.stone, segs.length);
    for (let i = 0; i < segs.length; i++) {
      const a = segs[i];
      dummy.position.set(Math.cos(a) * R_WALL, WALL_H / 2, Math.sin(a) * R_WALL);
      dummy.rotation.set(0, a + Math.PI / 2, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      segMesh.setMatrixAt(i, dummy.matrix);
    }
    segMesh.instanceMatrix.needsUpdate = true;
    segMesh.frustumCulled = false;
    scene.add(segMesh);

    // Зубцы (мерлоны) через сегмент
    const mAngles = segs.filter((_, i) => i % 2 === 0);
    const merGeo = scaleUV(new THREE.BoxGeometry(1.4, 0.9, WALL_T + 0.1), 0.55, 0.32);
    const merMesh = new THREE.InstancedMesh(merGeo, MAT.stone, mAngles.length);
    for (let i = 0; i < mAngles.length; i++) {
      const a = mAngles[i];
      dummy.position.set(Math.cos(a) * R_WALL, WALL_H + 0.45, Math.sin(a) * R_WALL);
      dummy.rotation.set(0, a + Math.PI / 2, 0);
      dummy.updateMatrix();
      merMesh.setMatrixAt(i, dummy.matrix);
    }
    merMesh.instanceMatrix.needsUpdate = true;
    merMesh.frustumCulled = false;
    scene.add(merMesh);

    // Внутренний цоколь стены
    const skirt = new THREE.Mesh(
      new THREE.CylinderGeometry(R_WALL + 0.12, R_WALL + 0.46, 1.05, 144, 1, true),
      MAT.stoneSkirt
    );
    skirt.position.y = 0.52;
    scene.add(skirt);
  }

  function makeGate(scene, a) {
    const g = new THREE.Group();
    const RG = R_WALL + 0.5;
    g.position.set(Math.cos(a) * RG, 0, Math.sin(a) * RG);
    g.rotation.y = FACING(a);
    const towerMat = MAT.stone;
    for (const sx of [-3.2, 3.2]) {
      tiledBox(g, towerMat, 2.9, 8.8, 2.9, sx, 4.4, 0, 1, 4);
      addBox(g, MAT.stoneDark, 3.3, 0.55, 3.3, sx, 9.05, 0);
      const cone = new THREE.Mesh(Assets.geo.cone, MAT.roofSlateCone);
      cone.scale.set(2.35, 3.0, 2.35); cone.position.set(sx, 10.8, 0); g.add(cone);
      addSphere(g, MAT.gold, 0.16, 0.16, 0.16, sx, 12.4, 0);
      // знамя на башне
      addBox(g, MAT.bannerRed, 1.15, 2.5, 0.08, sx, 5.7, 1.56);
      addBox(g, MAT.woodDark, 1.42, 0.1, 0.12, sx, 7.02, 1.56);
    }
    // перекладина над воротами
    tiledBox(g, towerMat, 6.7, 2.4, 2.15, 0, 5.3, 0, 3, 1);
    for (const mx of [-2.4, -0.8, 0.8, 2.4]) addBox(g, MAT.stoneDark, 1.06, 0.88, 1.85, mx, 6.93, 0);
    // закрытые створки ворот
    addBox(g, MAT.gate, 3.72, 4.25, 0.32, 0, 2.12, 0.58);
    // гербовая балка над створками
    addBox(g, MAT.woodDark, 4.1, 0.26, 0.34, 0, 4.34, 0.72);
    // жаровни у входа
    for (const sx of [-2.05, 2.05]) {
      addBox(g, MAT.iron, 0.34, 0.5, 0.34, sx, 0.62, 1.25);
      const fl = new THREE.Mesh(Assets.geo.cone, MAT.fire);
      fl.scale.set(0.3, 0.75, 0.3); fl.position.set(sx, 1.2, 1.25); g.add(fl);
    }
    scene.add(g);
  }

  function makeCornerTower(scene, a) {
    const RT = R_WALL + 2.25;
    const g = new THREE.Group();
    g.position.set(Math.cos(a) * RT, 0, Math.sin(a) * RT);
    const body = new THREE.Mesh(GEO.towerCyl, MAT.stone);
    body.scale.set(3.0, 11.2, 3.0); body.position.y = 5.6; g.add(body);
    const crown = new THREE.Mesh(GEO.towerCrown, MAT.stoneDark);
    crown.position.y = 11.5; g.add(crown);
    const cone = new THREE.Mesh(Assets.geo.cone, MAT.roofSlateCone);
    cone.scale.set(3.6, 4.4, 3.6); cone.position.y = 13.95; g.add(cone);
    addSphere(g, MAT.gold, 0.24, 0.24, 0.24, 0, 16.3, 0);
    // бойницы-окна с тёплым светом, обращённые к арене
    for (const wy of [5.3, 7.4, 9.3]) {
      const w = new THREE.Mesh(Assets.geo.box, MAT.window);
      const rr = RT - 2.92;
      w.scale.set(0.72, 0.92, 0.14);
      w.position.set(Math.cos(a) * rr, wy, Math.sin(a) * rr);
      w.rotation.y = FACING(a);
      scene.add(w);
    }
    scene.add(g);
  }

  /* ------------------------------ Сборка мира ------------------------------ */
  const OUTER_HOUSES = [
    // угол (град), радиус, ширина, глубина, высота, крыша — фоновые дома за стеной (арена x2)
    [0, 101.0, 7.6, 6.0, 6.4, 3.5], [90, 102.0, 7.2, 5.8, 6.0, 3.4], [180, 100.0, 7.8, 6.2, 6.6, 3.6], [270, 101.6, 7.4, 5.9, 6.2, 3.4],
    [24, 89.0, 6.9, 5.6, 5.9, 3.2], [56, 92.0, 7.4, 5.8, 6.3, 3.4], [124, 90.4, 7.0, 5.6, 6.0, 3.3], [156, 88.0, 7.5, 6.0, 6.5, 3.5],
    [204, 91.2, 7.1, 5.7, 6.1, 3.3], [236, 89.2, 7.6, 5.9, 6.6, 3.5], [304, 92.8, 7.2, 5.8, 6.2, 3.4], [336, 87.6, 6.8, 5.5, 5.8, 3.2],
    [39, 108.0, 8.0, 6.2, 7.0, 3.8], [311, 110.0, 8.2, 6.4, 7.2, 3.9], [150, 109.0, 7.8, 6.0, 6.8, 3.7], [222, 111.0, 8.0, 6.2, 7.0, 3.8]
  ];

  function instanced(scene, geo, mat, items, apply) {
    if (!items.length) return null;
    const mesh = new THREE.InstancedMesh(geo, mat, items.length);
    const d = new THREE.Object3D();
    const col = new THREE.Color();
    for (let i = 0; i < items.length; i++) {
      d.position.set(0, 0, 0); d.rotation.set(0, 0, 0); d.scale.set(1, 1, 1);
      apply(d, items[i], i);
      d.updateMatrix();
      mesh.setMatrixAt(i, d.matrix);
      if (items[i].color && mesh.setColorAt) { col.set(items[i].color); mesh.setColorAt(i, col); }
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  }

  // Освобождает старую группу мира (геометрии/материалы, созданные при сборке, но не общие).
  function disposeWorld(root) {
    if (!root) return;
    if (root.parent) root.parent.remove(root);
    const sharedGeo = new Set();
    for (const k in GEO) if (GEO[k] && GEO[k].isBufferGeometry) sharedGeo.add(GEO[k]);
    for (const k in Assets.geo) if (Assets.geo[k] && Assets.geo[k].isBufferGeometry) sharedGeo.add(Assets.geo[k]);
    const sharedMat = new Set();
    for (const k in MAT) if (MAT[k] && MAT[k].isMaterial) sharedMat.add(MAT[k]);
    for (const k in Assets.mat) if (Assets.mat[k] && Assets.mat[k].isMaterial) sharedMat.add(Assets.mat[k]);
    root.traverse((n) => {
      if (!n.isMesh) return;
      if (n.geometry && !sharedGeo.has(n.geometry)) n.geometry.dispose?.();
      const mats = Array.isArray(n.material) ? n.material : [n.material];
      for (const m of mats) if (m && !sharedMat.has(m) && m.dispose) m.dispose();
    });
  }

  // Стационарный сундук с лутом: интерактивный, с коллизией, открывается по E или вплотную.
  function makeLootChestMesh() {
    const g = new THREE.Group();
    const glowMat = new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
    const glow = new THREE.Mesh(Assets.geo.ring, glowMat);
    glow.rotation.x = -Math.PI / 2; glow.position.y = 0.06; glow.scale.setScalar(2.5);
    g.add(glow);
    addBox(g, MAT.stoneDark, 1.3, 0.16, 1.08, 0, 0.08, 0);
    addBox(g, MAT.wood, 1.06, 0.62, 0.82, 0, 0.47, 0);
    addBox(g, MAT.iron, 0.12, 0.66, 0.86, -0.42, 0.48, 0);
    addBox(g, MAT.iron, 0.12, 0.66, 0.86, 0.42, 0.48, 0);
    addBox(g, MAT.gold, 0.22, 0.26, 0.1, 0, 0.56, 0.44);
    const lid = new THREE.Group();
    lid.position.set(0, 0.8, -0.41);
    addBox(lid, MAT.gold, 1.1, 0.26, 0.86, 0, 0.1, 0.41);
    addBox(lid, MAT.iron, 0.14, 0.3, 0.9, -0.42, 0.1, 0.41);
    addBox(lid, MAT.iron, 0.14, 0.3, 0.9, 0.42, 0.1, 0.41);
    g.add(lid);
    return { group: g, lid, glow, glowMat };
  }

  function buildWorldW() {
    ensureInit();
    if (this.worldGroup) disposeWorld(this.worldGroup);
    const root = new THREE.Group();
    root.name = "world";
    this.worldGroup = root;
    this.scene.add(root);
    const scene = root;

    const stage = Math.max(1, this.stage || 1);
    this.worldStage = stage;
    // Детерминированный генератор расстановки для каждого этапа: свой узор и свои радиусы.
    let seed = ((stage * 7349 + 1931) % 233280) || 17;
    const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
    const roff = Math.sin((stage - 1) * 1.45) * 0.06; // лёгкий сдвиг колец домов, безопасный для дорог
    const sIdx = stage - 1;

    this.obstacles = [];
    this.mapBuildings = [];
    this.mapProps = [];
    this.lootChests = [];

    /* --- Земля --- */
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(600, 600, 1, 1), MAT.grass);
    ground.rotation.x = -Math.PI / 2;
    scene.add(ground);

    /* --- Центральная мощёная площадь --- */
    const plaza = new THREE.Mesh(new THREE.CircleGeometry(PLAZA_R, 56), MAT.cobblePlaza);
    plaza.rotation.x = -Math.PI / 2; plaza.position.y = 0.03;
    scene.add(plaza);
    const plazaRim = new THREE.Mesh(new THREE.RingGeometry(PLAZA_R - 0.32, PLAZA_R + 0.24, 56), MAT.cobbleDark);
    plazaRim.rotation.x = -Math.PI / 2; plazaRim.position.y = 0.048;
    scene.add(plazaRim);
    const medallion = new THREE.Mesh(new THREE.RingGeometry(2.55, 3.0, 40), MAT.cobbleDark);
    medallion.rotation.x = -Math.PI / 2; medallion.position.y = 0.052;
    scene.add(medallion);
    const medallionIn = new THREE.Mesh(new THREE.CircleGeometry(2.55, 32), MAT.cobble);
    medallionIn.rotation.x = -Math.PI / 2; medallionIn.position.y = 0.042;
    scene.add(medallionIn);

    /* --- Четыре мощёные дорожки к воротам --- */
    const pathGeo = scaleUV(new THREE.PlaneGeometry(PATH_END, PATH_W), 24, 1.3);
    pathGeo.rotateX(-Math.PI / 2);
    for (const a of PATH_ANGLES) {
      const u = [Math.cos(a), Math.sin(a)], t = [-Math.sin(a), Math.cos(a)];
      const path = new THREE.Mesh(pathGeo, MAT.cobble);
      path.position.set(u[0] * PATH_END / 2, 0.026, u[1] * PATH_END / 2);
      path.rotation.y = -a;
      scene.add(path);
      // бордюрные камни по краям (начиная от кромки площади)
      const cLen = PATH_END - PLAZA_R - 0.2, cMid = PLAZA_R + 0.2 + cLen / 2;
      for (const s of [-1, 1]) {
        const off = PATH_W / 2 + 0.13;
        const cx = u[0] * cMid + t[0] * off * s, cz = u[1] * cMid + t[1] * off * s;
        addBox(scene, MAT.curb, 0.24, 0.09, cLen, cx, 0.04, cz, Math.PI / 2 - a);
      }
    }

    /* --- Тонкая золотая граница игровой зоны (подсказка, где предел арены) --- */
    const boundMat = new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0.2, depthWrite: false });
    const boundR = ARENA_RADIUS - 0.86;
    const bound = new THREE.Mesh(new THREE.RingGeometry(boundR - 0.09, boundR + 0.09, 160), boundMat);
    bound.rotation.x = -Math.PI / 2; bound.position.y = 0.04;
    scene.add(bound);

    /* --- Проверки свободных мест для пропсов --- */
    const inPath = (x, z, pad = 1.0) => {
      for (const ga of PATH_ANGLES) {
        const c = Math.cos(ga), s = Math.sin(ga);
        const along = x * c + z * s, perp = Math.abs(-x * s + z * c);
        if (along > PLAZA_R - 0.6 && perp < PATH_W / 2 + pad) return true;
      }
      return false;
    };
    const buildingHit = (x, z, r, gap) => {
      const list = this.mapBuildings;
      for (let i = 0; i < list.length; i++) {
        const h = list[i];
        const dx = x - h.x, dz = z - h.z;
        const c = Math.cos(h.ry), s = Math.sin(h.ry);
        const lx = dx * c - dz * s, lz = dx * s + dz * c;
        if (Math.abs(lx) < h.w / 2 + r + gap && Math.abs(lz) < h.d / 2 + r + gap) return true;
      }
      return false;
    };
    const spotFree = (x, z, r, gap = 1.2, needPathClear = true) => {
      const d = Math.hypot(x, z);
      if (d < PLAZA_R + r + 0.8) return false;
      if (d > ARENA_RADIUS - r - 1.0) return false;
      if (needPathClear && inPath(x, z, r + 0.6)) return false;
      if (buildingHit(x, z, r, gap)) return false;
      const pl = (this.player && this.player.alive && this.state === "playing") ? this.player : null;
      if (pl && Math.hypot(x - pl.pos.x, z - pl.pos.z) < r + 3.4) return false;
      const obs = this.obstacles;
      for (let i = 0; i < obs.length; i++) {
        const o = obs[i];
        const minD = r + o.r + gap;
        const dx = x - o.x, dz = z - o.z;
        if (dx * dx + dz * dz < minD * minD) return false;
      }
      return true;
    };
    const findSpot = (r, gap, rMin, rMax, tries = 60, needPathClear = true) => {
      for (let t = 0; t < tries; t++) {
        const a = rnd() * TAU_W;
        const d = Math.sqrt(rMin * rMin + rnd() * (rMax * rMax - rMin * rMin));
        const x = Math.cos(a) * d, z = Math.sin(a) * d;
        if (spotFree(x, z, r, gap, needPathClear)) return { x, z };
      }
      return null;
    };

    /* --- Дома внутри города: внутреннее кольцо (детальные) и внешнее кольцо --- */
    const wallMats = [MAT.plasterCream, MAT.plasterOchre, MAT.plasterCream, MAT.plasterPale];
    const roofSlates = [MAT.roofSlate, MAT.roofTile, MAT.roofSlate, MAT.roofSlate, MAT.roofTile];
    const addHouse = (o, detail) => {
      const g = makeHouse(o);
      scene.add(g);
      this.mapBuildings.push({ x: o.x, z: o.z, w: o.w, d: o.d, ry: o.ry, roof: o.roofStyle === "gable" });
      const cr = o.d * 0.46;
      const n = Math.max(2, Math.round(o.w / (cr * 1.25)));
      const span = Math.max(0, o.w / 2 - cr * 0.55);
      for (let k = 0; k < n; k++) {
        const lx = n === 1 ? 0 : -span + (2 * span * k) / (n - 1);
        this.obstacles.push({
          kind: "house",
          x: o.x + Math.cos(o.ry) * lx,
          z: o.z - Math.sin(o.ry) * lx,
          r: cr
        });
      }
      void detail;
    };
    for (let i = 0; i < 12; i++) {
      const a = roff + ((15 + i * 30) * Math.PI) / 180;
      const r = 31.8 + (((i * 7 + stage * 3) % 5) - 2) * 0.55 + [0, 0.5, 0.15, 0.7, 0, 0.25][i % 6];
      const w = 5.2 + ((i * 7 + stage) % 5) * 0.28;
      const d = 4.2 + ((i * 3 + stage) % 4) * 0.18;
      const h = 4.5 + ((i * 5) % 4) * 0.22;
      const roofH = 2.7 + ((i * 2 + stage) % 3) * 0.28;
      const gable = (i + stage) % 2 === 1;
      const roofMat = roofSlates[(i * 2 + stage) % roofSlates.length];
      const o = {
        x: Math.cos(a) * r, z: Math.sin(a) * r, ry: FACING(a),
        w, d, h, roofH, doorSide: (i + stage) % 3 === 0 ? -1 : 1,
        wallMat: wallMats[(i + stage) % wallMats.length], roofMat: roofMat === MAT.roofTile ? MAT.roofTile : MAT.roofSlate,
        roofTile: roofMat === MAT.roofTile, roofStyle: gable ? "gable" : "eaves", detail: true
      };
      addHouse(o, true);
    }
    for (let i = 0; i < 12; i++) {
      const a = roff * 0.7 + ((15 + i * 30) * Math.PI) / 180;
      const r = 54.6 + (((i * 5 + stage * 4) % 5) - 2) * 0.8;
      const w = 5.4 + ((i * 5 + stage) % 4) * 0.3;
      const d = 4.3 + ((i * 2 + stage) % 4) * 0.18;
      const h = 4.6 + ((i * 3) % 4) * 0.24;
      const roofH = 2.8 + ((i + stage) % 3) * 0.28;
      const gable = (i + stage) % 2 === 0;
      const roofMat = roofSlates[(i * 3 + stage + 1) % roofSlates.length];
      const o = {
        x: Math.cos(a) * r, z: Math.sin(a) * r, ry: FACING(a),
        w, d, h, roofH, doorSide: (i + stage) % 2 === 0 ? -1 : 1,
        wallMat: wallMats[(i * 2 + stage + 1) % wallMats.length], roofMat: roofMat === MAT.roofTile ? MAT.roofTile : MAT.roofSlate,
        roofTile: roofMat === MAT.roofTile, roofStyle: gable ? "gable" : "eaves", detail: (i + stage) % 3 === 0
      };
      addHouse(o, o.detail);
    }

    /* --- Рыночные прилавки: знакомые 4 у площади + случайные в новых кварталах --- */
    const stallAngles = [60, 120, 240, 300];
    const awnMats = [MAT.awningRed, MAT.awningBlue, MAT.awningGreen, MAT.awningRed];
    const addStall = (o, awnMat) => {
      scene.add(makeStall({ x: o.x, z: o.z, ry: o.ry, awnMat }));
      for (const lx of [-0.75, 0.75]) {
        const lz = 0.25;
        this.obstacles.push({
          kind: "stall", x: o.x + Math.cos(o.ry) * lx + Math.sin(o.ry) * lz,
          z: o.z - Math.sin(o.ry) * lx + Math.cos(o.ry) * lz, r: 1.12
        });
      }
      this.mapProps.push({ kind: "stall", x: o.x, z: o.z, ry: o.ry });
    };
    for (let i = 0; i < stallAngles.length; i++) {
      const a = (stallAngles[i] * Math.PI) / 180, r = 16.6;
      const ry = FACING(a) + (i % 2 ? 0.1 : -0.1);
      addStall({ x: Math.cos(a) * r, z: Math.sin(a) * r, ry }, awnMats[i]);
    }
    const outerStallCount = 6 + Math.min(4, sIdx);
    for (let i = 0; i < outerStallCount; i++) {
      const spot = findSpot(1.75, 2.1, 32, 62, 70);
      if (!spot) continue;
      const a = Math.atan2(spot.z, spot.x);
      const ry = FACING(a) + (rnd() - 0.5) * 0.5;
      addStall({ x: spot.x, z: spot.z, ry }, awnMats[(i + stage) % awnMats.length]);
      // прилавок занимает вытянутый прямоугольник — добавляем ещё пару коллизий по краям
      for (const lx of [-1.35, 1.35]) {
        this.obstacles.push({
          kind: "stall", x: spot.x + Math.cos(ry) * lx, z: spot.z - Math.sin(ry) * lx, r: 0.95
        });
      }
    }

    /* --- Колодцы --- */
    const addWell = (x, z, ry) => {
      scene.add(makeWell({ x, z, ry }));
      this.obstacles.push({ kind: "well", x, z, r: 1.85 });
      this.mapProps.push({ kind: "well", x, z });
    };
    {
      const a = Math.PI / 4, r = 16.7;
      addWell(Math.cos(a) * r, Math.sin(a) * r, FACING(a) + 0.3);
    }
    const wellPlan = [[Math.PI * 0.75, 38 + (sIdx % 3) * 1.4], [Math.PI * 1.25, 44 + ((sIdx + 1) % 3) * 1.5], [Math.PI * 1.75, 40 + ((sIdx + 2) % 3) * 1.4]];
    for (let i = 0; i < wellPlan.length; i++) {
      const [a, r] = wellPlan[i];
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (!spotFree(x, z, 1.9, 2.0)) {
        const sp = findSpot(1.9, 2.0, 32, 60);
        if (!sp) continue;
        addWell(sp.x, sp.z, FACING(Math.atan2(sp.z, sp.x)) + 0.3);
      } else addWell(x, z, FACING(a) + 0.3 + i * 0.4);
    }

    /* --- Жаровни: у площади и в новых кварталах --- */
    const addBrazier = (x, z) => {
      scene.add(makeBrazier({ x, z }));
      this.obstacles.push({ kind: "brazier", x, z, r: 0.62 });
      this.mapProps.push({ kind: "brazier", x, z });
    };
    for (const a of [Math.PI / 4, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75]) {
      addBrazier(Math.cos(a) * 13.1, Math.sin(a) * 13.1);
    }
    for (const a0 of [Math.PI / 4, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75]) {
      const a = a0 + (sIdx % 4) * 0.11;
      const r = 46.5 + ((sIdx * 3) % 4) * 1.1;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (spotFree(x, z, 0.7, 1.2)) addBrazier(x, z);
      else { const sp = findSpot(0.7, 1.6, 30, 60); if (sp) addBrazier(sp.x, sp.z); }
    }

    /* --- Уличные фонари вдоль всех четырёх дорог --- */
    const lampRadii = [21.3, 36.0, 50.0, 63.0];
    for (const a of PATH_ANGLES) {
      const u = [Math.cos(a), Math.sin(a)], t = [-Math.sin(a), Math.cos(a)];
      for (let li = 0; li < lampRadii.length; li++) {
        const rr = lampRadii[li];
        for (const s of [-1, 1]) {
          const off = PATH_W / 2 + 1.08;
          const lx = u[0] * rr + t[0] * off * s, lz = u[1] * rr + t[1] * off * s;
          const ry = Math.atan2(s * Math.cos(a), s * Math.sin(a));
          scene.add(makeLamp({ x: lx, z: lz, ry }));
          this.obstacles.push({ kind: "lamp", x: lx, z: lz, r: 0.32 });
          this.mapProps.push({ kind: "lamp", x: lx, z: lz, ry });
        }
      }
    }

    /* --- Деревья внутри города --- */
    const innerTrees = [];
    for (const deg of [30, 60, 120, 150, 210, 240, 300, 330]) {
      const a = (deg * Math.PI) / 180;
      const r = 20.3 + (((deg * 7) % 5) - 2) * 0.12 + Math.sin(sIdx * 0.9 + deg) * 0.25;
      const s = 1.06 + ((deg * 3 + stage) % 4) * 0.05;
      const tx = Math.cos(a) * r, tz = Math.sin(a) * r;
      this.makeTree(tx, tz, s, true);
      innerTrees.push({ x: tx, z: tz, s });
    }
    const extraTreeCount = 16 + Math.min(8, sIdx * 2);
    for (let i = 0; i < extraTreeCount; i++) {
      const s = 0.96 + rnd() * 0.3;
      const rr = 0.6 * s + 0.14;
      const spot = findSpot(rr, 1.9, 27, 63.5, 70);
      if (!spot) continue;
      this.makeTree(spot.x, spot.z, s, true, rr);
      innerTrees.push({ x: spot.x, z: spot.z, s });
    }
    /* --- Деревья у самой стены (декоративные, без коллизии) --- */
    for (let i = 0; i < 22; i++) {
      const a = ((i + 0.4) / 22) * TAU_W;
      const r = 67.2 + rnd() * 1.4;
      this.makeTree(Math.cos(a) * r, Math.sin(a) * r, 0.95 + rnd() * 0.25, false, null, false);
    }

    /* --- Валуны --- */
    const addBoulder = (bx, bz, s, rot) => {
      const sx = 1.12 * s, sy = 0.82 * s, sz = 1.02 * s;
      const m = new THREE.Mesh(Assets.geo.sphere, MAT.rock);
      m.scale.set(sx, sy, sz);
      m.position.set(bx, sy * 0.66, bz);
      m.rotation.set(0.2, rot, 0.12);
      scene.add(m);
      this.obstacles.push({ kind: "rock", x: bx, z: bz, r: Math.max(sx, sz) * 0.86 });
    };
    for (let i = 0; i < 12; i++) {
      const s = 0.9 + rnd() * 0.35;
      const rr = 1.12 * s * 0.86;
      const spot = findSpot(rr, 1.5, 27, 63, 60);
      if (!spot) continue;
      addBoulder(spot.x, spot.z, s, rnd() * Math.PI);
    }
    const wallRocks = [[7, 64.2, 1.0], [67, 64.6, 1.1], [97, 64.0, 0.92], [187, 64.2, 1.05], [277, 64.4, 0.95], [317, 64.2, 1.02], [40, 65.2, 0.9], [140, 65.0, 1.0], [230, 65.1, 0.95], [330, 64.9, 1.05]];
    for (const [deg, r, s] of wallRocks) {
      const a = ((deg + sIdx * 9) * Math.PI) / 180;
      const bx = Math.cos(a) * r, bz = Math.sin(a) * r;
      if (!inPath(bx, bz, 2.2)) addBoulder(bx, bz, s, deg * 0.37);
    }

    /* --- Крепостная стена, ворота, угловые башни, знамёна --- */
    buildWall(scene);
    for (const a of PATH_ANGLES) makeGate(scene, a);
    for (const deg of [45, 135, 225, 315]) makeCornerTower(scene, (deg * Math.PI) / 180);
    const banners = [30, 60, 120, 150, 210, 240, 300, 330];
    const bMats = [MAT.bannerRed, MAT.bannerBlue, MAT.bannerGreen, MAT.bannerRed, MAT.bannerBlue, MAT.bannerGreen, MAT.bannerRed, MAT.bannerBlue];
    for (let i = 0; i < banners.length; i++) addBanner(scene, (banners[i] * Math.PI) / 180, bMats[i]);

    /* --- Фоновые дома и деревья за стеной --- */
    const outerWallMats = [MAT.plasterCream, MAT.plasterOchre, MAT.plasterPale];
    const outerRoofMats = [MAT.roofSlate, MAT.roofTile, MAT.roofSlate, MAT.roofTile];
    const outerList = [];
    for (let i = 0; i < OUTER_HOUSES.length; i++) {
      const [deg, r, w, d, h, roofH] = OUTER_HOUSES[i];
      const a = (deg * Math.PI) / 180;
      const rm = outerRoofMats[(i * 3 + 1) % outerRoofMats.length];
      const o = {
        x: Math.cos(a) * r, z: Math.sin(a) * r, ry: FACING(a) + ((i % 3) - 1) * 0.12,
        w, d, h, roofH, wallMat: outerWallMats[i % 3], roofMat: rm, roofTile: rm === MAT.roofTile,
        roofStyle: i % 2 ? "gable" : "eaves", detail: false
      };
      scene.add(makeHouse(o));
      outerList.push(o);
    }
    for (let i = 0; i < 46; i++) {
      const a = ((i + 0.35) / 46) * TAU_W;
      if (angleNearGate(a, 0.085)) continue;
      const r = 80.2 + ((i * 7) % 6) * 4.4;
      const tx = Math.cos(a) * r, tz = Math.sin(a) * r;
      let ok = true;
      for (const o of outerList) {
        if (Math.hypot(tx - o.x, tz - o.z) < Math.max(o.w, o.d) * 0.5 + 2.8) { ok = false; break; }
      }
      if (!ok) continue;
      this.makeTree(tx, tz, 1.18 + ((i * 5) % 5) * 0.11, false, null, false);
    }

    /* --- Сундуки с лутом (этап меняет и их количество/места) --- */
    const chestCount = 8 + Math.min(5, sIdx);
    for (let t = 0; t < 700 && this.lootChests.length < chestCount; t++) {
      const a = rnd() * TAU_W;
      const d = Math.sqrt(14.4 * 14.4 + rnd() * (63.2 * 63.2 - 14.4 * 14.4));
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (!spotFree(x, z, 1.15, 2.3, true)) continue;
      let close = false;
      for (const c of this.lootChests) if (Math.hypot(c.x - x, c.z - z) < 9.5) { close = true; break; }
      if (close) continue;
      const built = makeLootChestMesh();
      built.group.position.set(x, 0, z);
      built.group.rotation.y = -Math.atan2(z, x) - Math.PI / 2 + (rnd() - 0.5) * 0.5;
      scene.add(built.group);
      const chest = { x, z, mesh: built.group, lid: built.lid, glow: built.glow, glowMat: built.glowMat, opened: false, openT: 0, phase: rnd() * TAU_W };
      this.lootChests.push(chest);
      this.obstacles.push({ kind: "chest", x, z, r: 1.05, chest });
    }

    /* --- Трава, цветы, кусты, мухоморы (инстансы, без коллизий) --- */
    const obs = this.obstacles;
    const isFreeGrass = (x, z) => {
      const r = Math.hypot(x, z);
      if (r < PLAZA_R + 0.7 || r > ARENA_RADIUS - 0.95) return false;
      if (inPath(x, z, 0.55)) return false;
      if (buildingHit(x, z, 0.3, 0.15)) return false;
      for (let i = 0; i < obs.length; i++) {
        const o = obs[i];
        if (Math.hypot(x - o.x, z - o.z) < o.r + 0.22) return false;
      }
      return true;
    };

    // Трава-пучки
    const tuftItems = [];
    for (let t = 0; t < 4200 && tuftItems.length < 760; t++) {
      const a = (t * 2.39996) % TAU_W, r = 11.5 + ((t * 0.61803) % 1) * 54.2;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (!isFreeGrass(x, z)) continue;
      tuftItems.push({ x, z, s: 0.75 + ((t * 7) % 5) * 0.13, ry: (t * 1.7) % Math.PI, tilt: (((t * 13) % 5) - 2) * 0.07, color: ["#5d8a44", "#6a9950", "#4f7c3a", "#75a356", "#638f48"][t % 5] });
    }
    const tuftGeo = new THREE.ConeGeometry(1, 1, 4);
    instanced(scene, tuftGeo, lam({ color: 0xffffff }), tuftItems, (d, it) => {
      d.position.set(it.x, 0.27 * it.s, it.z);
      d.rotation.set(it.tilt, it.ry, it.tilt);
      d.scale.set(0.13 * it.s, 0.54 * it.s, 0.13 * it.s);
    });

    // Полевые цветы
    const flowerItems = [];
    const fCols = ["#f0d264", "#f4efdf", "#e7a3bd", "#f0d264", "#b9a6e8", "#f4efdf"];
    for (let t = 0; t < 2600 && flowerItems.length < 360; t++) {
      const a = (t * 2.39996 + 1.3) % TAU_W, r = 11.6 + ((t * 0.61803 + 0.37) % 1) * 53.8;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (!isFreeGrass(x, z)) continue;
      flowerItems.push({ x, z, s: 0.8 + (t % 4) * 0.12, ry: t, color: fCols[t % fCols.length] });
    }
    const flowerGeo = new THREE.OctahedronGeometry(1, 0);
    instanced(scene, flowerGeo, bas({ color: 0xffffff }), flowerItems, (d, it) => {
      d.position.set(it.x, 0.34 + 0.04 * it.s, it.z);
      d.rotation.set(0, it.ry, 0);
      d.scale.set(0.115 * it.s, 0.095 * it.s, 0.115 * it.s);
    });

    // Кусты у домов и деревьев
    const bushItems = [];
    for (let i = 0; i < this.mapBuildings.length; i++) {
      const h = this.mapBuildings[i];
      const c = Math.cos(h.ry), s = Math.sin(h.ry);
      for (const side of [-1, 1]) {
        const lx = side * (h.w / 2 + 0.75), lz = h.d / 2 + 0.55;
        const x = h.x + c * lx + s * lz, z = h.z - s * lx + c * lz;
        if (!isFreeGrass(x, z)) continue;
        bushItems.push({ x, z, s: 0.78 + ((i + (side > 0 ? 1 : 0)) % 4) * 0.12, ry: i * 1.3 + side });
      }
    }
    for (let t = 0; t < 1100 && bushItems.length < 160; t++) {
      const a = (t * 2.39996 + 0.6) % TAU_W, r = 12.6 + ((t * 0.61803 + 0.11) % 1) * 52.0;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (!isFreeGrass(x, z)) continue;
      bushItems.push({ x, z, s: 0.7 + (t % 5) * 0.1, ry: t * 0.9 });
    }
    instanced(scene, Assets.geo.sphere, MAT.leafB, bushItems, (d, it) => {
      d.position.set(it.x, 0.32 * it.s, it.z);
      d.rotation.set(0, it.ry, 0);
      d.scale.set(0.68 * it.s, 0.52 * it.s, 0.68 * it.s);
    });
    for (let i = 0; i < Math.min(bushItems.length, 60); i++) {
      const b = bushItems[i];
      const extra = new THREE.Mesh(Assets.geo.sphere, MAT.leafC);
      extra.scale.set(0.44 * b.s, 0.36 * b.s, 0.44 * b.s);
      extra.position.set(b.x + 0.36 * b.s, 0.44 * b.s, b.z - 0.2 * b.s);
      scene.add(extra);
    }

    // Мухоморы: у деревьев и у домов
    const mush = [];
    const addCluster = (cx, cz, n) => {
      for (let k = 0; k < n; k++) {
        const da = k * 2.2 + cx * 3.1, dr = 0.18 + k * 0.16;
        const x = cx + Math.cos(da) * dr, z = cz + Math.sin(da) * dr;
        if (Math.hypot(x, z) > ARENA_RADIUS - 1.0) continue;
        mush.push({ x, z, s: 0.78 + ((k * 5 + n * 3) % 4) * 0.14, ry: k * 1.9 + cx });
      }
    };
    for (const t of innerTrees) {
      for (let c = 0; c < 3; c++) {
        const a = t.x * 0.7 + c * 2.1, d = 1.55 + c * 0.42;
        const cx = t.x + Math.cos(a) * d, cz = t.z + Math.sin(a) * d;
        if (!isFreeGrass(cx, cz)) continue;
        addCluster(cx, cz, 2 + (c % 2));
      }
    }
    for (let i = 0; i < this.mapBuildings.length; i += 1) {
      if (i % 2 !== 0 && i % 5 !== 0) continue;
      const h = this.mapBuildings[i];
      const c = Math.cos(h.ry), s = Math.sin(h.ry);
      for (const side of [-1, 1]) {
        const lx = side * (h.w / 2 + 1.35), lz = h.d / 2 + 0.65;
        const cx = h.x + c * lx + s * lz, cz = h.z - s * lx + c * lz;
        if (!isFreeGrass(cx, cz)) continue;
        addCluster(cx, cz, 2 + (i % 2));
      }
    }
    instanced(scene, GEO.mushCapGeo, MAT.mushCap, mush, (d, it) => {
      d.position.set(it.x, 0.46 * it.s, it.z);
      d.rotation.set(0.06 * Math.sin(it.ry), it.ry, 0.07 * Math.cos(it.ry));
      d.scale.set(0.37 * it.s, 0.3 * it.s, 0.37 * it.s);
    });
    instanced(scene, GEO.cyl, MAT.mushStalk, mush, (d, it) => {
      d.position.set(it.x, 0.24 * it.s, it.z);
      d.scale.set(0.085 * it.s, 0.48 * it.s, 0.085 * it.s);
    });
  }


  /* ------------------------------ Мини-карта ------------------------------ */
  // Городская мини-карта в духе Go Next!: тёмно-зелёный круг, дорожки, дома, стены, золото и враги.
  function updateMinimapW() {
    const canvas = $("minimap-canvas");
    if (!canvas || !canvas.getContext) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    if (canvas.width !== 352) { canvas.width = 352; canvas.height = 352; canvas._mmScaled = false; }
    if (!canvas._mmScaled) { ctx.setTransform(2, 0, 0, 2, 0, 0); canvas._mmScaled = true; }

    const S = 176, cx = S / 2, cy = S / 2, mapR = S / 2 - 6;
    const MAP_RAD = 78.5;
    const k = mapR / MAP_RAD;
    const wx = (x) => cx + x * k;
    const wz = (z) => cy + z * k;
    ctx.clearRect(0, 0, S, S);

    const oct = (r) => {
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = Math.PI / 8 + i * Math.PI / 4;
        const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r;
        if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
      }
      ctx.closePath();
    };
    // тёмный восьмиугольный кант
    oct(mapR + 4.2); ctx.fillStyle = "#0a111b"; ctx.fill();

    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, mapR, 0, TAU_W); ctx.clip();

    /* --- Застенье и трава --- */
    ctx.fillStyle = "#22331f"; ctx.fillRect(0, 0, S, S);
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, (R_WALL - 1.1) * k, 0, TAU_W); ctx.clip();
    ctx.fillStyle = "#3d5a37"; ctx.fillRect(0, 0, S, S);
    for (let gy = 0; gy < S; gy += 7) for (let gx = 0; gx < S; gx += 7) {
      const h = hs(gx * 0.13 + 1.7, gy * 0.17 + 3.1);
      if (h > 0.66) { ctx.fillStyle = h > 0.86 ? "rgba(92,120,72,0.42)" : "rgba(46,72,46,0.5)"; ctx.fillRect(gx, gy, 7, 7); }
    }
    ctx.restore();

    /* --- Дорожки и площадь --- */
    const pw = PATH_W * k;
    for (const a of PATH_ANGLES) {
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(a);
      ctx.fillStyle = "#8d8874";
      ctx.fillRect(0, -pw / 2, (R_WALL + 1.5) * k, pw);
      ctx.fillStyle = "rgba(52,50,42,0.28)";
      for (let t = 12; t < (R_WALL + 1) * k; t += 5.2) {
        ctx.fillRect(t, -pw / 2 + 1, 2.2, 1.6);
        ctx.fillRect(t + 2.4, pw / 2 - 2.6, 2.2, 1.6);
      }
      ctx.restore();
    }
    // площадь
    ctx.beginPath(); ctx.arc(cx, cy, PLAZA_R * k, 0, TAU_W);
    ctx.fillStyle = "#969079"; ctx.fill();
    ctx.lineWidth = 1.6; ctx.strokeStyle = "#b7ad8c"; ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, PLAZA_R * k - 2.2, 0, TAU_W);
    ctx.lineWidth = 0.8; ctx.strokeStyle = "rgba(50,48,40,0.55)"; ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, 2.7 * k, 0, TAU_W);
    ctx.lineWidth = 1.4; ctx.strokeStyle = "#c9b98c"; ctx.stroke();
    // плиточный узор площади
    ctx.strokeStyle = "rgba(60,56,44,0.3)"; ctx.lineWidth = 0.7;
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 3.05 * k, cy + Math.sin(a) * 3.05 * k);
      ctx.lineTo(cx + Math.cos(a) * (PLAZA_R * k - 2.4), cy + Math.sin(a) * (PLAZA_R * k - 2.4));
      ctx.stroke();
    }

    /* --- Крепостная стена с воротами и башнями --- */
    const wr = R_WALL * k;
    ctx.lineCap = "butt";
    ctx.strokeStyle = "#2a322f"; ctx.lineWidth = 5.4;
    for (let q = 0; q < 4; q++) {
      ctx.beginPath(); ctx.arc(cx, cy, wr, q * Math.PI / 2 + 0.15, (q + 1) * Math.PI / 2 - 0.15); ctx.stroke();
    }
    ctx.strokeStyle = "#b4b8ad"; ctx.lineWidth = 3.2;
    for (let q = 0; q < 4; q++) {
      ctx.beginPath(); ctx.arc(cx, cy, wr, q * Math.PI / 2 + 0.15, (q + 1) * Math.PI / 2 - 0.15); ctx.stroke();
    }
    // зубцы-тики на стене
    ctx.fillStyle = "#d8d9cc";
    for (let i = 0; i < 64; i++) {
      const a = (i + 0.5) / 64 * TAU_W;
      let nearGate = false;
      for (const ga of PATH_ANGLES) {
        if (Math.abs(Math.atan2(Math.sin(a - ga), Math.cos(a - ga))) < 0.16) { nearGate = true; break; }
      }
      if (nearGate) continue;
      const px = cx + Math.cos(a) * (wr + 1.6), py = cy + Math.sin(a) * (wr + 1.6);
      ctx.fillRect(px - 1, py - 1, 2, 2);
    }
    // угловые башни
    for (const deg of [45, 135, 225, 315]) {
      const a = (deg * Math.PI) / 180;
      const tr = (R_WALL + 2.25) * k;
      const px = cx + Math.cos(a) * tr, py = cy + Math.sin(a) * tr;
      ctx.beginPath(); ctx.arc(px, py, 4.6, 0, TAU_W);
      ctx.fillStyle = "#c2c6bc"; ctx.fill();
      ctx.lineWidth = 1.3; ctx.strokeStyle = "#2b3331"; ctx.stroke();
      ctx.beginPath(); ctx.arc(px, py, 1.9, 0, TAU_W);
      ctx.fillStyle = "#4f6b82"; ctx.fill();
    }
    // башенки ворот
    for (const a of PATH_ANGLES) {
      for (const da of [-0.092, 0.092]) {
        const ga = a + da;
        const px = cx + Math.cos(ga) * wr, py = cy + Math.sin(ga) * wr;
        ctx.fillStyle = "#d6d8cc"; ctx.fillRect(px - 2.4, py - 2.4, 4.8, 4.8);
        ctx.strokeStyle = "#2b3331"; ctx.lineWidth = 1.1; ctx.strokeRect(px - 2.4, py - 2.4, 4.8, 4.8);
      }
    }

    /* --- Дома --- */
    for (const b of this.mapBuildings || []) {
      ctx.save();
      ctx.translate(wx(b.x), wz(b.z));
      ctx.rotate(-b.ry);
      const hw = b.w * k / 2, hd = b.d * k / 2;
      ctx.fillStyle = "#cdb992";
      ctx.fillRect(-hw, -hd, hw * 2, hd * 2);
      ctx.lineWidth = 1.1; ctx.strokeStyle = "#2c2118";
      ctx.strokeRect(-hw, -hd, hw * 2, hd * 2);
      ctx.strokeStyle = "rgba(110,72,40,0.85)"; ctx.lineWidth = 1;
      ctx.beginPath();
      if (b.roof) { ctx.moveTo(0, -hd + 1); ctx.lineTo(0, hd - 1); }
      else { ctx.moveTo(-hw + 1, 0); ctx.lineTo(hw - 1, 0); }
      ctx.stroke();
      // тёплое окошко-точка на фасаде
      ctx.fillStyle = "#ffd27a"; ctx.fillRect(-1, hd - 1.6, 2, 1.6);
      ctx.restore();
    }

    /* --- Прилавки, колодец, жаровни, фонари --- */
    for (const p of this.mapProps || []) {
      const px = wx(p.x), py = wz(p.z);
      if (p.kind === "stall") {
        ctx.save(); ctx.translate(px, py); ctx.rotate(-(p.ry || 0));
        ctx.fillStyle = "#a9773f"; ctx.fillRect(-3.2, -2.6, 6.4, 5.2);
        ctx.strokeStyle = "#2c2118"; ctx.lineWidth = 1; ctx.strokeRect(-3.2, -2.6, 6.4, 5.2);
        ctx.fillStyle = "#e6d4ae"; ctx.fillRect(-3.2, -2.6, 6.4, 1.5);
        ctx.restore();
      } else if (p.kind === "well") {
        ctx.beginPath(); ctx.arc(px, py, 3.1, 0, TAU_W);
        ctx.fillStyle = "#8f9a9c"; ctx.fill(); ctx.strokeStyle = "#232b2c"; ctx.lineWidth = 1.1; ctx.stroke();
        ctx.beginPath(); ctx.arc(px, py, 1.5, 0, TAU_W); ctx.fillStyle = "#3f738c"; ctx.fill();
      } else if (p.kind === "brazier") {
        ctx.beginPath(); ctx.arc(px, py, 2.6, 0, TAU_W); ctx.fillStyle = "rgba(255,150,60,0.28)"; ctx.fill();
        ctx.beginPath(); ctx.arc(px, py, 1.25, 0, TAU_W); ctx.fillStyle = "#ffb04a"; ctx.fill();
      } else if (p.kind === "lamp") {
        ctx.fillStyle = "rgba(255,214,120,0.35)"; ctx.fillRect(px - 2, py - 2, 4, 4);
        ctx.fillStyle = "#ffe19a"; ctx.fillRect(px - 1, py - 1, 2, 2);
      }
    }

    /* --- Деревья, валуны, прочие препятствия --- */
    const obs = this.obstacles || [];
    for (let i = 0; i < obs.length; i++) {
      const o = obs[i];
      if (o.kind === "tree") {
        const px = wx(o.x), py = wz(o.z), rr = Math.max(3.3, o.r * k * 1.75);
        ctx.beginPath(); ctx.arc(px, py, rr, 0, TAU_W);
        ctx.fillStyle = "#4f8a45"; ctx.fill();
        ctx.lineWidth = 1.1; ctx.strokeStyle = "#1b2c18"; ctx.stroke();
        ctx.beginPath(); ctx.arc(px - rr * 0.28, py - rr * 0.28, rr * 0.38, 0, TAU_W);
        ctx.fillStyle = "rgba(140,196,116,0.75)"; ctx.fill();
        ctx.beginPath(); ctx.arc(px + rr * 0.3, py + rr * 0.25, rr * 0.3, 0, TAU_W);
        ctx.fillStyle = "rgba(42,86,44,0.6)"; ctx.fill();
      } else if (o.kind === "rock") {
        const px = wx(o.x), py = wz(o.z), rr = Math.max(2.4, o.r * k * 1.3);
        ctx.beginPath(); ctx.arc(px, py, rr, 0, TAU_W);
        ctx.fillStyle = "#9fa29b"; ctx.fill();
        ctx.lineWidth = 1.1; ctx.strokeStyle = "#2b302e"; ctx.stroke();
      }
    }

    /* --- Стационарные сундуки с лутом --- */
    const chests = this.lootChests || [];
    for (let i = 0; i < chests.length; i++) {
      const c = chests[i];
      const px = wx(c.x), py = wz(c.z);
      if (!c.opened) {
        ctx.save();
        ctx.shadowColor = "#ffc857"; ctx.shadowBlur = 7;
        ctx.fillStyle = "#ffd166"; ctx.fillRect(px - 3.4, py - 2.8, 6.8, 5.6);
        ctx.shadowBlur = 0;
        ctx.strokeStyle = "#3a2508"; ctx.lineWidth = 1; ctx.strokeRect(px - 3.4, py - 2.8, 6.8, 5.6);
        ctx.fillStyle = "#7a4a25"; ctx.fillRect(px - 0.8, py - 2.8, 1.6, 5.6);
        ctx.restore();
      } else {
        ctx.fillStyle = "rgba(120, 100, 70, 0.6)"; ctx.fillRect(px - 2.4, py - 2.0, 4.8, 4.0);
        ctx.strokeStyle = "rgba(20, 16, 10, 0.7)"; ctx.lineWidth = 0.8; ctx.strokeRect(px - 2.4, py - 2.0, 4.8, 4.0);
      }
    }

    /* --- Предметы: сундуки, сердца, монеты, магнит, опыт --- */
    const pks = this.pickups || [];
    for (let i = 0; i < pks.length; i++) {
      const pk = pks[i];
      if (!pk || pk.dead || pk.decorative || !pk.pos) continue;
      const px = wx(pk.pos.x), py = wz(pk.pos.z);
      if (pk.kind === "chest") {
        ctx.save();
        ctx.shadowColor = "#ffc857"; ctx.shadowBlur = 6;
        ctx.fillStyle = "#ffcf5a"; ctx.fillRect(px - 3.6, py - 3.0, 7.2, 6.0);
        ctx.shadowBlur = 0;
        ctx.strokeStyle = "#3a2508"; ctx.lineWidth = 1; ctx.strokeRect(px - 3.6, py - 3.0, 7.2, 6.0);
        ctx.fillStyle = "#7a4a25"; ctx.fillRect(px - 0.9, py - 3.0, 1.8, 6.0);
        ctx.fillStyle = "#fff2b8"; ctx.fillRect(px - 2.8, py - 2.2, 1.6, 1.4);
        ctx.restore();
      } else if (pk.kind === "heart") {
        const pulse = 1 + Math.sin((pk.age || 0) * 5 + (pk.phase || 0)) * 0.14;
        ctx.save(); ctx.shadowColor = "#ff7d97"; ctx.shadowBlur = 5; ctx.fillStyle = "#ff7d97";
        ctx.beginPath(); ctx.arc(px, py, 2.7 * pulse, 0, TAU_W); ctx.fill();
        ctx.shadowBlur = 0; ctx.fillStyle = "rgba(255,255,255,0.78)";
        ctx.beginPath(); ctx.arc(px - 0.8, py - 0.8, 0.85, 0, TAU_W); ctx.fill();
        ctx.restore();
      } else if (pk.kind === "magnet") {
        ctx.beginPath(); ctx.arc(px, py, 2.6, 0, TAU_W);
        ctx.fillStyle = "#62e9ff"; ctx.fill();
        ctx.lineWidth = 1; ctx.strokeStyle = "#0b2a3a"; ctx.stroke();
      } else if (pk.kind === "coin") {
        ctx.beginPath(); ctx.arc(px, py, 1.9, 0, TAU_W);
        ctx.fillStyle = "#ffd166"; ctx.fill();
        ctx.lineWidth = 0.7; ctx.strokeStyle = "#6b4a10"; ctx.stroke();
      } else {
        ctx.save(); ctx.translate(px, py); ctx.rotate(Math.PI / 4);
        ctx.fillStyle = "rgba(98,233,255,0.9)"; ctx.fillRect(-1.6, -1.6, 3.2, 3.2);
        ctx.restore();
      }
    }

    /* --- Враги и босс --- */
    const es = this.enemies || [];
    const t = performance.now() * 0.004;
    for (let i = 0; i < es.length; i++) {
      const e = es[i];
      if (!e || !e.alive || !e.pos) continue;
      const px = wx(e.pos.x), py = wz(e.pos.z);
      if (e.isBoss) {
        const rr = Math.max(5.2, (e.radius || 1.8) * k * 1.8);
        ctx.beginPath(); ctx.arc(px, py, rr + 2.6 + Math.sin(t + i) * 0.8, 0, TAU_W);
        ctx.strokeStyle = "rgba(255, 92, 110, 0.85)"; ctx.lineWidth = 1.6; ctx.stroke();
        ctx.beginPath(); ctx.arc(px, py, rr, 0, TAU_W);
        ctx.fillStyle = "#ff5c6c"; ctx.fill();
        ctx.strokeStyle = "#2a0a12"; ctx.lineWidth = 1.4; ctx.stroke();
      } else {
        const rr = Math.max(2.3, (e.radius || 0.5) * k * 1.55);
        ctx.beginPath(); ctx.arc(px, py, rr, 0, TAU_W);
        ctx.fillStyle = e.elite ? "#ffd166" : (e.type === "bat" ? "#ff8a9a" : "#ff5c6c");
        ctx.fill();
        ctx.lineWidth = 1; ctx.strokeStyle = e.elite ? "#fff0a8" : "#3a0d14"; ctx.stroke();
      }
    }

    /* --- Игрок: радиус подбора и стрелка по направлению взгляда --- */
    const p = this.player;
    if (p && p.alive && p.pos) {
      const px = wx(p.pos.x), py = wz(p.pos.z);
      ctx.beginPath(); ctx.arc(px, py, Math.max(6, (p.pickupRadius || 4) * k), 0, TAU_W);
      ctx.strokeStyle = "rgba(255, 224, 138, 0.2)"; ctx.lineWidth = 1; ctx.stroke();
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(Math.PI - (p.facing || 0));
      ctx.shadowColor = "#ffd166"; ctx.shadowBlur = 7;
      ctx.beginPath();
      ctx.moveTo(0, -6.8); ctx.lineTo(5.2, 5.0); ctx.lineTo(0, 2.6); ctx.lineTo(-5.2, 5.0); ctx.closePath();
      ctx.fillStyle = "#ffe08a"; ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = 1.4; ctx.strokeStyle = "#1a1408"; ctx.stroke();
      ctx.restore();
    }

    ctx.restore(); // конец клипа круга

    /* --- Рамка и компас --- */
    ctx.beginPath(); ctx.arc(cx, cy, mapR, 0, TAU_W);
    ctx.lineWidth = 1.6; ctx.strokeStyle = "rgba(12, 18, 26, 0.95)"; ctx.stroke();
    oct(mapR + 4.2);
    ctx.lineWidth = 1.5; ctx.strokeStyle = "rgba(232, 200, 132, 0.65)"; ctx.stroke();
    oct(mapR + 6.0);
    ctx.lineWidth = 1; ctx.strokeStyle = "rgba(232, 200, 132, 0.22)"; ctx.stroke();
    // указатель севера (смотрит в -Z, вверх карты)
    ctx.beginPath(); ctx.arc(cx, cy - mapR + 8.5, 6.2, 0, TAU_W);
    ctx.fillStyle = "#0c1420"; ctx.fill();
    ctx.lineWidth = 1.2; ctx.strokeStyle = "rgba(232, 200, 132, 0.7)"; ctx.stroke();
    ctx.fillStyle = "#ffd98a"; ctx.font = "800 9px ui-monospace, Consolas, monospace";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("С", cx, cy - mapR + 9.2);

    const waveEl = $("minimap-wave");
    if (waveEl) {
      const w = Math.max(1, this.wave || 1);
      const st = Math.max(1, this.stage || 1);
      waveEl.textContent = this.isEndless
        ? `ЭТАП ${st} • ${w} ∞`
        : `ЭТАП ${st} • ${Math.min(w, MAX_WAVES)}/${MAX_WAVES}`;
    }
  }

  /* ------------------------------ Переопределение методов Game ------------------------------ */
  Object.assign(Game.prototype, {
    createRenderer() {
      const renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: "high-performance" });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.setSize(window.innerWidth, window.innerHeight);
      // Как и в оригинале: без динамических теней (только blob-тени) — для слабых ПК.
      renderer.shadowMap.enabled = false;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.06;
      renderer.setClearColor(0xbcc8c6, 1);
      this.renderer = renderer;
    },

    createScene() {
      ensureInit();
      this.scene = new THREE.Scene();
      // Дымка туманного утра над средневековым городком.
      this.scene.fog = new THREE.FogExp2(0xbac6c4, 0.0072);
      this.camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 420);
      this.camera.position.set(0, 24, 24);
      this.camera.lookAt(0, 0, 0);

      this.hemi = new THREE.HemisphereLight(0xdce8f2, 0x5c6547, 1.1);
      this.scene.add(this.hemi);

      this.sun = new THREE.DirectionalLight(0xfff0d6, 1.48);
      this.sun.position.set(18, 28, 14);
      this.sun.castShadow = false;
      this.scene.add(this.sun);
      this.scene.add(this.sun.target);

      // Мягкое облачное небо с тёплым горизонтом.
      const sky = new THREE.Mesh(
        new THREE.SphereGeometry(240, 32, 20),
        new THREE.MeshBasicMaterial({ map: skyW(), side: THREE.BackSide, fog: false, depthWrite: false })
      );
      sky.renderOrder = -10;
      this.scene.add(sky);

      // Бледное солнце, едва пробивающееся сквозь облака.
      const sunDisc = new THREE.Mesh(new THREE.SphereGeometry(7.5, 16, 12), MAT.sun);
      sunDisc.position.set(76, 62, -104);
      this.scene.add(sunDisc);
    },

    buildWorld() {
      buildWorldW.call(this);
    },

    makeTree(x, z, s = 1, collide = false, radius = null, detail = true) {
      ensureInit();
      return makeTreeW.call(this, x, z, s, collide, radius, detail);
    },

    updateMinimap() {
      if (typeof updateMinimapW === "function") updateMinimapW.call(this);
    }
  });
})();
