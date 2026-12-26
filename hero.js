/* ==========================================================================
   BONKFELL — объёмные модели героев, риг и «живая» анимация ударов
   ========================================================================== */
"use strict";

const heroEaseInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const heroSmooth = (t) => t * t * (3 - 2 * t);

// Временные кватернионы/оси для поворота костей рук (без аллокаций в кадре).
const _armQ1 = new THREE.Quaternion(), _armQ2 = new THREE.Quaternion(), _armQ3 = new THREE.Quaternion(), _armAxis = new THREE.Vector3();

/* Докручивает кость (и всё, что к ней привязано) вокруг оси в системе координат персонажа.
   Вызывается ПОСЛЕ mixer.update(), поэтому поворот складывается с анимацией клипа. */
function turnHeroBone(bone, body, ax, ay, az, angle) {
  if (!bone || !bone.parent || Math.abs(angle) < 0.0005) return;
  _armAxis.set(ax, ay, az).applyQuaternion(body.getWorldQuaternion(_armQ1));
  _armQ2.setFromAxisAngle(_armAxis, angle);
  bone.parent.getWorldQuaternion(_armQ3);
  _armQ1.copy(_armQ3).invert();
  _armQ2.premultiply(_armQ1).multiply(_armQ3);
  bone.quaternion.premultiply(_armQ2);
}

Object.assign(Game.prototype, {
  /* Объёмные руки GLB-героя: округлые наплечники, наручи и кулаки на костях скелета.
     Крепятся к upperarm/lowerarm/hand, поэтому двигаются вместе с клипами и нашими докрутками. */
  buildHeroArms(model, h) {
    const m = Assets.mat, g = Assets.geo;
    if (!model || !model.root || !h) return null;
    const root = model.root;
    // Кости KayKit бывают двух вариантов имён: upperarmr / upperarm.r — ищем оба.
    const armBone = (names) => {
      for (const n of names) { const b = findBone(root, n); if (b) return b; }
      return findBoneLike(root, names);
    };
    const upR = armBone(["upperarmr", "upperarm.r"]), loR = armBone(["lowerarmr", "lowerarm.r"]), handR = armBone(["handr", "hand.r"]);
    const upL = armBone(["upperarml", "upperarm.l"]), loL = armBone(["lowerarml", "lowerarm.l"]), handL = armBone(["handl", "hand.l"]);
    if (!upR || !loR || !handR || !upL || !loL || !handL) return null;

    const sleeveMat = new THREE.MeshLambertMaterial({ color: new THREE.Color(h.armor).multiplyScalar(0.8) });
    const cuffMat = new THREE.MeshLambertMaterial({ color: new THREE.Color(h.accent).multiplyScalar(0.94) });
    const jointMat = new THREE.MeshLambertMaterial({ color: new THREE.Color(h.armor).multiplyScalar(0.45) });
    const fistMat = new THREE.MeshLambertMaterial({ color: new THREE.Color(h.skin) });

    const put = (bone, mesh) => {
      mesh.castShadow = true; mesh.receiveShadow = false; mesh.frustumCulled = false;
      bone.add(mesh);
      return mesh;
    };
    const ball = (mat, rx, ry, rz, y) => {
      const s = new THREE.Mesh(g.sphere, mat);
      s.scale.set(rx, ry, rz); s.position.set(0, y, 0);
      return s;
    };
    const tube = (mat, rx, hgt, rz, y) => {
      const s = new THREE.Mesh(g.cyl, mat);
      s.scale.set(rx, hgt, rz); s.position.set(0, y, 0);
      return s;
    };
    const band = (mat, r, y) => {
      const s = new THREE.Mesh(g.torusThick, mat);
      s.scale.setScalar(r); s.rotation.x = Math.PI / 2; s.position.set(0, y, 0);
      return s;
    };

    const rigSide = (up, lo, hand) => {
      // Плечо: округлый наплечник с золотой окантовкой
      put(up, ball(cuffMat, 0.19, 0.168, 0.192, 0.015));
      put(up, band(m.gold, 0.156, 0.088));
      // Плотный рукав до локтя
      put(up, tube(sleeveMat, 0.142, 0.2, 0.148, 0.14));
      // Локоть и объёмное предплечье-наруч
      put(lo, ball(jointMat, 0.14, 0.142, 0.144, 0.0));
      put(lo, tube(cuffMat, 0.145, 0.2, 0.15, 0.13));
      put(lo, tube(m.gold, 0.157, 0.05, 0.162, 0.205));
      // Запястье и кулак
      put(hand, ball(jointMat, 0.118, 0.095, 0.128, 0.015));
      put(hand, ball(fistMat, 0.134, 0.14, 0.15, 0.098));
    };
    rigSide(upR, loR, handR);
    rigSide(upL, loL, handL);

    const armMats = [sleeveMat, cuffMat, jointMat, fistMat];
    if (!model.flashMats) model.flashMats = [];
    for (const mat of armMats) model.flashMats.push(mat);

    return { upR, loR, handR, upL, loL, handL, mats: armMats };
  },

  /* Процедурная анимация объёмных рук поверх клипов: размашистая ходьба/бег,
     замах и хлёсткий удар молотом, бросок бумеранга и подъём посоха. */
  poseHeroArms(p, moving, nowMs) {
    const m = p.model;
    const a = m && m.arms;
    if (!a) return;
    const g = p.group;
    const walkAmt = clamp(moving || 0, 0, 1.25);
    const t = p.bob || 0;
    const breathe = Math.sin(nowMs * 0.0017);

    let upR = breathe * 0.035, upL = -breathe * 0.035;
    let loR = 0, loL = 0;
    let zR = -(0.16 + 0.05 * walkAmt), zL = 0.16 + 0.05 * walkAmt;
    let yR = 0;

    if (p.swing) {
      // Фазы: замах (0–24%) → хлёст (24–44%) → отдача (44–56%) → возврат (56–100%).
      const ph = clamp(p.swing.t / p.swing.dur, 0, 1);
      const W_UP = 2.3, W_LO = 0.7, W_Z = -0.3;
      const H_UP = -1.16, H_LO = -0.22, H_Z = -0.06;
      const E_UP = -0.96, E_LO = -0.34, E_Z = -0.1;
      const W_LUP = -1.25, W_LLO = -0.32, H_LUP = 0.5, H_LLO = 0.12;
      if (ph < 0.24) {
        const k = easeOutCubic(ph / 0.24);
        upR = lerp(upR, W_UP, k); loR = lerp(0, W_LO, k); zR = lerp(zR, W_Z, k);
        upL = lerp(upL, W_LUP, k); loL = lerp(0, W_LLO, k); zL = lerp(zL, 0.36, k);
        yR = lerp(0, -0.12, k);
      } else if (ph < 0.44) {
        const e = heroSmooth((ph - 0.24) / 0.2);
        upR = lerp(W_UP, H_UP, e); loR = lerp(W_LO, H_LO, e); zR = lerp(W_Z, H_Z, e);
        upL = lerp(W_LUP, H_LUP, e); loL = lerp(W_LLO, H_LLO, e); zL = lerp(0.36, 0.26, e);
        yR = lerp(-0.12, 0.1, e);
      } else if (ph < 0.56) {
        const k = (ph - 0.44) / 0.12;
        upR = lerp(H_UP, E_UP, k); loR = lerp(H_LO, E_LO, k); zR = lerp(H_Z, E_Z, k);
        upL = lerp(H_LUP, 0.2, k); loL = lerp(H_LLO, 0.05, k); zL = lerp(0.26, 0.22, k);
        yR = 0.1;
      } else {
        const k = heroEaseInOut((ph - 0.56) / 0.44);
        upR = lerp(E_UP, upR, k); loR = lerp(E_LO, 0, k); zR = lerp(E_Z, zR, k);
        upL = lerp(0.2, upL, k); loL = lerp(0.05, 0, k); zL = lerp(0.22, zL, k);
        yR = lerp(0.1, 0, k);
      }
    } else if (p.attackAnim > 0 && p.attackKind) {
      const dur = p.attackKind === "throw" ? 0.32 : 0.38;
      const k = 1 - clamp(p.attackAnim / dur, 0, 1);
      if (p.attackKind === "throw") {
        if (k < 0.3) {
          const e = easeOutCubic(k / 0.3);
          upR = lerp(upR, 1.95, e); loR = lerp(0, 0.55, e); zR = lerp(zR, -0.32, e);
        } else if (k < 0.56) {
          const e = easeOutCubic((k - 0.3) / 0.26);
          upR = lerp(1.95, -1.6, e); loR = lerp(0.55, -0.05, e); zR = lerp(-0.32, -0.02, e);
        } else {
          const e = heroEaseInOut((k - 0.56) / 0.44);
          upR = lerp(-1.6, upR, e); loR = lerp(-0.05, 0, e); zR = lerp(-0.02, zR, e);
        }
        upL = lerp(upL, -0.55, Math.sin(k * Math.PI));
      } else {
        // «Каст» посохом: правая рука поднимается вперёд-вверх и мягко опускается.
        const lift = k < 0.36 ? easeOutCubic(k / 0.36) : 1 - heroEaseInOut(clamp((k - 0.36) / 0.64, 0, 1));
        upR = lerp(upR, -2.05, lift); loR = lerp(0, -0.2, lift); zR = lerp(zR, -0.2, lift);
        upL = lerp(upL, -0.35, lift);
      }
    } else {
      // Ходьба/бег: широкие взмахи рук в такт шагам поверх клипа.
      const step = Math.sin(t);
      const swingAmt = 0.46 * walkAmt;
      upR += -step * swingAmt;
      upL += step * swingAmt;
      loR += Math.max(0, -step) * 0.5 * walkAmt;
      loL += Math.max(0, step) * 0.5 * walkAmt;
      upR += Math.abs(step) * 0.1 * walkAmt;
      upL += Math.abs(step) * 0.1 * walkAmt;
    }

    turnHeroBone(a.upR, g, 1, 0, 0, upR);
    turnHeroBone(a.loR, g, 1, 0, 0, loR);
    turnHeroBone(a.upR, g, 0, 0, 1, zR);
    turnHeroBone(a.upR, g, 0, 1, 0, yR);
    turnHeroBone(a.upL, g, 1, 0, 0, upL);
    turnHeroBone(a.loL, g, 1, 0, 0, loL);
    turnHeroBone(a.upL, g, 0, 0, 1, zL);
  },

  /* Собирает модель героя: голова, торс, руки-пивоты, ноги-пивоты, плащ и оружие.
     Лицо — отдельная текстура только на передней пластине; руки, бока и затылок используют чистую кожу. */
  buildHeroModel(h) {
    const m = Assets.mat, g = Assets.geo;
    const group = new THREE.Group();
    const rig = new THREE.Group();
    group.add(rig);

    const bodyMat = new THREE.MeshLambertMaterial({ map: armorTex(h.armor, h.accent) });
    const darkMat = new THREE.MeshLambertMaterial({ color: new THREE.Color(h.armor).multiplyScalar(0.56) });
    const skinMat = new THREE.MeshLambertMaterial({ color: new THREE.Color(h.skin) });
    const faceMat = new THREE.MeshLambertMaterial({ map: faceTex(h.skin, h.eye || "#1a1a2a", h.style || "") });
    const hairMat = new THREE.MeshLambertMaterial({ color: new THREE.Color(h.hair) });
    const accentMat = new THREE.MeshLambertMaterial({ color: new THREE.Color(h.accent) });

    const part = (parent, mesh) => { parent.add(mesh); return mesh; };

    /* --- Ноги: пивот в бедре, ступни остаются на земле --- */
    const makeLeg = (side) => {
      const pivot = new THREE.Group();
      pivot.position.set(0.25 * side, 0.98, 0);
      part(pivot, boxMesh(darkMat, 0.3, 0.5, 0.34, 0, -0.24, 0));
      part(pivot, boxMesh(m.boot, 0.33, 0.46, 0.37, 0, -0.66, 0.01));
      part(pivot, boxMesh(accentMat, 0.37, 0.12, 0.41, 0, -0.47, 0.01, false));
      part(pivot, boxMesh(m.boot, 0.34, 0.2, 0.5, 0, -0.86, 0.1));
      rig.add(pivot);
      return pivot;
    };
    const legL = makeLeg(-1), legR = makeLeg(1);

    /* --- Торс, пояс, броня --- */
    const torso = part(rig, boxMesh(bodyMat, 1.0, 0.98, 0.66, 0, 1.48, 0));
    torso.receiveShadow = true;
    part(rig, boxMesh(m.belt, 1.05, 0.2, 0.72, 0, 0.98, 0));
    part(rig, boxMesh(m.gold, 0.24, 0.18, 0.08, 0, 0.98, 0.38, false));
    part(rig, boxMesh(accentMat, 0.66, 0.3, 0.07, 0, 1.74, 0.34, false));
    const emblem = part(rig, boxMesh(m.gold, 0.24, 0.24, 0.07, 0, 1.55, 0.36, false));
    emblem.rotation.z = Math.PI / 4;
    const padL = part(rig, sphereMesh(accentMat, 0.3, -0.62, 1.9, 0, true));
    padL.scale.set(0.32, 0.24, 0.34);
    const padR = part(rig, sphereMesh(accentMat, 0.3, 0.62, 1.9, 0, true));
    padR.scale.set(0.32, 0.24, 0.34);

    /* --- Плащ на пивоте у плеч --- */
    const capePivot = new THREE.Group();
    capePivot.position.set(0, 1.94, -0.35);
    rig.add(capePivot);
    part(capePivot, boxMesh(accentMat, 0.82, 0.98, 0.08, 0, -0.48, -0.03));
    part(capePivot, boxMesh(m.gold, 0.86, 0.09, 0.1, 0, -0.95, -0.03, false));

    /* --- Голова: чистая кожа + лицо только спереди --- */
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 2.3, 0);
    rig.add(headPivot);
    part(headPivot, boxMesh(skinMat, 0.26, 0.22, 0.26, 0, -0.42, 0, false));
    const head = part(headPivot, boxMesh(skinMat, 0.7, 0.68, 0.68, 0, 0, 0));
    head.receiveShadow = true;
    const face = new THREE.Mesh(g.facePlane, faceMat);
    face.position.set(0, -0.03, 0.348);
    headPivot.add(face);
    part(headPivot, boxMesh(hairMat, 0.78, 0.2, 0.78, 0, 0.35, -0.01));
    part(headPivot, boxMesh(hairMat, 0.76, 0.5, 0.16, 0, 0.08, -0.37));
    part(headPivot, boxMesh(hairMat, 0.7, 0.12, 0.1, 0, 0.29, 0.34, false));

    /* --- Индивидуальные детали героев --- */
    if (h.id === "bjorn") {
      // Рогатый шлем, налобник и густая борода
      part(headPivot, boxMesh(m.rock, 0.8, 0.3, 0.8, 0, 0.45, 0));
      part(headPivot, boxMesh(m.gold, 0.84, 0.1, 0.84, 0, 0.31, 0, false));
      part(headPivot, boxMesh(m.gold, 0.1, 0.34, 0.06, 0, 0.14, 0.36, false));
      for (const s of [-1, 1]) {
        const horn = coneMesh(m.gold, 0.14, 0.62, 0.52 * s, 0.64, 0, true);
        horn.rotation.z = -0.95 * s;
        headPivot.add(horn);
      }
      part(headPivot, boxMesh(hairMat, 0.58, 0.32, 0.16, 0, -0.43, 0.3));
      part(headPivot, boxMesh(hairMat, 0.36, 0.2, 0.14, 0, -0.65, 0.3));
    } else if (h.id === "skyla") {
      // Хвост, шарф и перо
      const tail = part(headPivot, boxMesh(hairMat, 0.24, 0.72, 0.24, 0, 0.02, -0.56));
      tail.rotation.x = 0.32;
      part(headPivot, boxMesh(accentMat, 0.72, 0.18, 0.74, 0, -0.38, 0.02));
      const feather = coneMesh(accentMat, 0.1, 0.5, 0.34, 0.62, 0.06, true);
      feather.rotation.z = -0.55;
      headPivot.add(feather);
    } else if (h.id === "don") {
      // Федора с золотой лентой и эспаньолка джентльмена удачи
      part(headPivot, boxMesh(m.belt, 0.94, 0.14, 0.94, 0, 0.42, 0));
      part(headPivot, boxMesh(m.belt, 0.64, 0.32, 0.64, 0, 0.6, 0));
      part(headPivot, boxMesh(m.gold, 0.96, 0.07, 0.96, 0, 0.35, 0, false));
      part(headPivot, boxMesh(hairMat, 0.24, 0.2, 0.1, 0, -0.48, 0.34));
      const feather = coneMesh(m.gold, 0.07, 0.36, 0.34, 0.56, 0.1, false);
      feather.rotation.z = -0.7;
      headPivot.add(feather);
    } else if (h.id === "zeus") {
      // Лавровый венок и седая борода качка-олимпийца
      part(headPivot, boxMesh(m.gold, 0.82, 0.12, 0.82, 0, 0.34, 0, false));
      for (const s of [-1, 1]) {
        const leaf = coneMesh(m.gold, 0.09, 0.42, 0.44 * s, 0.5, 0, false);
        leaf.rotation.z = -0.5 * s;
        headPivot.add(leaf);
      }
      part(headPivot, boxMesh(hairMat, 0.5, 0.3, 0.16, 0, -0.46, 0.3));
      part(headPivot, boxMesh(accentMat, 0.96, 0.14, 0.96, 0, 0.5, 0, false));
    } else if (h.id === "mor") {
      // Маска чумного доктора с длинным клювом, круглыми линзами и шляпой
      part(headPivot, boxMesh(m.belt, 0.94, 0.14, 0.94, 0, 0.46, 0));
      part(headPivot, boxMesh(m.belt, 0.66, 0.34, 0.66, 0, 0.66, 0));
      const beak = coneMesh(m.belt, 0.2, 0.62, 0, -0.16, 0.54, false);
      beak.rotation.x = Math.PI / 2 + 0.25;
      headPivot.add(beak);
      for (const s of [-1, 1]) {
        const lens = sphereMesh(accentMat, 0.1, 0.16 * s, 0.06, 0.36, false);
        headPivot.add(lens);
      }
    } else {
      // Длинные волосы и диадема с самоцветом
      part(headPivot, boxMesh(hairMat, 0.76, 0.72, 0.18, 0, -0.12, -0.37));
      const band = new THREE.Mesh(g.torusThick, m.gold);
      band.scale.setScalar(0.4);
      band.rotation.x = Math.PI / 2;
      band.position.set(0, 0.3, 0);
      headPivot.add(band);
      const gem = new THREE.Mesh(g.octa, m.orbPurple);
      gem.scale.setScalar(0.14);
      gem.position.set(0, 0.3, 0.41);
      headPivot.add(gem);
    }

    /* --- Руки: пивот в плече, кисти из чистой кожи (без лиц!) --- */
    const makeArm = (side) => {
      const pivot = new THREE.Group();
      pivot.position.set(0.62 * side, 1.86, 0);
      part(pivot, boxMesh(bodyMat, 0.25, 0.62, 0.27, 0, -0.3, 0));
      part(pivot, boxMesh(accentMat, 0.29, 0.12, 0.31, 0, -0.52, 0, false));
      part(pivot, boxMesh(skinMat, 0.27, 0.24, 0.27, 0, -0.68, 0));
      rig.add(pivot);
      return pivot;
    };
    const armL = makeArm(-1), armR = makeArm(1);

    /* --- Оружие крепится к кисти правой руки --- */
    const toolMount = new THREE.Group();
    toolMount.position.set(0, -0.7, 0.03);
    armR.add(toolMount);
    const tool = this.buildHeroTool(h);
    toolMount.add(tool);

    const shadow = shadowMesh(0.85);
    group.add(shadow);

    return {
      group, rig, torso, head: headPivot, face, cape: capePivot, capeMesh: capePivot.children[0],
      legL, legR, armL, armR, tool, toolMount, toolType: h.tool, toolOrb: tool.userData.orb || null,
      shadow, emblem,
      materials: { body: bodyMat, dark: darkMat, skin: skinMat, face: faceMat, hair: hairMat, accent: accentMat },
      flashMats: [bodyMat, darkMat, skinMat, faceMat, hairMat, accentMat]
    };
  },

  /* Оружие строится от хвата (0,0,0) и направлено вдоль -Y — как продолжение руки. */
  buildHeroTool(h, toolOverride = null) {
    const m = Assets.mat, g = Assets.geo;
    const tool = new THREE.Group();
    const tt = toolOverride || (h && h.tool) || "hammer";
    if (tt === "hammer") {
      const handle = new THREE.Mesh(g.cyl, m.wood);
      handle.scale.set(0.08, 2.0, 0.08); handle.position.y = -0.9; handle.castShadow = true;
      const grip = new THREE.Mesh(g.cyl, m.belt);
      grip.scale.set(0.1, 0.42, 0.1); grip.position.y = -0.12;
      const head = boxMesh(m.stone, 1.24, 0.78, 0.86, 0, -1.86, 0);
      const cap1 = boxMesh(m.gold, 0.22, 0.86, 0.94, -0.68, -1.86, 0, false);
      const cap2 = boxMesh(m.gold, 0.22, 0.86, 0.94, 0.68, -1.86, 0, false);
      const band = boxMesh(m.gold, 1.3, 0.14, 0.92, 0, -1.86, 0, false);
      const rune = boxMesh(m.rune, 0.3, 0.3, 0.06, 0, -1.86, 0.44, false);
      rune.rotation.z = Math.PI / 4;
      tool.add(handle, grip, head, cap1, cap2, band, rune);
    } else if (tt === "boomerang") {
      const b1 = boxMesh(m.boomerang, 0.98, 0.16, 0.22, -0.2, -0.62, 0, false);
      b1.rotation.z = 0.6;
      const b2 = boxMesh(m.boomerang, 0.98, 0.16, 0.22, -0.2, -0.98, 0, false);
      b2.rotation.z = -0.6;
      const grip = boxMesh(m.gold, 0.2, 0.34, 0.24, 0.06, -0.8, 0, false);
      tool.add(b1, b2, grip);
    } else if (tt === "coin") {
      // Гульден удачи: крупная золотая монета с гербом-звездой на короткой цепочке.
      const head = new THREE.Group();
      head.position.set(0, -0.86, 0);
      const disk = new THREE.Mesh(g.cyl, m.gold);
      disk.scale.set(0.62, 0.12, 0.62); disk.rotation.x = Math.PI / 2; disk.castShadow = true;
      const rim = new THREE.Mesh(g.torusThick, m.gold);
      rim.scale.setScalar(0.6);
      const star = new THREE.Mesh(g.octa, m.orb);
      star.scale.set(0.24, 0.24, 0.16); star.position.z = 0.1;
      head.add(disk, rim, star);
      const link = boxMesh(m.gold, 0.07, 0.34, 0.07, 0, -0.24, 0, false);
      const grip = boxMesh(m.belt, 0.15, 0.24, 0.17, 0, -0.04, 0, false);
      tool.add(head, link, grip);
      tool.userData.spin = head;
    } else if (tt === "spear") {
      // Копьё-молния: длинное древко с громовым наконечником и искрящимся остриём.
      const shaft = new THREE.Mesh(g.cyl, m.wood);
      shaft.scale.set(0.06, 2.9, 0.06); shaft.position.y = -1.05; shaft.castShadow = true;
      const wrap = new THREE.Mesh(g.cyl, m.belt);
      wrap.scale.set(0.09, 0.34, 0.09); wrap.position.y = -0.14;
      const guard = boxMesh(m.gold, 0.46, 0.1, 0.14, 0, -2.42, 0, false);
      const blade = coneMesh(m.orb, 0.24, 0.86, 0, -2.86, 0, true);
      const finL = coneMesh(m.gold, 0.08, 0.4, -0.14, -2.58, 0); finL.rotation.z = 0.6;
      const finR = coneMesh(m.gold, 0.08, 0.4, 0.14, -2.58, 0); finR.rotation.z = -0.6;
      const spark = new THREE.Mesh(g.octa, m.orb);
      spark.scale.setScalar(0.17); spark.position.set(0, -3.02, 0);
      tool.add(shaft, wrap, guard, blade, finL, finR, spark);
      tool.userData.orb = spark;
    } else if (tt === "flask") {
      // Склянка чумного доктора: стеклянная колба с ядовитой жижей, горлышком и пробкой.
      const glassMat = new THREE.MeshLambertMaterial({ color: 0xcfe8dd, transparent: true, opacity: 0.42 });
      const brewMat = new THREE.MeshBasicMaterial({ color: 0x9df07a });
      const bulb = sphereMesh(glassMat, 0.44, 0, -0.9, 0, true);
      const brew = sphereMesh(brewMat, 0.3, 0, -1.0, 0, false);
      const neck = new THREE.Mesh(g.cyl, glassMat);
      neck.scale.set(0.16, 0.44, 0.16); neck.position.y = -0.44;
      const cork = new THREE.Mesh(g.cyl, m.wood);
      cork.scale.set(0.2, 0.16, 0.2); cork.position.y = -0.16;
      const tag = boxMesh(m.gold, 0.2, 0.16, 0.05, 0.1, -0.36, 0.12, false);
      tool.add(bulb, brew, neck, cork, tag);
      tool.userData.orb = brew;
    } else {
      const handle = new THREE.Mesh(g.cyl, m.wood);
      handle.scale.set(0.065, 1.9, 0.065); handle.position.y = -0.72; handle.castShadow = true;
      const orb = sphereMesh(m.orbPurple, 0.26, 0, -1.72, 0, true);
      const ring = new THREE.Mesh(g.torus, m.gold);
      ring.scale.setScalar(0.36); ring.position.set(0, -1.72, 0); ring.rotation.x = Math.PI / 2;
      const ring2 = new THREE.Mesh(g.torus, m.gold);
      ring2.scale.setScalar(0.36); ring2.position.set(0, -1.72, 0); ring2.rotation.y = Math.PI / 2;
      const prongL = coneMesh(m.gold, 0.1, 0.38, -0.2, -1.48, 0);
      const prongR = coneMesh(m.gold, 0.1, 0.38, 0.2, -1.48, 0);
      tool.add(handle, orb, ring, ring2, prongL, prongR);
      tool.userData.orb = orb;
    }
    return tool;
  },

  /* Поза героя: шаг, наклон, плащ, замах и «живой» удар молотом.
     Фазы удара: замах (0–24%) → хлёст (24–44%) → отдача (44–56%) → возврат (56–100%). */
    poseHero(p, dt, moving, nowMs, menuMode = false) {
    // --- KayKit GLB модель ---
    if (p.model && p.model.mixer) {
      const m = p.model;
      m.mixer.update(dt);
      const isSwing = !!p.swing;
      const spd = moving || 0;
      let want = spd > 0.65 ? "run" : spd > 0.08 ? "walk" : "idle";
      if (isSwing) want = "idle"; // во время удара тело стабилизируем, оружие ведём вручную
      if (m.actions[want]) this.playModelAnim(m, want, 0.18);
      else if (want === "run" && m.actions.walk) this.playModelAnim(m, "walk", 0.18);

      // Физический выпад/возврат корпуса
      let lunge = 0, lean = 0, squash = 0;
      if (p.swing) {
        const ph = clamp(p.swing.t / p.swing.dur, 0, 1);
        if (ph < 0.24) { const k = easeOutCubic(ph / 0.24); lean = -0.10 * k; squash = 0.04 * k; }
        else if (ph < 0.44) { const k = (ph - 0.24) / 0.2; const e = k * k * (3 - 2 * k); lean = lerp(-0.10, 0.22, e); lunge = Math.sin(e * Math.PI) * 0.35; squash = 0.04 + 0.08 * Math.sin(e * Math.PI); }
        else if (ph < 0.56) { const k = (ph - 0.44) / 0.12; lean = lerp(0.22, 0.16, k); lunge = 0.35 * (1 - k * k); squash = 0.12 - 0.03 * k; }
        else { const k = heroEaseInOut((ph - 0.56) / 0.44); lean = lerp(0.16, 0, k); lunge = 0; squash = 0.09 * (1 - k); }
      } else {
        lean = spd * 0.04;
      }
      m.root.position.z = lunge;
      m.root.rotation.x = lean;
      m.root.scale.set(1 + squash * 0.25, 1 - squash * 0.45, 1 + squash * 0.25);
      // Подкат: герой приседает и наклоняется вперёд.
      if (p.slideTime > 0) { m.root.scale.y *= 0.72; m.root.rotation.x = 0.42; }
      // Полёт: корпус наклоняется по вектору скорости; «нырок» — пикирование вниз головой.
      const air = p.yOff || 0;
      if (air > 0.05) {
        const vy = p.vy || 0;
        if (p.diving) {
          m.root.rotation.x = 0.95;
          m.root.position.z = Math.max(m.root.position.z, 0.24);
          m.root.scale.y *= 1.05;
        } else {
          m.root.rotation.x = clamp(-vy * 0.028, -0.34, 0.36);
          m.root.scale.y *= 1.04;
        }
      } else if (p.vy < -18) {
        // Стремительное падение с высоты — лёгкий наклон вперёд.
        m.root.rotation.x = 0.22;
      }

      // Взмах оружия (читаемый, "живой")
      if (p.toolMount) {
        // Базовая посадка оружия в руке
        p.toolMount.rotation.set(-Math.PI / 2, 0, 0);
        p.toolMount.position.set(0, 0, 0);
        if (p.tool) { p.tool.rotation.set(0, 0, 0); p.tool.position.set(0, 0, 0); }
      }
      if (p.tool) {
        const isHammer = p.toolType === "hammer";
        if (isHammer) {
          const rest = 0.15;
          let swingA = rest;
          if (p.swing) {
            const ph = clamp(p.swing.t / p.swing.dur, 0, 1);
            const armed = !!m.arms;
            // При объёмных руках основной размах делают кости, кисть лишь добавляет хлёст.
            const W = armed ? 0.72 : 1.35, H = armed ? -0.68 : -1.55, E = armed ? -0.42 : -1.15;
            if (ph < 0.24) swingA = lerp(rest, W, easeOutCubic(ph / 0.24));
            else if (ph < 0.44) { const e = heroSmooth((ph - 0.24) / 0.2); swingA = lerp(W, H, e); }
            else if (ph < 0.56) swingA = lerp(H, E, (ph - 0.44) / 0.12);
            else swingA = lerp(E, rest, heroEaseInOut((ph - 0.56) / 0.44));
          } else {
            swingA = rest + Math.sin(nowMs * 0.003) * 0.06 + Math.sin((p.bob || 0)) * 0.04 * moving;
          }
          p.tool.rotation.x = swingA;
          // смещаем молот чуть вперёд, чтобы траектория читалась
          p.tool.position.y = -0.05;
          p.tool.position.z = 0.1;
        } else if (p.toolType === "boomerang") {
          p.tool.rotation.x = -0.6;
          p.tool.rotation.y = (p.tool.rotation.y || 0) + dt * (p.attackAnim > 0 ? 10 : 2.8);
        } else if (p.toolType === "staff") {
          p.tool.rotation.x = 0.2 + Math.sin(nowMs * 0.002) * 0.05;
          if (p.toolOrb) p.toolOrb.scale.setScalar(0.26 + Math.sin(nowMs * 0.006) * 0.04);
        } else if (p.toolType === "coin") {
          // Монетка покачивается в руке; при броске/способности подкручивается.
          p.tool.rotation.x = 0.22 + Math.sin(nowMs * 0.003) * 0.08;
          p.tool.rotation.z = Math.sin(nowMs * 0.0024) * 0.1;
          if (p.swing) p.tool.rotation.x += Math.sin(clamp(p.swing.t / p.swing.dur, 0, 1) * Math.PI) * 0.85;
        } else if (p.toolType === "spear") {
          // Копьё держится вертикально; при метании делает замах и выпад.
          p.tool.rotation.x = 0.08 + Math.sin(nowMs * 0.0022) * 0.05;
          if (p.attackAnim > 0 && p.attackKind === "throw") p.tool.rotation.x -= Math.sin(clamp(1 - p.attackAnim / 0.32, 0, 1) * Math.PI) * 0.9;
          if (p.toolOrb) p.toolOrb.scale.setScalar(0.17 + Math.sin(nowMs * 0.009) * 0.04);
        } else if (p.toolType === "flask") {
          // Склянка булькает и колышется, жижа пульсирует.
          p.tool.rotation.x = 0.05 + Math.sin(nowMs * 0.0026) * 0.07;
          p.tool.rotation.z = Math.sin(nowMs * 0.0032) * 0.07;
          if (p.toolOrb) p.toolOrb.scale.setScalar(0.3 + Math.sin(nowMs * 0.008) * 0.035);
        }
        // Вращение монетки/звезды на оружии (если есть подвижная часть).
        const spin = p.tool && p.tool.userData && p.tool.userData.spin;
        if (spin) spin.rotation.z += dt * (p.attackAnim > 0 ? 24 : 4.4);
      }

      // Объёмные руки: докрутка костей поверх клипа (походка, замах, удар, бросок, каст).
      this.poseHeroArms(p, moving, nowMs);

      // вертикальная физика (визуал) + тень остаётся на земле
      if (p.group) p.group.position.y = (p.yOff || 0);
      if (p.shadow) p.shadow.position.y = -(p.yOff || 0) + 0.02;
      return;
    }

    // --- Старый процедурный риг (fallback) ---
    const rig = p.rig;
    if (!rig) return;
    const bob = p.bob;
    const idle = Math.sin(nowMs * 0.0031);
    const isHammer = p.toolType === "hammer";
    const isStaff = p.toolType === "staff";
    const restArm = isHammer ? 0.16 : isStaff ? 0.12 : -0.2;
    const restTool = isHammer ? 2.42 : isStaff ? Math.PI - 0.08 : -0.7;
    const toolIdle = restTool + (isHammer ? idle * 0.05 + Math.sin(bob) * 0.07 * moving : 0);

    const walk = Math.sin(bob) * moving;
    const stride = walk * 0.66;
    let legLx = stride, legRx = -stride;
    let armLx = -walk * 0.72, armLz = -0.16;
    let armRx = restArm + (isHammer ? walk * 0.05 + idle * 0.035 : -walk * 0.42);
    let armRz = 0.16;
    let toolX = toolIdle - armRx;
    let toolZ = isHammer ? -0.1 + idle * 0.025 : 0;
    let lean = moving * 0.1;
    let lunge = 0;
    let squash = 0;

    if (p.swing) {
      const s = p.swing;
      const ph = clamp(s.t / s.dur, 0, 1);
      const W_ARM = 2.5, W_TOOL = 2.98, H_ARM = -0.9, H_TOOL = -1.0, E_ARM = -0.78, E_TOOL = -0.72;
      if (ph < 0.24) {
        const k = easeOutCubic(ph / 0.24);
        armRx = lerp(restArm, W_ARM, k);
        toolX = lerp(toolIdle, W_TOOL, k) - armRx;
        lean = lerp(moving * 0.1, -0.2, k);
        squash = 0.07 * k;
        armLx = lerp(-walk * 0.72, 1.75, k);
        armLz = lerp(-0.16, -0.34, k);
        legLx = lerp(stride, 0.36, k); legRx = lerp(-stride, -0.3, k);
      } else if (ph < 0.44) {
        const k = (ph - 0.24) / 0.2;
        const e = k * k * (3 - 2 * k);
        armRx = lerp(W_ARM, H_ARM, e);
        toolX = lerp(W_TOOL, H_TOOL, e) - armRx;
        lean = lerp(-0.2, 0.46, e);
        lunge = Math.sin(e * Math.PI) * 0.55;
        squash = 0.07 + 0.09 * Math.sin(e * Math.PI);
        armLx = lerp(1.75, -0.6, e);
        armLz = lerp(-0.34, -0.2, e);
        legLx = lerp(0.36, -0.25, e); legRx = lerp(-0.3, 0.32, e);
      } else if (ph < 0.56) {
        const k = (ph - 0.44) / 0.12;
        armRx = lerp(H_ARM, E_ARM, k);
        toolX = lerp(H_TOOL, E_TOOL, k) - armRx;
        lean = lerp(0.46, 0.38, k);
        lunge = 0.55 * (1 - k * k);
        squash = 0.16 - 0.03 * k;
        armLx = -0.6; armLz = -0.2;
        legLx = -0.25; legRx = 0.32;
      } else {
        const k = heroEaseInOut((ph - 0.56) / 0.44);
        armRx = lerp(E_ARM, restArm, k);
        toolX = lerp(E_TOOL, toolIdle, k) - armRx;
        lean = lerp(0.38, moving * 0.1, k);
        squash = 0.13 * (1 - k);
        armLx = lerp(-0.6, -walk * 0.72, k);
        armLz = lerp(-0.2, -0.16, k);
        legLx = lerp(-0.25, stride, k); legRx = lerp(0.32, -stride, k);
      }
      armRz = 0.08;
      toolZ = -0.08;
    } else if (p.attackAnim > 0 && p.attackKind) {
      const dur = p.attackKind === "throw" ? 0.32 : 0.38;
      const k = 1 - clamp(p.attackAnim / dur, 0, 1);
      if (p.attackKind === "throw") {
        if (k < 0.3) armRx = lerp(restArm, 1.55, easeOutCubic(k / 0.3));
        else if (k < 0.56) armRx = lerp(1.55, -2.0, easeOutCubic((k - 0.3) / 0.26));
        else armRx = lerp(-2.0, restArm, heroEaseInOut((k - 0.56) / 0.44));
        toolX = restTool - restArm;
        lean += Math.sin(k * Math.PI) * 0.16;
        armLx = -0.9 * Math.sin(k * Math.PI);
      } else {
        if (k < 0.36) armRx = lerp(restArm, -2.3, easeOutCubic(k / 0.36));
        else armRx = lerp(-2.3, restArm, heroEaseInOut((k - 0.36) / 0.64));
        toolX = restTool - armRx;
        lean -= Math.sin(k * Math.PI) * 0.08;
        if (p.toolOrb) p.toolOrb.scale.setScalar(0.26 + Math.sin(k * Math.PI) * 0.12 + Math.sin(nowMs * 0.006) * 0.025);
      }
      armRz = 0.12;
    } else if (isStaff && p.toolOrb) {
      p.toolOrb.scale.setScalar(0.26 + Math.sin(nowMs * 0.006) * 0.03);
    }
    if (p.toolType === "boomerang" && p.toolMount) p.toolMount.rotation.y += dt * (p.attackAnim > 0 ? 9 : 2.6);
    if (p.tool && p.tool.userData && p.tool.userData.spin) p.tool.userData.spin.rotation.z += dt * (p.attackAnim > 0 ? 24 : 4.4);
    if (p.toolType === "flask" && p.toolOrb) p.toolOrb.scale.setScalar(0.3 + Math.sin(nowMs * 0.008) * 0.035);
    if (p.toolType === "spear" && p.toolOrb) p.toolOrb.scale.setScalar(0.17 + Math.sin(nowMs * 0.009) * 0.04);

    p.legL.rotation.x = legLx;
    p.legR.rotation.x = legRx;
    p.armL.rotation.x = armLx;
    p.armL.rotation.z = armLz;
    p.armR.rotation.x = armRx;
    p.armR.rotation.z = armRz;
    p.tool.rotation.x = toolX;
    p.tool.rotation.z = toolZ;
    p.tool.rotation.y = 0;

    const bounce = Math.abs(Math.sin(bob)) * 0.08 * moving + (menuMode ? Math.sin(nowMs * 0.002) * 0.03 : 0);
    rig.position.set(0, bounce, lunge);
    rig.rotation.x = lean;
    rig.rotation.z = Math.sin(bob) * 0.035 * moving;
    rig.scale.set(1 + squash * 0.32, 1 - squash * 0.62, 1 + squash * 0.32);
    if (p.slideTime > 0) { rig.scale.y *= 0.62; rig.rotation.x = 0.5; }
    // Полёт и «нырок»: тот же наклон по вектору скорости, что и у GLB-модели.
    const air = p.yOff || 0;
    if (air > 0.05) {
      const vy = p.vy || 0;
      if (p.diving) {
        rig.rotation.x = 1.0;
        rig.position.z = Math.max(rig.position.z, 0.2);
        rig.scale.y *= 1.05;
      } else {
        rig.rotation.x = clamp(-vy * 0.03, -0.36, 0.4);
      }
      // Ноги поджаты в полёте, руки чуть разведены для баланса.
      p.legL.rotation.x = lerp(p.legL.rotation.x, p.diving ? -0.35 : 0.45, 0.7);
      p.legR.rotation.x = lerp(p.legR.rotation.x, p.diving ? -0.2 : -0.3, 0.7);
      p.armL.rotation.x = lerp(p.armL.rotation.x, p.diving ? 0.9 : -0.9, 0.6);
      p.armL.rotation.z = lerp(p.armL.rotation.z, -0.5, 0.6);
    } else if (p.vy < -18) {
      rig.rotation.x = 0.22;
    }

    p.cape.rotation.x = 0.12 + moving * 0.5 + lean * 0.55 - Math.sin(bob) * 0.06 + Math.sin(nowMs * 0.004) * 0.03;
    if (p.head && p.head.rotation) {
      p.head.rotation.x = -lean * 0.5 + Math.sin(nowMs * 0.0023) * 0.03;
      p.head.rotation.z = Math.sin(bob) * 0.025 * moving;
    }
    if (p.group) p.group.position.y = (p.yOff || 0);
    if (p.shadow) p.shadow.position.y = -(p.yOff || 0) + 0.02;
  }
});

