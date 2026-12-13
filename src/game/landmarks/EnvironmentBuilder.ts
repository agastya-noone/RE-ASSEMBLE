import * as THREE from 'three';
import type { AssetManager } from '../assets/AssetManager';
import type { WorldMaterials } from '../materials';
import { CollisionWorld, groundHeightAt } from '../physics';
import type { InteractableTarget } from '../types';
import {
  createDetailedTerminalProp,
  type GeoTracker,
  type PulsingMeshEntry,
  seededRandom,
} from './shared';

export interface AnimatedRingEntry {
  mesh: THREE.Object3D;
  speedX: number;
  speedY: number;
  speedZ: number;
}

export function buildStartPadAndGantry(
  mats: WorldMaterials,
  collisions: CollisionWorld,
  trackGeo: GeoTracker,
  localMaterials: THREE.Material[],
  pulsingMeshes: PulsingMeshEntry[],
  interactables: InteractableTarget[],
  assetManager?: AssetManager
): THREE.Group {
  const startGroup = new THREE.Group();
  startGroup.name = 'AwakeningPad';
  const startY = groundHeightAt(0, 18);

  // Two-step octagonal concrete landing pad
  const padLowerGeo = trackGeo(new THREE.CylinderGeometry(6.1, 6.6, 0.24, 8));
  const padLower = new THREE.Mesh(padLowerGeo, mats.concreteDark);
  padLower.position.set(0, startY + 0.04, 18);
  padLower.receiveShadow = true;
  startGroup.add(padLower);

  const padGeo = trackGeo(new THREE.CylinderGeometry(5.55, 5.85, 0.28, 8));
  const padMesh = new THREE.Mesh(padGeo, mats.concreteWeathered);
  padMesh.position.set(0, startY + 0.19, 18);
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

  // Glowing cyan boot-up ring inlaid with steel bezel
  const bezelGeo = trackGeo(new THREE.RingGeometry(2.02, 2.48, 32));
  bezelGeo.rotateX(-Math.PI / 2);
  const bezelMat = mats.steelDark.clone();
  bezelMat.polygonOffset = true;
  bezelMat.polygonOffsetFactor = -1;
  bezelMat.polygonOffsetUnits = -1;
  localMaterials.push(bezelMat);
  const bezelRing = new THREE.Mesh(bezelGeo, bezelMat);
  bezelRing.position.set(0, startY + 0.335, 18);
  startGroup.add(bezelRing);

  const ringGeo = trackGeo(new THREE.RingGeometry(2.12, 2.34, 32));
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = mats.cyanBeacon.clone();
  ringMat.polygonOffset = true;
  ringMat.polygonOffsetFactor = -2;
  ringMat.polygonOffsetUnits = -2;
  localMaterials.push(ringMat);
  const bootRing = new THREE.Mesh(ringGeo, ringMat);
  bootRing.position.set(0, startY + 0.34, 18);
  startGroup.add(bootRing);

  // Detailed Industrial Overhead Gantry Crane behind pad (z = 23) -> industrial_crane.glb
  const gantry = new THREE.Group();
  gantry.name = 'IndustrialCraneProceduralFallback';

  const footingGeo = trackGeo(new THREE.BoxGeometry(1.5, 0.55, 1.5));
  const legChordGeo = trackGeo(new THREE.BoxGeometry(0.22, 5.2, 0.22));
  const braceGeo = trackGeo(new THREE.BoxGeometry(0.1, 1.25, 0.1));

  for (const side of [-1, 1]) {
    const px = side * 4.3;
    const legGroup = new THREE.Group();
    legGroup.position.set(px, 0, 0);
    if (side === 1) legGroup.rotation.z = 0.06;

    const footing = new THREE.Mesh(footingGeo, mats.concreteDark);
    footing.position.y = 0.25;
    footing.castShadow = true;
    footing.receiveShadow = true;
    legGroup.add(footing);

    // 4-post lattice tower column
    for (const cx of [-0.36, 0.36]) {
      for (const cz of [-0.36, 0.36]) {
        const chord = new THREE.Mesh(legChordGeo, mats.steelDark);
        chord.position.set(cx, 2.8, cz);
        chord.castShadow = true;
        legGroup.add(chord);
      }
    }

    // Diagonal truss cross-braces
    for (let by = 0.9; by <= 4.4; by += 1.15) {
      const braceF = new THREE.Mesh(braceGeo, mats.steelRusted);
      braceF.position.set(0, by, 0.36);
      braceF.rotation.z = 0.72;
      legGroup.add(braceF);

      const braceB = new THREE.Mesh(braceGeo, mats.steelRusted);
      braceB.position.set(0, by, -0.36);
      braceB.rotation.z = -0.72;
      legGroup.add(braceB);
    }

    gantry.add(legGroup);
  }

  collisions.addBox({
    id: 'start-arch-l',
    minX: -4.95,
    maxX: -3.65,
    minY: startY,
    maxY: startY + 5.3,
    minZ: 22.35,
    maxZ: 23.65,
  });
  collisions.addBox({
    id: 'start-arch-r',
    minX: 3.65,
    maxX: 4.95,
    minY: startY,
    maxY: startY + 5.1,
    minZ: 22.35,
    maxZ: 23.65,
  });

  // Top bridge girder + hoist trolley + hanging hook cable
  const girderGroup = new THREE.Group();
  girderGroup.position.set(0, 5.4, 0);
  girderGroup.rotation.z = -0.04;

  const girderGeo = trackGeo(new THREE.BoxGeometry(10.4, 0.65, 0.95));
  const girder = new THREE.Mesh(girderGeo, mats.industrialYellow);
  girder.castShadow = true;
  girderGroup.add(girder);

  const trolleyGeo = trackGeo(new THREE.BoxGeometry(1.15, 0.42, 1.1));
  const trolley = new THREE.Mesh(trolleyGeo, mats.steelDark);
  trolley.position.set(1.4, -0.25, 0);
  trolley.castShadow = true;
  girderGroup.add(trolley);

  const hoistCableGeo = trackGeo(new THREE.CylinderGeometry(0.025, 0.025, 2.2, 6));
  const hoistCable = new THREE.Mesh(hoistCableGeo, mats.steelBrushed);
  hoistCable.position.set(1.4, -1.45, 0);
  girderGroup.add(hoistCable);

  const hookBlockGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.36, 0.24));
  const hookBlock = new THREE.Mesh(hookBlockGeo, mats.industrialYellow);
  hookBlock.position.set(1.4, -2.55, 0);
  girderGroup.add(hookBlock);

  const craneBeaconMat = mats.amberBeacon.clone();
  localMaterials.push(craneBeaconMat);
  const beaconGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.09, 0.16, 10));
  const craneBeacon = new THREE.Mesh(beaconGeo, craneBeaconMat);
  craneBeacon.position.set(-4.3, 0.42, 0);
  girderGroup.add(craneBeacon);
  pulsingMeshes.push({ mesh: craneBeacon, mat: craneBeaconMat, baseIntensity: 1.5, flicker: true });

  gantry.add(girderGroup);
  if (assetManager) {
    const craneAnchor = assetManager.mountWithFallback({
      assetId: 'industrial_crane',
      fallbackGroup: gantry,
      transform: { groundBottom: true, centerXZ: true },
    });
    craneAnchor.anchor.position.set(0, startY, 23);
    startGroup.add(craneAnchor.anchor);
  } else {
    gantry.position.set(0, startY, 23);
    startGroup.add(gantry);
  }

  // A shielded work light gives the maintenance bay a practical light source.
  const workLightMat = mats.amberBeacon.clone();
  workLightMat.color.setHex(0xffe6c6);
  workLightMat.emissive.setHex(0xffd5a5);
  workLightMat.emissiveIntensity = 0.8;
  localMaterials.push(workLightMat);

  const workLight = new THREE.Group();
  workLight.position.set(0, startY + 4.92, 22.25);
  const workLightHousing = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.9, 0.2, 0.42)),
    mats.steelDark
  );
  workLightHousing.castShadow = true;
  workLight.add(workLightHousing);

  const workLightLens = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.68, 0.045, 0.3)),
    workLightMat
  );
  workLightLens.position.y = -0.12;
  workLight.add(workLightLens);

  const workLightSpill = new THREE.PointLight(0xffd5a5, 1.8, 12, 2);
  workLightSpill.position.y = -0.2;
  workLight.add(workLightSpill);
  startGroup.add(workLight);

  // Awakening Relay Pod (-3.8, 16)
  const podGroup = createDetailedTerminalProp(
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

  // Environmental storytelling inside Awakening Bay: Dormant R-Series cradles & bay deck striping
  const bayFloorGeo = trackGeo(new THREE.BoxGeometry(16.2, 0.14, 11.4));
  const bayFloor = new THREE.Mesh(bayFloorGeo, mats.concreteDark);
  bayFloor.position.set(0, startY - 0.05, 17.8);
  bayFloor.receiveShadow = true;
  startGroup.add(bayFloor);

  const laneStripMat = mats.industrialYellow.clone();
  laneStripMat.polygonOffset = true;
  laneStripMat.polygonOffsetFactor = -1;
  localMaterials.push(laneStripMat);
  const laneGeo = trackGeo(new THREE.BoxGeometry(0.16, 0.03, 5.2));
  for (const lx of [-1.4, 1.4]) {
    const lane = new THREE.Mesh(laneGeo, laneStripMat);
    lane.position.set(lx, startY + 0.04, 14.0);
    startGroup.add(lane);
  }

  // Dormant powered-down R-series companion units on side maintenance cradles (x = +-7.1, z = 19.2)
  const cradleBaseGeo = trackGeo(new THREE.BoxGeometry(1.5, 0.24, 1.8));
  const dormantTorsoGeo = trackGeo(new THREE.BoxGeometry(0.66, 0.68, 0.44));
  const dormantHeadGeo = trackGeo(new THREE.BoxGeometry(0.48, 0.3, 0.34));
  const dormantLegGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.44, 0.22));
  for (const side of [-1, 1]) {
    const cx = side * 7.1;
    const dock = new THREE.Group();
    dock.position.set(cx, startY + 0.02, 19.2);
    dock.rotation.y = side * -0.45;

    const cradle = new THREE.Mesh(cradleBaseGeo, mats.concreteWeathered);
    cradle.position.y = 0.12;
    cradle.receiveShadow = true;
    cradle.castShadow = true;
    dock.add(cradle);

    const torso = new THREE.Mesh(dormantTorsoGeo, mats.steelRusted);
    torso.position.set(0, 0.85, 0);
    torso.rotation.x = 0.18;
    torso.castShadow = true;
    dock.add(torso);

    const head = new THREE.Mesh(dormantHeadGeo, mats.robotDarkFrame);
    head.position.set(0, 1.36, 0.08);
    head.rotation.set(0.32, side * 0.25, side * 0.14);
    head.castShadow = true;
    dock.add(head);

    for (const lx of [-0.18, 0.18]) {
      const leg = new THREE.Mesh(dormantLegGeo, mats.steelDark);
      leg.position.set(lx, 0.42, 0);
      dock.add(leg);
    }

    startGroup.add(dock);
    collisions.addBox({
      id: `awakening-dormant-cradle-${side < 0 ? 'l' : 'r'}`,
      minX: cx - 0.9,
      maxX: cx + 0.9,
      minY: startY,
      maxY: startY + 1.55,
      minZ: 18.2,
      maxZ: 20.2,
    });
  }

  return startGroup;
}

export function buildRuinsAndBuildings(
  mats: WorldMaterials,
  collisions: CollisionWorld,
  trackGeo: GeoTracker,
  assetManager?: AssetManager,
  localMaterials: THREE.Material[] = []
): THREE.Group {
  const ruinsGroup = new THREE.Group();
  ruinsGroup.name = 'AbandonedRuinsAndBuildings';
  const presentArchitecture = new THREE.Group();
  presentArchitecture.name = 'PresentCollapsedArchitecture';
  presentArchitecture.userData.timelineState = 'present';
  const pastArchitecture = new THREE.Group();
  pastArchitecture.name = 'PastIntactArchitecture';
  pastArchitecture.userData.timelineState = 'past';
  pastArchitecture.visible = false;
  ruinsGroup.add(presentArchitecture, pastArchitecture);

  const cleanFacade = new THREE.MeshStandardMaterial({
    color: 0x9aadb3,
    metalness: 0.62,
    roughness: 0.34,
  });
  const cleanGlass = new THREE.MeshStandardMaterial({
    color: 0x365966,
    emissive: 0x1d6773,
    emissiveIntensity: 0.48,
    metalness: 0.28,
    roughness: 0.2,
  });
  const cleanPaving = new THREE.MeshStandardMaterial({
    color: 0x87989b,
    metalness: 0.42,
    roughness: 0.4,
  });
  const cleanContainer = new THREE.MeshStandardMaterial({
    color: 0x718c94,
    metalness: 0.68,
    roughness: 0.3,
  });
  localMaterials.push(cleanFacade, cleanGlass, cleanPaving, cleanContainer);

  // =========================================================================
  // 1. CORRUGATED CARGO CONTAINERS WITH RIBS & LOCKING BARS
  // =========================================================================
  const containers: {
    x: number;
    z: number;
    w: number;
    h: number;
    d: number;
    rotY: number;
    mat: THREE.MeshStandardMaterial;
  }[] = [
    { x: 14.5, z: 9.0, w: 2.6, h: 2.1, d: 5.2, rotY: 0.18, mat: mats.industrialYellow },
    { x: 18.2, z: 7.4, w: 2.6, h: 1.4, d: 4.4, rotY: -0.25, mat: mats.industrialTeal },
    { x: 22.0, z: -15.5, w: 2.8, h: 2.2, d: 5.6, rotY: 0.08, mat: mats.steelRusted },
    { x: 25.5, z: -18.2, w: 2.8, h: 2.2, d: 5.2, rotY: -0.4, mat: mats.industrialYellow },
    { x: -12.5, z: 11.5, w: 2.2, h: 1.35, d: 2.2, rotY: 0.3, mat: mats.industrialTeal },
  ];

  const ribGeo = trackGeo(new THREE.BoxGeometry(0.1, 1, 0.12));
  const cornerPostGeo = trackGeo(new THREE.BoxGeometry(0.18, 1, 0.18));
  const lockBarGeo = trackGeo(new THREE.CylinderGeometry(0.025, 0.025, 1, 6));

  containers.forEach((c, idx) => {
    const cy = groundHeightAt(c.x, c.z);
    const cGroup = new THREE.Group();
    cGroup.position.set(c.x, cy + c.h / 2 - 0.06, c.z);
    cGroup.rotation.y = c.rotY;

    const bodyGeo = trackGeo(new THREE.BoxGeometry(c.w, c.h, c.d));
    const mesh = new THREE.Mesh(bodyGeo, c.mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    cGroup.add(mesh);

    // Corner structural frame posts
    for (const sx of [-c.w / 2 + 0.06, c.w / 2 - 0.06]) {
      for (const sz of [-c.d / 2 + 0.06, c.d / 2 - 0.06]) {
        const post = new THREE.Mesh(cornerPostGeo, mats.steelDark);
        post.position.set(sx, 0, sz);
        post.scale.set(1, c.h + 0.04, 1);
        cGroup.add(post);
      }
    }

    const maintainedContainer = new THREE.Group();
    maintainedContainer.name = `PastCargoContainer_${idx}`;
    maintainedContainer.position.copy(cGroup.position);
    maintainedContainer.rotation.y = c.rotY;
    const cleanBody = new THREE.Mesh(bodyGeo, cleanContainer);
    cleanBody.castShadow = true;
    cleanBody.receiveShadow = true;
    maintainedContainer.add(cleanBody);
    for (const sx of [-c.w / 2 + 0.06, c.w / 2 - 0.06]) {
      for (const sz of [-c.d / 2 + 0.06, c.d / 2 - 0.06]) {
        const post = new THREE.Mesh(cornerPostGeo, mats.steelBrushed);
        post.position.set(sx, 0, sz);
        post.scale.set(1, c.h + 0.04, 1);
        maintainedContainer.add(post);
      }
    }

    // Corrugated steel vertical ribs along sides
    const ribCount = Math.max(3, Math.floor(c.d / 0.55));
    for (let r = 0; r < ribCount; r++) {
      const rz = -c.d / 2 + 0.4 + (r / Math.max(1, ribCount - 1)) * (c.d - 0.8);
      for (const sx of [-c.w / 2 - 0.02, c.w / 2 + 0.02]) {
        const rib = new THREE.Mesh(ribGeo, c.mat);
        rib.position.set(sx, 0, rz);
        rib.scale.set(1, c.h * 0.88, 1);
        cGroup.add(rib);
        const cleanRib = new THREE.Mesh(ribGeo, cleanContainer);
        cleanRib.position.copy(rib.position);
        cleanRib.scale.copy(rib.scale);
        maintainedContainer.add(cleanRib);
      }
    }

    // Rear locking bars on +Z door end
    for (const lx of [-0.35, 0.35]) {
      const bar = new THREE.Mesh(lockBarGeo, mats.steelBrushed);
      bar.position.set(lx, 0, c.d / 2 + 0.04);
      bar.scale.set(1, c.h * 0.85, 1);
      cGroup.add(bar);
      const cleanBar = new THREE.Mesh(lockBarGeo, mats.steelBrushed);
      cleanBar.position.copy(bar.position);
      cleanBar.scale.copy(bar.scale);
      maintainedContainer.add(cleanBar);
    }

    // Organic moss patch on top
    const mossGeo = trackGeo(new THREE.DodecahedronGeometry(0.55, 1));
    const moss = new THREE.Mesh(mossGeo, mats.mossGreen);
    moss.position.set(0.15, c.h / 2 + 0.04, -0.2);
    moss.scale.set(c.w * 0.45, 0.16, c.d * 0.35);
    cGroup.add(moss);

    presentArchitecture.add(cGroup);
    pastArchitecture.add(maintainedContainer);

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

  // =========================================================================
  // 2. ABANDONED CONCRETE BUILDING SHELL & BROKEN OVERPASS -> industrial_building.glb
  // =========================================================================
  const bldgY = groundHeightAt(24, -29);
  const bldgGroup = new THREE.Group();
  bldgGroup.name = 'IndustrialBuildingProceduralFallback';

  // Concrete building floor foundation
  const floorGeo = trackGeo(new THREE.BoxGeometry(10.5, 0.35, 8.2));
  const floor = new THREE.Mesh(floorGeo, mats.concreteDark);
  floor.position.set(0, 0.12, 0);
  floor.receiveShadow = true;
  bldgGroup.add(floor);

  // Broken north concrete wall with blown-out window frames & exposed rebar
  const wallLeftGeo = trackGeo(new THREE.BoxGeometry(3.4, 3.6, 0.55));
  const wallRightGeo = trackGeo(new THREE.BoxGeometry(3.2, 2.7, 0.55));
  const wallSillGeo = trackGeo(new THREE.BoxGeometry(3.9, 1.1, 0.55));
  const rebarGeo = trackGeo(new THREE.CylinderGeometry(0.024, 0.024, 0.9, 6));

  const wLeft = new THREE.Mesh(wallLeftGeo, mats.concreteWeathered);
  wLeft.position.set(-3.4, 1.9, -3.6);
  wLeft.castShadow = true;
  wLeft.receiveShadow = true;
  bldgGroup.add(wLeft);

  const wSill = new THREE.Mesh(wallSillGeo, mats.concreteWeathered);
  wSill.position.set(0.2, 0.65, -3.6);
  wSill.castShadow = true;
  wSill.receiveShadow = true;
  bldgGroup.add(wSill);

  const wRight = new THREE.Mesh(wallRightGeo, mats.concreteWeathered);
  wRight.position.set(3.5, 1.45, -3.6);
  wRight.castShadow = true;
  wRight.receiveShadow = true;
  bldgGroup.add(wRight);

  // Exposed rusted steel rebar rods jutting out of broken concrete wall tops
  for (const [rx, ry, rz, tilt] of [
    [-2.1, 3.8, -3.6, 0.25],
    [-1.85, 3.7, -3.55, -0.18],
    [2.6, 2.95, -3.6, 0.32],
    [3.1, 2.9, -3.58, -0.22],
    [4.1, 2.95, -3.62, 0.14],
  ]) {
    const rod = new THREE.Mesh(rebarGeo, mats.steelRusted);
    rod.position.set(rx, ry, rz);
    rod.rotation.z = tilt;
    bldgGroup.add(rod);
  }

  // Collapsed overpass concrete pillars & cracked deck slab
  const colGeo = trackGeo(new THREE.CylinderGeometry(0.92, 1.12, 7.0, 16));
  const capGeo = trackGeo(new THREE.BoxGeometry(6.2, 1.05, 2.6));

  const pillar1 = new THREE.Mesh(colGeo, mats.concreteWeathered);
  pillar1.position.set(-4.0, 3.5, 1.0);
  pillar1.castShadow = true;
  pillar1.receiveShadow = true;
  bldgGroup.add(pillar1);

  const pillar2 = new THREE.Mesh(colGeo, mats.concreteWeathered);
  pillar2.position.set(3.0, 3.3, -1.0);
  pillar2.rotation.z = -0.1;
  pillar2.castShadow = true;
  bldgGroup.add(pillar2);

  const capBeam = new THREE.Mesh(capGeo, mats.concreteDark);
  capBeam.position.set(-0.5, 6.9, 0);
  capBeam.rotation.set(0, 0.24, -0.07);
  capBeam.castShadow = true;
  bldgGroup.add(capBeam);

  // Steel I-beam girder resting diagonally off the broken wall
  const fallenGirderGeo = trackGeo(new THREE.BoxGeometry(5.8, 0.34, 0.34));
  const fallenGirder = new THREE.Mesh(fallenGirderGeo, mats.steelRusted);
  fallenGirder.position.set(0.6, 1.35, 2.6);
  fallenGirder.rotation.set(0, -0.3, -0.28);
  fallenGirder.castShadow = true;
  bldgGroup.add(fallenGirder);

  if (assetManager) {
    const buildingAnchor = assetManager.mountWithFallback({
      assetId: 'industrial_building',
      fallbackGroup: bldgGroup,
      transform: { groundBottom: true, centerXZ: true },
    });
    buildingAnchor.anchor.position.set(24, bldgY, -30);
    presentArchitecture.add(buildingAnchor.anchor);
  } else {
    bldgGroup.position.set(24, bldgY, -30);
    presentArchitecture.add(bldgGroup);
  }

  const intactBuilding = new THREE.Group();
  intactBuilding.name = 'PastIndustrialBuilding';
  intactBuilding.position.set(24, bldgY, -30);
  const addIntactPart = (
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    x: number,
    y: number,
    z: number,
    castShadow = true
  ) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    intactBuilding.add(mesh);
  };
  addIntactPart(trackGeo(new THREE.BoxGeometry(10.5, 0.35, 8.2)), cleanFacade, 0, 0.12, 0);
  addIntactPart(trackGeo(new THREE.BoxGeometry(10.1, 0.32, 0.38)), mats.steelBrushed, 0, 0.48, -3.72);
  addIntactPart(trackGeo(new THREE.BoxGeometry(10.1, 0.32, 0.38)), mats.steelBrushed, 0, 0.48, 3.72);
  addIntactPart(trackGeo(new THREE.BoxGeometry(0.34, 7.15, 0.34)), cleanFacade, -4.0, 3.58, 1.0);
  addIntactPart(trackGeo(new THREE.BoxGeometry(0.34, 6.7, 0.34)), cleanFacade, 3.0, 3.35, -1.0);
  addIntactPart(trackGeo(new THREE.BoxGeometry(9.8, 0.42, 7.8)), cleanFacade, 0, 7.1, 0, false);

  const intactFacadeBar = trackGeo(new THREE.BoxGeometry(3.2, 0.18, 0.12));
  const intactWindowGeo = trackGeo(new THREE.BoxGeometry(1.35, 2.0, 0.08));
  for (const x of [-3.35, -1.12, 1.12, 3.35]) {
    addIntactPart(intactWindowGeo, cleanGlass, x, 2.55, -3.88, false);
    addIntactPart(intactWindowGeo, cleanGlass, x, 2.55, 3.88, false);
    const mullion = new THREE.Mesh(intactFacadeBar, mats.steelBrushed);
    mullion.position.set(x, 2.55, -3.97);
    mullion.castShadow = false;
    intactBuilding.add(mullion);
  }
  for (const z of [-2.4, 0, 2.4]) {
    addIntactPart(
      trackGeo(new THREE.BoxGeometry(0.08, 2.0, 1.55)),
      cleanGlass,
      -5.0,
      2.55,
      z,
      false
    );
    addIntactPart(
      trackGeo(new THREE.BoxGeometry(0.08, 2.0, 1.55)),
      cleanGlass,
      5.0,
      2.55,
      z,
      false
    );
  }
  const intactRoofTrim = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(10.3, 0.16, 0.16)),
    mats.originTrim
  );
  intactRoofTrim.position.set(0, 7.34, -3.9);
  intactBuilding.add(intactRoofTrim);
  pastArchitecture.add(intactBuilding);

  collisions.addCylinder({
    id: 'overpass-p1',
    x: 20,
    z: -29,
    radius: 1.1,
    minY: bldgY,
    maxY: bldgY + 7.0,
  });
  collisions.addCylinder({
    id: 'overpass-p2',
    x: 27,
    z: -31,
    radius: 1.1,
    minY: bldgY,
    maxY: bldgY + 6.6,
  });
  collisions.addBox({
    id: 'ruined-building-wall',
    minX: 18.8,
    maxX: 29.2,
    minY: bldgY,
    maxY: bldgY + 3.8,
    minZ: -34.0,
    maxZ: -33.2,
  });

  // Additional broken concrete wall ruin on west flank (-12, -36)
  const westWallY = groundHeightAt(-13, -36);
  const westWallGroup = new THREE.Group();
  westWallGroup.position.set(-13, westWallY, -36);
  westWallGroup.rotation.y = 0.28;

  const ww1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.8, 2.4, 0.55)), mats.concreteWeathered);
  ww1.position.y = 1.15;
  ww1.castShadow = true;
  ww1.receiveShadow = true;
  westWallGroup.add(ww1);

  const wwButtress = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.85, 2.9, 1.2)), mats.concreteDark);
  wwButtress.position.set(-2.2, 1.4, 0);
  wwButtress.castShadow = true;
  westWallGroup.add(wwButtress);

  for (const rx of [-1.0, -0.6, 0.8, 1.4]) {
    const r = new THREE.Mesh(rebarGeo, mats.steelRusted);
    r.position.set(rx, 2.55, 0);
    r.rotation.z = (rx % 2 === 0 ? 1 : -1) * 0.22;
    westWallGroup.add(r);
  }
  presentArchitecture.add(westWallGroup);

  const restoredWestFacade = new THREE.Group();
  restoredWestFacade.name = 'PastTransitFacade';
  restoredWestFacade.position.set(-13, westWallY, -36);
  restoredWestFacade.rotation.y = 0.28;
  const restoredFacadePanel = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(4.9, 2.75, 0.5)),
    cleanFacade
  );
  restoredFacadePanel.position.y = 1.38;
  restoredFacadePanel.receiveShadow = true;
  restoredWestFacade.add(restoredFacadePanel);
  const restoredFacadeWindowGeo = trackGeo(new THREE.BoxGeometry(0.88, 1.35, 0.06));
  for (const wx of [-1.4, 0, 1.4]) {
    const window = new THREE.Mesh(restoredFacadeWindowGeo, cleanGlass);
    window.position.set(wx, 1.65, 0.29);
    restoredWestFacade.add(window);
    const divider = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.04, 0.12, 0.08)),
      mats.steelBrushed
    );
    divider.position.set(wx, 1.65, 0.34);
    restoredWestFacade.add(divider);
  }
  pastArchitecture.add(restoredWestFacade);
  collisions.addBox({
    id: 'west-ruin-wall',
    minX: -15.6,
    maxX: -10.4,
    minY: westWallY,
    maxY: westWallY + 2.8,
    minZ: -37.2,
    maxZ: -34.8,
  });

  // =========================================================================
  // 3. REINFORCED INDUSTRIAL SUPPLY CRATES (Walkable Stepping Obstacles)
  // =========================================================================
  const cratePositions: [number, number, number][] = [
    [4.5, 10.5, 1.1],
    [-5.8, 7.2, 1.35],
    [8.2, -13.5, 1.5],
    [-6.5, -24.0, 1.2],
    [11.5, -34.0, 1.4],
  ];
  cratePositions.forEach(([cx, cz, size], idx) => {
    const cy = groundHeightAt(cx, cz);
    const crateGroup = new THREE.Group();
    crateGroup.position.set(cx, cy + size / 2 - 0.05, cz);

    const core = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(size * 0.92, size * 0.92, size * 0.92)),
      idx % 2 === 0 ? mats.concreteWeathered : mats.industrialTeal
    );
    core.castShadow = true;
    core.receiveShadow = true;
    crateGroup.add(core);

    const frame = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(size, size * 0.16, size)),
      mats.steelDark
    );
    frame.position.y = size * 0.42;
    frame.castShadow = true;
    crateGroup.add(frame);

    const baseFrame = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(size, size * 0.16, size)),
      mats.steelDark
    );
    baseFrame.position.y = -size * 0.42;
    crateGroup.add(baseFrame);

    ruinsGroup.add(crateGroup);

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

  // =========================================================================
  // 4. CONTINUOUS SECTOR TRANSITION WALKWAYS & HIGH-VOLTAGE CONDUIT PYLONS
  // =========================================================================
  const addWalkwaySlabs = (
    ax: number,
    az: number,
    bx: number,
    bz: number,
    steps: number,
    width: number,
    depth: number,
    withBollards: boolean
  ) => {
    const slabGeo = trackGeo(new THREE.BoxGeometry(width, 0.14, depth));
    const curbGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.09, 0.56, 8));
    const capGeo = trackGeo(new THREE.SphereGeometry(0.09, 8, 6));
    const angle = Math.atan2(bx - ax, bz - az);

    for (let i = 0; i < steps; i++) {
      const t = (i + 0.5) / steps;
      const sx = THREE.MathUtils.lerp(ax, bx, t);
      const sz = THREE.MathUtils.lerp(az, bz, t);
      const sy = groundHeightAt(sx, sz);

      const slab = new THREE.Mesh(slabGeo, mats.concreteWeathered);
      slab.position.set(sx, sy + 0.02, sz);
      slab.rotation.y = angle;
      slab.receiveShadow = true;
      ruinsGroup.add(slab);

      if (withBollards && i % 2 === 0) {
        const perpX = Math.cos(angle) * (width * 0.52);
        const perpZ = -Math.sin(angle) * (width * 0.52);
        for (const side of [-1, 1]) {
          const px = sx + perpX * side;
          const pz = sz + perpZ * side;
          const py = groundHeightAt(px, pz);
          const post = new THREE.Mesh(curbGeo, mats.steelDark);
          post.position.set(px, py + 0.28, pz);
          post.castShadow = true;
          const cap = new THREE.Mesh(capGeo, mats.amberBeacon);
          cap.position.set(px, py + 0.58, pz);
          ruinsGroup.add(post, cap);
        }
      }
    }
  };

  // Level 1 Exit -> Level 2 Railway Overlook & Track Junction
  addWalkwaySlabs(0, 10.6, 2.8, 2.0, 6, 3.0, 1.35, true);

  // Level 2 West Shuttle Stop -> Level 3 Substation East Laser Gate
  addWalkwaySlabs(-14.6, -4.0, -15.5, -11.5, 5, 2.8, 1.35, true);

  // Level 3 -> Level 4 Origin Plaza Stepped Approach Walkway
  addWalkwaySlabs(0, -37.5, 0, -45.5, 5, 5.2, 1.5, false);

  // High-Voltage Conduit Pylons guiding the player from Substation 02 NE -> Origin Gate Plaza
  const pylonCoords: [number, number][] = [
    [-17.4, -25.6],
    [-12.4, -33.2],
    [-6.6, -41.4],
    [-2.4, -48.6],
  ];
  const pylonPoleGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.24, 5.8, 10));
  const pylonCrossGeo = trackGeo(new THREE.BoxGeometry(2.2, 0.22, 0.28));
  const pylonFootGeo = trackGeo(new THREE.BoxGeometry(0.95, 0.35, 0.95));

  pylonCoords.forEach(([px, pz], idx) => {
    const py = groundHeightAt(px, pz);
    const pGroup = new THREE.Group();
    pGroup.position.set(px, py, pz);
    pGroup.rotation.y = 0.62;

    const foot = new THREE.Mesh(pylonFootGeo, mats.concreteDark);
    foot.position.y = 0.17;
    foot.receiveShadow = true;
    const pole = new THREE.Mesh(pylonPoleGeo, mats.steelDark);
    pole.position.y = 3.0;
    pole.castShadow = true;
    const arm = new THREE.Mesh(pylonCrossGeo, mats.steelBrushed);
    arm.position.y = 5.45;
    arm.castShadow = true;
    pGroup.add(foot, pole, arm);
    ruinsGroup.add(pGroup);

    collisions.addCylinder({
      id: `conduit-pylon-${idx}`,
      x: px,
      z: pz,
      radius: 0.45,
      minY: py,
      maxY: py + 5.8,
    });
  });

  // Draping overhead feeder lines along the Substation -> Origin corridor
  for (let i = 0; i < pylonCoords.length - 1; i++) {
    const [ax, az] = pylonCoords[i];
    const [bx, bz] = pylonCoords[i + 1];
    const ay = groundHeightAt(ax, az) + 5.45;
    const by = groundHeightAt(bx, bz) + 5.45;
    const midX = (ax + bx) * 0.5;
    const midZ = (az + bz) * 0.5;
    const midY = (ay + by) * 0.5 - 0.85;
    const wireCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(ax, ay, az),
      new THREE.Vector3(midX, midY, midZ),
      new THREE.Vector3(bx, by, bz),
    ]);
    const wireGeo = trackGeo(new THREE.TubeGeometry(wireCurve, 12, 0.055, 6, false));
    ruinsGroup.add(new THREE.Mesh(wireGeo, mats.cableRubber));
  }

  // Framing Origin Approach Sentinel Monoliths (z = -43.5 & -47.0)
  const sentGeo = trackGeo(new THREE.BoxGeometry(1.1, 4.4, 1.1));
  const sentStripGeo = trackGeo(new THREE.BoxGeometry(0.18, 3.6, 1.18));
  for (const sz of [-43.5, -47.0]) {
    for (const side of [-1, 1]) {
      const sx = side * 4.8;
      const sy = groundHeightAt(sx, sz);
      const sent = new THREE.Mesh(sentGeo, mats.originMonolith);
      sent.position.set(sx, sy + 2.2, sz);
      sent.castShadow = true;
      const strip = new THREE.Mesh(sentStripGeo, mats.cyanBeacon);
      strip.position.set(sx, sy + 2.2, sz);
      ruinsGroup.add(sent, strip);

      collisions.addBox({
        id: `origin-sentinel-${sz}-${side < 0 ? 'l' : 'r'}`,
        minX: sx - 0.58,
        maxX: sx + 0.58,
        minY: sy,
        maxY: sy + 4.4,
        minZ: sz - 0.58,
        maxZ: sz + 0.58,
      });
    }
  }

  // The Past keeps the sector approaches paved and marked; the Present retains the fractured slabs above.
  const restoredRoutes: [number, number, number, number, number][] = [
    [0, 10.6, 2.8, 2.0, 2.35],
    [-14.6, -4.0, -15.5, -11.5, 2.15],
    [0, -37.5, 0, -45.5, 4.2],
  ];
  restoredRoutes.forEach(([ax, az, bx, bz, width], index) => {
    const dx = bx - ax;
    const dz = bz - az;
    const route = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(width, 0.065, Math.hypot(dx, dz))),
      cleanPaving
    );
    route.name = `PastMaintainedRoute_${index}`;
    route.position.set((ax + bx) * 0.5, groundHeightAt((ax + bx) * 0.5, (az + bz) * 0.5) + 0.075, (az + bz) * 0.5);
    route.rotation.y = Math.atan2(dx, dz);
    route.receiveShadow = true;
    pastArchitecture.add(route);
  });

  // Distant skyline pairs share footprints, but not silhouettes: intact towers in the Past,
  // fractured shells and exposed frames in the Present.
  const skyline = [
    { x: -45.3, z: 25.5, width: 8.4, depth: 8.0, height: 23.0 },
    { x: 45.0, z: 22.0, width: 9.0, depth: 8.2, height: 29.0 },
    { x: -46.0, z: -9.0, width: 9.4, depth: 8.5, height: 26.0 },
    { x: 45.8, z: -34.5, width: 8.6, depth: 9.0, height: 22.0 },
    { x: -44.8, z: -50.2, width: 8.8, depth: 7.5, height: 30.0 },
    { x: 45.5, z: -53.0, width: 9.2, depth: 8.0, height: 25.0 },
  ];
  const towerBlockGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));
  const towerWindowGeo = trackGeo(new THREE.BoxGeometry(1, 1, 0.06));
  const pastWindowMat = new THREE.MeshStandardMaterial({
    color: 0x7db5c0,
    emissive: 0x347987,
    emissiveIntensity: 0.6,
    roughness: 0.2,
    metalness: 0.24,
  });
  localMaterials.push(pastWindowMat);

  const presentPanelCount = skyline.length * 7;
  const presentFrameCount = skyline.length * 6;
  const presentRubbleCount = skyline.length * 5;
  const presentPanels = new THREE.InstancedMesh(
    towerBlockGeo,
    mats.concreteWeathered,
    presentPanelCount
  );
  const presentFrames = new THREE.InstancedMesh(
    towerBlockGeo,
    mats.steelRusted,
    presentFrameCount
  );
  const presentRubble = new THREE.InstancedMesh(
    towerBlockGeo,
    mats.rockSlate,
    presentRubbleCount
  );
  presentPanels.castShadow = true;
  presentFrames.castShadow = true;
  presentRubble.receiveShadow = true;
  const towerDummy = new THREE.Object3D();
  let panelIndex = 0;
  let frameIndex = 0;
  let rubbleIndex = 0;

  skyline.forEach((spec, towerIndex) => {
    const y = groundHeightAt(spec.x, spec.z);
    const tower = new THREE.Group();
    tower.name = `PastCivicTower_${towerIndex}`;
    tower.position.set(spec.x, y, spec.z);
    const makeTier = (scaleX: number, scaleZ: number, height: number, centerY: number) => {
      const tier = new THREE.Mesh(towerBlockGeo, cleanFacade);
      tier.position.y = centerY;
      tier.scale.set(spec.width * scaleX, height, spec.depth * scaleZ);
      tier.castShadow = true;
      tier.receiveShadow = true;
      tower.add(tier);
    };
    makeTier(1, 1, spec.height * 0.58, spec.height * 0.29);
    makeTier(0.86, 0.86, spec.height * 0.26, spec.height * 0.71);
    makeTier(0.62, 0.62, spec.height * 0.16, spec.height * 0.92);
    const crown = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(spec.width * 0.44, 0.55, spec.depth * 0.44)),
      mats.steelBrushed
    );
    crown.position.y = spec.height + 0.25;
    tower.add(crown);
    pastArchitecture.add(tower);

    const windows = new THREE.InstancedMesh(
      towerWindowGeo,
      pastWindowMat,
      Math.ceil(spec.height / 2.5) * 16
    );
    windows.name = `PastCivicTowerWindows_${towerIndex}`;
    windows.position.set(spec.x, y, spec.z);
    windows.castShadow = false;
    let windowIndex = 0;
    for (let floor = 1.8; floor < spec.height * 0.82; floor += 2.45) {
      const sideCount = Math.max(2, Math.floor(spec.width / 2.2));
      for (let column = 0; column < sideCount; column++) {
        const x = -spec.width * 0.34 + (column / Math.max(1, sideCount - 1)) * spec.width * 0.68;
        for (const sign of [-1, 1]) {
          towerDummy.position.set(x, floor, sign * (spec.depth * 0.5 + 0.035));
          towerDummy.rotation.set(0, sign < 0 ? Math.PI : 0, 0);
          towerDummy.scale.set(0.72, 0.92, 1);
          towerDummy.updateMatrix();
          windows.setMatrixAt(windowIndex++, towerDummy.matrix);
        }
      }
      const endColumnCount = Math.max(2, Math.floor(spec.depth / 2.2));
      for (let column = 0; column < endColumnCount; column++) {
        const z = -spec.depth * 0.34 + (column / Math.max(1, endColumnCount - 1)) * spec.depth * 0.68;
        for (const sign of [-1, 1]) {
          towerDummy.position.set(sign * (spec.width * 0.5 + 0.035), floor, z);
          towerDummy.rotation.set(0, Math.PI / 2, 0);
          towerDummy.scale.set(0.72, 0.92, 1);
          towerDummy.updateMatrix();
          windows.setMatrixAt(windowIndex++, towerDummy.matrix);
        }
      }
    }
    windows.count = windowIndex;
    windows.instanceMatrix.needsUpdate = true;
    windows.computeBoundingSphere();
    pastArchitecture.add(windows);

    const wallHeight = spec.height * 0.62;
    const wallPanels = [
      [spec.x - spec.width * 0.5, y + wallHeight * 0.52, spec.z, 0.22, wallHeight, spec.depth * 0.92, 0],
      [spec.x + spec.width * 0.5, y + wallHeight * 0.38, spec.z + spec.depth * 0.1, 0.24, wallHeight * 0.72, spec.depth * 0.68, 0.08],
      [spec.x + spec.width * 0.28, y + spec.height * 0.4, spec.z - spec.depth * 0.5, spec.width * 0.38, wallHeight * 0.62, 0.26, -0.06],
      [spec.x - spec.width * 0.14, y + spec.height * 0.26, spec.z + spec.depth * 0.5, spec.width * 0.52, wallHeight * 0.42, 0.25, 0.04],
      [spec.x + spec.width * 0.16, y + spec.height * 0.72, spec.z + spec.depth * 0.12, spec.width * 0.36, spec.height * 0.28, spec.depth * 0.3, 0.12],
      [spec.x - spec.width * 0.4, y + spec.height * 0.78, spec.z - spec.depth * 0.12, spec.width * 0.2, spec.height * 0.18, spec.depth * 0.38, -0.14],
      [spec.x + spec.width * 0.42, y + spec.height * 0.2, spec.z - spec.depth * 0.1, spec.width * 0.15, spec.height * 0.35, spec.depth * 0.2, 0.1],
    ] as const;
    wallPanels.forEach(([x, py, z, sx, sy, sz, tilt]) => {
      towerDummy.position.set(x, py, z);
      towerDummy.rotation.set(0, towerIndex * 0.37, tilt);
      towerDummy.scale.set(sx, sy, sz);
      towerDummy.updateMatrix();
      presentPanels.setMatrixAt(panelIndex++, towerDummy.matrix);
    });

    const exposedBeams = [
      [-1, -1, 0.44],
      [1, -1, 0.56],
      [-1, 1, 0.34],
      [1, 1, 0.48],
      [0.25, 0, 0.68],
      [-0.32, 0.28, 0.24],
    ] as const;
    exposedBeams.forEach(([sx, sz, heightScale], beamIndex) => {
      towerDummy.position.set(
        spec.x + sx * spec.width * 0.48,
        y + spec.height * heightScale * 0.5,
        spec.z + sz * spec.depth * 0.48
      );
      towerDummy.rotation.set(0, towerIndex * 0.22, beamIndex % 2 === 0 ? 0 : 0.13);
      towerDummy.scale.set(0.18, spec.height * heightScale, 0.18);
      towerDummy.updateMatrix();
      presentFrames.setMatrixAt(frameIndex++, towerDummy.matrix);
    });

    for (let piece = 0; piece < 5; piece++) {
      const angle = (piece / 5) * Math.PI * 2 + towerIndex * 0.41;
      towerDummy.position.set(
        spec.x + Math.cos(angle) * spec.width * 0.34,
        y + 0.16,
        spec.z + Math.sin(angle) * spec.depth * 0.34
      );
      towerDummy.rotation.set(0, angle, (piece % 2 ? 1 : -1) * 0.16);
      const size = 0.55 + ((piece + towerIndex) % 3) * 0.22;
      towerDummy.scale.set(size * 1.25, size * 0.45, size);
      towerDummy.updateMatrix();
      presentRubble.setMatrixAt(rubbleIndex++, towerDummy.matrix);
    }

    collisions.addBox({
      id: `civic-tower-${towerIndex}`,
      minX: spec.x - spec.width * 0.52,
      maxX: spec.x + spec.width * 0.52,
      minY: y,
      maxY: y + spec.height + 0.6,
      minZ: spec.z - spec.depth * 0.52,
      maxZ: spec.z + spec.depth * 0.52,
    });
  });

  presentPanels.count = panelIndex;
  presentFrames.count = frameIndex;
  presentRubble.count = rubbleIndex;
  for (const instanced of [presentPanels, presentFrames, presentRubble]) {
    instanced.instanceMatrix.needsUpdate = true;
    instanced.computeBoundingSphere();
    presentArchitecture.add(instanced);
  }

  return ruinsGroup;
}

export function buildOriginGateAndMegastructure(
  mats: WorldMaterials,
  collisions: CollisionWorld,
  trackGeo: GeoTracker,
  localMaterials: THREE.Material[],
  pulsingMeshes: PulsingMeshEntry[],
  animatedRings: AnimatedRingEntry[],
  interactables: InteractableTarget[],
  assetManager?: AssetManager
): THREE.Group {
  const gateAndOrigin = new THREE.Group();
  gateAndOrigin.name = 'GateAndTheOrigin';
  const gateY = groundHeightAt(0, -52);

  // =========================================================================
  // 1. SEALED ORIGIN GATE PLAZA (z = -52)
  // =========================================================================
  const plazaLower = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(11.3, 11.8, 0.25, 16)),
    mats.concreteDark
  );
  plazaLower.position.set(0, gateY + 0.02, -52);
  plazaLower.receiveShadow = true;
  gateAndOrigin.add(plazaLower);

  const plaza = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(10.5, 10.9, 0.32, 16)),
    mats.concreteWeathered
  );
  plaza.position.set(0, gateY + 0.16, -52);
  plaza.receiveShadow = true;
  gateAndOrigin.add(plaza);

  collisions.addCylinder({
    id: 'gate-plaza',
    x: 0,
    z: -52,
    radius: 10.6,
    minY: gateY - 0.5,
    maxY: gateY + 0.32,
    walkable: true,
  });

  // Armored Monolith Gate Buttresses, Lintel, Blast Doors & Seal -> origin_gate.glb
  const gateStructureGroup = new THREE.Group();
  gateStructureGroup.name = 'OriginGateProceduralFallback';

  const pillarGeo = trackGeo(new THREE.BoxGeometry(3.2, 11.6, 3.2));
  const ribGeo = trackGeo(new THREE.BoxGeometry(3.55, 0.38, 3.55));
  for (const side of [-1, 1]) {
    const gx = side * 6.5;
    const tower = new THREE.Mesh(pillarGeo, mats.originMonolith);
    tower.position.set(gx, 5.75, 0);
    tower.castShadow = true;
    tower.receiveShadow = true;
    gateStructureGroup.add(tower);

    for (const ry of [2.0, 5.5, 9.0, 11.2]) {
      const collar = new THREE.Mesh(ribGeo, mats.originTrim);
      collar.position.set(gx, ry, 0);
      gateStructureGroup.add(collar);
    }
  }

  collisions.addBox({
    id: 'gate-pillar-l',
    minX: -8.1,
    maxX: -4.9,
    minY: gateY,
    maxY: gateY + 11.5,
    minZ: -56.6,
    maxZ: -53.4,
  });
  collisions.addBox({
    id: 'gate-pillar-r',
    minX: 4.9,
    maxX: 8.1,
    minY: gateY,
    maxY: gateY + 11.5,
    minZ: -56.6,
    maxZ: -53.4,
  });

  const lintel = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(17.8, 2.5, 3.8)),
    mats.originMonolith
  );
  lintel.position.set(0, 11.8, 0);
  lintel.castShadow = true;
  gateStructureGroup.add(lintel);

  // Heavy Ribbed Blast Doors with Hydraulic Locking Rams
  const doorPanelGeo = trackGeo(new THREE.BoxGeometry(4.75, 8.9, 1.1));
  const doorRibGeo = trackGeo(new THREE.BoxGeometry(4.4, 0.32, 1.32));
  const ramGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.22, 2.2, 10));
  ramGeo.rotateZ(Math.PI / 2);

  for (const side of [-1, 1]) {
    const dx = side * 2.42;
    const doorWing = new THREE.Group();
    doorWing.name = side === -1 ? 'OriginDoorLeft' : 'OriginDoorRight';

    const door = new THREE.Mesh(doorPanelGeo, mats.steelDark);
    door.position.set(dx, 4.5, -0.1);
    door.castShadow = true;
    door.receiveShadow = true;
    doorWing.add(door);

    for (const ry of [1.8, 4.5, 7.2]) {
      const dRib = new THREE.Mesh(doorRibGeo, mats.originTrim);
      dRib.position.set(dx, ry, -0.1);
      doorWing.add(dRib);
    }

    const ram = new THREE.Mesh(ramGeo, mats.steelBrushed);
    ram.position.set(side * 4.3, 4.8, 0.65);
    doorWing.add(ram);

    gateStructureGroup.add(doorWing);
  }

  collisions.addBox({
    id: 'origin-locked-door',
    minX: -5.0,
    maxX: 5.0,
    minY: gateY,
    maxY: gateY + 9.2,
    minZ: -55.8,
    maxZ: -54.4,
  });

  // Armored Seal Emblem + Ring
  const sealMat = mats.amberBeacon.clone();
  localMaterials.push(sealMat);
  const sealRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.35, 0.14, 10, 24)),
    mats.originTrim
  );
  sealRing.position.set(0, 4.8, 0.68);
  gateStructureGroup.add(sealRing);

  const sealCore = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.95, 1)), sealMat);
  sealCore.position.set(0, 4.8, 0.75);
  gateStructureGroup.add(sealCore);
  pulsingMeshes.push({ mesh: sealCore, mat: sealMat, baseIntensity: 1.7 });

  if (assetManager) {
    const gateAnchor = assetManager.mountWithFallback({
      assetId: 'origin_gate',
      fallbackGroup: gateStructureGroup,
      transform: { groundBottom: true, centerXZ: true },
    });
    gateAnchor.anchor.position.set(0, gateY, -55);
    gateAndOrigin.add(gateAnchor.anchor);
  } else {
    gateStructureGroup.position.set(0, gateY, -55);
    gateAndOrigin.add(gateStructureGroup);
  }

  // Interactive Gate Console at (4.4, -49.5)
  const gateTerm = createDetailedTerminalProp(
    4.4,
    gateY + 0.3,
    -49.5,
    mats,
    trackGeo,
    localMaterials,
    pulsingMeshes,
    'amber'
  );
  gateAndOrigin.add(gateTerm.group);
  collisions.addCylinder({
    id: 'gate-term-col',
    x: 4.4,
    z: -49.5,
    radius: 0.58,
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

  // =========================================================================
  // 2. NORTHERN VIADUCT BRIDGE -> LEVEL 4 ORIGIN CENTRAL AI CHAMBER
  // =========================================================================
  const bridge = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(9.0, 0.72, 33.5)),
    mats.concreteWeathered
  );
  bridge.position.set(0, gateY - 0.34, -73.8);
  bridge.receiveShadow = true;
  gateAndOrigin.add(bridge);

  collisions.addBox({
    id: 'origin-viaduct-deck',
    minX: -4.5,
    maxX: 4.5,
    minY: gateY - 0.7,
    maxY: gateY + 0.02,
    minZ: -90.5,
    maxZ: -57.0,
    walkable: true,
  });

  // Glowing floor conduit guides along viaduct edges
  const viaductStripMat = mats.originCoreGlow.clone();
  localMaterials.push(viaductStripMat);
  const vStripGeo = trackGeo(new THREE.BoxGeometry(0.16, 0.06, 32.0));
  for (const vx of [-3.35, 3.35]) {
    const strip = new THREE.Mesh(vStripGeo, viaductStripMat);
    strip.position.set(vx, gateY + 0.05, -73.8);
    gateAndOrigin.add(strip);
  }

  const parapetGeo = trackGeo(new THREE.BoxGeometry(0.55, 0.95, 32.5));
  for (const px of [-4.22, 4.22]) {
    const p = new THREE.Mesh(parapetGeo, mats.concreteDark);
    p.position.set(px, gateY + 0.45, -73.8);
    p.castShadow = true;
    gateAndOrigin.add(p);

    collisions.addBox({
      id: `viaduct-parapet-${px > 0 ? 'r' : 'l'}`,
      minX: px - 0.32,
      maxX: px + 0.32,
      minY: gateY - 0.2,
      maxY: gateY + 1.05,
      minZ: -90.0,
      maxZ: -57.2,
    });
  }

  // Bridge rib arches framing the walk into The Origin
  const archRibGeo = trackGeo(new THREE.BoxGeometry(0.5, 4.6, 0.5));
  const archTopGeo = trackGeo(new THREE.BoxGeometry(9.2, 0.55, 0.55));
  for (const az of [-64, -73.5, -83]) {
    for (const ax of [-4.15, 4.15]) {
      const rib = new THREE.Mesh(archRibGeo, mats.originMonolith);
      rib.position.set(ax, gateY + 2.3, az);
      gateAndOrigin.add(rib);
    }
    const cross = new THREE.Mesh(archTopGeo, mats.originTrim);
    cross.position.set(0, gateY + 4.7, az);
    gateAndOrigin.add(cross);
  }

  // =========================================================================
  // 3. COLOSSAL MEGASTRUCTURE & WALKABLE CENTRAL AI CHAMBER — "THE ORIGIN"
  // =========================================================================
  const originGroup = new THREE.Group();
  originGroup.name = 'TheOriginSanctuary';

  // Stepped monumental base plinth whose top aligns cleanly with chamber deck (y = 0.22)
  const originPlinth = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(16.2, 22, 14.22, 12)),
    mats.concreteDark
  );
  originPlinth.position.y = 7.11;
  originPlinth.receiveShadow = true;
  originGroup.add(originPlinth);

  const chamberFloor = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(15.2, 15.6, 0.4, 16)),
    mats.originMonolith
  );
  chamberFloor.position.y = 14.04;
  chamberFloor.receiveShadow = true;
  originGroup.add(chamberFloor);

  collisions.addCylinder({
    id: 'origin-chamber-deck',
    x: 0,
    z: -104,
    radius: 15.2,
    minY: -0.5,
    maxY: 0.22,
    walkable: true,
  });

  // Concentric glowing conduit inlay rings on the Central AI Chamber deck
  const conduitMat = mats.originCoreGlow.clone();
  localMaterials.push(conduitMat);
  for (const r of [4.8, 9.4, 13.6]) {
    const ring = new THREE.Mesh(trackGeo(new THREE.RingGeometry(r - 0.14, r + 0.14, 48)), conduitMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 14.26;
    originGroup.add(ring);
  }

  // 6 Cathedral Monolith Pillars ringing the Chamber (open south portal at z = +15 toward viaduct)
  const chamberColGeo = trackGeo(new THREE.BoxGeometry(2.1, 22, 2.1));
  const chamberWallGeo = trackGeo(new THREE.BoxGeometry(10.8, 1.15, 0.85));
  for (let i = 0; i < 6; i++) {
    const angle = Math.PI / 2 + Math.PI / 6 + i * (Math.PI / 3);
    const px = Math.cos(angle) * 14.2;
    const pz = Math.sin(angle) * 14.2;

    const col = new THREE.Mesh(chamberColGeo, mats.originMonolith);
    col.position.set(px, 24.5, pz);
    col.lookAt(0, 24.5, 0);
    col.castShadow = true;
    originGroup.add(col);

    collisions.addCylinder({
      id: `origin-chamber-pillar-${i}`,
      x: px,
      z: -104 + pz,
      radius: 1.3,
      minY: 0,
      maxY: 16,
    });

    // Guardrail walls around all segments EXCEPT the south viaduct entrance (between pillar 5 and 0)
    if (i < 5) {
      const nextAngle = Math.PI / 2 + Math.PI / 6 + (i + 1) * (Math.PI / 3);
      const midAngle = (angle + nextAngle) * 0.5;
      const wx = Math.cos(midAngle) * 14.6;
      const wz = Math.sin(midAngle) * 14.6;
      const rail = new THREE.Mesh(chamberWallGeo, mats.originTrim);
      rail.position.set(wx, 14.8, wz);
      rail.lookAt(0, 14.8, 0);
      originGroup.add(rail);

      collisions.addCylinder({
        id: `origin-chamber-rail-${i}`,
        x: wx,
        z: -104 + wz,
        radius: 3.1,
        minY: 0,
        maxY: 2.2,
      });
    }
  }

  // Upper Fluted Central Spire suspended above the open Chamber canopy (starts at local y = 34)
  const crownCollar = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(11.6, 15.6, 4.0, 12)),
    mats.originTrim
  );
  crownCollar.position.y = 35.0;
  originGroup.add(crownCollar);

  const spire = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(4.4, 11.2, 62, 12)),
    mats.originMonolith
  );
  spire.position.y = 66;
  originGroup.add(spire);

  // Vertical glowing energy channels along the upper spire + chamber columns
  const conduitStripGeo = trackGeo(new THREE.BoxGeometry(0.65, 50, 0.65));
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const strip = new THREE.Mesh(conduitStripGeo, conduitMat);
    strip.position.set(Math.cos(ang) * 8.2, 46, Math.sin(ang) * 8.2);
    originGroup.add(strip);
  }

  // Three colossal angled outer buttress towers with structural ribs
  const buttressGeo = trackGeo(new THREE.BoxGeometry(5.6, 68, 7.6));
  const buttressRibGeo = trackGeo(new THREE.BoxGeometry(6.4, 1.4, 8.4));
  for (let i = 0; i < 3; i++) {
    const angle = (i / 3) * Math.PI * 2 + Math.PI / 6;
    const bx = Math.cos(angle) * 21.5;
    const bz = Math.sin(angle) * 21.5;
    const bGroup = new THREE.Group();
    bGroup.position.set(bx, 34, bz);
    bGroup.lookAt(0, 48, 0);

    const tower = new THREE.Mesh(buttressGeo, mats.originMonolith);
    bGroup.add(tower);

    for (const ry of [-18, -4, 10, 22]) {
      const rib = new THREE.Mesh(buttressRibGeo, mats.originTrim);
      rib.position.y = ry;
      bGroup.add(rib);
    }
    originGroup.add(bGroup);
  }

  // Radiant suspended crystalline Core visible high inside Chamber & across the valley!
  const originCoreMat = conduitMat;
  const originCore = new THREE.Mesh(
    trackGeo(new THREE.OctahedronGeometry(5.2, 1)),
    originCoreMat
  );
  originCore.name = 'OriginMainSpireCore';
  originCore.position.y = 24.5;
  originCore.scale.set(1, 1.65, 1);
  originGroup.add(originCore);
  const archiveFill = new THREE.PointLight(0xa6d7dc, 0.8, 22, 2);
  archiveFill.position.copy(originCore.position);
  originGroup.add(archiveFill);
  pulsingMeshes.push({ mesh: originCore, mat: originCoreMat, baseIntensity: 2.3 });

  // High Beacon Core atop Spire
  const upperCore = new THREE.Mesh(
    trackGeo(new THREE.OctahedronGeometry(6.5, 1)),
    originCoreMat
  );
  upperCore.position.y = 66;
  upperCore.scale.set(1, 1.6, 1);
  originGroup.add(upperCore);

  // Counter-rotating gyroscopic containment rings framing the Chamber ceiling
  const buildGyroRing = (radius: number, tube: number, yPos: number) => {
    const ringGroup = new THREE.Group();
    ringGroup.position.y = yPos;
    const ringMesh = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(radius, tube, 10, 40)),
      mats.originTrim
    );
    ringGroup.add(ringMesh);

    const nodeGeo = trackGeo(new THREE.BoxGeometry(tube * 2.4, tube * 2.4, tube * 2.4));
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const node = new THREE.Mesh(nodeGeo, mats.originMonolith);
      node.position.set(Math.cos(a) * radius, Math.sin(a) * radius, 0);
      ringGroup.add(node);
    }
    return ringGroup;
  };

  const outerRing = buildGyroRing(10.5, 0.72, 24.5);
  outerRing.rotation.x = 0.42;
  originGroup.add(outerRing);
  animatedRings.push({ mesh: outerRing, speedX: 0, speedY: 0.16, speedZ: 0.08 });

  const innerRing = buildGyroRing(7.6, 0.52, 24.5);
  innerRing.rotation.x = -0.55;
  originGroup.add(innerRing);
  animatedRings.push({ mesh: innerRing, speedX: 0.1, speedY: -0.24, speedZ: 0 });

  const crownRing = buildGyroRing(21.5, 1.25, 66);
  crownRing.rotation.x = 0.35;
  originGroup.add(crownRing);
  animatedRings.push({ mesh: crownRing, speedX: 0, speedY: 0.12, speedZ: 0.05 });

  if (assetManager) {
    const archiveAnchor = assetManager.mountWithFallback({
      assetId: 'origin_archive',
      fallbackGroup: originGroup,
      transform: { targetFit: [50, 97, 50], groundBottom: true, centerXZ: true },
    });
    archiveAnchor.anchor.position.set(0, -14, -104);
    gateAndOrigin.add(archiveAnchor.anchor);
  } else {
    originGroup.position.set(0, -14, -104);
    gateAndOrigin.add(originGroup);
  }

  // Bridge chasm support piers below the Northern Viaduct
  const chasmPylonGeo = trackGeo(new THREE.BoxGeometry(3.8, 25, 3.8));
  for (const pz of [-68, -82]) {
    const p = new THREE.Mesh(chasmPylonGeo, mats.concreteDark);
    p.position.set(0, -12.6, pz);
    gateAndOrigin.add(p);
  }

  const bgTowerGeo = trackGeo(new THREE.BoxGeometry(11, 50, 11));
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
    gateAndOrigin.add(tower);
  });

  return gateAndOrigin;
}

export function buildVegetationAndRocks(
  mats: WorldMaterials,
  collisions: CollisionWorld,
  trackGeo: GeoTracker,
  localMaterials: THREE.Material[] = []
): THREE.Group {
  const natureGroup = new THREE.Group();
  natureGroup.name = 'OvergrownVegetationAndRocks';
  natureGroup.userData.timelineState = 'present';
  const rand = seededRandom(4207);
  const dummy = new THREE.Object3D();

  const isNearTransitionCorridor = (x: number, z: number) => {
    // Awakening -> Railway walkway
    if (z > 0.5 && z < 12.2 && Math.abs(x - 1.2) < 3.6) return true;
    // Railway -> Substation causeway
    if (z < -1.5 && z > -15.5 && Math.abs(x + 15.0) < 3.6) return true;
    // Origin Approach Plaza Corridor
    if (z < -36.5 && z > -55.0 && Math.abs(x) < 6.4) return true;
    // Forgotten Sector excavation & entry/exit aprons
    if (x >= -78 && x <= -15.5 && z >= -52.5 && z <= -19.5) return true;
    return false;
  };

  // =========================================================================
  // 1. MULTI-CLUSTER REALISTIC TREES (Instanced Trunks + 3 Foliage Clusters)
  // =========================================================================
  const treeCoords: [number, number][] = [];
  for (let i = 0; i < 42; i++) {
    const tx = (rand() - 0.5) * 92;
    const tz = -56 + rand() * 88;
    if (Math.hypot(tx, tz - 18) < 9.5) continue;
    if (Math.abs(tz + 2) < 4.8) continue;
    if (Math.hypot(tx + 24, tz + 18) < 13.5) continue;
    if (Math.hypot(tx, tz + 52) < 13.2) continue;
    if (Math.hypot(tx - 24, tz + 30) < 8.5) continue;
    if (isNearTransitionCorridor(tx, tz)) continue;
    if (groundHeightAt(tx, tz) < -0.2) continue;
    treeCoords.push([tx, tz]);
  }

  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.4, 2.7, 10));
  const branchGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.14, 1.4, 8));
  const crownGeo = trackGeo(new THREE.IcosahedronGeometry(1.15, 1));

  const trunkInst = new THREE.InstancedMesh(trunkGeo, mats.treeBark, treeCoords.length);
  const branchInst = new THREE.InstancedMesh(branchGeo, mats.treeBark, treeCoords.length * 2);
  const crownInst = new THREE.InstancedMesh(crownGeo, mats.foliageLeaf, treeCoords.length * 3);
  trunkInst.castShadow = true;
  branchInst.castShadow = true;
  crownInst.castShadow = true;
  crownInst.receiveShadow = true;

  const leafTint = new THREE.Color();
  treeCoords.forEach(([tx, tz], i) => {
    const ty = groundHeightAt(tx, tz);
    const scale = 0.85 + rand() * 0.45;
    const yaw = rand() * Math.PI * 2;

    dummy.position.set(tx, ty + 1.25 * scale, tz);
    dummy.rotation.set((rand() - 0.5) * 0.08, yaw, (rand() - 0.5) * 0.08);
    dummy.scale.set(scale, scale, scale);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);

    // Two angled branches
    for (let b = 0; b < 2; b++) {
      const bAng = yaw + b * 2.2;
      dummy.position.set(
        tx + Math.cos(bAng) * 0.45 * scale,
        ty + 2.2 * scale,
        tz + Math.sin(bAng) * 0.45 * scale
      );
      dummy.rotation.set(0.55 * Math.sin(bAng), bAng, -0.55 * Math.cos(bAng));
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      branchInst.setMatrixAt(i * 2 + b, dummy.matrix);
    }

    // Three organic canopy clusters per tree
    const offsets: [number, number, number, number][] = [
      [0, 3.25, 0, 1.15],
      [0.72 * Math.cos(yaw), 2.75, 0.72 * Math.sin(yaw), 0.88],
      [-0.65 * Math.cos(yaw + 1.1), 2.85, -0.65 * Math.sin(yaw + 1.1), 0.82],
    ];
    offsets.forEach(([ox, oy, oz, cs], cIdx) => {
      dummy.position.set(tx + ox * scale, ty + oy * scale, tz + oz * scale);
      dummy.rotation.set(rand() * 0.5, rand() * Math.PI, rand() * 0.5);
      dummy.scale.set(scale * cs * 1.12, scale * cs * 0.88, scale * cs);
      dummy.updateMatrix();
      const idx = i * 3 + cIdx;
      crownInst.setMatrixAt(idx, dummy.matrix);

      leafTint.setHSL(0.27 + (rand() - 0.5) * 0.05, 0.28 + rand() * 0.14, 0.36 + rand() * 0.14);
      crownInst.setColorAt(idx, leafTint);
    });

    collisions.addCylinder({
      id: `tree-${i}`,
      x: tx,
      z: tz,
      radius: 0.46 * scale,
      minY: ty,
      maxY: ty + 3.2 * scale,
      timelineState: 'present',
    });
  });

  trunkInst.instanceMatrix.needsUpdate = true;
  branchInst.instanceMatrix.needsUpdate = true;
  crownInst.instanceMatrix.needsUpdate = true;
  if (crownInst.instanceColor) crownInst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  branchInst.computeBoundingSphere();
  crownInst.computeBoundingSphere();
  natureGroup.add(trunkInst, branchInst, crownInst);

  // =========================================================================
  // 2. INSTANCED 3D GRASS TUFTS & MOSSY SHRUBS
  // =========================================================================
  const bushCount = 120;
  const bushGeo = trackGeo(new THREE.IcosahedronGeometry(0.52, 1));
  const bushInst = new THREE.InstancedMesh(bushGeo, mats.mossGreen, bushCount);
  bushInst.receiveShadow = true;
  let bPlaced = 0;
  for (let i = 0; i < 190 && bPlaced < bushCount; i++) {
    const bx = (rand() - 0.5) * 96;
    const bz = -58 + rand() * 92;
    if (Math.hypot(bx, bz - 18) < 9.5) continue;
    if (isNearTransitionCorridor(bx, bz)) continue;
    const by = groundHeightAt(bx, bz);
    if (by < -0.3) continue;

    const s = 0.65 + rand() * 0.85;
    dummy.position.set(bx, by + 0.18 * s, bz);
    dummy.rotation.set(rand() * 0.4, rand() * Math.PI * 2, rand() * 0.4);
    dummy.scale.set(s * 1.25, s * 0.68, s * 1.1);
    dummy.updateMatrix();
    bushInst.setMatrixAt(bPlaced, dummy.matrix);

    leafTint.setHSL(0.28 + (rand() - 0.5) * 0.06, 0.3, 0.32 + rand() * 0.14);
    bushInst.setColorAt(bPlaced, leafTint);
    bPlaced++;
  }
  bushInst.count = bPlaced;
  bushInst.instanceMatrix.needsUpdate = true;
  if (bushInst.instanceColor) bushInst.instanceColor.needsUpdate = true;
  bushInst.computeBoundingSphere();
  natureGroup.add(bushInst);

  // 3D Tapered Grass Blade Tufts (real 3D cone/blade geometry, no image planes)
  const grassCount = 320;
  const bladeGeo = trackGeo(new THREE.ConeGeometry(0.065, 0.48, 3));
  bladeGeo.translate(0, 0.24, 0);
  const grassInst = new THREE.InstancedMesh(bladeGeo, mats.grassBlade, grassCount);
  let gPlaced = 0;
  for (let i = 0; i < 420 && gPlaced < grassCount; i++) {
    const gx = (rand() - 0.5) * 96;
    const gz = -58 + rand() * 92;
    if (Math.hypot(gx, gz - 18) < 9.2) continue;
    if (Math.hypot(gx + 24, gz + 18) < 10.5) continue;
    if (Math.hypot(gx, gz + 52) < 11.5) continue;
    if (isNearTransitionCorridor(gx, gz)) continue;
    const gy = groundHeightAt(gx, gz);
    if (gy < -0.25) continue;

    const gs = 0.7 + rand() * 0.85;
    dummy.position.set(gx, gy - 0.03, gz);
    dummy.rotation.set((rand() - 0.5) * 0.35, rand() * Math.PI * 2, (rand() - 0.5) * 0.35);
    dummy.scale.set(gs, gs * (0.8 + rand() * 0.5), gs);
    dummy.updateMatrix();
    grassInst.setMatrixAt(gPlaced, dummy.matrix);

    leafTint.setHSL(0.26 + (rand() - 0.5) * 0.06, 0.32, 0.34 + rand() * 0.15);
    grassInst.setColorAt(gPlaced, leafTint);
    gPlaced++;
  }
  grassInst.count = gPlaced;
  grassInst.instanceMatrix.needsUpdate = true;
  if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
  grassInst.computeBoundingSphere();
  natureGroup.add(grassInst);

  // =========================================================================
  // 3. DETAILED WEATHERED BOULDERS (Craggy subdivided rock geometry)
  // =========================================================================
  const rockCount = 48;
  const rockGeo = trackGeo(new THREE.DodecahedronGeometry(0.76, 1));
  // Subtle deterministic vertex crags
  const rPos = rockGeo.attributes.position;
  for (let v = 0; v < rPos.count; v++) {
    const vx = rPos.getX(v);
    const vy = rPos.getY(v);
    const vz = rPos.getZ(v);
    const n = 1 + Math.sin(vx * 5.2 + vy * 3.1) * Math.cos(vz * 4.7) * 0.14;
    rPos.setXYZ(v, vx * n, vy * n, vz * n);
  }
  rockGeo.computeVertexNormals();

  const rockInst = new THREE.InstancedMesh(rockGeo, mats.rockSlate, rockCount);
  rockInst.castShadow = true;
  rockInst.receiveShadow = true;
  let rPlaced = 0;
  for (let i = 0; i < 95 && rPlaced < rockCount; i++) {
    const rx = (rand() - 0.5) * 94;
    const rz = -58 + rand() * 90;
    if (Math.hypot(rx, rz - 18) < 9.5) continue;
    if (Math.abs(rz + 2) < 4.2) continue;
    if (Math.hypot(rx + 24, rz + 18) < 11.5) continue;
    if (isNearTransitionCorridor(rx, rz)) continue;
    const ry = groundHeightAt(rx, rz);
    if (ry < -0.4) continue;

    const s = 0.75 + rand() * 1.1;
    dummy.position.set(rx, ry + 0.22 * s, rz);
    dummy.rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI);
    dummy.scale.set(s * 1.18, s * 0.78, s);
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
        timelineState: 'present',
      });
    }
  }
  rockInst.count = rPlaced;
  rockInst.instanceMatrix.needsUpdate = true;
  rockInst.computeBoundingSphere();
  natureGroup.add(rockInst);

  const pastLandscaping = new THREE.Group();
  pastLandscaping.name = 'PastMaintainedLandscaping';
  pastLandscaping.userData.timelineState = 'past';
  pastLandscaping.visible = false;
  const planterGeo = trackGeo(new THREE.BoxGeometry(1.5, 0.42, 0.62));
  const planterMat = new THREE.MeshStandardMaterial({
    color: 0x647b80,
    metalness: 0.48,
    roughness: 0.42,
  });
  const planterTrim = new THREE.MeshStandardMaterial({
    color: 0x78a6a6,
    metalness: 0.68,
    roughness: 0.32,
  });
  const planterFoliage = new THREE.MeshStandardMaterial({
    color: 0x668d78,
    roughness: 0.78,
    metalness: 0.02,
  });
  const planterGlow = new THREE.MeshStandardMaterial({
    color: 0x4ab6bc,
    emissive: 0x1b7479,
    emissiveIntensity: 0.42,
    metalness: 0.34,
    roughness: 0.28,
  });
  const planterLightGeo = trackGeo(new THREE.BoxGeometry(1.25, 0.045, 0.06));
  const planterBushGeo = trackGeo(new THREE.IcosahedronGeometry(0.42, 1));
  localMaterials.push(planterMat, planterTrim, planterFoliage, planterGlow);
  for (const [x, z] of [
    [-6.4, 18],
    [6.4, 18],
    [-18.8, -18.0],
    [-29.5, -12.8],
    [7.6, -48.6],
    [-7.6, -48.6],
  ] as const) {
    const y = groundHeightAt(x, z);
    const planter = new THREE.Mesh(planterGeo, planterMat);
    planter.position.set(x, y + 0.21, z);
    planter.castShadow = true;
    planter.receiveShadow = true;
    pastLandscaping.add(planter);
    const trim = new THREE.Mesh(planterLightGeo, planterTrim);
    trim.position.set(x, y + 0.43, z + 0.02);
    pastLandscaping.add(trim);
    for (const offset of [-0.38, 0.38]) {
      const shrub = new THREE.Mesh(planterBushGeo, planterFoliage);
      shrub.position.set(x + offset, y + 0.7, z);
      shrub.scale.set(0.9, 0.55, 0.72);
      pastLandscaping.add(shrub);
    }
    const status = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.12, 0.1, 0.07)),
      planterGlow
    );
    status.position.set(x + 0.64, y + 0.24, z);
    pastLandscaping.add(status);
  }

  const landscapeVariants = new THREE.Group();
  landscapeVariants.name = 'TimelineLandscaping';
  landscapeVariants.add(natureGroup, pastLandscaping);
  return landscapeVariants;
}
