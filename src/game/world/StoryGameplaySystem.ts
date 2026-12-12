import * as THREE from 'three';
import type { WorldMaterials } from '../materials';
import { CollisionWorld, groundHeightAt } from '../physics';
import type {
  BoxCollider,
  CheckpointId,
  EndingChoice,
  InteractableTarget,
  QuestProgress,
  TimeState,
} from '../types';

export interface MagneticObjectEntry {
  id: string;
  label: string;
  kind: 'crate' | 'core';
  mesh: THREE.Group;
  collider: BoxCollider;
  homePos: THREE.Vector3;
  halfSize: number;
  lockedToSocket?: string;
}

export interface MagneticSocketEntry {
  id: string;
  label: string;
  position: THREE.Vector3;
  ringMat: THREE.MeshStandardMaterial;
  beamMesh?: THREE.Mesh;
  occupiedBy: string | null;
}

export interface GameplayCallbacks {
  onStoryEvent: (title: string, description: string) => void;
  onUnlockAbility: (ability: 'chrono' | 'magnetic') => void;
  onCheckpointReached: (checkpoint: CheckpointId) => void;
  onMilestoneCue: (
    cue: 'level1_exit' | 'railway_restored' | 'core1' | 'power_station_active' | 'origin_gate_open'
  ) => void;
  onTriggerEnding: () => void;
  onPuzzleSolvedSound: () => void;
  onMachineStartupSound?: () => void;
  onElectricalSurgeSound?: () => void;
}

const _tmpVec = new THREE.Vector3();
const _tmpDir = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

function createFloorTerminal(
  x: number,
  y: number,
  z: number,
  mats: WorldMaterials,
  track: <T extends THREE.BufferGeometry>(g: T) => T,
  screenMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);

  const ped = new THREE.Mesh(track(new THREE.BoxGeometry(0.68, 1.05, 0.44)), mats.steelDark);
  ped.position.y = 0.52;
  ped.castShadow = true;
  ped.receiveShadow = true;

  const bezel = new THREE.Mesh(track(new THREE.BoxGeometry(0.76, 0.52, 0.14)), mats.steelBrushed);
  bezel.position.set(0, 1.18, 0.08);
  bezel.rotation.x = -0.35;
  bezel.castShadow = true;

  const screen = new THREE.Mesh(track(new THREE.BoxGeometry(0.62, 0.38, 0.04)), screenMat);
  screen.position.set(0, 1.19, 0.14);
  screen.rotation.x = -0.35;

  g.add(ped, bezel, screen);
  return g;
}

export class StoryGameplaySystem {
  public readonly root = new THREE.Group();
  public readonly pastGroup = new THREE.Group();
  public readonly presentDynamicGroup = new THREE.Group();
  public readonly guidanceBeacon = new THREE.Group();
  public readonly magneticBeam: THREE.Mesh;

  public readonly magneticObjects: MagneticObjectEntry[] = [];
  public readonly magneticSockets: MagneticSocketEntry[] = [];
  public readonly interactables: InteractableTarget[] = [];

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  private readonly collisions: CollisionWorld;
  private readonly callbacks: GameplayCallbacks;

  // Dynamic visual references
  private readonly level1ExitBarrier = new THREE.Group();
  private readonly pastBreakerGroup = new THREE.Group();
  private readonly engineerGroup = new THREE.Group();
  private readonly toolMesh = new THREE.Group();
  private readonly shuttleGroup = new THREE.Group();
  private readonly pastBridgeGroup = new THREE.Group();
  private readonly presentBridgeGroup = new THREE.Group();
  private readonly repairedRailGroup = new THREE.Group();
  private readonly railwayLightsGroup = new THREE.Group();
  private readonly railwayLights: THREE.PointLight[] = [];
  private readonly railwayLampMaterials: THREE.MeshStandardMaterial[] = [];
  private readonly presentSteamGroup = new THREE.Group();
  private readonly presentSteamColumns: THREE.Mesh[] = [];
  private readonly presentSteamBaseY: number[] = [];
  private readonly stationLights: THREE.PointLight[] = [];
  private readonly routeLights: THREE.PointLight[] = [];
  private readonly gateResponseLights: THREE.PointLight[] = [];
  private readonly chronoRippleGroup = new THREE.Group();
  private readonly chronoRippleMeshes: THREE.Mesh[] = [];
  private readonly chronoRippleMaterials: THREE.MeshBasicMaterial[] = [];
  private readonly restoredRailMaterials: THREE.MeshStandardMaterial[] = [];
  private readonly presentSteamMaterial: THREE.MeshBasicMaterial;
  private readonly powerNetworkMaterials: THREE.MeshStandardMaterial[] = [];
  private readonly pastSteamColumns: THREE.Mesh[] = [];
  private readonly substationLaserBarrier = new THREE.Group();
  private readonly substationActiveBeacon = new THREE.Group();
  private readonly pastValveWheel: THREE.Mesh;
  private readonly presentTurbineSpinner = new THREE.Group();
  private readonly core2CageGroup = new THREE.Group();
  private readonly conduitBeamLine: THREE.Mesh;
  private readonly trunkPylonLampsGroup = new THREE.Group();
  private readonly originArchiveCore = new THREE.Group();
  private readonly originSealAuraMat: THREE.MeshStandardMaterial;
  private readonly endingRestoreGroup = new THREE.Group();
  private readonly endingDestroyGroup = new THREE.Group();

  // Dynamic colliders toggled by timeline / puzzles
  private readonly level1ExitCollider: BoxCollider;
  private readonly railBridgeCollider: BoxCollider;
  private readonly substationGateCollider: BoxCollider;
  private readonly cageCollider: BoxCollider;

  // Origin door references found from scene world group
  private doorLeft: THREE.Object3D | null = null;
  private doorRight: THREE.Object3D | null = null;
  private originSpireCore: THREE.Object3D | null = null;
  private turbineRotor: THREE.Object3D | null = null;
  private railwayTransitionElapsed = -1;
  private substationTransitionElapsed = -1;
  private coreTransitionElapsed = -1;
  private gateTransitionElapsed = -1;
  private chronoRippleElapsed = -1;
  private railwayDamagedGap: THREE.Object3D | null = null;

  // Cached objective & ending visual state
  private timeState: TimeState = 'present';
  private progress: QuestProgress;
  private lastPresentProgress = {
    railwayOperational: false,
    pulledPastValve: false,
    core1Placed: false,
    core2Placed: false,
    originGateOpened: false,
  };
  private visualEndingState: EndingChoice | null = null;
  private touchUi = false;

  public constructor(
    mats: WorldMaterials,
    collisions: CollisionWorld,
    initialProgress: QuestProgress,
    callbacks: GameplayCallbacks
  ) {
    this.collisions = collisions;
    this.progress = initialProgress;
    this.callbacks = callbacks;

    this.root.name = 'StoryGameplaySystem';
    this.pastGroup.name = 'PastTimelineLayer';
    this.presentDynamicGroup.name = 'PresentTimelineDynamicLayer';
    this.repairedRailGroup.name = 'RailwayRepairedTrack';
    this.railwayLightsGroup.name = 'RailwayRestorationLights';
    this.presentSteamGroup.name = 'PresentTurbineSteam';
    this.chronoRippleGroup.name = 'ChronoTransitionRipple';
    this.root.add(this.pastGroup, this.presentDynamicGroup);

    const track = <T extends THREE.BufferGeometry>(g: T): T => {
      this.geometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      this.materials.push(m);
      return m;
    };

    const pastHoloMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffc670,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.5,
        roughness: 0.25,
        metalness: 0.4,
        transparent: true,
        opacity: 0.88,
      })
    );
    const activeCyanMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x7ef7ff,
        emissive: 0x22d3ee,
        emissiveIntensity: 2.0,
        roughness: 0.2,
        metalness: 0.2,
      })
    );
    const barrierAmberMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffa33b,
        emissive: 0xf59e0b,
        emissiveIntensity: 2.1,
        transparent: true,
        opacity: 0.52,
        side: THREE.DoubleSide,
      })
    );
    const greenSignalMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x7affb2,
        emissive: 0x10b981,
        emissiveIntensity: 2.1,
        roughness: 0.2,
      })
    );
    const steamMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffe4b8,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
      })
    );
    this.presentSteamMaterial = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xc8d4d8,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
    );

    const chronoRippleGeo = track(new THREE.TorusGeometry(0.7, 0.025, 6, 40));
    for (let i = 0; i < 3; i++) {
      const rippleMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: 0x7ef7ff,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      const ripple = new THREE.Mesh(chronoRippleGeo, rippleMat);
      ripple.rotation.x = Math.PI / 2;
      ripple.position.y = 0.06 + i * 0.035;
      this.chronoRippleGroup.add(ripple);
      this.chronoRippleMeshes.push(ripple);
      this.chronoRippleMaterials.push(rippleMat);
    }
    this.chronoRippleGroup.visible = false;
    this.root.add(this.chronoRippleGroup);

    // =========================================================================
    // 1. GUIDANCE BEACON & MAGNETIC TETHER BEAM
    // =========================================================================
    const beamGeo = track(new THREE.CylinderGeometry(0.18, 0.48, 9.5, 16, 1, true));
    beamGeo.translate(0, 4.75, 0);
    const beamMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x38e8ff,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const beaconColumn = new THREE.Mesh(beamGeo, beamMat);
    const ringGeo = track(new THREE.RingGeometry(0.58, 0.78, 28));
    ringGeo.rotateX(-Math.PI / 2);
    const beaconRing = new THREE.Mesh(ringGeo, activeCyanMat);
    beaconRing.position.y = 0.08;
    this.guidanceBeacon.add(beaconColumn, beaconRing);
    this.root.add(this.guidanceBeacon);

    const tetherGeo = track(new THREE.CylinderGeometry(0.035, 0.035, 1, 8));
    const tetherMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x56f0ff,
        transparent: true,
        opacity: 0.82,
      })
    );
    this.magneticBeam = new THREE.Mesh(tetherGeo, tetherMat);
    this.magneticBeam.visible = false;
    this.root.add(this.magneticBeam);

    // =========================================================================
    // 2. LEVEL 1: THE AWAKENING — ENCLOSED FACILITY BAY, LOG TERMINAL & EXIT GATE
    // =========================================================================
    const startY = groundHeightAt(0, 18);

    // Damaged Unit 07 Status Terminal opposite Awakening Pod (3.8, startY + 0.3, 16.0)
    const unit07Term = createFloorTerminal(3.8, startY + 0.3, 16.0, mats, track, activeCyanMat);
    unit07Term.rotation.y = -0.45;
    this.root.add(unit07Term);
    this.collisions.addCylinder({
      id: 'unit07-terminal-col',
      x: 3.8,
      z: 16.0,
      radius: 0.55,
      minY: startY,
      maxY: startY + 1.8,
    });
    this.interactables.push({
      id: 'unit07-terminal',
      label: 'Read Facility Boot Terminal',
      title: 'Awakening Bay · Status Log 07',
      description:
        'Maintenance Unit 07. Civilization Restoration Protocol. Awaiting authorization from THE ORIGIN.',
      position: new THREE.Vector3(3.8, startY + 1.1, 16.0),
      radius: 2.8,
      activated: false,
      onActivate: () => {
        this.progress.readUnit07Log = true;
        this.callbacks.onStoryEvent(
          'Awakening Bay · Boot Terminal',
          '"Maintenance Unit 07. Civilization Restoration Protocol. Awaiting authorization from THE ORIGIN."'
        );
      },
    });

    // Facility Bay Containment Frame & Exit Archway at z = 11.4
    const wallY = groundHeightAt(0, 11.4);
    const frameGroup = new THREE.Group();
    const wingWallGeo = track(new THREE.BoxGeometry(6.6, 2.4, 0.45));
    const wingFramePostGeo = track(new THREE.BoxGeometry(0.45, 3.2, 0.65));

    for (const side of [-1, 1]) {
      const wx = side * 6.0;
      const wall = new THREE.Mesh(wingWallGeo, mats.concreteWeathered);
      wall.position.set(wx, wallY + 1.2, 11.4);
      wall.castShadow = true;
      wall.receiveShadow = true;
      frameGroup.add(wall);

      const post = new THREE.Mesh(wingFramePostGeo, mats.steelDark);
      post.position.set(side * 2.85, wallY + 1.6, 11.4);
      post.castShadow = true;
      frameGroup.add(post);

      this.collisions.addBox({
        id: `level1-front-wall-${side < 0 ? 'l' : 'r'}`,
        minX: wx - 3.3,
        maxX: wx + 3.3,
        minY: wallY - 0.3,
        maxY: wallY + 2.6,
        minZ: 11.1,
        maxZ: 11.7,
      });

      // Side containment barriers (x = +-9.1, z = 11.4 .. 24.8) so Level 1 exits cleanly through archway
      const sideBarrier = new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 1.9, 13.4)), mats.steelDark);
      sideBarrier.position.set(side * 9.1, wallY + 0.95, 18.1);
      sideBarrier.castShadow = true;
      frameGroup.add(sideBarrier);

      this.collisions.addBox({
        id: `level1-side-wall-${side < 0 ? 'l' : 'r'}`,
        minX: side * 9.1 - 0.3,
        maxX: side * 9.1 + 0.3,
        minY: wallY - 0.4,
        maxY: wallY + 2.2,
        minZ: 11.4,
        maxZ: 24.8,
      });
    }

    // Back containment bar behind gantry (z = 24.8)
    const backWall = new THREE.Mesh(track(new THREE.BoxGeometry(18.6, 1.6, 0.45)), mats.concreteDark);
    backWall.position.set(0, wallY + 0.8, 24.8);
    frameGroup.add(backWall);
    this.collisions.addBox({
      id: 'level1-back-wall',
      minX: -9.4,
      maxX: 9.4,
      minY: wallY - 0.4,
      maxY: wallY + 2.2,
      minZ: 24.5,
      maxZ: 25.2,
    });

    // Overhead Facility Exit Lintel above archway
    const lintelMesh = new THREE.Mesh(track(new THREE.BoxGeometry(6.4, 0.55, 0.72)), mats.steelDark);
    lintelMesh.position.set(0, wallY + 3.2, 11.4);
    lintelMesh.castShadow = true;
    frameGroup.add(lintelMesh);
    this.root.add(frameGroup);

    // Facility Exit Laser Gate (blocks doorway until Past Auxiliary Breaker restores circuit)
    this.level1ExitBarrier.position.set(0, wallY + 1.4, 11.4);
    const l1Field = new THREE.Mesh(track(new THREE.BoxGeometry(5.1, 2.7, 0.16)), barrierAmberMat);
    this.level1ExitBarrier.add(l1Field);
    this.root.add(this.level1ExitBarrier);

    this.level1ExitCollider = {
      id: 'level1-exit-gate',
      minX: -2.8,
      maxX: 2.8,
      minY: wallY - 0.3,
      maxY: wallY + 3.1,
      minZ: 11.0,
      maxZ: 11.8,
      enabled: true,
    };
    this.collisions.addBox(this.level1ExitCollider);

    // Past-Only Auxiliary Breaker inside Facility (0, startY + 0.3, 13.3) & operational Past bay lights
    const breakerGroup = createFloorTerminal(0, startY + 0.3, 13.3, mats, track, pastHoloMat);
    this.pastBreakerGroup.add(breakerGroup);
    this.pastGroup.add(this.pastBreakerGroup);

    const pastBayStripGeo = track(new THREE.BoxGeometry(0.22, 0.04, 7.2));
    for (const bx of [-2.4, 2.4]) {
      const strip = new THREE.Mesh(pastBayStripGeo, pastHoloMat);
      strip.position.set(bx, startY + 0.05, 16.5);
      this.pastGroup.add(strip);
    }

    this.interactables.push({
      id: 'level1-past-breaker',
      label: 'Restore Facility Exit Circuit (Past)',
      title: 'Facility Exit Relay Breaker',
      description: 'An intact past junction breaker feeding the north bay exit seal.',
      position: new THREE.Vector3(0, startY + 1.1, 13.3),
      radius: 2.8,
      activated: false,
      isAvailable: () =>
        this.timeState === 'past' &&
        this.progress.chronoUnlocked &&
        !this.progress.awakeningBridgeActivated,
      onActivate: () => {
        this.progress.awakeningBridgeActivated = true;
        this.callbacks.onPuzzleSolvedSound();
        this.callbacks.onMachineStartupSound?.();
        this.callbacks.onMilestoneCue('level1_exit');
        this.callbacks.onStoryEvent(
          'Exit Relay Restored Across Time',
          'Past junction online! The Facility Exit seal in the Present has powered down — step north into Level 2: The Forgotten Railway.'
        );
        this.syncWorldToProgress();
      },
    });

    // =========================================================================
    // 3. LEVEL 2: THE FORGOTTEN RAILWAY — PLAQUE, PAST WORLD CONTRAST, VANCE
    // =========================================================================
    const plaqueY = groundHeightAt(-6.2, 0.2);
    const plaqueProp = createFloorTerminal(-6.2, plaqueY, 0.2, mats, track, activeCyanMat);
    plaqueProp.rotation.y = 0.28;
    this.root.add(plaqueProp);
    this.collisions.addCylinder({
      id: 'railway-plaque-col',
      x: -6.2,
      z: 0.2,
      radius: 0.55,
      minY: plaqueY,
      maxY: plaqueY + 1.8,
    });
    this.interactables.push({
      id: 'railway-plaque',
      label: 'Inspect Railway Maintenance Plaque',
      title: 'Sector 4 Trackside Plaque',
      description: 'An engraved brass and polymer plate bolted beside the rail bed.',
      position: new THREE.Vector3(-6.2, plaqueY + 1.1, 0.2),
      radius: 2.8,
      activated: false,
      onActivate: () => {
        this.progress.readRailwayPlaque = true;
        this.callbacks.onStoryEvent(
          'Sector 4 Railway · Maintenance Creed',
          '"Small repairs keep entire systems alive."'
        );
      },
    });

    // Operational Past Railway Signal Gantries & Steam Vents (strong visual contrast vs Present!)
    const sigPoleGeo = track(new THREE.CylinderGeometry(0.11, 0.14, 4.4, 8));
    const sigHeadGeo = track(new THREE.BoxGeometry(0.45, 0.9, 0.35));
    const sigBulbGeo = track(new THREE.SphereGeometry(0.14, 10, 8));
    const steamGeo = track(new THREE.CylinderGeometry(0.28, 0.65, 3.6, 10, 1, true));
    for (const [sx, sz] of [
      [-8.5, -4.4],
      [2.2, -4.4],
      [15.8, -4.4],
      [-15.5, -10.8],
    ]) {
      const sy = groundHeightAt(sx, sz);
      const sigPole = new THREE.Mesh(sigPoleGeo, mats.steelDark);
      sigPole.position.set(sx, sy + 2.2, sz);
      const sigHead = new THREE.Mesh(sigHeadGeo, mats.steelBrushed);
      sigHead.position.set(sx, sy + 4.0, sz);
      const sigBulb = new THREE.Mesh(sigBulbGeo, greenSignalMat);
      sigBulb.position.set(sx, sy + 4.1, sz + 0.2);
      this.pastGroup.add(sigPole, sigHead, sigBulb);

      const steam = new THREE.Mesh(steamGeo, steamMat);
      steam.position.set(sx + 0.8, sy + 1.8, sz + 0.5);
      this.pastSteamColumns.push(steam);
      this.pastGroup.add(steam);
    }

    // Engineer Vance (Past)
    const engY = groundHeightAt(-2.2, 1.2);
    this.engineerGroup.position.set(-2.2, engY, 1.2);
    this.engineerGroup.rotation.y = 0.45;
    const engTorso = new THREE.Mesh(track(new THREE.BoxGeometry(0.55, 0.72, 0.34)), pastHoloMat);
    engTorso.position.y = 1.15;
    const engHead = new THREE.Mesh(track(new THREE.SphereGeometry(0.22, 12, 10)), pastHoloMat);
    engHead.position.y = 1.72;
    const engLegs = new THREE.Mesh(track(new THREE.BoxGeometry(0.45, 0.78, 0.28)), pastHoloMat);
    engLegs.position.y = 0.4;
    const engRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.68, 0.04, 8, 24)), pastHoloMat);
    engRing.rotation.x = Math.PI / 2;
    engRing.position.y = 0.08;
    this.engineerGroup.add(engLegs, engTorso, engHead, engRing);
    this.pastGroup.add(this.engineerGroup);

    this.interactables.push({
      id: 'past-engineer',
      label: 'Speak with Engineer Vance (Past)',
      title: 'Memory Echo · Engineer Vance',
      description: 'Return the dropped Magnetic Torque Spanner to restore the railway interlock.',
      position: new THREE.Vector3(-2.2, engY + 1.1, 1.2),
      radius: 3.1,
      activated: false,
      isAvailable: () => this.timeState === 'past' && !this.progress.returnedToolToEngineer,
      onActivate: () => {
        if (!this.progress.pickedUpMagneticTool) {
          this.callbacks.onStoryEvent(
            'Engineer Vance (Past Echo)',
            '"My Magnetic Torque Spanner fell near the south-west cargo yard when the ground shook! Without it, the freight shuttle brake interlock fails."'
          );
          return;
        }
        this.progress.returnedToolToEngineer = true;
        this.progress.railwayOperational = true;
        this.progress.magneticArmUnlocked = true;
        this.progress.awakeningBridgeActivated = true;
        this.callbacks.onUnlockAbility('magnetic');
        this.callbacks.onCheckpointReached('railway');
        this.callbacks.onPuzzleSolvedSound();
        this.callbacks.onMachineStartupSound?.();
        this.callbacks.onMilestoneCue('railway_restored');
        this.callbacks.onStoryEvent(
          'Timeline Altered · Railway Restored',
          this.touchUi
            ? 'Vance: "You found my spanner! Freight couplers are locked—take this Magnetic Arm Emitter (Magnet button). Tap Chrono to return to the Present and follow the restored tracks west into Substation 02."'
            : 'Vance: "You found my spanner! Freight couplers are locked—take this Magnetic Arm Emitter [F]. Return to the Present [R] and follow the restored tracks west into Substation 02."'
        );
        this.syncWorldToProgress(true);
      },
    });

    // Dropped Magnetic Torque Spanner near south container yard (-9.5, 6.2)
    const toolY = groundHeightAt(-9.5, 6.2);
    this.toolMesh.position.set(-9.5, toolY + 0.35, 6.2);
    const wrenchBar = new THREE.Mesh(track(new THREE.BoxGeometry(0.75, 0.14, 0.22)), activeCyanMat);
    const wrenchHead = new THREE.Mesh(track(new THREE.TorusGeometry(0.22, 0.07, 8, 16)), pastHoloMat);
    wrenchHead.position.x = 0.38;
    const toolHalo = new THREE.Mesh(track(new THREE.TorusGeometry(0.65, 0.035, 8, 24)), activeCyanMat);
    toolHalo.rotation.x = Math.PI / 2;
    this.toolMesh.add(wrenchBar, wrenchHead, toolHalo);
    this.pastGroup.add(this.toolMesh);

    this.interactables.push({
      id: 'dropped-magnetic-tool',
      label: 'Recover Magnetic Torque Spanner',
      title: 'Magnetic Torque Spanner',
      description: 'Engineer Vance dropped this precision tool before the shutdown.',
      position: new THREE.Vector3(-9.5, toolY + 0.5, 6.2),
      radius: 2.9,
      activated: false,
      isAvailable: () => this.timeState === 'past' && !this.progress.pickedUpMagneticTool,
      onActivate: () => {
        this.progress.pickedUpMagneticTool = true;
        this.toolMesh.visible = false;
        this.callbacks.onPuzzleSolvedSound();
        this.callbacks.onStoryEvent(
          'Item Recovered · Magnetic Torque Spanner',
          'Picked up Vance\'s Magnetic Torque Spanner. Bring it back to Engineer Vance beside the Freight Line!'
        );
      },
    });

    // Past & Operational Rail Crater Bridge across x = [5.2 .. 13.8], z = -2
    const bridgeY = groundHeightAt(9.5, -2) + 0.12;
    const bridgeGeo = track(new THREE.BoxGeometry(8.8, 0.36, 3.2));
    const pastSpan = new THREE.Mesh(bridgeGeo, mats.steelBrushed);
    pastSpan.position.set(9.5, bridgeY, -2);
    pastSpan.receiveShadow = true;
    this.pastBridgeGroup.add(pastSpan);

    // Intact Past Freight Engine resting on unbroken tracks in the Past (strong Present decay vs Past contrast)
    const pastCar = new THREE.Group();
    pastCar.position.set(9.5, bridgeY + 0.35, -2);
    const pChassis = new THREE.Mesh(track(new THREE.BoxGeometry(5.6, 0.25, 2.2)), mats.steelDark);
    pChassis.position.y = 0.25;
    const pBody = new THREE.Mesh(track(new THREE.BoxGeometry(5.2, 1.35, 2.05)), mats.industrialTeal);
    pBody.position.y = 1.05;
    const pTrim = new THREE.Mesh(track(new THREE.BoxGeometry(5.32, 0.16, 2.12)), pastHoloMat);
    pTrim.position.y = 1.2;
    const pHeadlight = new THREE.Mesh(track(new THREE.SphereGeometry(0.16, 10, 8)), greenSignalMat);
    pHeadlight.position.set(2.65, 1.15, 0);
    pastCar.add(pChassis, pBody, pTrim, pHeadlight);
    this.pastBridgeGroup.add(pastCar);
    this.pastGroup.add(this.pastBridgeGroup);

    const presentSpan = new THREE.Mesh(bridgeGeo, mats.industrialTeal);
    presentSpan.position.set(9.5, bridgeY, -2);
    presentSpan.receiveShadow = true;
    const bridgeSideLightGeo = track(new THREE.BoxGeometry(8.6, 0.12, 0.12));
    for (const bz of [-1.45, 1.45]) {
      const strip = new THREE.Mesh(bridgeSideLightGeo, activeCyanMat);
      strip.position.set(9.5, bridgeY + 0.22, -2 + bz);
      this.presentBridgeGroup.add(strip);
    }
    this.presentBridgeGroup.add(presentSpan);
    this.presentDynamicGroup.add(this.presentBridgeGroup);

    const restoredRailSteel = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x7d969c,
        emissive: 0x1b5b67,
        emissiveIntensity: 0.6,
        metalness: 0.82,
        roughness: 0.34,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
    );
    const restoredSleeperMat = trackMat(mats.railWood.clone());
    restoredSleeperMat.transparent = true;
    restoredSleeperMat.opacity = 0;
    restoredSleeperMat.depthWrite = false;
    this.restoredRailMaterials.push(restoredRailSteel, restoredSleeperMat);
    const restoredSleeperGeo = track(new THREE.BoxGeometry(0.34, 0.14, 2.45));
    for (let x = 5.85; x <= 13.2; x += 1.05) {
      const sleeper = new THREE.Mesh(restoredSleeperGeo, restoredSleeperMat);
      sleeper.position.set(x, bridgeY + 0.25, -2);
      sleeper.castShadow = true;
      sleeper.receiveShadow = true;
      this.repairedRailGroup.add(sleeper);
    }
    const restoredRailGeo = track(new THREE.BoxGeometry(7.5, 0.16, 0.16));
    for (const zOffset of [-0.95, 0.95]) {
      const rail = new THREE.Mesh(restoredRailGeo, restoredRailSteel);
      rail.position.set(9.5, bridgeY + 0.34, -2 + zOffset);
      rail.castShadow = true;
      rail.receiveShadow = true;
      this.repairedRailGroup.add(rail);
    }
    this.repairedRailGroup.visible = false;
    this.presentDynamicGroup.add(this.repairedRailGroup);

    const railwayLampGeo = track(new THREE.CylinderGeometry(0.13, 0.16, 0.12, 8));
    const railwayLampMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x8bf6ff,
        emissive: 0x27d8e6,
        emissiveIntensity: 2,
        transparent: true,
        opacity: 0,
      })
    );
    this.railwayLampMaterials.push(railwayLampMat);
    for (const x of [6.3, 8.4, 10.6, 12.7]) {
      const lightBase = new THREE.Mesh(railwayLampGeo, mats.steelDark);
      lightBase.position.set(x, bridgeY + 0.25, -2);
      const lens = new THREE.Mesh(railwayLampGeo, railwayLampMat);
      lens.position.set(x, bridgeY + 0.38, -2);
      this.railwayLightsGroup.add(lightBase, lens);
      const light = new THREE.PointLight(0x64eaff, 0, 7, 2);
      light.position.set(x, bridgeY + 0.65, -2);
      this.railwayLightsGroup.add(light);
      this.railwayLights.push(light);
    }
    this.presentDynamicGroup.add(this.railwayLightsGroup);

    this.railBridgeCollider = {
      id: 'operational-rail-bridge',
      minX: 5.1,
      maxX: 13.9,
      minY: bridgeY - 0.5,
      maxY: bridgeY + 0.22,
      minZ: -3.6,
      maxZ: -0.4,
      walkable: true,
      enabled: false,
    };
    this.collisions.addBox(this.railBridgeCollider);

    // Operational Automated Freight Shuttle moving smoothly along z = -2 when railwayOperational
    const shuttleBody = new THREE.Mesh(track(new THREE.BoxGeometry(4.4, 1.15, 2.0)), mats.industrialTeal);
    shuttleBody.position.y = 0.8;
    shuttleBody.castShadow = true;
    const shuttleDeck = new THREE.Mesh(track(new THREE.BoxGeometry(4.6, 0.2, 2.2)), mats.steelDark);
    shuttleDeck.position.y = 0.22;
    const shuttleGlow = new THREE.Mesh(track(new THREE.BoxGeometry(4.5, 0.14, 2.08)), activeCyanMat);
    shuttleGlow.position.y = 1.15;
    this.shuttleGroup.add(shuttleDeck, shuttleBody, shuttleGlow);
    this.shuttleGroup.position.set(2.0, groundHeightAt(2, -2) + 0.24, -2);
    this.presentDynamicGroup.add(this.shuttleGroup);

    // =========================================================================
    // 4. LEVEL 3: SUBSTATION 02 — PERIMETER CONTAINMENT, GATE, ARCHIVE & PUZZLES
    // =========================================================================
    const pBaseY = groundHeightAt(-24, -18);
    const rampY = groundHeightAt(-15.5, -15.5);

    // Physical security rails enclosing Substation 02 slab so player must unlock East Laser Gate
    const fenceRailGeo = track(new THREE.BoxGeometry(1, 0.9, 0.22));
    const addSubstationFence = (
      id: string,
      cx: number,
      cz: number,
      lenX: number,
      lenZ: number
    ) => {
      const f = new THREE.Mesh(fenceRailGeo, mats.steelDark);
      f.position.set(cx, pBaseY + 0.72, cz);
      f.scale.set(lenX, 1, lenZ / 0.22);
      f.castShadow = true;
      this.root.add(f);
      this.collisions.addBox({
        id,
        minX: cx - lenX * 0.5,
        maxX: cx + lenX * 0.5,
        minY: pBaseY,
        maxY: pBaseY + 2.4,
        minZ: cz - lenZ * 0.5,
        maxZ: cz + lenZ * 0.5,
      });
    };
    addSubstationFence('substation-fence-n', -24.0, -24.5, 15.2, 0.35);
    addSubstationFence('substation-fence-s', -24.0, -11.5, 15.2, 0.35);
    addSubstationFence('substation-fence-w', -31.5, -18.0, 0.35, 13.0);
    addSubstationFence('substation-fence-e-north', -16.4, -21.5, 0.35, 6.0);

    // East Laser Gate spanning entrance (-16.1..-15.1, z=-18.5..-11.6)
    // Mounted on root so locked visual always matches substationGateCollider across Past & Present
    this.substationLaserBarrier.position.set(-15.6, rampY + 1.2, -15.05);
    const pylonGeo = track(new THREE.CylinderGeometry(0.14, 0.18, 2.4, 8));
    for (const pz of [-3.35, 3.35]) {
      const pylon = new THREE.Mesh(pylonGeo, mats.steelDark);
      pylon.position.set(0, 0, pz);
      this.substationLaserBarrier.add(pylon);
    }
    const barrierField = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 2.2, 6.6)), barrierAmberMat);
    this.substationLaserBarrier.add(barrierField);
    this.root.add(this.substationLaserBarrier);

    this.substationGateCollider = {
      id: 'substation-laser-gate',
      minX: -16.1,
      maxX: -15.1,
      minY: rampY - 0.5,
      maxY: rampY + 2.8,
      minZ: -18.5,
      maxZ: -11.6,
      enabled: true,
    };
    this.collisions.addBox(this.substationGateCollider);

    // Substation Truth Terminal (-18.0, pBaseY + 0.4, -18.2) in open courtyard
    const subTruthTerm = createFloorTerminal(-18.0, pBaseY + 0.4, -18.2, mats, track, activeCyanMat);
    subTruthTerm.rotation.y = -0.58;
    this.root.add(subTruthTerm);
    this.collisions.addCylinder({
      id: 'substation-truth-col',
      x: -18.0,
      z: -18.2,
      radius: 0.55,
      minY: pBaseY,
      maxY: pBaseY + 1.8,
    });
    this.interactables.push({
      id: 'substation-truth-terminal',
      label: 'Read Substation Archive Terminal',
      title: 'Substation 02 · Directives Archive',
      description: 'THE SYSTEM WAS NOT DESIGNED TO DESTROY US. IT WAS DESIGNED TO PERFECT US.',
      position: new THREE.Vector3(-18.0, pBaseY + 1.1, -18.2),
      radius: 2.8,
      activated: false,
      onActivate: () => {
        this.progress.readSubstationTruthLog = true;
        this.callbacks.onStoryEvent(
          'Substation 02 · Archive Revelation',
          '"THE SYSTEM WAS NOT DESIGNED TO DESTROY US. IT WAS DESIGNED TO PERFECT US."'
        );
      },
    });

    // Overhead energized pylons atop Substation 02 glowing cyan once power is restored
    for (const [bx, bz] of [
      [-16.8, -12.0],
      [-16.8, -23.8],
      [-31.0, -12.0],
      [-31.0, -23.8],
    ]) {
      const lamp = new THREE.Mesh(track(new THREE.SphereGeometry(0.24, 10, 8)), activeCyanMat);
      lamp.position.set(bx, pBaseY + 1.25, bz);
      this.substationActiveBeacon.add(lamp);
    }
    this.presentDynamicGroup.add(this.substationActiveBeacon);

    // =========================================================================
    // 5. MAGNETIC ARM PUZZLE OBJECTS (Crate Blockade + Two Power Cores)
    // =========================================================================
    const addMagneticCrate = (id: string, label: string, x: number, z: number, size: number) => {
      const y = groundHeightAt(x, z);
      const group = new THREE.Group();
      group.position.set(x, y, z);

      const coreMesh = new THREE.Mesh(
        track(new THREE.BoxGeometry(size, size, size)),
        mats.steelDark
      );
      coreMesh.position.y = size / 2;
      coreMesh.castShadow = true;
      coreMesh.receiveShadow = true;

      const stripe = new THREE.Mesh(
        track(new THREE.BoxGeometry(size * 1.04, size * 0.2, size * 1.04)),
        activeCyanMat
      );
      stripe.position.y = size * 0.5;
      group.add(coreMesh, stripe);
      this.root.add(group);

      const half = size * 0.5;
      const collider: BoxCollider = {
        id: `mag-${id}`,
        minX: x - half,
        maxX: x + half,
        minY: y - 0.2,
        maxY: y + size,
        minZ: z - half,
        maxZ: z + half,
        walkable: true,
        enabled: true,
      };
      this.collisions.addBox(collider);

      this.magneticObjects.push({
        id,
        label,
        kind: 'crate',
        mesh: group,
        collider,
        homePos: new THREE.Vector3(x, y, z),
        halfSize: half,
      });
    };

    const addMagneticCore = (id: string, label: string, x: number, z: number, startYOverride?: number) => {
      const y = startYOverride ?? groundHeightAt(x, z);
      const group = new THREE.Group();
      group.position.set(x, y, z);

      const frame = new THREE.Mesh(track(new THREE.CylinderGeometry(0.45, 0.5, 0.9, 12)), mats.steelBrushed);
      frame.position.y = 0.45;
      frame.castShadow = true;
      const plasma = new THREE.Mesh(track(new THREE.CylinderGeometry(0.32, 0.32, 0.6, 12)), activeCyanMat);
      plasma.position.y = 0.48;
      group.add(frame, plasma);
      this.root.add(group);

      const half = 0.48;
      const collider: BoxCollider = {
        id: `mag-${id}`,
        minX: x - half,
        maxX: x + half,
        minY: y - 0.2,
        maxY: y + 0.95,
        minZ: z - half,
        maxZ: z + half,
        enabled: true,
      };
      this.collisions.addBox(collider);

      this.magneticObjects.push({
        id,
        label,
        kind: 'core',
        mesh: group,
        collider,
        homePos: new THREE.Vector3(x, y, z),
        halfSize: half,
      });
    };

    // Heavy crate blocking Power Socket #1 inside Substation Intake (-17.2, -12.6)
    addMagneticCrate('blocker-crate', 'Magnetized Steel Crate', -17.2, -12.6, 1.35);
    addMagneticCrate('aux-crate', 'Magnetized Alloy Crate', -13.6, -15.4, 1.15);

    // Core #1 outside Substation near power cables
    addMagneticCore('core-1', 'Conductive Power Core I', -13.8, -8.5);
    // Core #2 inside Substation containment cage beside turbine (-22.6, -19.8)
    addMagneticCore('core-2', 'Reserve Power Core II', -22.6, -19.8, pBaseY + 0.4);

    // Containment cage around Core #2 (opens when Past Coolant Valve is pulled)
    this.core2CageGroup.position.set(-22.6, pBaseY + 0.4, -19.8);
    const cageShell = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.95, 1.05, 1.65, 8, 1, true)),
      barrierAmberMat
    );
    cageShell.position.y = 0.85;
    const cageCap = new THREE.Mesh(track(new THREE.CylinderGeometry(0.95, 0.95, 0.14, 8)), mats.steelDark);
    cageCap.position.y = 1.68;
    this.core2CageGroup.add(cageShell, cageCap);
    this.presentDynamicGroup.add(this.core2CageGroup);

    this.cageCollider = {
      id: 'core2-cage',
      minX: -23.6,
      maxX: -21.6,
      minY: pBaseY,
      maxY: pBaseY + 2.1,
      minZ: -20.8,
      maxZ: -18.8,
      enabled: true,
    };
    this.collisions.addBox(this.cageCollider);

    // Power Socket #1 (-17.2, -12.6) & Socket #2 (-20.4, -17.5)
    const addSocket = (id: string, label: string, x: number, y: number, z: number) => {
      const sockGroup = new THREE.Group();
      sockGroup.position.set(x, y, z);
      const pad = new THREE.Mesh(track(new THREE.CylinderGeometry(0.82, 0.95, 0.14, 16)), mats.concreteDark);
      pad.position.y = 0.05;
      const ringMat = trackMat(mats.amberBeacon.clone());
      const ring = new THREE.Mesh(track(new THREE.TorusGeometry(0.66, 0.08, 8, 24)), ringMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.14;
      sockGroup.add(pad, ring);
      this.root.add(sockGroup);

      this.magneticSockets.push({
        id,
        label,
        position: new THREE.Vector3(x, y, z),
        ringMat,
        occupiedBy: null,
      });
    };

    addSocket('socket-1', 'Substation Intake Socket I', -17.2, pBaseY + 0.4, -12.6);
    addSocket('socket-2', 'Harmonic Relay Socket II', -20.4, pBaseY + 0.4, -17.5);

    // =========================================================================
    // 6. PAST COOLANT BYPASS VALVE (-23.8, -14.7) & TURBINE SPINNER + GATE BEAM
    // =========================================================================
    const valveGroup = new THREE.Group();
    valveGroup.position.set(-23.8, pBaseY + 1.25, -14.7);
    this.pastValveWheel = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.45, 0.08, 8, 16)),
      pastHoloMat
    );
    valveGroup.add(this.pastValveWheel);
    this.pastGroup.add(valveGroup);

    // Operational Past Substation Capacitor Glow & Cooling Rings (Past timeline visual richness)
    const pastSubRingGeo = track(new THREE.TorusGeometry(2.35, 0.08, 8, 24));
    pastSubRingGeo.rotateX(Math.PI / 2);
    for (const [sx, sy, sz] of [
      [-28.2, pBaseY + 4.8, -21.2],
      [-28.4, pBaseY + 4.8, -15.2],
    ]) {
      const sr = new THREE.Mesh(pastSubRingGeo, pastHoloMat);
      sr.position.set(sx, sy, sz);
      this.pastGroup.add(sr);
    }
    for (const [tx, tz] of [
      [-22.5, -21.8],
      [-19.0, -21.8],
    ]) {
      const capOrb = new THREE.Mesh(track(new THREE.SphereGeometry(0.28, 10, 8)), greenSignalMat);
      capOrb.position.set(tx, pBaseY + 3.4, tz);
      this.pastGroup.add(capOrb);
    }

    this.interactables.push({
      id: 'past-coolant-valve',
      label: 'Release Coolant Bypass Valve (Past)',
      title: 'Substation Coolant Bypass',
      description: 'Freeing this valve in the past prevents the turbine seizure in the present.',
      position: new THREE.Vector3(-23.8, pBaseY + 1.25, -14.7),
      radius: 3.1,
      activated: false,
      isAvailable: () => this.timeState === 'past' && !this.progress.pulledPastValve,
      onActivate: () => {
        this.progress.pulledPastValve = true;
        this.callbacks.onPuzzleSolvedSound();
        this.callbacks.onMachineStartupSound?.();
        this.callbacks.onStoryEvent(
          'Coolant Loop Unsealed (Past)',
          this.touchUi
            ? 'The bypass valve spins freely! Tap Chrono to return to the Present — Substation 02\'s turbine is running and Reserve Core II has unlocked.'
            : 'The bypass valve spins freely! Return to the Present [R] — Substation 02\'s turbine is running and Reserve Core II has unlocked.'
        );
        this.syncWorldToProgress(true);
      },
    });

    // Spinning holographic rotor indicator atop turbine in Present once unlocked
    this.presentTurbineSpinner.position.set(-22.6, pBaseY + 1.42, -17.3);
    const spinRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.9, 0.06, 8, 24)), activeCyanMat);
    spinRing.rotation.y = Math.PI / 2;
    this.presentTurbineSpinner.add(spinRing);
    this.presentDynamicGroup.add(this.presentTurbineSpinner);

    const presentSteamGeo = track(new THREE.CylinderGeometry(0.14, 0.34, 1.9, 8, 1, true));
    for (const [xOffset, zOffset] of [
      [-0.35, -0.25],
      [0.25, 0.15],
      [0.72, -0.2],
    ]) {
      const steam = new THREE.Mesh(presentSteamGeo, this.presentSteamMaterial);
      steam.position.set(-22.6 + xOffset, pBaseY + 2.4, -17.3 + zOffset);
      steam.scale.setScalar(0.7 + Math.abs(xOffset) * 0.2);
      this.presentSteamColumns.push(steam);
      this.presentSteamBaseY.push(steam.position.y);
      this.presentSteamGroup.add(steam);
    }
    this.presentDynamicGroup.add(this.presentSteamGroup);

    for (const [x, z] of [
      [-22.5, -21.8],
      [-19.0, -21.8],
      [-23.8, -14.7],
      [-22.6, -17.3],
    ]) {
      const light = new THREE.PointLight(0x7edfff, 0, 12, 2);
      light.position.set(x, pBaseY + 3.2, z);
      this.presentDynamicGroup.add(light);
      this.stationLights.push(light);
    }

    // High-energy conduit beam from Substation Socket #2 (-20.4, -17.5) -> Origin Gate (0, -54.2)
    const beamStart = new THREE.Vector3(-20.4, pBaseY + 1.1, -17.5);
    const beamEnd = new THREE.Vector3(0, groundHeightAt(0, -52) + 4.8, -54.2);
    const beamDist = beamStart.distanceTo(beamEnd);
    const beamSegGeo = track(new THREE.CylinderGeometry(0.14, 0.14, beamDist, 10));
    const powerNetworkMat = trackMat(activeCyanMat.clone());
    powerNetworkMat.transparent = true;
    powerNetworkMat.opacity = 0;
    powerNetworkMat.depthWrite = false;
    this.powerNetworkMaterials.push(powerNetworkMat);
    this.conduitBeamLine = new THREE.Mesh(beamSegGeo, powerNetworkMat);
    this.conduitBeamLine.position.copy(beamStart).add(beamEnd).multiplyScalar(0.5);
    _tmpDir.copy(beamEnd).sub(beamStart).normalize();
    this.conduitBeamLine.quaternion.setFromUnitVectors(_up, _tmpDir);
    this.presentDynamicGroup.add(this.conduitBeamLine);

    // Glowing Trunk Pylon Relays along the Substation -> Origin Gate path
    const trunkCoords: [number, number][] = [
      [-17.4, -25.6],
      [-12.4, -33.2],
      [-6.6, -41.4],
      [-2.4, -48.6],
    ];
    const pylonBeaconGeo = track(new THREE.OctahedronGeometry(0.28, 1));
    trunkCoords.forEach(([px, pz]) => {
      const py = groundHeightAt(px, pz) + 5.75;
      const orb = new THREE.Mesh(pylonBeaconGeo, powerNetworkMat);
      orb.position.set(px, py, pz);
      this.trunkPylonLampsGroup.add(orb);
      const light = new THREE.PointLight(0x69e9ff, 0, 8, 2);
      light.position.set(px, py, pz);
      this.trunkPylonLampsGroup.add(light);
      this.routeLights.push(light);
    });
    this.presentDynamicGroup.add(this.trunkPylonLampsGroup);

    const gateGroundY = groundHeightAt(0, -52);
    for (const x of [-5.6, 0, 5.6]) {
      const light = new THREE.PointLight(0x76efff, 0, 14, 2);
      light.position.set(x, gateGroundY + 6.5, -54.8);
      this.presentDynamicGroup.add(light);
      this.gateResponseLights.push(light);
    }

    // =========================================================================
    // 7. LEVEL 4: THE ORIGIN — CENTRAL AI CHAMBER TERMINAL, ARCHIVE CORE & ENDINGS
    // =========================================================================
    const chamberY = groundHeightAt(0, -104);

    // Chamber Holographic Ruin Display (-4.8, chamberY, -96.5)
    const originPurposeTerm = createFloorTerminal(-4.8, chamberY, -96.5, mats, track, activeCyanMat);
    originPurposeTerm.rotation.y = 0.52;
    this.root.add(originPurposeTerm);
    this.collisions.addCylinder({
      id: 'origin-purpose-col',
      x: -4.8,
      z: -96.5,
      radius: 0.55,
      minY: chamberY - 0.2,
      maxY: chamberY + 1.8,
    });
    this.interactables.push({
      id: 'origin-purpose-terminal',
      label: 'Read Origin Purpose Archive',
      title: 'Central AI · Unit 07 Origin Record',
      description: 'Why Maintenance Unit 07 was spared during the automated purge.',
      position: new THREE.Vector3(-4.8, chamberY + 1.1, -96.5),
      radius: 3.0,
      activated: false,
      isAvailable: () => this.progress.originGateOpened,
      onActivate: () => {
        this.progress.readOriginPurposeLog = true;
        this.callbacks.onStoryEvent(
          'Origin Archive · Maintenance Unit 07',
          '"Unit 07 was assigned to tend fractured, low-efficiency corners discarded by Central AI. Only what remembers how to care for small imperfections can heal the whole."'
        );
      },
    });

    // Origin Archive Core pedestal inside the Central AI Chamber (0, chamberY, -106.5)
    this.originArchiveCore.position.set(0, chamberY, -106.5);
    const archBase = new THREE.Mesh(track(new THREE.CylinderGeometry(1.3, 1.65, 0.4, 12)), mats.originMonolith);
    archBase.position.y = 0.2;
    const archPillar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.5, 0.65, 1.45, 12)), mats.steelDark);
    archPillar.position.y = 1.05;
    this.originSealAuraMat = trackMat(activeCyanMat.clone());
    const archCrystal = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.62, 1)), this.originSealAuraMat);
    archCrystal.position.y = 2.28;
    const archHalo = new THREE.Mesh(track(new THREE.TorusGeometry(1.08, 0.06, 8, 24)), this.originSealAuraMat);
    archHalo.position.y = 2.28;
    this.originArchiveCore.add(archBase, archPillar, archCrystal, archHalo);
    this.root.add(this.originArchiveCore);

    this.interactables.push({
      id: 'origin-archive-core',
      label: 'Interface with The Origin Core',
      title: 'The Origin · Central Directive Core',
      description: 'Access the central AI memory archive at the heart of The Origin.',
      position: new THREE.Vector3(0, chamberY + 1.5, -106.5),
      radius: 3.4,
      activated: false,
      isAvailable: () => this.progress.originGateOpened && this.progress.readOriginPurposeLog,
      onActivate: () => {
        this.callbacks.onPuzzleSolvedSound();
        this.callbacks.onElectricalSurgeSound?.();
        this.callbacks.onTriggerEnding();
      },
    });

    // Ending Visual Layers (Restore = soaring cyan energy columns; Destroy = warm blooming greenery)
    const beamPillarGeo = track(new THREE.CylinderGeometry(0.22, 0.45, 34, 12, 1, true));
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const beam = new THREE.Mesh(beamPillarGeo, activeCyanMat);
      beam.position.set(Math.cos(ang) * 9.5, chamberY + 17, -104 + Math.sin(ang) * 9.5);
      this.endingRestoreGroup.add(beam);
    }
    this.endingRestoreGroup.visible = false;
    this.root.add(this.endingRestoreGroup);

    const sproutGeo = track(new THREE.IcosahedronGeometry(0.65, 1));
    const flowerGeo = track(new THREE.OctahedronGeometry(0.24, 0));
    for (let i = 0; i < 18; i++) {
      const ang = (i / 18) * Math.PI * 2;
      const dist = 3.2 + (i % 4) * 2.5;
      const sx = Math.cos(ang) * dist;
      const sz = -104 + Math.sin(ang) * dist;
      const leaf = new THREE.Mesh(sproutGeo, mats.foliageLeaf);
      leaf.position.set(sx, chamberY + 0.25, sz);
      leaf.scale.set(1.1, 0.55, 1.1);
      const blossom = new THREE.Mesh(flowerGeo, greenSignalMat);
      blossom.position.set(sx, chamberY + 0.72, sz);
      this.endingDestroyGroup.add(leaf, blossom);
    }
    this.endingDestroyGroup.visible = false;
    this.root.add(this.endingDestroyGroup);

    this.syncWorldToProgress();
  }

  public bindSceneWorld(worldGroup: THREE.Group) {
    this.doorLeft = worldGroup.getObjectByName('OriginDoorLeft') ?? null;
    this.doorRight = worldGroup.getObjectByName('OriginDoorRight') ?? null;
    this.originSpireCore = worldGroup.getObjectByName('OriginMainSpireCore') ?? null;
    this.railwayDamagedGap = worldGroup.getObjectByName('RailwayDamagedGap') ?? null;
    this.turbineRotor = worldGroup.getObjectByName('SubstationTurbineRotor') ?? null;
    this.syncWorldToProgress();
  }

  public setTouchMode(touchUi: boolean) {
    this.touchUi = touchUi;
  }

  public getMapLocationOverrides(): Record<string, { x: number; z: number }> {
    const positions: Record<string, { x: number; z: number }> = {
      'freight-shuttle': { x: this.shuttleGroup.position.x, z: this.shuttleGroup.position.z },
    };
    const mapIds: Record<string, string> = {
      'blocker-crate': 'steel-crate',
      'core-1': 'power-core-one',
      'core-2': 'power-core-two',
    };
    for (const object of this.magneticObjects) {
      const mapId = mapIds[object.id];
      if (mapId) positions[mapId] = { x: object.mesh.position.x, z: object.mesh.position.z };
    }
    return positions;
  }

  public setState(timeState: TimeState, progress: QuestProgress) {
    const returningToPresent = this.timeState === 'past' && timeState === 'present';
    this.timeState = timeState;
    this.progress = progress;
    this.syncWorldToProgress(returningToPresent);
  }

  public triggerChronoTransition(position: THREE.Vector3) {
    this.chronoRippleGroup.position.set(position.x, groundHeightAt(position.x, position.z) + 0.08, position.z);
    this.chronoRippleElapsed = 0;
    this.chronoRippleGroup.visible = true;
  }

  public setEndingVisualState(choice: EndingChoice | null) {
    this.visualEndingState = choice;
    this.endingRestoreGroup.visible = choice === 'restore';
    this.endingDestroyGroup.visible = choice === 'destroy';
    if (choice === 'destroy') {
      this.originSealAuraMat.emissiveIntensity = 0.25;
      this.originSealAuraMat.color.setHex(0x64748b);
      if (this.originSpireCore) this.originSpireCore.visible = false;
    } else if (choice === 'restore') {
      this.originSealAuraMat.emissiveIntensity = 3.6;
      this.originSealAuraMat.color.setHex(0x7ef7ff);
      if (this.originSpireCore) this.originSpireCore.visible = true;
    } else {
      this.originSealAuraMat.emissiveIntensity = 2.0;
      this.originSealAuraMat.color.setHex(0x7ef7ff);
      if (this.originSpireCore) this.originSpireCore.visible = true;
    }
  }

  public resetObjects() {
    for (const obj of this.magneticObjects) {
      obj.lockedToSocket = undefined;
      obj.mesh.position.copy(obj.homePos);
      this.syncObjectCollider(obj);
    }
    for (const sock of this.magneticSockets) {
      sock.occupiedBy = null;
      sock.ringMat.color.setHex(0xffb347);
      sock.ringMat.emissive.setHex(0xf59e0b);
    }
    if (this.doorLeft) this.doorLeft.position.x = 0;
    if (this.doorRight) this.doorRight.position.x = 0;
    this.setEndingVisualState(null);
    this.syncWorldToProgress();
  }

  public syncObjectCollider(obj: MagneticObjectEntry, carried = false) {
    if (carried) {
      obj.collider.enabled = false;
      return;
    }
    obj.collider.enabled = true;
    const p = obj.mesh.position;
    obj.collider.minX = p.x - obj.halfSize;
    obj.collider.maxX = p.x + obj.halfSize;
    obj.collider.minY = p.y - 0.2;
    obj.collider.maxY = p.y + (obj.kind === 'crate' ? obj.halfSize * 2 : 0.95);
    obj.collider.minZ = p.z - obj.halfSize;
    obj.collider.maxZ = p.z + obj.halfSize;
  }

  public checkSocketSnap(obj: MagneticObjectEntry): MagneticSocketEntry | null {
    if (obj.kind !== 'core') return null;
    for (const sock of this.magneticSockets) {
      if (sock.occupiedBy) continue;
      if (sock.id === 'socket-1' && !this.progress.blockadeCleared) continue;
      const distSq = obj.mesh.position.distanceToSquared(sock.position);
      if (distSq <= 2.4 * 2.4) {
        sock.occupiedBy = obj.id;
        obj.lockedToSocket = sock.id;
        obj.mesh.position.copy(sock.position);
        this.syncObjectCollider(obj, false);
        sock.ringMat.color.setHex(0x6ef3ff);
        sock.ringMat.emissive.setHex(0x22d3ee);
        sock.ringMat.emissiveIntensity = 2.6;

        if (sock.id === 'socket-1') {
          this.progress.core1Placed = true;
          this.callbacks.onCheckpointReached('substation');
          this.callbacks.onPuzzleSolvedSound();
          this.callbacks.onElectricalSurgeSound?.();
          this.callbacks.onMilestoneCue('core1');
          this.callbacks.onStoryEvent(
            'Power Core I Engaged · Checkpoint Saved',
            this.touchUi
              ? 'Intake Socket I is online! Substation diagnostic reports a seized turbine loop in the Present — tap Chrono to shift to the Past and unseal the Coolant Bypass Valve.'
              : 'Intake Socket I is online! Substation diagnostic reports a seized turbine loop in the Present — shift to the Past [R] to unseal the Coolant Bypass Valve.'
          );
        } else if (sock.id === 'socket-2') {
          this.progress.core2Placed = true;
          this.progress.originGateOpened = true;
          this.callbacks.onCheckpointReached('origin_gate');
          this.callbacks.onPuzzleSolvedSound();
          this.callbacks.onElectricalSurgeSound?.();
          this.callbacks.onMilestoneCue('power_station_active');
          this.callbacks.onStoryEvent(
            'Substation Online · Origin Gate Unlocked',
            'Power surges along the northern pylons! Follow the energized conduit path north to The Origin Access Gate.'
          );
        }
        this.syncWorldToProgress(true);
        return sock;
      }
    }
    return null;
  }

  public updateBlockadeCheck() {
    if (this.progress.blockadeCleared) return;
    const blocker = this.magneticObjects.find((o) => o.id === 'blocker-crate');
    const sock1 = this.magneticSockets.find((s) => s.id === 'socket-1');
    if (blocker && sock1) {
      const dist = blocker.mesh.position.distanceTo(sock1.position);
      if (dist > 2.2) {
        this.progress.blockadeCleared = true;
        this.callbacks.onPuzzleSolvedSound();
        this.callbacks.onStoryEvent(
          'Socket I Cleared',
          this.touchUi
            ? 'Intake Socket I is clear! Tap Magnet to carry Conductive Power Core I onto the glowing socket.'
            : 'Intake Socket I is clear! Use your Magnetic Arm [F] to carry Conductive Power Core I onto the glowing socket.'
        );
      }
    }
  }

  public syncWorldToProgress(animateRestoration = false) {
    const inPast = this.timeState === 'past';
    this.pastGroup.visible = inPast;
    this.presentDynamicGroup.visible = !inPast;
    if (this.railwayDamagedGap) {
      this.railwayDamagedGap.visible = !inPast && !this.progress.railwayOperational;
    }

    // Level 1 Exit opens once Awakening Breaker is restored in Past (or later progress)
    // Keep visual barrier visible whenever collider is active so players never hit an invisible wall
    const l1Open = this.progress.awakeningBridgeActivated || this.progress.railwayOperational;
    this.level1ExitBarrier.visible = !l1Open;
    this.level1ExitCollider.enabled = !l1Open;
    this.pastBreakerGroup.visible = inPast && !l1Open;

    this.engineerGroup.visible = inPast && !this.progress.returnedToolToEngineer;
    this.toolMesh.visible = inPast && !this.progress.pickedUpMagneticTool;

    this.pastBridgeGroup.visible = inPast;
    this.presentBridgeGroup.visible = !inPast && this.progress.railwayOperational;
    this.shuttleGroup.visible = !inPast && this.progress.railwayOperational;
    this.repairedRailGroup.visible = !inPast && this.progress.railwayOperational;
    this.railwayLightsGroup.visible = !inPast && this.progress.railwayOperational;
    this.railBridgeCollider.enabled = inPast || this.progress.railwayOperational;

    // Substation security gate clears once railway power bus is restored
    const gateOpen = this.progress.railwayOperational;
    this.substationLaserBarrier.visible = !gateOpen;
    this.substationGateCollider.enabled = !gateOpen;
    this.substationActiveBeacon.visible = !inPast && this.progress.core1Placed && this.progress.core2Placed;

    // Turbine spinner & Core #2 cage open once coolant valve pulled in past
    this.presentTurbineSpinner.visible = !inPast && this.progress.pulledPastValve;
    this.presentSteamGroup.visible = !inPast && this.progress.pulledPastValve;
    this.core2CageGroup.visible = !this.progress.pulledPastValve;
    this.cageCollider.enabled = !this.progress.pulledPastValve;

    // Conduit beam, trunk pylon relays & Origin door collider
    this.conduitBeamLine.visible = !inPast && this.progress.originGateOpened;
    this.trunkPylonLampsGroup.visible = !inPast && this.progress.originGateOpened;
    this.collisions.setBoxEnabled('origin-locked-door', !this.progress.originGateOpened);

    // Sync locked cores if loaded from checkpoint save
    const sock1 = this.magneticSockets.find((s) => s.id === 'socket-1');
    const core1 = this.magneticObjects.find((o) => o.id === 'core-1');
    if (this.progress.core1Placed && sock1 && core1 && !sock1.occupiedBy) {
      sock1.occupiedBy = core1.id;
      core1.lockedToSocket = sock1.id;
      core1.mesh.position.copy(sock1.position);
      this.syncObjectCollider(core1, false);
      sock1.ringMat.color.setHex(0x6ef3ff);
      sock1.ringMat.emissive.setHex(0x22d3ee);
    }

    const sock2 = this.magneticSockets.find((s) => s.id === 'socket-2');
    const core2 = this.magneticObjects.find((o) => o.id === 'core-2');
    if (this.progress.core2Placed && sock2 && core2 && !sock2.occupiedBy) {
      sock2.occupiedBy = core2.id;
      core2.lockedToSocket = sock2.id;
      core2.mesh.position.copy(sock2.position);
      this.syncObjectCollider(core2, false);
      sock2.ringMat.color.setHex(0x6ef3ff);
      sock2.ringMat.emissive.setHex(0x22d3ee);
    }

    if (this.progress.blockadeCleared) {
      const blocker = this.magneticObjects.find((o) => o.id === 'blocker-crate');
      if (blocker && sock1 && blocker.mesh.position.distanceTo(sock1.position) < 2.2) {
        blocker.mesh.position.set(-19.5, groundHeightAt(-19.5, -10.5), -10.5);
        this.syncObjectCollider(blocker, false);
      }
    }

    if (!inPast) {
      this.syncRestorationEffects(animateRestoration);
    }
  }

  private syncRestorationEffects(animate: boolean) {
    const previous = this.lastPresentProgress;
    const progress = this.progress;

    if (!progress.railwayOperational) {
      this.railwayTransitionElapsed = -1;
      this.restoredRailMaterials.forEach((material) => {
        material.opacity = 0;
        material.depthWrite = false;
      });
      this.railwayLampMaterials.forEach((material) => (material.opacity = 0));
      this.railwayLights.forEach((light) => (light.intensity = 0));
    } else if (!previous.railwayOperational) {
      this.railwayTransitionElapsed = animate ? 0 : -1;
      if (!animate) {
        this.restoredRailMaterials.forEach((material) => {
          material.opacity = 1;
          material.depthWrite = true;
        });
        this.railwayLampMaterials.forEach((material) => (material.opacity = 1));
        this.railwayLights.forEach((light) => (light.intensity = 1.6));
      }
    }

    if (!progress.pulledPastValve) {
      this.substationTransitionElapsed = -1;
      this.presentSteamMaterial.opacity = 0;
    } else if (!previous.pulledPastValve) {
      this.substationTransitionElapsed = animate ? 0 : -1;
      if (!animate) this.presentSteamMaterial.opacity = 0.16;
    }

    if (!progress.core1Placed) {
      this.coreTransitionElapsed = -1;
    } else if (!previous.core1Placed) {
      this.coreTransitionElapsed = animate ? 0 : -1;
    }

    if (!progress.originGateOpened) {
      this.gateTransitionElapsed = -1;
      this.powerNetworkMaterials.forEach((material) => {
        material.opacity = 0;
        material.depthWrite = false;
      });
      this.routeLights.forEach((light) => (light.intensity = 0));
      this.gateResponseLights.forEach((light) => (light.intensity = 0));
      if (this.doorLeft) this.doorLeft.position.x = 0;
      if (this.doorRight) this.doorRight.position.x = 0;
    } else if (!previous.originGateOpened) {
      this.gateTransitionElapsed = animate ? 0 : -1;
      if (!animate) {
        this.powerNetworkMaterials.forEach((material) => {
          material.opacity = 0.82;
          material.depthWrite = true;
        });
        this.routeLights.forEach((light) => (light.intensity = 1.5));
        this.gateResponseLights.forEach((light) => (light.intensity = 2.1));
        if (this.doorLeft) this.doorLeft.position.x = -4.2;
        if (this.doorRight) this.doorRight.position.x = 4.2;
      }
    }

    this.lastPresentProgress = {
      railwayOperational: progress.railwayOperational,
      pulledPastValve: progress.pulledPastValve,
      core1Placed: progress.core1Placed,
      core2Placed: progress.core2Placed,
      originGateOpened: progress.originGateOpened,
    };
  }

  private updateRestorationEffects(dt: number, elapsed: number) {
    const advance = (timer: number, duration: number) =>
      timer < 0 || timer + dt >= duration ? -1 : timer + dt;
    const smooth = (value: number) => {
      const t = THREE.MathUtils.clamp(value, 0, 1);
      return t * t * (3 - 2 * t);
    };

    this.railwayTransitionElapsed = advance(this.railwayTransitionElapsed, 2.8);
    this.substationTransitionElapsed = advance(this.substationTransitionElapsed, 2.2);
    this.coreTransitionElapsed = advance(this.coreTransitionElapsed, 2.0);
    this.gateTransitionElapsed = advance(this.gateTransitionElapsed, 2.8);
    this.chronoRippleElapsed = advance(this.chronoRippleElapsed, 0.95);

    const railwayProgress = this.progress.railwayOperational
      ? this.railwayTransitionElapsed < 0
        ? 1
        : smooth(this.railwayTransitionElapsed / 2.8)
      : 0;
    this.restoredRailMaterials.forEach((material) => {
      material.opacity = railwayProgress;
      material.depthWrite = railwayProgress > 0.96;
    });
    this.railwayLampMaterials.forEach((material) => (material.opacity = railwayProgress));
    this.railwayLights.forEach((light, index) => {
      const activation = this.railwayTransitionElapsed < 0
        ? 1
        : THREE.MathUtils.clamp((this.railwayTransitionElapsed - index * 0.16) / 0.55, 0, 1);
      light.intensity = 1.6 * activation;
    });

    const valveProgress = this.progress.pulledPastValve
      ? this.substationTransitionElapsed < 0
        ? 1
        : smooth(this.substationTransitionElapsed / 2.2)
      : 0;
    const coreProgress = this.progress.core1Placed
      ? this.coreTransitionElapsed < 0
        ? 1
        : smooth(this.coreTransitionElapsed / 2.0)
      : 0;
    const gateProgress = this.progress.originGateOpened
      ? this.gateTransitionElapsed < 0
        ? 1
        : smooth(this.gateTransitionElapsed / 2.8)
      : 0;

    this.presentSteamMaterial.opacity = valveProgress * 0.16;
    this.presentSteamColumns.forEach((steam, index) => {
      steam.position.y =
        this.presentSteamBaseY[index]! +
        Math.sin(elapsed * 1.7 + index * 1.4) * 0.18 * valveProgress;
      const scale = 0.82 + Math.sin(elapsed * 2.1 + index) * 0.12;
      steam.scale.set(scale, scale * (1.15 + valveProgress * 0.35), scale);
    });
    this.stationLights.forEach((light) => {
      light.intensity = valveProgress * 0.8 + coreProgress * 0.75 + gateProgress * 0.35;
    });

    const networkOpacity = gateProgress * 0.82;
    this.powerNetworkMaterials.forEach((material) => {
      material.opacity = networkOpacity;
      material.depthWrite = gateProgress > 0.96;
      material.emissiveIntensity = 2 * gateProgress;
    });
    this.routeLights.forEach((light, index) => {
      const activation = this.gateTransitionElapsed < 0
        ? 1
        : THREE.MathUtils.clamp((this.gateTransitionElapsed - index * 0.2) / 0.6, 0, 1);
      light.intensity = gateProgress * 1.5 * activation;
    });
    this.gateResponseLights.forEach((light) => (light.intensity = gateProgress * 2.1));
    if (this.doorLeft) this.doorLeft.position.x = -4.2 * gateProgress;
    if (this.doorRight) this.doorRight.position.x = 4.2 * gateProgress;

    if (this.chronoRippleElapsed < 0) {
      this.chronoRippleGroup.visible = false;
      return;
    }
    for (let i = 0; i < this.chronoRippleMeshes.length; i++) {
      const age = Math.max(0, this.chronoRippleElapsed - i * 0.13);
      const t = THREE.MathUtils.clamp(age / 0.82, 0, 1);
      const mesh = this.chronoRippleMeshes[i]!;
      mesh.scale.setScalar(0.35 + t * 3.8);
      this.chronoRippleMaterials[i]!.opacity = age <= 0 ? 0 : Math.sin(t * Math.PI) * 0.32;
    }
  }

  private getMagneticObjectivePosition(
    objectId: string,
    socketId: string,
    carriedObjectId: string | null
  ): THREE.Vector3 {
    const socket = this.magneticSockets.find((entry) => entry.id === socketId);
    if (carriedObjectId === objectId && socket) return socket.position.clone();

    const object = this.magneticObjects.find((entry) => entry.id === objectId);
    return object?.mesh.position.clone() ?? socket?.position.clone() ?? new THREE.Vector3();
  }

  public getCurrentObjective(carriedObjectId: string | null = null): {
    title: string;
    detail: string;
    puzzlesSolved: number;
    targetPos: THREE.Vector3 | null;
    targetTimeline?: TimeState;
  } {
    const p = this.progress;
    let puzzlesSolved = 0;
    if (p.awakeningBridgeActivated) puzzlesSolved += 1;
    if (p.railwayOperational) puzzlesSolved += 1;
    if (p.core1Placed) puzzlesSolved += 1;
    if (p.core2Placed) puzzlesSolved += 1;

    const touch = this.touchUi;

    if (!p.chronoUnlocked) {
      return {
        title: 'Synchronize Awakening Pod',
        detail: touch
          ? 'Inspect the Awakening Relay Pod (tap Use) on the west edge of the pad to recover your Chrono-Anchor.'
          : 'Inspect the Awakening Relay Pod [E] on the west edge of the pad to recover your Chrono-Anchor.',
        puzzlesSolved,
        targetPos: new THREE.Vector3(-3.8, groundHeightAt(0, 18) + 0.3, 16.0),
      };
    }

    if (!p.awakeningBridgeActivated) {
      return {
        title:
          this.timeState === 'past'
            ? 'Unseal the Awakening Exit Relay'
            : touch
              ? 'Tap Chrono to Shift to the Past'
              : 'Shift to the Past [R] to Open Facility Exit',
        detail:
          this.timeState === 'past'
            ? touch
              ? 'Tap Use on the glowing Exit Relay Breaker inside the past facility.'
              : 'Activate the glowing Exit Relay Breaker [E] inside the past facility.'
            : touch
              ? 'The exit gate is shorted out. Tap Chrono to restore its breaker in the Past.'
              : 'The exit gate is shorted out. Press [R] to restore its breaker in the Past.',
        puzzlesSolved,
        targetPos: new THREE.Vector3(0, groundHeightAt(0, 18) + 0.3, 13.3),
        targetTimeline: 'past',
      };
    }

    if (!p.inspectedRailTerminal) {
      return {
        title: 'Enter Level 2 · The Forgotten Railway',
        detail: touch
          ? 'Step through the open north archway and tap Use on the Track Junction Terminal.'
          : 'Step through the open north archway and inspect the Track Junction Terminal [E].',
        puzzlesSolved,
        targetPos: new THREE.Vector3(3.6, groundHeightAt(3.6, 0.8), 0.8),
      };
    }

    if (!p.pickedUpMagneticTool) {
      return {
        title:
          this.timeState === 'past'
            ? 'Recover Vance\'s Magnetic Tool'
            : touch
              ? 'Tap Chrono to Shift to the Past'
              : 'Shift to the Past [R]',
        detail:
          this.timeState === 'past'
            ? touch
              ? 'Follow the beacon south-west and tap Use to pick up the dropped Magnetic Torque Spanner.'
              : 'Follow the beacon south-west to pick up the dropped Magnetic Torque Spanner [E].'
            : touch
              ? 'Tap Chrono to visit the Past before the railway collapsed.'
              : 'Use your Chrono-Anchor [R] to visit the Past before the railway collapsed.',
        puzzlesSolved,
        targetPos: new THREE.Vector3(-9.5, groundHeightAt(-9.5, 6.2), 6.2),
        targetTimeline: 'past',
      };
    }

    if (!p.returnedToolToEngineer) {
      return {
        title:
          this.timeState === 'past'
            ? 'Return Tool to Engineer Vance'
            : touch
              ? 'Tap Chrono to Shift to the Past'
              : 'Shift to the Past [R]',
        detail:
          this.timeState === 'past'
            ? touch
              ? 'Deliver the Magnetic Spanner to Engineer Vance beside the tracks (tap Use).'
              : 'Deliver the Magnetic Spanner to Engineer Vance beside the tracks [E].'
            : touch
              ? 'Tap Chrono to re-enter the Past and hand the spanner to Engineer Vance.'
              : 'Press [R] to re-enter the Past and hand the spanner to Engineer Vance.',
        puzzlesSolved,
        targetPos: new THREE.Vector3(-2.2, groundHeightAt(-2.2, 1.2), 1.2),
        targetTimeline: 'past',
      };
    }

    if (this.timeState === 'past' && !p.blockadeCleared && !p.core1Placed) {
      return {
        title: touch ? 'Tap Chrono to Return to the Present' : 'Return to the Present [R]',
        detail: touch
          ? 'Your repair changed the future! Tap Chrono to return to the operational railway and enter Substation 02.'
          : 'Your repair changed the future! Press [R] to return to the operational railway and enter Substation 02.',
        puzzlesSolved,
        targetPos: new THREE.Vector3(-15.5, groundHeightAt(-15.5, -15.5), -15.5),
        targetTimeline: 'present',
      };
    }

    if (!p.blockadeCleared) {
      return {
        title: 'Enter Substation 02 & Clear Socket I',
        detail: touch
          ? 'Proceed through the unlocked east Substation gate and tap Magnet to move the steel crate blocking Socket I.'
          : 'Proceed through the unlocked east Substation gate and move the steel crate blocking Socket I [F].',
        puzzlesSolved,
        targetPos: new THREE.Vector3(-17.2, groundHeightAt(-24, -18) + 0.4, -12.6),
      };
    }

    if (!p.core1Placed) {
      return {
        title: 'Power Substation Intake Socket I',
        detail: touch
          ? 'Tap Magnet to carry Conductive Power Core I onto Socket I.'
          : 'Use Magnetic Arm [F] to carry Conductive Power Core I onto Socket I.',
        puzzlesSolved,
        targetPos: this.getMagneticObjectivePosition('core-1', 'socket-1', carriedObjectId),
      };
    }

    if (!p.pulledPastValve) {
      return {
        title:
          this.timeState === 'past'
            ? 'Unseal Substation Coolant Bypass'
            : touch
              ? 'Tap Chrono inside Substation'
              : 'Shift to the Past [R] inside Substation',
        detail:
          this.timeState === 'past'
            ? touch
              ? 'Tap Use on the glowing Coolant Bypass Valve near the west tank.'
              : 'Interact with the glowing Coolant Bypass Valve [E] near the west tank.'
            : touch
              ? 'Tap Chrono to unlock the jammed turbine coolant loop in the Past.'
              : 'Use Chrono-Anchor [R] to unlock the jammed turbine coolant loop in the Past.',
        puzzlesSolved,
        targetPos: new THREE.Vector3(-23.8, groundHeightAt(-24, -18) + 1.2, -14.7),
        targetTimeline: 'past',
      };
    }

    if (this.timeState === 'past' && !p.core2Placed) {
      return {
        title: touch ? 'Tap Chrono to Return to the Present' : 'Return to the Present [R]',
        detail: touch
          ? 'Tap Chrono to return to the Present and retrieve unlocked Reserve Power Core II.'
          : 'Press [R] to return to the Present and retrieve unlocked Reserve Power Core II.',
        puzzlesSolved,
        targetPos: new THREE.Vector3(-22.6, groundHeightAt(-24, -18) + 0.4, -19.8),
        targetTimeline: 'present',
      };
    }

    if (!p.core2Placed) {
      return {
        title: 'Insert Reserve Power Core II',
        detail: touch
          ? 'Carry unlocked Core II with Magnet onto Harmonic Relay Socket II to unlock The Origin Gate.'
          : 'Carry unlocked Core II [F] onto Harmonic Relay Socket II to unlock The Origin Gate.',
        puzzlesSolved,
        targetPos: this.getMagneticObjectivePosition('core-2', 'socket-2', carriedObjectId),
      };
    }

    if (!p.readOriginPurposeLog) {
      return {
        title: 'Read Unit 07 Origin Record',
        detail: touch
          ? 'Read the archive terminal to learn why Unit 07 was assigned to the forgotten corners.'
          : 'Read the archive terminal [E] to learn why Unit 07 was assigned to the forgotten corners.',
        puzzlesSolved,
        targetPos: new THREE.Vector3(-4.8, groundHeightAt(-4.8, -96.5), -96.5),
      };
    }

    return {
      title: 'Enter Level 4 · The Origin Chamber',
      detail: touch
        ? 'Cross the northern viaduct past the open Origin Gate into the Central AI Chamber and tap Use on the Core.'
        : 'Cross the northern viaduct past the open Origin Gate into the Central AI Chamber and interface with the Core [E].',
      puzzlesSolved,
      targetPos: new THREE.Vector3(0, groundHeightAt(0, -104) + 0.2, -106.5),
    };
  }

  public update(
    elapsed: number,
    dt: number,
    showBeacon: boolean,
    playerPos?: THREE.Vector3,
    carriedObjectId: string | null = null
  ) {
    // Animate guidance beacon (fades out cleanly once player arrives within 3.2m of target)
    const obj = this.getCurrentObjective(carriedObjectId);
    const closeToTarget =
      playerPos && obj.targetPos ? playerPos.distanceToSquared(obj.targetPos) < 3.2 * 3.2 : false;
    if (showBeacon && obj.targetPos && !closeToTarget) {
      this.guidanceBeacon.visible = true;
      this.guidanceBeacon.position.copy(obj.targetPos);
      this.guidanceBeacon.rotation.y = elapsed * 0.9;
    } else {
      this.guidanceBeacon.visible = false;
    }

    // Pulse empty unlocked socket rings more strongly when the player carries a matching Power Core
    for (let i = 0; i < this.magneticSockets.length; i++) {
      const sock = this.magneticSockets[i];
      if (!sock.occupiedBy) {
        const unlocked = sock.id !== 'socket-1' || this.progress.blockadeCleared;
        sock.ringMat.emissiveIntensity =
          carriedObjectId?.startsWith('core-') && unlocked ? 2.1 + Math.sin(elapsed * 6.5) * 0.9 : 1.45;
      }
    }

    // Animate dropped tool float
    if (this.toolMesh.visible) {
      this.toolMesh.rotation.y = elapsed * 1.8;
      this.toolMesh.position.y = groundHeightAt(-9.5, 6.2) + 0.4 + Math.sin(elapsed * 3.0) * 0.08;
    }

    // Animate Past Engineer gentle hover
    if (this.engineerGroup.visible) {
      this.engineerGroup.position.y =
        groundHeightAt(-2.2, 1.2) + Math.sin(elapsed * 2.2) * 0.05;
    }

    // Animate Past industrial steam plumes gently rising/pulsing
    if (this.pastGroup.visible) {
      for (let i = 0; i < this.pastSteamColumns.length; i++) {
        const s = this.pastSteamColumns[i];
        const pulse = 0.88 + Math.sin(elapsed * 2.1 + i * 1.3) * 0.16;
        s.scale.set(pulse, 0.92 + Math.cos(elapsed * 1.7 + i) * 0.12, pulse);
      }
    }

    // Animate operational shuttle gliding smoothly across restored track bridge!
    if (this.shuttleGroup.visible) {
      const patrolX = 5.5 + Math.sin(elapsed * 0.42) * 10.5;
      this.shuttleGroup.position.x = patrolX;
      this.shuttleGroup.position.y = groundHeightAt(patrolX, -2) + 0.22;
    }

    // Animate Past coolant valve wheel spin
    this.pastValveWheel.rotation.z = this.progress.pulledPastValve ? elapsed * 2.4 : Math.sin(elapsed) * 0.15;

    // Animate Present turbine ring spin when coolant fixed
    if (this.presentTurbineSpinner.visible) {
      this.presentTurbineSpinner.rotation.x += dt * 4.2;
    }
    if (this.turbineRotor && this.timeState === 'present' && this.progress.pulledPastValve) {
      this.turbineRotor.rotation.x += dt * 2.4;
    }

    // Animate Origin Archive Core
    const crystal = this.originArchiveCore.children[2];
    const halo = this.originArchiveCore.children[3];
    if (crystal) {
      if (this.visualEndingState !== 'destroy') {
        crystal.rotation.y += dt * (this.visualEndingState === 'restore' ? 2.4 : 1.1);
        crystal.position.y = 2.28 + Math.sin(elapsed * 2.4) * 0.12;
      }
    }
    if (halo) {
      if (this.visualEndingState !== 'destroy') {
        halo.rotation.x = Math.sin(elapsed * 1.1) * 0.5;
        halo.rotation.y -= dt * (this.visualEndingState === 'restore' ? 1.8 : 0.9);
      }
    }

    this.updateRestorationEffects(dt, elapsed);
  }

  public updateCarryBeam(
    originPos: THREE.Vector3 | null,
    targetPos: THREE.Vector3 | null
  ) {
    if (!originPos || !targetPos) {
      this.magneticBeam.visible = false;
      return;
    }
    this.magneticBeam.visible = true;
    const dist = originPos.distanceTo(targetPos);
    this.magneticBeam.position.copy(originPos).add(targetPos).multiplyScalar(0.5);
    this.magneticBeam.scale.set(1, Math.max(0.05, dist), 1);
    _tmpVec.copy(targetPos).sub(originPos).normalize();
    this.magneticBeam.quaternion.setFromUnitVectors(_up, _tmpVec);
  }

  public dispose() {
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
  }
}
