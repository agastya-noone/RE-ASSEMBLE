import * as THREE from 'three';
import type { WorldMaterials } from '../materials';
import { beyondWallsFloorHeight, CollisionWorld } from '../physics';
import { type PulsingMeshEntry, seededRandom } from './shared';

/**
 * Builds Level 8: BEYOND THE WALLS seamlessly north of Level 7's Threshold Vestibule (z <= -238).
 * Five physically interconnected outdoor regions:
 *   A. The Outer Gate            (x = 18..50, z = -270..-246)
 *   B. The Overgrown Courtyard   (x = -26..54, z = -314..-270)
 *   C. The Collapsed Transit Net (x = -34..52, z = -356..-314)
 *   D. The Exterior Power Stn    (x = 52..98, z = -362..-312)
 *   E. The Observation Platform  (x = 46..92, z = -414..-362) + distant horizon landmarks
 */
export function buildBeyondWallsArchitecture(
  mats: WorldMaterials,
  collisions: CollisionWorld,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  localMaterials: THREE.Material[],
  pulsingMeshes: PulsingMeshEntry[]
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'BeyondWallsSector';

  const FLOOR_Y = 1.4;

  const cyanTrimMat = new THREE.MeshStandardMaterial({
    color: 0x67e8f9,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.35,
    roughness: 0.28,
    metalness: 0.35,
  });
  localMaterials.push(cyanTrimMat);

  const amberAlertMat = new THREE.MeshStandardMaterial({
    color: 0xfdba74,
    emissive: 0xea580c,
    emissiveIntensity: 1.35,
    roughness: 0.32,
  });
  localMaterials.push(amberAlertMat);

  const addBox = (
    id: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    collide = true,
    walkable = false,
    castShadow = false
  ) => {
    const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    group.add(mesh);
    if (collide) {
      collisions.addBox({
        id,
        minX: x - w / 2,
        maxX: x + w / 2,
        minY: y - h / 2,
        maxY: y + h / 2,
        minZ: z - d / 2,
        maxZ: z + d / 2,
        walkable,
      });
    }
    return mesh;
  };

  // =========================================================================
  // 1. CONTINUOUS OUTDOOR GROUND & SCULPTED OVERGROWN COURTYARD TERRAIN
  // =========================================================================
  // Level 7 Vestibule -> Area A sloping exit ramp (z = -238..-246, y = 2.65 -> 1.40)
  {
    const rampGeo = trackGeo(new THREE.BoxGeometry(9.0, 0.7, 8.2));
    const ramp = new THREE.Mesh(rampGeo, mats.concreteWeathered);
    ramp.position.set(34.0, 1.68, -242.0);
    ramp.rotation.x = -Math.atan2(1.25, 8.0);
    ramp.receiveShadow = true;
    group.add(ramp);
    addBox('bw-entry-rail-w', 29.4, 2.55, -242.0, 0.35, 1.5, 8.2, mats.steelDark, true);
    addBox('bw-entry-rail-e', 38.6, 2.55, -242.0, 0.35, 1.5, 8.2, mats.steelDark, true);
  }

  // Area A: The Outer Gate slab (x = 18..50, z = -270..-246)
  addBox('bw-gate-floor', 34.0, FLOOR_Y - 0.45, -258.0, 32.4, 0.9, 24.4, mats.asphaltCracked, false);
  addBox('bw-gate-plinth', 34.0, FLOOR_Y - 3.9, -258.0, 32.0, 6.2, 24.0, mats.concreteDark, false);

  // Area B: Sculpted undulating Overgrown Courtyard ground mesh (x = -26..54, z = -314..-270)
  {
    const cw = 80;
    const cd = 44;
    const segX = 48;
    const segZ = 32;
    const cGeo = trackGeo(new THREE.PlaneGeometry(cw, cd, segX, segZ));
    cGeo.rotateX(-Math.PI / 2);
    const pos = cGeo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const cGrass = new THREE.Color(0x526b4e);
    const cStone = new THREE.Color(0x6e7672);
    const cPath = new THREE.Color(0x7c807a);
    const cMoss = new THREE.Color(0x3f5e42);
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const wx = pos.getX(i) + 14.0;
      const wz = pos.getZ(i) - 292.0;
      pos.setX(i, wx);
      pos.setZ(i, wz);
      const wy = beyondWallsFloorHeight(wx, wz) ?? FLOOR_Y;
      pos.setY(i, wy);

      tmp.copy(cGrass);
      const distCenter = Math.hypot(wx - 14.0, wz + 292.0);
      const walkMask = Math.max(
        Math.max(0, 1 - Math.abs(wx - 34.0) / 5.5) * (wz > -288 ? 1 : 0),
        Math.max(0, 1 - distCenter / 9.5),
        Math.max(0, 1 - Math.hypot(wx - 0.0, wz + 310.0) / 7.5)
      );
      const mossPatch = Math.max(0, Math.sin(wx * 0.14) * Math.cos(wz * 0.13));
      tmp.lerp(cMoss, mossPatch * 0.45);
      if (walkMask > 0.05) tmp.lerp(cPath, walkMask * 0.85);
      if (wy > FLOOR_Y + 0.05) tmp.lerp(cStone, 0.2);

      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }
    cGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    cGeo.computeVertexNormals();
    const cMat = mats.terrainGround.clone();
    cMat.vertexColors = true;
    localMaterials.push(cMat);
    const courtyardGround = new THREE.Mesh(cGeo, cMat);
    courtyardGround.receiveShadow = true;
    group.add(courtyardGround);
    addBox('bw-courtyard-underbase', 14.0, FLOOR_Y - 3.6, -292.0, 80.0, 6.4, 44.0, mats.concreteDark, false);
  }

  // Area C: Collapsed Transit Network slabs (West x=-34..14, East x=26..52, Chasm pit x=14..26)
  addBox('bw-transit-west-floor', -10.0, FLOOR_Y - 0.45, -335.0, 48.2, 0.9, 42.4, mats.asphaltCracked, false);
  addBox('bw-transit-west-plinth', -10.0, FLOOR_Y - 6.6, -335.0, 48.0, 11.4, 42.0, mats.concreteDark, false);
  addBox('bw-transit-east-floor', 39.0, FLOOR_Y - 0.45, -335.0, 26.2, 0.9, 42.4, mats.asphaltCracked, false);
  addBox('bw-transit-east-plinth', 39.0, FLOOR_Y - 6.6, -335.0, 26.0, 11.4, 42.0, mats.concreteDark, false);
  addBox('bw-transit-chasm-floor', 20.0, -11.4, -335.0, 12.4, 0.8, 42.4, mats.concreteDark, false);

  // Area D: Exterior Power Station Yard (x = 52..98, z = -362..-312)
  addBox('bw-power-floor', 75.0, FLOOR_Y - 0.45, -337.0, 46.2, 0.9, 50.4, mats.concreteWeathered, false);
  addBox('bw-power-plinth', 75.0, FLOOR_Y - 6.6, -337.0, 46.0, 11.4, 50.0, mats.concreteDark, false);

  // Area E: Observation Platform Multi-Tier Cliffside Terraces
  // South Calibration Terrace (x = 62..78, z = -374..-366, y = 2.0)
  addBox('bw-obs-t1-floor', 70.0, 1.55, -370.0, 16.0, 0.9, 8.0, mats.concreteWeathered, false);
  addBox('bw-obs-t1-pier', 70.0, -5.2, -370.0, 13.5, 13.0, 6.8, mats.concreteDark, false);
  // Mid Observation Terrace (x = 54..84, z = -388..-379, y = 5.0)
  addBox('bw-obs-t2-floor', 69.0, 4.55, -383.5, 30.0, 0.9, 9.0, mats.concreteWeathered, false);
  addBox('bw-obs-t2-pier', 69.0, -3.6, -383.5, 25.0, 16.0, 7.2, mats.concreteDark, false);
  // Upper Observation Deck (x = 52..86, z = -406..-393, y = 8.0)
  addBox('bw-obs-t3-floor', 69.0, 7.55, -399.5, 34.0, 0.9, 13.0, mats.concreteWeathered, false);
  addBox('bw-obs-t3-pier', 69.0, -2.0, -399.5, 28.0, 18.6, 11.0, mats.concreteDark, false);
  // Level 9 Threshold Vestibule (x = 63..73, z = -414..-406, y = 8.0)
  addBox('bw-l9-vestibule-floor', 68.0, 7.55, -410.0, 10.2, 0.9, 8.4, mats.concreteDark, false);
  addBox('bw-l9-vestibule-pier', 68.0, -2.0, -410.0, 9.4, 18.6, 7.6, mats.originMonolith, false);

  // West Observation Return Skybridge (x = 46..52, z = -400..-356, y = 8.0 -> 1.40)
  addBox('bw-ret-top-land', 49.0, 7.55, -396.0, 6.0, 0.9, 8.0, mats.concreteDark, false);
  {
    const retLen = Math.hypot(30.0, 6.6);
    const retRamp = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.0, 0.7, retLen)), mats.concreteWeathered);
    retRamp.position.set(49.0, 4.35, -377.0);
    retRamp.rotation.x = Math.atan2(6.6, 30.0);
    retRamp.receiveShadow = true;
    group.add(retRamp);
    for (const rx of [46.15, 51.85]) {
      const rail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 1.0, retLen)), mats.steelBrushed);
      rail.position.set(rx, 5.15, -377.0);
      rail.rotation.x = Math.atan2(6.6, 30.0);
      group.add(rail);
    }
    addBox('bw-ret-rail-w', 46.15, 5.2, -377.0, 0.3, 4.8, 30.2, mats.steelBrushed, true);
    addBox('bw-ret-rail-e', 51.85, 5.2, -377.0, 0.3, 4.8, 30.2, mats.steelBrushed, true);
  }
  addBox('bw-ret-bot-land', 49.0, 0.95, -359.0, 6.0, 0.9, 6.4, mats.concreteDark, false);
  addBox('bw-ret-bot-rail-w', 46.15, 2.0, -359.0, 0.3, 1.3, 6.2, mats.steelBrushed, true);

  // =========================================================================
  // 2. AREA A: THE OUTER GATE ARCHITECTURE (Perimeter Security Wall & Guardrails)
  // =========================================================================
  // Side perimeter blast walls flanking Area A (open sky above!)
  addBox('bw-a-wall-w', 17.6, FLOOR_Y + 2.4, -258.0, 0.9, 4.8, 24.4, mats.concreteDark, true, false, true);
  addBox('bw-a-wall-e', 50.4, FLOOR_Y + 2.4, -258.0, 0.9, 4.8, 24.4, mats.concreteDark, true, false, true);
  // South flanks around ramp entrance (x = 18..29.5 & x = 38.5..50)
  addBox('bw-a-wall-sw', 23.6, FLOOR_Y + 2.4, -246.0, 12.4, 4.8, 0.9, mats.concreteDark, true);
  addBox('bw-a-wall-se', 44.4, FLOOR_Y + 2.4, -246.0, 12.4, 4.8, 0.9, mats.concreteDark, true);

  // Monumental Perimeter Security Wall at z = -270 (portal open at x = 29..39)
  addBox('bw-a-gate-w', 23.2, FLOOR_Y + 3.4, -270.0, 11.4, 6.8, 1.5, mats.concreteDark, true, false, true);
  addBox('bw-a-gate-e', 44.8, FLOOR_Y + 3.4, -270.0, 11.4, 6.8, 1.5, mats.concreteDark, true, false, true);
  addBox('bw-a-gate-lintel', 34.0, FLOOR_Y + 6.1, -270.0, 11.8, 1.6, 1.9, mats.steelDark, false);

  // Twin perimeter floodlight pylons flanking Area A gate
  for (const px of [28.4, 39.6]) {
    addBox(`bw-a-pylon-${px}`, px, FLOOR_Y + 4.4, -269.1, 0.9, 8.8, 0.9, mats.steelDark, true);
    const beacon = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.95, 0.35, 0.95)), amberAlertMat);
    beacon.position.set(px, FLOOR_Y + 8.95, -269.1);
    group.add(beacon);
    if (px === 28.4) {
      pulsingMeshes.push({ mesh: beacon, mat: amberAlertMat, baseIntensity: 1.35, flicker: true });
    }
  }
  // Abandoned cargo containers & supply racks in Area A
  addBox('bw-a-cargo-w', 22.2, FLOOR_Y + 1.25, -254.0, 3.2, 2.5, 6.6, mats.steelRusted, true, true, true);
  addBox('bw-a-cargo-e', 45.6, FLOOR_Y + 1.15, -263.5, 3.0, 2.3, 4.8, mats.steelDark, true, true, true);

  // =========================================================================
  // 3. AREA B: THE OVERGROWN COURTYARD (Ruined Pavilions & Instanced Vegetation)
  // =========================================================================
  // Courtyard perimeter walls (west edge x=-26.4, east edge x=54.4, south flanks, north flanks)
  addBox('bw-b-wall-w', -26.4, FLOOR_Y + 1.6, -292.0, 0.9, 3.6, 44.6, mats.concreteWeathered, true);
  addBox('bw-b-wall-e', 54.4, FLOOR_Y + 1.6, -292.0, 0.9, 3.6, 44.6, mats.concreteWeathered, true);
  addBox('bw-b-wall-sw', -4.0, FLOOR_Y + 1.8, -270.0, 44.0, 4.0, 0.9, mats.concreteWeathered, true);
  addBox('bw-b-wall-se', 52.2, FLOOR_Y + 1.8, -270.0, 4.4, 4.0, 0.9, mats.concreteWeathered, true);
  // North boundary between Courtyard and Area C (portal open at x = -8..+8)
  addBox('bw-b-wall-nw', -17.0, FLOOR_Y + 1.8, -314.0, 18.0, 4.0, 0.95, mats.concreteWeathered, true);
  addBox('bw-b-wall-ne', 31.0, FLOOR_Y + 1.8, -314.0, 46.0, 4.0, 0.95, mats.concreteWeathered, true);
  addBox('bw-b-portal-arch', 0.0, FLOOR_Y + 5.1, -314.0, 17.5, 1.1, 1.35, mats.steelDark, false);

  // Ruined West Reconnaissance Pavilion (around x = -14, z = -294)
  for (const [px, pz, h] of [
    [-19.0, -298.5, 4.2],
    [-9.0, -298.5, 3.5],
    [-19.0, -289.5, 2.9],
    [-9.0, -289.5, 4.0],
  ] as const) {
    addBox(`bw-b-pav-col-${px}-${pz}`, px, FLOOR_Y + h / 2, pz, 0.85, h, 0.85, mats.concreteWeathered, true, false, true);
  }
  addBox('bw-b-pav-beam', -14.0, FLOOR_Y + 4.3, -298.5, 11.0, 0.7, 1.0, mats.concreteDark, false);

  // Ruined East Research Atrium (around x = 38, z = -286)
  for (const [px, pz, h] of [
    [33.5, -281.5, 4.6],
    [43.5, -281.5, 4.6],
    [33.5, -291.5, 3.2],
    [43.5, -291.5, 4.1],
  ] as const) {
    addBox(`bw-b-east-col-${px}-${pz}`, px, FLOOR_Y + h / 2, pz, 0.9, h, 0.9, mats.concreteWeathered, true);
  }
  addBox('bw-b-east-roof', 38.5, FLOOR_Y + 4.7, -281.5, 11.2, 0.65, 1.4, mats.steelDark, false);

  // Central Plaza Infrastructure Dais (x = 14, z = -292)
  addBox('bw-b-dais', 14.0, FLOOR_Y + 0.14, -292.0, 7.6, 0.28, 7.6, mats.originMonolith, false);

  // Instanced Overgrown Courtyard Vegetation (Trees, Shrubs, Grass, Rocks)
  {
    const rand = seededRandom(8081);
    const treeSpots: Array<[number, number, number]> = [
      [-21.5, -275.5, 1.15],
      [-12.0, -276.0, 1.0],
      [-22.0, -307.5, 1.25],
      [-13.5, -308.0, 0.95],
      [-2.5, -278.5, 1.05],
      [4.5, -304.0, 0.9],
      [25.5, -308.0, 1.2],
      [48.5, -306.0, 1.15],
      [49.0, -293.0, 1.05],
      [48.0, -274.5, 0.95],
      [23.5, -275.0, 0.85],
    ];

    const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.34, 4.4, 7));
    const canopyGeo = trackGeo(new THREE.IcosahedronGeometry(2.15, 1));
    const trunks = new THREE.InstancedMesh(trunkGeo, mats.treeBark, treeSpots.length);
    const canopies = new THREE.InstancedMesh(canopyGeo, mats.foliageLeaf, treeSpots.length);
    trunks.castShadow = true;
    canopies.castShadow = true;
    const dummy = new THREE.Object3D();

    treeSpots.forEach(([tx, tz, sc], i) => {
      const ty = beyondWallsFloorHeight(tx, tz) ?? FLOOR_Y;
      dummy.position.set(tx, ty + 2.1 * sc, tz);
      dummy.rotation.set((rand() - 0.5) * 0.08, rand() * Math.PI * 2, (rand() - 0.5) * 0.08);
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);

      dummy.position.set(tx, ty + 4.5 * sc, tz);
      dummy.scale.set(sc * 1.12, sc * 0.95, sc * 1.12);
      dummy.updateMatrix();
      canopies.setMatrixAt(i, dummy.matrix);

      collisions.addCylinder({
        id: `bw-tree-${i}`,
        x: tx,
        z: tz,
        radius: 0.42 * sc,
        minY: ty - 0.5,
        maxY: ty + 4.0 * sc,
      });
    });
    trunks.instanceMatrix.needsUpdate = true;
    canopies.instanceMatrix.needsUpdate = true;
    trunks.computeBoundingSphere();
    canopies.computeBoundingSphere();
    group.add(trunks, canopies);

    // Shrubs & Ferns across overgrown courtyard
    const shrubCount = 54;
    const shrubGeo = trackGeo(new THREE.DodecahedronGeometry(0.65, 1));
    const shrubs = new THREE.InstancedMesh(shrubGeo, mats.mossGreen, shrubCount);
    let shrubIdx = 0;
    for (let i = 0; i < shrubCount; i++) {
      const sx = -23.0 + rand() * 73.0;
      const sz = -311.5 + rand() * 39.0;
      if (Math.hypot(sx - 14.0, sz + 292.0) < 8.2 || Math.abs(sx - 34.0) < 4.5) continue;
      const sy = beyondWallsFloorHeight(sx, sz) ?? FLOOR_Y;
      const sc = 0.65 + rand() * 0.95;
      dummy.position.set(sx, sy + 0.25 * sc, sz);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.scale.set(sc * 1.25, sc * 0.72, sc * 1.1);
      dummy.updateMatrix();
      shrubs.setMatrixAt(shrubIdx++, dummy.matrix);
    }
    shrubs.count = shrubIdx;
    shrubs.instanceMatrix.needsUpdate = true;
    shrubs.computeBoundingSphere();
    group.add(shrubs);

    // Grass clusters
    const grassCount = 150;
    const bladeGeo = trackGeo(new THREE.ConeGeometry(0.11, 0.78, 4));
    bladeGeo.translate(0, 0.36, 0);
    const grass = new THREE.InstancedMesh(bladeGeo, mats.grassBlade, grassCount);
    let grassIdx = 0;
    for (let i = 0; i < grassCount; i++) {
      const gx = -24.0 + rand() * 75.0;
      const gz = -312.0 + rand() * 40.0;
      if (Math.hypot(gx - 14.0, gz + 292.0) < 6.0) continue;
      const gy = beyondWallsFloorHeight(gx, gz) ?? FLOOR_Y;
      const sc = 0.7 + rand() * 0.85;
      dummy.position.set(gx, gy - 0.02, gz);
      dummy.rotation.set((rand() - 0.5) * 0.2, rand() * Math.PI * 2, (rand() - 0.5) * 0.2);
      dummy.scale.set(sc, sc * (0.8 + rand() * 0.5), sc);
      dummy.updateMatrix();
      grass.setMatrixAt(grassIdx++, dummy.matrix);
    }
    grass.count = grassIdx;
    grass.instanceMatrix.needsUpdate = true;
    grass.computeBoundingSphere();
    group.add(grass);

    // Weathered slate boulders along outer courtyard perimeter
    const rockSpots: Array<[number, number, number]> = [
      [-23.0, -284.0, 1.1],
      [-5.0, -309.5, 0.95],
      [21.0, -309.0, 1.2],
      [50.0, -283.0, 1.05],
      [-18.0, -273.5, 0.9],
      [41.5, -308.0, 1.15],
    ];
    const rockGeo = trackGeo(new THREE.DodecahedronGeometry(1.0, 0));
    const rocks = new THREE.InstancedMesh(rockGeo, mats.rockSlate, rockSpots.length);
    rockSpots.forEach(([rx, rz, sc], i) => {
      const ry = beyondWallsFloorHeight(rx, rz) ?? FLOOR_Y;
      dummy.position.set(rx, ry + 0.35 * sc, rz);
      dummy.rotation.set(rand(), rand() * Math.PI, rand());
      dummy.scale.set(sc * 1.25, sc * 0.75, sc * 1.1);
      dummy.updateMatrix();
      rocks.setMatrixAt(i, dummy.matrix);
      collisions.addCylinder({
        id: `bw-rock-${i}`,
        x: rx,
        z: rz,
        radius: 0.9 * sc,
        minY: ry - 0.4,
        maxY: ry + 1.2 * sc,
      });
    });
    rocks.instanceMatrix.needsUpdate = true;
    rocks.computeBoundingSphere();
    group.add(rocks);
  }

  // =========================================================================
  // 4. AREA C: THE COLLAPSED TRANSIT NETWORK (Elevated Viaduct & Chasm)
  // =========================================================================
  addBox('bw-c-wall-w', -34.4, FLOOR_Y + 2.0, -335.0, 0.9, 4.4, 42.4, mats.concreteDark, true);
  addBox('bw-c-wall-n-w', -10.0, FLOOR_Y + 2.0, -356.4, 48.2, 4.4, 0.9, mats.concreteDark, true);
  addBox('bw-c-wall-n-e', 39.0, FLOOR_Y + 2.0, -356.4, 26.2, 4.4, 0.9, mats.concreteDark, true);
  addBox('bw-c-wall-s-e', 39.0, FLOOR_Y + 2.0, -313.6, 26.2, 4.4, 0.9, mats.concreteDark, true);

  // Chasm safety railings (leaving x = 14 / 26 open ONLY at bridge slot z = -337..-331)
  addBox('bw-c-rail-wn', 13.85, FLOOR_Y + 0.7, -322.5, 0.3, 1.4, 17.0, mats.steelBrushed, true);
  addBox('bw-c-rail-ws', 13.85, FLOOR_Y + 0.7, -346.5, 0.3, 1.4, 19.0, mats.steelBrushed, true);
  addBox('bw-c-rail-en', 26.15, FLOOR_Y + 0.7, -322.5, 0.3, 1.4, 17.0, mats.steelBrushed, true);
  addBox('bw-c-rail-es', 26.15, FLOOR_Y + 0.7, -346.5, 0.3, 1.4, 19.0, mats.steelBrushed, true);

  // East Exit Gate to Area D (x = 52.0, open at z = -341..-333)
  addBox('bw-cd-wall-n', 52.0, FLOOR_Y + 2.4, -348.5, 0.9, 5.2, 15.0, mats.concreteDark, true);
  addBox('bw-cd-wall-s', 52.0, FLOOR_Y + 2.4, -323.5, 0.9, 5.2, 19.0, mats.concreteDark, true);
  addBox('bw-cd-lintel', 52.0, FLOOR_Y + 5.2, -337.0, 1.1, 1.2, 8.8, mats.steelDark, false);

  // Overhead Broken Monorail Viaduct Piers & Snapped Deck Segments (y = 7.4)
  for (const px of [-26.0, -10.0, 6.0, 32.0, 44.0]) {
    addBox(`bw-c-pier-${px}`, px, FLOOR_Y + 3.2, -334.0, 1.6, 6.4, 2.2, mats.concreteDark, true, false, true);
  }
  // West overhead intact monorail beam (x = -32..10)
  addBox('bw-c-viaduct-w', -11.0, FLOOR_Y + 6.6, -334.0, 42.0, 1.1, 4.4, mats.concreteWeathered, false);
  // East overhead broken beam (x = 29..50)
  addBox('bw-c-viaduct-e', 39.5, FLOOR_Y + 6.6, -334.0, 21.0, 1.1, 4.4, mats.concreteWeathered, false);
  // Tilted fallen transit car hull on West platform (x = -21, z = -345)
  {
    const car = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(10.5, 2.8, 3.4)), mats.steelRusted);
    car.position.set(-20.5, FLOOR_Y + 1.45, -345.5);
    car.rotation.set(0.06, 0.24, -0.09);
    car.castShadow = true;
    car.receiveShadow = true;
    group.add(car);
    addBox('bw-c-car-col', -20.5, FLOOR_Y + 1.4, -345.5, 10.2, 2.6, 3.6, mats.steelRusted, true);
  }

  // =========================================================================
  // 5. AREA D: THE EXTERIOR POWER STATION (Cooling Towers & Substation)
  // =========================================================================
  addBox('bw-d-wall-e', 98.4, FLOOR_Y + 2.4, -337.0, 0.9, 5.2, 50.4, mats.concreteDark, true);
  addBox('bw-d-wall-s', 75.0, FLOOR_Y + 2.4, -311.6, 46.4, 5.2, 0.9, mats.concreteDark, true);
  // North cliff edge parapet overlooking Area E chasm (leaving x = 66.5..73.5 open for Tether launch!)
  addBox('bw-d-rail-nw', 59.25, FLOOR_Y + 0.7, -361.8, 14.5, 1.4, 0.35, mats.steelBrushed, true);
  addBox('bw-d-rail-ne', 85.75, FLOOR_Y + 0.7, -361.8, 24.5, 1.4, 0.35, mats.steelBrushed, true);

  // Twin Hyperbolic Cooling Towers on east edge (x = 89.5, z = -322 & z = -350)
  for (const [tx, tz, idx] of [
    [89.5, -322.0, 1],
    [89.5, -350.0, 2],
  ] as const) {
    const towerLower = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(4.2, 5.4, 10.0, 16, 1, true)),
      mats.concreteWeathered
    );
    towerLower.position.set(tx, FLOOR_Y + 5.0, tz);
    towerLower.castShadow = true;
    towerLower.receiveShadow = true;
    group.add(towerLower);

    const towerUpper = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(4.8, 4.2, 8.0, 16, 1, true)),
      mats.concreteDark
    );
    towerUpper.position.set(tx, FLOOR_Y + 14.0, tz);
    group.add(towerUpper);

    const collar = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(4.5, 0.25, 8, 24)), mats.steelDark);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(tx, FLOOR_Y + 18.0, tz);
    group.add(collar);

    collisions.addCylinder({
      id: `bw-cooling-tower-${idx}`,
      x: tx,
      z: tz,
      radius: 5.3,
      minY: FLOOR_Y - 0.5,
      maxY: FLOOR_Y + 16.0,
    });
  }

  // Outdoor Substation Transformer Banks
  addBox('bw-d-xfmr-1', 60.0, FLOOR_Y + 1.5, -322.5, 4.4, 3.0, 3.4, mats.steelDark, true, false, true);
  addBox('bw-d-xfmr-2', 74.0, FLOOR_Y + 1.5, -322.5, 4.4, 3.0, 3.4, mats.steelDark, true, false, true);

  // =========================================================================
  // 6. AREA E: THE OBSERVATION PLATFORM GUARDRAILS & LEVEL 9 GATEWAY
  // =========================================================================
  // South Terrace (y = 2.0, x = 62..78, z = -374..-366): side guardrails
  addBox('bw-e1-rail-w', 62.15, 2.65, -370.0, 0.3, 1.3, 8.0, mats.steelBrushed, true);
  addBox('bw-e1-rail-e', 77.85, 2.65, -370.0, 0.3, 1.3, 8.0, mats.steelBrushed, true);

  // Mid Terrace (y = 5.0, x = 54..84, z = -388..-379): side guardrails
  addBox('bw-e2-rail-w', 54.15, 5.65, -383.5, 0.3, 1.3, 9.0, mats.steelBrushed, true);
  addBox('bw-e2-rail-e', 83.85, 5.65, -383.5, 0.3, 1.3, 9.0, mats.steelBrushed, true);

  // Upper Observation Deck (y = 8.0, x = 52..86, z = -406..-393): guardrails & Level 9 portal
  addBox('bw-e3-rail-e', 85.85, 8.65, -399.5, 0.3, 1.3, 13.0, mats.steelBrushed, true);
  // West rail open at z = -400..-393 for Return Skybridge exit
  addBox('bw-e3-rail-ws', 52.15, 8.65, -403.0, 0.3, 1.3, 6.0, mats.steelBrushed, true);
  // North parapet flanking Level 9 portal (open x = 64..72)
  addBox('bw-e3-wall-nw', 58.0, 9.2, -406.0, 12.0, 2.4, 0.6, mats.concreteDark, true);
  addBox('bw-e3-wall-ne', 79.0, 9.2, -406.0, 14.0, 2.4, 0.6, mats.concreteDark, true);
  addBox('bw-e3-l9-lintel', 68.0, 12.6, -406.0, 10.6, 1.1, 1.1, mats.steelDark, false);

  // Level 9 Threshold Vestibule Walls: THE LAST EXPERIMENT
  addBox('bw-l9-wall-w', 62.6, 10.2, -410.0, 0.8, 4.4, 8.4, mats.originMonolith, true);
  addBox('bw-l9-wall-e', 73.4, 10.2, -410.0, 0.8, 4.4, 8.4, mats.originMonolith, true);
  addBox('bw-l9-wall-n', 68.0, 10.2, -414.2, 11.4, 4.4, 0.8, mats.originMonolith, true);
  const l9FrameTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(8.8, 0.32, 0.32)), cyanTrimMat);
  l9FrameTop.position.set(68.0, 12.05, -406.0);
  group.add(l9FrameTop);
  pulsingMeshes.push({ mesh: l9FrameTop, mat: cyanTrimMat, baseIntensity: 1.35 });

  // =========================================================================
  // 7. DISTANT LANDMARKS & HORIZON SILHOUETTES (LONG OUTDOOR SIGHTLINES)
  // =========================================================================
  {
    const rand = seededRandom(4242);
    const towerSpots: Array<[number, number, number, number, number]> = [
      [-85, -445, 16, 48, 14],
      [-45, -475, 22, 68, 18],
      [-5, -510, 28, 92, 24],
      [42, -485, 24, 78, 20],
      [70, -525, 34, 118, 28],
      [115, -470, 20, 62, 16],
      [148, -430, 18, 52, 14],
      [-110, -385, 18, 44, 16],
      [145, -345, 18, 48, 16],
    ];
    for (const [lx, lz, lw, lh, ld] of towerSpots) {
      const m = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(lw, lh, ld)), mats.concreteDark);
      m.position.set(lx, -18.0 + lh / 2, lz);
      group.add(m);
      const beaconBand = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(lw + 0.4, 0.65, ld + 0.4)),
        rand() > 0.35 ? cyanTrimMat : amberAlertMat
      );
      beaconBand.position.set(lx, -18.0 + lh - 3.2, lz);
      group.add(beaconBand);
    }

    // Broken distant horizon highway arch across northern canyon
    const archSpan = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(110, 3.2, 6.0)), mats.concreteWeathered);
    archSpan.position.set(16, 12.5, -448);
    group.add(archSpan);
    for (const ax of [-28, 4, 36, 62]) {
      const pier = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.8, 32, 4.4)), mats.concreteDark);
      pier.position.set(ax, -3.5, -448);
      group.add(pier);
    }
  }

  // Subtle outdoor wind dust motes across Level 8
  {
    const rand = seededRandom(7731);
    const count = 240;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = -36 + rand() * 136;
      positions[i * 3 + 1] = 2.0 + rand() * 14.0;
      positions[i * 3 + 2] = -412 + rand() * 172;
    }
    const dustGeo = trackGeo(new THREE.BufferGeometry());
    dustGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const dustMat = new THREE.PointsMaterial({
      color: 0xdff6ff,
      size: 0.16,
      transparent: true,
      opacity: 0.42,
      sizeAttenuation: true,
    });
    localMaterials.push(dustMat);
    const dust = new THREE.Points(dustGeo, dustMat);
    group.add(dust);
  }

  return group;
}
