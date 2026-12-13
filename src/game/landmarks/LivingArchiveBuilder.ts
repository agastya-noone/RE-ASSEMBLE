import * as THREE from 'three';
import type { WorldMaterials } from '../materials';
import { CollisionWorld } from '../physics';
import type { GeoTracker, PulsingMeshEntry } from './shared';

export function buildLivingArchiveArchitecture(
  mats: WorldMaterials,
  collisions: CollisionWorld,
  trackGeo: GeoTracker,
  localMaterials: THREE.Material[],
  pulsingMeshes: PulsingMeshEntry[]
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'LivingArchiveStatic';

  const FLOOR_Y = 2.65;
  const WALL_H = 5.6;
  const WALL_Y = FLOOR_Y + 2.75;

  const cyanTrimMat = mats.cyanBeacon.clone();
  localMaterials.push(cyanTrimMat);

  const emergencyMat = mats.amberBeacon.clone();
  localMaterials.push(emergencyMat);

  const archiveGlassMat = new THREE.MeshStandardMaterial({
    color: 0x62e2ff,
    metalness: 0.12,
    roughness: 0.16,
    transparent: true,
    opacity: 0.34,
    emissive: 0x0b4b63,
    emissiveIntensity: 0.48,
  });
  localMaterials.push(archiveGlassMat);

  const holoAccentMat = new THREE.MeshStandardMaterial({
    color: 0x70f3ff,
    emissive: 0x1ea8d8,
    emissiveIntensity: 0.85,
    metalness: 0.25,
    roughness: 0.28,
    transparent: true,
    opacity: 0.62,
  });
  localMaterials.push(holoAccentMat);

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
    mesh.castShadow = h > 0.85 && h < 8.5 && mat !== archiveGlassMat;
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

  const addPanoramicWallZ = (
    id: string,
    cx: number,
    cz: number,
    lenZ: number
  ) => {
    // Low reinforced concrete parapet + translucent cyber-glass + upper fascia + full safety collider
    addBox(`${id}-low`, cx, FLOOR_Y + 0.65, cz, 0.9, 1.3, lenZ, mats.concreteDark, false);
    addBox(`${id}-glass`, cx, FLOOR_Y + 2.8, cz, 0.24, 3.0, lenZ - 0.8, archiveGlassMat, false);
    addBox(`${id}-top`, cx, FLOOR_Y + 4.9, cz, 0.95, 1.2, lenZ, mats.steelDark, false);
    const mullionGeo = trackGeo(new THREE.BoxGeometry(0.42, 3.1, 0.42));
    const mullions = Math.max(2, Math.floor(lenZ / 4.2));
    for (let i = 0; i <= mullions; i++) {
      const mz = cz - lenZ * 0.46 + (i / mullions) * lenZ * 0.92;
      const m = new THREE.Mesh(mullionGeo, mats.steelDark);
      m.position.set(cx, FLOOR_Y + 2.8, mz);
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

  const addServerMonolith = (id: string, x: number, z: number, height = 3.85) => {
    addBox(id, x, FLOOR_Y + height * 0.5, z, 1.45, height, 2.5, mats.originMonolith, true);
    const strip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.52, 0.16, 2.2)), cyanTrimMat);
    strip.position.set(x, FLOOR_Y + height * 0.72, z);
    group.add(strip);
    const warn = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 0.22, 0.22)), emergencyMat);
    warn.position.set(x, FLOOR_Y + height - 0.25, z + 1.22);
    group.add(warn);
  };

  // =========================================================================
  // 1. AREA A: ARCHIVE ENTRANCE (x = 27.0..41.0, z = -90.0..-74.5, y = 2.65)
  // =========================================================================
  addBox('la-a-floor', 34.0, FLOOR_Y - 0.35, -82.25, 14.8, 0.7, 16.2, mats.concreteDark, false);
  addBox('la-a-plinth', 34.0, 1.1, -82.25, 13.8, 2.4, 15.2, mats.originMonolith, false);
  const aWalk = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.8, 0.05, 14.4)), mats.steelDark);
  aWalk.position.set(34.0, FLOOR_Y + 0.02, -82.25);
  aWalk.receiveShadow = true;
  group.add(aWalk);

  // Entrance South Walls flanking Observatory Gateway (x = 30.5..37.5)
  addBox('la-a-wall-sw', 28.75, WALL_Y, -74.45, 4.3, WALL_H, 0.95, mats.concreteDark, true);
  addBox('la-a-wall-se', 39.25, WALL_Y, -74.45, 4.3, WALL_H, 0.95, mats.concreteDark, true);
  addBox('la-a-lintel-s', 34.0, FLOOR_Y + 5.15, -74.45, 8.2, 1.1, 1.15, mats.steelDark, false);

  // West & East Entrance Walls (East leaves corridor x=41..45 at z=-89..-83)
  addBox('la-a-wall-w', 26.55, WALL_Y, -82.25, 0.95, WALL_H, 16.6, mats.concreteDark, true);
  addBox('la-a-wall-es', 41.45, WALL_Y, -78.5, 0.95, WALL_H, 9.2, mats.concreteDark, true);
  addBox('la-a-wall-en', 41.45, WALL_Y, -89.75, 0.95, WALL_H, 1.7, mats.concreteDark, true);
  addBox('la-a-lintel-e', 41.45, FLOOR_Y + 5.15, -86.0, 1.1, 1.0, 6.8, mats.steelDark, false);

  // North Wall shared with Area E (return shutter gap at x = 28.0..33.0)
  addBox('la-ae-wall-w', 27.25, WALL_Y, -90.0, 1.7, WALL_H, 0.95, mats.concreteDark, true);
  addBox('la-ae-wall-e', 37.25, WALL_Y, -90.0, 8.7, WALL_H, 0.95, mats.concreteDark, true);
  addBox('la-ae-lintel', 30.5, FLOOR_Y + 5.15, -90.0, 5.8, 1.0, 1.15, mats.steelDark, false);

  // Entrance Holographic Arch Ribs
  for (const az of [-77.5, -83.0, -87.8]) {
    const rib = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(12.2, 0.35, 0.4)), mats.steelDark);
    rib.position.set(34.0, FLOOR_Y + 5.15, az);
    group.add(rib);
    const strip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(8.8, 0.12, 0.12)), cyanTrimMat);
    strip.position.set(34.0, FLOOR_Y + 4.94, az);
    group.add(strip);
  }

  // =========================================================================
  // EAST CORRIDOR LINK A -> B (x = 41.0..45.0, z = -89.0..-83.0)
  // =========================================================================
  addBox('la-ab-floor', 43.0, FLOOR_Y - 0.35, -86.0, 4.6, 0.7, 6.8, mats.concreteDark, false);
  addBox('la-ab-plinth', 43.0, 1.1, -86.0, 4.4, 2.4, 6.4, mats.originMonolith, false);
  addBox('la-ab-wall-n', 43.0, WALL_Y, -89.45, 5.0, WALL_H, 0.95, mats.concreteDark, true);
  addBox('la-ab-wall-s', 43.0, WALL_Y, -82.55, 5.0, WALL_H, 0.95, mats.concreteDark, true);

  // =========================================================================
  // 2. AREA B: DATA STORAGE VAULT (x = 45.0..69.0, z = -102.0..-78.0, y = 2.65)
  // =========================================================================
  addBox('la-b-floor', 57.0, FLOOR_Y - 0.35, -90.0, 24.8, 0.7, 24.8, mats.concreteDark, false);
  addBox('la-b-plinth', 57.0, 1.1, -90.0, 23.6, 2.4, 23.6, mats.originMonolith, false);
  const bCenterAisle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.8, 0.05, 22.4)), mats.steelDark);
  bCenterAisle.position.set(57.5, FLOOR_Y + 0.02, -90.0);
  bCenterAisle.receiveShadow = true;
  group.add(bCenterAisle);

  // West Wall (connects Link A->B at z=-89..-83)
  addBox('la-b-wall-ws', 44.55, WALL_Y, -80.25, 0.95, WALL_H, 5.7, mats.concreteDark, true);
  addBox('la-b-wall-wn', 44.55, WALL_Y, -95.75, 0.95, WALL_H, 13.7, mats.concreteDark, true);
  // South & East Perimeter Walls (strictly north of Reactor Chamber's z=-76.45 wall)
  addBox('la-b-wall-s', 57.0, WALL_Y, -77.55, 25.4, WALL_H, 0.95, mats.concreteDark, true);
  addBox('la-b-wall-e', 69.45, WALL_Y, -90.0, 0.95, WALL_H, 25.4, mats.concreteDark, true);

  // North Wall shared with Area C (North Vault Gate at x = 56.5..63.5)
  addBox('la-bc-wall-w', 50.5, WALL_Y, -102.0, 12.2, WALL_H, 0.95, mats.concreteDark, true);
  addBox('la-bc-wall-e', 66.5, WALL_Y, -102.0, 6.2, WALL_H, 0.95, mats.concreteDark, true);
  addBox('la-bc-lintel', 60.0, FLOOR_Y + 5.15, -102.0, 7.8, 1.0, 1.15, mats.steelDark, false);

  // Vault Server Rack Aisles (leaving wide central walkway x = 51..64 completely free)
  addServerMonolith('la-vault-rack-1', 48.2, -97.5);
  addServerMonolith('la-vault-rack-2', 48.2, -92.5);
  addServerMonolith('la-vault-rack-3', 48.2, -80.8);
  addServerMonolith('la-vault-rack-4', 65.8, -97.5);
  addServerMonolith('la-vault-rack-5', 65.8, -90.0);
  addServerMonolith('la-vault-rack-6', 65.8, -82.5);

  // =========================================================================
  // 3. AREA C: THE MEMORY CHAMBER (x = 52.0..84.0, z = -126.0..-102.0, y = 2.65)
  // =========================================================================
  addBox('la-c-floor', 68.0, FLOOR_Y - 0.35, -114.0, 32.8, 0.7, 24.8, mats.concreteDark, false);
  addBox('la-c-plinth', 68.0, 1.1, -114.0, 31.4, 2.4, 23.4, mats.originMonolith, false);

  // Central Memory Chamber Dais (low walkable ring platform)
  const memDais = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(5.6, 6.1, 0.24, 16)), mats.steelDark);
  memDais.position.set(68.0, FLOOR_Y + 0.1, -114.0);
  memDais.receiveShadow = true;
  group.add(memDais);
  collisions.addCylinder({
    id: 'la-memory-dais',
    x: 68.0,
    z: -114.0,
    radius: 5.7,
    minY: FLOOR_Y - 0.1,
    maxY: FLOOR_Y + 0.22,
    walkable: true,
  });

  // Outer South Wall East of Vault seam + East + North Perimeter Walls
  addBox('la-c-wall-se', 77.0, WALL_Y, -102.0, 15.6, WALL_H, 0.95, mats.concreteDark, true);
  addBox('la-c-wall-e', 84.45, WALL_Y, -114.0, 0.95, WALL_H, 25.0, mats.concreteDark, true);
  addBox('la-c-wall-n', 68.0, WALL_Y, -126.45, 33.4, WALL_H, 0.95, mats.concreteDark, true);

  // West Wall shared with Area D (doorway z = -122.5..-115.5)
  addBox('la-cd-wall-n', 52.0, WALL_Y, -124.5, 0.95, WALL_H, 4.4, mats.concreteDark, true);
  addBox('la-cd-wall-s', 52.0, WALL_Y, -108.5, 0.95, WALL_H, 14.4, mats.concreteDark, true);
  addBox('la-cd-lintel', 52.0, FLOOR_Y + 5.15, -119.0, 1.15, 1.0, 7.8, mats.steelDark, false);

  // Decorative Memory Pylons (placed around chamber corners away from doorway/dais)
  for (const [idx, px, pz] of [
    [0, 56.5, -106.0],
    [1, 79.5, -106.0],
    [2, 56.5, -122.8],
    [3, 79.5, -122.8],
  ] as const) {
    addBox(`la-c-pillar-${idx}`, px, FLOOR_Y + 2.75, pz, 1.4, 5.5, 1.4, mats.originMonolith, true);
    const crystalBand = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.5, 0.5, 1.5)), holoAccentMat);
    crystalBand.position.set(px, FLOOR_Y + 3.2, pz);
    group.add(crystalBand);
  }

  // =========================================================================
  // 4. AREA D: EXPERIMENTAL RECORDS (x = 21.0..52.0, z = -134.0..-110.0, y = 2.65)
  // =========================================================================
  addBox('la-d-floor', 36.5, FLOOR_Y - 0.35, -122.0, 31.8, 0.7, 24.8, mats.concreteDark, false);
  addBox('la-d-plinth', 36.5, 1.1, -122.0, 30.6, 2.4, 23.6, mats.originMonolith, false);

  // North & East sealing walls (North leaves Level 7 gateway x = 33.5..40.5; East seam z=-122.5..-115.5 already handled by Area C doorway)
  addBox('la-d-wall-nw', 27.0, WALL_Y, -134.45, 13.0, WALL_H, 0.95, mats.concreteDark, true);
  addBox('la-d-wall-ne', 46.5, WALL_Y, -134.45, 12.0, WALL_H, 0.95, mats.concreteDark, true);
  addBox('la-d-lintel-n', 37.0, FLOOR_Y + 5.15, -134.45, 7.8, 1.0, 1.15, mats.steelDark, false);
  addBox('la-d-wall-en', 52.0, WALL_Y, -130.5, 0.95, WALL_H, 8.2, mats.concreteDark, true);
  // West Panoramic Chasm Overlook overlooking The Origin
  addPanoramicWallZ('la-d-wall-w', 20.55, -122.0, 25.0);

  // South Wall shared with Area E (doorway x = 27.5..33.5)
  addBox('la-de-wall-w', 24.0, WALL_Y, -110.0, 7.2, WALL_H, 0.95, mats.concreteDark, true);
  addBox('la-de-wall-e', 43.0, WALL_Y, -110.0, 19.2, WALL_H, 0.95, mats.concreteDark, true);
  addBox('la-de-lintel', 30.5, FLOOR_Y + 5.15, -110.0, 6.8, 1.0, 1.15, mats.steelDark, false);

  // Research Testbed Alcove Banks along North Lab Wall
  addServerMonolith('la-exp-rack-1', 26.5, -131.5, 3.6);
  addServerMonolith('la-exp-rack-2', 46.5, -131.5, 3.6);

  // =========================================================================
  // 5. AREA E: THE ARCHIVE CORE (x = 21.0..40.0, z = -110.0..-90.0, y = 2.65)
  // =========================================================================
  addBox('la-e-floor', 30.5, FLOOR_Y - 0.35, -100.0, 19.8, 0.7, 20.8, mats.concreteDark, false);
  addBox('la-e-plinth', 30.5, 1.1, -100.0, 18.6, 2.4, 19.4, mats.originMonolith, false);

  // Panoramic West Overlook aiming directly toward THE ORIGIN (x=0, z=-104)
  addPanoramicWallZ('la-e-wall-w', 20.55, -100.0, 21.0);
  addBox('la-e-wall-e', 40.45, WALL_Y, -100.0, 0.95, WALL_H, 21.0, mats.concreteDark, true);
  // Seals South West overhang outside Area A seam (Area A west wall is x = 26.55)
  addBox('la-e-wall-sw', 23.5, WALL_Y, -90.0, 6.4, WALL_H, 0.95, mats.concreteDark, true);

  // Core Circular Dais
  const coreDais = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(4.4, 4.9, 0.24, 18)), mats.steelDark);
  coreDais.position.set(30.5, FLOOR_Y + 0.1, -100.0);
  coreDais.receiveShadow = true;
  group.add(coreDais);
  collisions.addCylinder({
    id: 'la-core-dais',
    x: 30.5,
    z: -100.0,
    radius: 4.5,
    minY: FLOOR_Y - 0.1,
    maxY: FLOOR_Y + 0.22,
    walkable: true,
  });

  // Subtle wall light sconces throughout The Living Archive
  const sconceGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.85, 0.14));
  for (const [sx, sy, sz] of [
    [27.2, FLOOR_Y + 2.4, -82.0],
    [40.8, FLOOR_Y + 2.4, -79.0],
    [57.0, FLOOR_Y + 2.6, -78.2],
    [68.8, FLOOR_Y + 2.6, -90.0],
    [83.8, FLOOR_Y + 2.6, -114.0],
    [68.0, FLOOR_Y + 2.6, -125.8],
    [36.5, FLOOR_Y + 2.6, -133.8],
    [39.8, FLOOR_Y + 2.6, -100.0],
  ] as const) {
    const sconce = new THREE.Mesh(sconceGeo, cyanTrimMat);
    sconce.position.set(sx, sy, sz);
    group.add(sconce);
  }

  const ceilingHalo = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(4.2, 0.1, 8, 32)),
    holoAccentMat
  );
  ceilingHalo.rotation.x = Math.PI / 2;
  ceilingHalo.position.set(30.5, FLOOR_Y + 5.1, -100.0);
  group.add(ceilingHalo);

  pulsingMeshes.push({ mesh: aWalk, mat: cyanTrimMat, baseIntensity: 1.05 });

  return group;
}
