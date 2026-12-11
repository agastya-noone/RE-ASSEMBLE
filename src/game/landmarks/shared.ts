import * as THREE from 'three';
import type { WorldMaterials } from '../materials';

export type GeoTracker = <T extends THREE.BufferGeometry>(g: T) => T;

export interface PulsingMeshEntry {
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  baseIntensity: number;
  phaseOffset?: number;
  flicker?: boolean;
}

export function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Detailed sci-fi industrial diagnostic terminal kiosk with concrete plinth,
 * bolted steel pedestal, conduit pipe, angled glass display, and status beacon.
 */
export function createDetailedTerminalProp(
  x: number,
  y: number,
  z: number,
  mats: WorldMaterials,
  trackGeo: GeoTracker,
  localMaterials: THREE.Material[],
  pulsingMeshes: PulsingMeshEntry[],
  tone: 'cyan' | 'amber'
): { group: THREE.Group; beaconMat: THREE.MeshStandardMaterial } {
  const group = new THREE.Group();
  group.position.set(x, y, z);

  // Octagonal concrete mounting plinth + steel base flange
  const plinthGeo = trackGeo(new THREE.CylinderGeometry(0.46, 0.56, 0.22, 8));
  const plinth = new THREE.Mesh(plinthGeo, mats.concreteDark);
  plinth.position.y = 0.11;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  const flangeGeo = trackGeo(new THREE.BoxGeometry(0.48, 0.06, 0.44));
  const flange = new THREE.Mesh(flangeGeo, mats.steelDark);
  flange.position.y = 0.25;
  group.add(flange);

  // Main ribbed pedestal column + side conduit tube
  const colGeo = trackGeo(new THREE.BoxGeometry(0.36, 0.98, 0.3));
  const col = new THREE.Mesh(colGeo, mats.steelDark);
  col.position.y = 0.77;
  col.castShadow = true;
  col.receiveShadow = true;
  group.add(col);

  const ribGeo = trackGeo(new THREE.BoxGeometry(0.4, 0.05, 0.34));
  for (const ry of [0.5, 0.78, 1.04]) {
    const rib = new THREE.Mesh(ribGeo, mats.steelBrushed);
    rib.position.y = ry;
    group.add(rib);
  }

  const pipeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.22, 0.25, -0.08),
    new THREE.Vector3(-0.24, 0.65, -0.1),
    new THREE.Vector3(-0.18, 1.15, -0.05),
  ]);
  const pipeGeo = trackGeo(new THREE.TubeGeometry(pipeCurve, 8, 0.024, 6, false));
  group.add(new THREE.Mesh(pipeGeo, mats.copperCoil));

  // Angled console head with recessed optical display glass
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.36, 0.04);
  headGroup.rotation.x = -0.38;

  const casingGeo = trackGeo(new THREE.BoxGeometry(0.58, 0.38, 0.22));
  const casing = new THREE.Mesh(casingGeo, mats.robotArmor);
  casing.castShadow = true;
  headGroup.add(casing);

  const bezelGeo = trackGeo(new THREE.BoxGeometry(0.48, 0.26, 0.04));
  const bezel = new THREE.Mesh(bezelGeo, mats.robotDarkFrame);
  bezel.position.z = 0.11;
  headGroup.add(bezel);

  const screenMat = (tone === 'cyan' ? mats.cyanBeacon : mats.amberBeacon).clone();
  localMaterials.push(screenMat);
  const screenGeo = trackGeo(new THREE.PlaneGeometry(0.42, 0.2));
  const screen = new THREE.Mesh(screenGeo, screenMat);
  screen.position.z = 0.132;
  headGroup.add(screen);

  const glassGeo = trackGeo(new THREE.BoxGeometry(0.44, 0.22, 0.012));
  const glass = new THREE.Mesh(glassGeo, mats.robotVisorGlass);
  glass.position.z = 0.138;
  headGroup.add(glass);

  group.add(headGroup);

  // Beacon mast & armored status crystal
  const mastGeo = trackGeo(new THREE.CylinderGeometry(0.025, 0.032, 0.28, 8));
  const mast = new THREE.Mesh(mastGeo, mats.steelBrushed);
  mast.position.set(0.18, 1.63, -0.04);
  group.add(mast);

  const beaconMat = screenMat;
  const orbGeo = trackGeo(new THREE.OctahedronGeometry(0.11, 1));
  const orb = new THREE.Mesh(orbGeo, beaconMat);
  orb.position.set(0.18, 1.82, -0.04);
  group.add(orb);
  pulsingMeshes.push({ mesh: orb, mat: beaconMat, baseIntensity: 1.7 });

  return { group, beaconMat };
}
