import * as THREE from 'three';
import type { WorldMaterials } from '../materials';
import { CollisionWorld } from '../physics';
import type { GeoTracker, PulsingMeshEntry } from './shared';

export function buildFracturedRealityArchitecture(
  mats: WorldMaterials,
  collisions: CollisionWorld,
  trackGeo: GeoTracker,
  localMaterials: THREE.Material[],
  pulsingMeshes: PulsingMeshEntry[]
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'FracturedRealityStatic';

  const FLOOR_Y = 2.65;
  const WALL_H = 5.8;
  const WALL_Y = FLOOR_Y + 2.85;

  const cyanTrimMat = mats.cyanBeacon.clone();
  localMaterials.push(cyanTrimMat);

  const unstableAmberMat = mats.amberBeacon.clone();
  localMaterials.push(unstableAmberMat);

  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x5be3ff,
    metalness: 0.14,
    roughness: 0.18,
    transparent: true,
    opacity: 0.3,
    emissive: 0x0b4c68,
    emissiveIntensity: 0.45,
  });
  localMaterials.push(glassMat);

  const holoMat = new THREE.MeshStandardMaterial({
    color: 0x62eeff,
    emissive: 0x1aa4d6,
    emissiveIntensity: 0.9,
    metalness: 0.2,
    roughness: 0.25,
    transparent: true,
    opacity: 0.56,
  });
  localMaterials.push(holoMat);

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
    mesh.castShadow = h > 0.85 && h < 8.5 && mat !== glassMat && mat !== holoMat;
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

  const addPanoramicWallZ = (id: string, cx: number, cz: number, lenZ: number) => {
    addBox(`${id}-low`, cx, FLOOR_Y + 0.65, cz, 0.9, 1.3, lenZ, mats.concreteDark, false);
    addBox(`${id}-glass`, cx, FLOOR_Y + 2.85, cz, 0.24, 3.05, lenZ - 0.8, glassMat, false);
    addBox(`${id}-top`, cx, FLOOR_Y + 4.95, cz, 0.95, 1.2, lenZ, mats.steelDark, false);
    const mullionGeo = trackGeo(new THREE.BoxGeometry(0.42, 3.15, 0.42));
    const mullions = Math.max(2, Math.floor(lenZ / 4.4));
    for (let i = 0; i <= mullions; i++) {
      const mz = cz - lenZ * 0.46 + (i / mullions) * lenZ * 0.92;
      const m = new THREE.Mesh(mullionGeo, mats.steelDark);
      m.position.set(cx, FLOOR_Y + 2.85, mz);
      group.add(m);
    }
    collisions.addBox({
      id,
      minX: cx - 0.5,
      maxX: cx + 0.5,
      minY: FLOOR_Y - 0.3,
      maxY: FLOOR_Y + 5.7,
      minZ: cz - lenZ * 0.5,
      maxZ: cz + lenZ * 0.5,
    });
  };

  const addArchFrameX = (cx: number, cz: number, spanW: number) => {
    const colGeo = trackGeo(new THREE.BoxGeometry(0.65, 5.2, 0.75));
    for (const sx of [-spanW * 0.5, spanW * 0.5]) {
      const col = new THREE.Mesh(colGeo, mats.steelDark);
      col.position.set(cx + sx, FLOOR_Y + 2.6, cz);
      col.castShadow = true;
      group.add(col);
    }
    const header = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(spanW + 1.0, 0.65, 0.85)), mats.steelDark);
    header.position.set(cx, FLOOR_Y + 5.15, cz);
    group.add(header);
    const strip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(spanW - 0.4, 0.14, 0.2)), cyanTrimMat);
    strip.position.set(cx, FLOOR_Y + 4.78, cz);
    group.add(strip);
  };

  // =========================================================================
  // 1. AREA A: THE DISTORTED ENTRANCE (x = 28.0..46.0, z = -156.0..-134.0)
  // =========================================================================
  addBox('fr-a-floor', 37.0, FLOOR_Y - 0.35, -145.0, 18.8, 0.7, 22.8, mats.concreteDark, false);
  addBox('fr-a-plinth', 37.0, 1.1, -145.0, 17.6, 2.4, 21.6, mats.originMonolith, false);
  const aWalk = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.2, 0.05, 19.6)), mats.steelDark);
  aWalk.position.set(37.0, FLOOR_Y + 0.02, -145.0);
  aWalk.receiveShadow = true;
  group.add(aWalk);

  // Perimeter walls (South joins Living Archive Area D doorway at x = 33.5..40.5, z = -134.45)
  addBox('fr-a-wall-w', 27.55, WALL_Y, -145.0, 0.95, WALL_H, 23.0, mats.concreteDark, true);
  addBox('fr-a-wall-n', 37.0, WALL_Y, -156.45, 19.4, WALL_H, 0.95, mats.concreteDark, true);
  // East wall shared with Area B (doorway z = -151.0..-143.0, cz = -147.0)
  addBox('fr-ab-wall-n', 46.0, WALL_Y, -153.75, 0.95, WALL_H, 5.5, mats.concreteDark, true);
  addBox('fr-ab-wall-s', 46.0, WALL_Y, -138.25, 0.95, WALL_H, 9.5, mats.concreteDark, true);
  addBox('fr-ab-lintel', 46.0, FLOOR_Y + 5.2, -147.0, 1.15, 1.0, 8.6, mats.steelDark, false);

  // Entrance distorted framing ribs
  for (const [idx, az, tilt] of [
    [0, -138.5, 0.06],
    [1, -144.5, -0.05],
    [2, -151.5, 0.04],
  ] as const) {
    const rib = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(15.6, 0.36, 0.42)), mats.steelDark);
    rib.position.set(37.0, FLOOR_Y + 5.15, az);
    rib.rotation.z = tilt;
    group.add(rib);
    const glow = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(9.6, 0.12, 0.14)), cyanTrimMat);
    glow.position.set(37.0, FLOOR_Y + 4.92, az);
    glow.rotation.z = tilt;
    group.add(glow);
    if (idx === 1) {
      addArchFrameX(37.0, -134.9, 6.8);
    }
  }

  // =========================================================================
  // 2. AREA B: THE SUSPENDED HALL (x = 46.0..84.0, z = -166.0..-136.0)
  // =========================================================================
  // West landing (x = 46..56), Central suspended pier (x = 62..68, z = -156..-144), East landing (x = 74..84)
  addBox('fr-b-west-floor', 51.0, FLOOR_Y - 0.35, -151.0, 10.4, 0.7, 30.8, mats.concreteDark, false);
  addBox('fr-b-west-plinth', 51.0, 1.1, -151.0, 9.4, 2.4, 29.6, mats.originMonolith, false);

  addBox('fr-b-center-pier', 65.0, FLOOR_Y - 0.35, -150.0, 6.2, 0.7, 12.2, mats.steelDark, false);
  addBox('fr-b-center-column', 65.0, -4.4, -150.0, 4.6, 13.4, 9.6, mats.originMonolith, false);
  const pierTrim = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.35, 0.14, 12.35)), cyanTrimMat);
  pierTrim.position.set(65.0, FLOOR_Y - 0.12, -150.0);
  group.add(pierTrim);

  addBox('fr-b-east-floor', 79.0, FLOOR_Y - 0.35, -151.0, 10.4, 0.7, 30.8, mats.concreteDark, false);
  addBox('fr-b-east-plinth', 79.0, 1.1, -151.0, 9.4, 2.4, 29.6, mats.originMonolith, false);

  // Abyss floor beneath Suspended Hall chasm (x = 56..74)
  addBox('fr-b-chasm-floor', 65.0, -11.4, -151.0, 18.2, 0.8, 30.0, mats.concreteDark, false);
  const chasmStrip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.4, 0.08, 28.0)), holoMat);
  chasmStrip.position.set(60.0, -10.9, -151.0);
  group.add(chasmStrip);
  const chasmStrip2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.4, 0.08, 28.0)), holoMat);
  chasmStrip2.position.set(70.0, -10.9, -151.0);
  group.add(chasmStrip2);

  // Area B Perimeter Walls
  addBox('fr-b-wall-wn', 46.0, WALL_Y, -161.25, 0.95, WALL_H, 10.5, mats.concreteDark, true);
  addBox('fr-b-wall-ws', 46.0, WALL_Y, -139.25, 0.95, WALL_H, 7.5, mats.concreteDark, true);
  addBox('fr-b-wall-s', 65.0, WALL_Y, -135.55, 39.0, WALL_H, 0.95, mats.concreteDark, true);
  addBox('fr-b-wall-e', 84.45, WALL_Y, -151.0, 0.95, WALL_H, 31.2, mats.concreteDark, true);
  // North wall shared with Area C (doorway x = 75.5..82.5, cx = 79.0)
  addBox('fr-bc-wall-w', 60.75, WALL_Y, -166.0, 29.5, WALL_H, 0.95, mats.concreteDark, true);
  addBox('fr-bc-wall-e', 83.75, WALL_Y, -166.0, 2.5, WALL_H, 0.95, mats.concreteDark, true);
  addBox('fr-bc-lintel', 79.0, FLOOR_Y + 5.2, -166.0, 7.8, 1.0, 1.15, mats.steelDark, false);

  // Chasm safety rails leaving the central magnetic span gap (z = -152.8..-147.2) wide open
  addBox('fr-b-rail-wn', 55.85, FLOOR_Y + 0.6, -159.4, 0.35, 1.2, 13.0, mats.steelBrushed, true);
  addBox('fr-b-rail-ws', 55.85, FLOOR_Y + 0.6, -141.6, 0.35, 1.2, 11.2, mats.steelBrushed, true);
  addBox('fr-b-rail-en', 74.15, FLOOR_Y + 0.6, -159.4, 0.35, 1.2, 13.0, mats.steelBrushed, true);
  addBox('fr-b-rail-es', 74.15, FLOOR_Y + 0.6, -141.6, 0.35, 1.2, 11.2, mats.steelBrushed, true);

  // Overhead Suspended Hall Portal Gantry Spanning Across Chasm
  const hallBeam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(28.0, 0.55, 1.2)), mats.steelDark);
  hallBeam.position.set(65.0, FLOOR_Y + 6.4, -150.0);
  group.add(hallBeam);

  // =========================================================================
  // 3. AREA C: THE TEMPORAL OBSERVATORY (x = 60.0..92.0, z = -194.0..-166.0)
  // =========================================================================
  addBox('fr-c-floor', 76.0, FLOOR_Y - 0.35, -180.0, 32.8, 0.7, 28.8, mats.concreteDark, false);
  addBox('fr-c-plinth', 76.0, 1.1, -180.0, 31.4, 2.4, 27.4, mats.originMonolith, false);

  // Central Observatory Dais
  const obsDais = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(5.1, 5.6, 0.22, 24)), mats.steelDark);
  obsDais.position.set(76.0, FLOOR_Y + 0.09, -180.0);
  obsDais.receiveShadow = true;
  group.add(obsDais);
  collisions.addCylinder({
    id: 'fr-obs-dais',
    x: 76.0,
    z: -180.0,
    radius: 5.2,
    minY: FLOOR_Y - 0.1,
    maxY: FLOOR_Y + 0.2,
    walkable: true,
  });

  // Perimeter walls (South joins Area B at doorway x = 75.5..82.5)
  addBox('fr-c-wall-sw', 67.75, WALL_Y, -166.0, 15.5, WALL_H, 0.95, mats.concreteDark, true);
  addBox('fr-c-wall-se', 87.25, WALL_Y, -166.0, 9.5, WALL_H, 0.95, mats.concreteDark, true);
  addPanoramicWallZ('fr-c-wall-e', 92.45, -180.0, 29.0);
  addBox('fr-c-wall-n', 76.0, WALL_Y, -194.45, 33.4, WALL_H, 0.95, mats.concreteDark, true);
  // West wall leaving Fractured Bridge doorway z = -183.5..-176.5
  addBox('fr-c-wall-wn', 60.0, WALL_Y, -189.0, 0.95, WALL_H, 11.0, mats.concreteDark, true);
  addBox('fr-c-wall-ws', 60.0, WALL_Y, -171.0, 0.95, WALL_H, 11.0, mats.concreteDark, true);
  addBox('fr-c-lintel-w', 60.0, FLOOR_Y + 5.2, -180.0, 1.15, 1.0, 7.6, mats.steelDark, false);

  // Decorative Holographic Observatory Canopy Ring
  const obsCanopy = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(6.8, 0.14, 10, 40)), holoMat);
  obsCanopy.rotation.x = Math.PI / 2;
  obsCanopy.position.set(76.0, FLOOR_Y + 5.1, -180.0);
  group.add(obsCanopy);

  for (const [idx, px, pz] of [
    [0, 65.5, -170.5],
    [1, 86.5, -170.5],
    [2, 65.5, -189.5],
    [3, 86.5, -189.5],
  ] as const) {
    addBox(`fr-c-pillar-${idx}`, px, FLOOR_Y + 2.7, pz, 1.35, 5.4, 1.35, mats.originMonolith, true);
    const band = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.48, 0.36, 1.48)), holoMat);
    band.position.set(px, FLOOR_Y + 3.4, pz);
    group.add(band);
  }

  // =========================================================================
  // 4. FRACTURED BRIDGE CHASM SPAN (x = 50.0..60.0, z = -183.5..-176.5)
  // =========================================================================
  // Lower chasm pylons framing the 10-meter gap between Area C (x=60) and Area D (x=50)
  for (const [bx, bz] of [
    [59.6, -183.6],
    [59.6, -176.4],
    [50.4, -183.6],
    [50.4, -176.4],
  ] as const) {
    const pylon = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.9, 13.8, 0.9)), mats.steelDark);
    pylon.position.set(bx, FLOOR_Y - 6.8, bz);
    group.add(pylon);
    const cap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.05, 0.45, 1.05)), cyanTrimMat);
    cap.position.set(bx, FLOOR_Y + 0.3, bz);
    group.add(cap);
  }
  // Safety guardrails along chasm edge outside the bridge crossing
  addBox('fr-bridge-c-rail-n', 60.05, FLOOR_Y + 0.6, -185.6, 0.35, 1.2, 4.2, mats.steelBrushed, true);
  addBox('fr-bridge-c-rail-s', 60.05, FLOOR_Y + 0.6, -174.4, 0.35, 1.2, 4.2, mats.steelBrushed, true);
  addBox('fr-bridge-d-rail-n', 49.95, FLOOR_Y + 0.6, -185.6, 0.35, 1.2, 4.2, mats.steelBrushed, true);
  addBox('fr-bridge-d-rail-s', 49.95, FLOOR_Y + 0.6, -174.4, 0.35, 1.2, 4.2, mats.steelBrushed, true);

  // =========================================================================
  // 5. AREA D: THE FRACTURE CORE (x = 22.0..50.0, z = -204.0..-168.0)
  // =========================================================================
  addBox('fr-d-floor', 36.0, FLOOR_Y - 0.35, -186.0, 28.8, 0.7, 36.8, mats.concreteDark, false);
  addBox('fr-d-plinth', 36.0, 1.1, -186.0, 27.4, 2.4, 35.4, mats.originMonolith, false);

  const coreDais = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(5.5, 6.0, 0.22, 24)), mats.steelDark);
  coreDais.position.set(36.0, FLOOR_Y + 0.09, -186.0);
  coreDais.receiveShadow = true;
  group.add(coreDais);
  collisions.addCylinder({
    id: 'fr-core-dais',
    x: 36.0,
    z: -186.0,
    radius: 5.6,
    minY: FLOOR_Y - 0.1,
    maxY: FLOOR_Y + 0.2,
    walkable: true,
  });

  // Area D Perimeter Walls
  addBox('fr-d-wall-en', 50.0, WALL_Y, -193.75, 0.95, WALL_H, 20.5, mats.concreteDark, true);
  addBox('fr-d-wall-es', 50.0, WALL_Y, -172.25, 0.95, WALL_H, 8.5, mats.concreteDark, true);
  addBox('fr-d-lintel-e', 50.0, FLOOR_Y + 5.2, -180.0, 1.15, 1.0, 7.6, mats.steelDark, false);
  addBox('fr-d-wall-s', 36.0, WALL_Y, -167.55, 29.0, WALL_H, 0.95, mats.concreteDark, true);
  addPanoramicWallZ('fr-d-wall-w', 21.55, -186.0, 37.0);
  // North wall shared with Area E (doorway x = 32.0..38.0, cx = 35.0)
  addBox('fr-de-wall-w', 27.0, WALL_Y, -204.0, 10.2, WALL_H, 0.95, mats.concreteDark, true);
  addBox('fr-de-wall-e', 44.0, WALL_Y, -204.0, 12.2, WALL_H, 0.95, mats.concreteDark, true);
  addBox('fr-de-lintel', 35.0, FLOOR_Y + 5.2, -204.0, 6.8, 1.0, 1.15, mats.steelDark, false);

  for (const [idx, px, pz] of [
    [0, 27.5, -175.0],
    [1, 44.5, -175.0],
    [2, 27.5, -197.0],
    [3, 44.5, -197.0],
  ] as const) {
    addBox(`fr-d-tower-${idx}`, px, FLOOR_Y + 2.8, pz, 1.5, 5.6, 1.5, mats.originMonolith, true);
    const band = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.64, 0.3, 1.64)), unstableAmberMat);
    band.position.set(px, FLOOR_Y + 3.6, pz);
    group.add(band);
  }

  // =========================================================================
  // 6. AREA E: THE STABILIZATION CONTROL (x = 22.0..46.0, z = -228.0..-204.0)
  // =========================================================================
  addBox('fr-e-floor', 34.0, FLOOR_Y - 0.35, -216.0, 24.8, 0.7, 24.8, mats.concreteDark, false);
  addBox('fr-e-plinth', 34.0, 1.1, -216.0, 23.6, 2.4, 23.6, mats.originMonolith, false);

  const ctrlDais = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(4.2, 4.6, 0.2, 20)), mats.steelDark);
  ctrlDais.position.set(34.0, FLOOR_Y + 0.08, -216.0);
  ctrlDais.receiveShadow = true;
  group.add(ctrlDais);
  collisions.addCylinder({
    id: 'fr-control-dais',
    x: 34.0,
    z: -216.0,
    radius: 4.3,
    minY: FLOOR_Y - 0.1,
    maxY: FLOOR_Y + 0.18,
    walkable: true,
  });

  // Area E Perimeter Walls (South already sealed except Area D doorway x=32..38, plus fill east overhang x=46)
  addBox('fr-e-wall-e', 46.45, WALL_Y, -216.0, 0.95, WALL_H, 25.0, mats.concreteDark, true);
  // West wall leaves Return Skywalk exit at z = -212.5..-205.5
  addBox('fr-e-wall-wn', 21.55, WALL_Y, -220.25, 0.95, WALL_H, 15.5, mats.concreteDark, true);
  addBox('fr-e-wall-ws', 21.55, WALL_Y, -204.75, 0.95, WALL_H, 1.5, mats.concreteDark, true);
  addBox('fr-e-lintel-w', 21.55, FLOOR_Y + 5.2, -209.0, 1.15, 1.0, 7.6, mats.steelDark, false);
  // North wall leaves Level 8 Bulkhead doorway x = 30.5..37.5 (cx = 34.0)
  addBox('fr-e-wall-nw', 26.25, WALL_Y, -228.0, 8.5, WALL_H, 0.95, mats.concreteDark, true);
  addBox('fr-e-wall-ne', 42.0, WALL_Y, -228.0, 9.0, WALL_H, 0.95, mats.concreteDark, true);
  addBox('fr-e-lintel-n', 34.0, FLOOR_Y + 5.2, -228.0, 7.8, 1.0, 1.15, mats.steelDark, false);
  addArchFrameX(34.0, -227.6, 6.8);

  // =========================================================================
  // 7. LEVEL 8 THRESHOLD VESTIBULE: BEYOND THE WALLS (z = -238.0..-228.0)
  // =========================================================================
  addBox('fr-l8-floor', 34.0, FLOOR_Y - 0.35, -233.0, 9.6, 0.7, 10.6, mats.concreteDark, false);
  addBox('fr-l8-plinth', 34.0, 1.1, -233.0, 8.8, 2.4, 9.8, mats.originMonolith, false);
  addBox('fr-l8-wall-w', 29.55, WALL_Y, -233.0, 0.95, WALL_H, 10.8, mats.concreteDark, true);
  addBox('fr-l8-wall-e', 38.45, WALL_Y, -233.0, 0.95, WALL_H, 10.8, mats.concreteDark, true);
  // North exit portal out to Level 8: Beyond the Walls (open x = 30.5..37.5)
  addBox('fr-l8-wall-nw', 29.8, WALL_Y, -238.45, 1.4, WALL_H, 0.95, mats.concreteDark, true);
  addBox('fr-l8-wall-ne', 38.2, WALL_Y, -238.45, 1.4, WALL_H, 0.95, mats.concreteDark, true);
  addBox('fr-l8-lintel-n', 34.0, FLOOR_Y + 5.2, -238.45, 9.8, 1.0, 1.05, mats.steelDark, false);
  addArchFrameX(34.0, -234.8, 6.2);
  addArchFrameX(34.0, -238.0, 6.8);

  // =========================================================================
  // 8. WEST STABILIZATION RETURN SKYWALK (Area E -> Origin Plaza)
  // =========================================================================
  // Landing out of Area E (x = 16.6..22.0, z = -212.5..-205.5)
  addBox('fr-ret-entry-deck', 19.3, FLOOR_Y - 0.25, -209.0, 5.6, 0.5, 7.2, mats.concreteDark, false);
  addBox('fr-ret-entry-rail-n', 19.3, FLOOR_Y + 0.55, -212.6, 5.6, 1.1, 0.32, mats.steelBrushed, true);
  addBox('fr-ret-entry-rail-s', 20.8, FLOOR_Y + 0.55, -205.4, 2.4, 1.1, 0.32, mats.steelBrushed, true);

  // Long high-level skywalk (x = 16.6..19.8, z = -205.5..-72.0)
  const skyLen = 133.5;
  const skyCenterZ = -138.75;
  addBox('fr-ret-sky-deck', 18.2, FLOOR_Y - 0.25, skyCenterZ, 3.4, 0.5, skyLen, mats.concreteDark, false);
  addBox('fr-ret-sky-rail-w', 16.52, FLOOR_Y + 0.55, -142.25, 0.28, 1.1, 140.8, mats.steelBrushed, true);
  addBox('fr-ret-sky-rail-e', 19.88, FLOOR_Y + 0.55, skyCenterZ, 0.28, 1.1, skyLen, mats.steelBrushed, true);

  const skyStripe = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 0.04, skyLen - 1.0)), cyanTrimMat);
  skyStripe.position.set(18.2, FLOOR_Y + 0.02, skyCenterZ);
  group.add(skyStripe);

  // Sloping descent ramp (z = -72.0..-60.0, y = 2.65 -> 0.25)
  const rampGeo = trackGeo(new THREE.BoxGeometry(3.4, 0.5, 12.26));
  const rampMesh = new THREE.Mesh(rampGeo, mats.concreteDark);
  rampMesh.position.set(18.2, 1.2, -66.0);
  rampMesh.rotation.x = Math.atan2(2.4, 12.0);
  rampMesh.receiveShadow = true;
  group.add(rampMesh);

  for (const rx of [16.52, 19.88]) {
    const rail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.26, 1.0, 12.26)), mats.steelBrushed);
    rail.position.set(rx, 1.95, -66.0);
    rail.rotation.x = Math.atan2(2.4, 12.0);
    group.add(rail);
  }
  addBox('fr-ret-ramp-rail-w', 16.52, 2.0, -66.0, 0.28, 2.8, 12.2, mats.steelBrushed, true);
  addBox('fr-ret-ramp-rail-e', 19.88, 2.0, -66.0, 0.28, 2.8, 12.2, mats.steelBrushed, true);

  // Lower landing pad meeting Origin Plaza / Level 5 return link (x = 14.0..20.2, z = -60.0..-51.0, y = 0.25)
  addBox('fr-ret-base-deck', 17.1, 0.0, -55.5, 6.4, 0.5, 9.4, mats.concreteDark, false);
  addBox('fr-ret-base-rail-e', 20.1, 0.8, -55.5, 0.3, 1.1, 9.2, mats.steelBrushed, true);
  addBox('fr-ret-base-rail-s', 17.1, 0.8, -50.9, 6.2, 1.1, 0.3, mats.steelBrushed, true);

  // Skywalk guide light pylons (no shadows for FPS stability)
  const postGeo = trackGeo(new THREE.BoxGeometry(0.18, 1.5, 0.18));
  const bulbGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.24, 0.24));
  for (let pz = -200; pz <= -76; pz += 18) {
    const post = new THREE.Mesh(postGeo, mats.steelDark);
    post.position.set(16.65, FLOOR_Y + 1.2, pz);
    group.add(post);
    const bulb = new THREE.Mesh(bulbGeo, cyanTrimMat);
    bulb.position.set(16.65, FLOOR_Y + 2.0, pz);
    group.add(bulb);
  }

  // Sconce accent beacons inside Level 7
  const sconceGeo = trackGeo(new THREE.BoxGeometry(0.22, 0.85, 0.14));
  for (const [sx, sy, sz] of [
    [28.2, FLOOR_Y + 2.5, -145.0],
    [45.3, FLOOR_Y + 2.5, -138.5],
    [55.6, FLOOR_Y + 2.5, -136.3],
    [74.4, FLOOR_Y + 2.5, -136.3],
    [83.8, FLOOR_Y + 2.5, -151.0],
    [76.0, FLOOR_Y + 2.5, -193.8],
    [36.0, FLOOR_Y + 2.5, -168.2],
    [45.8, FLOOR_Y + 2.5, -216.0],
  ] as const) {
    const s = new THREE.Mesh(sconceGeo, cyanTrimMat);
    s.position.set(sx, sy, sz);
    group.add(s);
  }

  pulsingMeshes.push({ mesh: aWalk, mat: cyanTrimMat, baseIntensity: 1.0 });

  return group;
}
