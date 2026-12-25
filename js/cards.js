/**
 * ============================================================================
 * cards.js — Visor íntimo de las 6 Cartas Navideñas y Flores 3D Fluidas (v2)
 * ============================================================================
 * Optimizado para celulares y laptops:
 *   - Construye cada flor 3D UNA sola vez al abrir la carta.
 *   - Nunca destruye (dispose) ni clona geometrías durante la animación.
 *   - Actualiza buffers in-place (con throttle suave a ~28 Hz), transformaciones
 *     o uniforms de shader GPU para lograr 60 FPS fluidos en pantalla táctil.
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

import * as liang2011 from './morpho/liang2011.js';
import * as benamar2012 from './morpho/benamar2012.js';
import * as huangLiu from './morpho/huang_liu.js';
import * as kitazawa2015 from './morpho/kitazawa2015.js';
import * as lugo2023 from './morpho/lugo2023.js';

/**
 * Crea una THREE.BufferGeometry a partir de un objeto de malla pura.
 */
function toBufferGeometry(data, dynamic = false) {
  const geom = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(new Float32Array(data.positions), 3);
  if (dynamic) posAttr.setUsage(THREE.DynamicDrawUsage);
  geom.setAttribute('position', posAttr);

  if (data.uvs) {
    geom.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(data.uvs), 2));
  }
  if (data.colors) {
    const colAttr = new THREE.BufferAttribute(new Float32Array(data.colors), 3);
    if (dynamic) colAttr.setUsage(THREE.DynamicDrawUsage);
    geom.setAttribute('color', colAttr);
  }
  if (data.indices) {
    geom.setIndex(data.indices);
  }
  geom.computeVertexNormals();
  return geom;
}

/**
 * Actualiza posiciones y colores de una BufferGeometry existente in-place (sin alojar GPU).
 */
function updateBufferInPlace(geom, meshData) {
  const posAttr = geom.attributes.position;
  posAttr.array.set(meshData.positions);
  posAttr.needsUpdate = true;

  if (meshData.colors && geom.attributes.color) {
    const colAttr = geom.attributes.color;
    colAttr.array.set(meshData.colors);
    colAttr.needsUpdate = true;
  }
  geom.computeVertexNormals();
}

/**
 * Libera recursos GPU únicamente al cambiar de carta o cerrar el modal.
 */
function disposeObject3D(root) {
  const geometries = new Set();
  const materials = new Set();
  root.traverse((child) => {
    if (child.geometry) geometries.add(child.geometry);
    if (child.material) {
      if (Array.isArray(child.material)) {
        child.material.forEach((m) => materials.add(m));
      } else {
        materials.add(child.material);
      }
    }
  });
  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => m.dispose());
}

/**
 * Constructores de escena sin recreación de mallas por fotograma para cada carta.
 * Cada builder devuelve `{ update(t, dt) }` para animar la flor de manera continua y ligera.
 */
const FLOWER_BUILDERS = {
  /**
   * Carta I — Lirio (Lilium casablanca): apertura y cierre continuo por crecimiento marginal.
   */
  liang2011(group, isMobile) {
    const baseParams = {
      ...liang2011.PARAMS,
      uSegments: isMobile ? 30 : 40,
      vSegments: isMobile ? 16 : 22,
      betaG: 1.55,
    };

    const initial = liang2011.generateLilyFlower(baseParams);
    const innerGeom = toBufferGeometry(initial.tepals[0].mesh, true);
    const outerGeom = toBufferGeometry(initial.tepals[3].mesh, true);

    const petalMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.42,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });

    initial.tepals.forEach((tepal) => {
      const mesh = new THREE.Mesh(tepal.isInner ? innerGeom : outerGeom, petalMat);
      mesh.rotation.y = tepal.azimuth;
      mesh.position.y = tepal.yOffset;
      group.add(mesh);
    });

    // Pistilo y 6 estambres reutilizables con pivote de apertura
    const pistilMat = new THREE.MeshStandardMaterial({ color: 0x9ccf68, roughness: 0.55 });
    const antherMat = new THREE.MeshStandardMaterial({ color: 0xc96b1f, roughness: 0.65 });
    const pistil = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.048, 1.38, 10), pistilMat);
    pistil.position.y = 0.68;
    group.add(pistil);

    const stigma = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 10), pistilMat);
    stigma.position.y = 1.38;
    stigma.scale.set(1.15, 0.75, 1.15);
    group.add(stigma);

    const filamentGeom = new THREE.CylinderGeometry(0.012, 0.015, 1.18, 6);
    filamentGeom.translate(0, 0.59, 0);
    const antherGeom = new THREE.CapsuleGeometry(0.036, 0.13, 5, 8);

    const stamenPivots = [];
    for (let k = 0; k < 6; k++) {
      const ang = (k * Math.PI * 2) / 6 + 0.26;
      const radialHolder = new THREE.Group();
      radialHolder.rotation.y = ang;

      const pivot = new THREE.Group();
      pivot.position.set(0.04, 0.04, 0);

      const fil = new THREE.Mesh(filamentGeom, pistilMat);
      const anther = new THREE.Mesh(antherGeom, antherMat);
      anther.position.set(0, 1.2, 0);
      anther.rotation.z = Math.PI * 0.38;

      pivot.add(fil, anther);
      radialHolder.add(pivot);
      group.add(radialHolder);
      stamenPivots.push(pivot);
    }

    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.07, 0.85, 10),
      new THREE.MeshStandardMaterial({ color: 0x3b6e3c, roughness: 0.7 })
    );
    stem.position.y = -0.42;
    group.add(stem);

    let accum = 0;
    const stepInterval = isMobile ? 1 / 24 : 1 / 30;

    return {
      cameraPos: [0.0, 2.35, 4.35],
      targetPos: [0.0, 0.92, 0.0],
      update(t, dt) {
        accum += dt;
        if (accum < stepInterval) return;
        accum = 0;

        // Ciclo suave desde capullo semicerrado hasta lirio plenamente abierto
        const wave = 0.5 - 0.5 * Math.cos(t * 0.62);
        baseParams.betaG = 0.22 + 2.15 * wave;

        const sol = liang2011.solveLenticularShell(baseParams);
        const innerData = liang2011.buildLilyPetalMesh(baseParams, { isInner: true, solution: sol });
        const outerData = liang2011.buildLilyPetalMesh(baseParams, { isInner: false, solution: sol });

        updateBufferInPlace(innerGeom, innerData);
        updateBufferInPlace(outerGeom, outerData);

        const tilt = 0.1 + 0.28 * sol.openingFraction;
        for (let i = 0; i < stamenPivots.length; i++) {
          stamenPivots[i].rotation.z = -tilt;
        }
      },
    };
  },

  /**
   * Carta II — Surfinia / Petunia (K_G < 0): pseudoesfera respirando hacia su borde rizado.
   */
  benamar2012_neg(group, isMobile) {
    const baseParams = {
      ...benamar2012.PARAMS_SURFINIA,
      sSegments: isMobile ? 36 : 48,
      uSegments: isMobile ? 76 : 104,
      sfFraction: 0.96,
    };

    const initial = benamar2012.generateSurfiniaCorolla(baseParams);
    const corollaGeom = toBufferGeometry(initial.mesh, true);
    const corollaMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.46,
      metalness: 0.06,
      side: THREE.DoubleSide,
    });
    group.add(new THREE.Mesh(corollaGeom, corollaMat));

    // 5 nervaduras meridionales como líneas dinámicas in-place (sin alojar TubeGeometry cada frame)
    const veinMat = new THREE.LineBasicMaterial({
      color: 0x3f0c4a,
      transparent: true,
      opacity: 0.85,
    });
    const veinGeoms = initial.veins.map((pts) => {
      const arr = new Float32Array(pts.length * 3);
      for (let i = 0; i < pts.length; i++) {
        arr[i * 3] = pts[i][0] * 1.005;
        arr[i * 3 + 1] = pts[i][1];
        arr[i * 3 + 2] = pts[i][2] * 1.005;
      }
      const g = new THREE.BufferGeometry();
      const attr = new THREE.BufferAttribute(arr, 3);
      attr.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('position', attr);
      group.add(new THREE.Line(g, veinMat));
      return g;
    });

    const calyx = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.06, 0.44, 10),
      new THREE.MeshStandardMaterial({ color: 0x2f6837, roughness: 0.72 })
    );
    calyx.position.y = initial.veins[0][0][1] - 0.18;
    group.add(calyx);

    let accum = 0;
    const stepInterval = isMobile ? 1 / 24 : 1 / 30;

    return {
      cameraPos: [0.0, 2.25, 3.65],
      targetPos: [0.0, 0.22, 0.0],
      update(t, dt) {
        accum += dt;
        if (accum < stepInterval) return;
        accum = 0;

        const wave = 0.5 - 0.5 * Math.cos(t * 0.55);
        baseParams.sfFraction = 0.62 + 0.42 * wave;
        baseParams.rimRuffleAmp = 0.12 + 0.09 * wave;

        const next = benamar2012.generateSurfiniaCorolla(baseParams);
        updateBufferInPlace(corollaGeom, next.mesh);

        for (let v = 0; v < veinGeoms.length; v++) {
          const pts = next.veins[v];
          const posAttr = veinGeoms[v].attributes.position;
          for (let i = 0; i < pts.length; i++) {
            posAttr.array[i * 3] = pts[i][0] * 1.005;
            posAttr.array[i * 3 + 1] = pts[i][1];
            posAttr.array[i * 3 + 2] = pts[i][2] * 1.005;
          }
          posAttr.needsUpdate = true;
        }
        calyx.position.y = next.veins[0][0][1] - 0.18;
      },
    };
  },

  /**
   * Carta III — Brugmansia (K_G > 0): campana colgante con 5 costillas óptimas,
   * animada puramente por transformaciones GPU (mecida suave + respiración orgánica).
   */
  benamar2012_pos(group, isMobile) {
    const baseParams = {
      ...benamar2012.PARAMS_BRUGMANSIA,
      sSegments: isMobile ? 34 : 44,
      uPerLobe: isMobile ? 16 : 22,
    };

    const pendulum = new THREE.Group();
    pendulum.position.y = 1.95;
    group.add(pendulum);

    const bellInner = new THREE.Group();
    bellInner.position.y = -1.95;
    pendulum.add(bellInner);

    const res = benamar2012.generateBrugmansiaCorolla(baseParams);
    const bellMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.44,
      metalness: 0.05,
      side: THREE.DoubleSide,
    });
    bellInner.add(new THREE.Mesh(toBufferGeometry(res.mesh), bellMat));

    const veinMat = new THREE.MeshStandardMaterial({
      color: 0x9aa94f,
      roughness: 0.55,
      metalness: 0.04,
    });
    res.veins.forEach((pts) => {
      if (pts.length < 3) return;
      const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
      bellInner.add(new THREE.Mesh(new THREE.TubeGeometry(curve, isMobile ? 24 : 32, 0.028, 7, false), veinMat));
    });

    const calyxMat = new THREE.MeshStandardMaterial({ color: 0x45753d, roughness: 0.68 });
    const calyx = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 0.62, 12), calyxMat);
    calyx.position.y = 1.62;
    bellInner.add(calyx);

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 0.55, 8), calyxMat);
    stem.position.y = 2.15;
    bellInner.add(stem);

    return {
      cameraPos: [0.0, 0.35, 4.45],
      targetPos: [0.0, -0.15, 0.0],
      update(t) {
        pendulum.rotation.z = 0.075 * Math.sin(t * 1.05);
        pendulum.rotation.x = 0.045 * Math.cos(t * 0.82);
        const breath = 1.0 + 0.035 * Math.sin(t * 1.4);
        bellInner.scale.set(breath, 1.0, breath);
      },
    };
  },

  /**
   * Carta IV — Orquídea: flor completa de 5 pétalos morfoelásticos que comparten
   * UNA sola geometría dinámica fluyendo entre torsión y hélice 3D.
   */
  huang_liu(group, isMobile) {
    const baseParams = {
      ...huangLiu.PARAMS,
      eta: 0.075,
      xi: 0.07,
      lengthSegments: isMobile ? 64 : 92,
      widthSegments: isMobile ? 12 : 16,
      W: 0.24,
      lengthOverWidth: 7.2,
    };

    const initial = huangLiu.generateMorphoRibbon(baseParams, {
      petalTaper: true,
      centerAtOrigin: false,
    });
    const sharedPetalGeom = toBufferGeometry(initial.mesh, true);
    const petalMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.36,
      metalness: 0.08,
      side: THREE.DoubleSide,
    });

    // 5 pétalos de orquídea radiando desde la base (comparten la misma BufferGeometry)
    const numPetals = 5;
    for (let k = 0; k < numPetals; k++) {
      const holder = new THREE.Group();
      const ang = (k * Math.PI * 2) / numPetals;
      const mesh = new THREE.Mesh(sharedPetalGeom, petalMat);
      mesh.scale.setScalar(0.62);
      mesh.rotation.z = 0.88;
      holder.add(mesh);
      holder.rotation.y = ang;
      group.add(holder);
    }

    // Corazón / labelo dorado-magenta de la orquídea
    const labellum = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 16, 14),
      new THREE.MeshStandardMaterial({
        color: 0xe6a139,
        emissive: 0x421a08,
        roughness: 0.38,
      })
    );
    labellum.scale.set(1.22, 0.72, 1.0);
    group.add(labellum);

    const crown = new THREE.Mesh(
      new THREE.TorusGeometry(0.26, 0.045, 10, 24),
      new THREE.MeshStandardMaterial({
        color: 0xd94b8c,
        emissive: 0x3d0d25,
        roughness: 0.4,
      })
    );
    crown.rotation.x = Math.PI / 2;
    crown.position.y = 0.08;
    group.add(crown);

    let accum = 0;
    const stepInterval = isMobile ? 1 / 24 : 1 / 30;

    return {
      cameraPos: [0.0, 2.75, 3.65],
      targetPos: [0.0, 0.35, 0.0],
      update(t, dt) {
        accum += dt;
        if (accum < stepInterval) return;
        accum = 0;

        // Barrido elegante a través de ξ* = 5η² y la bifurcación helicoidal
        const wave = 0.5 - 0.5 * Math.cos(t * 0.55);
        baseParams.xi = 0.022 + 0.125 * wave;

        const next = huangLiu.generateMorphoRibbon(baseParams, {
          petalTaper: true,
          centerAtOrigin: false,
        });
        updateBufferInPlace(sharedPetalGeom, next.mesh);
      },
    };
  },

  /**
   * Carta V — Estrella (Flor de 5 pétalos, Kitazawa & Fujimoto 2015):
   * Simulación calculada UNA sola vez al abrir; animación 100% mediante
   * visibilidad, posición y escala de un pool fijo de mallas compartidas.
   */
  kitazawa2015(group) {
    const params = { ...kitazawa2015.PARAMS, alpha: 2.0, maxPrimordia: 10 };
    const sim = kitazawa2015.simulatePhyllotaxis(params);
    const merosity = sim.diagnostics.merosity;
    const worldScale = 0.042;
    const rMeristem = params.R0 * worldScale;

    // 1. Cúpula del meristemo floral
    const meristem = new THREE.Mesh(
      new THREE.SphereGeometry(rMeristem, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.55),
      new THREE.MeshStandardMaterial({
        color: 0x3b8c52,
        emissive: 0x0e2a16,
        roughness: 0.55,
      })
    );
    meristem.scale.set(1, 0.42, 1);
    group.add(meristem);

    const baseRing = new THREE.Mesh(
      new THREE.RingGeometry(rMeristem * 0.98, rMeristem * 1.03, 56),
      new THREE.MeshBasicMaterial({
        color: 0x8ef5a8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.7,
      })
    );
    baseRing.rotation.x = -Math.PI / 2;
    baseRing.position.y = 0.01;
    group.add(baseRing);

    // 2. Anillo dorado del potencial U_ini(theta) reutilizado in-place
    const ringCount = 120;
    const ringPositions = new Float32Array((ringCount + 1) * 3);
    const ringGeom = new THREE.BufferGeometry();
    const ringAttr = new THREE.BufferAttribute(ringPositions, 3);
    ringAttr.setUsage(THREE.DynamicDrawUsage);
    ringGeom.setAttribute('position', ringAttr);
    const uLine = new THREE.Line(
      ringGeom,
      new THREE.LineBasicMaterial({ color: 0xf7d277, transparent: true, opacity: 0.78 })
    );
    group.add(uLine);

    // 3. Pool fijo de 10 yemas y 10 pétalos (UNA sola geometría compartida, CERO .clone())
    const sharedBudGeom = new THREE.SphereGeometry(0.11, 12, 10);
    const sharedPetalGeom = toBufferGeometry(kitazawa2015.buildFloralOrganMesh(16, 10));

    const matWhorl1Bud = new THREE.MeshStandardMaterial({ color: 0xf26d8d, emissive: 0x2b0a15, roughness: 0.38 });
    const matWhorl2Bud = new THREE.MeshStandardMaterial({ color: 0xf7d8c4, emissive: 0x2a180d, roughness: 0.38 });
    const matArrestedBud = new THREE.MeshStandardMaterial({ color: 0xffc857, emissive: 0x553600, roughness: 0.38 });

    const matWhorl1Petal = new THREE.MeshStandardMaterial({
      color: 0xf27999,
      emissive: 0x2d0815,
      roughness: 0.42,
      side: THREE.DoubleSide,
    });
    const matWhorl2Petal = new THREE.MeshStandardMaterial({
      color: 0xfce7d4,
      emissive: 0x1e130b,
      roughness: 0.42,
      side: THREE.DoubleSide,
    });

    const pool = [];
    for (let id = 1; id <= params.maxPrimordia; id++) {
      const isFirstWhorl = id <= merosity;
      const isArrested = id === sim.diagnostics.arrestedId;
      const budMat = isArrested ? matArrestedBud : (isFirstWhorl ? matWhorl1Bud : matWhorl2Bud);
      const petalMat = isFirstWhorl ? matWhorl1Petal : matWhorl2Petal;

      const bud = new THREE.Mesh(sharedBudGeom, budMat);
      bud.visible = false;
      group.add(bud);

      const petal = new THREE.Mesh(sharedPetalGeom, petalMat);
      petal.visible = false;
      group.add(petal);

      pool.push({ id, isFirstWhorl, bud, petal });
    }

    const totalFrames = sim.frames.length;

    return {
      cameraPos: [0.0, 3.85, 2.55],
      targetPos: [0.0, 0.0, 0.0],
      update(t) {
        // Ciclo continuo: 0 -> 1 florece los 10 primordios, breve pausa luminosa al final
        const cycle = (t * 0.14) % 1.3;
        const progress = Math.min(1.0, cycle);
        const fFloat = progress * (totalFrames - 1);
        const idxA = Math.floor(fFloat);
        const idxB = Math.min(totalFrames - 1, idxA + 1);
        const frac = fFloat - idxA;

        const frameA = sim.frames[idxA];
        const frameB = sim.frames[idxB];

        // Actualizar anillo dorado U_ini in-place
        if (frameA.uIniRing && frameA.primordia.length > 0) {
          uLine.visible = true;
          const vals = frameA.uIniRing.vals;
          const maxV = Math.max(0.05, frameA.uIniRing.maxV);
          for (let m = 0; m <= ringCount; m++) {
            const idx = m % ringCount;
            const th = (idx * Math.PI * 2) / ringCount;
            const h = 0.05 + 0.32 * (vals[idx] / maxV);
            ringPositions[m * 3] = rMeristem * Math.cos(th);
            ringPositions[m * 3 + 1] = h;
            ringPositions[m * 3 + 2] = rMeristem * Math.sin(th);
          }
          ringAttr.needsUpdate = true;
        } else {
          uLine.visible = false;
        }

        // Actualizar pool de primordios y pétalos sin recrear nada
        for (let i = 0; i < pool.length; i++) {
          const slot = pool[i];
          const prA = frameA.primordia[i];
          if (!prA) {
            slot.bud.visible = false;
            slot.petal.visible = false;
            continue;
          }
          const prB = frameB.primordia[i] || prA;
          const r = prA.r + (prB.r - prA.r) * frac;
          // Interpolación angular corta
          let dTh = prB.theta - prA.theta;
          if (dTh > Math.PI) dTh -= Math.PI * 2;
          else if (dTh < -Math.PI) dTh += Math.PI * 2;
          const theta = prA.theta + dTh * frac;
          const age = prA.age + (prB.age - prA.age) * frac;

          const rWorld = r * worldScale;
          const x = rWorld * Math.cos(theta);
          const z = rWorld * Math.sin(theta);

          const budScale = 0.82 + 0.28 * Math.min(1, age);
          slot.bud.visible = true;
          slot.bud.position.set(x, 0.06, z);
          slot.bud.scale.setScalar(budScale);

          const growth = Math.min(1.0, Math.max(0.0, (r - params.R0) / (params.Vtau * 2.15) + age * 0.12));
          if (growth > 0.06) {
            const pScale = (slot.isFirstWhorl ? 0.94 : 0.64) * growth;
            slot.petal.visible = true;
            slot.petal.position.set(x, 0.04 + (slot.isFirstWhorl ? 0.0 : 0.08), z);
            slot.petal.rotation.y = -theta;
            slot.petal.scale.setScalar(pScale);
          } else {
            slot.petal.visible = false;
          }
        }
      },
    };
  },

  /**
   * Carta VI — Hibisco (Hibiscus trionum): iridiscencia difractiva pura en GPU
   * (actualiza únicamente uniforms del shader, cero reconstrucción de geometría).
   */
  lugo2023(group, isMobile) {
    const baseParams = {
      ...lugo2023.PARAMS,
      uSegments: isMobile ? 32 : 42,
      vSegments: isMobile ? 22 : 30,
    };
    const res = lugo2023.generateHibiscusFlower(baseParams);

    const lightDir = new THREE.Vector3(0.55, 0.82, 0.55).normalize();
    const shaderMat = new THREE.ShaderMaterial({
      vertexShader: res.shader.vertexShader,
      fragmentShader: res.shader.fragmentShader,
      side: THREE.DoubleSide,
      uniforms: {
        uLambdaCNm: { value: res.shader.uniforms.uLambdaCNm },
        uAmplitudeNm: { value: res.shader.uniforms.uAmplitudeNm },
        uIridescence: { value: res.shader.uniforms.uIridescence },
        uTurgorDispersion: { value: res.shader.uniforms.uTurgorDispersion },
        uPurpleEnd: { value: res.shader.uniforms.uPurpleEnd },
        uLightDir: { value: lightDir },
      },
    });

    const sharedGeom = toBufferGeometry(res.petals[0].mesh);
    res.petals.forEach((pt) => {
      const mesh = new THREE.Mesh(sharedGeom, shaderMat);
      mesh.rotation.y = pt.azimuth;
      mesh.position.y = pt.yOffset;
      group.add(mesh);
    });

    // Columna estaminal carmesí + anteras doradas
    const colMat = new THREE.MeshStandardMaterial({ color: 0x7a1230, roughness: 0.45 });
    const column = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.085, 0.72, 12), colMat);
    column.position.y = 0.34;
    group.add(column);

    const pollenGeom = new THREE.SphereGeometry(0.032, 7, 7);
    const pollenMat = new THREE.MeshStandardMaterial({
      color: 0xf7c53b,
      emissive: 0x3b2500,
      roughness: 0.45,
    });
    for (let i = 0; i < 24; i++) {
      const a = i * 2.39996;
      const h = 0.26 + (i / 24) * 0.38;
      const r = 0.095 + 0.03 * Math.sin(i);
      const anther = new THREE.Mesh(pollenGeom, pollenMat);
      anther.position.set(Math.cos(a) * r, h, Math.sin(a) * r);
      group.add(anther);
    }

    const stigmaGeom = new THREE.SphereGeometry(0.048, 8, 8);
    const stigmaMat = new THREE.MeshStandardMaterial({ color: 0x4b0820, roughness: 0.7 });
    for (let k = 0; k < 5; k++) {
      const a = (k * Math.PI * 2) / 5;
      const st = new THREE.Mesh(stigmaGeom, stigmaMat);
      st.position.set(Math.cos(a) * 0.07, 0.72, Math.sin(a) * 0.07);
      group.add(st);
    }

    return {
      cameraPos: [0.0, 2.35, 3.25],
      targetPos: [0.0, 0.12, 0.0],
      update(t) {
        // Respiración suave de la iridiscencia + luz que barre el ángulo para resaltar destellos
        const wave = 0.5 - 0.5 * Math.cos(t * 0.52);
        baseParams.compressiveStrain = 0.07 + 0.22 * wave;
        const b = lugo2023.computeBilayerBuckling(baseParams);

        shaderMat.uniforms.uIridescence.value = Math.max(0.25, b.iridescenceStrength);
        shaderMat.uniforms.uAmplitudeNm.value = b.amplitudeNm;
        shaderMat.uniforms.uLambdaCNm.value = b.lambdaCNm;

        lightDir.set(Math.cos(t * 0.65) * 0.75, 0.82, Math.sin(t * 0.65) * 0.75).normalize();
      },
    };
  },
};

/**
 * Controlador limpio e íntimo del Modal de Cartas + Flor 3D.
 */
export class CardModalController {
  constructor(cardsData, { onOpenChange, onVisited } = {}) {
    this.cards = cardsData;
    this.onOpenChange = onOpenChange || (() => {});
    this.onVisited = onVisited || (() => {});

    this.currentIndex = -1;
    this.isOpen = false;
    this.animClock = 0;
    this.lastFrameTime = 0;
    this.rafId = null;
    this.activeUpdater = null;

    this._bindDOM();
    this._initFlowerScene();
    this._bindEvents();
  }

  _bindDOM() {
    this.modal = document.getElementById('card-modal');
    this.backdrop = document.getElementById('modal-backdrop');
    this.sealEl = document.getElementById('modal-seal');
    this.kickerEl = document.getElementById('modal-kicker');
    this.titleEl = document.getElementById('modal-title');
    this.greetingEl = document.getElementById('letter-greeting');
    this.bodyEl = document.getElementById('letter-body');
    this.closingEl = document.getElementById('letter-closing');
    this.modalContent = this.modal.querySelector('.modal-content');
    this.letterColumn = this.modal.querySelector('.letter-column');

    this.btnPrev = document.getElementById('btn-prev-card');
    this.btnNext = document.getElementById('btn-next-card');
    this.btnClose = document.getElementById('btn-close-modal');

    this.canvas = document.getElementById('flower-canvas');
    this.stageEl = this.canvas.parentElement;
  }

  _initFlowerScene() {
    const isMobile = window.innerWidth < 768;
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobile ? 1.75 : 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.16;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.enablePan = false;
    this.controls.minDistance = 1.6;
    this.controls.maxDistance = 9.5;

    // Iluminación botánica cálida
    const hemi = new THREE.HemisphereLight(0xfff4e0, 0x1b2b48, 0.9);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff5e4, 1.85);
    keyLight.position.set(3.5, 5.2, 3.8);
    this.scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xa3c4ff, 0.72);
    fillLight.position.set(-4.0, 2.2, -2.5);
    this.scene.add(fillLight);

    const rimLight = new THREE.PointLight(0xf6c978, 1.4, 14);
    rimLight.position.set(0.0, 2.5, -3.5);
    this.scene.add(rimLight);

    this.flowerGroup = new THREE.Group();
    this.scene.add(this.flowerGroup);

    // Sutil brillo de polvo estelar alrededor de la flor
    const dustCount = isMobile ? 48 : 75;
    const dustPos = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      const r = 1.6 + Math.random() * 2.1;
      const a = Math.random() * Math.PI * 2;
      dustPos[i * 3] = Math.cos(a) * r;
      dustPos[i * 3 + 1] = (Math.random() - 0.5) * 3.4;
      dustPos[i * 3 + 2] = Math.sin(a) * r;
    }
    const dustGeom = new THREE.BufferGeometry();
    dustGeom.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    this.dustPoints = new THREE.Points(
      dustGeom,
      new THREE.PointsMaterial({
        color: 0xf4d58d,
        size: 0.042,
        transparent: true,
        opacity: 0.42,
      })
    );
    this.scene.add(this.dustPoints);

    this.resizeObserver = new ResizeObserver(() => this._resizeFlowerViewport());
    this.resizeObserver.observe(this.stageEl);
  }

  _bindEvents() {
    this.backdrop.addEventListener('click', () => this.close());
    this.btnClose.addEventListener('click', () => this.close());
    this.btnPrev.addEventListener('click', () => this.step(-1));
    this.btnNext.addEventListener('click', () => this.step(1));

    window.addEventListener('keydown', (e) => {
      if (!this.isOpen) return;
      if (e.key === 'Escape') this.close();
      else if (e.key === 'ArrowLeft') this.step(-1);
      else if (e.key === 'ArrowRight') this.step(1);
    });
  }

  _resizeFlowerViewport() {
    if (!this.stageEl) return;
    const w = Math.max(1, this.stageEl.clientWidth);
    const h = Math.max(1, this.stageEl.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  openByIndex(index) {
    const safeIdx = ((index % this.cards.length) + this.cards.length) % this.cards.length;
    this.currentIndex = safeIdx;
    const card = this.cards[safeIdx];
    const isMobile = window.innerWidth < 768;

    this.isOpen = true;
    this.animClock = 0;

    // Actualizar contenido de la carta
    this.modal.style.setProperty('--accent', card.accentColor);
    this.sealEl.textContent = card.roman;
    this.sealEl.style.background = `radial-gradient(circle at 35% 30%, ${card.accentColor}, ${card.sealColor})`;
    this.kickerEl.textContent = `Carta ${card.roman} de VI · ${card.shortName}`;
    this.titleEl.textContent = card.title;

    this.greetingEl.textContent = card.letterGreeting;
    this.bodyEl.innerHTML = '';
    card.letterBody.forEach((paragraph) => {
      const p = document.createElement('p');
      p.textContent = paragraph;
      this.bodyEl.appendChild(p);
    });
    this.closingEl.textContent = card.letterClosing;

    // Restablecer scroll al inicio de la carta
    if (this.modalContent) this.modalContent.scrollTop = 0;
    if (this.letterColumn) this.letterColumn.scrollTop = 0;

    // Limpiar flor anterior y construir la nueva UNA sola vez
    disposeObject3D(this.flowerGroup);
    this.flowerGroup.clear();
    this.flowerGroup.rotation.set(0, 0, 0);

    const builder = FLOWER_BUILDERS[card.module];
    const built = builder(this.flowerGroup, isMobile);
    this.activeUpdater = built.update;

    this.camera.position.set(...built.cameraPos);
    this.controls.target.set(...built.targetPos);
    this.controls.update();

    this.modal.classList.remove('hidden');
    this._resizeFlowerViewport();

    // Ejecutar primer frame de animación inmediatamente para evitar salto visual
    if (this.activeUpdater) {
      this.activeUpdater(0, 1);
    }

    this.onVisited(card.id);
    this.onOpenChange(true, card.id);

    this.lastFrameTime = performance.now();
    if (!this.rafId) {
      this._loop(this.lastFrameTime);
    }
  }

  step(delta) {
    if (this.currentIndex < 0) return;
    this.openByIndex(this.currentIndex + delta);
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.modal.classList.add('hidden');
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.onOpenChange(false, null);
  }

  _loop(now) {
    if (!this.isOpen) {
      this.rafId = null;
      return;
    }
    this.rafId = requestAnimationFrame((t) => this._loop(t));

    const dt = Math.min(0.05, (now - this.lastFrameTime) / 1000);
    this.lastFrameTime = now;
    this.animClock += dt;

    if (this.activeUpdater) {
      this.activeUpdater(this.animClock, dt);
    }

    this.flowerGroup.rotation.y += dt * 0.24;
    this.dustPoints.rotation.y -= dt * 0.045;
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }
}
