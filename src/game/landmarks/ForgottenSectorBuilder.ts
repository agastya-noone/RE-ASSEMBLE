import * as THREE from 'three';
import type { WorldMaterials } from '../materials';
import { CollisionWorld, groundHeightAt } from '../physics';
import type { GeoTracker, PulsingMeshEntry } from './shared';

export function buildForgottenSectorArchitecture(
  mats: WorldMaterials,
  collisions: CollisionWorld,
  trackGeo: GeoTracker,
  localMaterials: THREE.Material[],
  pulsingMeshes: PulsingMeshEntry[]
): THREE.Group {
  const sectorGroup = new THREE.Group();
  sectorGroup.name = 'ForgottenSectorStatic';
  const FLOOR_Y = -3.6;

  const addBoxWall = (
    id: string,
    cx: number,
    cy: number,
    cz: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    collide = true,
    walkable = false
  ) => {
    const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
    mesh.position.set(cx, cy, cz);
    mesh.castShadow = h > 1.0 && h < 8.0;
    mesh.receiveShadow = true;
    sectorGroup.add(mesh);

    if (collide) {
      collisions.addBox({
        id,
        minX: cx - w * 0.5,
        maxX: cx + w * 0.5,
        minY: cy - h * 0.5,
        maxY: cy + h * 0.5,
        minZ: cz - d * 0.5,
        maxZ: cz + d * 0.5,
        walkable,
      });
    }
    return mesh;
  };

  // Helper for angled walkable ramps matching groundHeightAt slopes
  const addSlopedRamp = (
    ax: number,
    ay: number,
    bx: number,
    by: number,
    cz: number,
    widthZ: number
  ) => {
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);

    const slab = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(len + 0.4, 0.36, widthZ)), mats.concreteDark);
    slab.position.set((ax + bx) * 0.5, (ay + by) * 0.5 - 0.16, cz);
    slab.rotation.z = angle;
    slab.receiveShadow = true;
    sectorGroup.add(slab);

    // Side safety curbs along ramp
    const curbGeo = trackGeo(new THREE.BoxGeometry(len + 0.3, 0.28, 0.24));
    for (const side of [-1, 1]) {
      const curb = new THREE.Mesh(curbGeo, mats.industrialYellow);
      curb.position.set((ax + bx) * 0.5, (ay + by) * 0.5 + 0.12, cz + side * (widthZ * 0.5 - 0.14));
      curb.rotation.z = angle;
      curb.receiveShadow = true;
      sectorGroup.add(curb);
    }

    // Tread ribs across ramp for industrial visual detail
    const ribGeo = trackGeo(new THREE.BoxGeometry(0.16, 0.05, widthZ - 0.6));
    const ribCount = Math.floor(len / 1.35);
    for (let i = 1; i < ribCount; i++) {
      const t = i / ribCount;
      const rx = THREE.MathUtils.lerp(ax, bx, t);
      const ry = THREE.MathUtils.lerp(ay, by, t);
      const rib = new THREE.Mesh(ribGeo, mats.steelDark);
      rib.position.set(rx, ry + 0.01, cz);
      rib.rotation.z = angle;
      sectorGroup.add(rib);
    }
  };

  // =========================================================================
  // 1. SUBSTATION NORTH APPROACH & DESCENT BULKHEAD PORTAL (x = -24, z = -27.5)
  // =========================================================================
  // Approach paving linking Substation 02 north edge (-18..-24, -27.5)
  const apronY = 0.15;
  addBoxWall('fs-entry-apron', -21.0, apronY - 0.15, -27.5, 6.4, 0.3, 5.4, mats.concreteWeathered, false);

  // Subtle connecting paving from Substation north-east exit (-17.5, -24.5) to Descent landing
  const stepStoneGeo = trackGeo(new THREE.BoxGeometry(3.6, 0.14, 1.4));
  for (let i = 0; i < 3; i++) {
    const t = (i + 0.5) / 3;
    const sx = THREE.MathUtils.lerp(-17.8, -20.5, t);
    const sz = THREE.MathUtils.lerp(-24.8, -27.5, t);
    const sy = groundHeightAt(sx, sz);
    const slab = new THREE.Mesh(stepStoneGeo, mats.concreteWeathered);
    slab.position.set(sx, sy + 0.02, sz);
    slab.rotation.y = 0.65;
    slab.receiveShadow = true;
    sectorGroup.add(slab);
  }

  // Heavy Sector 04 Bulkhead Frame at x = -24.0, z = -27.5 (open doorway z = -29.6..-25.4)
  addBoxWall('fs-bulkhead-n', -24.0, apronY + 1.8, -30.4, 1.1, 3.8, 1.5, mats.originMonolith, true);
  addBoxWall('fs-bulkhead-s', -24.0, apronY + 1.8, -24.6, 1.1, 3.8, 1.5, mats.originMonolith, true);
  // Overhead lintel high enough (y = +3.55) to stay clear of camera
  addBoxWall('fs-bulkhead-top', -24.0, apronY + 4.1, -27.5, 1.25, 1.1, 7.6, mats.steelDark, false);

  // =========================================================================
  // 2. AREA 1: THE DESCENT (x = -24 -> -35 ramp, -35..-37 flat landing, z = -30.2..-24.8)
  // =========================================================================
  addSlopedRamp(-24.0, 0.15, -35.0, FLOOR_Y, -27.5, 5.4);
  addBoxWall('fs-descent-landing', -36.0, FLOOR_Y - 0.25, -27.5, 2.4, 0.5, 5.8, mats.concreteWeathered, false);

  // Stepped concrete retaining walls flanking The Descent
  addBoxWall('fs-descent-wall-n', -30.5, -0.5, -30.65, 13.6, 5.8, 0.85, mats.concreteDark, true);
  addBoxWall('fs-descent-wall-s', -30.5, -0.5, -24.35, 13.6, 5.8, 0.85, mats.concreteDark, true);

  // Industrial ceiling cross-ribs along The Descent
  const ribSpanGeo = trackGeo(new THREE.BoxGeometry(0.45, 0.45, 7.1));
  for (const rx of [-27.2, -31.0, -34.8]) {
    const ry = groundHeightAt(rx, -27.5) + 4.8;
    const rib = new THREE.Mesh(ribSpanGeo, mats.steelDark);
    rib.position.set(rx, ry, -27.5);
    sectorGroup.add(rib);
  }

  // =========================================================================
  // 3. AREA 2: MAINTENANCE CORRIDOR (x = -37 -> -56, z = -30.5..-24.5, y = -3.6)
  // =========================================================================
  // Corridor Doorway Bulkhead at x = -37.2 (open doorway z = -29.6..-25.4)
  addBoxWall('fs-door1-frame-n', -37.2, FLOOR_Y + 2.4, -30.35, 0.9, 5.0, 1.4, mats.concreteDark, true);
  addBoxWall('fs-door1-frame-s', -37.2, FLOOR_Y + 2.4, -24.65, 0.9, 5.0, 1.4, mats.concreteDark, true);
  addBoxWall('fs-door1-lintel', -37.2, FLOOR_Y + 5.2, -27.5, 1.0, 1.1, 7.2, mats.steelDark, false);

  // Corridor floor deck & grated walkway
  addBoxWall('fs-corridor-floor', -46.5, FLOOR_Y - 0.25, -27.5, 19.4, 0.5, 6.4, mats.concreteWeathered, false);
  const grateDeck = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(18.6, 0.04, 2.2)),
    mats.steelDark
  );
  grateDeck.position.set(-46.5, FLOOR_Y + 0.02, -27.5);
  grateDeck.receiveShadow = true;
  sectorGroup.add(grateDeck);

  // Corridor North & South Retaining Walls
  addBoxWall('fs-corr-wall-n', -46.5, FLOOR_Y + 2.8, -30.9, 19.4, 5.8, 0.85, mats.concreteDark, true);
  addBoxWall('fs-corr-wall-s', -46.5, FLOOR_Y + 2.8, -24.1, 19.4, 5.8, 0.85, mats.concreteDark, true);

  // Subterranean structural chasm piers under west half of Corridor (x < -50)
  for (const px of [-51.5, -55.5]) {
    for (const pz of [-30.3, -24.7]) {
      const pier = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.4, 15.0, 1.4)), mats.concreteDark);
      pier.position.set(px, FLOOR_Y - 7.5, pz);
      sectorGroup.add(pier);
    }
  }

  // Corridor wall pipe bundles & overhead ribs
  const corrPipeGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 18.4, 10));
  corrPipeGeo.rotateZ(Math.PI / 2);
  for (const side of [-1, 1]) {
    for (const py of [FLOOR_Y + 1.4, FLOOR_Y + 2.1]) {
      const pipe = new THREE.Mesh(corrPipeGeo, py > FLOOR_Y + 1.8 ? mats.industrialTeal : mats.steelRusted);
      pipe.position.set(-46.5, py, -27.5 + side * 3.15);
      sectorGroup.add(pipe);
    }
  }

  for (let rx = -39.5; rx >= -54.5; rx -= 3.8) {
    const arch = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 0.45, 7.2)), mats.steelDark);
    arch.position.set(rx, FLOOR_Y + 5.65, -27.5);
    sectorGroup.add(arch);
  }

  // =========================================================================
  // 4. AREA 3: THE MACHINE HALL (x = -56 -> -76, z = -39.5..-20.5, y = -3.6)
  // =========================================================================
  // East Hall Deck (x = -62.4..-56.0, z = -39.5..-20.5)
  addBoxWall('fs-hall-east-floor', -59.2, FLOOR_Y - 0.3, -30.0, 6.5, 0.6, 19.2, mats.concreteWeathered, false);
  // West Hall Deck (x = -76.0..-67.4, z = -39.5..-20.5)
  addBoxWall('fs-hall-west-floor', -71.7, FLOOR_Y - 0.3, -30.0, 8.7, 0.6, 19.2, mats.concreteWeathered, false);

  // Chasm trench side curbs & magnetic guide rails spanning x = -67.4..-62.4
  const chasmEdgeMat = mats.industrialYellow.clone();
  chasmEdgeMat.polygonOffset = true;
  chasmEdgeMat.polygonOffsetFactor = -1;
  localMaterials.push(chasmEdgeMat);

  for (const ex of [-62.5, -67.3]) {
    const strip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.04, 18.4)), chasmEdgeMat);
    strip.position.set(ex, FLOOR_Y + 0.03, -30.0);
    sectorGroup.add(strip);
  }
  // Chasm deep floor frame & cross-beams at y = -10.8 (visibly deep chasm pit)
  addBoxWall('fs-hall-chasm-pit', -64.9, -11.3, -30.0, 5.4, 0.6, 19.2, mats.concreteDark, false);
  const crossGirderGeo = trackGeo(new THREE.BoxGeometry(5.2, 0.45, 0.65));
  for (const gz of [-23.5, -31.0, -37.0]) {
    const g = new THREE.Mesh(crossGirderGeo, mats.steelRusted);
    g.position.set(-64.9, -6.2, gz);
    sectorGroup.add(g);
  }

  // East Chasm Safety Barrier leaving a clear 4.2m bridge opening at z = -33.1..-28.9
  addBoxWall('fs-chasm-guard-n', -62.35, FLOOR_Y + 0.55, -36.3, 0.25, 1.1, 6.2, mats.steelDark, true);
  addBoxWall('fs-chasm-guard-s', -62.35, FLOOR_Y + 0.55, -24.8, 0.25, 1.1, 7.8, mats.steelDark, true);
  addBoxWall('fs-chasm-guard-wn', -67.45, FLOOR_Y + 0.55, -36.3, 0.25, 1.1, 6.2, mats.steelDark, true);
  addBoxWall('fs-chasm-guard-ws', -67.45, FLOOR_Y + 0.55, -24.8, 0.25, 1.1, 7.8, mats.steelDark, true);

  // Support chasm under-piers for Machine Hall
  for (const [px, pz] of [
    [-58.5, -21.5],
    [-58.5, -38.5],
    [-74.5, -21.5],
    [-74.5, -38.5],
  ]) {
    const pier = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.8, 15.0, 1.8)), mats.concreteDark);
    pier.position.set(px, FLOOR_Y - 7.5, pz);
    sectorGroup.add(pier);
  }

  // Machine Hall Outer Walls (East wall leaves Corridor portal open at z = -30.0..-25.0)
  addBoxWall('fs-hall-wall-es', -56.0, FLOOR_Y + 3.2, -22.75, 0.9, 6.6, 4.5, mats.concreteDark, true);
  addBoxWall('fs-hall-wall-en', -56.0, FLOOR_Y + 3.2, -34.75, 0.9, 6.6, 9.5, mats.concreteDark, true);
  addBoxWall('fs-hall-wall-s', -66.0, FLOOR_Y + 3.2, -20.2, 20.6, 6.6, 0.9, mats.concreteDark, true);
  addBoxWall('fs-hall-wall-w', -76.2, FLOOR_Y + 3.2, -30.0, 0.9, 6.6, 19.8, mats.concreteDark, true);
  // North Wall leaves Power Transfer gateway open at x = -73.2..-67.8
  addBoxWall('fs-hall-wall-nw', -74.7, FLOOR_Y + 3.2, -39.7, 3.0, 6.6, 0.9, mats.concreteDark, true);
  addBoxWall('fs-hall-wall-ne', -61.8, FLOOR_Y + 3.2, -39.7, 12.0, 6.6, 0.9, mats.concreteDark, true);

  // Overhead Machine Hall Crane Girders (high at +7.4m above floor so camera stays unrestricted)
  for (const gx of [-60.5, -69.5]) {
    const craneBeam = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.65, 0.75, 18.8)),
      mats.industrialYellow
    );
    craneBeam.position.set(gx, FLOOR_Y + 7.4, -30.0);
    sectorGroup.add(craneBeam);
  }

  // Monumental Stalled Drive Press Assembly on West Machine Deck (-73.2, FLOOR_Y, -28.0)
  const machineGroup = new THREE.Group();
  machineGroup.position.set(-73.2, FLOOR_Y, -28.0);

  const mBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.6, 0.55, 4.4)), mats.concreteDark);
  mBase.position.y = 0.27;
  mBase.receiveShadow = true;
  mBase.castShadow = true;
  machineGroup.add(mBase);

  for (const sz of [-1.75, 1.75]) {
    const stanchion = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.6, 4.4, 0.85)), mats.industrialTeal);
    stanchion.position.set(-0.2, 2.5, sz);
    stanchion.castShadow = true;
    machineGroup.add(stanchion);
  }
  const crownBeam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.0, 0.9, 4.5)), mats.steelDark);
  crownBeam.position.set(-0.2, 5.05, 0);
  crownBeam.castShadow = true;
  machineGroup.add(crownBeam);

  // Stationary Stator Housing + Copper Coils awaiting Rotor Coupling
  const statorRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.15, 0.22, 10, 24)), mats.steelBrushed);
  statorRing.rotation.y = Math.PI / 2;
  statorRing.position.set(0.75, 2.25, 0);
  machineGroup.add(statorRing);

  const coilBank = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.65, 0.65, 1.6, 16)), mats.copperCoil);
  coilBank.rotation.z = Math.PI / 2;
  coilBank.position.set(-0.65, 2.25, 0);
  machineGroup.add(coilBank);

  sectorGroup.add(machineGroup);
  collisions.addBox({
    id: 'fs-drive-press-machine',
    minX: -75.0,
    maxX: -71.4,
    minY: FLOOR_Y,
    maxY: FLOOR_Y + 5.6,
    minZ: -30.3,
    maxZ: -25.7,
  });

  // =========================================================================
  // 5. AREA 4: POWER TRANSFER CHAMBER (x = -74 -> -51, z = -50..-39.5, y = -3.6)
  // =========================================================================
  addBoxWall('fs-ptc-floor', -62.5, FLOOR_Y - 0.3, -44.75, 23.4, 0.6, 10.8, mats.concreteWeathered, false);
  // Connecting neck between Machine Hall and Power Transfer Chamber
  addBoxWall('fs-ptc-neck-floor', -70.5, FLOOR_Y - 0.3, -40.0, 6.2, 0.6, 1.4, mats.concreteWeathered, false);

  // Chamber Perimeter Walls
  addBoxWall('fs-ptc-wall-w', -74.2, FLOOR_Y + 3.0, -44.75, 0.9, 6.2, 11.2, mats.concreteDark, true);
  addBoxWall('fs-ptc-wall-n', -62.5, FLOOR_Y + 3.0, -50.2, 23.8, 6.2, 0.9, mats.concreteDark, true);
  // Close south-east edge between Machine Hall east wall (-55.8) and Terminal Chamber doorway (-50.8)
  addBoxWall('fs-ptc-wall-se', -53.4, FLOOR_Y + 3.0, -39.25, 5.6, 6.2, 0.9, mats.concreteDark, true);
  // East wall leaves Terminal Chamber portal open at z = -43.7..-38.4
  addBoxWall('fs-ptc-wall-en', -50.8, FLOOR_Y + 3.0, -47.0, 0.9, 6.2, 6.6, mats.concreteDark, true);
  addBoxWall('fs-ptc-wall-es', -50.8, FLOOR_Y + 3.0, -38.9, 0.9, 6.2, 1.5, mats.concreteDark, true);

  // Heavy High-Voltage Capacitor Banks inside Power Transfer Chamber
  const capPositions: [number, number][] = [
    [-71.6, -45.0],
    [-71.6, -48.0],
    [-64.5, -48.2],
    [-55.5, -48.2],
  ];
  const capBodyGeo = trackGeo(new THREE.CylinderGeometry(0.85, 0.95, 3.2, 14));
  const capRingGeo = trackGeo(new THREE.TorusGeometry(0.92, 0.08, 8, 20));
  capRingGeo.rotateX(Math.PI / 2);
  capPositions.forEach(([cx, cz], idx) => {
    const capGroup = new THREE.Group();
    capGroup.position.set(cx, FLOOR_Y, cz);
    const body = new THREE.Mesh(capBodyGeo, mats.steelDark);
    body.position.y = 1.6;
    body.castShadow = true;
    const band = new THREE.Mesh(capRingGeo, mats.copperCoil);
    band.position.y = 2.4;
    capGroup.add(body, band);
    sectorGroup.add(capGroup);

    collisions.addCylinder({
      id: `fs-ptc-cap-${idx}`,
      x: cx,
      z: cz,
      radius: 1.05,
      minY: FLOOR_Y,
      maxY: FLOOR_Y + 3.4,
    });
  });

  // Support piers beneath Power Transfer Chamber
  for (const [px, pz] of [
    [-72.0, -49.0],
    [-62.5, -49.0],
    [-53.0, -49.0],
  ]) {
    const pier = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.7, 15.0, 1.7)), mats.concreteDark);
    pier.position.set(px, FLOOR_Y - 7.5, pz);
    sectorGroup.add(pier);
  }

  // =========================================================================
  // 6. AREA 5: THE FORGOTTEN TERMINAL (x = -48 -> -28, z = -45..-35.5, y = -3.6)
  // =========================================================================
  // Passage neck between Power Transfer and Terminal Chamber (-51..-48, -44.2..-37.8)
  addBoxWall('fs-term-neck-floor', -49.5, FLOOR_Y - 0.3, -41.0, 3.4, 0.6, 6.4, mats.concreteWeathered, false);
  addBoxWall('fs-term-neck-n', -49.5, FLOOR_Y + 3.0, -44.4, 3.6, 6.2, 0.85, mats.concreteDark, true);
  addBoxWall('fs-term-neck-s', -49.5, FLOOR_Y + 3.0, -38.1, 3.6, 6.2, 0.85, mats.concreteDark, true);

  // Main Terminal Sanctuary Floor
  addBoxWall('fs-term-floor', -38.0, FLOOR_Y - 0.3, -40.25, 20.4, 0.6, 9.8, mats.concreteWeathered, false);
  // Retaining walls around Forgotten Terminal
  addBoxWall('fs-term-wall-n', -38.0, FLOOR_Y + 3.0, -45.25, 20.4, 6.2, 0.85, mats.concreteDark, true);
  addBoxWall('fs-term-wall-s', -38.0, FLOOR_Y + 3.0, -35.25, 20.4, 6.2, 0.85, mats.concreteDark, true);
  addBoxWall('fs-term-wall-ws', -48.1, FLOOR_Y + 3.0, -36.7, 0.9, 6.2, 3.4, mats.concreteDark, true);
  // East wall leaves Ascent Exit open at z = -42.6..-38.4
  addBoxWall('fs-term-wall-en', -27.9, FLOOR_Y + 3.0, -44.1, 0.9, 6.2, 2.8, mats.concreteDark, true);
  addBoxWall('fs-term-wall-es', -27.9, FLOOR_Y + 3.0, -36.8, 0.9, 6.2, 3.1, mats.concreteDark, true);

  // Stepped Central Research Dais (-37.5, FLOOR_Y, -40.5)
  const dais1 = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(3.2, 3.6, 0.3, 12)),
    mats.originMonolith
  );
  dais1.position.set(-37.5, FLOOR_Y + 0.15, -40.5);
  dais1.receiveShadow = true;
  sectorGroup.add(dais1);

  const dais2 = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(2.3, 2.5, 0.3, 12)),
    mats.steelDark
  );
  dais2.position.set(-37.5, FLOOR_Y + 0.45, -40.5);
  dais2.receiveShadow = true;
  sectorGroup.add(dais2);

  collisions.addCylinder({
    id: 'fs-terminal-dais-step1',
    x: -37.5,
    z: -40.5,
    radius: 3.4,
    minY: FLOOR_Y - 0.2,
    maxY: FLOOR_Y + 0.3,
    walkable: true,
  });
  collisions.addCylinder({
    id: 'fs-terminal-dais-step2',
    x: -37.5,
    z: -40.5,
    radius: 2.35,
    minY: FLOOR_Y - 0.2,
    maxY: FLOOR_Y + 0.6,
    walkable: true,
  });

  // =========================================================================
  // 7. SURFACE ASCENT EXIT RAMP (-28 -> -17.5, z = -40.5, y: -3.6 -> surface)
  // =========================================================================
  const exitSurfaceY = groundHeightAt(-17.5, -40.5);
  addSlopedRamp(-28.0, FLOOR_Y, -17.5, exitSurfaceY, -40.5, 4.6);

  // Ascent retaining side walls
  addBoxWall('fs-ascent-wall-n', -22.75, -1.1, -43.1, 10.6, 5.4, 0.8, mats.concreteDark, true);
  addBoxWall('fs-ascent-wall-s', -22.75, -1.1, -37.9, 10.6, 5.4, 0.8, mats.concreteDark, true);

  // Non-shadow atmospheric industrial fill lights inside subterranean chambers
  const fillLightConfigs: Array<[number, number, number, number, number, number]> = [
    [-46.5, FLOOR_Y + 4.2, -27.5, 0x5be3ff, 1.4, 22],
    [-66.5, FLOOR_Y + 4.8, -30.0, 0x7dd3fc, 1.8, 28],
    [-62.0, FLOOR_Y + 4.5, -44.5, 0x38bdf8, 1.6, 26],
    [-37.5, FLOOR_Y + 4.2, -40.5, 0x67e8f9, 1.7, 24],
  ];
  fillLightConfigs.forEach(([lx, ly, lz, color, intensity, distance]) => {
    const light = new THREE.PointLight(color, intensity, distance, 1.8);
    light.position.set(lx, ly, lz);
    sectorGroup.add(light);
  });

  // Pulsing safety beacon bollards flanking Surface Ascent Exit (-17.6, -40.5)
  const exitBeaconMat = mats.cyanBeacon.clone();
  localMaterials.push(exitBeaconMat);
  for (const side of [-1, 1]) {
    const bx = -17.6;
    const bz = -40.5 + side * 2.2;
    const by = groundHeightAt(bx, bz);
    const post = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.16, 1.3, 10)), mats.steelDark);
    post.position.set(bx, by + 0.65, bz);
    const globe = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.16, 10, 8)), exitBeaconMat);
    globe.position.set(bx, by + 1.35, bz);
    sectorGroup.add(post, globe);
    pulsingMeshes.push({ mesh: globe, mat: exitBeaconMat, baseIntensity: 1.5 });
  }

  return sectorGroup;
}
