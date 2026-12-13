import * as THREE from 'three';
import type { AssetManager } from '../assets/AssetManager';
import type { WorldMaterials } from '../materials';
import { CollisionWorld, groundHeightAt } from '../physics';
import type { InteractableTarget } from '../types';
import {
  createDetailedTerminalProp,
  type GeoTracker,
  type PulsingMeshEntry,
} from './shared';

function createInsulatorBushingGeometry(trackGeo: GeoTracker): THREE.LatheGeometry {
  // Stepped ceramic high-voltage insulator skirt profile
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.18, 0.0),
    new THREE.Vector2(0.18, 0.08),
    new THREE.Vector2(0.11, 0.12),
    new THREE.Vector2(0.21, 0.18),
    new THREE.Vector2(0.1, 0.25),
    new THREE.Vector2(0.19, 0.32),
    new THREE.Vector2(0.09, 0.39),
    new THREE.Vector2(0.17, 0.46),
    new THREE.Vector2(0.08, 0.53),
    new THREE.Vector2(0.15, 0.6),
    new THREE.Vector2(0.06, 0.68),
    new THREE.Vector2(0.06, 0.85),
    new THREE.Vector2(0.0, 0.88),
  ];
  return trackGeo(new THREE.LatheGeometry(pts, 16));
}

export function buildPowerStationLandmark(
  mats: WorldMaterials,
  collisions: CollisionWorld,
  trackGeo: GeoTracker,
  localMaterials: THREE.Material[],
  pulsingMeshes: PulsingMeshEntry[],
  interactables: InteractableTarget[],
  assetManager?: AssetManager
): THREE.Group {
  const powerGroup = new THREE.Group();
  powerGroup.name = 'AbandonedPowerStation';
  const pBaseY = groundHeightAt(-24, -18);

  // =========================================================================
  // 1. WEATHERED CONCRETE FOUNDATION SLAB, ACCESS STEPS & BOLLARDS
  // =========================================================================
  const slabGeo = trackGeo(new THREE.BoxGeometry(15.2, 0.52, 13.2));
  const slabMesh = new THREE.Mesh(slabGeo, mats.concreteWeathered);
  slabMesh.position.set(-24, pBaseY + 0.14, -18);
  slabMesh.receiveShadow = true;
  slabMesh.castShadow = true;
  powerGroup.add(slabMesh);

  // Access concrete ramp/steps on the east side toward the player
  const stepGeo = trackGeo(new THREE.BoxGeometry(0.9, 0.22, 3.6));
  const stepMesh = new THREE.Mesh(stepGeo, mats.concreteDark);
  stepMesh.position.set(-16.0, pBaseY + 0.08, -15.5);
  stepMesh.receiveShadow = true;
  powerGroup.add(stepMesh);

  // Safety bollards & broken perimeter fence posts
  const bollardGeo = trackGeo(new THREE.CylinderGeometry(0.1, 0.11, 0.72, 10));
  const bollardCoords: [number, number][] = [
    [-16.8, -12.0],
    [-16.8, -23.8],
    [-31.0, -12.0],
    [-31.0, -23.8],
  ];
  bollardCoords.forEach(([bx, bz]) => {
    const b = new THREE.Mesh(bollardGeo, mats.industrialYellow);
    b.position.set(bx, pBaseY + 0.76, bz);
    b.castShadow = true;
    powerGroup.add(b);
  });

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

  // =========================================================================
  // 2. INDUSTRIAL COOLING SILOS WITH BANDS, LADDERS & EXHAUST PIPES
  // =========================================================================
  const siloBaseGeo = trackGeo(new THREE.CylinderGeometry(2.55, 2.7, 0.7, 20));
  const siloBodyGeo = trackGeo(new THREE.CylinderGeometry(2.05, 2.45, 5.8, 22));
  const siloBandGeo = trackGeo(new THREE.TorusGeometry(2.26, 0.08, 8, 24));
  siloBandGeo.rotateX(Math.PI / 2);
  const siloRimGeo = trackGeo(new THREE.TorusGeometry(2.04, 0.19, 10, 24));
  siloRimGeo.rotateX(Math.PI / 2);
  const siloVentCapGeo = trackGeo(new THREE.CylinderGeometry(1.5, 1.5, 0.25, 18));

  const buildSilo = (sx: number, sz: number, tiltZ: number) => {
    const sGroup = new THREE.Group();
    sGroup.position.set(sx, pBaseY + 0.4, sz);
    sGroup.rotation.z = tiltZ;

    const sBase = new THREE.Mesh(siloBaseGeo, mats.concreteDark);
    sBase.position.y = 0.35;
    sBase.castShadow = true;
    sBase.receiveShadow = true;
    sGroup.add(sBase);

    const sBody = new THREE.Mesh(siloBodyGeo, mats.concreteWeathered);
    sBody.position.y = 3.3;
    sBody.castShadow = true;
    sBody.receiveShadow = true;
    sGroup.add(sBody);

    for (const [by, scale] of [
      [1.8, 1.04],
      [3.5, 0.98],
      [5.1, 0.92],
    ]) {
      const band = new THREE.Mesh(siloBandGeo, mats.steelRusted);
      band.position.y = by;
      band.scale.set(scale, scale, 1);
      sGroup.add(band);
    }

    const rim = new THREE.Mesh(siloRimGeo, mats.steelDark);
    rim.position.y = 6.2;
    rim.castShadow = true;
    sGroup.add(rim);

    const cap = new THREE.Mesh(siloVentCapGeo, mats.steelRusted);
    cap.position.y = 6.05;
    sGroup.add(cap);

    // Side maintenance ladder
    const railGeo = trackGeo(new THREE.CylinderGeometry(0.025, 0.025, 5.6, 6));
    for (const lx of [-0.22, 0.22]) {
      const rail = new THREE.Mesh(railGeo, mats.steelBrushed);
      rail.position.set(2.3, 3.2, lx);
      rail.rotation.z = 0.068;
      sGroup.add(rail);
    }
    const rungGeo = trackGeo(new THREE.CylinderGeometry(0.018, 0.018, 0.44, 6));
    rungGeo.rotateX(Math.PI / 2);
    for (let ry = 0.8; ry <= 5.6; ry += 0.45) {
      const rung = new THREE.Mesh(rungGeo, mats.steelBrushed);
      rung.position.set(2.48 - ry * 0.068, ry, 0);
      sGroup.add(rung);
    }

    return sGroup;
  };

  powerGroup.add(buildSilo(-28.2, -21.2, 0));
  collisions.addCylinder({
    id: 'silo-1',
    x: -28.2,
    z: -21.2,
    radius: 2.5,
    minY: pBaseY,
    maxY: pBaseY + 6.7,
    walkable: false,
  });

  powerGroup.add(buildSilo(-28.4, -15.2, -0.065));
  collisions.addCylinder({
    id: 'silo-2',
    x: -28.4,
    z: -15.2,
    radius: 2.5,
    minY: pBaseY,
    maxY: pBaseY + 6.3,
  });

  // =========================================================================
  // 3. INDUSTRIAL TURBINE GENERATOR & CYLINDRICAL COOLANT TANK
  // =========================================================================
  // Turbine generator mounted at (-22.6, -17.3) -> generator.glb
  const turbGroup = new THREE.Group();
  turbGroup.name = 'GeneratorProceduralFallback';

  const skidGeo = trackGeo(new THREE.BoxGeometry(2.8, 0.28, 1.8));
  const skid = new THREE.Mesh(skidGeo, mats.steelDark);
  skid.position.y = 0.14;
  skid.castShadow = true;
  skid.receiveShadow = true;
  turbGroup.add(skid);

  const rotorGeo = trackGeo(new THREE.CylinderGeometry(0.72, 0.72, 1.95, 20));
  rotorGeo.rotateZ(Math.PI / 2);
  const rotor = new THREE.Mesh(rotorGeo, mats.industrialTeal);
  rotor.position.set(-0.15, 1.02, 0);
  rotor.castShadow = true;
  rotor.receiveShadow = true;
  turbGroup.add(rotor);

  const coolFinGeo = trackGeo(new THREE.TorusGeometry(0.74, 0.035, 8, 22));
  coolFinGeo.rotateY(Math.PI / 2);
  for (let fx = -0.85; fx <= 0.55; fx += 0.22) {
    const fin = new THREE.Mesh(coolFinGeo, mats.steelDark);
    fin.position.set(fx, 1.02, 0);
    turbGroup.add(fin);
  }

  // Copper alternator drum & intake grille
  const altGeo = trackGeo(new THREE.CylinderGeometry(0.55, 0.55, 0.65, 18));
  altGeo.rotateZ(Math.PI / 2);
  const alt = new THREE.Mesh(altGeo, mats.copperCoil);
  alt.position.set(1.05, 0.96, 0);
  alt.castShadow = true;
  turbGroup.add(alt);

  const stackGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.22, 1.7, 12));
  const stack = new THREE.Mesh(stackGeo, mats.steelRusted);
  stack.position.set(-0.75, 2.05, -0.38);
  stack.castShadow = true;
  turbGroup.add(stack);

  if (assetManager) {
    const genAnchor = assetManager.mountWithFallback({
      assetId: 'generator',
      fallbackGroup: turbGroup,
      transform: { groundBottom: true, centerXZ: true },
    });
    genAnchor.anchor.position.set(-22.6, pBaseY + 0.4, -17.3);
    powerGroup.add(genAnchor.anchor);
  } else {
    turbGroup.position.set(-22.6, pBaseY + 0.4, -17.3);
    powerGroup.add(turbGroup);
  }
  collisions.addBox({
    id: 'xfmr-2',
    minX: -24.1,
    maxX: -21.1,
    minY: pBaseY,
    maxY: pBaseY + 2.4,
    minZ: -18.3,
    maxZ: -16.3,
    walkable: true,
  });

  // Elevated Horizontal Coolant Tank at (-23.8, -13.6)
  const tankGroup = new THREE.Group();
  tankGroup.position.set(-23.8, pBaseY + 0.4, -13.6);

  const cradleGeo = trackGeo(new THREE.BoxGeometry(0.38, 0.95, 1.5));
  for (const cx of [-1.05, 1.05]) {
    const cradle = new THREE.Mesh(cradleGeo, mats.concreteDark);
    cradle.position.set(cx, 0.47, 0);
    cradle.castShadow = true;
    tankGroup.add(cradle);
  }

  const tankCylGeo = trackGeo(new THREE.CylinderGeometry(0.75, 0.75, 2.6, 20));
  tankCylGeo.rotateZ(Math.PI / 2);
  const tankCyl = new THREE.Mesh(tankCylGeo, mats.steelRusted);
  tankCyl.position.y = 1.38;
  tankCyl.castShadow = true;
  tankCyl.receiveShadow = true;
  tankGroup.add(tankCyl);

  const domeGeo = trackGeo(new THREE.SphereGeometry(0.75, 18, 12));
  for (const dx of [-1.3, 1.3]) {
    const dome = new THREE.Mesh(domeGeo, mats.steelRusted);
    dome.position.set(dx, 1.38, 0);
    dome.scale.set(0.55, 1, 1);
    dome.castShadow = true;
    tankGroup.add(dome);
  }

  const hatchGeo = trackGeo(new THREE.CylinderGeometry(0.26, 0.26, 0.18, 12));
  const hatch = new THREE.Mesh(hatchGeo, mats.industrialYellow);
  hatch.position.set(0.35, 2.16, 0);
  tankGroup.add(hatch);

  powerGroup.add(tankGroup);
  collisions.addBox({
    id: 'coolant-tank',
    minX: -25.6,
    maxX: -22.0,
    minY: pBaseY,
    maxY: pBaseY + 2.55,
    minZ: -14.5,
    maxZ: -12.7,
    walkable: true,
  });

  // =========================================================================
  // 4. HIGH-VOLTAGE TRANSFORMERS WITH RADIATOR FINS & CERAMIC BUSHINGS
  // =========================================================================
  const bushingGeo = createInsulatorBushingGeometry(trackGeo);
  const xfmrBaseGeo = trackGeo(new THREE.BoxGeometry(2.15, 2.2, 2.15));
  const radiatorGeo = trackGeo(new THREE.BoxGeometry(0.08, 1.7, 0.38));
  const conservatorGeo = trackGeo(new THREE.CylinderGeometry(0.34, 0.34, 1.5, 14));
  conservatorGeo.rotateZ(Math.PI / 2);

  const xfmrPositions: [number, number][] = [
    [-22.5, -21.8],
    [-19.0, -21.8],
  ];

  xfmrPositions.forEach(([tx, tz], idx) => {
    const xfmr = new THREE.Group();
    xfmr.name = `TransformerProceduralFallback_${idx}`;

    const body = new THREE.Mesh(xfmrBaseGeo, mats.industrialTeal);
    body.position.y = 1.1;
    body.castShadow = true;
    body.receiveShadow = true;
    xfmr.add(body);

    // Side cooling radiator fins
    for (let f = -0.75; f <= 0.75; f += 0.25) {
      const finF = new THREE.Mesh(radiatorGeo, mats.steelDark);
      finF.position.set(f, 1.1, 1.18);
      finF.castShadow = true;
      xfmr.add(finF);

      const finB = new THREE.Mesh(radiatorGeo, mats.steelDark);
      finB.position.set(f, 1.1, -1.18);
      finB.castShadow = true;
      xfmr.add(finB);
    }

    // Top oil conservator drum
    const drum = new THREE.Mesh(conservatorGeo, mats.steelRusted);
    drum.position.set(-0.35, 2.62, -0.45);
    drum.castShadow = true;
    xfmr.add(drum);

    // Stepped ceramic insulator bushings
    for (const [bx, bz] of [
      [-0.55, 0.45],
      [0.05, 0.45],
      [0.65, 0.45],
    ]) {
      const bush = new THREE.Mesh(bushingGeo, mats.robotArmor);
      bush.position.set(bx, 2.2, bz);
      bush.castShadow = true;
      xfmr.add(bush);
    }

    // Copper coil terminal box on side
    const coilBoxGeo = trackGeo(new THREE.CylinderGeometry(0.34, 0.34, 0.9, 12));
    const coilBox = new THREE.Mesh(coilBoxGeo, mats.copperCoil);
    coilBox.position.set(1.08, 1.3, 0);
    xfmr.add(coilBox);

    if (assetManager) {
      const xfmrAnchor = assetManager.mountWithFallback({
        assetId: 'transformer',
        fallbackGroup: xfmr,
        transform: { groundBottom: true, centerXZ: true },
      });
      xfmrAnchor.anchor.position.set(tx, pBaseY + 0.4, tz);
      powerGroup.add(xfmrAnchor.anchor);
    } else {
      xfmr.position.set(tx, pBaseY + 0.4, tz);
      powerGroup.add(xfmr);
    }
    collisions.addBox({
      id: `xfmr-${idx}`,
      minX: tx - 1.25,
      maxX: tx + 1.25,
      minY: pBaseY,
      maxY: pBaseY + 3.05,
      minZ: tz - 1.35,
      maxZ: tz + 1.35,
      walkable: true,
    });
  });

  // =========================================================================
  // 5. DETAILED PIPES, SAGGING CABLES, CONTROL PANEL & WARNING LIGHTS
  // =========================================================================
  const addFlangedPipe = (points: THREE.Vector3[], radius: number, mat: THREE.Material) => {
    const curve = new THREE.CatmullRomCurve3(points);
    const pipeGeo = trackGeo(new THREE.TubeGeometry(curve, 20, radius, 10, false));
    const mesh = new THREE.Mesh(pipeGeo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    powerGroup.add(mesh);
  };

  // Coolant pipe linking horizontal coolant tank -> turbine generator -> silo 2
  addFlangedPipe(
    [
      new THREE.Vector3(-23.8, pBaseY + 1.75, -14.35),
      new THREE.Vector3(-23.6, pBaseY + 1.5, -15.8),
      new THREE.Vector3(-23.2, pBaseY + 1.4, -16.8),
    ],
    0.11,
    mats.steelBrushed
  );

  addFlangedPipe(
    [
      new THREE.Vector3(-26.1, pBaseY + 1.6, -15.2),
      new THREE.Vector3(-25.0, pBaseY + 1.5, -16.2),
      new THREE.Vector3(-23.6, pBaseY + 1.45, -17.3),
    ],
    0.13,
    mats.industrialYellow
  );

  // High-voltage cables draping between transformers, silos & ground
  const cableCurves: THREE.Vector3[][] = [
    [
      new THREE.Vector3(-22.5, pBaseY + 3.45, -21.35),
      new THREE.Vector3(-25.3, pBaseY + 2.4, -21.3),
      new THREE.Vector3(-28.2, pBaseY + 6.3, -21.2),
    ],
    [
      new THREE.Vector3(-19.0, pBaseY + 3.45, -21.35),
      new THREE.Vector3(-20.8, pBaseY + 3.0, -21.35),
      new THREE.Vector3(-22.5, pBaseY + 3.45, -21.35),
    ],
    [
      new THREE.Vector3(-18.4, pBaseY + 3.45, -21.35),
      new THREE.Vector3(-16.1, pBaseY + 1.35, -19.2),
      new THREE.Vector3(-14.6, pBaseY + 0.08, -17.5),
    ],
  ];
  cableCurves.forEach((pts) => {
    addFlangedPipe(pts, 0.065, mats.cableRubber);
  });

  // Switchgear Control Cabinet + Flickering Warning Beacon beside terminal (-19.6, -13.6)
  const cabGroup = new THREE.Group();
  cabGroup.position.set(-19.8, pBaseY + 0.4, -13.5);
  const cabGeo = trackGeo(new THREE.BoxGeometry(1.3, 1.9, 0.72));
  const cab = new THREE.Mesh(cabGeo, mats.steelDark);
  cab.position.y = 0.95;
  cab.castShadow = true;
  cab.receiveShadow = true;
  cabGroup.add(cab);

  const meterMat = mats.amberBeacon.clone();
  localMaterials.push(meterMat);
  const meterGeo = trackGeo(new THREE.BoxGeometry(0.45, 0.16, 0.04));
  const meter = new THREE.Mesh(meterGeo, meterMat);
  meter.position.set(-0.22, 1.45, 0.37);
  cabGroup.add(meter);

  const warnLightMat = mats.warningRed.clone();
  localMaterials.push(warnLightMat);
  const warnGlobeGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.09, 0.18, 12));
  const warnGlobe = new THREE.Mesh(warnGlobeGeo, warnLightMat);
  warnGlobe.position.set(0.42, 2.0, 0);
  cabGroup.add(warnGlobe);
  pulsingMeshes.push({ mesh: warnGlobe, mat: warnLightMat, baseIntensity: 1.9, flicker: true });

  const stationLight = new THREE.PointLight(0xff9f40, 1.35, 11, 1.8);
  stationLight.position.set(0.42, 2.35, 0.4);
  cabGroup.add(stationLight);

  powerGroup.add(cabGroup);
  collisions.addBox({
    id: 'power-switchgear',
    minX: -20.55,
    maxX: -19.05,
    minY: pBaseY,
    maxY: pBaseY + 2.3,
    minZ: -13.95,
    maxZ: -13.05,
  });

  // =========================================================================
  // 6. INTERACTIVE POWER STATION TERMINAL (-18.4, -14.2)
  // =========================================================================
  const powerTerm = createDetailedTerminalProp(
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
    radius: 0.58,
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
      meterMat.color.setHex(0x6ef3ff);
      meterMat.emissive.setHex(0x22d3ee);
    },
  });

  // =========================================================================
  // 7. REACHABLE OVERLOOK STEPS & DIEGETIC FLOOR POWER CIRCUIT CHANNELS
  // =========================================================================
  // Stepped steel service boxes on the west side of Coolant Tank & Generator (-25.6,-15.6)
  // making the 2.4m Generator and 2.55m Coolant Tank genuinely climbable
  const serviceSteps: [number, number, number, number][] = [
    [-25.4, -16.8, 1.35, 0.98],
    [-25.4, -15.3, 1.35, 1.75],
  ];
  serviceSteps.forEach(([sx, sz, w, h], idx) => {
    const step = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, 1.35)), mats.steelDark);
    step.position.set(sx, pBaseY + 0.4 + h * 0.5, sz);
    step.castShadow = true;
    step.receiveShadow = true;
    powerGroup.add(step);

    collisions.addBox({
      id: `substation-step-${idx}`,
      minX: sx - w * 0.5,
      maxX: sx + w * 0.5,
      minY: pBaseY,
      maxY: pBaseY + 0.4 + h,
      minZ: sz - 0.675,
      maxZ: sz + 0.675,
      walkable: true,
    });
  });

  // Heavy floor circuit conduits visually linking Socket I -> Turbine -> Core II -> Socket II -> North Trunk
  const circuitSegments: [number, number, number, number][] = [
    [-17.2, -12.6, -21.2, -16.8],
    [-21.2, -16.8, -22.6, -17.3],
    [-22.6, -17.3, -22.6, -19.8],
    [-22.6, -19.8, -20.4, -17.5],
    [-20.4, -17.5, -17.6, -24.4],
  ];
  const trunkMat = mats.industrialYellow.clone();
  trunkMat.polygonOffset = true;
  trunkMat.polygonOffsetFactor = -1;
  localMaterials.push(trunkMat);

  circuitSegments.forEach(([ax, az, bx, bz]) => {
    const len = Math.hypot(bx - ax, bz - az);
    const angle = Math.atan2(bx - ax, bz - az);
    const tray = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 0.06, len)), mats.steelDark);
    tray.position.set((ax + bx) * 0.5, pBaseY + 0.42, (az + bz) * 0.5);
    tray.rotation.y = angle;
    const stripe = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 0.075, len)), trunkMat);
    stripe.position.set((ax + bx) * 0.5, pBaseY + 0.425, (az + bz) * 0.5);
    stripe.rotation.y = angle;
    powerGroup.add(tray, stripe);
  });

  const presentSubstation = new THREE.Group();
  presentSubstation.name = 'PresentAbandonedSubstation';
  presentSubstation.userData.timelineState = 'present';
  presentSubstation.add(...powerGroup.children);
  const restoredSubstation = new THREE.Group();
  restoredSubstation.name = 'PastOperationalSubstation';
  restoredSubstation.userData.timelineState = 'past';
  restoredSubstation.visible = false;

  const cleanConcrete = new THREE.MeshStandardMaterial({
    color: 0x82969c,
    metalness: 0.34,
    roughness: 0.43,
  });
  const cleanMetal = new THREE.MeshStandardMaterial({
    color: 0x8fa8ae,
    metalness: 0.76,
    roughness: 0.28,
  });
  const activeMetal = new THREE.MeshStandardMaterial({
    color: 0x4f8990,
    emissive: 0x0d5258,
    emissiveIntensity: 0.34,
    metalness: 0.7,
    roughness: 0.3,
  });
  const activeGlass = new THREE.MeshStandardMaterial({
    color: 0x315e64,
    emissive: 0x2ba6a6,
    emissiveIntensity: 0.95,
    metalness: 0.24,
    roughness: 0.18,
  });
  const ceramic = new THREE.MeshStandardMaterial({
    color: 0xd7d8c8,
    metalness: 0.08,
    roughness: 0.28,
  });
  localMaterials.push(cleanConcrete, cleanMetal, activeMetal, activeGlass, ceramic);

  const addRestoredPart = (
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    x: number,
    y: number,
    z: number,
    rotationY = 0
  ) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotationY;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    restoredSubstation.add(mesh);
    return mesh;
  };

  addRestoredPart(trackGeo(new THREE.BoxGeometry(15.2, 0.52, 13.2)), cleanConcrete, -24, pBaseY + 0.14, -18);
  const serviceDeckMat = cleanMetal;
  const serviceDeckGeo = trackGeo(new THREE.BoxGeometry(14.4, 0.12, 12.4));
  addRestoredPart(serviceDeckGeo, serviceDeckMat, -24, pBaseY + 0.48, -18);

  const restoredSiloBaseGeo = trackGeo(new THREE.CylinderGeometry(2.55, 2.7, 0.7, 24));
  const restoredSiloGeo = trackGeo(new THREE.CylinderGeometry(2.15, 2.35, 5.85, 28));
  const restoredSiloBandGeo = trackGeo(new THREE.TorusGeometry(2.28, 0.055, 8, 28));
  restoredSiloBandGeo.rotateX(Math.PI / 2);
  const restoredSiloCapGeo = trackGeo(new THREE.CylinderGeometry(1.48, 1.48, 0.3, 24));
  for (const [sx, sz, tilt] of [
    [-28.2, -21.2, 0],
    [-28.4, -15.2, -0.035],
  ] as const) {
    const siloY = pBaseY + 0.4;
    addRestoredPart(restoredSiloBaseGeo, cleanConcrete, sx, siloY + 0.35, sz);
    const body = addRestoredPart(restoredSiloGeo, cleanMetal, sx, siloY + 3.28, sz);
    body.rotation.z = tilt;
    for (const offset of [1.8, 3.5, 5.15]) {
      addRestoredPart(restoredSiloBandGeo, activeMetal, sx, siloY + offset, sz);
    }
    addRestoredPart(restoredSiloCapGeo, cleanMetal, sx, siloY + 6.25, sz);
    addRestoredPart(
      trackGeo(new THREE.TorusGeometry(1.6, 0.045, 8, 24)),
      activeGlass,
      sx,
      siloY + 5.8,
      sz
    ).rotation.x = Math.PI / 2;
  }

  const turbineBase = addRestoredPart(
    trackGeo(new THREE.BoxGeometry(2.8, 0.28, 1.8)),
    cleanMetal,
    -22.6,
    pBaseY + 0.54,
    -17.3
  );
  turbineBase.receiveShadow = true;
  const turbineBody = addRestoredPart(
    trackGeo(new THREE.CylinderGeometry(0.7, 0.82, 1.8, 24)),
    activeMetal,
    -22.75,
    pBaseY + 1.62,
    -17.3,
    Math.PI / 2
  );
  turbineBody.rotation.z = Math.PI / 2;
  const turbineRingGeo = trackGeo(new THREE.TorusGeometry(0.74, 0.045, 8, 28));
  turbineRingGeo.rotateY(Math.PI / 2);
  for (const offset of [-0.75, -0.35, 0.05, 0.45, 0.78]) {
    addRestoredPart(turbineRingGeo, cleanMetal, -22.75 + offset, pBaseY + 1.62, -17.3);
  }
  addRestoredPart(
    trackGeo(new THREE.CylinderGeometry(0.5, 0.5, 0.62, 22)),
    mats.copperCoil,
    -21.55,
    pBaseY + 1.58,
    -17.3,
    Math.PI / 2
  );

  const restoredTransformerBody = trackGeo(new THREE.BoxGeometry(1.75, 1.7, 1.75));
  const restoredRadiatorGeo = trackGeo(new THREE.BoxGeometry(0.08, 1.35, 0.3));
  const restoredInsulatorGeo = createInsulatorBushingGeometry(trackGeo);
  for (const [tx, tz] of [
    [-22.5, -21.8],
    [-19.0, -21.8],
  ] as const) {
    addRestoredPart(restoredTransformerBody, activeMetal, tx, pBaseY + 1.25, tz);
    for (let fin = -2; fin <= 2; fin++) {
      addRestoredPart(restoredRadiatorGeo, cleanMetal, tx + fin * 0.28, pBaseY + 1.3, tz + 0.94);
    }
    for (const [bx, bz] of [
      [-0.48, -0.5],
      [0.48, -0.5],
      [-0.48, 0.5],
      [0.48, 0.5],
    ]) {
      addRestoredPart(restoredInsulatorGeo, ceramic, tx + bx, pBaseY + 2.2, tz + bz);
      addRestoredPart(
        trackGeo(new THREE.SphereGeometry(0.13, 10, 8)),
        activeGlass,
        tx + bx,
        pBaseY + 3.0,
        tz + bz
      );
    }
  }

  const restoredCoolantTank = new THREE.Group();
  restoredCoolantTank.position.set(-23.8, pBaseY + 0.4, -13.6);
  const restoredTankCradleGeo = trackGeo(new THREE.BoxGeometry(0.38, 0.95, 1.5));
  for (const x of [-1.05, 1.05]) {
    const cradle = new THREE.Mesh(restoredTankCradleGeo, cleanConcrete);
    cradle.position.set(x, 0.47, 0);
    restoredCoolantTank.add(cradle);
  }
  const restoredTank = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.72, 0.72, 2.6, 24)),
    cleanMetal
  );
  restoredTank.rotation.z = Math.PI / 2;
  restoredTank.position.y = 1.38;
  restoredCoolantTank.add(restoredTank);
  const restoredTankBand = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.74, 0.045, 8, 28)),
    activeMetal
  );
  restoredTankBand.rotation.y = Math.PI / 2;
  restoredTankBand.position.y = 1.38;
  restoredCoolantTank.add(restoredTankBand);
  restoredSubstation.add(restoredCoolantTank);

  const restoredSwitchgear = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.3, 1.9, 0.72)),
    cleanMetal
  );
  restoredSwitchgear.position.set(-19.8, pBaseY + 1.35, -13.5);
  restoredSubstation.add(restoredSwitchgear);
  const restoredConsole = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.48, 0.38, 0.06)),
    activeGlass
  );
  restoredConsole.position.set(-18.4, pBaseY + 1.65, -14.05);
  restoredSubstation.add(restoredConsole);

  const restoredPipeMaterial = mats.steelBrushed;
  const addRestoredPipe = (points: THREE.Vector3[], radius: number) => {
    const curve = new THREE.CatmullRomCurve3(points);
    const mesh = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(curve, 18, radius, 10, false)),
      restoredPipeMaterial
    );
    mesh.castShadow = true;
    restoredSubstation.add(mesh);
  };
  addRestoredPipe(
    [
      new THREE.Vector3(-23.8, pBaseY + 2.05, -14.35),
      new THREE.Vector3(-23.5, pBaseY + 2.15, -16.1),
      new THREE.Vector3(-22.8, pBaseY + 2.0, -17.3),
    ],
    0.12
  );
  addRestoredPipe(
    [
      new THREE.Vector3(-22.5, pBaseY + 3.3, -21.2),
      new THREE.Vector3(-20.6, pBaseY + 3.6, -21.2),
      new THREE.Vector3(-19.0, pBaseY + 3.3, -21.2),
    ],
    0.075
  );

  const intactCircuitMaterial = new THREE.MeshStandardMaterial({
    color: 0x3a9ba0,
    emissive: 0x1b7c82,
    emissiveIntensity: 0.8,
    metalness: 0.48,
    roughness: 0.32,
  });
  localMaterials.push(intactCircuitMaterial);
  for (const [ax, az, bx, bz] of circuitSegments) {
    const len = Math.hypot(bx - ax, bz - az);
    const angle = Math.atan2(bx - ax, bz - az);
    addRestoredPart(
      trackGeo(new THREE.BoxGeometry(0.16, 0.055, len)),
      intactCircuitMaterial,
      (ax + bx) * 0.5,
      pBaseY + 0.58,
      (az + bz) * 0.5,
      angle
    );
  }

  powerGroup.clear();
  powerGroup.add(presentSubstation, restoredSubstation);
  return powerGroup;
}
