import * as THREE from 'three';

export interface WorldMaterials {
  // Robot materials
  robotArmor: THREE.MeshStandardMaterial;
  robotArmorAccent: THREE.MeshStandardMaterial;
  robotDarkFrame: THREE.MeshStandardMaterial;
  robotCopperJoint: THREE.MeshStandardMaterial;
  robotVisorGlass: THREE.MeshPhysicalMaterial;
  robotEyeGlow: THREE.MeshStandardMaterial;
  robotCoreGlow: THREE.MeshStandardMaterial;

  // Environment terrain & stone
  terrainGround: THREE.MeshStandardMaterial;
  concreteWeathered: THREE.MeshStandardMaterial;
  concreteDark: THREE.MeshStandardMaterial;
  asphaltCracked: THREE.MeshStandardMaterial;

  // Industrial metal & structures
  steelRusted: THREE.MeshStandardMaterial;
  steelDark: THREE.MeshStandardMaterial;
  industrialYellow: THREE.MeshStandardMaterial;
  industrialTeal: THREE.MeshStandardMaterial;
  copperCoil: THREE.MeshStandardMaterial;
  cableRubber: THREE.MeshStandardMaterial;
  railWood: THREE.MeshStandardMaterial;

  // Overgrown nature
  mossGreen: THREE.MeshStandardMaterial;
  foliageLeaf: THREE.MeshStandardMaterial;
  treeBark: THREE.MeshStandardMaterial;
  rockSlate: THREE.MeshStandardMaterial;

  // Emissive accents & Origin
  originMonolith: THREE.MeshStandardMaterial;
  originTrim: THREE.MeshStandardMaterial;
  originCoreGlow: THREE.MeshStandardMaterial;
  amberBeacon: THREE.MeshStandardMaterial;
  cyanBeacon: THREE.MeshStandardMaterial;

  dispose: () => void;
}

function createProceduralGridTexture(
  baseHex: string,
  lineHex: string,
  noiseAmount = 14,
  gridCells = 8,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  // Subtle surface grain
  const imgData = ctx.getImageData(0, 0, size, size);
  const data = imgData.data;
  for (let i = 0; i < data.length; i += 4) {
    const delta = (Math.random() - 0.5) * noiseAmount;
    data[i] = Math.max(0, Math.min(255, data[i] + delta));
    data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + delta));
    data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + delta));
  }
  ctx.putImageData(imgData, 0, 0);

  // Panel seams
  ctx.strokeStyle = lineHex;
  ctx.lineWidth = 2;
  const step = size / gridCells;
  for (let i = 0; i <= gridCells; i++) {
    const p = i * step;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = maxAnisotropy;
  return texture;
}

function createBrushedMetalTexture(baseHex: string, streakHex: string, maxAnisotropy = 4): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = streakHex;
  for (let y = 0; y < size; y += 2) {
    ctx.globalAlpha = 0.04 + Math.random() * 0.08;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y + (Math.random() - 0.5) * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = maxAnisotropy;
  return texture;
}

export function createWorldMaterials(renderer: THREE.WebGLRenderer): WorldMaterials {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const textures: THREE.Texture[] = [];

  const concreteTex = createProceduralGridTexture('#6e767c', 'rgba(32, 38, 44, 0.28)', 18, 4, maxAniso);
  concreteTex.repeat.set(3, 3);
  textures.push(concreteTex);

  const groundTex = createProceduralGridTexture('#4a554c', 'rgba(35, 42, 38, 0.14)', 22, 2, maxAniso);
  groundTex.repeat.set(24, 24);
  textures.push(groundTex);

  const metalTex = createBrushedMetalTexture('#d8dde0', '#7e8a94', maxAniso);
  textures.push(metalTex);

  const rustTex = createBrushedMetalTexture('#7d513d', '#3e271d', maxAniso);
  textures.push(rustTex);

  const robotArmor = new THREE.MeshStandardMaterial({
    color: 0xe6ebee,
    map: metalTex,
    roughness: 0.34,
    metalness: 0.45,
  });

  const robotArmorAccent = new THREE.MeshStandardMaterial({
    color: 0xe08d3c,
    roughness: 0.42,
    metalness: 0.25,
  });

  const robotDarkFrame = new THREE.MeshStandardMaterial({
    color: 0x262f38,
    roughness: 0.68,
    metalness: 0.72,
  });

  const robotCopperJoint = new THREE.MeshStandardMaterial({
    color: 0xb87344,
    roughness: 0.28,
    metalness: 0.85,
  });

  const robotVisorGlass = new THREE.MeshPhysicalMaterial({
    color: 0x0b1620,
    roughness: 0.12,
    metalness: 0.1,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });

  const robotEyeGlow = new THREE.MeshStandardMaterial({
    color: 0x6ef3ff,
    emissive: 0x3ee8ff,
    emissiveIntensity: 2.2,
    roughness: 0.2,
    metalness: 0.0,
  });

  const robotCoreGlow = new THREE.MeshStandardMaterial({
    color: 0x6ef3ff,
    emissive: 0x2bd9ff,
    emissiveIntensity: 1.9,
    roughness: 0.2,
    metalness: 0.1,
  });

  const terrainGround = new THREE.MeshStandardMaterial({
    color: 0x627060,
    map: groundTex,
    roughness: 0.94,
    metalness: 0.04,
    flatShading: true,
  });

  const concreteWeathered = new THREE.MeshStandardMaterial({
    color: 0x878d91,
    map: concreteTex,
    roughness: 0.88,
    metalness: 0.08,
    flatShading: true,
  });

  const concreteDark = new THREE.MeshStandardMaterial({
    color: 0x4b535a,
    roughness: 0.9,
    metalness: 0.12,
    flatShading: true,
  });

  const asphaltCracked = new THREE.MeshStandardMaterial({
    color: 0x383f45,
    roughness: 0.92,
    metalness: 0.06,
    flatShading: true,
  });

  const steelRusted = new THREE.MeshStandardMaterial({
    color: 0x8c5942,
    map: rustTex,
    roughness: 0.78,
    metalness: 0.58,
    flatShading: true,
  });

  const steelDark = new THREE.MeshStandardMaterial({
    color: 0x3b444d,
    roughness: 0.52,
    metalness: 0.78,
    flatShading: true,
  });

  const industrialYellow = new THREE.MeshStandardMaterial({
    color: 0xc98c32,
    roughness: 0.65,
    metalness: 0.24,
    flatShading: true,
  });

  const industrialTeal = new THREE.MeshStandardMaterial({
    color: 0x456e75,
    roughness: 0.68,
    metalness: 0.28,
    flatShading: true,
  });

  const copperCoil = new THREE.MeshStandardMaterial({
    color: 0xa6633c,
    roughness: 0.35,
    metalness: 0.82,
    flatShading: true,
  });

  const cableRubber = new THREE.MeshStandardMaterial({
    color: 0x20262b,
    roughness: 0.85,
    metalness: 0.1,
  });

  const railWood = new THREE.MeshStandardMaterial({
    color: 0x5c4a3a,
    roughness: 0.95,
    metalness: 0.02,
    flatShading: true,
  });

  const mossGreen = new THREE.MeshStandardMaterial({
    color: 0x567a4e,
    roughness: 0.92,
    metalness: 0.0,
    flatShading: true,
  });

  const foliageLeaf = new THREE.MeshStandardMaterial({
    color: 0x628c55,
    roughness: 0.88,
    metalness: 0.0,
    flatShading: true,
  });

  const treeBark = new THREE.MeshStandardMaterial({
    color: 0x59473a,
    roughness: 0.94,
    metalness: 0.0,
    flatShading: true,
  });

  const rockSlate = new THREE.MeshStandardMaterial({
    color: 0x596269,
    roughness: 0.88,
    metalness: 0.08,
    flatShading: true,
  });

  const originMonolith = new THREE.MeshStandardMaterial({
    color: 0x202934,
    roughness: 0.38,
    metalness: 0.76,
    flatShading: true,
  });

  const originTrim = new THREE.MeshStandardMaterial({
    color: 0x6f8596,
    roughness: 0.28,
    metalness: 0.86,
    flatShading: true,
  });

  const originCoreGlow = new THREE.MeshStandardMaterial({
    color: 0x8cf4ff,
    emissive: 0x33d6ff,
    emissiveIntensity: 2.0,
    roughness: 0.18,
    metalness: 0.1,
  });

  const amberBeacon = new THREE.MeshStandardMaterial({
    color: 0xffb347,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.5,
    roughness: 0.25,
    metalness: 0.1,
  });

  const cyanBeacon = new THREE.MeshStandardMaterial({
    color: 0x6ef3ff,
    emissive: 0x22d3ee,
    emissiveIntensity: 1.6,
    roughness: 0.25,
    metalness: 0.1,
  });

  const allMaterials = [
    robotArmor,
    robotArmorAccent,
    robotDarkFrame,
    robotCopperJoint,
    robotVisorGlass,
    robotEyeGlow,
    robotCoreGlow,
    terrainGround,
    concreteWeathered,
    concreteDark,
    asphaltCracked,
    steelRusted,
    steelDark,
    industrialYellow,
    industrialTeal,
    copperCoil,
    cableRubber,
    railWood,
    mossGreen,
    foliageLeaf,
    treeBark,
    rockSlate,
    originMonolith,
    originTrim,
    originCoreGlow,
    amberBeacon,
    cyanBeacon,
  ];

  return {
    robotArmor,
    robotArmorAccent,
    robotDarkFrame,
    robotCopperJoint,
    robotVisorGlass,
    robotEyeGlow,
    robotCoreGlow,
    terrainGround,
    concreteWeathered,
    concreteDark,
    asphaltCracked,
    steelRusted,
    steelDark,
    industrialYellow,
    industrialTeal,
    copperCoil,
    cableRubber,
    railWood,
    mossGreen,
    foliageLeaf,
    treeBark,
    rockSlate,
    originMonolith,
    originTrim,
    originCoreGlow,
    amberBeacon,
    cyanBeacon,
    dispose: () => {
      allMaterials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
