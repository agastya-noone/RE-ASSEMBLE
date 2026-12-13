import * as THREE from 'three';
import type { WorldMaterials } from '../materials';
import { CollisionWorld, groundHeightAt } from '../physics';
import type { GeoTracker, PulsingMeshEntry } from './shared';

export function buildPowerSurgeArchitecture(
  mats: WorldMaterials,
  collisions: CollisionWorld,
  trackGeo: GeoTracker,
  localMaterials: THREE.Material[],
  pulsingMeshes: PulsingMeshEntry[]
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'PowerSurgeStatic';

  const FLOOR_Y = 0.25;
  const OBS_Y = 2.65;

  const amberStripMat = mats.amberBeacon.clone();
  localMaterials.push(amberStripMat);

  const obsGlassMat = new THREE.MeshStandardMaterial({
    color: 0x6ad6e6,
    metalness: 0.15,
    roughness: 0.18,
    transparent: true,
    opacity: 0.36,
    emissive: 0x0b3642,
    emissiveIntensity: 0.35,
  });
  localMaterials.push(obsGlassMat);

  const addBox = (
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
    mesh.castShadow = h > 0.9 && h < 8.5;
    mesh.receiveShadow = true;
    group.add(mesh);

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

  const addSlopedRampX = (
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

    const slab = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(len + 0.35, 0.38, widthZ)), mats.concreteDark);
    slab.position.set((ax + bx) * 0.5, (ay + by) * 0.5 - 0.18, cz);
    slab.rotation.z = angle;
    slab.receiveShadow = true;
    group.add(slab);

    const curbGeo = trackGeo(new THREE.BoxGeometry(len + 0.25, 0.26, 0.24));
    for (const side of [-1, 1]) {
      const curb = new THREE.Mesh(curbGeo, mats.industrialYellow);
      curb.position.set((ax + bx) * 0.5, (ay + by) * 0.5 + 0.11, cz + side * (widthZ * 0.5 - 0.14));
      curb.rotation.z = angle;
      curb.receiveShadow = true;
      group.add(curb);
    }

    const ribGeo = trackGeo(new THREE.BoxGeometry(0.16, 0.05, widthZ - 0.55));
    const ribCount = Math.max(3, Math.floor(len / 1.3));
    for (let i = 1; i < ribCount; i++) {
      const t = i / ribCount;
      const rx = THREE.MathUtils.lerp(ax, bx, t);
      const ry = THREE.MathUtils.lerp(ay, by, t);
      const rib = new THREE.Mesh(ribGeo, mats.steelDark);
      rib.position.set(rx, ry + 0.015, cz);
      rib.rotation.z = angle;
      group.add(rib);
    }
  };

  // =========================================================================
  // 0. CONNECTOR ROAD FROM LEVEL 4 ASCENT / ORIGIN PLAZA -> AREA A (z = -43.5)
  // =========================================================================
  const pathSlabGeo = trackGeo(new THREE.BoxGeometry(3.2, 0.12, 4.2));
  const bollardPoleGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.1, 0.65, 8));
  const bollardCapGeo = trackGeo(new THREE.SphereGeometry(0.09, 8, 6));
  for (const [ax, az, bx, bz, steps] of [
    [-16.2, -40.8, 0.5, -43.2, 5],
    [1.8, -43.3, 13.5, -43.5, 4],
  ] as const) {
    const rotY = Math.atan2(bx - ax, bz - az);
    for (let i = 0; i < steps; i++) {
      const t = (i + 0.5) / steps;
      const sx = THREE.MathUtils.lerp(ax, bx, t);
      const sz = THREE.MathUtils.lerp(az, bz, t);
      const sy = groundHeightAt(sx, sz);
      const slab = new THREE.Mesh(pathSlabGeo, mats.concreteWeathered);
      slab.position.set(sx, sy + 0.02, sz);
      slab.rotation.y = rotY;
      slab.receiveShadow = true;
      group.add(slab);

      if (i % 2 === 0) {
        for (const side of [-2.2, 2.2]) {
          const px = sx;
          const pz = sz + side;
          const py = groundHeightAt(px, pz);
          const post = new THREE.Mesh(bollardPoleGeo, mats.steelDark);
          post.position.set(px, py + 0.32, pz);
          const cap = new THREE.Mesh(bollardCapGeo, amberStripMat);
          cap.position.set(px, py + 0.66, pz);
          group.add(post, cap);
        }
      }
    }
  }

  // =========================================================================
  // 1. AREA A: THE INDUSTRIAL APPROACH (x = 13.5..51.5, z = -47.5..-39.5, y = 0.25)
  // =========================================================================
  addBox('ps-approach-floor', 32.5, FLOOR_Y - 0.28, -43.5, 38.4, 0.56, 8.6, mats.concreteWeathered, false);
  const approachTrack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(36.0, 0.05, 2.4)), mats.steelDark);
  approachTrack.position.set(32.5, FLOOR_Y + 0.015, -43.5);
  approachTrack.receiveShadow = true;
  group.add(approachTrack);

  // Entry Gate Frame at x = 14.5 (open passage z = -46.5..-40.5)
  addBox('ps-entry-pier-n', 14.5, FLOOR_Y + 2.4, -47.3, 1.3, 4.9, 1.6, mats.originMonolith, true);
  addBox('ps-entry-pier-s', 14.5, FLOOR_Y + 2.4, -39.7, 1.3, 4.9, 1.6, mats.originMonolith, true);
  addBox('ps-entry-lintel', 14.5, FLOOR_Y + 5.15, -43.5, 1.45, 1.0, 9.2, mats.steelDark, false);

  // Continuous North & South Approach Retaining Walls (sealed edges to prevent cliff falls)
  addBox('ps-approach-wall-n', 33.0, FLOOR_Y + 2.3, -47.95, 37.6, 4.8, 0.9, mats.concreteDark, true);
  addBox('ps-approach-wall-s', 33.0, FLOOR_Y + 2.3, -39.05, 37.6, 4.8, 0.9, mats.concreteDark, true);

  // Overhead gantry beams & industrial coolant manifolds along Approach
  const gantryCrossGeo = trackGeo(new THREE.BoxGeometry(0.55, 0.55, 9.2));
  const pipeGeoX = trackGeo(new THREE.CylinderGeometry(0.2, 0.2, 16.0, 10));
  pipeGeoX.rotateZ(Math.PI / 2);
  for (const gx of [20.0, 29.0, 38.0, 46.5]) {
    const beam = new THREE.Mesh(gantryCrossGeo, mats.steelDark);
    beam.position.set(gx, FLOOR_Y + 4.9, -43.5);
    group.add(beam);

    const warn = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.85, 0.22)), amberStripMat);
    warn.position.set(gx, FLOOR_Y + 1.5, -47.42);
    group.add(warn);
  }
  const pipeSouth = new THREE.Mesh(pipeGeoX, mats.steelRusted);
  pipeSouth.position.set(33.0, FLOOR_Y + 0.95, -39.85);
  group.add(pipeSouth);
  const pipeNorth = new THREE.Mesh(pipeGeoX, mats.industrialTeal);
  pipeNorth.position.set(33.0, FLOOR_Y + 1.45, -47.15);
  group.add(pipeNorth);

  // =========================================================================
  // 2. AREA B: THE TURBINE HALL (x = 51.5..72.0, z = -51.0..-35.0, y = 0.25)
  // =========================================================================
  addBox('ps-turbine-floor', 61.75, FLOOR_Y - 0.3, -43.0, 21.0, 0.6, 16.6, mats.concreteDark, false);
  const hallCenterWalk = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(19.2, 0.05, 4.4)), mats.concreteWeathered);
  hallCenterWalk.position.set(61.75, FLOOR_Y + 0.02, -43.0);
  hallCenterWalk.receiveShadow = true;
  group.add(hallCenterWalk);

  // West wall (x = 51.5) with doorway at z = -46.8..-40.2
  addBox('ps-turb-wall-wn', 51.5, FLOOR_Y + 2.6, -49.2, 0.9, 5.4, 4.4, mats.concreteDark, true);
  addBox('ps-turb-wall-ws', 51.5, FLOOR_Y + 2.6, -37.4, 0.9, 5.4, 5.4, mats.concreteDark, true);
  addBox('ps-turb-lintel-w', 51.5, FLOOR_Y + 5.2, -43.5, 1.0, 1.0, 7.6, mats.steelDark, false);

  // North & South Perimeter Walls
  addBox('ps-turb-wall-n', 61.75, FLOOR_Y + 2.7, -51.45, 21.4, 5.6, 0.9, mats.concreteDark, true);
  addBox('ps-turb-wall-s', 61.75, FLOOR_Y + 2.7, -34.55, 21.4, 5.6, 0.9, mats.concreteDark, true);

  // East wall (x = 72.0) with doorway into Area C at z = -46.5..-39.5
  addBox('ps-turb-wall-en', 72.0, FLOOR_Y + 2.6, -49.0, 0.9, 5.4, 4.8, mats.concreteDark, true);
  addBox('ps-turb-wall-es', 72.0, FLOOR_Y + 2.6, -37.0, 0.9, 5.4, 4.8, mats.concreteDark, true);
  addBox('ps-turb-lintel-e', 72.0, FLOOR_Y + 5.2, -43.0, 1.0, 1.0, 7.8, mats.steelDark, false);

  // Monumental Compound Stator Turbine Housings (North bay z = -48.2, South bay z = -37.2)
  const casingGeo = trackGeo(new THREE.CylinderGeometry(1.75, 1.95, 7.8, 16));
  casingGeo.rotateZ(Math.PI / 2);
  const collarGeo = trackGeo(new THREE.CylinderGeometry(2.08, 2.08, 0.36, 16));
  collarGeo.rotateZ(Math.PI / 2);
  const baseBlockGeo = trackGeo(new THREE.BoxGeometry(8.2, 0.65, 3.4));
  const exhaustGeo = trackGeo(new THREE.CylinderGeometry(0.48, 0.55, 3.2, 10));

  for (const [idx, tz] of [
    [0, -48.3],
    [1, -37.2],
  ] as const) {
    const turb = new THREE.Group();
    turb.position.set(61.5, FLOOR_Y, tz);

    const plinth = new THREE.Mesh(baseBlockGeo, mats.steelDark);
    plinth.position.y = 0.32;
    plinth.receiveShadow = true;
    turb.add(plinth);

    const drum = new THREE.Mesh(casingGeo, mats.industrialTeal);
    drum.position.y = 2.05;
    drum.castShadow = true;
    drum.receiveShadow = true;
    turb.add(drum);

    for (const cx of [-3.1, -1.0, 1.0, 3.1]) {
      const collar = new THREE.Mesh(collarGeo, mats.copperCoil);
      collar.position.set(cx, 2.05, 0);
      turb.add(collar);
    }

    for (const ex of [-2.2, 2.2]) {
      const stack = new THREE.Mesh(exhaustGeo, mats.steelBrushed);
      stack.position.set(ex, 4.4, 0);
      turb.add(stack);
    }

    group.add(turb);
    collisions.addBox({
      id: `ps-turbine-housing-${idx}`,
      minX: 57.2,
      maxX: 65.8,
      minY: FLOOR_Y - 0.2,
      maxY: FLOOR_Y + 4.4,
      minZ: tz - 1.85,
      maxZ: tz + 1.85,
    });
  }

  // =========================================================================
  // 3. AREA C: THE ELECTRICAL NETWORK (x = 72.0..88.0, z = -52.0..-26.0, y = 0.25)
  // =========================================================================
  addBox('ps-network-floor', 80.0, FLOOR_Y - 0.3, -39.0, 16.6, 0.6, 26.6, mats.concreteDark, false);

  // West wall sealing x = 72.0 except Turbine Hall doorway z = -46.5..-39.5
  addBox('ps-net-wall-ws', 72.0, FLOOR_Y + 2.6, -32.5, 0.9, 5.4, 13.6, mats.concreteDark, true);
  addBox('ps-net-wall-wn', 72.0, FLOOR_Y + 2.6, -49.5, 0.9, 5.4, 5.8, mats.concreteDark, true);

  // South & East outer walls
  addBox('ps-net-wall-s', 80.0, FLOOR_Y + 2.7, -25.55, 16.8, 5.6, 0.9, mats.concreteDark, true);
  addBox('ps-net-wall-e', 88.45, FLOOR_Y + 2.7, -39.0, 0.9, 5.6, 27.6, mats.concreteDark, true);

  // North wall (z = -52.0) leaving passage into Reactor Chamber at x = 75.5..82.5
  addBox('ps-net-wall-nw', 73.5, FLOOR_Y + 2.6, -52.0, 3.8, 5.4, 0.95, mats.concreteDark, true);
  addBox('ps-net-wall-ne', 85.75, FLOOR_Y + 2.6, -52.0, 5.9, 5.4, 0.95, mats.concreteDark, true);
  addBox('ps-net-lintel-n', 79.0, FLOOR_Y + 5.2, -52.0, 7.8, 1.0, 1.1, mats.steelDark, false);

  // High-Voltage Transformer Capacitor Cabinets in Electrical Network
  const cabBodyGeo = trackGeo(new THREE.BoxGeometry(1.7, 2.7, 3.4));
  const insulatorGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.18, 0.65, 10));
  for (const [idx, cx, cz] of [
    [0, 74.6, -31.0],
    [1, 85.4, -36.5],
    [2, 85.4, -46.0],
  ] as const) {
    const cab = new THREE.Group();
    cab.position.set(cx, FLOOR_Y, cz);
    const body = new THREE.Mesh(cabBodyGeo, mats.industrialTeal);
    body.position.y = 1.35;
    body.castShadow = true;
    body.receiveShadow = true;
    cab.add(body);
    for (const iz of [-1.0, 0, 1.0]) {
      const ins = new THREE.Mesh(insulatorGeo, mats.steelBrushed);
      ins.position.set(0, 3.0, iz);
      cab.add(ins);
    }
    group.add(cab);
    collisions.addBox({
      id: `ps-network-cabinet-${idx}`,
      minX: cx - 0.95,
      maxX: cx + 0.95,
      minY: FLOOR_Y - 0.2,
      maxY: FLOOR_Y + 3.4,
      minZ: cz - 1.8,
      maxZ: cz + 1.8,
    });
  }

  // =========================================================================
  // 4. AREA D: THE REACTOR CHAMBER (x = 55.0..84.0, z = -76.0..-52.0, y = 0.25)
  // =========================================================================
  addBox('ps-reactor-floor', 69.5, FLOOR_Y - 0.3, -64.0, 29.6, 0.6, 24.6, mats.concreteDark, false);

  // Reactor circular core apron plinth at (69.5, -64.0)
  const apronRing = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(5.6, 5.9, 0.14, 24)),
    mats.steelDark
  );
  apronRing.position.set(69.5, FLOOR_Y + 0.05, -64.0);
  apronRing.receiveShadow = true;
  group.add(apronRing);

  const hazardTrim = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(5.75, 0.12, 8, 36)),
    mats.industrialYellow
  );
  hazardTrim.rotation.x = Math.PI / 2;
  hazardTrim.position.set(69.5, FLOOR_Y + 0.1, -64.0);
  group.add(hazardTrim);

  // Reactor Chamber Walls (South doorway x = 75.5..82.5; West doorway z = -67.2..-60.8)
  addBox('ps-react-wall-sw', 65.0, FLOOR_Y + 2.8, -52.0, 21.0, 5.8, 0.95, mats.concreteDark, true);
  addBox('ps-react-wall-se', 83.6, FLOOR_Y + 2.8, -52.0, 2.2, 5.8, 0.95, mats.concreteDark, true);
  addBox('ps-react-wall-n', 69.5, FLOOR_Y + 2.8, -76.45, 29.8, 5.8, 0.95, mats.concreteDark, true);
  addBox('ps-react-wall-e', 84.45, FLOOR_Y + 2.8, -64.0, 0.95, 5.8, 25.4, mats.concreteDark, true);
  addBox('ps-react-wall-wn', 55.0, FLOOR_Y + 2.8, -71.8, 0.95, 5.8, 9.2, mats.concreteDark, true);
  addBox('ps-react-wall-ws', 55.0, FLOOR_Y + 2.8, -56.2, 0.95, 5.8, 9.2, mats.concreteDark, true);
  addBox('ps-react-lintel-w', 55.0, FLOOR_Y + 5.2, -64.0, 1.1, 1.0, 7.6, mats.steelDark, false);

  // Monumental Structural Reactor Corner Buttresses
  const buttressGeo = trackGeo(new THREE.BoxGeometry(2.0, 6.2, 2.0));
  for (const [idx, bx, bz] of [
    [0, 58.2, -55.2],
    [1, 80.8, -55.2],
    [2, 58.2, -72.8],
    [3, 80.8, -72.8],
  ] as const) {
    const col = new THREE.Mesh(buttressGeo, mats.originMonolith);
    col.position.set(bx, FLOOR_Y + 3.1, bz);
    col.castShadow = true;
    col.receiveShadow = true;
    group.add(col);
    collisions.addBox({
      id: `ps-react-buttress-${idx}`,
      minX: bx - 1.05,
      maxX: bx + 1.05,
      minY: FLOOR_Y - 0.2,
      maxY: FLOOR_Y + 6.2,
      minZ: bz - 1.05,
      maxZ: bz + 1.05,
    });
  }

  // =========================================================================
  // 5. RAMP TO AREA E & CONTROL OBSERVATORY (x = 22.0..55.0, y = 0.25 -> 2.65)
  // =========================================================================
  addSlopedRampX(55.0, FLOOR_Y, 46.0, OBS_Y, -64.0, 6.4);
  addBox('ps-obs-ramp-wall-n', 50.5, 2.5, -67.65, 9.4, 5.8, 0.9, mats.concreteDark, true);
  addBox('ps-obs-ramp-wall-s', 50.5, 2.5, -60.35, 9.4, 5.8, 0.9, mats.concreteDark, true);

  // Observatory Elevated Floor & Supporting Sub-structure
  addBox('ps-obs-floor', 34.0, OBS_Y - 0.35, -66.0, 24.4, 0.7, 16.4, mats.concreteWeathered, false);
  addBox('ps-obs-plinth', 34.0, 1.15, -66.0, 23.6, 2.3, 15.6, mats.concreteDark, false);

  // Observatory Walls (North gateway x = 30.5..37.5 -> Level 6 Living Archive, South, East ramp, West return ramp)
  addBox('ps-obs-wall-nw', 26.05, OBS_Y + 2.6, -74.45, 8.9, 5.4, 0.9, mats.concreteDark, true);
  addBox('ps-obs-wall-ne', 41.95, OBS_Y + 2.6, -74.45, 8.9, 5.4, 0.9, mats.concreteDark, true);
  addBox('ps-obs-lintel-n', 34.0, OBS_Y + 5.15, -74.45, 8.2, 1.0, 1.05, mats.steelDark, false);
  addBox('ps-obs-wall-s', 34.0, OBS_Y + 2.6, -57.55, 24.8, 5.4, 0.9, mats.concreteDark, true);
  addBox('ps-obs-wall-en', 46.0, OBS_Y + 2.6, -71.0, 0.9, 5.4, 7.6, mats.concreteDark, true);
  addBox('ps-obs-wall-es', 46.0, OBS_Y + 2.6, -59.0, 0.9, 5.4, 3.2, mats.concreteDark, true);
  addBox('ps-obs-wall-wn', 22.0, OBS_Y + 2.6, -70.6, 0.9, 5.4, 8.2, mats.concreteDark, true);
  addBox('ps-obs-wall-ws', 22.0, OBS_Y + 2.6, -59.3, 0.9, 5.4, 4.2, mats.concreteDark, true);
  addBox('ps-obs-lintel-w', 22.0, OBS_Y + 5.1, -64.0, 1.0, 1.0, 6.6, mats.steelDark, false);

  // East Reactor Window Parapet overlooking the Reactor Chamber
  addBox('ps-obs-rail-glass', 45.2, OBS_Y + 0.6, -69.5, 0.25, 1.2, 5.4, obsGlassMat, true);

  // West Conduit Transmitter Spire mounted on Observatory Roof Edge aiming beam toward Origin Gate
  const conduitBase = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.85, 1.05, 2.4, 12)),
    mats.originMonolith
  );
  conduitBase.position.set(22.5, OBS_Y + 4.8, -64.0);
  group.add(conduitBase);

  // Observatory Return Ramp down West (x = 13.5..22.0, z = -66.5..-61.5, y = 2.65 -> 0.25)
  addSlopedRampX(22.0, OBS_Y, 13.5, FLOOR_Y, -64.0, 5.0);
  addBox('ps-ret-ramp-wall-n', 17.75, 2.4, -66.95, 9.0, 5.6, 0.9, mats.concreteDark, true);
  addBox('ps-ret-ramp-wall-s', 17.75, 2.4, -61.05, 9.0, 5.6, 0.9, mats.concreteDark, true);

  // Return Link Deck heading South onto Origin Gate Plaza (x = 9.0..13.5, z = -66.5..-49.5, y = 0.25)
  addBox('ps-ret-link-floor', 11.25, FLOOR_Y - 0.3, -58.0, 4.9, 0.6, 17.6, mats.concreteWeathered, false);
  addBox('ps-ret-link-wall-n', 11.25, FLOOR_Y + 2.3, -66.95, 5.0, 4.8, 0.9, mats.concreteDark, true);
  addBox('ps-ret-link-wall-e', 13.95, FLOOR_Y + 2.3, -55.25, 0.9, 4.8, 12.2, mats.concreteDark, true);
  addBox('ps-ret-link-wall-w', 8.55, FLOOR_Y + 2.3, -60.5, 0.9, 4.8, 13.4, mats.concreteDark, true);

  // Ambient indicator sconces along walls (low poly, shared pulsing material)
  const sconceGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.72, 0.14));
  for (const [sx, sy, sz] of [
    [24.0, FLOOR_Y + 2.2, -47.35],
    [40.0, FLOOR_Y + 2.2, -47.35],
    [61.5, FLOOR_Y + 2.4, -50.85],
    [87.85, FLOOR_Y + 2.4, -39.0],
    [69.5, FLOOR_Y + 2.6, -75.85],
    [34.0, OBS_Y + 2.3, -73.85],
  ] as const) {
    const sconce = new THREE.Mesh(sconceGeo, amberStripMat);
    sconce.position.set(sx, sy, sz);
    group.add(sconce);
  }
  pulsingMeshes.push({ mesh: approachTrack, mat: amberStripMat, baseIntensity: 1.15 });

  return group;
}
