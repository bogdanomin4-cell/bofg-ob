/* ==========================================================================
   BONKFELL вЂ” РѕР±СЉС‘РјРЅС‹Рµ РјРѕРґРµР»Рё РіРµСЂРѕРµРІ, СЂРёРі Рё В«Р¶РёРІР°СЏВ» Р°РЅРёРјР°С†РёСЏ СѓРґР°СЂРѕРІ
   ========================================================================== */
"use strict";

const heroEaseInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const heroSmooth = (t) => t * t * (3 - 2 * t);

Object.assign(Game.prototype, {
  /* РЎРѕР±РёСЂР°РµС‚ РјРѕРґРµР»СЊ РіРµСЂРѕСЏ: РіРѕР»РѕРІР°, С‚РѕСЂСЃ, СЂСѓРєРё-РїРёРІРѕС‚С‹, РЅРѕРіРё-РїРёРІРѕС‚С‹, РїР»Р°С‰ Рё РѕСЂСѓР¶РёРµ.
     Р›РёС†Рѕ вЂ” РѕС‚РґРµР»СЊРЅР°СЏ С‚РµРєСЃС‚СѓСЂР° С‚РѕР»СЊРєРѕ РЅР° РїРµСЂРµРґРЅРµР№ РїР»Р°СЃС‚РёРЅРµ; СЂСѓРєРё, Р±РѕРєР° Рё Р·Р°С‚С‹Р»РѕРє РёСЃРїРѕР»СЊР·СѓСЋС‚ С‡РёСЃС‚СѓСЋ РєРѕР¶Сѓ. */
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

    /* --- РќРѕРіРё: РїРёРІРѕС‚ РІ Р±РµРґСЂРµ, СЃС‚СѓРїРЅРё РѕСЃС‚Р°СЋС‚СЃСЏ РЅР° Р·РµРјР»Рµ --- */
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

    /* --- РўРѕСЂСЃ, РїРѕСЏСЃ, Р±СЂРѕРЅСЏ --- */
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

    /* --- РџР»Р°С‰ РЅР° РїРёРІРѕС‚Рµ Сѓ РїР»РµС‡ --- */
    const capePivot = new THREE.Group();
    capePivot.position.set(0, 1.94, -0.35);
    rig.add(capePivot);
    part(capePivot, boxMesh(accentMat, 0.82, 0.98, 0.08, 0, -0.48, -0.03));
    part(capePivot, boxMesh(m.gold, 0.86, 0.09, 0.1, 0, -0.95, -0.03, false));

    /* --- Р“РѕР»РѕРІР°: С‡РёСЃС‚Р°СЏ РєРѕР¶Р° + Р»РёС†Рѕ С‚РѕР»СЊРєРѕ СЃРїРµСЂРµРґРё --- */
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

    /* --- РРЅРґРёРІРёРґСѓР°Р»СЊРЅС‹Рµ РґРµС‚Р°Р»Рё РіРµСЂРѕРµРІ --- */
    if (h.id === "bjorn") {
      // Р РѕРіР°С‚С‹Р№ С€Р»РµРј, РЅР°Р»РѕР±РЅРёРє Рё РіСѓСЃС‚Р°СЏ Р±РѕСЂРѕРґР°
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
      // РҐРІРѕСЃС‚, С€Р°СЂС„ Рё РїРµСЂРѕ
      const tail = part(headPivot, boxMesh(hairMat, 0.24, 0.72, 0.24, 0, 0.02, -0.56));
      tail.rotation.x = 0.32;
      part(headPivot, boxMesh(accentMat, 0.72, 0.18, 0.74, 0, -0.38, 0.02));
      const feather = coneMesh(accentMat, 0.1, 0.5, 0.34, 0.62, 0.06, true);
      feather.rotation.z = -0.55;
      headPivot.add(feather);
    } else {
      // Р”Р»РёРЅРЅС‹Рµ РІРѕР»РѕСЃС‹ Рё РґРёР°РґРµРјР° СЃ СЃР°РјРѕС†РІРµС‚РѕРј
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

    /* --- Р СѓРєРё: РїРёРІРѕС‚ РІ РїР»РµС‡Рµ, РєРёСЃС‚Рё РёР· С‡РёСЃС‚РѕР№ РєРѕР¶Рё (Р±РµР· Р»РёС†!) --- */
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

    /* --- РћСЂСѓР¶РёРµ РєСЂРµРїРёС‚СЃСЏ Рє РєРёСЃС‚Рё РїСЂР°РІРѕР№ СЂСѓРєРё --- */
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

  /* РћСЂСѓР¶РёРµ СЃС‚СЂРѕРёС‚СЃСЏ РѕС‚ С…РІР°С‚Р° (0,0,0) Рё РЅР°РїСЂР°РІР»РµРЅРѕ РІРґРѕР»СЊ -Y вЂ” РєР°Рє РїСЂРѕРґРѕР»Р¶РµРЅРёРµ СЂСѓРєРё. */
  buildHeroTool(h) {
    const m = Assets.mat, g = Assets.geo;
    const tool = new THREE.Group();
    if (h.tool === "hammer") {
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
    } else if (h.tool === "boomerang") {
      const b1 = boxMesh(m.boomerang, 0.98, 0.16, 0.22, -0.2, -0.62, 0, false);
      b1.rotation.z = 0.6;
      const b2 = boxMesh(m.boomerang, 0.98, 0.16, 0.22, -0.2, -0.98, 0, false);
      b2.rotation.z = -0.6;
      const grip = boxMesh(m.gold, 0.2, 0.34, 0.24, 0.06, -0.8, 0, false);
      tool.add(b1, b2, grip);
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

  /* РџРѕР·Р° РіРµСЂРѕСЏ: С€Р°Рі, РЅР°РєР»РѕРЅ, РїР»Р°С‰, Р·Р°РјР°С… Рё В«Р¶РёРІРѕР№В» СѓРґР°СЂ РјРѕР»РѕС‚РѕРј.
     Р¤Р°Р·С‹ СѓРґР°СЂР°: Р·Р°РјР°С… (0вЂ“24%) в†’ С…Р»С‘СЃС‚ (24вЂ“44%) в†’ РѕС‚РґР°С‡Р° (44вЂ“56%) в†’ РІРѕР·РІСЂР°С‚ (56вЂ“100%). */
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
            const W = 1.35, H = -1.55, E = -1.15;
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
        }
      }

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

    p.cape.rotation.x = 0.12 + moving * 0.5 + lean * 0.55 - Math.sin(bob) * 0.06 + Math.sin(nowMs * 0.004) * 0.03;
    if (p.head && p.head.rotation) {
      p.head.rotation.x = -lean * 0.5 + Math.sin(nowMs * 0.0023) * 0.03;
      p.head.rotation.z = Math.sin(bob) * 0.025 * moving;
    }
    if (p.group) p.group.position.y = (p.yOff || 0);
    if (p.shadow) p.shadow.position.y = -(p.yOff || 0) + 0.02;
  }
});

