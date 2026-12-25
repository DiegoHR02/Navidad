/**
 * ============================================================================
 * main.js — Escena 3D del Árbol de Navidad, Luces, Adornos y 6 Cartas
 * ============================================================================
 * Renderiza el árbol de Navidad interactivo con Three.js (ES Modules vía CDN),
 * nieve cayendo, luces parpadeantes en espiral, estrella luminosa y 6 cartas
 * navideñas clickeables que abren los modelos de morfoelasticidad.
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CardModalController } from './cards.js';

/**
 * Crea una textura circular suave (radial glow / copo de nieve) en un canvas 2D.
 */
function createGlowTexture(innerColor = 'rgba(255,255,255,1)', outerColor = 'rgba(255,255,255,0)') {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0.0, innerColor);
  grad.addColorStop(0.35, innerColor.replace('1)', '0.65)'));
  grad.addColorStop(1.0, outerColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Genera la textura frontal artesanal de cada Carta Navideña 3D
 * (pergamino crema, marco dorado, solapa de sobre y sello de lacre con número romano).
 */
function createCardFrontTexture(card) {
  const w = 256;
  const h = 180;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Fondo pergamino cálido
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#fff9ec');
  bg.addColorStop(1, '#ecd9b5');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Marco doble dorado
  ctx.strokeStyle = '#c89b44';
  ctx.lineWidth = 5;
  ctx.strokeRect(8, 8, w - 16, h - 16);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(16, 16, w - 32, h - 32);

  // Líneas de solapa de sobre navideño
  ctx.strokeStyle = 'rgba(164, 120, 52, 0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(16, 16);
  ctx.lineTo(w / 2, h * 0.56);
  ctx.lineTo(w - 16, 16);
  ctx.stroke();

  // Sello de lacre en el centro
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.arc(w / 2, h * 0.56, 26, 0, Math.PI * 2);
  ctx.fillStyle = card.sealColor || '#b5343c';
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = 'rgba(255, 240, 210, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(w / 2, h * 0.56, 21, 0, Math.PI * 2);
  ctx.stroke();

  // Número romano sobre el sello
  ctx.fillStyle = '#fff9ee';
  ctx.font = 'bold 24px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(card.roman, w / 2, h * 0.57);

  // Nombre corto de la flor abajo
  ctx.fillStyle = '#5c3c1e';
  ctx.font = 'italic 600 18px Georgia, serif';
  ctx.fillText(card.shortName, w / 2, h - 30);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Construye una capa de follaje de pino esculpida con ondulaciones orgánicas en las ramas.
 */
function createPineTierGeometry(radius, height, radialSegs = 36, heightSegs = 8) {
  const geom = new THREE.ConeGeometry(radius, height, radialSegs, heightSegs, false);
  const pos = geom.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const r = Math.hypot(x, z);
    const angle = Math.atan2(z, x);
    const hNorm = (y + height / 2) / height; // 0 en base, 1 en punta

    // Esculpir ramas colgantes onduladas en el borde inferior
    if (r > 0.01) {
      const boughWave = 1 + 0.11 * Math.sin(angle * 9 + height * 4) * (1 - hNorm * 0.65);
      const fineNeedle = 1 + 0.035 * Math.cos(angle * 23 - hNorm * 6);
      const factor = boughWave * fineNeedle;
      x *= factor;
      z *= factor;
      y -= 0.085 * (1 - hNorm) * Math.max(0, Math.sin(angle * 9 + height * 4));
      pos.setXYZ(i, x, y, z);
    }

    // Gradiente cromático de pino invernal: verde abeto profundo en interior -> toques escarchados en puntas
    const frost = Math.pow(1 - hNorm, 2.2) * (0.4 + 0.6 * Math.max(0, Math.sin(angle * 9 + height * 4)));
    colors[i * 3] = 0.05 + 0.14 * frost;
    colors[i * 3 + 1] = 0.21 + 0.16 * (1 - hNorm * 0.35) + 0.12 * frost;
    colors[i * 3 + 2] = 0.12 + 0.18 * frost;
  }

  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geom.computeVertexNormals();
  return geom;
}

/**
 * Construye la estrella dorada de 5 puntas en la cima del árbol.
 */
function createStarTopperMesh(glowTex) {
  const group = new THREE.Group();

  const starShape = new THREE.Shape();
  const outerR = 0.44;
  const innerR = 0.19;
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i * Math.PI) / 5 + Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) starShape.moveTo(x, y);
    else starShape.lineTo(x, y);
  }
  starShape.closePath();

  const extrudeGeom = new THREE.ExtrudeGeometry(starShape, {
    depth: 0.1,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  extrudeGeom.center();

  const starMat = new THREE.MeshStandardMaterial({
    color: 0xffdf7a,
    emissive: 0xffb338,
    emissiveIntensity: 1.4,
    roughness: 0.2,
    metalness: 0.85,
  });

  const starMesh = new THREE.Mesh(extrudeGeom, starMat);
  group.add(starMesh);

  // Halo luminoso suave
  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xffd570,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  halo.scale.set(2.1, 2.1, 1);
  group.add(halo);

  // Luz puntual cálida desde la estrella
  const starLight = new THREE.PointLight(0xffcf6e, 2.8, 12, 1.5);
  group.add(starLight);

  group.position.set(0, 6.28, 0);
  return { group, halo, starLight };
}

/**
 * Inicializa la aplicación completa.
 */
async function init() {
  const res = await fetch('assets/data/cards.json');
  if (!res.ok) {
    throw new Error(`No se pudo cargar assets/data/cards.json (${res.status})`);
  }
  const cardsData = await res.json();

  const canvas = document.getElementById('tree-canvas');
  const tooltip = document.getElementById('card-tooltip');
  const tooltipRoman = document.getElementById('tooltip-roman');
  const tooltipTitle = document.getElementById('tooltip-title');
  const tooltipSpecies = document.getElementById('tooltip-species');
  const dockEl = document.getElementById('card-dock');
  const floatingHint = document.getElementById('floating-hint');

  const btnSnow = document.getElementById('btn-toggle-snow');
  const btnRotate = document.getElementById('btn-toggle-rotate');
  const btnResetCam = document.getElementById('btn-reset-camera');

  // --- Configurar Renderer, Escena y Cámara ---
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x06101f, 0.036);

  const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 120);
  const DEFAULT_CAM_POS = new THREE.Vector3(0.0, 3.65, 10.6);
  const DEFAULT_TARGET = new THREE.Vector3(0.0, 2.75, 0.0);
  camera.position.copy(DEFAULT_CAM_POS);

  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(DEFAULT_TARGET);
  controls.enableDamping = true;
  controls.dampingFactor = 0.055;
  controls.minDistance = 5.0;
  controls.maxDistance = 18.5;
  controls.minPolarAngle = 0.25;
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.autoRotate = true;
  controls.autoRotateSpeed = 0.55;

  // --- Iluminación nocturna cálida y festiva ---
  const ambient = new THREE.HemisphereLight(0x8bb6f0, 0x162238, 0.72);
  scene.add(ambient);

  const moonLight = new THREE.DirectionalLight(0xcde2ff, 1.05);
  moonLight.position.set(-7, 11, 6);
  moonLight.castShadow = true;
  moonLight.shadow.mapSize.set(1024, 1024);
  moonLight.shadow.camera.near = 1;
  moonLight.shadow.camera.far = 30;
  scene.add(moonLight);

  const warmFill = new THREE.PointLight(0xffbe6b, 2.4, 16, 1.4);
  warmFill.position.set(3.5, 3.0, 4.8);
  scene.add(warmFill);

  const warmBack = new THREE.PointLight(0xf2a855, 1.5, 14, 1.5);
  warmBack.position.set(-3.5, 2.5, -4.5);
  scene.add(warmBack);

  const glowTex = createGlowTexture('rgba(255, 248, 225, 1)', 'rgba(255, 240, 200, 0)');
  const snowTex = createGlowTexture('rgba(255, 255, 255, 1)', 'rgba(220, 238, 255, 0)');

  // --- Suelo nevado ---
  const snowGround = new THREE.Mesh(
    new THREE.CircleGeometry(28, 64),
    new THREE.MeshStandardMaterial({
      color: 0xdbe8f8,
      roughness: 0.88,
      metalness: 0.04,
    })
  );
  snowGround.rotation.x = -Math.PI / 2;
  snowGround.receiveShadow = true;
  scene.add(snowGround);

  // Pequeño montículo de nieve bajo el árbol
  const snowMound = new THREE.Mesh(
    new THREE.SphereGeometry(3.4, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.35),
    new THREE.MeshStandardMaterial({ color: 0xe6f0fb, roughness: 0.85 })
  );
  snowMound.scale.set(1, 0.16, 1);
  snowMound.position.y = -0.18;
  snowMound.receiveShadow = true;
  scene.add(snowMound);

  // --- Grupo principal del Árbol de Navidad ---
  const treeGroup = new THREE.Group();
  scene.add(treeGroup);

  // Tronco
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.42, 1.3, 14),
    new THREE.MeshStandardMaterial({ color: 0x4a2e1b, roughness: 0.92 })
  );
  trunk.position.y = 0.55;
  trunk.castShadow = true;
  treeGroup.add(trunk);

  // 7 niveles de follaje esculpido
  const pineMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.78,
    metalness: 0.04,
  });

  const tiers = [
    { y: 1.55, r: 2.55, h: 1.65 },
    { y: 2.35, r: 2.22, h: 1.55 },
    { y: 3.10, r: 1.88, h: 1.45 },
    { y: 3.80, r: 1.54, h: 1.35 },
    { y: 4.45, r: 1.20, h: 1.22 },
    { y: 5.05, r: 0.88, h: 1.08 },
    { y: 5.58, r: 0.54, h: 0.92 },
  ];

  tiers.forEach((t, idx) => {
    const geom = createPineTierGeometry(t.r, t.h, 38, 8);
    const tierMesh = new THREE.Mesh(geom, pineMat);
    tierMesh.position.y = t.y;
    tierMesh.rotation.y = idx * 0.7;
    tierMesh.castShadow = true;
    tierMesh.receiveShadow = true;
    treeGroup.add(tierMesh);
  });

  // Estrella dorada en la cima
  const starTopper = createStarTopperMesh(glowTex);
  treeGroup.add(starTopper.group);

  // --- Guirnalda dorada y luces navideñas en espiral ---
  const treeRadiusAtY = (y) => {
    const t = Math.max(0, Math.min(1, (y - 0.85) / 5.1));
    return 2.45 * (1 - t * 0.88) + 0.14;
  };

  // Guirnalda fina brillante
  const garlandPts = [];
  const garlandTurns = 5.5;
  for (let i = 0; i <= 180; i++) {
    const u = i / 180;
    const y = 1.05 + u * 4.75;
    const angle = u * Math.PI * 2 * garlandTurns;
    const r = treeRadiusAtY(y) * 0.98;
    garlandPts.push(new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r));
  }
  const garlandCurve = new THREE.CatmullRomCurve3(garlandPts);
  const garlandMesh = new THREE.Mesh(
    new THREE.TubeGeometry(garlandCurve, 180, 0.022, 6, false),
    new THREE.MeshStandardMaterial({
      color: 0xe8c166,
      emissive: 0x5c3e08,
      metalness: 0.9,
      roughness: 0.25,
    })
  );
  treeGroup.add(garlandMesh);

  // 96 luces navideñas parpadeantes
  const lightPalette = [0xffe08a, 0xffa756, 0xff6b7a, 0x8be4ff, 0xfff3c9];
  const fairyLights = [];
  const bulbGeom = new THREE.SphereGeometry(0.052, 10, 10);

  for (let i = 0; i < 96; i++) {
    const u = i / 95;
    const y = 1.0 + u * 4.85;
    const angle = u * Math.PI * 2 * 6.3 + 0.4;
    const r = treeRadiusAtY(y) * (0.97 + 0.05 * Math.sin(i * 1.9));
    const col = lightPalette[i % lightPalette.length];

    const mat = new THREE.MeshStandardMaterial({
      color: col,
      emissive: col,
      emissiveIntensity: 1.8,
      roughness: 0.2,
    });
    const bulb = new THREE.Mesh(bulbGeom, mat);
    bulb.position.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
    treeGroup.add(bulb);

    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: col,
        transparent: true,
        opacity: 0.48,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    halo.scale.set(0.36, 0.36, 1);
    bulb.add(halo);

    fairyLights.push({
      mat,
      halo,
      phase: Math.random() * Math.PI * 2,
      speed: 1.6 + Math.random() * 2.2,
    });
  }

  // --- Esferas / Adornos metálicos ---
  const baubleColors = [0xc92c3e, 0xe8ba5a, 0x2c6eb5, 0xd87c9b, 0xf2ece1, 0x2d8a61];
  const baubleGeom = new THREE.SphereGeometry(0.135, 18, 16);
  const capGeom = new THREE.CylinderGeometry(0.032, 0.038, 0.045, 8);
  const capMat = new THREE.MeshStandardMaterial({ color: 0xf0c97a, metalness: 0.9, roughness: 0.25 });

  for (let i = 0; i < 44; i++) {
    const u = (i + 0.5) / 44;
    const y = 1.12 + u * 4.45;
    const angle = i * 2.39996; // ángulo áureo para distribución armónica
    const r = treeRadiusAtY(y) * 0.94;

    const mat = new THREE.MeshStandardMaterial({
      color: baubleColors[i % baubleColors.length],
      metalness: 0.78,
      roughness: 0.16,
    });
    const sphere = new THREE.Mesh(baubleGeom, mat);
    sphere.scale.setScalar(0.85 + 0.32 * (1 - u));
    sphere.position.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
    sphere.castShadow = true;

    const cap = new THREE.Mesh(capGeom, capMat);
    cap.position.y = 0.14;
    sphere.add(cap);
    treeGroup.add(sphere);
  }

  // --- Regalos bajo el árbol ---
  const gifts = [
    { x: 1.25, z: 1.15, w: 0.72, h: 0.52, d: 0.65, rot: 0.35, box: 0xa82638, ribbon: 0xf2cb74 },
    { x: -1.35, z: 0.95, w: 0.64, h: 0.44, d: 0.64, rot: -0.45, box: 0x26547c, ribbon: 0xf5e5c0 },
    { x: 0.22, z: 1.62, w: 0.54, h: 0.38, d: 0.48, rot: 0.15, box: 0x2b6e4f, ribbon: 0xd94350 },
    { x: -0.55, z: -1.45, w: 0.78, h: 0.48, d: 0.60, rot: 0.65, box: 0x7c346e, ribbon: 0xf2cb74 },
    { x: 1.48, z: -0.82, w: 0.58, h: 0.46, d: 0.58, rot: -0.25, box: 0xc28a38, ribbon: 0x9e1f2d },
  ];

  gifts.forEach((g) => {
    const giftGroup = new THREE.Group();
    const boxMesh = new THREE.Mesh(
      new THREE.BoxGeometry(g.w, g.h, g.d),
      new THREE.MeshStandardMaterial({ color: g.box, roughness: 0.55, metalness: 0.12 })
    );
    boxMesh.castShadow = true;
    boxMesh.receiveShadow = true;
    giftGroup.add(boxMesh);

    const ribMat = new THREE.MeshStandardMaterial({ color: g.ribbon, roughness: 0.3, metalness: 0.55 });
    const rib1 = new THREE.Mesh(new THREE.BoxGeometry(g.w + 0.02, g.h + 0.02, 0.09), ribMat);
    const rib2 = new THREE.Mesh(new THREE.BoxGeometry(0.09, g.h + 0.02, g.d + 0.02), ribMat);
    giftGroup.add(rib1, rib2);

    giftGroup.position.set(g.x, g.h / 2 + 0.02, g.z);
    giftGroup.rotation.y = g.rot;
    treeGroup.add(giftGroup);
  });

  // --- 6 Cartas Navideñas 3D Interactivas colgando del árbol ---
  const interactiveCardMeshes = [];
  const cardHolders = [];

  cardsData.forEach((card, index) => {
    const holder = new THREE.Group();
    const { y, angle, radius } = card.treePosition;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    holder.position.set(x, y, z);

    // Orientar la carta mirando ligeramente hacia afuera del árbol
    holder.lookAt(x * 2.2, y, z * 2.2);

    // Cuerpo de la carta (sobre elegante con textura artesanal)
    const frontTex = createCardFrontTexture(card);
    const edgeMat = new THREE.MeshStandardMaterial({
      color: 0xd9b366,
      metalness: 0.72,
      roughness: 0.28,
    });
    const faceMat = new THREE.MeshStandardMaterial({
      map: frontTex,
      roughness: 0.42,
      metalness: 0.08,
      emissive: new THREE.Color(card.accentColor),
      emissiveIntensity: 0.14,
    });

    const cardMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.64, 0.45, 0.036),
      [edgeMat, edgeMat, edgeMat, edgeMat, faceMat, faceMat]
    );
    cardMesh.userData = { cardIndex: index, card };
    cardMesh.castShadow = true;
    holder.add(cardMesh);

    // Cordón dorado colgante hacia la rama
    const cord = new THREE.Mesh(
      new THREE.CylinderGeometry(0.008, 0.008, 0.34, 6),
      new THREE.MeshStandardMaterial({ color: 0xf0c97a, metalness: 0.85, roughness: 0.2 })
    );
    cord.position.y = 0.38;
    holder.add(cord);

    // Aura luminosa para que las 6 cartas destaquen mágicamente entre los adornos
    const aura = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: new THREE.Color(card.accentColor),
        transparent: true,
        opacity: 0.52,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    aura.scale.set(1.22, 1.0, 1);
    aura.position.z = -0.02;
    holder.add(aura);

    treeGroup.add(holder);
    interactiveCardMeshes.push(cardMesh);
    cardHolders.push({
      holder,
      cardMesh,
      faceMat,
      aura,
      baseY: y,
      baseScale: 1.0,
      phase: index * 1.15,
    });
  });

  // --- Estrellas del cielo nocturno ---
  const starCount = 420;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.random() * Math.PI * 0.46;
    const r = 36 + Math.random() * 24;
    starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = r * Math.cos(phi) + 2;
    starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  }
  const skyStarsGeom = new THREE.BufferGeometry();
  skyStarsGeom.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const skyStars = new THREE.Points(
    skyStarsGeom,
    new THREE.PointsMaterial({
      map: glowTex,
      color: 0xfff3d6,
      size: 0.52,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  scene.add(skyStars);

  // --- Nieve cayendo en 3D ---
  const snowCount = 900;
  const snowPositions = new Float32Array(snowCount * 3);
  const snowSpeeds = new Float32Array(snowCount);
  const snowPhases = new Float32Array(snowCount);
  for (let i = 0; i < snowCount; i++) {
    snowPositions[i * 3] = (Math.random() - 0.5) * 26;
    snowPositions[i * 3 + 1] = Math.random() * 14;
    snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 26;
    snowSpeeds[i] = 0.55 + Math.random() * 0.95;
    snowPhases[i] = Math.random() * Math.PI * 2;
  }
  const snowGeom = new THREE.BufferGeometry();
  snowGeom.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3));
  const snowParticles = new THREE.Points(
    snowGeom,
    new THREE.PointsMaterial({
      map: snowTex,
      color: 0xf4f9ff,
      size: 0.16,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  scene.add(snowParticles);

  // --- Controlador del Modal de Cartas + Dock inferior ---
  let modalOpen = false;
  let snowEnabled = true;
  let autoRotateEnabled = true;
  const dockButtons = new Map();

  const cardModal = new CardModalController(cardsData, {
    onOpenChange: (isOpen, activeId) => {
      modalOpen = isOpen;
      controls.autoRotate = !isOpen && autoRotateEnabled;
      dockButtons.forEach((btn, id) => {
        btn.classList.toggle('active', isOpen && id === activeId);
      });
      if (isOpen) {
        tooltip.classList.add('hidden');
        canvas.classList.remove('pointer-hover');
        floatingHint.style.opacity = '0';
      }
    },
    onVisited: (cardId) => {
      const btn = dockButtons.get(cardId);
      if (btn) btn.classList.add('visited');
    },
  });

  // Poblar la barra inferior con las 6 cartas
  cardsData.forEach((card, index) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'dock-item';
    btn.innerHTML = `
      <span class="dock-badge" style="background:${card.sealColor}">${card.roman}</span>
      <span>${card.shortName}</span>
    `;
    btn.addEventListener('click', () => cardModal.openByIndex(index));
    dockEl.appendChild(btn);
    dockButtons.set(card.id, btn);
  });

  // Botones de la barra superior
  btnSnow.addEventListener('click', () => {
    snowEnabled = !snowEnabled;
    snowParticles.visible = snowEnabled;
    btnSnow.classList.toggle('active', snowEnabled);
  });

  btnRotate.addEventListener('click', () => {
    autoRotateEnabled = !autoRotateEnabled;
    controls.autoRotate = autoRotateEnabled && !modalOpen;
    btnRotate.classList.toggle('active', autoRotateEnabled);
  });

  btnResetCam.addEventListener('click', () => {
    camera.position.copy(DEFAULT_CAM_POS);
    controls.target.copy(DEFAULT_TARGET);
    controls.update();
  });

  // --- Raycasting para hover y click en las 6 cartas 3D ---
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let hoveredIndex = -1;
  let pointerDownPos = { x: 0, y: 0 };

  const updatePointer = (event) => {
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  };

  canvas.addEventListener('pointermove', (event) => {
    if (modalOpen) return;
    updatePointer(event);
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(interactiveCardMeshes, false);

    if (hits.length > 0) {
      const { cardIndex, card } = hits[0].object.userData;
      hoveredIndex = cardIndex;
      canvas.classList.add('pointer-hover');
      tooltipRoman.textContent = card.roman;
      tooltipTitle.textContent = card.title;
      tooltipSpecies.textContent = card.species;
      tooltip.style.left = `${event.clientX}px`;
      tooltip.style.top = `${event.clientY}px`;
      tooltip.classList.remove('hidden');
    } else {
      hoveredIndex = -1;
      canvas.classList.remove('pointer-hover');
      tooltip.classList.add('hidden');
    }
  });

  canvas.addEventListener('pointerdown', (event) => {
    pointerDownPos = { x: event.clientX, y: event.clientY };
  });

  canvas.addEventListener('pointerup', (event) => {
    if (modalOpen) return;
    const dist = Math.hypot(event.clientX - pointerDownPos.x, event.clientY - pointerDownPos.y);
    if (dist > 6) return; // Fue un arrastre de órbita, no un clic

    updatePointer(event);
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(interactiveCardMeshes, false);
    if (hits.length > 0) {
      const { cardIndex } = hits[0].object.userData;
      cardModal.openByIndex(cardIndex);
    }
  });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // --- Bucle principal de animación ---
  const clock = new THREE.Clock();

  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, clock.getDelta());
    const t = clock.elapsedTime;

    // Parpadeo suave de las luces navideñas
    for (let i = 0; i < fairyLights.length; i++) {
      const fl = fairyLights[i];
      const pulse = 0.65 + 0.35 * Math.sin(t * fl.speed + fl.phase);
      fl.mat.emissiveIntensity = 1.0 + 1.55 * pulse;
      fl.halo.material.opacity = 0.28 + 0.36 * pulse;
    }

    // Resplandor vivo de la estrella
    const starPulse = 1.0 + 0.08 * Math.sin(t * 2.4);
    starTopper.halo.scale.set(2.1 * starPulse, 2.1 * starPulse, 1);
    starTopper.starLight.intensity = 2.5 + 0.45 * Math.sin(t * 2.4);

    // Flotación suave y respuesta al hover de las 6 cartas 3D
    for (let i = 0; i < cardHolders.length; i++) {
      const item = cardHolders[i];
      const isHovered = i === hoveredIndex;
      item.holder.position.y = item.baseY + Math.sin(t * 1.45 + item.phase) * 0.045;
      const targetScale = isHovered ? 1.24 : 1.0;
      item.baseScale += (targetScale - item.baseScale) * Math.min(1, dt * 10);
      item.cardMesh.scale.setScalar(item.baseScale);
      item.faceMat.emissiveIntensity = isHovered ? 0.42 : 0.14 + 0.06 * Math.sin(t * 2.1 + item.phase);
      item.aura.material.opacity = isHovered ? 0.88 : 0.44 + 0.12 * Math.sin(t * 2.1 + item.phase);
    }

    // Caída de nieve
    if (snowEnabled) {
      const posAttr = snowGeom.attributes.position;
      for (let i = 0; i < snowCount; i++) {
        let y = posAttr.getY(i) - snowSpeeds[i] * dt;
        let x = posAttr.getX(i) + Math.sin(t * 0.8 + snowPhases[i]) * 0.18 * dt;
        if (y < 0.05) {
          y = 13.5;
          x = (Math.random() - 0.5) * 26;
        }
        posAttr.setXY(i, x, y);
      }
      posAttr.needsUpdate = true;
    }

    controls.update();
    renderer.render(scene, camera);
  }

  animate();
}

init().catch((err) => {
  console.error('Error al iniciar Sofia_Navidad:', err);
  const hint = document.getElementById('floating-hint');
  if (hint) {
    hint.textContent = 'Abre el proyecto desde un servidor local (por ejemplo: npx serve o python -m http.server).';
  }
});
