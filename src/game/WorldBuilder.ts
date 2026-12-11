import * as THREE from 'three';
import type { WorldMaterials } from './materials';
import { CollisionWorld, groundHeightAt } from './physics';
import type { InteractableTarget } from './types';

export interface BuiltWorld {
  group: THREE.Group;
  interactables: InteractableTarget[];
  update: (elapsed: number, dt: number) => void;
  dispose: () => void;
}

// Deterministic pseudo-random helper so the world layout is always consistent
function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function buildAbandonedWorld(
  mats: WorldMaterials,
  collisions: CollisionWorld
): BuiltWorld {
  const worldGroup = new THREE.Group();
  worldGroup.name = 'AbandonedWorld';

  const geometries: THREE.BufferGeometry[] = [];
  const localMaterials: THREE.Material[] = [];
  const interactables: InteractableTarget[] = [];
  const animatedRings: { mesh: THREE.Object3D; speedX: number; speedY: number; speedZ: number }[] = [];
  const pulsingMeshes: { mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial; baseIntensity: number }[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };

  // =========================================================================
  // 1. TERRAIN MESH & OUTER CANYON HORIZON
  // =========================================================================
  const terrainSize = 150;
  const terrainSegs = 96;
  const terrainGeo = trackGeo(new THREE.PlaneGeometry(terrainSize, terrainSize, terrainSegs, terrainSegs));
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);
  const cMoss = new THREE.Color(0x5b7054);
  const cDust = new THREE.Color(0x696d64);
  const cRust = new THREE.Color(0x6e594d);
  const cSlate = new THREE.Color(0x4a545b);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i) - 10; // Shift center toward z=-10 to cover [-85, 65]
    posAttr.setZ(i, z);
    const y = groundHeightAt(x, z);
    posAttr.setY(i, y);

    // Vertex color tinting by zone
    tmpColor.copy(cMoss);
    const railProximity = Math.max(0, 1 - Math.abs(z + 2) / 5);
    const powerProximity = Math.max(0, 1 - Math.hypot(x + 24, z + 18) / 16);
    const cliffFactor = y < -0.5 ? THREE.MathUtils.clamp((-y - 0.5) / 4, 0, 1) : 0;

    if (railProximity > 0.1) tmpColor.lerp(cRust, railProximity * 0.7);
    if (powerProximity > 0.1) tmpColor.lerp(cDust, powerProximity * 0.65);
    if (cliffFactor > 0.05) tmpColor.lerp(cSlate, cliffFactor * 0.9);

    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }

  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = mats.terrainGround.clone();
  terrainMat.vertexColors = true;
  localMaterials.push(terrainMat);

  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  worldGroup.add(terrainMesh);

  // Outer canyon floor extending smoothly into the fog
  const abyssGeo = trackGeo(new THREE.PlaneGeometry(460, 460, 24, 24));
  abyssGeo.rotateX(-Math.PI / 2);
  const abyssMesh = new THREE.Mesh(abyssGeo, mats.concreteDark);
  abyssMesh.position.y = -18.2;
  worldGroup.add(abyssMesh);

  // =========================================================================
  // 2. STARTING AREA — AWAKENING PAD (0, 18)
  // =========================================================================
  const startGroup = new THREE.Group();
  const startY = groundHeightAt(0, 18);

  const padGeo = trackGeo(new THREE.CylinderGeometry(5.6, 6.2, 0.42, 8));
  const padMesh = new THREE.Mesh(padGeo, mats.concreteWeathered);
  padMesh.position.set(0, startY + 0.12, 18);
  padMesh.receiveShadow = true;
  padMesh.castShadow = true;
  startGroup.add(padMesh);
  collisions.addCylinder({
    id: 'awakening-pad',
    x: 0,
    z: 18,
    radius: 5.7,
    minY: startY - 0.5,
    maxY: startY + 0.33,
    walkable: true,
  });

  // Glowing cyan boot-up ring inlaid on pad
  const ringGeo = trackGeo(new THREE.RingGeometry(2.1, 2.38, 24));
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = mats.cyanBeacon.clone();
  ringMat.polygonOffset = true;
  ringMat.polygonOffsetFactor = -1;
  ringMat.polygonOffsetUnits = -1;
  localMaterials.push(ringMat);
  const bootRing = new THREE.Mesh(ringGeo, ringMat);
  bootRing.position.set(0, startY + 0.34, 18);
  startGroup.add(bootRing);

  // Broken industrial gantry arch behind starting pad (at z = 23)
  const archPillarGeo = trackGeo(new THREE.BoxGeometry(1.1, 5.4, 1.1));
  const archBeamGeo = trackGeo(new THREE.BoxGeometry(9.6, 0.85, 1.0));
  const leftArch = new THREE.Mesh(archPillarGeo, mats.steelDark);
  leftArch.position.set(-4.3, startY + 2.6, 23);
  leftArch.castShadow = true;
  leftArch.receiveShadow = true;
  startGroup.add(leftArch);
  collisions.addBox({
    id: 'start-arch-l',
    minX: -4.9,
    maxX: -3.7,
    minY: startY,
    maxY: startY + 5.3,
    minZ: 22.4,
    maxZ: 23.6,
  });

  const rightArch = new THREE.Mesh(archPillarGeo, mats.steelDark);
  rightArch.position.set(4.3, startY + 2.4, 23);
  rightArch.rotation.z = 0.08;
  rightArch.castShadow = true;
  startGroup.add(rightArch);
  collisions.addBox({
    id: 'start-arch-r',
    minX: 3.7,
    maxX: 4.9,
    minY: startY,
    maxY: startY + 5.1,
    minZ: 22.4,
    maxZ: 23.6,
  });

  const topBeam = new THREE.Mesh(archBeamGeo, mats.industrialYellow);
  topBeam.position.set(0, startY + 5.3, 23);
  topBeam.rotation.z = -0.05;
  topBeam.castShadow = true;
  startGroup.add(topBeam);

  // Interactive Awakening Relay Pod (-3.8, 16)
  const podGroup = createTerminalProp(
    -3.8,
    startY + 0.32,
    16,
    mats,
    trackGeo,
    localMaterials,
    pulsingMeshes,
    'cyan'
  );
  startGroup.add(podGroup.group);
  collisions.addCylinder({
    id: 'awakening-pod-col',
    x: -3.8,
    z: 16,
    radius: 0.6,
    minY: startY,
    maxY: startY + 1.9,
  });
  interactables.push({
    id: 'awakening-pod',
    label: 'Inspect Awakening Pod',
    title: 'Unit R-07 Awakening Pod',
    description:
      'Power reserves stabilized at 34%. Long-range telemetry detects an active resonance signal from The Origin to the north.',
    position: new THREE.Vector3(-3.8, startY + 1.1, 16),
    radius: 2.8,
    activated: false,
    onActivate: () => {
      podGroup.beaconMat.emissive.setHex(0x38f2ff);
      podGroup.beaconMat.emissiveIntensity = 2.6;
    },
  });

  worldGroup.add(startGroup);

  // =========================================================================
  // 3. BROKEN RAILWAY SECTION (z ≈ -2, x = -44 to +42)
  // =========================================================================
  const railGroup = new THREE.Group();
  const sleeperGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.14, 2.7));
  const sleeperPositions: number[] = [];
  for (let x = -44; x <= 42; x += 1.45) {
    // Crater / broken gap between x=6 and x=13
    if (x > 5.8 && x < 13.2) continue;
    sleeperPositions.push(x);
  }
  const sleeperInst = new THREE.InstancedMesh(sleeperGeo, mats.railWood, sleeperPositions.length);
  sleeperInst.castShadow = true;
  sleeperInst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  sleeperPositions.forEach((x, idx) => {
    const gy = groundHeightAt(x, -2);
    dummy.position.set(x, gy + 0.05, -2);
    dummy.rotation.set(0, (Math.sin(x * 0.7) * 0.04), 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    sleeperInst.setMatrixAt(idx, dummy.matrix);
  });
  sleeperInst.instanceMatrix.needsUpdate = true;
  sleeperInst.computeBoundingSphere();
  railGroup.add(sleeperInst);

  // Continuous steel rail segments + bent broken ends at gap [6..13]
  const addRailSegment = (xStart: number, xEnd: number, bendEnd: 'left' | 'right' | 'none') => {
    const len = xEnd - xStart;
    const midX = (xStart + xEnd) / 2;
    const midY = groundHeightAt(midX, -2) + 0.17;
    const railBarGeo = trackGeo(new THREE.BoxGeometry(len, 0.12, 0.12));

    for (const zOffset of [-0.95, 0.95]) {
      const rail = new THREE.Mesh(railBarGeo, mats.steelRusted);
      rail.position.set(midX, midY, -2 + zOffset);
      if (bendEnd === 'right') {
        rail.rotation.z = 0.015;
      }
      rail.castShadow = true;
      rail.receiveShadow = true;
      railGroup.add(rail);
    }
  };
  addRailSegment(-44, 5.4, 'none');
  addRailSegment(13.5, 42, 'none');

  // Twisted skyward broken rail tips at x = 5.4 and x = 13.5
  const brokenTipGeo = trackGeo(new THREE.BoxGeometry(2.6, 0.12, 0.12));
  for (const zOffset of [-0.95, 0.95]) {
    const tipL = new THREE.Mesh(brokenTipGeo, mats.steelRusted);
    const yL = groundHeightAt(5.8, -2) + 0.45;
    tipL.position.set(6.2, yL, -2 + zOffset);
    tipL.rotation.z = 0.34;
    tipL.rotation.y = zOffset * 0.12;
    tipL.castShadow = true;
    railGroup.add(tipL);

    const tipR = new THREE.Mesh(brokenTipGeo, mats.steelRusted);
    const yR = groundHeightAt(13.1, -2) + 0.42;
    tipR.position.set(12.6, yR, -2 + zOffset);
    tipR.rotation.z = -0.28;
    tipR.rotation.y = -zOffset * 0.1;
    tipR.castShadow = true;
    railGroup.add(tipR);
  }

  // Derailed Maintenance Railcar at (-11, -2.6)
  const railcar = buildDerailedRailcar(mats, trackGeo);
  const carY = groundHeightAt(-11, -2.6);
  railcar.position.set(-11, carY + 0.05, -2.6);
  railcar.rotation.set(0.06, 0.22, -0.1);
  railGroup.add(railcar);
  collisions.addBox({
    id: 'derailed-railcar',
    minX: -14.8,
    maxX: -7.2,
    minY: carY - 0.3,
    maxY: carY + 2.35,
    minZ: -4.1,
    maxZ: -1.1,
    walkable: true,
  });

  // Interactive Railway Switch Terminal at (3.6, 0.8)
  const switchY = groundHeightAt(3.6, 0.8);
  const railSwitch = createTerminalProp(
    3.6,
    switchY,
    0.8,
    mats,
    trackGeo,
    localMaterials,
    pulsingMeshes,
    'amber'
  );
  railGroup.add(railSwitch.group);
  collisions.addCylinder({
    id: 'rail-switch-col',
    x: 3.6,
    z: 0.8,
    radius: 0.55,
    minY: switchY - 0.2,
    maxY: switchY + 1.8,
  });
  interactables.push({
    id: 'rail-switch',
    label: 'Inspect Track Junction',
    title: 'Sector 4 Freight Line',
    description:
      'Transit line severed after the tectonic collapse. Cargo manifests show heavy core shielding hauled toward The Origin.',
    position: new THREE.Vector3(3.6, switchY + 1.0, 0.8),
    radius: 2.8,
    activated: false,
    onActivate: () => {
      railSwitch.beaconMat.color.setHex(0x6ef3ff);
      railSwitch.beaconMat.emissive.setHex(0x22d3ee);
      railSwitch.beaconMat.emissiveIntensity = 2.4;
    },
  });

  worldGroup.add(railGroup);

  // =========================================================================
  // 4. ABANDONED POWER STATION (-24, -18)
  // =========================================================================
  const powerGroup = new THREE.Group();
  const pBaseY = groundHeightAt(-24, -18);

  // Concrete foundation slab (15m x 13m)
  const slabGeo = trackGeo(new THREE.BoxGeometry(15, 0.5, 13));
  const slabMesh = new THREE.Mesh(slabGeo, mats.concreteWeathered);
  slabMesh.position.set(-24, pBaseY + 0.15, -18);
  slabMesh.receiveShadow = true;
  slabMesh.castShadow = true;
  powerGroup.add(slabMesh);
  collisions.addBox({
    id: 'power-slab',
    minX: -31.5,
    maxX: -16.5,
    minY: pBaseY - 0.5,
    maxY: pBaseY + 0.4,
    minZ: -24.5,
    maxZ: -11.5,
    walkable: true,
  });

  // Two large Cooling Silos
  const siloGeo = trackGeo(new THREE.CylinderGeometry(2.1, 2.5, 6.2, 12));
  const siloRimGeo = trackGeo(new THREE.TorusGeometry(2.05, 0.22, 8, 14));
  siloRimGeo.rotateX(Math.PI / 2);

  const silo1 = new THREE.Mesh(siloGeo, mats.concreteDark);
  silo1.position.set(-28.2, pBaseY + 3.4, -21.2);
  silo1.castShadow = true;
  silo1.receiveShadow = true;
  powerGroup.add(silo1);
  const silo1Rim = new THREE.Mesh(siloRimGeo, mats.steelRusted);
  silo1Rim.position.set(-28.2, pBaseY + 6.5, -21.2);
  powerGroup.add(silo1Rim);
  collisions.addCylinder({
    id: 'silo-1',
    x: -28.2,
    z: -21.2,
    radius: 2.45,
    minY: pBaseY,
    maxY: pBaseY + 6.7,
    walkable: true,
  });

  const silo2 = new THREE.Mesh(siloGeo, mats.concreteDark);
  silo2.position.set(-28.4, pBaseY + 3.1, -15.2);
  silo2.rotation.z = -0.07;
  silo2.castShadow = true;
  silo2.receiveShadow = true;
  powerGroup.add(silo2);
  collisions.addCylinder({
    id: 'silo-2',
    x: -28.4,
    z: -15.2,
    radius: 2.45,
    minY: pBaseY,
    maxY: pBaseY + 6.3,
  });

  // Three Transformer Units with copper coils & ceramic insulator stacks
  const xfmrBodyGeo = trackGeo(new THREE.BoxGeometry(2.1, 2.5, 2.1));
  const coilGeo = trackGeo(new THREE.CylinderGeometry(0.45, 0.45, 1.3, 10));
  const insulatorGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.22, 0.9, 8));

  const xfmrPositions = [
    [-22.5, -21.8],
    [-19.2, -21.8],
    [-22.5, -17.5],
  ];
  xfmrPositions.forEach(([tx, tz], idx) => {
    const xfmr = new THREE.Group();
    xfmr.position.set(tx, pBaseY + 0.4, tz);

    const body = new THREE.Mesh(xfmrBodyGeo, mats.industrialTeal);
    body.position.y = 1.25;
    body.castShadow = true;
    body.receiveShadow = true;
    xfmr.add(body);

    const coil = new THREE.Mesh(coilGeo, mats.copperCoil);
    coil.position.set(0.65, 1.9, 0.5);
    coil.castShadow = true;
    xfmr.add(coil);

    const insL = new THREE.Mesh(insulatorGeo, mats.robotArmor);
    insL.position.set(-0.5, 2.9, -0.4);
    xfmr.add(insL);

    const insR = new THREE.Mesh(insulatorGeo, mats.robotArmor);
    insR.position.set(0.4, 2.9, -0.4);
    xfmr.add(insR);

    powerGroup.add(xfmr);
    collisions.addBox({
      id: `xfmr-${idx}`,
      minX: tx - 1.15,
      maxX: tx + 1.15,
      minY: pBaseY,
      maxY: pBaseY + 3.0,
      minZ: tz - 1.15,
      maxZ: tz + 1.15,
      walkable: true,
    });
  });

  // Sagging power cables via TubeGeometry
  const cableCurve1 = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-23.0, pBaseY + 3.6, -22.2),
    new THREE.Vector3(-25.6, pBaseY + 2.4, -21.7),
    new THREE.Vector3(-28.2, pBaseY + 6.4, -21.2),
  ]);
  const cable1Geo = trackGeo(new THREE.TubeGeometry(cableCurve1, 16, 0.08, 6, false));
  powerGroup.add(new THREE.Mesh(cable1Geo, mats.cableRubber));

  const cableCurve2 = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-19.2, pBaseY + 3.6, -22.2),
    new THREE.Vector3(-16.0, pBaseY + 1.4, -20.0),
    new THREE.Vector3(-14.2, pBaseY + 0.1, -18.5),
  ]);
  const cable2Geo = trackGeo(new THREE.TubeGeometry(cableCurve2, 16, 0.08, 6, false));
  powerGroup.add(new THREE.Mesh(cable2Geo, mats.cableRubber));

  // Interactive Power Station Terminal at (-18.4, -14.2)
  const powerTerm = createTerminalProp(
    -18.4,
    pBaseY + 0.4,
    -14.2,
    mats,
    trackGeo,
    localMaterials,
    pulsingMeshes,
    'amber'
  );
  powerGroup.add(powerTerm.group);
  collisions.addCylinder({
    id: 'power-term-col',
    x: -18.4,
    z: -14.2,
    radius: 0.55,
    minY: pBaseY,
    maxY: pBaseY + 2.1,
  });
  interactables.push({
    id: 'power-station-console',
    label: 'Inspect Power Terminal',
    title: 'Substation 02 Relay',
    description:
      'Backup capacitors retain minimal trickle charge. Grid conduit lines still lead directly toward the northern gate.',
    position: new THREE.Vector3(-18.4, pBaseY + 1.2, -14.2),
    radius: 2.8,
    activated: false,
    onActivate: () => {
      powerTerm.beaconMat.color.setHex(0x6ef3ff);
      powerTerm.beaconMat.emissive.setHex(0x22d3ee);
      powerTerm.beaconMat.emissiveIntensity = 2.6;
    },
  });

  worldGroup.add(powerGroup);

  // =========================================================================
  // 5. COLLAPSED OVERPASS, CONTAINERS & OBSTACLES (East & Center)
  // =========================================================================
  const ruinsGroup = new THREE.Group();

  // Cargo Containers (walkable obstacles)
  const containers: { x: number; z: number; w: number; h: number; d: number; rotY: number; mat: THREE.MeshStandardMaterial }[] = [
    { x: 14.5, z: 9.0, w: 2.6, h: 2.1, d: 5.2, rotY: 0.18, mat: mats.industrialYellow },
    { x: 18.2, z: 7.4, w: 2.6, h: 1.4, d: 4.4, rotY: -0.25, mat: mats.industrialTeal },
    { x: 22.0, z: -15.5, w: 2.8, h: 2.2, d: 5.6, rotY: 0.08, mat: mats.steelRusted },
    { x: 25.5, z: -18.2, w: 2.8, h: 2.2, d: 5.2, rotY: -0.4, mat: mats.industrialYellow },
    { x: -12.5, z: 11.5, w: 2.2, h: 1.35, d: 2.2, rotY: 0.3, mat: mats.industrialTeal },
  ];

  containers.forEach((c, idx) => {
    const cy = groundHeightAt(c.x, c.z);
    const boxGeo = trackGeo(new THREE.BoxGeometry(c.w, c.h, c.d));
    const mesh = new THREE.Mesh(boxGeo, c.mat);
    mesh.position.set(c.x, cy + c.h / 2 - 0.06, c.z);
    mesh.rotation.y = c.rotY;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    ruinsGroup.add(mesh);

    // Moss cap on top of weathered containers
    const mossGeo = trackGeo(new THREE.BoxGeometry(c.w * 0.65, 0.14, c.d * 0.55));
    const moss = new THREE.Mesh(mossGeo, mats.mossGreen);
    moss.position.set(c.x, cy + c.h - 0.02, c.z);
    moss.rotation.y = c.rotY;
    ruinsGroup.add(moss);

    // Approximate axis-aligned bounds enclosing rotated box cleanly
    const halfX = (Math.abs(Math.cos(c.rotY)) * c.w + Math.abs(Math.sin(c.rotY)) * c.d) * 0.5;
    const halfZ = (Math.abs(Math.sin(c.rotY)) * c.w + Math.abs(Math.cos(c.rotY)) * c.d) * 0.5;
    collisions.addBox({
      id: `container-${idx}`,
      minX: c.x - halfX,
      maxX: c.x + halfX,
      minY: cy - 0.4,
      maxY: cy + c.h - 0.06,
      minZ: c.z - halfZ,
      maxZ: c.z + halfZ,
      walkable: true,
    });
  });

  // Collapsed Overpass Pillars & Fallen Ramp at East Sector (x=20..28, z=-28)
  const overpassBaseY = groundHeightAt(24, -29);
  const colGeo = trackGeo(new THREE.CylinderGeometry(0.95, 1.15, 7.2, 8));
  const capGeo = trackGeo(new THREE.BoxGeometry(5.6, 1.1, 2.4));

  const pillar1 = new THREE.Mesh(colGeo, mats.concreteWeathered);
  pillar1.position.set(20, overpassBaseY + 3.4, -29);
  pillar1.castShadow = true;
  pillar1.receiveShadow = true;
  ruinsGroup.add(pillar1);
  collisions.addCylinder({
    id: 'overpass-p1',
    x: 20,
    z: -29,
    radius: 1.1,
    minY: overpassBaseY,
    maxY: overpassBaseY + 7.0,
  });

  const pillar2 = new THREE.Mesh(colGeo, mats.concreteWeathered);
  pillar2.position.set(27, overpassBaseY + 3.2, -31);
  pillar2.rotation.z = -0.11;
  pillar2.castShadow = true;
  ruinsGroup.add(pillar2);
  collisions.addCylinder({
    id: 'overpass-p2',
    x: 27,
    z: -31,
    radius: 1.1,
    minY: overpassBaseY,
    maxY: overpassBaseY + 6.6,
  });

  const capBeam = new THREE.Mesh(capGeo, mats.concreteDark);
  capBeam.position.set(23.5, overpassBaseY + 6.9, -30);
  capBeam.rotation.set(0, 0.25, -0.08);
  capBeam.castShadow = true;
  ruinsGroup.add(capBeam);

  // Fallen concrete crates / low jumpable obstacles along center path
  const cratePositions: [number, number, number][] = [
    [4.5, 10.5, 1.1],
    [-5.8, 7.2, 1.35],
    [8.2, -13.5, 1.5],
    [-6.5, -24.0, 1.2],
    [11.5, -34.0, 1.4],
  ];
  cratePositions.forEach(([cx, cz, size], idx) => {
    const cy = groundHeightAt(cx, cz);
    const geo = trackGeo(new THREE.BoxGeometry(size, size, size));
    const crate = new THREE.Mesh(geo, idx % 2 === 0 ? mats.concreteWeathered : mats.steelDark);
    crate.position.set(cx, cy + size / 2 - 0.05, cz);
    crate.castShadow = true;
    crate.receiveShadow = true;
    ruinsGroup.add(crate);

    collisions.addBox({
      id: `crate-${idx}`,
      minX: cx - size / 2,
      maxX: cx + size / 2,
      minY: cy - 0.3,
      maxY: cy + size - 0.05,
      minZ: cz - size / 2,
      maxZ: cz + size / 2,
      walkable: true,
    });
  });

  worldGroup.add(ruinsGroup);

  // =========================================================================
  // 6. LOCKED ORIGIN GATE PLAZA (z = -52) & DISTANT "THE ORIGIN" (z = -108)
  // =========================================================================
  const gateGroup = new THREE.Group();
  const gateY = groundHeightAt(0, -52);

  // Plaza deck
  const plazaGeo = trackGeo(new THREE.CylinderGeometry(10.5, 11.2, 0.45, 8));
  const plaza = new THREE.Mesh(plazaGeo, mats.concreteDark);
  plaza.position.set(0, gateY + 0.1, -52);
  plaza.receiveShadow = true;
  gateGroup.add(plaza);
  collisions.addCylinder({
    id: 'gate-plaza',
    x: 0,
    z: -52,
    radius: 10.6,
    minY: gateY - 0.5,
    maxY: gateY + 0.32,
    walkable: true,
  });

  // Twin Gate Monolith Pillars & Massive Locked Blast Door
  const gatePillarGeo = trackGeo(new THREE.BoxGeometry(3.2, 11.5, 3.2));
  const gateL = new THREE.Mesh(gatePillarGeo, mats.originMonolith);
  gateL.position.set(-6.5, gateY + 5.7, -55);
  gateL.castShadow = true;
  gateL.receiveShadow = true;
  gateGroup.add(gateL);
  collisions.addBox({
    id: 'gate-pillar-l',
    minX: -8.1,
    maxX: -4.9,
    minY: gateY,
    maxY: gateY + 11.5,
    minZ: -56.6,
    maxZ: -53.4,
  });

  const gateR = new THREE.Mesh(gatePillarGeo, mats.originMonolith);
  gateR.position.set(6.5, gateY + 5.7, -55);
  gateR.castShadow = true;
  gateR.receiveShadow = true;
  gateGroup.add(gateR);
  collisions.addBox({
    id: 'gate-pillar-r',
    minX: 4.9,
    maxX: 8.1,
    minY: gateY,
    maxY: gateY + 11.5,
    minZ: -56.6,
    maxZ: -53.4,
  });

  const lintelGeo = trackGeo(new THREE.BoxGeometry(17.5, 2.4, 3.6));
  const lintel = new THREE.Mesh(lintelGeo, mats.originMonolith);
  lintel.position.set(0, gateY + 11.6, -55);
  lintel.castShadow = true;
  gateGroup.add(lintel);

  // Locked blast door panels
  const doorPanelGeo = trackGeo(new THREE.BoxGeometry(4.6, 8.8, 1.1));
  const doorL = new THREE.Mesh(doorPanelGeo, mats.steelDark);
  doorL.position.set(-2.4, gateY + 4.5, -55.1);
  doorL.castShadow = true;
  gateGroup.add(doorL);

  const doorR = new THREE.Mesh(doorPanelGeo, mats.steelDark);
  doorR.position.set(2.4, gateY + 4.5, -55.1);
  doorR.castShadow = true;
  gateGroup.add(doorR);

  collisions.addBox({
    id: 'origin-locked-door',
    minX: -5.0,
    maxX: 5.0,
    minY: gateY,
    maxY: gateY + 9.2,
    minZ: -55.8,
    maxZ: -54.4,
  });

  // Glowing lock emblem on sealed gate
  const sealGeo = trackGeo(new THREE.OctahedronGeometry(1.1, 0));
  const sealMat = mats.amberBeacon.clone();
  localMaterials.push(sealMat);
  const sealMesh = new THREE.Mesh(sealGeo, sealMat);
  sealMesh.position.set(0, gateY + 4.8, -54.3);
  gateGroup.add(sealMesh);
  pulsingMeshes.push({ mesh: sealMesh, mat: sealMat, baseIntensity: 1.5 });

  // Interactive Gate Console at (4.4, -49.5)
  const gateTerm = createTerminalProp(
    4.4,
    gateY + 0.3,
    -49.5,
    mats,
    trackGeo,
    localMaterials,
    pulsingMeshes,
    'amber'
  );
  gateGroup.add(gateTerm.group);
  collisions.addCylinder({
    id: 'gate-term-col',
    x: 4.4,
    z: -49.5,
    radius: 0.55,
    minY: gateY,
    maxY: gateY + 2.0,
  });
  interactables.push({
    id: 'origin-gate-console',
    label: 'Scan Origin Seal',
    title: 'Origin Access Gate',
    description:
      'SEALED: Three harmonic power nodes offline. Beyond the chasm, The Origin reactor core continues an automated standby cycle.',
    position: new THREE.Vector3(4.4, gateY + 1.1, -49.5),
    radius: 2.9,
    activated: false,
    onActivate: () => {
      gateTerm.beaconMat.color.setHex(0x6ef3ff);
      gateTerm.beaconMat.emissive.setHex(0x22d3ee);
      gateTerm.beaconMat.emissiveIntensity = 2.6;
      sealMat.color.setHex(0x6ef3ff);
      sealMat.emissive.setHex(0x22d3ee);
    },
  });

  // Broken Viaduct Bridge flanking left/right of plaza or north edge (-60 to -67.5)
  const bridgeGeo = trackGeo(new THREE.BoxGeometry(8.8, 0.7, 9.5));
  const bridge = new THREE.Mesh(bridgeGeo, mats.concreteWeathered);
  bridge.position.set(0, gateY - 0.15, -62.5);
  bridge.receiveShadow = true;
  gateGroup.add(bridge);

  worldGroup.add(gateGroup);

  // --- THE ORIGIN (Colossal Distant Megastructure at x=0, z=-112) ---
  const originGroup = new THREE.Group();
  originGroup.position.set(0, -14, -112);

  // Central monolithic spire
  const spireGeo = trackGeo(new THREE.CylinderGeometry(4.2, 11.5, 76, 6));
  const spire = new THREE.Mesh(spireGeo, mats.originMonolith);
  spire.position.y = 38;
  originGroup.add(spire);

  // Three angled outer buttress towers
  const buttressGeo = trackGeo(new THREE.BoxGeometry(5.5, 62, 7.5));
  for (let i = 0; i < 3; i++) {
    const angle = (i / 3) * Math.PI * 2 + Math.PI / 6;
    const bx = Math.cos(angle) * 20;
    const bz = Math.sin(angle) * 20;
    const bMesh = new THREE.Mesh(buttressGeo, mats.originMonolith);
    bMesh.position.set(bx, 31, bz);
    bMesh.lookAt(0, 44, 0);
    originGroup.add(bMesh);
  }

  // Radiant suspended core crystal
  const coreGeo = trackGeo(new THREE.OctahedronGeometry(7.2, 0));
  const originCoreMat = mats.originCoreGlow.clone();
  localMaterials.push(originCoreMat);
  const originCore = new THREE.Mesh(coreGeo, originCoreMat);
  originCore.position.y = 54;
  originCore.scale.set(1, 1.75, 1);
  originGroup.add(originCore);
  pulsingMeshes.push({ mesh: originCore, mat: originCoreMat, baseIntensity: 2.2 });

  // Counter-rotating orbital rings around The Origin
  const outerRingGeo = trackGeo(new THREE.TorusGeometry(22, 1.35, 6, 28));
  const outerRing = new THREE.Mesh(outerRingGeo, mats.originTrim);
  outerRing.position.y = 54;
  outerRing.rotation.x = 0.42;
  originGroup.add(outerRing);
  animatedRings.push({ mesh: outerRing, speedX: 0, speedY: 0.14, speedZ: 0.06 });

  const innerRingGeo = trackGeo(new THREE.TorusGeometry(14.5, 0.9, 6, 24));
  const innerRing = new THREE.Mesh(innerRingGeo, mats.originTrim);
  innerRing.position.y = 54;
  innerRing.rotation.x = -0.55;
  originGroup.add(innerRing);
  animatedRings.push({ mesh: innerRing, speedX: 0.08, speedY: -0.22, speedZ: 0 });

  // Distant ruined bridge pylons leading across the chasm
  const chasmPylonGeo = trackGeo(new THREE.BoxGeometry(3.6, 24, 3.6));
  for (const pz of [-74, -88]) {
    const p = new THREE.Mesh(chasmPylonGeo, mats.concreteDark);
    p.position.set(pz === -74 ? -2.2 : 2.5, -10, pz);
    p.rotation.z = pz === -74 ? 0.06 : -0.05;
    worldGroup.add(p);
  }

  // Distant silhouette perimeter monoliths in the mist (keeps horizon rich)
  const bgTowerGeo = trackGeo(new THREE.BoxGeometry(10, 48, 10));
  const bgTowers = [
    [-82, -78, 1.2],
    [88, -84, 1.35],
    [-92, -25, 0.9],
    [94, -18, 1.05],
    [-76, 48, 0.8],
    [78, 44, 0.85],
  ];
  bgTowers.forEach(([bx, bz, s]) => {
    const tower = new THREE.Mesh(bgTowerGeo, mats.concreteDark);
    tower.position.set(bx, -2 + s * 10, bz);
    tower.scale.set(s, s, s);
    tower.rotation.y = bx * 0.1;
    worldGroup.add(tower);
  });

  worldGroup.add(originGroup);

  // =========================================================================
  // 7. INSTANCED OVERGROWN TREES, FOLIAGE & BOULDERS
  // =========================================================================
  const rand = seededRandom(4207);

  // Stylized low-poly trees (trunks + icosahedron foliage canopies)
  const treeCoords: [number, number][] = [];
  for (let i = 0; i < 42; i++) {
    const tx = (rand() - 0.5) * 92;
    const tz = -56 + rand() * 88;
    // Keep clear of spawn pad, railway tracks, power station slab, gate plaza
    if (Math.hypot(tx, tz - 18) < 8.5) continue;
    if (Math.abs(tz + 2) < 4.5) continue;
    if (Math.hypot(tx + 24, tz + 18) < 12.5) continue;
    if (Math.hypot(tx, tz + 52) < 12.5) continue;
    if (groundHeightAt(tx, tz) < -0.2) continue;
    treeCoords.push([tx, tz]);
  }

  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.22, 0.38, 2.4, 6));
  const canopyGeo = trackGeo(new THREE.DodecahedronGeometry(1.45, 0));
  const trunkInst = new THREE.InstancedMesh(trunkGeo, mats.treeBark, treeCoords.length);
  const canopyInst = new THREE.InstancedMesh(canopyGeo, mats.foliageLeaf, treeCoords.length);
  trunkInst.castShadow = true;
  canopyInst.castShadow = true;
  canopyInst.receiveShadow = true;

  const leafTint = new THREE.Color();
  treeCoords.forEach(([tx, tz], i) => {
    const ty = groundHeightAt(tx, tz);
    const scale = 0.85 + rand() * 0.45;

    dummy.position.set(tx, ty + 1.1 * scale, tz);
    dummy.rotation.set((rand() - 0.5) * 0.1, rand() * Math.PI * 2, (rand() - 0.5) * 0.1);
    dummy.scale.set(scale, scale, scale);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(tx, ty + 2.75 * scale, tz);
    dummy.rotation.set(rand() * 0.4, rand() * Math.PI * 2, rand() * 0.4);
    dummy.scale.set(scale * 1.15, scale * 1.05, scale * 1.15);
    dummy.updateMatrix();
    canopyInst.setMatrixAt(i, dummy.matrix);

    leafTint.setHSL(0.28 + (rand() - 0.5) * 0.05, 0.32 + rand() * 0.12, 0.42 + rand() * 0.12);
    canopyInst.setColorAt(i, leafTint);

    collisions.addCylinder({
      id: `tree-${i}`,
      x: tx,
      z: tz,
      radius: 0.45 * scale,
      minY: ty,
      maxY: ty + 3.0 * scale,
    });
  });
  trunkInst.instanceMatrix.needsUpdate = true;
  canopyInst.instanceMatrix.needsUpdate = true;
  if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  canopyInst.computeBoundingSphere();
  worldGroup.add(trunkInst, canopyInst);

  // Low-poly overgrown bushes & rock boulders (InstancedMesh)
  const bushCount = 110;
  const bushGeo = trackGeo(new THREE.IcosahedronGeometry(0.55, 0));
  const bushInst = new THREE.InstancedMesh(bushGeo, mats.mossGreen, bushCount);
  bushInst.receiveShadow = true;
  let bPlaced = 0;
  for (let i = 0; i < 180 && bPlaced < bushCount; i++) {
    const bx = (rand() - 0.5) * 96;
    const bz = -58 + rand() * 92;
    if (Math.hypot(bx, bz - 18) < 6.2) continue;
    const by = groundHeightAt(bx, bz);
    if (by < -0.3) continue;

    const s = 0.7 + rand() * 0.9;
    dummy.position.set(bx, by + 0.22 * s, bz);
    dummy.rotation.set(rand() * 0.5, rand() * Math.PI * 2, rand() * 0.5);
    dummy.scale.set(s * 1.2, s * 0.75, s * 1.1);
    dummy.updateMatrix();
    bushInst.setMatrixAt(bPlaced, dummy.matrix);

    leafTint.setHSL(0.29 + (rand() - 0.5) * 0.06, 0.34, 0.36 + rand() * 0.14);
    bushInst.setColorAt(bPlaced, leafTint);
    bPlaced++;
  }
  bushInst.count = bPlaced;
  bushInst.instanceMatrix.needsUpdate = true;
  if (bushInst.instanceColor) bushInst.instanceColor.needsUpdate = true;
  bushInst.computeBoundingSphere();
  worldGroup.add(bushInst);

  // Scattered low-poly rocks
  const rockCount = 45;
  const rockGeo = trackGeo(new THREE.DodecahedronGeometry(0.75, 0));
  const rockInst = new THREE.InstancedMesh(rockGeo, mats.rockSlate, rockCount);
  rockInst.castShadow = true;
  rockInst.receiveShadow = true;
  let rPlaced = 0;
  for (let i = 0; i < 90 && rPlaced < rockCount; i++) {
    const rx = (rand() - 0.5) * 94;
    const rz = -58 + rand() * 90;
    if (Math.hypot(rx, rz - 18) < 7.2) continue;
    if (Math.abs(rz + 2) < 3.4) continue;
    const ry = groundHeightAt(rx, rz);
    if (ry < -0.4) continue;

    const s = 0.75 + rand() * 1.1;
    dummy.position.set(rx, ry + 0.25 * s, rz);
    dummy.rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI);
    dummy.scale.set(s * 1.15, s * 0.8, s);
    dummy.updateMatrix();
    rockInst.setMatrixAt(rPlaced, dummy.matrix);
    rPlaced++;

    if (s > 1.1) {
      collisions.addCylinder({
        id: `rock-${rPlaced}`,
        x: rx,
        z: rz,
        radius: 0.68 * s,
        minY: ry - 0.2,
        maxY: ry + 0.8 * s,
        walkable: true,
      });
    }
  }
  rockInst.count = rPlaced;
  rockInst.instanceMatrix.needsUpdate = true;
  rockInst.computeBoundingSphere();
  worldGroup.add(rockInst);

  // =========================================================================
  // 8. ATMOSPHERIC DRIFTING SPORE / DUST PARTICLES
  // =========================================================================
  const particleCount = 240;
  const particlePositions = new Float32Array(particleCount * 3);
  for (let i = 0; i < particleCount; i++) {
    particlePositions[i * 3] = (rand() - 0.5) * 100;
    particlePositions[i * 3 + 1] = 0.8 + rand() * 12;
    particlePositions[i * 3 + 2] = -60 + rand() * 96;
  }
  const particleGeo = trackGeo(new THREE.BufferGeometry());
  particleGeo.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
  const particleMat = new THREE.PointsMaterial({
    color: 0xdff6ff,
    size: 0.14,
    transparent: true,
    opacity: 0.55,
    sizeAttenuation: true,
  });
  localMaterials.push(particleMat);
  const particles = new THREE.Points(particleGeo, particleMat);
  worldGroup.add(particles);

  return {
    group: worldGroup,
    interactables,
    update: (elapsed: number, dt: number) => {
      for (let i = 0; i < animatedRings.length; i++) {
        const r = animatedRings[i];
        r.mesh.rotation.x += r.speedX * dt;
        r.mesh.rotation.y += r.speedY * dt;
        r.mesh.rotation.z += r.speedZ * dt;
      }
      for (let i = 0; i < pulsingMeshes.length; i++) {
        const p = pulsingMeshes[i];
        p.mat.emissiveIntensity = p.baseIntensity + Math.sin(elapsed * 2.5 + i) * 0.45;
      }
      // Subtle floating drift on dust spores
      particles.position.y = Math.sin(elapsed * 0.45) * 0.35;
      particles.rotation.y = elapsed * 0.008;
    },
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      localMaterials.forEach((m) => m.dispose());
    },
  };
}

function buildDerailedRailcar(
  mats: WorldMaterials,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T
): THREE.Group {
  const car = new THREE.Group();

  // Chassis base
  const chassisGeo = trackGeo(new THREE.BoxGeometry(7.2, 0.35, 2.5));
  const chassis = new THREE.Mesh(chassisGeo, mats.steelDark);
  chassis.position.y = 0.55;
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  car.add(chassis);

  // Bogie wheels
  const wheelGeo = trackGeo(new THREE.CylinderGeometry(0.32, 0.32, 2.65, 10));
  wheelGeo.rotateX(Math.PI / 2);
  for (const wx of [-2.4, -1.5, 1.5, 2.4]) {
    const wheel = new THREE.Mesh(wheelGeo, mats.steelRusted);
    wheel.position.set(wx, 0.32, 0);
    wheel.castShadow = true;
    car.add(wheel);
  }

  // Main rusted body shell
  const bodyGeo = trackGeo(new THREE.BoxGeometry(6.8, 1.55, 2.35));
  const body = new THREE.Mesh(bodyGeo, mats.industrialTeal);
  body.position.y = 1.5;
  body.castShadow = true;
  body.receiveShadow = true;
  car.add(body);

  // Hazard stripe band
  const stripeGeo = trackGeo(new THREE.BoxGeometry(6.86, 0.24, 2.4));
  const stripe = new THREE.Mesh(stripeGeo, mats.industrialYellow);
  stripe.position.y = 1.05;
  car.add(stripe);

  // Roof ridge & vents
  const roofGeo = trackGeo(new THREE.BoxGeometry(6.4, 0.2, 2.0));
  const roof = new THREE.Mesh(roofGeo, mats.steelRusted);
  roof.position.y = 2.35;
  roof.castShadow = true;
  car.add(roof);

  // Overgrown moss cap
  const mossGeo = trackGeo(new THREE.BoxGeometry(3.2, 0.18, 1.4));
  const moss = new THREE.Mesh(mossGeo, mats.mossGreen);
  moss.position.set(-0.8, 2.48, 0.15);
  car.add(moss);

  return car;
}

function createTerminalProp(
  x: number,
  y: number,
  z: number,
  mats: WorldMaterials,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  localMaterials: THREE.Material[],
  pulsingMeshes: { mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial; baseIntensity: number }[],
  tone: 'cyan' | 'amber'
): { group: THREE.Group; beaconMat: THREE.MeshStandardMaterial } {
  const group = new THREE.Group();
  group.position.set(x, y, z);

  const baseGeo = trackGeo(new THREE.CylinderGeometry(0.45, 0.55, 0.28, 8));
  const base = new THREE.Mesh(baseGeo, mats.concreteDark);
  base.position.y = 0.14;
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);

  const postGeo = trackGeo(new THREE.BoxGeometry(0.38, 1.15, 0.34));
  const post = new THREE.Mesh(postGeo, mats.steelDark);
  post.position.y = 0.85;
  post.castShadow = true;
  group.add(post);

  const screenGeo = trackGeo(new THREE.BoxGeometry(0.52, 0.36, 0.24));
  const screen = new THREE.Mesh(screenGeo, mats.robotArmor);
  screen.position.set(0, 1.48, 0.04);
  screen.rotation.x = -0.35;
  screen.castShadow = true;
  group.add(screen);

  const beaconMat = (tone === 'cyan' ? mats.cyanBeacon : mats.amberBeacon).clone();
  localMaterials.push(beaconMat);
  const orbGeo = trackGeo(new THREE.OctahedronGeometry(0.14, 0));
  const orb = new THREE.Mesh(orbGeo, beaconMat);
  orb.position.set(0, 1.85, 0);
  group.add(orb);
  pulsingMeshes.push({ mesh: orb, mat: beaconMat, baseIntensity: 1.5 });

  return { group, beaconMat };
}
