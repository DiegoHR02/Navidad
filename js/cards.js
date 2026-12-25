/**
 * ============================================================================
 * cards.js — Controlador de las 6 Cartas Navideñas y Visor 3D Morfoelástico
 * ============================================================================
 * Conecta los 5 módulos matemáticos puros de `js/morpho/` con la vista Three.js
 * y los controles interactivos de parámetros físicos dentro del panel modal.
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

import * as liang2011 from './morpho/liang2011.js';
import * as benamar2012 from './morpho/benamar2012.js';
import * as huangLiu from './morpho/huang_liu.js';
import * as kitazawa2015 from './morpho/kitazawa2015.js';
import * as lugo2023 from './morpho/lugo2023.js';

/**
 * Convierte un objeto de geometría pura { positions, uvs, colors?, indices }
 * en una THREE.BufferGeometry lista para renderizar.
 */
function toBufferGeometry(data) {
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
  if (data.uvs) {
    geom.setAttribute('uv', new THREE.BufferAttribute(data.uvs, 2));
  }
  if (data.colors) {
    geom.setAttribute('color', new THREE.BufferAttribute(data.colors, 3));
  }
  if (data.indices) {
    geom.setIndex(data.indices);
  }
  geom.computeVertexNormals();
  return geom;
}

/**
 * Libera recursivamente geometrías y materiales de un THREE.Object3D.
 */
function disposeObject3D(root) {
  root.traverse((child) => {
    if (child.geometry) child.geometry.dispose();
    if (child.material) {
      if (Array.isArray(child.material)) {
        child.material.forEach((m) => m.dispose());
      } else {
        child.material.dispose();
      }
    }
  });
}

/**
 * Definición de controles físicos, presets y telemetría para cada una de las 6 cartas.
 */
const MODULE_SPECS = {
  liang2011: {
    defaults: () => ({ ...liang2011.PARAMS }),
    cameraPos: [0.0, 2.35, 4.3],
    targetPos: [0.0, 0.95, 0.0],
    sliders: [
      { key: 'betaG', label: 'Crecimiento marginal β_g', min: 0.0, max: 2.6, step: 0.02, fmt: (v) => v.toFixed(2) },
      { key: 'kappaX0Bar', label: 'Curvatura natural κ̄_x0', min: 0.15, max: 1.0, step: 0.02, fmt: (v) => v.toFixed(2) },
      { key: 'kappaY0Bar', label: 'Curvatura natural κ̄_y0', min: 0.5, max: 1.4, step: 0.02, fmt: (v) => v.toFixed(2) },
      { key: 'rippleScale', label: 'Amplitud de arrugas de borde', min: 0.0, max: 0.18, step: 0.005, fmt: (v) => v.toFixed(3) },
    ],
    presets: [
      { name: 'Capullo (β_g=0)', values: { betaG: 0.0, kappaX0Bar: 0.65, kappaY0Bar: 1.0 } },
      { name: 'Bifurcación m=1', values: { betaG: 1.55, kappaX0Bar: 1.0, kappaY0Bar: 1.0 } },
      { name: 'Lirio abierto', values: { betaG: 2.25, kappaX0Bar: 0.5, kappaY0Bar: 1.0 } },
    ],
    animate: (state, t) => {
      // Oscilación suave de capullo cerrado -> apertura plena
      const wave = 0.5 - 0.5 * Math.cos(t * 0.65);
      state.betaG = 0.05 + 2.35 * wave;
      return 'betaG';
    },
    build: (group, state) => {
      const res = liang2011.generateLilyFlower(state);
      const petalMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.42,
        metalness: 0.04,
        side: THREE.DoubleSide,
      });

      res.tepals.forEach((tepal) => {
        const mesh = new THREE.Mesh(toBufferGeometry(tepal.mesh), petalMat);
        mesh.rotation.y = tepal.azimuth;
        mesh.position.y = tepal.yOffset;
        group.add(mesh);
      });

      // Estambres dorados y pistilo central del Lilium casablanca
      const pistilMat = new THREE.MeshStandardMaterial({ color: 0x9ccf68, roughness: 0.55 });
      const antherMat = new THREE.MeshStandardMaterial({ color: 0xc96b1f, roughness: 0.65 });
      const pistil = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.048, 1.38, 12), pistilMat);
      pistil.position.y = 0.68;
      group.add(pistil);

      const stigma = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), pistilMat);
      stigma.position.y = 1.38;
      stigma.scale.set(1.15, 0.75, 1.15);
      group.add(stigma);

      const openSpread = 0.12 + 0.34 * res.solution.openingFraction;
      for (let k = 0; k < 6; k++) {
        const ang = (k * Math.PI * 2) / 6 + 0.26;
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0.04, 0),
          new THREE.Vector3(Math.cos(ang) * openSpread * 0.55, 0.65, Math.sin(ang) * openSpread * 0.55),
          new THREE.Vector3(Math.cos(ang) * openSpread, 1.18, Math.sin(ang) * openSpread),
        ]);
        const fil = new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.014, 6, false), pistilMat);
        group.add(fil);

        const anther = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.14, 6, 8), antherMat);
        anther.position.set(Math.cos(ang) * openSpread, 1.2, Math.sin(ang) * openSpread);
        anther.rotation.z = Math.PI * 0.35;
        anther.rotation.y = -ang;
        group.add(anther);
      }

      // Tallo verde sutil
      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.07, 0.85, 12),
        new THREE.MeshStandardMaterial({ color: 0x3b6e3c, roughness: 0.7 })
      );
      stem.position.y = -0.42;
      group.add(stem);

      const d = res.diagnostics;
      return {
        regime: d.regime,
        telemetry: [
          { k: 'β_g / β_g*', v: `${d.betaG.toFixed(2)} / ${d.betaGStar.toFixed(2)}` },
          { k: 'Deformación elástica β', v: d.elasticStrainBeta.toFixed(3) },
          { k: 'Curvaturas (κ̄_x, κ̄_y)', v: `(${d.kappaXBar.toFixed(2)}, ${d.kappaYBar.toFixed(2)})` },
          { k: 'Acoplamiento α = m·κ̄_y0²', v: d.couplingAlpha.toFixed(2) },
        ],
      };
    },
  },

  benamar2012_neg: {
    defaults: () => ({ ...benamar2012.PARAMS_SURFINIA }),
    cameraPos: [0.0, 2.35, 3.65],
    targetPos: [0.0, 0.25, 0.0],
    sliders: [
      { key: 'sfFraction', label: 'Avance a cúspide s̃_f / s̃_c', min: 0.32, max: 1.06, step: 0.01, fmt: (v) => `${(v * 100).toFixed(0)}%` },
      { key: 'rho0Tilde', label: 'Radio primordial ρ̃_0', min: 0.06, max: 0.22, step: 0.005, fmt: (v) => v.toFixed(3) },
      { key: 'nVeins', label: 'Número de nervaduras n', min: 3, max: 7, step: 1, fmt: (v) => `${v}` },
      { key: 'rimRuffleAmp', label: 'Rizado del borde (escape cúspide)', min: 0.0, max: 0.30, step: 0.01, fmt: (v) => v.toFixed(2) },
    ],
    presets: [
      { name: 'Tubo joven', values: { sfFraction: 0.55, rho0Tilde: 0.10, nVeins: 5, rimRuffleAmp: 0.16 } },
      { name: 'Surfinia (óptimo)', values: { sfFraction: 0.96, rho0Tilde: 0.10, nVeins: 5, rimRuffleAmp: 0.16 } },
      { name: 'Borde muy rizado', values: { sfFraction: 1.05, rho0Tilde: 0.09, nVeins: 5, rimRuffleAmp: 0.26 } },
    ],
    animate: (state, t) => {
      const wave = 0.5 - 0.5 * Math.cos(t * 0.58);
      state.sfFraction = 0.42 + 0.62 * wave;
      return 'sfFraction';
    },
    build: (group, state) => {
      const res = benamar2012.generateSurfiniaCorolla(state);
      const corollaMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.48,
        metalness: 0.06,
        side: THREE.DoubleSide,
      });
      const corollaMesh = new THREE.Mesh(toBufferGeometry(res.mesh), corollaMat);
      group.add(corollaMesh);

      // Renderizar las n nervaduras meridionales como tubos elásticos (Eq. E_V)
      const veinMat = new THREE.MeshStandardMaterial({
        color: 0x561963,
        emissive: 0x24072c,
        roughness: 0.55,
      });
      res.veins.forEach((pts) => {
        const vectors = pts.map(([x, y, z]) => new THREE.Vector3(x, y, z));
        const curve = new THREE.CatmullRomCurve3(vectors);
        const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 36, 0.013, 6, false), veinMat);
        group.add(tube);
      });

      // Cáliz verde en la base
      const calyxMat = new THREE.MeshStandardMaterial({ color: 0x2f6837, roughness: 0.72 });
      const baseY = res.veins[0][0][1];
      const calyx = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.06, 0.42, 12), calyxMat);
      calyx.position.y = baseY - 0.18;
      group.add(calyx);

      const d = res.diagnostics;
      return {
        regime: d.beyondCusp ? 'Rizado post-cúspide (ruptura axisimétrica)' : 'Pseudoesfera isométrica (K_G < 0)',
        telemetry: [
          { k: 'Radio cúspide ρ_c (cm)', v: `${d.rhoCCm.toFixed(2)} cm` },
          { k: 'Arco cúspide s_c (cm)', v: `${d.sCCm.toFixed(2)} cm` },
          { k: 'Altura z_c (cm)', v: `${d.zCCm.toFixed(2)} cm` },
          { k: 'Energía total Ẽ_T', v: d.totalEnergyTilde.toFixed(1) },
        ],
      };
    },
  },

  benamar2012_pos: {
    defaults: () => ({ ...benamar2012.PARAMS_BRUGMANSIA }),
    cameraPos: [0.0, 0.35, 4.35],
    targetPos: [0.0, -0.15, 0.0],
    sliders: [
      { key: 'nVeins', label: 'Lóbulos / nervaduras n', min: 3, max: 8, step: 1, fmt: (v) => `${v}` },
      { key: 'hOverR0', label: 'Espesor relativo h̃ / r̃_0', min: 0.6, max: 3.1, step: 0.05, fmt: (v) => v.toFixed(2) },
      { key: 'sfTilde', label: 'Longitud de corola s̃_f', min: 0.65, max: 1.48, step: 0.02, fmt: (v) => v.toFixed(2) },
      { key: 'YV', label: 'Módulo de nervadura Y_V (MPa)', min: 1.0, max: 6.0, step: 0.2, fmt: (v) => `${v.toFixed(1)}` },
    ],
    presets: [
      { name: 'n = 4 (grueso)', values: { nVeins: 4, hOverR0: 2.95, sfTilde: 1.28 } },
      { name: 'n = 5 (Óptimo)', values: { nVeins: 5, hOverR0: 2.1, sfTilde: 1.28 } },
      { name: 'n = 6 (fino)', values: { nVeins: 6, hOverR0: 1.35, sfTilde: 1.28 } },
    ],
    animate: (state, t) => {
      // Respiración suave de crecimiento de la campana Brugmansia
      const wave = 0.5 - 0.5 * Math.cos(t * 0.55);
      state.sfTilde = 0.85 + 0.52 * wave;
      return 'sfTilde';
    },
    build: (group, state) => {
      const res = benamar2012.generateBrugmansiaCorolla(state);
      const bellMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.44,
        metalness: 0.05,
        side: THREE.DoubleSide,
      });
      group.add(new THREE.Mesh(toBufferGeometry(res.mesh), bellMat));

      // Nervaduras cilíndricas rígidas que regularizan la singularidad de cresta (Fig. 4c)
      const veinRadius = 0.02 + 0.012 * Math.min(2, state.YV / 3.0);
      const veinMat = new THREE.MeshStandardMaterial({
        color: 0x9aa94f,
        roughness: 0.55,
        metalness: 0.04,
      });
      res.veins.forEach((pts) => {
        if (pts.length < 3) return;
        const vectors = pts.map(([x, y, z]) => new THREE.Vector3(x, y, z));
        const curve = new THREE.CatmullRomCurve3(vectors);
        const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 36, veinRadius, 8, false), veinMat);
        group.add(tube);
      });

      // Cáliz tubular superior + pedicelo colgante característico de Brugmansia
      const calyxMat = new THREE.MeshStandardMaterial({ color: 0x45753d, roughness: 0.68 });
      const calyx = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 0.62, 14), calyxMat);
      calyx.position.y = 1.62;
      group.add(calyx);

      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 0.55, 10), calyxMat);
      stem.position.y = 2.15;
      group.add(stem);

      const d = res.diagnostics;
      return {
        regime: d.isOptimal
          ? `Óptimo energético alcanzado (n = n* = ${d.optimalN})`
          : `Subóptimo (mínimo energético en n* = ${d.optimalN})`,
        telemetry: [
          { k: 'Nervaduras actuales n', v: `${d.nVeins}` },
          { k: 'Óptimo teórico n*', v: `${d.optimalN} (n ∈ {4,5,6})` },
          { k: 'Relación h̃ / r̃_0', v: d.hOverR0.toFixed(2) },
          { k: 'Energía E / (Y_S h)', v: d.normalizedEnergy.toFixed(4) },
        ],
      };
    },
  },

  huang_liu: {
    defaults: () => ({ ...huangLiu.PARAMS, showOrchidCluster: false }),
    cameraPos: [0.0, 0.45, 4.9],
    targetPos: [0.0, 0.0, 0.0],
    sliders: [
      { key: 'xi', label: 'Crecimiento parabólico ξ (≡ β)', min: 0.0, max: 0.22, step: 0.002, fmt: (v) => v.toFixed(3) },
      { key: 'eta', label: 'Relación espesor/ancho η = h/a', min: 0.04, max: 0.12, step: 0.005, fmt: (v) => v.toFixed(3) },
      { key: 'nExponent', label: 'Exponente marginal n', min: 2, max: 8, step: 1, fmt: (v) => `${v}` },
      { key: 'stiffMidvein', label: 'Nervadura central rígida (Huang 2018)', type: 'toggle' },
      { key: 'showOrchidCluster', label: 'Vista completa (Orquídea de 5 pétalos)', type: 'toggle' },
    ],
    presets: [
      { name: 'Plana (ξ < ξ*)', values: { xi: 0.015, eta: 0.08, nExponent: 2, stiffMidvein: false } },
      { name: 'Torsión pura', values: { xi: 0.033, eta: 0.08, nExponent: 2, stiffMidvein: false } },
      { name: 'Hélice 3D', values: { xi: 0.12, eta: 0.08, nExponent: 2, stiffMidvein: false } },
      { name: 'Ondas (n=8)', values: { xi: 0.14, eta: 0.08, nExponent: 8, stiffMidvein: false } },
    ],
    animate: (state, t) => {
      // Barrido continuo atravesando ξ* = 5η² y la bifurcación secundaria helicoidal
      const wave = 0.5 - 0.5 * Math.cos(t * 0.52);
      state.xi = 0.004 + 0.165 * wave;
      return 'xi';
    },
    build: (group, state) => {
      const res = huangLiu.generateMorphoRibbon(state, { petalTaper: true });
      const ribbonMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.36,
        metalness: 0.08,
        side: THREE.DoubleSide,
      });

      if (state.showOrchidCluster) {
        // Ramo de 5 pétalos morfoelásticos de orquídea dispuestos radialmente
        const baseGeom = toBufferGeometry(res.mesh);
        for (let k = 0; k < 5; k++) {
          const holder = new THREE.Group();
          const ang = (k * Math.PI * 2) / 5;
          const petalMesh = new THREE.Mesh(baseGeom, ribbonMat);
          petalMesh.scale.setScalar(0.55);
          petalMesh.position.y = 1.15;
          holder.add(petalMesh);
          holder.rotation.z = 0.92;
          holder.rotation.y = ang;
          group.add(holder);
        }
        // Labelo central dorado-magenta de orquídea
        const labellum = new THREE.Mesh(
          new THREE.SphereGeometry(0.24, 16, 14),
          new THREE.MeshStandardMaterial({ color: 0xe6a139, emissive: 0x3a1805, roughness: 0.4 })
        );
        labellum.scale.set(1.2, 0.75, 1.0);
        group.add(labellum);
      } else {
        // Cinta morfoelástica principal + línea central r(X3) (eje de torsión vs. hélice)
        const ribbonMesh = new THREE.Mesh(toBufferGeometry(res.mesh), ribbonMat);
        group.add(ribbonMesh);

        const linePts = res.centerline.map(([x, y, z]) => new THREE.Vector3(x, y, z));
        const lineGeom = new THREE.BufferGeometry().setFromPoints(linePts);
        const lineMat = new THREE.LineBasicMaterial({
          color: 0xf7df9a,
          transparent: true,
          opacity: 0.85,
        });
        group.add(new THREE.Line(lineGeom, lineMat));
      }

      const d = res.diagnostics;
      return {
        regime: d.regime,
        telemetry: [
          { k: 'Umbral primario ξ* = 5η²', v: d.xiStar.toFixed(4) },
          { k: 'Umbral helicoidal ξ**', v: d.xiHelix.toFixed(4) },
          { k: 'Curvaturas (K_2, K_3)', v: `(${d.K2.toFixed(2)}, ${d.K3.toFixed(2)})` },
          { k: 'Tasa torsión α (Huang)', v: `${d.alphaHuang.toFixed(2)} /u` },
        ],
      };
    },
  },

  kitazawa2015: {
    defaults: () => ({ ...kitazawa2015.PARAMS, playProgress: 1.0 }),
    cameraPos: [0.0, 3.85, 2.55],
    targetPos: [0.0, 0.0, 0.0],
    sliders: [
      { key: 'alpha', label: 'Decaimiento temporal α', min: 0.0, max: 3.0, step: 0.1, fmt: (v) => v.toFixed(1) },
      { key: 'R0', label: 'Radio del meristemo R_0', min: 10.0, max: 34.0, step: 1.0, fmt: (v) => v.toFixed(0) },
      { key: 'lambdaIni', label: 'Alcance inhibición λ_ini', min: 5.0, max: 20.0, step: 0.5, fmt: (v) => v.toFixed(1) },
      { key: 'lambdaG', label: 'Alcance repulsión λ_g', min: 5.0, max: 20.0, step: 0.5, fmt: (v) => v.toFixed(1) },
    ],
    presets: [
      { name: 'Tetrámera (α = 0)', values: { alpha: 0.0, R0: 20.0, lambdaIni: 10.0, lambdaG: 10.0 } },
      { name: 'Pentámera (α = 2)', values: { alpha: 2.0, R0: 20.0, lambdaIni: 10.0, lambdaG: 10.0 } },
      { name: 'Meristemo pequeño', values: { alpha: 0.0, R0: 11.0, lambdaIni: 10.0, lambdaG: 10.0 } },
    ],
    animate: (state, t) => {
      // Bucle de iniciación secuencial 1 -> 10 primordios con breve pausa en la flor madura
      const cycle = (t * 0.16) % 1.25;
      state.playProgress = Math.min(1.0, cycle);
      return null;
    },
    build: (group, state, cache) => {
      // Cachear la simulación completa para no recomputarla en cada fotograma de la animación
      const simKey = `${state.R0}_${state.Vtau}_${state.lambdaIni}_${state.lambdaG}_${state.alpha}`;
      if (!cache.sim || cache.simKey !== simKey) {
        cache.sim = kitazawa2015.simulatePhyllotaxis(state);
        cache.simKey = simKey;
      }
      if (!cache.petalGeom) {
        cache.petalGeom = toBufferGeometry(kitazawa2015.buildFloralOrganMesh());
      }

      const sim = cache.sim;
      const frameIdx = Math.min(
        sim.frames.length - 1,
        Math.max(0, Math.floor(state.playProgress * (sim.frames.length - 1)))
      );
      const frame = sim.frames[frameIdx];

      const worldScale = 0.042;
      const rMeristem = state.R0 * worldScale;

      // 1. Cúpula del meristemo floral (FM)
      const meristemMat = new THREE.MeshStandardMaterial({
        color: 0x3b8c52,
        emissive: 0x0e2a16,
        roughness: 0.55,
      });
      const meristem = new THREE.Mesh(
        new THREE.SphereGeometry(rMeristem, 32, 18, 0, Math.PI * 2, 0, Math.PI * 0.55),
        meristemMat
      );
      meristem.scale.set(1, 0.42, 1);
      group.add(meristem);

      // Disco base sutil para referencia radial
      const baseRing = new THREE.Mesh(
        new THREE.RingGeometry(rMeristem * 0.98, rMeristem * 1.03, 64),
        new THREE.MeshBasicMaterial({ color: 0x8ef5a8, side: THREE.DoubleSide, transparent: true, opacity: 0.75 })
      );
      baseRing.rotation.x = -Math.PI / 2;
      baseRing.position.y = 0.01;
      group.add(baseRing);

      // 2. Anillo 3D del potencial de inhibición U_ini(theta) sobre el borde r = R0
      if (frame.uIniRing && frame.primordia.length > 0) {
        const ringVals = frame.uIniRing.vals;
        const maxV = Math.max(0.05, frame.uIniRing.maxV);
        const pts = [];
        for (let m = 0; m <= ringVals.length; m++) {
          const idx = m % ringVals.length;
          const th = (idx * Math.PI * 2) / ringVals.length;
          const h = 0.05 + 0.34 * (ringVals[idx] / maxV);
          pts.push(new THREE.Vector3(rMeristem * Math.cos(th), h, rMeristem * Math.sin(th)));
        }
        const uLine = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(pts),
          new THREE.LineBasicMaterial({ color: 0xf7d277, transparent: true, opacity: 0.85 })
        );
        group.add(uLine);
      }

      // 3. Primordios y pétalos emergentes (1er verticilo en rosa-carmín Silene, 2º verticilo en marfil-dorado)
      const merosity = sim.diagnostics.merosity;
      frame.primordia.forEach((pr) => {
        const isFirstWhorl = pr.id <= merosity;
        const isArrested = pr.id === sim.diagnostics.arrestedId;
        const rWorld = pr.r * worldScale;
        const x = rWorld * Math.cos(pr.theta);
        const z = rWorld * Math.sin(pr.theta);

        // Yema/primordio en el borde o desplazado
        const budColor = isArrested ? 0xffc857 : (isFirstWhorl ? 0xf26d8d : 0xf7d8c4);
        const budRadius = 0.09 + 0.03 * Math.min(1, pr.age);
        const bud = new THREE.Mesh(
          new THREE.SphereGeometry(budRadius, 14, 12),
          new THREE.MeshStandardMaterial({
            color: budColor,
            emissive: isArrested ? 0x553600 : 0x2b0a15,
            roughness: 0.38,
          })
        );
        bud.position.set(x, 0.06, z);
        group.add(bud);

        // Pétalo desplegándose conforme el primordio madura fuera de R0
        const growth = Math.min(1.0, Math.max(0.0, (pr.r - state.R0) / (state.Vtau * 2.2) + pr.age * 0.12));
        if (growth > 0.08) {
          const petalMat = new THREE.MeshStandardMaterial({
            color: isFirstWhorl ? 0xf27999 : 0xfce7d4,
            emissive: isFirstWhorl ? 0x2d0815 : 0x1e130b,
            roughness: 0.42,
            side: THREE.DoubleSide,
          });
          const petal = new THREE.Mesh(cache.petalGeom.clone(), petalMat);
          const pScale = (isFirstWhorl ? 0.92 : 0.62) * Math.min(1.0, growth);
          petal.scale.set(pScale, pScale, pScale);
          petal.position.set(x, 0.04 + (isFirstWhorl ? 0.0 : 0.08), z);
          petal.rotation.y = -pr.theta;
          group.add(petal);
        }
      });

      const d = sim.diagnostics;
      return {
        regime: `${d.whorlLabel} · Primordios: ${frame.count}/${state.maxPrimordia}`,
        telemetry: [
          { k: 'Merosidad detectada', v: d.whorlLabel },
          { k: 'Control R_0 / (V·τ)', v: d.R0OverVtau.toFixed(2) },
          { k: 'Primordio arrestado', v: d.arrestedId ? `#${d.arrestedId}` : 'Ninguno' },
          { k: 'Ángulo Δθ_{2,3}', v: `${d.dTheta23.toFixed(1)}°` },
        ],
      };
    },
  },

  lugo2023: {
    defaults: () => ({ ...lugo2023.PARAMS }),
    cameraPos: [0.0, 2.35, 3.15],
    targetPos: [0.0, 0.1, 0.0],
    sliders: [
      { key: 'compressiveStrain', label: 'Deformación compresiva ε', min: 0.0, max: 0.34, step: 0.005, fmt: (v) => v.toFixed(3) },
      { key: 'R', label: 'Razón de rigidez R = E_f / E_s', min: 2.0, max: 50.0, step: 1.0, fmt: (v) => v.toFixed(0) },
      { key: 'hNm', label: 'Espesor cuticular h (nm)', min: 65, max: 185, step: 2, fmt: (v) => `${v} nm` },
      { key: 'turgorCurvature', label: 'Curvatura de turgencia celular', min: 0.0, max: 0.7, step: 0.02, fmt: (v) => v.toFixed(2) },
    ],
    presets: [
      { name: 'Pre-pandeo (liso)', values: { compressiveStrain: 0.03, R: 20, hNm: 112, turgorCurvature: 0.32 } },
      { name: 'H. trionum (maduro)', values: { compressiveStrain: 0.22, R: 20, hNm: 112, turgorCurvature: 0.32 } },
      { name: 'Alta rigidez (R=45)', values: { compressiveStrain: 0.25, R: 45, hNm: 96, turgorCurvature: 0.18 } },
    ],
    animate: (state, t) => {
      // Oscila suavemente desde pre-pandeo hacia iridiscencia plena
      const wave = 0.5 - 0.5 * Math.cos(t * 0.55);
      state.compressiveStrain = 0.025 + 0.26 * wave;
      return 'compressiveStrain';
    },
    build: (group, state) => {
      const res = lugo2023.generateHibiscusFlower(state);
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
          uLightDir: { value: new THREE.Vector3(0.55, 0.82, 0.55).normalize() },
        },
      });

      const sharedGeom = toBufferGeometry(res.petals[0].mesh);
      res.petals.forEach((pt) => {
        const mesh = new THREE.Mesh(sharedGeom, shaderMat);
        mesh.rotation.y = pt.azimuth;
        mesh.position.y = pt.yOffset;
        group.add(mesh);
      });

      // Columna estaminal central típica del género Hibiscus (carmesí + anteras doradas)
      const colMat = new THREE.MeshStandardMaterial({ color: 0x7a1230, roughness: 0.45 });
      const column = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.085, 0.72, 14), colMat);
      column.position.y = 0.34;
      group.add(column);

      const pollenMat = new THREE.MeshStandardMaterial({
        color: 0xf7c53b,
        emissive: 0x3b2500,
        roughness: 0.45,
      });
      for (let i = 0; i < 24; i++) {
        const a = i * 2.39996;
        const h = 0.26 + (i / 24) * 0.38;
        const r = 0.095 + 0.03 * Math.sin(i);
        const anther = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), pollenMat);
        anther.position.set(Math.cos(a) * r, h, Math.sin(a) * r);
        group.add(anther);
      }
      // 5 estigmas aterciopelados en la punta
      const stigmaMat = new THREE.MeshStandardMaterial({ color: 0x4b0820, roughness: 0.7 });
      for (let k = 0; k < 5; k++) {
        const a = (k * Math.PI * 2) / 5;
        const st = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 10), stigmaMat);
        st.position.set(Math.cos(a) * 0.07, 0.72, Math.sin(a) * 0.07);
        group.add(st);
      }

      const d = res.diagnostics;
      return {
        regime: d.regime,
        telemetry: [
          { k: 'Longitud de onda λ_c', v: `${d.lambdaCNm.toFixed(0)} nm` },
          { k: 'Umbral pandeo ε_c (ef.)', v: d.epsCEff.toFixed(3) },
          { k: 'Amplitud de estría A', v: `${d.amplitudeNm.toFixed(0)} nm` },
          { k: 'Dispersión turgencia ±σ', v: `±${d.stdLambdaNm.toFixed(0)} nm` },
        ],
      };
    },
  },
};

/**
 * Controlador principal del Modal de Cartas + Escena 3D de la Flor.
 */
export class CardModalController {
  constructor(cardsData, { onOpenChange, onVisited } = {}) {
    this.cards = cardsData;
    this.onOpenChange = onOpenChange || (() => {});
    this.onVisited = onVisited || (() => {});

    this.currentIndex = -1;
    this.isOpen = false;
    this.isAnimating = true;
    this.animClock = 0;
    this.lastFrameTime = 0;
    this.rafId = null;
    this.paramState = {};
    this.sliderRefs = {};
    this.moduleCache = {};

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
    this.speciesEl = document.getElementById('modal-species');
    this.phenomenonEl = document.getElementById('modal-phenomenon');
    this.citationEl = document.getElementById('modal-citation');
    this.equationsEl = document.getElementById('modal-equations');
    this.telemetryEl = document.getElementById('modal-telemetry');
    this.regimeEl = document.getElementById('regime-pill');
    this.slidersEl = document.getElementById('sliders-grid');
    this.presetsEl = document.getElementById('preset-pills');

    this.btnPrev = document.getElementById('btn-prev-card');
    this.btnNext = document.getElementById('btn-next-card');
    this.btnClose = document.getElementById('btn-close-modal');
    this.btnAnim = document.getElementById('btn-anim-morpho');
    this.animIcon = document.getElementById('anim-icon');
    this.animLabel = document.getElementById('anim-label');
    this.btnReset = document.getElementById('btn-reset-params');

    this.canvas = document.getElementById('flower-canvas');
    this.stageEl = this.canvas.parentElement;
  }

  _initFlowerScene() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: true,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.minDistance = 1.4;
    this.controls.maxDistance = 11.0;

    // Iluminación botánica de estudio (cálida + relleno frío + contraluz dorado)
    const hemi = new THREE.HemisphereLight(0xfff4e0, 0x1b2b48, 0.85);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff5e4, 1.85);
    keyLight.position.set(3.5, 5.2, 3.8);
    this.scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0x9fc2ff, 0.75);
    fillLight.position.set(-4.0, 2.2, -2.5);
    this.scene.add(fillLight);

    const rimLight = new THREE.PointLight(0xf6c978, 1.4, 14);
    rimLight.position.set(0.0, 2.5, -3.5);
    this.scene.add(rimLight);

    // Contenedor de la flor actual
    this.flowerGroup = new THREE.Group();
    this.scene.add(this.flowerGroup);

    // Sutil pedestal de polvo de estrellas navideño
    const dustCount = 90;
    const dustPos = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      const r = 1.6 + Math.random() * 2.2;
      const a = Math.random() * Math.PI * 2;
      dustPos[i * 3] = Math.cos(a) * r;
      dustPos[i * 3 + 1] = (Math.random() - 0.5) * 3.6;
      dustPos[i * 3 + 2] = Math.sin(a) * r;
    }
    const dustGeom = new THREE.BufferGeometry();
    dustGeom.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    this.dustPoints = new THREE.Points(
      dustGeom,
      new THREE.PointsMaterial({
        color: 0xf4d58d,
        size: 0.045,
        transparent: true,
        opacity: 0.45,
      })
    );
    this.scene.add(this.dustPoints);

    // Observar redimensionamiento del visor de la flor
    this.resizeObserver = new ResizeObserver(() => this._resizeFlowerViewport());
    this.resizeObserver.observe(this.stageEl);
  }

  _bindEvents() {
    this.backdrop.addEventListener('click', () => this.close());
    this.btnClose.addEventListener('click', () => this.close());
    this.btnPrev.addEventListener('click', () => this.step(-1));
    this.btnNext.addEventListener('click', () => this.step(1));

    this.btnAnim.addEventListener('click', () => {
      this.isAnimating = !this.isAnimating;
      this._syncAnimButton();
    });

    this.btnReset.addEventListener('click', () => {
      const card = this.cards[this.currentIndex];
      if (!card) return;
      const spec = MODULE_SPECS[card.module];
      this.paramState = spec.defaults();
      this._syncSlidersFromState();
      this._rebuildFlower();
    });

    window.addEventListener('keydown', (e) => {
      if (!this.isOpen) return;
      if (e.key === 'Escape') this.close();
      else if (e.key === 'ArrowLeft') this.step(-1);
      else if (e.key === 'ArrowRight') this.step(1);
    });
  }

  _syncAnimButton() {
    this.btnAnim.classList.toggle('active', this.isAnimating);
    this.animIcon.textContent = this.isAnimating ? '⏸' : '▶';
    this.animLabel.textContent = this.isAnimating ? 'Animando' : 'Animar';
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
    const spec = MODULE_SPECS[card.module];

    this.isOpen = true;
    this.isAnimating = true;
    this.animClock = 0;
    this.moduleCache = {};
    this.paramState = spec.defaults();

    // Poblar cabecera y carta navideña
    this.modal.style.setProperty('--accent', card.accentColor);
    this.sealEl.textContent = card.roman;
    this.sealEl.style.background = `radial-gradient(circle at 35% 30%, ${card.accentColor}, ${card.sealColor})`;
    this.kickerEl.textContent = `Carta ${card.roman} de VI · Morfoelasticidad`;
    this.titleEl.textContent = card.title;

    this.greetingEl.textContent = card.letterGreeting;
    this.bodyEl.innerHTML = card.letterBody.map((p) => `<p>${p}</p>`).join('');
    this.closingEl.textContent = card.letterClosing;

    this.speciesEl.textContent = card.species;
    this.phenomenonEl.textContent = card.phenomenon;
    this.citationEl.textContent = card.citation;

    // Renderizar ecuaciones con KaTeX (o fallback limpio si KaTeX aún carga)
    this.equationsEl.innerHTML = '';
    card.equations.forEach((eq) => {
      const row = document.createElement('div');
      row.className = 'eq-row';
      const lbl = document.createElement('span');
      lbl.className = 'eq-label';
      lbl.textContent = eq.label;
      const mathEl = document.createElement('div');
      mathEl.className = 'eq-math';
      if (window.katex) {
        try {
          window.katex.render(eq.latex, mathEl, { throwOnError: false, displayMode: false });
        } catch {
          mathEl.textContent = eq.latex;
        }
      } else {
        mathEl.textContent = eq.latex;
      }
      row.append(lbl, mathEl);
      this.equationsEl.appendChild(row);
    });

    // Construir sliders y presets
    this._buildControls(spec);
    this._syncAnimButton();

    // Posicionar cámara de la flor
    this.camera.position.set(...spec.cameraPos);
    this.controls.target.set(...spec.targetPos);
    this.controls.update();

    // Mostrar modal y dimensionar visor
    this.modal.classList.remove('hidden');
    this._resizeFlowerViewport();
    this._rebuildFlower();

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

  _buildControls(spec) {
    this.slidersEl.innerHTML = '';
    this.presetsEl.innerHTML = '';
    this.sliderRefs = {};

    // Botones de presets rápidos
    (spec.presets || []).forEach((preset) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'preset-pill';
      btn.textContent = preset.name;
      btn.addEventListener('click', () => {
        this.isAnimating = false;
        this._syncAnimButton();
        Object.assign(this.paramState, preset.values);
        this._syncSlidersFromState();
        this._rebuildFlower();
      });
      this.presetsEl.appendChild(btn);
    });

    // Controles deslizantes y toggles
    spec.sliders.forEach((ctrl) => {
      if (ctrl.type === 'toggle') {
        const label = document.createElement('label');
        label.className = 'toggle-control';
        const span = document.createElement('span');
        span.textContent = ctrl.label;
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.checked = Boolean(this.paramState[ctrl.key]);
        input.addEventListener('change', () => {
          this.paramState[ctrl.key] = input.checked;
          this._rebuildFlower();
        });
        label.append(span, input);
        this.slidersEl.appendChild(label);
        this.sliderRefs[ctrl.key] = { input, type: 'toggle' };
        return;
      }

      const wrap = document.createElement('div');
      wrap.className = 'slider-control';

      const topRow = document.createElement('div');
      topRow.className = 'slider-label-row';

      const lbl = document.createElement('label');
      lbl.textContent = ctrl.label;
      const valSpan = document.createElement('span');
      valSpan.className = 'slider-value';
      valSpan.textContent = ctrl.fmt(this.paramState[ctrl.key]);

      topRow.append(lbl, valSpan);

      const input = document.createElement('input');
      input.type = 'range';
      input.min = ctrl.min;
      input.max = ctrl.max;
      input.step = ctrl.step;
      input.value = this.paramState[ctrl.key];

      input.addEventListener('input', () => {
        // Al mover manualmente un parámetro, pausar animación automática para inspeccionar
        this.isAnimating = false;
        this._syncAnimButton();
        const num = parseFloat(input.value);
        this.paramState[ctrl.key] = num;
        valSpan.textContent = ctrl.fmt(num);
        this._rebuildFlower();
      });

      wrap.append(topRow, input);
      this.slidersEl.appendChild(wrap);
      this.sliderRefs[ctrl.key] = { input, valSpan, fmt: ctrl.fmt, type: 'range' };
    });
  }

  _syncSlidersFromState(onlyKey = null) {
    Object.entries(this.sliderRefs).forEach(([key, ref]) => {
      if (onlyKey && key !== onlyKey) return;
      if (ref.type === 'toggle') {
        ref.input.checked = Boolean(this.paramState[key]);
      } else {
        ref.input.value = this.paramState[key];
        ref.valSpan.textContent = ref.fmt(this.paramState[key]);
      }
    });
  }

  _rebuildFlower() {
    const card = this.cards[this.currentIndex];
    if (!card) return;
    const spec = MODULE_SPECS[card.module];

    // Limpiar malla previa sin fugas de memoria WebGL
    disposeObject3D(this.flowerGroup);
    this.flowerGroup.clear();

    const result = spec.build(this.flowerGroup, this.paramState, this.moduleCache);
    if (result) {
      this.regimeEl.textContent = result.regime;
      this.telemetryEl.innerHTML = result.telemetry
        .map(
          (item) => `
          <div class="telemetry-box">
            <span class="t-key">${item.k}</span>
            <span class="t-val">${item.v}</span>
          </div>`
        )
        .join('');
    }
  }

  _loop(now) {
    if (!this.isOpen) {
      this.rafId = null;
      return;
    }
    this.rafId = requestAnimationFrame((t) => this._loop(t));

    const dt = Math.min(0.05, (now - this.lastFrameTime) / 1000);
    this.lastFrameTime = now;

    if (this.isAnimating) {
      this.animClock += dt;
      const card = this.cards[this.currentIndex];
      const spec = MODULE_SPECS[card.module];
      if (spec.animate) {
        const changedKey = spec.animate(this.paramState, this.animClock);
        if (changedKey) this._syncSlidersFromState(changedKey);
        this._rebuildFlower();
      }
      this.flowerGroup.rotation.y += dt * 0.28;
    } else {
      this.flowerGroup.rotation.y += dt * 0.08;
    }

    this.dustPoints.rotation.y -= dt * 0.05;
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }
}
