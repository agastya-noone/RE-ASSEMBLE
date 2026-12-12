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

function createVignolesRailShape(): THREE.Shape {
  // Realistic steel I-beam railway rail cross-section (~0.14m tall, 0.12m wide foot)
  const s = new THREE.Shape();
  s.moveTo(-0.06, 0);
  s.lineTo(0.06, 0);
  s.lineTo(0.06, 0.022);
  s.lineTo(0.015, 0.036);
  s.lineTo(0.014, 0.1);
  s.lineTo(0.036, 0.114);
  s.lineTo(0.034, 0.145);
  s.quadraticCurveTo(0, 0.156, -0.034, 0.145);
  s.lineTo(-0.036, 0.114);
  s.lineTo(-0.014, 0.1);
  s.lineTo(-0.015, 0.036);
  s.lineTo(-0.06, 0.022);
  s.closePath();
  return s;
}

function createBallastBedShape(): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(-2.35, -0.2);
  s.lineTo(2.35, -0.2);
  s.lineTo(1.58, 0.24);
  s.lineTo(-1.58, 0.24);
  s.closePath();
  return s;
}

export function buildRailwayLandmark(
  mats: WorldMaterials,
  collisions: CollisionWorld,
  trackGeo: GeoTracker,
  localMaterials: THREE.Material[],
  pulsingMeshes: PulsingMeshEntry[],
  interactables: InteractableTarget[],
  assetManager?: AssetManager
): THREE.Group {
  const railGroup = new THREE.Group();
  railGroup.name = 'BrokenRailwaySection';
  const rand = seededRandom(8812);
  const dummy = new THREE.Object3D();

  // Modular swap container for railway/rail_tracks.glb
  const tracksFallbackGroup = new THREE.Group();
  tracksFallbackGroup.name = 'RailwayTracksProceduralFallback';

  // =========================================================================
  // 1. REALISTIC GRAVEL BALLAST EMBANKMENT + INSTANCED BALLAST STONES
  // =========================================================================
  const ballastShape = createBallastBedShape();
  const buildBallastSegment = (xStart: number, xEnd: number) => {
    const len = xEnd - xStart;
    const geo = trackGeo(
      new THREE.ExtrudeGeometry(ballastShape, {
        depth: len,
        steps: 1,
        bevelEnabled: false,
      })
    );
    geo.rotateY(Math.PI / 2);
    const midX = (xStart + xEnd) / 2;
    const baseY = groundHeightAt(midX, -2) - 0.12;
    const mesh = new THREE.Mesh(geo, mats.railGravel);
    mesh.position.set(xStart, baseY, -2);
    mesh.receiveShadow = true;
    tracksFallbackGroup.add(mesh);
  };
  buildBallastSegment(-44, 5.6);
  buildBallastSegment(13.2, 42);

  // Scatter 360 3D gravel rocks along ballast shoulders
  const stoneGeo = trackGeo(new THREE.DodecahedronGeometry(0.11, 0));
  const stoneCount = 360;
  const stoneInst = new THREE.InstancedMesh(stoneGeo, mats.rockSlate, stoneCount);
  stoneInst.receiveShadow = true;
  let sIdx = 0;
  for (let i = 0; i < 420 && sIdx < stoneCount; i++) {
    const sx = -43 + rand() * 84;
    if (sx > 5.4 && sx < 13.4) continue;
    const sz = -2 + (rand() - 0.5) * 4.4;
    const sy = groundHeightAt(sx, sz) + 0.04;
    dummy.position.set(sx, sy, sz);
    dummy.rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI);
    const sc = 0.55 + rand() * 1.15;
    dummy.scale.set(sc * 1.2, sc * 0.65, sc);
    dummy.updateMatrix();
    stoneInst.setMatrixAt(sIdx, dummy.matrix);
    sIdx++;
  }
  stoneInst.count = sIdx;
  stoneInst.instanceMatrix.needsUpdate = true;
  stoneInst.computeBoundingSphere();
  tracksFallbackGroup.add(stoneInst);

  // =========================================================================
  // 2. INDIVIDUAL SLEEPERS, STEEL TIE-PLATES & VIGNOLES I-BEAM RAILS
  // =========================================================================
  const sleeperGeo = trackGeo(new THREE.BoxGeometry(0.34, 0.14, 2.75));
  const tiePlateGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.045, 0.34));
  const sleeperXs: number[] = [];
  for (let x = -44; x <= 42; x += 1.05) {
    if (x > 5.7 && x < 13.3) continue;
    sleeperXs.push(x);
  }

  const sleeperInst = new THREE.InstancedMesh(sleeperGeo, mats.railWood, sleeperXs.length);
  sleeperInst.castShadow = true;
  sleeperInst.receiveShadow = true;

  const tiePlateInst = new THREE.InstancedMesh(tiePlateGeo, mats.steelRusted, sleeperXs.length * 2);
  tiePlateInst.castShadow = true;

  sleeperXs.forEach((x, idx) => {
    const gy = groundHeightAt(x, -2) + 0.09;
    const yawJitter = Math.sin(x * 0.9) * 0.035;
    dummy.position.set(x, gy, -2);
    dummy.rotation.set(0, yawJitter, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    sleeperInst.setMatrixAt(idx, dummy.matrix);

    // Two tie plates per sleeper under left/right rails
    for (let r = 0; r < 2; r++) {
      const zOff = r === 0 ? -0.95 : 0.95;
      dummy.position.set(x, gy + 0.085, -2 + zOff);
      dummy.rotation.set(0, yawJitter, 0);
      dummy.updateMatrix();
      tiePlateInst.setMatrixAt(idx * 2 + r, dummy.matrix);
    }
  });
  sleeperInst.instanceMatrix.needsUpdate = true;
  tiePlateInst.instanceMatrix.needsUpdate = true;
  sleeperInst.computeBoundingSphere();
  tiePlateInst.computeBoundingSphere();
  tracksFallbackGroup.add(sleeperInst, tiePlateInst);

  // Continuous extruded Vignoles steel rails
  const railProfile = createVignolesRailShape();
  const addExtrudedRailPair = (xStart: number, xEnd: number) => {
    const len = xEnd - xStart;
    const geo = trackGeo(
      new THREE.ExtrudeGeometry(railProfile, {
        depth: len,
        steps: 1,
        bevelEnabled: false,
      })
    );
    geo.rotateY(Math.PI / 2);
    const midY = groundHeightAt((xStart + xEnd) / 2, -2) + 0.18;

    for (const zOff of [-0.95, 0.95]) {
      const rail = new THREE.Mesh(geo, mats.steelBrushed);
      rail.position.set(xStart, midY, -2 + zOff);
      rail.castShadow = true;
      rail.receiveShadow = true;
      tracksFallbackGroup.add(rail);
    }
  };
  addExtrudedRailPair(-44, 5.4);
  addExtrudedRailPair(13.5, 42);

  if (assetManager) {
    const tracksAnchor = assetManager.mountWithFallback({
      assetId: 'rail_tracks',
      fallbackGroup: tracksFallbackGroup,
      transform: {
        position: [-1, groundHeightAt(-1, -2) - 0.1, -2],
        targetFit: [86.0, 0.55, 4.7],
        groundBottom: true,
        centerXZ: true,
      },
    });
    railGroup.add(tracksAnchor.anchor);
  } else {
    railGroup.add(tracksFallbackGroup);
  }

  // Twisted, snapped steel rail ends bending over the crater gap [5.4..13.5]
  const brokenRailGeo = trackGeo(
    new THREE.ExtrudeGeometry(railProfile, { depth: 2.7, steps: 1, bevelEnabled: false })
  );
  brokenRailGeo.rotateY(Math.PI / 2);
  for (const zOff of [-0.95, 0.95]) {
    const yL = groundHeightAt(5.4, -2) + 0.18;
    const tipL = new THREE.Mesh(brokenRailGeo, mats.steelRusted);
    tipL.position.set(5.35, yL, -2 + zOff);
    tipL.rotation.set(0.06 * zOff, zOff * 0.14, 0.32);
    tipL.castShadow = true;
    railGroup.add(tipL);

    const yR = groundHeightAt(13.5, -2) + 0.18;
    const tipR = new THREE.Mesh(brokenRailGeo, mats.steelRusted);
    tipR.position.set(11.1, yR + 0.65, -2 + zOff);
    tipR.rotation.set(-0.05 * zOff, -zOff * 0.12, -0.26);
    tipR.castShadow = true;
    railGroup.add(tipR);
  }

  // =========================================================================
  // 3. DETAILED RUSTED DERAILED TRAIN CAR (-11, -2.6) -> freight_train.glb
  // =========================================================================
  const railcar = buildDetailedRailcar(mats, trackGeo);
  const carY = groundHeightAt(-11, -2.6);
  if (assetManager) {
    const trainAnchor = assetManager.mountWithFallback({
      assetId: 'freight_train',
      fallbackGroup: railcar,
      transform: {
        groundBottom: true,
        centerXZ: true,
      },
    });
    trainAnchor.anchor.position.set(-11, carY + 0.08, -2.6);
    trainAnchor.anchor.rotation.set(0.055, 0.22, -0.095);
    railGroup.add(trainAnchor.anchor);
  } else {
    railcar.position.set(-11, carY + 0.08, -2.6);
    railcar.rotation.set(0.055, 0.22, -0.095);
    railGroup.add(railcar);
  }

  collisions.addBox({
    id: 'derailed-railcar',
    minX: -14.8,
    maxX: -7.2,
    minY: carY - 0.3,
    maxY: carY + 2.45,
    minZ: -4.15,
    maxZ: -1.05,
    walkable: true,
  });

  // =========================================================================
  // 4. SCATTERED RAILWAY DEBRIS & FALLEN SIGNAL GANTRY
  // =========================================================================
  // Detached rusted wheelset lying off the embankment at (-4.2, -5.2)
  const wheelsetY = groundHeightAt(-4.2, -5.2);
  const wheelset = buildBogieAxle(mats, trackGeo);
  wheelset.position.set(-4.2, wheelsetY + 0.32, -5.2);
  wheelset.rotation.set(0.18, 0.65, 0.22);
  railGroup.add(wheelset);

  // Scattered broken wooden sleepers & bent scrap rail near the crater
  const debrisSleeperGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.13, 1.55));
  const debrisCoords: [number, number, number][] = [
    [7.5, -0.3, 0.48],
    [10.8, -3.4, -0.72],
    [9.2, 0.7, 1.1],
    [14.2, -4.6, -0.35],
  ];
  debrisCoords.forEach(([dx, dz, rot]) => {
    const dy = groundHeightAt(dx, dz);
    const piece = new THREE.Mesh(debrisSleeperGeo, mats.railWood);
    piece.position.set(dx, dy + 0.09, dz);
    piece.rotation.set(0.08, rot, 0.06);
    piece.castShadow = true;
    piece.receiveShadow = true;
    railGroup.add(piece);
  });

  // Fallen railway signal mast with flickering warning lamp at (14.6, -4.8)
  const sigY = groundHeightAt(14.6, -4.8);
  const signalGroup = new THREE.Group();
  signalGroup.position.set(14.6, sigY, -4.8);

  const sigBaseGeo = trackGeo(new THREE.BoxGeometry(0.75, 0.3, 0.75));
  const sigBase = new THREE.Mesh(sigBaseGeo, mats.concreteDark);
  sigBase.position.y = 0.15;
  sigBase.castShadow = true;
  signalGroup.add(sigBase);

  const mastGroup = new THREE.Group();
  mastGroup.position.y = 0.3;
  mastGroup.rotation.set(0.24, 0.4, -0.68); // Tilted / snapped over
  const sigPoleGeo = trackGeo(new THREE.CylinderGeometry(0.075, 0.11, 3.6, 10));
  const sigPole = new THREE.Mesh(sigPoleGeo, mats.steelRusted);
  sigPole.position.y = 1.8;
  sigPole.castShadow = true;
  mastGroup.add(sigPole);

  const sigHeadGeo = trackGeo(new THREE.BoxGeometry(0.34, 0.72, 0.28));
  const sigHead = new THREE.Mesh(sigHeadGeo, mats.steelDark);
  sigHead.position.set(0, 3.35, 0.12);
  mastGroup.add(sigHead);

  const sigLampMat = mats.warningRed.clone();
  localMaterials.push(sigLampMat);
  const sigLampGeo = trackGeo(new THREE.CylinderGeometry(0.085, 0.085, 0.06, 12));
  sigLampGeo.rotateX(Math.PI / 2);
  const sigLamp = new THREE.Mesh(sigLampGeo, sigLampMat);
  sigLamp.position.set(0, 3.5, 0.26);
  mastGroup.add(sigLamp);
  const signalSpill = new THREE.PointLight(0xff4938, 0.45, 8, 2);
  signalSpill.position.copy(sigLamp.position);
  mastGroup.add(signalSpill);
  pulsingMeshes.push({ mesh: sigLamp, mat: sigLampMat, baseIntensity: 1.6, flicker: true });

  signalGroup.add(mastGroup);
  railGroup.add(signalGroup);

  // =========================================================================
  // 5. INTERACTIVE RAILWAY JUNCTION TERMINAL (3.6, 0.8)
  // =========================================================================
  const switchY = groundHeightAt(3.6, 0.8);
  const railSwitch = createDetailedTerminalProp(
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
    radius: 0.58,
    minY: switchY - 0.2,
    maxY: switchY + 1.9,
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
      railSwitch.beaconMat.emissiveIntensity = 2.6;
    },
  });

  // Reachable stepped industrial cargo pallets beside the derailed train car (-7.6,-4.2 & -8.8,-4.35)
  // so players can climb onto the 2.45m high train roof (robot max jump ~1.68m + 0.45m stepUp)
  const railSteps: [number, number, number, number][] = [
    [-6.9, -4.35, 1.35, 0.92],
    [-8.3, -4.35, 1.35, 1.68],
  ];
  railSteps.forEach(([sx, sz, w, h], idx) => {
    const sy = groundHeightAt(sx, sz);
    const stepBox = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, 1.25)), mats.industrialTeal);
    stepBox.position.set(sx, sy + h * 0.5 - 0.04, sz);
    stepBox.castShadow = true;
    stepBox.receiveShadow = true;
    railGroup.add(stepBox);

    collisions.addBox({
      id: `railcar-step-${idx}`,
      minX: sx - w * 0.5,
      maxX: sx + w * 0.5,
      minY: sy - 0.2,
      maxY: sy + h - 0.04,
      minZ: sz - 0.625,
      maxZ: sz + 0.625,
      walkable: true,
    });
  });

  // Optional environmental storytelling terminal atop the west freight buffer overlook (-14.2, -0.4)
  const westLogY = groundHeightAt(-14.2, -0.4);
  const manifestTerm = createDetailedTerminalProp(
    -14.2,
    westLogY,
    -0.4,
    mats,
    trackGeo,
    localMaterials,
    pulsingMeshes,
    'cyan'
  );
  manifestTerm.group.rotation.y = 0.72;
  railGroup.add(manifestTerm.group);
  collisions.addCylinder({
    id: 'rail-manifest-col',
    x: -14.2,
    z: -0.4,
    radius: 0.55,
    minY: westLogY - 0.2,
    maxY: westLogY + 1.85,
  });
  interactables.push({
    id: 'railcar-manifest',
    label: 'Read Derailment Telemetry',
    title: 'Freight Manifest · Emergency Stop',
    description:
      'Shuttle brake interlocks failed moments before Substation 02 cut grid frequency. Cargo cores diverted toward Substation bay west of the spur.',
    position: new THREE.Vector3(-14.2, westLogY + 1.0, -0.4),
    radius: 2.8,
    activated: false,
    onActivate: () => {
      manifestTerm.beaconMat.emissiveIntensity = 2.6;
    },
  });

  // Heavy Rusted Steel Buffer Stop at west railway terminus (-40.5, -2)
  const bufY = groundHeightAt(-40.5, -2);
  const bufferGroup = new THREE.Group();
  bufferGroup.position.set(-40.5, bufY + 0.2, -2);
  const bufFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.45, 1.15, 2.35)), mats.steelRusted);
  bufFrame.position.y = 0.55;
  bufFrame.castShadow = true;
  const bufBeam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.34, 2.55)), mats.industrialYellow);
  bufBeam.position.set(0.28, 0.85, 0);
  bufferGroup.add(bufFrame, bufBeam);
  railGroup.add(bufferGroup);
  collisions.addBox({
    id: 'railway-buffer-stop',
    minX: -40.75,
    maxX: -39.95,
    minY: bufY,
    maxY: bufY + 1.15,
    minZ: -3.3,
    maxZ: -0.7,
  });

  return railGroup;
}

function buildBogieAxle(mats: WorldMaterials, trackGeo: GeoTracker): THREE.Group {
  const g = new THREE.Group();
  const axleGeo = trackGeo(new THREE.CylinderGeometry(0.075, 0.075, 2.15, 10));
  axleGeo.rotateX(Math.PI / 2);
  const wheelDiscGeo = trackGeo(new THREE.CylinderGeometry(0.34, 0.34, 0.14, 16));
  wheelDiscGeo.rotateX(Math.PI / 2);
  const flangeGeo = trackGeo(new THREE.CylinderGeometry(0.39, 0.39, 0.04, 16));
  flangeGeo.rotateX(Math.PI / 2);

  const axle = new THREE.Mesh(axleGeo, mats.steelDark);
  axle.castShadow = true;
  g.add(axle);

  for (const zSide of [-0.95, 0.95]) {
    const disc = new THREE.Mesh(wheelDiscGeo, mats.steelRusted);
    disc.position.z = zSide;
    disc.castShadow = true;
    g.add(disc);

    const flange = new THREE.Mesh(flangeGeo, mats.steelBrushed);
    flange.position.z = zSide * 0.91;
    g.add(flange);
  }
  return g;
}

function buildDetailedRailcar(mats: WorldMaterials, trackGeo: GeoTracker): THREE.Group {
  const car = new THREE.Group();

  // Heavy I-beam underframe & couplers
  const frameBeamGeo = trackGeo(new THREE.BoxGeometry(7.5, 0.28, 0.24));
  for (const zOff of [-1.05, 1.05]) {
    const beam = new THREE.Mesh(frameBeamGeo, mats.steelDark);
    beam.position.set(0, 0.62, zOff);
    beam.castShadow = true;
    car.add(beam);
  }

  const deckGeo = trackGeo(new THREE.BoxGeometry(7.3, 0.16, 2.45));
  const deck = new THREE.Mesh(deckGeo, mats.steelRusted);
  deck.position.y = 0.78;
  deck.castShadow = true;
  deck.receiveShadow = true;
  car.add(deck);

  // Under-chassis brake air reservoir cylinder
  const tankGeo = trackGeo(new THREE.CylinderGeometry(0.2, 0.2, 1.4, 12));
  tankGeo.rotateZ(Math.PI / 2);
  const tank = new THREE.Mesh(tankGeo, mats.steelDark);
  tank.position.set(0, 0.54, 0.45);
  car.add(tank);

  // Knuckle couplers at both ends
  const couplerGeo = trackGeo(new THREE.BoxGeometry(0.45, 0.2, 0.28));
  for (const cx of [-3.9, 3.9]) {
    const coupler = new THREE.Mesh(couplerGeo, mats.steelRusted);
    coupler.position.set(cx, 0.62, 0);
    car.add(coupler);
  }

  // Dual 4-wheel bogie trucks with side frames & springs
  const sideFrameGeo = trackGeo(new THREE.BoxGeometry(1.75, 0.26, 0.14));
  const springGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.08, 0.22, 8));
  for (const bx of [-2.3, 2.3]) {
    const bogie = new THREE.Group();
    bogie.position.set(bx, 0.34, 0);

    for (const ax of [-0.55, 0.55]) {
      const axle = buildBogieAxle(mats, trackGeo);
      axle.position.x = ax;
      bogie.add(axle);
    }

    for (const sz of [-1.14, 1.14]) {
      const sf = new THREE.Mesh(sideFrameGeo, mats.steelDark);
      sf.position.z = sz;
      sf.castShadow = true;
      bogie.add(sf);

      const spr = new THREE.Mesh(springGeo, mats.copperCoil);
      spr.position.set(0, 0.12, sz);
      bogie.add(spr);
    }
    car.add(bogie);
  }

  // Freight car interior floor + cargo walls with corrugated vertical ribs
  const bodyGeo = trackGeo(new THREE.BoxGeometry(6.9, 1.56, 2.32));
  const body = new THREE.Mesh(bodyGeo, mats.industrialTeal);
  body.position.y = 1.62;
  body.castShadow = true;
  body.receiveShadow = true;
  car.add(body);

  // Vertical structural ribs along both flanks
  const ribGeo = trackGeo(new THREE.BoxGeometry(0.11, 1.58, 2.42));
  for (let rx = -3.1; rx <= 3.1; rx += 0.62) {
    const rib = new THREE.Mesh(ribGeo, mats.steelRusted);
    rib.position.set(rx, 1.62, 0);
    rib.castShadow = true;
    car.add(rib);
  }

  // Hazard stripe band
  const stripeGeo = trackGeo(new THREE.BoxGeometry(6.94, 0.22, 2.38));
  const stripe = new THREE.Mesh(stripeGeo, mats.industrialYellow);
  stripe.position.y = 1.12;
  car.add(stripe);

  // Damaged & buckled outer metal hull panel peeling outward on the south (+Z) side
  const damagedPanelGeo = trackGeo(new THREE.BoxGeometry(1.75, 1.15, 0.08));
  const damagedPanel = new THREE.Mesh(damagedPanelGeo, mats.steelRusted);
  damagedPanel.position.set(1.2, 1.68, 1.24);
  damagedPanel.rotation.set(0.16, 0.22, -0.09);
  damagedPanel.castShadow = true;
  car.add(damagedPanel);

  // Partially detached sliding cargo door hanging crooked on the north (-Z) side
  const doorGeo = trackGeo(new THREE.BoxGeometry(1.5, 1.35, 0.1));
  const door = new THREE.Mesh(doorGeo, mats.industrialYellow);
  door.position.set(-0.6, 1.56, -1.23);
  door.rotation.set(-0.12, -0.08, 0.14);
  door.castShadow = true;
  car.add(door);

  // Recessed cab window frame on east end (+X)
  const cabFrameGeo = trackGeo(new THREE.BoxGeometry(0.08, 0.56, 1.55));
  const cabFrame = new THREE.Mesh(cabFrameGeo, mats.steelDark);
  cabFrame.position.set(3.46, 1.82, 0);
  car.add(cabFrame);

  // Ribbed roof deck + rooftop HVAC/ventilation fans & ladder
  const roofGeo = trackGeo(new THREE.BoxGeometry(6.95, 0.16, 2.38));
  const roof = new THREE.Mesh(roofGeo, mats.steelRusted);
  roof.position.y = 2.46;
  roof.castShadow = true;
  roof.receiveShadow = true;
  car.add(roof);

  const fanBoxGeo = trackGeo(new THREE.BoxGeometry(1.1, 0.24, 1.1));
  const fanRingGeo = trackGeo(new THREE.TorusGeometry(0.36, 0.05, 8, 16));
  fanRingGeo.rotateX(Math.PI / 2);
  for (const fx of [-1.8, 1.4]) {
    const fBox = new THREE.Mesh(fanBoxGeo, mats.steelDark);
    fBox.position.set(fx, 2.62, 0);
    fBox.castShadow = true;
    car.add(fBox);

    const fRing = new THREE.Mesh(fanRingGeo, mats.steelBrushed);
    fRing.position.set(fx, 2.75, 0);
    car.add(fRing);
  }

  // Side steel ladder rungs
  const rungGeo = trackGeo(new THREE.CylinderGeometry(0.02, 0.02, 0.44, 6));
  rungGeo.rotateZ(Math.PI / 2);
  for (let ry = 1.05; ry <= 2.3; ry += 0.3) {
    const rung = new THREE.Mesh(rungGeo, mats.steelBrushed);
    rung.position.set(-2.95, ry, 1.24);
    car.add(rung);
  }

  // Overgrown moss climbing roof & underframe
  const mossGeo = trackGeo(new THREE.DodecahedronGeometry(0.65, 1));
  const mossOffsets: [number, number, number, number][] = [
    [-0.5, 2.52, 0.25, 1.1],
    [0.2, 2.52, -0.35, 0.85],
    [-2.7, 2.5, 0.1, 0.7],
  ];
  mossOffsets.forEach(([mx, my, mz, ms]) => {
    const m = new THREE.Mesh(mossGeo, mats.mossGreen);
    m.position.set(mx, my, mz);
    m.scale.set(ms * 1.4, ms * 0.28, ms);
    car.add(m);
  });

  return car;
}
