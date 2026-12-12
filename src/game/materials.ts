import * as THREE from 'three';

export interface WorldMaterials {
  // Robot materials
  robotArmor: THREE.MeshStandardMaterial;
  robotArmorAccent: THREE.MeshStandardMaterial;
  robotDarkFrame: THREE.MeshStandardMaterial;
  robotTitanium: THREE.MeshStandardMaterial;
  robotCopperJoint: THREE.MeshStandardMaterial;
  robotVisorGlass: THREE.MeshPhysicalMaterial;
  robotLensGlass: THREE.MeshPhysicalMaterial;
  robotEyeGlow: THREE.MeshStandardMaterial;
  robotCoreGlow: THREE.MeshStandardMaterial;

  // Environment terrain & stone
  terrainGround: THREE.MeshStandardMaterial;
  railGravel: THREE.MeshStandardMaterial;
  concreteWeathered: THREE.MeshStandardMaterial;
  concreteDark: THREE.MeshStandardMaterial;
  asphaltCracked: THREE.MeshStandardMaterial;

  // Industrial metal & structures
  steelRusted: THREE.MeshStandardMaterial;
  steelDark: THREE.MeshStandardMaterial;
  steelBrushed: THREE.MeshStandardMaterial;
  industrialYellow: THREE.MeshStandardMaterial;
  industrialTeal: THREE.MeshStandardMaterial;
  copperCoil: THREE.MeshStandardMaterial;
  cableRubber: THREE.MeshStandardMaterial;
  railWood: THREE.MeshStandardMaterial;

  // Overgrown nature
  mossGreen: THREE.MeshStandardMaterial;
  foliageLeaf: THREE.MeshStandardMaterial;
  grassBlade: THREE.MeshStandardMaterial;
  treeBark: THREE.MeshStandardMaterial;
  rockSlate: THREE.MeshStandardMaterial;

  // Emissive accents & Origin
  originMonolith: THREE.MeshStandardMaterial;
  originTrim: THREE.MeshStandardMaterial;
  originCoreGlow: THREE.MeshStandardMaterial;
  amberBeacon: THREE.MeshStandardMaterial;
  warningRed: THREE.MeshStandardMaterial;
  cyanBeacon: THREE.MeshStandardMaterial;

  dispose: () => void;
}

interface ProceduralTextureSet {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

function makeCanvas(size = 512): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatX: number,
  repeatY: number,
  maxAniso: number
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAniso;
  return tex;
}

function createBrushedMetalSet(
  baseRgb: [number, number, number],
  scuffStrength: number,
  seams: number,
  repeat: number,
  maxAniso: number
): ProceduralTextureSet {
  const size = 512;
  const [cColor, ctxC] = makeCanvas(size);
  const [cRough, ctxR] = makeCanvas(size);
  const [cBump, ctxB] = makeCanvas(size);

  ctxC.fillStyle = `rgb(${baseRgb[0]}, ${baseRgb[1]}, ${baseRgb[2]})`;
  ctxC.fillRect(0, 0, size, size);

  ctxR.fillStyle = 'rgb(150, 150, 150)';
  ctxR.fillRect(0, 0, size, size);

  ctxB.fillStyle = 'rgb(128, 128, 128)';
  ctxB.fillRect(0, 0, size, size);

  // Fine horizontal brushed grain
  for (let y = 0; y < size; y += 2) {
    const v = (Math.random() - 0.5) * 26;
    const alpha = 0.06 + Math.random() * 0.1;
    ctxC.strokeStyle = v > 0 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha})`;
    ctxC.beginPath();
    ctxC.moveTo(0, y);
    ctxC.lineTo(size, y + (Math.random() - 0.5) * 1.5);
    ctxC.stroke();

    const rVal = Math.floor(125 + Math.random() * 65);
    ctxR.strokeStyle = `rgb(${rVal},${rVal},${rVal})`;
    ctxR.beginPath();
    ctxR.moveTo(0, y);
    ctxR.lineTo(size, y);
    ctxR.stroke();

    const bVal = Math.floor(120 + (Math.random() - 0.5) * 24);
    ctxB.strokeStyle = `rgb(${bVal},${bVal},${bVal})`;
    ctxB.beginPath();
    ctxB.moveTo(0, y);
    ctxB.lineTo(size, y);
    ctxB.stroke();
  }

  // Subtle grime / oxidation mottling
  for (let i = 0; i < 48 * scuffStrength; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 6 + Math.random() * 26;
    const gC = ctxC.createRadialGradient(x, y, 1, x, y, r);
    gC.addColorStop(0, `rgba(48, 42, 36, ${0.14 * scuffStrength})`);
    gC.addColorStop(1, 'rgba(48, 42, 36, 0)');
    ctxC.fillStyle = gC;
    ctxC.fillRect(x - r, y - r, r * 2, r * 2);

    const gR = ctxR.createRadialGradient(x, y, 1, x, y, r);
    gR.addColorStop(0, 'rgba(215, 215, 215, 0.45)');
    gR.addColorStop(1, 'rgba(215, 215, 215, 0)');
    ctxR.fillStyle = gR;
    ctxR.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Machined panel seams & corner rivets
  if (seams > 0) {
    const step = size / seams;
    ctxC.strokeStyle = 'rgba(18, 24, 30, 0.42)';
    ctxC.lineWidth = 2;
    ctxB.strokeStyle = 'rgb(40, 40, 40)';
    ctxB.lineWidth = 3;
    ctxR.strokeStyle = 'rgb(190, 190, 190)';
    ctxR.lineWidth = 3;

    for (let i = 0; i <= seams; i++) {
      const p = i * step;
      [ctxC, ctxB, ctxR].forEach((ctx) => {
        ctx.beginPath();
        ctx.moveTo(p, 0);
        ctx.lineTo(p, size);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(0, p);
        ctx.lineTo(size, p);
        ctx.stroke();
      });

      // Micro rivets along seams
      for (let j = 0; j < seams; j++) {
        const bx = i * step + 10;
        const by = j * step + 10;
        if (bx < size - 8 && by < size - 8) {
          ctxB.fillStyle = 'rgb(220, 220, 220)';
          ctxB.beginPath();
          ctxB.arc(bx, by, 2.2, 0, Math.PI * 2);
          ctxB.fill();

          ctxC.fillStyle = 'rgba(255,255,255,0.28)';
          ctxC.beginPath();
          ctxC.arc(bx, by, 2, 0, Math.PI * 2);
          ctxC.fill();
        }
      }
    }
  }

  return {
    map: finalizeTexture(cColor, true, repeat, repeat, maxAniso),
    roughnessMap: finalizeTexture(cRough, false, repeat, repeat, maxAniso),
    bumpMap: finalizeTexture(cBump, false, repeat, repeat, maxAniso),
  };
}

function createRustSteelSet(baseRgb: [number, number, number], repeat: number, maxAniso: number): ProceduralTextureSet {
  const size = 512;
  const [cColor, ctxC] = makeCanvas(size);
  const [cRough, ctxR] = makeCanvas(size);
  const [cBump, ctxB] = makeCanvas(size);

  ctxC.fillStyle = `rgb(${baseRgb[0]}, ${baseRgb[1]}, ${baseRgb[2]})`;
  ctxC.fillRect(0, 0, size, size);

  ctxR.fillStyle = 'rgb(195, 195, 195)';
  ctxR.fillRect(0, 0, size, size);

  ctxB.fillStyle = 'rgb(128, 128, 128)';
  ctxB.fillRect(0, 0, size, size);

  // Corrosion patches & pitted metal
  for (let i = 0; i < 240; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 8 + Math.random() * 36;
    const isDarkRust = Math.random() > 0.45;
    const grad = ctxC.createRadialGradient(x, y, 2, x, y, r);
    grad.addColorStop(0, isDarkRust ? 'rgba(92, 43, 24, 0.35)' : 'rgba(156, 78, 38, 0.28)');
    grad.addColorStop(1, 'rgba(92, 43, 24, 0)');
    ctxC.fillStyle = grad;
    ctxC.fillRect(x - r, y - r, r * 2, r * 2);

    const rGrad = ctxR.createRadialGradient(x, y, 2, x, y, r);
    rGrad.addColorStop(0, 'rgba(235, 235, 235, 0.5)');
    rGrad.addColorStop(1, 'rgba(180, 180, 180, 0)');
    ctxR.fillStyle = rGrad;
    ctxR.fillRect(x - r, y - r, r * 2, r * 2);

    const bVal = Math.floor(85 + Math.random() * 75);
    ctxB.fillStyle = `rgba(${bVal},${bVal},${bVal},0.35)`;
    ctxB.beginPath();
    ctxB.arc(x, y, r * 0.45, 0, Math.PI * 2);
    ctxB.fill();
  }

  // Vertical rain-streak oxidation
  for (let i = 0; i < 90; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const h = 20 + Math.random() * 90;
    ctxC.strokeStyle = 'rgba(65, 34, 20, 0.16)';
    ctxC.lineWidth = 1 + Math.random() * 2;
    ctxC.beginPath();
    ctxC.moveTo(x, y);
    ctxC.lineTo(x + (Math.random() - 0.5) * 4, y + h);
    ctxC.stroke();
  }

  return {
    map: finalizeTexture(cColor, true, repeat, repeat, maxAniso),
    roughnessMap: finalizeTexture(cRough, false, repeat, repeat, maxAniso),
    bumpMap: finalizeTexture(cBump, false, repeat, repeat, maxAniso),
  };
}

function createConcreteSet(
  baseRgb: [number, number, number],
  slabGrid: number,
  repeat: number,
  maxAniso: number
): ProceduralTextureSet {
  const size = 512;
  const [cColor, ctxC] = makeCanvas(size);
  const [cRough, ctxR] = makeCanvas(size);
  const [cBump, ctxB] = makeCanvas(size);

  ctxC.fillStyle = `rgb(${baseRgb[0]}, ${baseRgb[1]}, ${baseRgb[2]})`;
  ctxC.fillRect(0, 0, size, size);

  ctxR.fillStyle = 'rgb(218, 218, 218)';
  ctxR.fillRect(0, 0, size, size);

  ctxB.fillStyle = 'rgb(128, 128, 128)';
  ctxB.fillRect(0, 0, size, size);

  // Aggregate mineral speckle
  const imgC = ctxC.getImageData(0, 0, size, size);
  const imgB = ctxB.getImageData(0, 0, size, size);
  const dC = imgC.data;
  const dB = imgB.data;
  for (let i = 0; i < dC.length; i += 4) {
    const grain = (Math.random() - 0.5) * 26;
    dC[i] = Math.max(0, Math.min(255, dC[i] + grain));
    dC[i + 1] = Math.max(0, Math.min(255, dC[i + 1] + grain));
    dC[i + 2] = Math.max(0, Math.min(255, dC[i + 2] + grain));

    const b = Math.max(0, Math.min(255, 128 + grain * 1.4));
    dB[i] = b;
    dB[i + 1] = b;
    dB[i + 2] = b;
  }
  ctxC.putImageData(imgC, 0, 0);
  ctxB.putImageData(imgB, 0, 0);

  // Weathering blotches & moss staining
  for (let i = 0; i < 65; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 14 + Math.random() * 44;
    const moss = Math.random() > 0.65;
    const grad = ctxC.createRadialGradient(x, y, 2, x, y, r);
    grad.addColorStop(0, moss ? 'rgba(62, 84, 52, 0.22)' : 'rgba(32, 36, 40, 0.18)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctxC.fillStyle = grad;
    ctxC.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Cracks
  ctxC.strokeStyle = 'rgba(22, 26, 30, 0.45)';
  ctxB.strokeStyle = 'rgb(45, 45, 45)';
  for (let c = 0; c < 10; c++) {
    let cx = Math.random() * size;
    let cy = Math.random() * size;
    ctxC.lineWidth = 1 + Math.random() * 1.2;
    ctxB.lineWidth = 2;
    ctxC.beginPath();
    ctxB.beginPath();
    ctxC.moveTo(cx, cy);
    ctxB.moveTo(cx, cy);
    for (let seg = 0; seg < 6; seg++) {
      cx += (Math.random() - 0.5) * 42;
      cy += (Math.random() - 0.5) * 42;
      ctxC.lineTo(cx, cy);
      ctxB.lineTo(cx, cy);
    }
    ctxC.stroke();
    ctxB.stroke();
  }

  // Expansion seams
  if (slabGrid > 0) {
    const step = size / slabGrid;
    ctxC.strokeStyle = 'rgba(20, 24, 28, 0.48)';
    ctxC.lineWidth = 3;
    ctxB.strokeStyle = 'rgb(30, 30, 30)';
    ctxB.lineWidth = 4;
    for (let i = 0; i <= slabGrid; i++) {
      const p = i * step;
      [ctxC, ctxB].forEach((ctx) => {
        ctx.beginPath();
        ctx.moveTo(p, 0);
        ctx.lineTo(p, size);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(0, p);
        ctx.lineTo(size, p);
        ctx.stroke();
      });
    }
  }

  return {
    map: finalizeTexture(cColor, true, repeat, repeat, maxAniso),
    roughnessMap: finalizeTexture(cRough, false, repeat, repeat, maxAniso),
    bumpMap: finalizeTexture(cBump, false, repeat, repeat, maxAniso),
  };
}

function createOrganicGroundSet(
  baseRgb: [number, number, number],
  pebbleDensity: number,
  repeat: number,
  maxAniso: number
): ProceduralTextureSet {
  const size = 512;
  const [cColor, ctxC] = makeCanvas(size);
  const [cRough, ctxR] = makeCanvas(size);
  const [cBump, ctxB] = makeCanvas(size);

  ctxC.fillStyle = `rgb(${baseRgb[0]}, ${baseRgb[1]}, ${baseRgb[2]})`;
  ctxC.fillRect(0, 0, size, size);
  ctxR.fillStyle = 'rgb(230, 230, 230)';
  ctxR.fillRect(0, 0, size, size);
  ctxB.fillStyle = 'rgb(128, 128, 128)';
  ctxB.fillRect(0, 0, size, size);

  // Natural mottling
  for (let i = 0; i < 140; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 10 + Math.random() * 40;
    const dark = Math.random() > 0.5;
    const grad = ctxC.createRadialGradient(x, y, 2, x, y, r);
    grad.addColorStop(0, dark ? 'rgba(26, 32, 24, 0.22)' : 'rgba(130, 142, 112, 0.16)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctxC.fillStyle = grad;
    ctxC.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Pebbles / gravel stones
  for (let i = 0; i < pebbleDensity; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const rx = 1.5 + Math.random() * 4.5;
    const ry = 1.5 + Math.random() * 3.8;
    const shade = Math.floor(70 + Math.random() * 95);
    ctxC.fillStyle = `rgb(${shade}, ${shade - 4}, ${shade - 8})`;
    ctxC.beginPath();
    ctxC.ellipse(x, y, rx, ry, Math.random() * Math.PI, 0, Math.PI * 2);
    ctxC.fill();

    const bShade = Math.floor(155 + Math.random() * 80);
    ctxB.fillStyle = `rgb(${bShade}, ${bShade}, ${bShade})`;
    ctxB.beginPath();
    ctxB.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctxB.fill();
  }

  return {
    map: finalizeTexture(cColor, true, repeat, repeat, maxAniso),
    roughnessMap: finalizeTexture(cRough, false, repeat, repeat, maxAniso),
    bumpMap: finalizeTexture(cBump, false, repeat, repeat, maxAniso),
  };
}

function createWoodTexture(maxAniso: number): ProceduralTextureSet {
  const size = 256;
  const [cColor, ctxC] = makeCanvas(size);
  const [cRough, ctxR] = makeCanvas(size);
  const [cBump, ctxB] = makeCanvas(size);

  ctxC.fillStyle = '#4e3c2d';
  ctxC.fillRect(0, 0, size, size);
  ctxR.fillStyle = 'rgb(235, 235, 235)';
  ctxR.fillRect(0, 0, size, size);
  ctxB.fillStyle = 'rgb(128, 128, 128)';
  ctxB.fillRect(0, 0, size, size);

  for (let x = 0; x < size; x += 2) {
    const dark = Math.random() > 0.4;
    ctxC.strokeStyle = dark ? 'rgba(34, 24, 18, 0.32)' : 'rgba(110, 88, 66, 0.22)';
    ctxC.beginPath();
    ctxC.moveTo(x, 0);
    ctxC.lineTo(x + (Math.random() - 0.5) * 4, size);
    ctxC.stroke();

    const b = dark ? 95 : 155;
    ctxB.strokeStyle = `rgb(${b},${b},${b})`;
    ctxB.beginPath();
    ctxB.moveTo(x, 0);
    ctxB.lineTo(x, size);
    ctxB.stroke();
  }

  return {
    map: finalizeTexture(cColor, true, 1, 1, maxAniso),
    roughnessMap: finalizeTexture(cRough, false, 1, 1, maxAniso),
    bumpMap: finalizeTexture(cBump, false, 1, 1, maxAniso),
  };
}

export function createWorldMaterials(renderer: THREE.WebGLRenderer): WorldMaterials {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const textures: THREE.Texture[] = [];

  const registerSet = (s: ProceduralTextureSet): ProceduralTextureSet => {
    textures.push(s.map, s.roughnessMap, s.bumpMap);
    return s;
  };

  const robotSteelSet = registerSet(createBrushedMetalSet([216, 222, 226], 0.55, 2, 1, maxAniso));
  const titaniumSet = registerSet(createBrushedMetalSet([58, 66, 74], 0.7, 2, 1, maxAniso));
  const wornPaintSet = registerSet(createBrushedMetalSet([214, 134, 52], 0.85, 2, 1, maxAniso));
  const rustSet = registerSet(createRustSteelSet([122, 76, 56], 2, maxAniso));
  const darkSteelSet = registerSet(createBrushedMetalSet([64, 72, 82], 0.9, 2, 2, maxAniso));
  const concreteSet = registerSet(createConcreteSet([128, 134, 138], 4, 3, maxAniso));
  const darkConcreteSet = registerSet(createConcreteSet([76, 84, 90], 3, 3, maxAniso));
  const groundSet = registerSet(createOrganicGroundSet([104, 114, 96], 520, 22, maxAniso));
  const gravelSet = registerSet(createOrganicGroundSet([98, 96, 92], 1400, 14, maxAniso));
  const woodSet = registerSet(createWoodTexture(maxAniso));

  const robotArmor = new THREE.MeshStandardMaterial({
    color: 0xeaf0f4,
    map: robotSteelSet.map,
    roughnessMap: robotSteelSet.roughnessMap,
    bumpMap: robotSteelSet.bumpMap,
    bumpScale: 0.012,
    roughness: 0.42,
    metalness: 0.72,
  });

  const robotArmorAccent = new THREE.MeshStandardMaterial({
    color: 0xe08b36,
    map: wornPaintSet.map,
    roughnessMap: wornPaintSet.roughnessMap,
    bumpMap: wornPaintSet.bumpMap,
    bumpScale: 0.01,
    roughness: 0.48,
    metalness: 0.38,
  });

  const robotDarkFrame = new THREE.MeshStandardMaterial({
    color: 0x353e47,
    map: titaniumSet.map,
    roughnessMap: titaniumSet.roughnessMap,
    bumpMap: titaniumSet.bumpMap,
    bumpScale: 0.015,
    roughness: 0.55,
    metalness: 0.82,
  });

  const robotTitanium = new THREE.MeshStandardMaterial({
    color: 0x5d6975,
    map: titaniumSet.map,
    roughnessMap: titaniumSet.roughnessMap,
    roughness: 0.36,
    metalness: 0.88,
  });

  const robotCopperJoint = new THREE.MeshStandardMaterial({
    color: 0xc27a46,
    roughness: 0.26,
    metalness: 0.9,
  });

  const robotVisorGlass = new THREE.MeshPhysicalMaterial({
    color: 0x09131c,
    roughness: 0.08,
    metalness: 0.15,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    ior: 1.52,
    reflectivity: 0.9,
  });

  const robotLensGlass = new THREE.MeshPhysicalMaterial({
    color: 0x0f2738,
    roughness: 0.05,
    metalness: 0.1,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    ior: 1.65,
  });

  const robotEyeGlow = new THREE.MeshStandardMaterial({
    color: 0x7df5ff,
    emissive: 0x33e6ff,
    emissiveIntensity: 2.4,
    roughness: 0.18,
    metalness: 0.0,
  });

  const robotCoreGlow = new THREE.MeshStandardMaterial({
    color: 0x7df5ff,
    emissive: 0x24d8ff,
    emissiveIntensity: 2.2,
    roughness: 0.16,
    metalness: 0.05,
  });

  const terrainGround = new THREE.MeshStandardMaterial({
    color: 0x879480,
    map: groundSet.map,
    roughnessMap: groundSet.roughnessMap,
    bumpMap: groundSet.bumpMap,
    bumpScale: 0.08,
    roughness: 0.92,
    metalness: 0.03,
  });

  const railGravel = new THREE.MeshStandardMaterial({
    color: 0x7d7a74,
    map: gravelSet.map,
    roughnessMap: gravelSet.roughnessMap,
    bumpMap: gravelSet.bumpMap,
    bumpScale: 0.12,
    roughness: 0.95,
    metalness: 0.04,
  });

  const concreteWeathered = new THREE.MeshStandardMaterial({
    color: 0x9aa1a6,
    map: concreteSet.map,
    roughnessMap: concreteSet.roughnessMap,
    bumpMap: concreteSet.bumpMap,
    bumpScale: 0.04,
    roughness: 0.88,
    metalness: 0.08,
  });

  const concreteDark = new THREE.MeshStandardMaterial({
    color: 0x5c646b,
    map: darkConcreteSet.map,
    roughnessMap: darkConcreteSet.roughnessMap,
    bumpMap: darkConcreteSet.bumpMap,
    bumpScale: 0.045,
    roughness: 0.9,
    metalness: 0.1,
  });

  const asphaltCracked = new THREE.MeshStandardMaterial({
    color: 0x3c434a,
    map: darkConcreteSet.map,
    bumpMap: darkConcreteSet.bumpMap,
    bumpScale: 0.05,
    roughness: 0.92,
    metalness: 0.06,
  });

  const steelRusted = new THREE.MeshStandardMaterial({
    color: 0x9a6349,
    map: rustSet.map,
    roughnessMap: rustSet.roughnessMap,
    bumpMap: rustSet.bumpMap,
    bumpScale: 0.035,
    roughness: 0.9,
    metalness: 0.38,
  });

  const steelDark = new THREE.MeshStandardMaterial({
    color: 0x465059,
    map: darkSteelSet.map,
    roughnessMap: darkSteelSet.roughnessMap,
    bumpMap: darkSteelSet.bumpMap,
    bumpScale: 0.02,
    roughness: 0.54,
    metalness: 0.8,
  });

  const steelBrushed = new THREE.MeshStandardMaterial({
    color: 0xaab4bc,
    map: robotSteelSet.map,
    roughnessMap: robotSteelSet.roughnessMap,
    bumpMap: robotSteelSet.bumpMap,
    bumpScale: 0.015,
    roughness: 0.38,
    metalness: 0.86,
  });

  const industrialYellow = new THREE.MeshStandardMaterial({
    color: 0xc98a32,
    map: wornPaintSet.map,
    roughnessMap: wornPaintSet.roughnessMap,
    bumpMap: wornPaintSet.bumpMap,
    bumpScale: 0.02,
    roughness: 0.64,
    metalness: 0.34,
  });

  const industrialTeal = new THREE.MeshStandardMaterial({
    color: 0x4a737a,
    map: darkSteelSet.map,
    roughnessMap: darkSteelSet.roughnessMap,
    bumpMap: darkSteelSet.bumpMap,
    bumpScale: 0.02,
    roughness: 0.66,
    metalness: 0.38,
  });

  const copperCoil = new THREE.MeshStandardMaterial({
    color: 0xb36c42,
    roughness: 0.32,
    metalness: 0.86,
  });

  const cableRubber = new THREE.MeshStandardMaterial({
    color: 0x1d2328,
    roughness: 0.84,
    metalness: 0.12,
  });

  const railWood = new THREE.MeshStandardMaterial({
    color: 0x695442,
    map: woodSet.map,
    roughnessMap: woodSet.roughnessMap,
    bumpMap: woodSet.bumpMap,
    bumpScale: 0.03,
    roughness: 0.94,
    metalness: 0.04,
  });

  const mossGreen = new THREE.MeshStandardMaterial({
    color: 0x527549,
    bumpMap: groundSet.bumpMap,
    bumpScale: 0.06,
    roughness: 0.92,
    metalness: 0.0,
  });

  const foliageLeaf = new THREE.MeshStandardMaterial({
    color: 0x5f8852,
    roughness: 0.82,
    metalness: 0.0,
  });

  const grassBlade = new THREE.MeshStandardMaterial({
    color: 0x678a53,
    roughness: 0.85,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  const treeBark = new THREE.MeshStandardMaterial({
    color: 0x574639,
    map: woodSet.map,
    bumpMap: woodSet.bumpMap,
    bumpScale: 0.06,
    roughness: 0.95,
    metalness: 0.0,
  });

  const rockSlate = new THREE.MeshStandardMaterial({
    color: 0x626b72,
    map: darkConcreteSet.map,
    bumpMap: darkConcreteSet.bumpMap,
    bumpScale: 0.07,
    roughness: 0.86,
    metalness: 0.08,
  });

  const originMonolith = new THREE.MeshStandardMaterial({
    color: 0x1e2732,
    map: titaniumSet.map,
    roughnessMap: titaniumSet.roughnessMap,
    roughness: 0.62,
    metalness: 0.72,
  });

  const originTrim = new THREE.MeshStandardMaterial({
    color: 0x7b92a3,
    map: robotSteelSet.map,
    roughness: 0.28,
    metalness: 0.88,
  });

  const originCoreGlow = new THREE.MeshStandardMaterial({
    color: 0x9cf7ff,
    emissive: 0x33dcff,
    emissiveIntensity: 2.3,
    roughness: 0.16,
    metalness: 0.1,
  });

  const amberBeacon = new THREE.MeshStandardMaterial({
    color: 0xffb347,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.7,
    roughness: 0.22,
    metalness: 0.1,
  });

  const warningRed = new THREE.MeshStandardMaterial({
    color: 0xff5a45,
    emissive: 0xe63928,
    emissiveIntensity: 1.8,
    roughness: 0.22,
    metalness: 0.1,
  });

  const cyanBeacon = new THREE.MeshStandardMaterial({
    color: 0x6ef3ff,
    emissive: 0x22d3ee,
    emissiveIntensity: 1.8,
    roughness: 0.22,
    metalness: 0.1,
  });

  const allMaterials: THREE.Material[] = [
    robotArmor,
    robotArmorAccent,
    robotDarkFrame,
    robotTitanium,
    robotCopperJoint,
    robotVisorGlass,
    robotLensGlass,
    robotEyeGlow,
    robotCoreGlow,
    terrainGround,
    railGravel,
    concreteWeathered,
    concreteDark,
    asphaltCracked,
    steelRusted,
    steelDark,
    steelBrushed,
    industrialYellow,
    industrialTeal,
    copperCoil,
    cableRubber,
    railWood,
    mossGreen,
    foliageLeaf,
    grassBlade,
    treeBark,
    rockSlate,
    originMonolith,
    originTrim,
    originCoreGlow,
    amberBeacon,
    warningRed,
    cyanBeacon,
  ];

  return {
    robotArmor,
    robotArmorAccent,
    robotDarkFrame,
    robotTitanium,
    robotCopperJoint,
    robotVisorGlass,
    robotLensGlass,
    robotEyeGlow,
    robotCoreGlow,
    terrainGround,
    railGravel,
    concreteWeathered,
    concreteDark,
    asphaltCracked,
    steelRusted,
    steelDark,
    steelBrushed,
    industrialYellow,
    industrialTeal,
    copperCoil,
    cableRubber,
    railWood,
    mossGreen,
    foliageLeaf,
    grassBlade,
    treeBark,
    rockSlate,
    originMonolith,
    originTrim,
    originCoreGlow,
    amberBeacon,
    warningRed,
    cyanBeacon,
    dispose: () => {
      allMaterials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
