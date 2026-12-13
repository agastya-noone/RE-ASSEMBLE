import * as THREE from 'three';
import type { WorldMaterials } from '../materials';
import { CollisionWorld, groundHeightAt } from '../physics';
import type {
  BoxCollider,
  CheckpointId,
  EndingChoice,
  InteractableTarget,
  QuestProgress,
  ScanInspectionHudState,
  TimeState,
} from '../types';

export interface MagneticObjectEntry {
  id: string;
  label: string;
  kind: 'crate' | 'core' | 'debris' | 'platform' | 'coupling' | 'relay';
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

export interface EnergyPulseTarget {
  id: string;
  label: string;
  position: THREE.Vector3;
  range: number;
  isCompatible: () => boolean;
  isActivated: () => boolean;
  onPulse: () => void;
  onIncompatibleHint?: () => void;
}

export interface TemporalScanTarget {
  id: string;
  title: string;
  era: string;
  position: THREE.Vector3;
  range: number;
  ghostGroup: THREE.Group;
  isAvailable: () => boolean;
  isResolved: () => boolean;
  getInspection: () => ScanInspectionHudState;
  onScan: () => void;
}

export interface GameplayCallbacks {
  onStoryEvent: (title: string, description: string) => void;
  onUnlockAbility: (ability: 'chrono' | 'magnetic' | 'pulse' | 'scanner') => void;
  onCheckpointReached: (checkpoint: CheckpointId) => void;
  onMilestoneCue: (
    cue:
      | 'level1_exit'
      | 'railway_restored'
      | 'core1'
      | 'power_station_active'
      | 'forgotten_sector_open'
      | 'power_surge_open'
      | 'ps_turbine_restored'
      | 'ps_network_restored'
      | 'ps_reactor_stabilized'
      | 'ps_observatory_powered'
      | 'la_security_restored'
      | 'la_storage_powered'
      | 'la_memory_restored'
      | 'la_experiment_restored'
      | 'la_core_restored'
      | 'origin_gate_open'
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
  public readonly pulseTargets: EnergyPulseTarget[] = [];
  public readonly scanTargets: TemporalScanTarget[] = [];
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

  // Level 4: The Forgotten Sector dynamic props & targeted restoration layers
  private readonly fsSubstationFeederBeam: THREE.Mesh;
  private readonly fsDescentBarrier = new THREE.Group();
  private readonly fsPassageDoorMesh: THREE.Mesh;
  private readonly fsCorridorLightsGroup = new THREE.Group();
  private readonly fsCorridorLightMat: THREE.MeshStandardMaterial;
  private readonly fsDeployedBridgeGroup = new THREE.Group();
  private readonly fsChasmSafetyBarrier = new THREE.Group();
  private readonly fsMachineRotor = new THREE.Group();
  private readonly fsMachineHallLightMat: THREE.MeshStandardMaterial;
  private readonly fsPowerDoorMesh: THREE.Mesh;
  private readonly fsPowerBus1Group = new THREE.Group();
  private readonly fsPowerBus2Group = new THREE.Group();
  private readonly fsRelay2CageGroup = new THREE.Group();
  private readonly fsTerminalDoorMesh: THREE.Mesh;
  private readonly fsTerminalBeaconMat: THREE.MeshStandardMaterial;
  private readonly fsTerminalHoloGroup = new THREE.Group();
  private readonly fsAscentExitDoorMesh: THREE.Mesh;

  // Level 5: Power Surge dynamic props, doors & independent environmental restoration layers
  private readonly psLevel4FeederBeam: THREE.Mesh;
  private readonly psApproachDoorMesh: THREE.Mesh;
  private readonly psApproachDoorMat: THREE.MeshStandardMaterial;
  private readonly psTurbineRotor1 = new THREE.Group();
  private readonly psTurbineRotor2 = new THREE.Group();
  private readonly psTurbineLightMat: THREE.MeshStandardMaterial;
  private readonly psTurbineExitDoorMesh: THREE.Mesh;
  private readonly psNetworkBus1Group = new THREE.Group();
  private readonly psNetworkBus2Group = new THREE.Group();
  private readonly psNetworkLightMat: THREE.MeshStandardMaterial;
  private readonly psNetworkExitDoorMesh: THREE.Mesh;
  private readonly psReactorCoreOrb: THREE.Mesh;
  private readonly psReactorRing1: THREE.Mesh;
  private readonly psReactorRing2: THREE.Mesh;
  private readonly psReactorLightMat: THREE.MeshStandardMaterial;
  private readonly psReactorExitDoorMesh: THREE.Mesh;
  private readonly psReactorPulseReceiverMat: THREE.MeshStandardMaterial;
  private readonly psObsScreensGroup = new THREE.Group();
  private readonly psObsScreenMat: THREE.MeshStandardMaterial;
  private readonly psObsPulseReceiverMat: THREE.MeshStandardMaterial;
  private readonly psObsExitDoorMesh: THREE.Mesh;
  private readonly psOriginFeederBeam: THREE.Mesh;

  // Level 6: The Living Archive dynamic props, doors & independent restoration layers
  private readonly laEntranceDoorMesh: THREE.Mesh;
  private readonly laSecurityLightMat: THREE.MeshStandardMaterial;
  private readonly laSecurityPulseMat: THREE.MeshStandardMaterial;
  private readonly laVaultDoorMesh: THREE.Mesh;
  private readonly laStorageLightMat: THREE.MeshStandardMaterial;
  private readonly laStoragePulseMat: THREE.MeshStandardMaterial;
  private readonly laStorageConduitsGroup = new THREE.Group();
  private readonly laVaultExitDoorMesh: THREE.Mesh;
  private readonly laScannerCradleMat: THREE.MeshStandardMaterial;
  private readonly laMemoryGhostGroup = new THREE.Group();
  private readonly laMemoryHologramGroup = new THREE.Group();
  private readonly laMemoryLightMat: THREE.MeshStandardMaterial;
  private readonly laMemoryExitDoorMesh: THREE.Mesh;
  private readonly laExperimentGhostGroup = new THREE.Group();
  private readonly laExperimentRotorGroup = new THREE.Group();
  private readonly laExperimentLightMat: THREE.MeshStandardMaterial;
  private readonly laExperimentPulseMat: THREE.MeshStandardMaterial;
  private readonly laExperimentExitDoorMesh: THREE.Mesh;
  private readonly laCoreOrb: THREE.Mesh;
  private readonly laCoreRing1: THREE.Mesh;
  private readonly laCoreRing2: THREE.Mesh;
  private readonly laCoreLightMat: THREE.MeshStandardMaterial;
  private readonly laCorePulseMat: THREE.MeshStandardMaterial;
  private readonly laRecordingGhostGroup = new THREE.Group();
  private readonly laCoreReturnDoorMesh: THREE.Mesh;
  private readonly laOriginBridgeBeam: THREE.Mesh;

  // Dynamic colliders toggled by timeline / puzzles
  private readonly level1ExitCollider: BoxCollider;
  private readonly railBridgeCollider: BoxCollider;
  private readonly substationGateCollider: BoxCollider;
  private readonly cageCollider: BoxCollider;
  private readonly shuttleCollider: BoxCollider;
  private readonly fsDescentGateCollider: BoxCollider;
  private readonly fsPassageDoorCollider: BoxCollider;
  private readonly fsBridgeCollider: BoxCollider;
  private readonly fsChasmSafetyCollider: BoxCollider;
  private readonly fsPowerDoorCollider: BoxCollider;
  private readonly fsRelay2CageCollider: BoxCollider;
  private readonly fsTerminalDoorCollider: BoxCollider;
  private readonly fsAscentExitDoorCollider: BoxCollider;
  private readonly psApproachDoorCollider: BoxCollider;
  private readonly psTurbineExitDoorCollider: BoxCollider;
  private readonly psNetworkExitDoorCollider: BoxCollider;
  private readonly psReactorExitDoorCollider: BoxCollider;
  private readonly psObsExitDoorCollider: BoxCollider;
  private readonly laEntranceDoorCollider: BoxCollider;
  private readonly laVaultDoorCollider: BoxCollider;
  private readonly laVaultExitDoorCollider: BoxCollider;
  private readonly laMemoryExitDoorCollider: BoxCollider;
  private readonly laExperimentExitDoorCollider: BoxCollider;
  private readonly laCoreReturnDoorCollider: BoxCollider;

  // Origin door references found from scene world group
  private doorLeft: THREE.Object3D | null = null;
  private doorRight: THREE.Object3D | null = null;
  private originSpireCore: THREE.Object3D | null = null;
  private doorOpenProgress = 0;

  // Cached objective & ending visual state
  private timeState: TimeState = 'present';
  private progress: QuestProgress;
  private visualEndingState: EndingChoice | null = null;
  private touchUi = false;
  private readonly beaconTargetPos = new THREE.Vector3();
  private beaconRefreshTimer = 0;
  private hasBeaconTarget = false;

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
        const magneticAbilityWasLocked = !this.progress.magneticArmUnlocked;
        this.progress.magneticArmUnlocked = true;
        this.progress.awakeningBridgeActivated = true;
        if (magneticAbilityWasLocked) this.callbacks.onUnlockAbility('magnetic');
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
        this.syncWorldToProgress();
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
    this.shuttleCollider = {
      id: 'operational-freight-shuttle',
      minX: this.shuttleGroup.position.x - 2.3,
      maxX: this.shuttleGroup.position.x + 2.3,
      minY: this.shuttleGroup.position.y + 0.12,
      maxY: this.shuttleGroup.position.y + 1.4,
      minZ: -3.1,
      maxZ: -0.9,
      enabled: false,
    };
    this.collisions.addBox(this.shuttleCollider);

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
        this.syncWorldToProgress();
      },
    });

    // Rebuild the turbine's visible rotor when the past coolant event is changed.
    this.presentTurbineSpinner.position.set(-22.6, pBaseY + 1.42, -17.3);
    const spinRing = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.9, 0.06, 8, 24)),
      mats.steelBrushed
    );
    spinRing.rotation.y = Math.PI / 2;
    const rotorHub = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.24, 0.24, 0.48, 16)),
      activeCyanMat
    );
    rotorHub.rotation.z = Math.PI / 2;
    this.presentTurbineSpinner.add(spinRing, rotorHub);
    const rotorBladeGeo = track(new THREE.BoxGeometry(0.16, 0.68, 0.12));
    for (let i = 0; i < 4; i++) {
      const blade = new THREE.Mesh(rotorBladeGeo, mats.industrialTeal);
      blade.position.y = 0.48;
      blade.rotation.x = (i * Math.PI) / 2;
      blade.castShadow = true;
      this.presentTurbineSpinner.add(blade);
    }
    this.presentDynamicGroup.add(this.presentTurbineSpinner);

    // High-energy conduit beam from Substation Socket #2 (-20.4, -17.5) -> Origin Gate (0, -54.2)
    const beamStart = new THREE.Vector3(-20.4, pBaseY + 1.1, -17.5);
    const beamEnd = new THREE.Vector3(0, groundHeightAt(0, -52) + 4.8, -54.2);
    const beamDist = beamStart.distanceTo(beamEnd);
    const beamSegGeo = track(new THREE.CylinderGeometry(0.14, 0.14, beamDist, 10));
    this.conduitBeamLine = new THREE.Mesh(beamSegGeo, activeCyanMat);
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
      const orb = new THREE.Mesh(pylonBeaconGeo, activeCyanMat);
      orb.position.set(px, py, pz);
      this.trunkPylonLampsGroup.add(orb);
    });
    this.presentDynamicGroup.add(this.trunkPylonLampsGroup);

    // =========================================================================
    // 6B. LEVEL 4: THE FORGOTTEN SECTOR — DOORS, MAGNET PUZZLES & RESTORATION
    // =========================================================================
    const FS_FLOOR_Y = -3.6;

    // Substation Socket II -> Descent Bulkhead feeder line (lights up when Level 3 completes)
    const fsFeedStart = new THREE.Vector3(-20.4, pBaseY + 0.9, -17.5);
    const fsFeedEnd = new THREE.Vector3(-24.0, 2.2, -27.5);
    const fsFeedGeo = track(
      new THREE.CylinderGeometry(0.11, 0.11, fsFeedStart.distanceTo(fsFeedEnd), 8)
    );
    this.fsSubstationFeederBeam = new THREE.Mesh(fsFeedGeo, activeCyanMat);
    this.fsSubstationFeederBeam.position.copy(fsFeedStart).add(fsFeedEnd).multiplyScalar(0.5);
    _tmpDir.copy(fsFeedEnd).sub(fsFeedStart).normalize();
    this.fsSubstationFeederBeam.quaternion.setFromUnitVectors(_up, _tmpDir);
    this.root.add(this.fsSubstationFeederBeam);

    // Descent Entry Energy Seal (x = -24.0, z = -27.5) — unlocks when core2Placed
    this.fsDescentBarrier.position.set(-24.0, 0.15 + 1.6, -27.5);
    const descentLaser = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.18, 3.2, 4.2)),
      barrierAmberMat
    );
    this.fsDescentBarrier.add(descentLaser);
    this.root.add(this.fsDescentBarrier);
    this.fsDescentGateCollider = {
      id: 'fs-descent-gate',
      minX: -24.45,
      maxX: -23.55,
      minY: -0.4,
      maxY: 3.6,
      minZ: -29.7,
      maxZ: -25.3,
      enabled: true,
    };
    this.collisions.addBox(this.fsDescentGateCollider);

    // Puzzle 1: Corridor Blast Door at (-37.2, -27.5) + Magnetized Scrap Girders
    this.fsPassageDoorMesh = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.42, 3.8, 4.3)),
      mats.steelDark
    );
    this.fsPassageDoorMesh.position.set(-37.2, FS_FLOOR_Y + 1.9, -27.5);
    this.fsPassageDoorMesh.castShadow = true;
    const passageTrim = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.48, 0.25, 3.8)),
      mats.industrialYellow
    );
    passageTrim.position.y = -0.3;
    this.fsPassageDoorMesh.add(passageTrim);
    this.root.add(this.fsPassageDoorMesh);

    this.fsPassageDoorCollider = {
      id: 'fs-passage-door',
      minX: -37.65,
      maxX: -36.75,
      minY: FS_FLOOR_Y - 0.2,
      maxY: FS_FLOOR_Y + 4.2,
      minZ: -29.7,
      maxZ: -25.3,
      enabled: true,
    };
    this.collisions.addBox(this.fsPassageDoorCollider);

    const addMagneticDebris = (id: string, label: string, x: number, z: number, rotY: number) => {
      const y = FS_FLOOR_Y;
      const group = new THREE.Group();
      group.position.set(x, y, z);
      group.rotation.y = rotY;
      const beam = new THREE.Mesh(
        track(new THREE.BoxGeometry(1.55, 0.72, 0.78)),
        mats.steelRusted
      );
      beam.position.y = 0.36;
      beam.castShadow = true;
      beam.receiveShadow = true;
      const strap = new THREE.Mesh(
        track(new THREE.BoxGeometry(1.62, 0.14, 0.84)),
        activeCyanMat
      );
      strap.position.y = 0.56;
      group.add(beam, strap);
      this.root.add(group);

      const half = 0.78;
      const collider: BoxCollider = {
        id: `mag-${id}`,
        minX: x - half,
        maxX: x + half,
        minY: y - 0.2,
        maxY: y + 0.9,
        minZ: z - half,
        maxZ: z + half,
        enabled: true,
      };
      this.collisions.addBox(collider);
      this.magneticObjects.push({
        id,
        label,
        kind: 'debris',
        mesh: group,
        collider,
        homePos: new THREE.Vector3(x, y, z),
        halfSize: half,
      });
    };

    addMagneticDebris('fs-debris-1', 'Collapsed Steel Girder A', -36.0, -26.75, 0.22);
    addMagneticDebris('fs-debris-2', 'Collapsed Steel Girder B', -36.0, -28.25, -0.18);

    // Targeted Restoration #1: Maintenance Corridor Ceiling & Wall Light Strips
    this.fsCorridorLightMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x3b4852,
        emissive: 0x22d3ee,
        emissiveIntensity: 0.08,
        roughness: 0.35,
      })
    );
    const corrStripGeo = track(new THREE.BoxGeometry(16.2, 0.12, 0.24));
    for (const side of [-1, 1]) {
      const strip = new THREE.Mesh(corrStripGeo, this.fsCorridorLightMat);
      strip.position.set(-46.5, FS_FLOOR_Y + 3.4, -27.5 + side * 2.9);
      this.fsCorridorLightsGroup.add(strip);
    }
    this.root.add(this.fsCorridorLightsGroup);

    // Maintenance Corridor Narrative Console (-45.5, FS_FLOOR_Y, -25.1)
    const fsLogTerm = createFloorTerminal(-45.5, FS_FLOOR_Y, -25.1, mats, track, activeCyanMat);
    fsLogTerm.rotation.y = Math.PI;
    this.root.add(fsLogTerm);
    this.collisions.addCylinder({
      id: 'fs-log-col',
      x: -45.5,
      z: -25.1,
      radius: 0.55,
      minY: FS_FLOOR_Y,
      maxY: FS_FLOOR_Y + 1.8,
    });
    this.interactables.push({
      id: 'fs-corridor-log',
      label: 'Read Forgotten Sector Log',
      title: 'Sub-Grid Maintenance Log · Sector 04',
      description: 'Why the underground transfer grid was sealed below Substation 02.',
      position: new THREE.Vector3(-45.5, FS_FLOOR_Y + 1.1, -25.1),
      radius: 2.8,
      activated: false,
      onActivate: () => {
        this.progress.readForgottenSectorLog = true;
        this.callbacks.onStoryEvent(
          'Sub-Grid Log · Sector 04',
          '"Central AI severed the underground transfer trunk when human technicians refused to scrap aging drive presses. Reconnect the Machine Hall and Power Transfer bus to reauthorize The Origin."'
        );
      },
    });

    // Helper for Forgotten Sector sockets
    const addSectorSocket = (id: string, label: string, x: number, y: number, z: number) => {
      const sockGroup = new THREE.Group();
      sockGroup.position.set(x, y, z);
      const pad = new THREE.Mesh(track(new THREE.CylinderGeometry(0.88, 1.0, 0.14, 16)), mats.concreteDark);
      pad.position.y = 0.05;
      const ringMat = trackMat(mats.amberBeacon.clone());
      const ring = new THREE.Mesh(track(new THREE.TorusGeometry(0.72, 0.085, 8, 24)), ringMat);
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
      return ringMat;
    };

    // Puzzle 2: Reposition the Platform across The Machine Hall Chasm
    const platformHome = new THREE.Vector3(-59.5, FS_FLOOR_Y, -24.2);
    const platformMeshGroup = new THREE.Group();
    platformMeshGroup.position.copy(platformHome);
    const platBase = new THREE.Mesh(
      track(new THREE.BoxGeometry(1.75, 0.42, 1.75)),
      mats.industrialTeal
    );
    platBase.position.y = 0.25;
    platBase.castShadow = true;
    platBase.receiveShadow = true;
    const platRim = new THREE.Mesh(
      track(new THREE.BoxGeometry(1.88, 0.14, 1.88)),
      activeCyanMat
    );
    platRim.position.y = 0.46;
    platformMeshGroup.add(platBase, platRim);
    this.root.add(platformMeshGroup);

    const platCollider: BoxCollider = {
      id: 'mag-fs-bridge-platform',
      minX: platformHome.x - 0.9,
      maxX: platformHome.x + 0.9,
      minY: FS_FLOOR_Y - 0.2,
      maxY: FS_FLOOR_Y + 0.55,
      minZ: platformHome.z - 0.9,
      maxZ: platformHome.z + 0.9,
      enabled: true,
    };
    this.collisions.addBox(platCollider);
    this.magneticObjects.push({
      id: 'fs-bridge-platform',
      label: 'Magnetized Span Platform',
      kind: 'platform',
      mesh: platformMeshGroup,
      collider: platCollider,
      homePos: platformHome.clone(),
      halfSize: 0.9,
    });

    addSectorSocket('socket-fs-platform', 'Chasm Bridge Anchor Socket', -61.5, FS_FLOOR_Y, -31.0);

    // Subtle chasm safety barrier across bridge opening until the span deck is placed
    this.fsChasmSafetyBarrier.position.set(-62.35, FS_FLOOR_Y + 0.65, -31.0);
    const chasmRailMesh = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.14, 1.3, 4.3)),
      barrierAmberMat
    );
    this.fsChasmSafetyBarrier.add(chasmRailMesh);
    this.root.add(this.fsChasmSafetyBarrier);
    this.fsChasmSafetyCollider = {
      id: 'fs-chasm-safety-barrier',
      minX: -62.55,
      maxX: -62.15,
      minY: FS_FLOOR_Y - 0.2,
      maxY: FS_FLOOR_Y + 2.2,
      minZ: -33.2,
      maxZ: -28.8,
      enabled: true,
    };
    this.collisions.addBox(this.fsChasmSafetyCollider);

    // Deployed walkable gantry bridge spanning (-67.6..-62.2, z = -33.0..-29.0) once positioned
    this.fsDeployedBridgeGroup.position.set(-64.9, FS_FLOOR_Y, -31.0);
    const spanDeck = new THREE.Mesh(
      track(new THREE.BoxGeometry(5.5, 0.34, 4.0)),
      mats.industrialTeal
    );
    spanDeck.position.y = -0.15;
    spanDeck.receiveShadow = true;
    this.fsDeployedBridgeGroup.add(spanDeck);
    for (const sz of [-1.85, 1.85]) {
      const rail = new THREE.Mesh(track(new THREE.BoxGeometry(5.4, 0.12, 0.16)), activeCyanMat);
      rail.position.set(0, 0.12, sz);
      this.fsDeployedBridgeGroup.add(rail);
    }
    this.fsDeployedBridgeGroup.visible = false;
    this.root.add(this.fsDeployedBridgeGroup);

    this.fsBridgeCollider = {
      id: 'fs-chasm-bridge',
      minX: -67.7,
      maxX: -62.1,
      minY: FS_FLOOR_Y - 0.6,
      maxY: FS_FLOOR_Y + 0.04,
      minZ: -33.0,
      maxZ: -29.0,
      walkable: true,
      enabled: false,
    };
    this.collisions.addBox(this.fsBridgeCollider);

    // Puzzle 3: Restore the Machine — Coupling + Spinning Rotor + Machine Hall Lights + Power Door
    const couplingHome = new THREE.Vector3(-69.5, FS_FLOOR_Y, -23.5);
    const couplingGroup = new THREE.Group();
    couplingGroup.position.copy(couplingHome);
    const cDrum = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.48, 0.48, 0.72, 16)),
      mats.copperCoil
    );
    cDrum.rotation.z = Math.PI / 2;
    cDrum.position.y = 0.52;
    cDrum.castShadow = true;
    const cRing = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.52, 0.08, 8, 18)),
      activeCyanMat
    );
    cRing.rotation.y = Math.PI / 2;
    cRing.position.y = 0.52;
    couplingGroup.add(cDrum, cRing);
    this.root.add(couplingGroup);

    const couplingCollider: BoxCollider = {
      id: 'mag-fs-machine-coupling',
      minX: couplingHome.x - 0.55,
      maxX: couplingHome.x + 0.55,
      minY: FS_FLOOR_Y - 0.2,
      maxY: FS_FLOOR_Y + 1.0,
      minZ: couplingHome.z - 0.55,
      maxZ: couplingHome.z + 0.55,
      enabled: true,
    };
    this.collisions.addBox(couplingCollider);
    this.magneticObjects.push({
      id: 'fs-machine-coupling',
      label: 'Magnetic Rotor Coupling',
      kind: 'coupling',
      mesh: couplingGroup,
      collider: couplingCollider,
      homePos: couplingHome.clone(),
      halfSize: 0.55,
    });

    addSectorSocket('socket-fs-machine', 'Drive Press Rotor Socket', -70.2, FS_FLOOR_Y, -28.0);

    // Animated Drive Press Rotor inside Machine Hall (spins when fsMachineRestored)
    this.fsMachineRotor.position.set(-72.4, FS_FLOOR_Y + 2.25, -28.0);
    const flywheel = new THREE.Mesh(
      track(new THREE.TorusGeometry(1.0, 0.16, 10, 24)),
      activeCyanMat
    );
    flywheel.rotation.y = Math.PI / 2;
    const spokeGeo = track(new THREE.BoxGeometry(0.14, 1.9, 0.14));
    for (let i = 0; i < 3; i++) {
      const spoke = new THREE.Mesh(spokeGeo, mats.steelBrushed);
      spoke.rotation.x = (i * Math.PI) / 3;
      this.fsMachineRotor.add(spoke);
    }
    this.fsMachineRotor.add(flywheel);
    this.fsMachineRotor.visible = false;
    this.root.add(this.fsMachineRotor);

    // Machine Hall Flood Strips (Targeted Restoration #3)
    this.fsMachineHallLightMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x3b4852,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.08,
        roughness: 0.3,
      })
    );
    for (const gx of [-60.5, -69.5]) {
      const strip = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.28, 0.14, 16.0)),
        this.fsMachineHallLightMat
      );
      strip.position.set(gx, FS_FLOOR_Y + 6.95, -30.0);
      this.root.add(strip);
    }

    // Power Transfer Security Door (-70.5, FS_FLOOR_Y, -39.6)
    this.fsPowerDoorMesh = new THREE.Mesh(
      track(new THREE.BoxGeometry(5.6, 4.0, 0.45)),
      mats.steelDark
    );
    this.fsPowerDoorMesh.position.set(-70.5, FS_FLOOR_Y + 2.0, -39.6);
    this.fsPowerDoorMesh.castShadow = true;
    this.root.add(this.fsPowerDoorMesh);
    this.fsPowerDoorCollider = {
      id: 'fs-power-chamber-door',
      minX: -73.4,
      maxX: -67.6,
      minY: FS_FLOOR_Y - 0.2,
      maxY: FS_FLOOR_Y + 4.4,
      minZ: -40.05,
      maxZ: -39.15,
      enabled: true,
    };
    this.collisions.addBox(this.fsPowerDoorCollider);

    // Puzzle 4: Multi-step Power Transfer Chamber Shunt Coils
    const addRelayCoil = (id: string, label: string, x: number, z: number) => {
      const group = new THREE.Group();
      group.position.set(x, FS_FLOOR_Y, z);
      const base = new THREE.Mesh(track(new THREE.CylinderGeometry(0.45, 0.52, 0.22, 14)), mats.steelDark);
      base.position.y = 0.11;
      const coil = new THREE.Mesh(track(new THREE.CylinderGeometry(0.32, 0.32, 0.72, 14)), mats.copperCoil);
      coil.position.y = 0.56;
      coil.castShadow = true;
      const cap = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.24, 0)), activeCyanMat);
      cap.position.y = 1.05;
      group.add(base, coil, cap);
      this.root.add(group);

      const half = 0.55;
      const collider: BoxCollider = {
        id: `mag-${id}`,
        minX: x - half,
        maxX: x + half,
        minY: FS_FLOOR_Y - 0.2,
        maxY: FS_FLOOR_Y + 1.2,
        minZ: z - half,
        maxZ: z + half,
        enabled: true,
      };
      this.collisions.addBox(collider);
      this.magneticObjects.push({
        id,
        label,
        kind: 'relay',
        mesh: group,
        collider,
        homePos: new THREE.Vector3(x, FS_FLOOR_Y, z),
        halfSize: half,
      });
    };

    addRelayCoil('fs-relay-1', 'Primary Shunt Coil A', -69.0, -47.0);
    addRelayCoil('fs-relay-2', 'Harmonic Shunt Coil B', -57.0, -47.0);

    // Containment shield around Relay B until Relay A is seated (enforces multi-step order!)
    this.fsRelay2CageGroup.position.set(-57.0, FS_FLOOR_Y, -47.0);
    const r2CageShell = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.95, 1.02, 1.65, 8, 1, true)),
      barrierAmberMat
    );
    r2CageShell.position.y = 0.85;
    const r2CageCap = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.95, 0.95, 0.14, 8)),
      mats.steelDark
    );
    r2CageCap.position.y = 1.68;
    this.fsRelay2CageGroup.add(r2CageShell, r2CageCap);
    this.root.add(this.fsRelay2CageGroup);
    this.fsRelay2CageCollider = {
      id: 'fs-relay2-cage',
      minX: -58.0,
      maxX: -56.0,
      minY: FS_FLOOR_Y - 0.2,
      maxY: FS_FLOOR_Y + 2.0,
      minZ: -48.0,
      maxZ: -46.0,
      enabled: true,
    };
    this.collisions.addBox(this.fsRelay2CageCollider);

    addSectorSocket('socket-fs-relay-1', 'Bus Junction Socket A', -62.5, FS_FLOOR_Y, -43.0);
    addSectorSocket('socket-fs-relay-2', 'Network Transfer Socket B', -54.2, FS_FLOOR_Y, -43.0);

    // Targeted Restoration #4: Overhead Power Transfer Busbars (West Bus 1 + East Bus 2)
    const addBusLine = (group: THREE.Group, ax: number, az: number, bx: number, bz: number) => {
      const p1 = new THREE.Vector3(ax, FS_FLOOR_Y + 3.2, az);
      const p2 = new THREE.Vector3(bx, FS_FLOOR_Y + 3.2, bz);
      const seg = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.11, 0.11, p1.distanceTo(p2), 8)),
        activeCyanMat
      );
      seg.position.copy(p1).add(p2).multiplyScalar(0.5);
      _tmpDir.copy(p2).sub(p1).normalize();
      seg.quaternion.setFromUnitVectors(_up, _tmpDir);
      group.add(seg);
    };
    addBusLine(this.fsPowerBus1Group, -71.6, -45.0, -62.5, -43.0);
    addBusLine(this.fsPowerBus1Group, -62.5, -43.0, -57.0, -47.0);
    addBusLine(this.fsPowerBus2Group, -62.5, -43.0, -54.2, -43.0);
    addBusLine(this.fsPowerBus2Group, -54.2, -43.0, -49.5, -41.0);
    this.fsPowerBus1Group.visible = false;
    this.fsPowerBus2Group.visible = false;
    this.root.add(this.fsPowerBus1Group, this.fsPowerBus2Group);

    // Terminal Chamber Blast Door (-50.8, FS_FLOOR_Y, -41.0)
    this.fsTerminalDoorMesh = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.45, 4.0, 5.4)),
      mats.steelDark
    );
    this.fsTerminalDoorMesh.position.set(-50.8, FS_FLOOR_Y + 2.0, -41.0);
    this.fsTerminalDoorMesh.castShadow = true;
    this.root.add(this.fsTerminalDoorMesh);
    this.fsTerminalDoorCollider = {
      id: 'fs-terminal-door',
      minX: -51.25,
      maxX: -50.35,
      minY: FS_FLOOR_Y - 0.2,
      maxY: FS_FLOOR_Y + 4.4,
      minZ: -43.8,
      maxZ: -38.2,
      enabled: true,
    };
    this.collisions.addBox(this.fsTerminalDoorCollider);

    // Area 5: The Forgotten Terminal (-37.5, FS_FLOOR_Y + 0.6, -40.5)
    this.fsTerminalBeaconMat = trackMat(mats.amberBeacon.clone());
    const fTerm = createFloorTerminal(
      -37.5,
      FS_FLOOR_Y + 0.6,
      -40.5,
      mats,
      track,
      this.fsTerminalBeaconMat
    );
    fTerm.rotation.y = Math.PI * 0.5;
    this.root.add(fTerm);
    this.collisions.addCylinder({
      id: 'fs-terminal-col',
      x: -37.5,
      z: -40.5,
      radius: 0.6,
      minY: FS_FLOOR_Y,
      maxY: FS_FLOOR_Y + 2.4,
    });

    // Holographic Spire Crystal above Forgotten Terminal when activated
    const holoCrystal = new THREE.Mesh(
      track(new THREE.OctahedronGeometry(0.52, 1)),
      activeCyanMat
    );
    holoCrystal.position.set(-37.5, FS_FLOOR_Y + 2.75, -40.5);
    const holoRing = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.92, 0.06, 8, 24)),
      activeCyanMat
    );
    holoRing.position.set(-37.5, FS_FLOOR_Y + 2.75, -40.5);
    this.fsTerminalHoloGroup.add(holoCrystal, holoRing);
    this.fsTerminalHoloGroup.visible = false;
    this.root.add(this.fsTerminalHoloGroup);

    this.interactables.push({
      id: 'fs-forgotten-terminal',
      label: 'Activate Forgotten Research Terminal',
      title: 'Sector 04 · Forgotten Research Terminal',
      description:
        'Re-link the subterranean power bus with The Origin mainspire conduit network.',
      position: new THREE.Vector3(-37.5, FS_FLOOR_Y + 1.6, -40.5),
      radius: 3.4,
      activated: false,
      isAvailable: () => this.progress.fsPowerTransferred && !this.progress.fsTerminalActivated,
      onActivate: () => {
        this.progress.fsTerminalActivated = true;
        this.progress.forgottenSectorCompleted = true;
        this.progress.psApproachUnlocked = true;
        this.callbacks.onCheckpointReached('power_surge');
        this.callbacks.onPuzzleSolvedSound();
        this.callbacks.onElectricalSurgeSound?.();
        this.callbacks.onMilestoneCue('power_surge_open');
        this.callbacks.onStoryEvent(
          'Forgotten Sector Restored · Power Network Detected',
          'Sub-grid power redirects east toward the Central Power Generation Facility! Ascend the ramp to the surface and follow the illuminated trunk east into Level 5: Power Surge.'
        );
        this.syncWorldToProgress();
      },
    });

    // Surface Ascent Exit Door (-27.9, FS_FLOOR_Y, -40.5)
    this.fsAscentExitDoorMesh = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.45, 4.0, 4.4)),
      mats.steelDark
    );
    this.fsAscentExitDoorMesh.position.set(-27.9, FS_FLOOR_Y + 2.0, -40.5);
    this.root.add(this.fsAscentExitDoorMesh);
    this.fsAscentExitDoorCollider = {
      id: 'fs-ascent-exit-door',
      minX: -28.35,
      maxX: -27.45,
      minY: FS_FLOOR_Y - 0.2,
      maxY: FS_FLOOR_Y + 4.4,
      minZ: -42.7,
      maxZ: -38.3,
      enabled: true,
    };
    this.collisions.addBox(this.fsAscentExitDoorCollider);

    // =========================================================================
    // 7. LEVEL 5: POWER SURGE — 5 INTERCONNECTED AREAS, MAGNET + ENERGY PULSE
    // =========================================================================
    const PS_FLOOR_Y = 0.25;
    const PS_OBS_Y = 2.65;

    const addPsSocket = (id: string, label: string, x: number, y: number, z: number) => {
      const sockGroup = new THREE.Group();
      sockGroup.position.set(x, y, z);

      const base = new THREE.Mesh(track(new THREE.CylinderGeometry(1.0, 1.16, 0.22, 16)), mats.steelDark);
      base.position.y = 0.11;
      const ringMat = trackMat(mats.amberBeacon.clone());
      const ring = new THREE.Mesh(track(new THREE.TorusGeometry(0.84, 0.085, 8, 24)), ringMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.24;
      sockGroup.add(base, ring);
      this.root.add(sockGroup);

      this.magneticSockets.push({
        id,
        label,
        position: new THREE.Vector3(x, y + 0.05, z),
        ringMat,
        occupiedBy: null,
      });
    };

    const addPsConnectorModule = (
      id: string,
      label: string,
      kind: 'coupling' | 'relay',
      x: number,
      y: number,
      z: number,
      tintHex = 0x3b6e82
    ) => {
      const g = new THREE.Group();
      g.position.set(x, y, z);
      const chassisMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: tintHex,
          roughness: 0.38,
          metalness: 0.72,
        })
      );
      const base = new THREE.Mesh(track(new THREE.CylinderGeometry(0.46, 0.54, 0.24, 14)), mats.steelDark);
      base.position.y = 0.12;
      const core = new THREE.Mesh(track(new THREE.CylinderGeometry(0.32, 0.34, 0.76, 12)), chassisMat);
      core.position.y = 0.58;
      core.castShadow = true;
      const ring = new THREE.Mesh(track(new THREE.TorusGeometry(0.37, 0.055, 8, 16)), mats.copperCoil);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.65;
      const beacon = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.22, 0)), activeCyanMat);
      beacon.position.y = 1.1;
      g.add(base, core, ring, beacon);
      this.root.add(g);

      const half = 0.55;
      const collider: BoxCollider = {
        id: `mag-${id}`,
        minX: x - half,
        maxX: x + half,
        minY: y - 0.2,
        maxY: y + 1.25,
        minZ: z - half,
        maxZ: z + half,
        enabled: true,
      };
      this.collisions.addBox(collider);
      this.magneticObjects.push({
        id,
        label,
        kind,
        mesh: g,
        collider,
        homePos: new THREE.Vector3(x, y, z),
        halfSize: half,
      });
    };

    const addPsBusBeam = (
      targetGroup: THREE.Group,
      ax: number,
      ay: number,
      az: number,
      bx: number,
      by: number,
      bz: number,
      radius = 0.11
    ) => {
      const p1 = new THREE.Vector3(ax, ay, az);
      const p2 = new THREE.Vector3(bx, by, bz);
      const seg = new THREE.Mesh(
        track(new THREE.CylinderGeometry(radius, radius, p1.distanceTo(p2), 10)),
        activeCyanMat
      );
      seg.position.copy(p1).add(p2).multiplyScalar(0.5);
      _tmpDir.copy(p2).sub(p1).normalize();
      seg.quaternion.setFromUnitVectors(_up, _tmpDir);
      targetGroup.add(seg);
    };

    // High-energy feeder line from Level 4 Ascent Plaza (-16.5, -40.5) to Area A Entry Gate (14.5, -43.5)
    {
      const p1 = new THREE.Vector3(-16.5, 2.2, -40.5);
      const p2 = new THREE.Vector3(14.5, 3.6, -43.5);
      this.psLevel4FeederBeam = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.12, 0.12, p1.distanceTo(p2), 10)),
        activeCyanMat
      );
      this.psLevel4FeederBeam.position.copy(p1).add(p2).multiplyScalar(0.5);
      _tmpDir.copy(p2).sub(p1).normalize();
      this.psLevel4FeederBeam.quaternion.setFromUnitVectors(_up, _tmpDir);
      this.psLevel4FeederBeam.visible = false;
      this.root.add(this.psLevel4FeederBeam);
    }

    // Area A: Approach Gate Door (x = 14.5, z = -43.5, width 6.2m)
    this.psApproachDoorMat = trackMat(barrierAmberMat.clone());
    this.psApproachDoorMesh = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.45, 4.4, 6.4)),
      this.psApproachDoorMat
    );
    this.psApproachDoorMesh.position.set(14.5, PS_FLOOR_Y + 2.2, -43.5);
    this.root.add(this.psApproachDoorMesh);
    this.psApproachDoorCollider = {
      id: 'ps-approach-door',
      minX: 14.0,
      maxX: 15.0,
      minY: PS_FLOOR_Y - 0.2,
      maxY: PS_FLOOR_Y + 4.8,
      minZ: -46.8,
      maxZ: -40.2,
      enabled: true,
    };
    this.collisions.addBox(this.psApproachDoorCollider);

    // Area A Lore Terminal (25.0, PS_FLOOR_Y, -40.5)
    const psApproachTerm = createFloorTerminal(25.0, PS_FLOOR_Y, -40.5, mats, track, activeCyanMat);
    psApproachTerm.rotation.y = Math.PI;
    this.root.add(psApproachTerm);
    this.collisions.addCylinder({
      id: 'ps-approach-term-col',
      x: 25.0,
      z: -40.5,
      radius: 0.55,
      minY: PS_FLOOR_Y - 0.2,
      maxY: PS_FLOOR_Y + 1.8,
    });
    this.interactables.push({
      id: 'ps-approach-log',
      label: 'Read Facility Surge Report',
      title: 'Central Power Facility · Incident Log',
      description: 'Diagnostic report detailing the grid blackout.',
      position: new THREE.Vector3(25.0, PS_FLOOR_Y + 1.1, -40.5),
      radius: 3.1,
      activated: false,
      isAvailable: () => this.progress.psApproachUnlocked,
      onActivate: () => {
        this.progress.readPowerSurgeLog = true;
        this.callbacks.onStoryEvent(
          'Power Facility Diagnostic · Cascading Trip',
          '"Turbine mechanical linkages decoupled under surge load, isolating the Electrical Network and Reactor Stabilizer. Reconnect mechanical drives first, then re-phase the Reactor Core."'
        );
      },
    });

    // Area B: Turbine Hall Rotors, Lights & Puzzle 1
    this.psTurbineLightMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x3b4852,
        emissive: 0x22d3ee,
        emissiveIntensity: 0.08,
        roughness: 0.3,
      })
    );
    const turbLightGeo = track(new THREE.BoxGeometry(14.0, 0.16, 0.32));
    for (const lz of [-44.8, -41.2]) {
      const strip = new THREE.Mesh(turbLightGeo, this.psTurbineLightMat);
      strip.position.set(61.5, PS_FLOOR_Y + 4.9, lz);
      this.root.add(strip);
    }

    const bladeGeo = track(new THREE.BoxGeometry(0.14, 2.35, 0.38));
    const hubGeo = track(new THREE.CylinderGeometry(0.55, 0.55, 0.65, 14));
    hubGeo.rotateZ(Math.PI / 2);
    for (const [idx, tz] of [
      [0, -48.3],
      [1, -37.2],
    ] as const) {
      const rotor = idx === 0 ? this.psTurbineRotor1 : this.psTurbineRotor2;
      rotor.position.set(57.2, PS_FLOOR_Y + 2.05, tz);
      const hub = new THREE.Mesh(hubGeo, mats.steelBrushed);
      rotor.add(hub);
      for (let b = 0; b < 4; b++) {
        const blade = new THREE.Mesh(bladeGeo, mats.copperCoil);
        blade.rotation.x = (b / 4) * Math.PI;
        rotor.add(blade);
      }
      this.root.add(rotor);
    }

    addPsConnectorModule('ps-turbine-linkage', 'Magnetic Turbine Linkage', 'coupling', 56.5, PS_FLOOR_Y, -45.2, 0xb4783c);
    addPsSocket('socket-ps-turbine', 'Turbine Drive Socket', 61.5, PS_FLOOR_Y, -40.8);

    this.psTurbineExitDoorMesh = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.45, 4.4, 7.0)),
      mats.steelDark
    );
    this.psTurbineExitDoorMesh.position.set(72.0, PS_FLOOR_Y + 2.2, -43.0);
    this.root.add(this.psTurbineExitDoorMesh);
    this.psTurbineExitDoorCollider = {
      id: 'ps-turbine-exit-door',
      minX: 71.5,
      maxX: 72.5,
      minY: PS_FLOOR_Y - 0.2,
      maxY: PS_FLOOR_Y + 4.8,
      minZ: -46.8,
      maxZ: -39.2,
      enabled: true,
    };
    this.collisions.addBox(this.psTurbineExitDoorCollider);

    // Area C: Electrical Network Busbars, Connectors (Puzzle 2) & North Exit Door
    this.psNetworkLightMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x3b4852,
        emissive: 0x22d3ee,
        emissiveIntensity: 0.08,
        roughness: 0.3,
      })
    );
    const netLightGeo = track(new THREE.BoxGeometry(0.32, 0.18, 18.0));
    for (const lx of [76.2, 83.8]) {
      const strip = new THREE.Mesh(netLightGeo, this.psNetworkLightMat);
      strip.position.set(lx, PS_FLOOR_Y + 4.9, -39.0);
      this.root.add(strip);
    }

    addPsConnectorModule('ps-connector-a', 'Bus Shunt Connector A', 'relay', 75.0, PS_FLOOR_Y, -28.0);
    addPsConnectorModule('ps-connector-b', 'Bus Shunt Connector B', 'relay', 85.0, PS_FLOOR_Y, -29.5);
    addPsSocket('socket-ps-conn-a', 'Grid Junction Socket A', 78.0, PS_FLOOR_Y, -34.5);
    addPsSocket('socket-ps-conn-b', 'Grid Junction Socket B', 82.0, PS_FLOOR_Y, -42.5);

    addPsBusBeam(this.psNetworkBus1Group, 72.0, PS_FLOOR_Y + 3.4, -43.0, 78.0, PS_FLOOR_Y + 3.4, -34.5);
    addPsBusBeam(this.psNetworkBus1Group, 78.0, PS_FLOOR_Y + 3.4, -34.5, 82.0, PS_FLOOR_Y + 3.4, -42.5);
    addPsBusBeam(this.psNetworkBus2Group, 82.0, PS_FLOOR_Y + 3.4, -42.5, 79.0, PS_FLOOR_Y + 3.4, -52.0);
    this.psNetworkBus1Group.visible = false;
    this.psNetworkBus2Group.visible = false;
    this.root.add(this.psNetworkBus1Group, this.psNetworkBus2Group);

    this.psNetworkExitDoorMesh = new THREE.Mesh(
      track(new THREE.BoxGeometry(7.2, 4.4, 0.45)),
      mats.steelDark
    );
    this.psNetworkExitDoorMesh.position.set(79.0, PS_FLOOR_Y + 2.2, -52.0);
    this.root.add(this.psNetworkExitDoorMesh);
    this.psNetworkExitDoorCollider = {
      id: 'ps-network-exit-door',
      minX: 75.3,
      maxX: 82.7,
      minY: PS_FLOOR_Y - 0.2,
      maxY: PS_FLOOR_Y + 4.8,
      minZ: -52.5,
      maxZ: -51.5,
      enabled: true,
    };
    this.collisions.addBox(this.psNetworkExitDoorCollider);

    // Area D: Reactor Chamber Core Vessel, Containment Rings, Lights, Puzzle 3 & Energy Pulse Exit
    this.psReactorLightMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x3b4852,
        emissive: 0x22d3ee,
        emissiveIntensity: 0.15,
        roughness: 0.25,
      })
    );
    const rCorePedestal = new THREE.Mesh(
      track(new THREE.CylinderGeometry(1.6, 2.0, 1.35, 16)),
      mats.originMonolith
    );
    rCorePedestal.position.set(69.5, PS_FLOOR_Y + 0.68, -64.0);
    this.root.add(rCorePedestal);

    this.psReactorCoreOrb = new THREE.Mesh(
      track(new THREE.OctahedronGeometry(1.35, 1)),
      this.psReactorLightMat
    );
    this.psReactorCoreOrb.position.set(69.5, PS_FLOOR_Y + 3.1, -64.0);
    this.root.add(this.psReactorCoreOrb);

    this.psReactorRing1 = new THREE.Mesh(
      track(new THREE.TorusGeometry(2.35, 0.14, 10, 32)),
      mats.steelBrushed
    );
    this.psReactorRing1.position.set(69.5, PS_FLOOR_Y + 3.1, -64.0);
    this.psReactorRing2 = new THREE.Mesh(
      track(new THREE.TorusGeometry(3.0, 0.14, 10, 32)),
      this.psReactorLightMat
    );
    this.psReactorRing2.position.set(69.5, PS_FLOOR_Y + 3.1, -64.0);
    this.root.add(this.psReactorRing1, this.psReactorRing2);

    this.collisions.addCylinder({
      id: 'ps-reactor-core-col',
      x: 69.5,
      z: -64.0,
      radius: 2.25,
      minY: PS_FLOOR_Y - 0.2,
      maxY: PS_FLOOR_Y + 5.2,
    });

    addPsConnectorModule('ps-reactor-stabilizer', 'Reactor Stabilizer Actuator', 'coupling', 78.5, PS_FLOOR_Y, -60.0, 0x3d8ca1);
    addPsSocket('socket-ps-reactor', 'Reactor Containment Socket', 65.0, PS_FLOOR_Y, -60.8);

    // Reactor Exit Pulse Receiver Pedestal at (57.2, PS_FLOOR_Y, -61.5) + Bulkhead Door at (55.0, -64.0)
    this.psReactorPulseReceiverMat = trackMat(mats.amberBeacon.clone());
    const rPulsePed = createFloorTerminal(57.2, PS_FLOOR_Y, -61.5, mats, track, this.psReactorPulseReceiverMat);
    const rPulseDish = new THREE.Mesh(track(new THREE.TorusGeometry(0.42, 0.06, 8, 18)), this.psReactorPulseReceiverMat);
    rPulseDish.position.set(0, 1.75, 0);
    rPulsePed.add(rPulseDish);
    rPulsePed.rotation.y = Math.PI * 0.25;
    this.root.add(rPulsePed);
    this.collisions.addCylinder({
      id: 'ps-reactor-pulse-col',
      x: 57.2,
      z: -61.5,
      radius: 0.55,
      minY: PS_FLOOR_Y - 0.2,
      maxY: PS_FLOOR_Y + 2.0,
    });

    this.pulseTargets.push({
      id: 'pulse-reactor-exit',
      label: 'Reactor Exit Harmonic Relay',
      position: new THREE.Vector3(57.2, PS_FLOOR_Y + 1.2, -61.5),
      range: 6.2,
      isCompatible: () => this.progress.energyPulseUnlocked && this.progress.psReactorStabilized,
      isActivated: () => this.progress.psReactorDoorPulsed,
      onPulse: () => {
        this.progress.psReactorDoorPulsed = true;
        this.callbacks.onPuzzleSolvedSound();
        this.callbacks.onElectricalSurgeSound?.();
        this.callbacks.onStoryEvent(
          'Harmonic Seal Discharged',
          'Your Energy Pulse resonated with the chamber relay! Ascend the west ramp into Area E: The Control Observatory.'
        );
        this.syncWorldToProgress();
      },
      onIncompatibleHint: () => {
        this.callbacks.onStoryEvent(
          'Reactor Containment Unstable',
          'Restore the Reactor Stabilizer Actuator first so harmonic output can power the chamber door relay.'
        );
      },
    });

    this.psReactorExitDoorMesh = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.45, 4.4, 6.4)),
      mats.steelDark
    );
    this.psReactorExitDoorMesh.position.set(55.0, PS_FLOOR_Y + 2.2, -64.0);
    this.root.add(this.psReactorExitDoorMesh);
    this.psReactorExitDoorCollider = {
      id: 'ps-reactor-exit-door',
      minX: 54.5,
      maxX: 55.5,
      minY: PS_FLOOR_Y - 0.2,
      maxY: PS_FLOOR_Y + 4.8,
      minZ: -67.3,
      maxZ: -60.7,
      enabled: true,
    };
    this.collisions.addBox(this.psReactorExitDoorCollider);

    // Area E: The Control Observatory (x = 22.0..46.0, y = 2.65, z = -74.0..-58.0)
    // Central Command Desk + Holographic Monitors + Magnetic Breaker + Energy Pulse Receiver (Puzzle 4)
    this.psObsScreenMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x2a3942,
        emissive: 0x22d3ee,
        emissiveIntensity: 0.12,
        roughness: 0.2,
      })
    );
    this.psObsPulseReceiverMat = trackMat(mats.amberBeacon.clone());

    const obsConsole = createFloorTerminal(31.5, PS_OBS_Y, -64.0, mats, track, this.psObsPulseReceiverMat);
    obsConsole.rotation.y = Math.PI * 0.5;
    const obsRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.55, 0.065, 8, 22)), this.psObsPulseReceiverMat);
    obsRing.position.set(0, 1.85, 0);
    obsConsole.add(obsRing);
    this.root.add(obsConsole);
    this.collisions.addCylinder({
      id: 'ps-obs-console-col',
      x: 31.5,
      z: -64.0,
      radius: 0.68,
      minY: PS_OBS_Y - 0.2,
      maxY: PS_OBS_Y + 2.2,
    });

    // Wall monitor array along North Observatory wall
    const monitorFrameGeo = track(new THREE.BoxGeometry(3.8, 1.9, 0.22));
    const monitorScreenGeo = track(new THREE.BoxGeometry(3.4, 1.55, 0.08));
    for (const mx of [28.0, 34.0, 40.0]) {
      const mFrame = new THREE.Mesh(monitorFrameGeo, mats.steelDark);
      mFrame.position.set(mx, PS_OBS_Y + 2.4, -73.7);
      const mScreen = new THREE.Mesh(monitorScreenGeo, this.psObsScreenMat);
      mScreen.position.set(mx, PS_OBS_Y + 2.4, -73.55);
      this.psObsScreensGroup.add(mFrame, mScreen);
    }
    const obsHoloOrb = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.6, 1)), this.psObsScreenMat);
    obsHoloOrb.position.set(31.5, PS_OBS_Y + 2.6, -64.0);
    this.psObsScreensGroup.add(obsHoloOrb);
    this.root.add(this.psObsScreensGroup);

    addPsConnectorModule('ps-obs-breaker', 'Observatory Breaker Module', 'relay', 40.5, PS_OBS_Y, -60.5, 0xc77d2f);
    addPsSocket('socket-ps-obs-breaker', 'Observatory Breaker Socket', 35.2, PS_OBS_Y, -64.0);

    this.pulseTargets.push({
      id: 'pulse-observatory-core',
      label: 'Observatory Central Control Core',
      position: new THREE.Vector3(31.5, PS_OBS_Y + 1.2, -64.0),
      range: 6.4,
      isCompatible: () => this.progress.energyPulseUnlocked && this.progress.psObservatoryMagnetPlaced,
      isActivated: () => this.progress.psObservatoryPowered,
      onPulse: () => {
        this.progress.psObservatoryPowered = true;
        this.progress.powerSurgeCompleted = true;
        this.progress.laEntranceUnlocked = true;
        this.callbacks.onCheckpointReached('living_archive');
        this.callbacks.onPuzzleSolvedSound();
        this.callbacks.onElectricalSurgeSound?.();
        this.callbacks.onMilestoneCue('ps_observatory_powered');
        this.callbacks.onStoryEvent(
          'Central Power Facility Online · Living Archive Unsealed!',
          'Observatory telemetry unseals a buried research wing beyond the north gateway! Proceed north from The Control Observatory into Level 6: The Living Archive.'
        );
        this.syncWorldToProgress();
      },
      onIncompatibleHint: () => {
        this.callbacks.onStoryEvent(
          'Observatory Circuit Incomplete',
          'Seat the metallic Observatory Breaker Module into the adjacent Breaker Socket using Magnetic Arm first, then emit an Energy Pulse.'
        );
      },
    });

    this.psObsExitDoorMesh = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.45, 4.4, 5.2)),
      mats.steelDark
    );
    this.psObsExitDoorMesh.position.set(22.0, PS_OBS_Y + 2.2, -64.0);
    this.root.add(this.psObsExitDoorMesh);
    this.psObsExitDoorCollider = {
      id: 'ps-obs-exit-door',
      minX: 21.5,
      maxX: 22.5,
      minY: PS_OBS_Y - 0.2,
      maxY: PS_OBS_Y + 4.8,
      minZ: -66.6,
      maxZ: -61.4,
      enabled: true,
    };
    this.collisions.addBox(this.psObsExitDoorCollider);

    // Colossal High-Voltage Conduit Beam linking Control Observatory West Spire -> Origin Access Gate (0, 5.5, -55)
    {
      const p1 = new THREE.Vector3(22.5, PS_OBS_Y + 5.6, -64.0);
      const p2 = new THREE.Vector3(0, 5.5, -55.0);
      this.psOriginFeederBeam = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.18, 0.18, p1.distanceTo(p2), 10)),
        activeCyanMat
      );
      this.psOriginFeederBeam.position.copy(p1).add(p2).multiplyScalar(0.5);
      _tmpDir.copy(p2).sub(p1).normalize();
      this.psOriginFeederBeam.quaternion.setFromUnitVectors(_up, _tmpDir);
      this.psOriginFeederBeam.visible = false;
      this.root.add(this.psOriginFeederBeam);
    }

    // =========================================================================
    // 8. LEVEL 6: THE LIVING ARCHIVE — TEMPORAL SCANNER + 5 CONNECTED CHAMBERS
    // =========================================================================
    const LA_Y = 2.65;

    const laHoloGhostMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x6ef3ff,
        emissive: 0x22d3ee,
        emissiveIntensity: 1.55,
        transparent: true,
        opacity: 0.34,
        roughness: 0.2,
        depthWrite: false,
      })
    );
    const laHoloWireMat = trackMat(
      new THREE.LineBasicMaterial({
        color: 0x9cf8ff,
        transparent: true,
        opacity: 0.85,
      })
    );
    const laGhostOutline = (geo: THREE.BufferGeometry): THREE.Group => {
      const wrap = new THREE.Group();
      const fill = new THREE.Mesh(geo, laHoloGhostMat);
      const edges = new THREE.LineSegments(track(new THREE.EdgesGeometry(geo)), laHoloWireMat);
      wrap.add(fill, edges);
      return wrap;
    };

    // Level 6 Entrance Door (Observatory -> Archive Entrance at x = 34.0, z = -74.45)
    this.laEntranceDoorMesh = new THREE.Mesh(
      track(new THREE.BoxGeometry(7.2, 4.4, 0.48)),
      barrierAmberMat
    );
    this.laEntranceDoorMesh.position.set(34.0, LA_Y + 2.2, -74.45);
    this.root.add(this.laEntranceDoorMesh);
    this.laEntranceDoorCollider = {
      id: 'la-entrance-door',
      minX: 30.3,
      maxX: 37.7,
      minY: LA_Y - 0.2,
      maxY: LA_Y + 4.8,
      minZ: -74.9,
      maxZ: -74.0,
      enabled: true,
    };
    this.collisions.addBox(this.laEntranceDoorCollider);

    // AREA A: ARCHIVE ENTRANCE — Lore Console, Security System Lights & Puzzle 1 (Energy Pulse)
    this.laSecurityLightMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x3b4852,
        emissive: 0x22d3ee,
        emissiveIntensity: 0.08,
        roughness: 0.3,
      })
    );
    this.laSecurityPulseMat = trackMat(mats.amberBeacon.clone());
    for (const ax of [28.0, 40.0]) {
      const bankStrip = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.24, 2.2, 8.6)),
        this.laSecurityLightMat
      );
      bankStrip.position.set(ax, LA_Y + 2.2, -82.0);
      this.root.add(bankStrip);
    }

    const laEntryLogTerm = createFloorTerminal(30.2, LA_Y, -79.5, mats, track, activeCyanMat);
    laEntryLogTerm.rotation.y = 0.65;
    this.root.add(laEntryLogTerm);
    this.collisions.addCylinder({
      id: 'la-entry-log-col',
      x: 30.2,
      z: -79.5,
      radius: 0.55,
      minY: LA_Y - 0.2,
      maxY: LA_Y + 2.0,
    });
    this.interactables.push({
      id: 'la-entrance-log',
      label: 'Read Archive Reception Manifest',
      title: 'The Living Archive · Facility Registry',
      description: 'Manifest detailing the research vault beneath the facility.',
      position: new THREE.Vector3(30.2, LA_Y + 1.1, -79.5),
      radius: 3.0,
      activated: false,
      isAvailable: () => this.progress.laEntranceUnlocked || this.progress.powerSurgeCompleted,
      onActivate: () => {
        this.progress.readArchiveLoreLog = true;
        this.callbacks.onStoryEvent(
          'Living Archive · Manifest 01',
          '"Sector 06 preserves pre-disaster records of The Origin and experimental temporal field trials. Security isolation remains engaged—discharge an Energy Pulse into the foyer relay to restore archive access."'
        );
      },
    });

    // Puzzle 1: Entrance Security Relay (36.8, LA_Y, -85.5)
    const laSecurityTerm = createFloorTerminal(36.8, LA_Y, -85.5, mats, track, this.laSecurityPulseMat);
    const laSecDish = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.45, 0.06, 8, 20)),
      this.laSecurityPulseMat
    );
    laSecDish.position.set(0, 1.8, 0);
    laSecurityTerm.add(laSecDish);
    laSecurityTerm.rotation.y = -Math.PI * 0.4;
    this.root.add(laSecurityTerm);
    this.collisions.addCylinder({
      id: 'la-sec-term-col',
      x: 36.8,
      z: -85.5,
      radius: 0.58,
      minY: LA_Y - 0.2,
      maxY: LA_Y + 2.1,
    });
    this.pulseTargets.push({
      id: 'pulse-la-security',
      label: 'Archive Security Authentication Relay',
      position: new THREE.Vector3(36.8, LA_Y + 1.2, -85.5),
      range: 6.2,
      isCompatible: () =>
        this.progress.energyPulseUnlocked &&
        (this.progress.laEntranceUnlocked || this.progress.powerSurgeCompleted),
      isActivated: () => this.progress.laSecurityRestored,
      onPulse: () => {
        this.progress.laSecurityRestored = true;
        this.callbacks.onPuzzleSolvedSound();
        this.callbacks.onElectricalSurgeSound?.();
        this.callbacks.onMilestoneCue('la_security_restored');
        this.callbacks.onStoryEvent(
          'Archive Access Restored',
          'Foyer authentication relays come back online! Proceed east into The Data Storage Vault.'
        );
        this.syncWorldToProgress();
      },
    });

    // Vault Entrance Door (x = 41.45, z = -86.0)
    this.laVaultDoorMesh = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.45, 4.4, 6.2)),
      mats.steelDark
    );
    this.laVaultDoorMesh.position.set(41.45, LA_Y + 2.2, -86.0);
    this.root.add(this.laVaultDoorMesh);
    this.laVaultDoorCollider = {
      id: 'la-vault-door',
      minX: 41.0,
      maxX: 41.9,
      minY: LA_Y - 0.2,
      maxY: LA_Y + 4.8,
      minZ: -89.2,
      maxZ: -82.8,
      enabled: true,
    };
    this.collisions.addBox(this.laVaultDoorCollider);

    // AREA B: DATA STORAGE VAULT — Server Network Lights, Magnetic Core + Pulse Terminal (Puzzle 2)
    this.laStorageLightMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x3b4852,
        emissive: 0x22d3ee,
        emissiveIntensity: 0.08,
        roughness: 0.28,
      })
    );
    this.laStoragePulseMat = trackMat(mats.amberBeacon.clone());
    for (const [rx, rz] of [
      [48.2, -97.5],
      [48.2, -92.5],
      [48.2, -80.8],
      [65.8, -97.5],
      [65.8, -90.0],
      [65.8, -82.5],
    ] as const) {
      const rackHolo = new THREE.Mesh(
        track(new THREE.BoxGeometry(1.56, 0.24, 2.56)),
        this.laStorageLightMat
      );
      rackHolo.position.set(rx, LA_Y + 1.85, rz);
      this.root.add(rackHolo);
    }

    addPsConnectorModule('la-storage-core', 'Cryo-Magnetic Storage Module', 'relay', 62.2, LA_Y, -82.0, 0x2f7d99);
    addPsSocket('socket-la-storage', 'Vault Data Bus Socket', 59.5, LA_Y, -93.8);
    addPsBusBeam(this.laStorageConduitsGroup, 59.5, LA_Y + 3.4, -93.8, 54.5, LA_Y + 3.4, -97.5);
    addPsBusBeam(this.laStorageConduitsGroup, 54.5, LA_Y + 3.4, -97.5, 60.0, LA_Y + 3.4, -102.0);
    this.laStorageConduitsGroup.visible = false;
    this.root.add(this.laStorageConduitsGroup);

    const laVaultTerm = createFloorTerminal(54.5, LA_Y, -97.5, mats, track, this.laStoragePulseMat);
    const laVaultRing = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.46, 0.06, 8, 20)),
      this.laStoragePulseMat
    );
    laVaultRing.position.set(0, 1.82, 0);
    laVaultTerm.add(laVaultRing);
    this.root.add(laVaultTerm);
    this.collisions.addCylinder({
      id: 'la-vault-term-col',
      x: 54.5,
      z: -97.5,
      radius: 0.58,
      minY: LA_Y - 0.2,
      maxY: LA_Y + 2.1,
    });
    this.pulseTargets.push({
      id: 'pulse-la-vault',
      label: 'Data Vault Master Terminal',
      position: new THREE.Vector3(54.5, LA_Y + 1.2, -97.5),
      range: 6.4,
      isCompatible: () => this.progress.energyPulseUnlocked && this.progress.laStorageMagnetPlaced,
      isActivated: () => this.progress.laStoragePowered,
      onPulse: () => {
        this.progress.laStoragePowered = true;
        this.callbacks.onPuzzleSolvedSound();
        this.callbacks.onElectricalSurgeSound?.();
        this.callbacks.onMilestoneCue('la_storage_powered');
        this.callbacks.onStoryEvent(
          'Data Storage Vault Energized',
          'Server banks illuminate across the vault! The north archway into The Memory Chamber is unsealed.'
        );
        this.syncWorldToProgress();
      },
      onIncompatibleHint: () => {
        this.callbacks.onStoryEvent(
          'Vault Storage Bus Offline',
          'Use your Magnetic Arm to seat the Cryo-Magnetic Storage Module into the Vault Data Bus Socket first, then discharge Energy Pulse.'
        );
      },
    });

    this.laVaultExitDoorMesh = new THREE.Mesh(
      track(new THREE.BoxGeometry(7.2, 4.4, 0.45)),
      mats.steelDark
    );
    this.laVaultExitDoorMesh.position.set(60.0, LA_Y + 2.2, -102.0);
    this.root.add(this.laVaultExitDoorMesh);
    this.laVaultExitDoorCollider = {
      id: 'la-vault-exit-door',
      minX: 56.3,
      maxX: 63.7,
      minY: LA_Y - 0.2,
      maxY: LA_Y + 4.8,
      minZ: -102.5,
      maxZ: -101.5,
      enabled: true,
    };
    this.collisions.addBox(this.laVaultExitDoorCollider);

    // AREA C: THE MEMORY CHAMBER — Temporal Scanner Unlock + Puzzle 3 (Scan + Magnet Reconstruction)
    this.laScannerCradleMat = trackMat(activeCyanMat.clone());
    const scannerCradle = createFloorTerminal(60.2, LA_Y, -106.5, mats, track, this.laScannerCradleMat);
    const scannerOrb = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.32, 1)), this.laScannerCradleMat);
    scannerOrb.position.set(0, 1.85, 0);
    scannerCradle.add(scannerOrb);
    this.root.add(scannerCradle);
    this.collisions.addCylinder({
      id: 'la-scanner-cradle-col',
      x: 60.2,
      z: -106.5,
      radius: 0.62,
      minY: LA_Y - 0.2,
      maxY: LA_Y + 2.2,
    });
    this.interactables.push({
      id: 'la-unlock-temporal-scanner',
      label: 'Synchronize Temporal Scanner Module',
      title: 'Memory Chamber · Optic Temporal Scanner',
      description: 'Awaken optical reconstruction sensors capable of revealing echoes of undamaged machines.',
      position: new THREE.Vector3(60.2, LA_Y + 1.2, -106.5),
      radius: 3.2,
      activated: false,
      isAvailable: () => this.progress.laStoragePowered && !this.progress.temporalScannerUnlocked,
      onActivate: () => {
        this.progress.temporalScannerUnlocked = true;
        this.callbacks.onPuzzleSolvedSound();
        this.callbacks.onUnlockAbility('scanner');
        this.callbacks.onStoryEvent(
          'Temporal Scanner Acquired',
          this.touchUi
            ? 'Your optical sensor evolved into the Temporal Scanner! Tap Scan near damaged archive machinery to inspect historical configurations — it reveals what is missing so you can restore it manually.'
            : 'Your optical sensor evolved into the Temporal Scanner! Press [V] near damaged archive machinery to inspect historical configurations — it reveals what is missing so you can restore it manually.'
        );
        this.syncWorldToProgress();
      },
    });

    // Memory Matrix Dais at (68.0, LA_Y + 0.22, -114.0)
    const MEM_Y = LA_Y + 0.22;
    this.laMemoryLightMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x3b4852,
        emissive: 0x22d3ee,
        emissiveIntensity: 0.1,
        roughness: 0.25,
      })
    );
    for (const [px, pz] of [
      [56.5, -106.0],
      [79.5, -106.0],
      [56.5, -122.8],
      [79.5, -122.8],
    ] as const) {
      const strip = new THREE.Mesh(track(new THREE.BoxGeometry(1.54, 0.22, 1.54)), this.laMemoryLightMat);
      strip.position.set(px, LA_Y + 1.8, pz);
      this.root.add(strip);
    }

    addPsSocket('socket-la-memory', 'Memory Matrix Core Socket', 68.0, MEM_Y, -114.0);
    // Scattered Memory Prisms: Alpha (correct lattice) & Beta (decayed/corrupted shard)
    addPsConnectorModule('la-memory-node-alpha', 'Harmonic Prism ALPHA (Crisp Blue Lattice)', 'coupling', 78.2, LA_Y, -109.2, 0x2899b8);
    addPsConnectorModule('la-memory-node-beta', 'Fractured Resonator BETA (Decayed Amber)', 'coupling', 78.2, LA_Y, -119.5, 0x996528);

    // Ghost historical hologram revealed when Temporal Scanner inspects Memory Matrix
    this.laMemoryGhostGroup.position.set(68.0, MEM_Y + 0.2, -114.0);
    this.laMemoryGhostGroup.add(laGhostOutline(track(new THREE.CylinderGeometry(0.48, 0.54, 1.3, 6))));
    const memGhostTop = laGhostOutline(track(new THREE.OctahedronGeometry(0.65, 1)));
    memGhostTop.position.y = 2.05;
    const memGhostRing = laGhostOutline(track(new THREE.TorusGeometry(1.55, 0.08, 8, 24)));
    memGhostRing.position.y = 2.05;
    this.laMemoryGhostGroup.add(memGhostTop, memGhostRing);
    this.laMemoryGhostGroup.visible = false;
    this.root.add(this.laMemoryGhostGroup);

    // Restored holographic memory diorama once Alpha Prism is mounted
    this.laMemoryHologramGroup.position.set(68.0, MEM_Y + 2.25, -114.0);
    const memHoloCore = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.75, 1)), activeCyanMat);
    const memHoloHalo1 = new THREE.Mesh(track(new THREE.TorusGeometry(1.55, 0.075, 8, 28)), activeCyanMat);
    const memHoloHalo2 = new THREE.Mesh(track(new THREE.TorusGeometry(2.1, 0.055, 8, 28)), activeCyanMat);
    this.laMemoryHologramGroup.add(memHoloCore, memHoloHalo1, memHoloHalo2);
    this.laMemoryHologramGroup.visible = false;
    this.root.add(this.laMemoryHologramGroup);

    this.scanTargets.push({
      id: 'scan-la-memory',
      title: 'Memory Projection Matrix',
      era: 'Historical Layer · Pre-Disaster Cycle 14',
      position: new THREE.Vector3(68.0, MEM_Y + 1.0, -114.0),
      range: 7.5,
      ghostGroup: this.laMemoryGhostGroup,
      isAvailable: () => this.progress.temporalScannerUnlocked,
      isResolved: () => this.progress.laMemoryRestored,
      getInspection: () => ({
        id: 'scan-la-memory',
        title: 'Memory Projection Matrix',
        era: 'Archive Echo · Pre-Disaster Cycle 14',
        summary: 'Holographic projection lattice missing its primary crystalline coupler.',
        diagnosis: this.progress.laMemoryRestored
          ? 'Harmonic Prism ALPHA verified and online. Memory displays restored.'
          : 'Spectral trace identifies Harmonic Prism ALPHA (cool cyan hex-lattice) as the only compatible frequency key. BETA shard is destabilized.',
        nextAction: this.progress.laMemoryRestored
          ? 'Proceed west into Experimental Records.'
          : 'Locate Harmonic Prism ALPHA in the east alcoves and seat it manually with Magnet.',
        resolved: this.progress.laMemoryRestored,
      }),
      onScan: () => {
        const firstScan = !this.progress.laMemoryScanned;
        this.progress.laMemoryScanned = true;
        if (firstScan) {
          this.callbacks.onPuzzleSolvedSound();
        }
        this.syncWorldToProgress();
      },
    });

    this.laMemoryExitDoorMesh = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.45, 4.4, 7.2)),
      mats.steelDark
    );
    this.laMemoryExitDoorMesh.position.set(52.0, LA_Y + 2.2, -119.0);
    this.root.add(this.laMemoryExitDoorMesh);
    this.laMemoryExitDoorCollider = {
      id: 'la-memory-exit-door',
      minX: 51.5,
      maxX: 52.5,
      minY: LA_Y - 0.2,
      maxY: LA_Y + 4.8,
      minZ: -122.7,
      maxZ: -115.3,
      enabled: true,
    };
    this.collisions.addBox(this.laMemoryExitDoorCollider);

    // AREA D: EXPERIMENTAL RECORDS — Puzzle 4 (Temporal Scanner + Magnet + Energy Pulse)
    this.laExperimentLightMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x3b4852,
        emissive: 0x22d3ee,
        emissiveIntensity: 0.1,
        roughness: 0.28,
      })
    );
    this.laExperimentPulseMat = trackMat(mats.amberBeacon.clone());
    for (const rx of [26.5, 46.5]) {
      const labStrip = new THREE.Mesh(
        track(new THREE.BoxGeometry(1.56, 0.24, 2.56)),
        this.laExperimentLightMat
      );
      labStrip.position.set(rx, LA_Y + 1.85, -131.5);
      this.root.add(labStrip);
    }

    addPsConnectorModule('la-exp-stabilizer', 'Harmonic Containment Stabilizer', 'coupling', 45.2, LA_Y, -126.5, 0x388da8);
    addPsSocket('socket-la-exp', 'Experimental Rig Socket', 36.5, LA_Y, -122.0);

    // Ghost 3D schematic of the intact Temporal Containment Testbed
    this.laExperimentGhostGroup.position.set(36.5, LA_Y + 0.15, -122.0);
    const expGhostCol = laGhostOutline(track(new THREE.CylinderGeometry(0.55, 0.72, 1.5, 8)));
    expGhostCol.position.y = 0.75;
    const expGhostRing1 = laGhostOutline(track(new THREE.TorusGeometry(1.65, 0.08, 8, 24)));
    expGhostRing1.position.y = 2.15;
    const expGhostRing2 = laGhostOutline(track(new THREE.TorusGeometry(2.15, 0.06, 8, 24)));
    expGhostRing2.position.y = 2.15;
    expGhostRing2.rotation.x = Math.PI / 2;
    this.laExperimentGhostGroup.add(expGhostCol, expGhostRing1, expGhostRing2);
    this.laExperimentGhostGroup.visible = false;
    this.root.add(this.laExperimentGhostGroup);

    // Restored animated Experimental Research Rotor
    this.laExperimentRotorGroup.position.set(36.5, LA_Y + 2.25, -122.0);
    const expCoreOrb = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.68, 1)), activeCyanMat);
    const expRingA = new THREE.Mesh(track(new THREE.TorusGeometry(1.55, 0.09, 8, 28)), activeCyanMat);
    const expRingB = new THREE.Mesh(track(new THREE.TorusGeometry(2.05, 0.075, 8, 28)), this.laExperimentLightMat);
    this.laExperimentRotorGroup.add(expCoreOrb, expRingA, expRingB);
    this.laExperimentRotorGroup.visible = false;
    this.root.add(this.laExperimentRotorGroup);

    const laExpTerm = createFloorTerminal(31.8, LA_Y, -122.0, mats, track, this.laExperimentPulseMat);
    const laExpDish = new THREE.Mesh(track(new THREE.TorusGeometry(0.45, 0.06, 8, 20)), this.laExperimentPulseMat);
    laExpDish.position.set(0, 1.82, 0);
    laExpTerm.add(laExpDish);
    laExpTerm.rotation.y = Math.PI * 0.5;
    this.root.add(laExpTerm);
    this.collisions.addCylinder({
      id: 'la-exp-term-col',
      x: 31.8,
      z: -122.0,
      radius: 0.58,
      minY: LA_Y - 0.2,
      maxY: LA_Y + 2.1,
    });

    this.scanTargets.push({
      id: 'scan-la-experiment',
      title: 'Temporal Field Testbed Rig',
      era: 'Experiment Blueprint · Chrono-Lattice 04',
      position: new THREE.Vector3(36.5, LA_Y + 1.2, -122.0),
      range: 7.5,
      ghostGroup: this.laExperimentGhostGroup,
      isAvailable: () => this.progress.temporalScannerUnlocked,
      isResolved: () => this.progress.laExperimentRestored,
      getInspection: () => ({
        id: 'scan-la-experiment',
        title: 'Chrono-Lattice Testbed Blueprint',
        era: 'Experimental Log · Project Origin Precursor',
        summary: 'Damaged temporal containment rig requires two-stage physical & energy reconstruction.',
        diagnosis: this.progress.laExperimentRestored
          ? 'Containment rings synchronized and transmitting experiment telemetry.'
          : 'Ghost schematic reveals missing central Harmonic Containment Stabilizer AND discharged Resonance Capacitor beside the testbed.',
        nextAction: this.progress.laExperimentRestored
          ? 'Step south into The Archive Core.'
          : !this.progress.laExperimentMagnetPlaced
            ? '1) Seat Harmonic Stabilizer with Magnet. 2) Energize Capacitor with Energy Pulse.'
            : 'Emit an Energy Pulse beside the adjacent Resonance Capacitor to ignite containment.',
        resolved: this.progress.laExperimentRestored,
      }),
      onScan: () => {
        const firstScan = !this.progress.laExperimentScanned;
        this.progress.laExperimentScanned = true;
        if (firstScan) this.callbacks.onPuzzleSolvedSound();
        this.syncWorldToProgress();
      },
    });

    this.pulseTargets.push({
      id: 'pulse-la-experiment',
      label: 'Experimental Resonance Capacitor',
      position: new THREE.Vector3(31.8, LA_Y + 1.2, -122.0),
      range: 6.4,
      isCompatible: () =>
        this.progress.energyPulseUnlocked &&
        this.progress.laExperimentScanned &&
        this.progress.laExperimentMagnetPlaced,
      isActivated: () => this.progress.laExperimentRestored,
      onPulse: () => {
        this.progress.laExperimentRestored = true;
        this.callbacks.onCheckpointReached('archive_core');
        this.callbacks.onPuzzleSolvedSound();
        this.callbacks.onElectricalSurgeSound?.();
        this.callbacks.onMilestoneCue('la_experiment_restored');
        this.callbacks.onStoryEvent(
          'Experimental Research Equipment Restored · Checkpoint Saved',
          'Temporal containment rings lock into resonance! Proceed south into The Archive Core.'
        );
        this.syncWorldToProgress();
      },
      onIncompatibleHint: () => {
        this.callbacks.onStoryEvent(
          'Experimental Rig Uncalibrated',
          !this.progress.laExperimentScanned
            ? 'Use your Temporal Scanner first on the central testbed to reconstruct its missing hardware blueprint.'
            : 'Seat the Harmonic Containment Stabilizer into the Central Testbed Socket with Magnet first.'
        );
      },
    });

    this.laExperimentExitDoorMesh = new THREE.Mesh(
      track(new THREE.BoxGeometry(6.2, 4.4, 0.45)),
      mats.steelDark
    );
    this.laExperimentExitDoorMesh.position.set(30.5, LA_Y + 2.2, -110.0);
    this.root.add(this.laExperimentExitDoorMesh);
    this.laExperimentExitDoorCollider = {
      id: 'la-experiment-exit-door',
      minX: 27.3,
      maxX: 33.7,
      minY: LA_Y - 0.2,
      maxY: LA_Y + 4.8,
      minZ: -110.5,
      maxZ: -109.5,
      enabled: true,
    };
    this.collisions.addBox(this.laExperimentExitDoorCollider);

    // AREA E: THE ARCHIVE CORE — Puzzle 5 (Magnet + Pulse + Temporal Scan Historical Recording)
    const CORE_Y = LA_Y + 0.22;
    this.laCoreLightMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x3b4852,
        emissive: 0x22d3ee,
        emissiveIntensity: 0.14,
        roughness: 0.22,
      })
    );
    this.laCorePulseMat = trackMat(mats.amberBeacon.clone());

    const corePed = new THREE.Mesh(track(new THREE.CylinderGeometry(1.15, 1.4, 1.2, 16)), mats.originMonolith);
    corePed.position.set(30.5, CORE_Y + 0.6, -100.0);
    this.root.add(corePed);
    this.laCoreOrb = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.95, 1)), this.laCoreLightMat);
    this.laCoreOrb.position.set(30.5, CORE_Y + 2.6, -100.0);
    this.laCoreRing1 = new THREE.Mesh(track(new THREE.TorusGeometry(1.85, 0.1, 10, 28)), mats.steelBrushed);
    this.laCoreRing1.position.set(30.5, CORE_Y + 2.6, -100.0);
    this.laCoreRing2 = new THREE.Mesh(track(new THREE.TorusGeometry(2.4, 0.1, 10, 28)), this.laCoreLightMat);
    this.laCoreRing2.position.set(30.5, CORE_Y + 2.6, -100.0);
    this.root.add(this.laCoreOrb, this.laCoreRing1, this.laCoreRing2);
    this.collisions.addCylinder({
      id: 'la-core-pillar-col',
      x: 30.5,
      z: -100.0,
      radius: 1.5,
      minY: CORE_Y - 0.2,
      maxY: CORE_Y + 4.5,
    });

    addPsConnectorModule('la-core-coupler', 'Central Archive Bridge Coupler', 'relay', 24.5, LA_Y, -94.0, 0x3894b3);
    addPsSocket('socket-la-core', 'Archive Core Data Socket', 30.5, CORE_Y, -96.5);

    const laCoreTerm = createFloorTerminal(35.2, LA_Y, -100.0, mats, track, this.laCorePulseMat);
    const laCoreDish = new THREE.Mesh(track(new THREE.TorusGeometry(0.46, 0.06, 8, 20)), this.laCorePulseMat);
    laCoreDish.position.set(0, 1.85, 0);
    laCoreTerm.add(laCoreDish);
    laCoreTerm.rotation.y = -Math.PI * 0.5;
    this.root.add(laCoreTerm);
    this.collisions.addCylinder({
      id: 'la-core-term-col',
      x: 35.2,
      z: -100.0,
      radius: 0.58,
      minY: LA_Y - 0.2,
      maxY: LA_Y + 2.1,
    });

    this.pulseTargets.push({
      id: 'pulse-la-archive-core',
      label: 'Archive Core Activation Synchronizer',
      position: new THREE.Vector3(35.2, LA_Y + 1.2, -100.0),
      range: 6.4,
      isCompatible: () => this.progress.energyPulseUnlocked && this.progress.laCoreMagnetPlaced,
      isActivated: () => this.progress.laCorePowered,
      onPulse: () => {
        this.progress.laCorePowered = true;
        this.callbacks.onPuzzleSolvedSound();
        this.callbacks.onElectricalSurgeSound?.();
        this.callbacks.onMilestoneCue('la_core_restored');
        this.callbacks.onStoryEvent(
          'Main Archive Core Online!',
          this.touchUi
            ? 'Central Archive power is restored! Approach the Damaged Research Recording monument west of the Core and tap Scan to reconstruct the lost pre-disaster record.'
            : 'Central Archive power is restored! Approach the Damaged Research Recording monument west of the Core and press [V] to reconstruct the lost pre-disaster record.'
        );
        this.syncWorldToProgress();
      },
      onIncompatibleHint: () => {
        this.callbacks.onStoryEvent(
          'Archive Core Data Bus Disconnected',
          'Use your Magnetic Arm to seat the Central Archive Bridge Coupler into the Core Data Socket first, then discharge an Energy Pulse.'
        );
      },
    });

    // Damaged Research Recording Monument at (25.6, LA_Y, -101.2)
    const recMonument = createFloorTerminal(25.6, LA_Y, -101.2, mats, track, activeCyanMat);
    recMonument.rotation.y = Math.PI * 0.35;
    this.root.add(recMonument);
    this.collisions.addCylinder({
      id: 'la-rec-monument-col',
      x: 25.6,
      z: -101.2,
      radius: 0.58,
      minY: LA_Y - 0.2,
      maxY: LA_Y + 2.1,
    });

    this.laRecordingGhostGroup.position.set(25.6, LA_Y + 2.15, -101.2);
    const recPrism = laGhostOutline(track(new THREE.OctahedronGeometry(0.56, 1)));
    const recRingA = laGhostOutline(track(new THREE.TorusGeometry(0.95, 0.05, 8, 22)));
    const recRingB = laGhostOutline(track(new THREE.TorusGeometry(1.28, 0.04, 8, 22)));
    recRingB.rotation.x = Math.PI * 0.4;
    this.laRecordingGhostGroup.add(recPrism, recRingA, recRingB);
    this.laRecordingGhostGroup.visible = false;
    this.root.add(this.laRecordingGhostGroup);

    this.scanTargets.push({
      id: 'scan-la-recording',
      title: 'Damaged Research Recording 09-Delta',
      era: 'Encrypted Echo · Disaster T-Minus 00:04',
      position: new THREE.Vector3(25.6, LA_Y + 1.2, -101.2),
      range: 6.8,
      ghostGroup: this.laRecordingGhostGroup,
      isAvailable: () => this.progress.temporalScannerUnlocked && this.progress.laCorePowered,
      isResolved: () => this.progress.laRecordingReconstructed,
      getInspection: () => ({
        id: 'scan-la-recording',
        title: 'Reconstructed Recording · Protocol 09-Delta',
        era: 'Final Archival Log · Pre-Collapse',
        summary: 'Experimental temporal stabilization inside The Origin caused cascading reality fractures.',
        diagnosis:
          '"When Project CHRONO-LATTICE reached critical harmonic load, The Origin did not shut down — space-time fractured into unsynchronized layers. WARNING: Level 7 Resonance detected — FRACTURED REALITY."',
        nextAction: 'Archive restored and Origin Gate unlocked! Take the unsealed south return shutter back through the Observatory ramp down to Origin Plaza.',
        resolved: true,
      }),
      onScan: () => {
        if (!this.progress.laRecordingReconstructed) {
          this.progress.laRecordingReconstructed = true;
          this.progress.livingArchiveCompleted = true;
          this.progress.originGateOpened = true;
          this.callbacks.onCheckpointReached('origin_gate');
          this.callbacks.onPuzzleSolvedSound();
          this.callbacks.onElectricalSurgeSound?.();
          this.callbacks.onMilestoneCue('origin_gate_open');
          this.callbacks.onStoryEvent(
            'Archive Recording Reconstructed · Origin Gate Unlocked!',
            '"CHRONO-LATTICE overloads fractured time itself... echoes bleed across layers toward FRACTURED REALITY." Full harmonic energy surges from The Archive Core across the chasm into The Origin Gate! Exit south via the Return Bulkhead and descend onto Origin Plaza.'
          );
          this.syncWorldToProgress();
        }
      },
    });

    // Archive Core -> Area A Return Shutter (x = 30.5, z = -90.0)
    this.laCoreReturnDoorMesh = new THREE.Mesh(
      track(new THREE.BoxGeometry(5.2, 4.4, 0.45)),
      mats.steelDark
    );
    this.laCoreReturnDoorMesh.position.set(30.5, LA_Y + 2.2, -90.0);
    this.root.add(this.laCoreReturnDoorMesh);
    this.laCoreReturnDoorCollider = {
      id: 'la-core-return-door',
      minX: 27.8,
      maxX: 33.2,
      minY: LA_Y - 0.2,
      maxY: LA_Y + 4.8,
      minZ: -90.5,
      maxZ: -89.5,
      enabled: true,
    };
    this.collisions.addBox(this.laCoreReturnDoorCollider);

    // Panoramic Energy Conduit Beam from Archive Core Roof (30.5, 8.2, -100) -> Origin Gate (0, 5.5, -55)
    {
      const p1 = new THREE.Vector3(30.5, LA_Y + 5.6, -100.0);
      const p2 = new THREE.Vector3(0, 5.5, -55.0);
      this.laOriginBridgeBeam = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.18, 0.18, p1.distanceTo(p2), 10)),
        activeCyanMat
      );
      this.laOriginBridgeBeam.position.copy(p1).add(p2).multiplyScalar(0.5);
      _tmpDir.copy(p2).sub(p1).normalize();
      this.laOriginBridgeBeam.quaternion.setFromUnitVectors(_up, _tmpDir);
      this.laOriginBridgeBeam.visible = false;
      this.root.add(this.laOriginBridgeBeam);
    }

    // =========================================================================
    // 9. LEVEL 7: THE ORIGIN — CENTRAL AI CHAMBER TERMINAL, ARCHIVE CORE & ENDINGS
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
      'fs-bridge-platform': 'fs-platform-module',
      'fs-machine-coupling': 'fs-rotor-coupling',
      'fs-relay-1': 'fs-shunt-coil-1',
      'fs-relay-2': 'fs-shunt-coil-2',
      'ps-turbine-linkage': 'ps-turbine-linkage',
      'ps-connector-a': 'ps-connector-a',
      'ps-connector-b': 'ps-connector-b',
      'ps-reactor-stabilizer': 'ps-reactor-stabilizer',
      'ps-obs-breaker': 'ps-obs-breaker',
      'la-storage-core': 'la-storage-core',
      'la-memory-node-alpha': 'la-memory-node-alpha',
      'la-exp-stabilizer': 'la-exp-stabilizer',
      'la-core-coupler': 'la-core-coupler',
    };
    for (const object of this.magneticObjects) {
      const mapId = mapIds[object.id];
      if (mapId) positions[mapId] = { x: object.mesh.position.x, z: object.mesh.position.z };
    }
    return positions;
  }

  public canPickUpMagneticObject(obj: MagneticObjectEntry): boolean {
    if (obj.lockedToSocket) return false;
    if (obj.id === 'core-2' && !this.progress.pulledPastValve) return false;
    if (obj.id === 'fs-relay-2' && !this.progress.fsTransferStep1) return false;
    return true;
  }

  public triggerEnergyPulse(originPos: THREE.Vector3): boolean {
    if (!this.progress.energyPulseUnlocked) return false;
    let triggeredAny = false;
    let showedHint = false;
    for (const target of this.pulseTargets) {
      if (target.isActivated()) continue;
      const dist = originPos.distanceTo(target.position);
      if (dist > target.range) continue;
      if (target.isCompatible()) {
        target.onPulse();
        triggeredAny = true;
      } else if (!showedHint && target.onIncompatibleHint) {
        showedHint = true;
        target.onIncompatibleHint();
      }
    }
    return triggeredAny;
  }

  public triggerTemporalScan(originPos: THREE.Vector3): ScanInspectionHudState | null {
    if (!this.progress.temporalScannerUnlocked) return null;

    let closestTarget: TemporalScanTarget | null = null;
    let closestDist = Infinity;
    for (const target of this.scanTargets) {
      if (!target.isAvailable()) continue;
      const dist = originPos.distanceTo(target.position);
      if (dist <= target.range && dist < closestDist) {
        closestDist = dist;
        closestTarget = target;
      }
    }

    if (!closestTarget) return null;

    if (closestTarget.id === 'scan-la-recording' && !this.progress.laCorePowered) {
      return {
        id: 'scan-la-recording-offline',
        title: 'Damaged Research Recording 09-Delta',
        era: 'Signal Unreadable · Archive Core Offline',
        summary: 'Optical scanner detects encrypted memory fragments, but carrier power is missing.',
        diagnosis: 'Archive Core data bus is still unpowered; optical reconstruction cannot decode recording.',
        nextAction: 'Seat the Central Bridge Coupler with Magnet and emit an Energy Pulse at the Core Synchronizer first.',
        resolved: false,
      };
    }

    closestTarget.onScan();
    return closestTarget.getInspection();
  }

  public setState(timeState: TimeState, progress: QuestProgress) {
    this.timeState = timeState;
    this.progress = progress;
    this.syncWorldToProgress();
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
    this.doorOpenProgress = 0;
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

  public getMatchingSocketForObject(
    obj: MagneticObjectEntry,
    refPos: THREE.Vector3,
    overrideRadius?: number
  ): MagneticSocketEntry | null {
    const isSnapCandidate =
      obj.kind === 'core' ||
      obj.kind === 'platform' ||
      obj.kind === 'coupling' ||
      obj.kind === 'relay';
    if (!isSnapCandidate) return null;

    for (const sock of this.magneticSockets) {
      if (sock.occupiedBy) continue;
      if (sock.id === 'socket-1' && !this.progress.blockadeCleared) continue;

      if (obj.kind === 'core' && !sock.id.startsWith('socket-1') && !sock.id.startsWith('socket-2')) {
        continue;
      }
      if (obj.kind === 'platform' && sock.id !== 'socket-fs-platform') continue;
      if (obj.id === 'fs-machine-coupling' && sock.id !== 'socket-fs-machine') continue;
      if (obj.id === 'fs-relay-1' && sock.id !== 'socket-fs-relay-1') continue;
      if (obj.id === 'fs-relay-2' && sock.id !== 'socket-fs-relay-2') continue;
      if (obj.id === 'ps-turbine-linkage' && sock.id !== 'socket-ps-turbine') continue;
      if (obj.id === 'ps-connector-a' && sock.id !== 'socket-ps-conn-a') continue;
      if (obj.id === 'ps-connector-b' && sock.id !== 'socket-ps-conn-b') continue;
      if (obj.id === 'ps-reactor-stabilizer' && sock.id !== 'socket-ps-reactor') continue;
      if (obj.id === 'ps-obs-breaker' && sock.id !== 'socket-ps-obs-breaker') continue;
      if (obj.id === 'la-storage-core' && sock.id !== 'socket-la-storage') continue;
      if (obj.id === 'la-memory-node-alpha' && (sock.id !== 'socket-la-memory' || !this.progress.laMemoryScanned)) continue;
      if (obj.id === 'la-memory-node-beta') continue;
      if (obj.id === 'la-exp-stabilizer' && (sock.id !== 'socket-la-exp' || !this.progress.laExperimentScanned)) continue;
      if (obj.id === 'la-core-coupler' && sock.id !== 'socket-la-core') continue;

      const snapRadius = overrideRadius ?? (sock.id === 'socket-fs-platform' ? 3.2 : 2.8);
      const dx = refPos.x - sock.position.x;
      const dz = refPos.z - sock.position.z;
      const dy = Math.abs(refPos.y - sock.position.y);
      if (dx * dx + dz * dz <= snapRadius * snapRadius && dy <= 2.6) {
        return sock;
      }
    }
    return null;
  }

  public checkSocketSnap(
    obj: MagneticObjectEntry,
    playerPos?: THREE.Vector3
  ): MagneticSocketEntry | null {
    const sock =
      this.getMatchingSocketForObject(obj, obj.mesh.position) ??
      (playerPos ? this.getMatchingSocketForObject(obj, playerPos) : null);
    if (!sock) return null;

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
      this.progress.forgottenSectorUnlocked = true;
      this.callbacks.onCheckpointReached('forgotten_sector');
      this.callbacks.onPuzzleSolvedSound();
      this.callbacks.onElectricalSurgeSound?.();
      this.callbacks.onMilestoneCue('forgotten_sector_open');
      this.callbacks.onStoryEvent(
        'Substation Online · Forgotten Sector Unlocked',
        'Auxiliary power restores the Descent Bulkhead north-west of Substation 02! Enter Level 4: The Forgotten Sector to reconnect the subterranean grid before The Origin Gate can open.'
      );
    } else if (sock.id === 'socket-fs-platform') {
      this.progress.fsPlatformPositioned = true;
      obj.mesh.position.set(-64.9, -3.6, -31.0);
      obj.collider.enabled = false;
      this.callbacks.onPuzzleSolvedSound();
      this.callbacks.onMachineStartupSound?.();
      this.callbacks.onStoryEvent(
        'Chasm Bridge Repositioned',
        'The magnetic span deck locks onto the rails! Cross the bridge into the west bay of The Machine Hall.'
      );
    } else if (sock.id === 'socket-fs-machine') {
      this.progress.fsMachineRestored = true;
      this.callbacks.onPuzzleSolvedSound();
      this.callbacks.onMachineStartupSound?.();
      this.callbacks.onStoryEvent(
        'Machine Hall Drive Press Restored',
        'Flywheels roar back to life and industrial floodlights ignite! The south bulkhead into the Power Transfer Chamber is now open.'
      );
    } else if (sock.id === 'socket-fs-relay-1') {
      this.progress.fsTransferStep1 = true;
      this.callbacks.onPuzzleSolvedSound();
      this.callbacks.onElectricalSurgeSound?.();
      this.callbacks.onStoryEvent(
        'Primary Shunt Coil Connected (Step 1/2)',
        this.touchUi
          ? 'Primary busbars energized! The containment shield on Harmonic Shunt Coil B has dropped — tap Magnet to complete the network transfer.'
          : 'Primary busbars energized! The containment shield on Harmonic Shunt Coil B has dropped — use Magnet [F] to complete the network transfer.'
      );
    } else if (sock.id === 'socket-fs-relay-2') {
      this.progress.fsPowerTransferred = true;
      this.callbacks.onCheckpointReached('forgotten_terminal');
      this.callbacks.onPuzzleSolvedSound();
      this.callbacks.onElectricalSurgeSound?.();
      this.callbacks.onStoryEvent(
        'Power Network Reconnected · Checkpoint Saved',
        'High-voltage conduits surge across the chamber! The east door into The Forgotten Terminal is now unsealed.'
      );
    } else if (sock.id === 'socket-ps-turbine') {
      this.progress.psTurbineRestored = true;
      this.callbacks.onPuzzleSolvedSound();
      this.callbacks.onMachineStartupSound?.();
      this.callbacks.onMilestoneCue('ps_turbine_restored');
      this.callbacks.onStoryEvent(
        'Turbine Drive Restored',
        'Twin generators spin back up and Turbine Hall lighting floods online! Proceed east into The Electrical Network.'
      );
    } else if (sock.id === 'socket-ps-conn-a') {
      this.progress.psNetworkStep1 = true;
      this.callbacks.onPuzzleSolvedSound();
      this.callbacks.onElectricalSurgeSound?.();
      this.callbacks.onStoryEvent(
        'Electrical Bus A Coupled (Step 1/2)',
        'Primary high-voltage busbars ignite! Now carry Bus Shunt Connector B to Junction Socket B.'
      );
    } else if (sock.id === 'socket-ps-conn-b') {
      this.progress.psNetworkRestored = true;
      this.callbacks.onCheckpointReached('reactor_chamber');
      this.callbacks.onPuzzleSolvedSound();
      this.callbacks.onElectricalSurgeSound?.();
      this.callbacks.onMilestoneCue('ps_network_restored');
      this.callbacks.onStoryEvent(
        'Electrical Network Restored · Checkpoint Saved',
        'Grid conduits surge through the hall and unseal the north Reactor Chamber bulkhead!'
      );
    } else if (sock.id === 'socket-ps-reactor') {
      this.progress.psReactorStabilized = true;
      this.progress.energyPulseUnlocked = true;
      this.callbacks.onPuzzleSolvedSound();
      this.callbacks.onMachineStartupSound?.();
      this.callbacks.onElectricalSurgeSound?.();
      this.callbacks.onUnlockAbility('pulse');
      this.callbacks.onMilestoneCue('ps_reactor_stabilized');
      this.callbacks.onStoryEvent(
        'Central Reactor Stabilized · Energy Pulse Awakened',
        this.touchUi
          ? 'Reactor containment stabilized! Your core evolved a new Energy Pulse wave — stand near the Reactor Exit Relay and tap Pulse.'
          : 'Reactor containment stabilized! Your core evolved a new Energy Pulse wave — stand near the Reactor Exit Relay and press [Q].'
      );
    } else if (sock.id === 'socket-ps-obs-breaker') {
      this.progress.psObservatoryMagnetPlaced = true;
      this.callbacks.onPuzzleSolvedSound();
      this.callbacks.onElectricalSurgeSound?.();
      this.callbacks.onStoryEvent(
        'Observatory Breaker Seated',
        this.touchUi
          ? 'Control bus linked! Stand before the Central Control Core and tap Pulse to ignite the main power grid.'
          : 'Control bus linked! Stand before the Central Control Core and press [Q] to ignite the main power grid.'
      );
    } else if (sock.id === 'socket-la-storage') {
      this.progress.laStorageMagnetPlaced = true;
      this.callbacks.onPuzzleSolvedSound();
      this.callbacks.onElectricalSurgeSound?.();
      this.callbacks.onStoryEvent(
        'Storage Module Seated',
        this.touchUi
          ? 'Vault bus linked! Stand beside the Vault Master Terminal and tap Pulse to restore the Data Storage Network.'
          : 'Vault bus linked! Stand beside the Vault Master Terminal and press [Q] to restore the Data Storage Network.'
      );
    } else if (sock.id === 'socket-la-memory') {
      this.progress.laMemoryRestored = true;
      this.callbacks.onPuzzleSolvedSound();
      this.callbacks.onMachineStartupSound?.();
      this.callbacks.onMilestoneCue('la_memory_restored');
      this.callbacks.onStoryEvent(
        'Memory Reconstruction Complete',
        'Harmonic Prism ALPHA locks into resonance! Holographic memory displays awaken across the chamber and the west passage to Experimental Records opens.'
      );
    } else if (sock.id === 'socket-la-exp') {
      this.progress.laExperimentMagnetPlaced = true;
      this.callbacks.onPuzzleSolvedSound();
      this.callbacks.onElectricalSurgeSound?.();
      this.callbacks.onStoryEvent(
        'Harmonic Stabilizer Seated',
        this.touchUi
          ? 'Containment frame restored! Stand beside the Resonance Capacitor and tap Pulse to activate the experimental rig.'
          : 'Containment frame restored! Stand beside the Resonance Capacitor and press [Q] to activate the experimental rig.'
      );
    } else if (sock.id === 'socket-la-core') {
      this.progress.laCoreMagnetPlaced = true;
      this.callbacks.onPuzzleSolvedSound();
      this.callbacks.onElectricalSurgeSound?.();
      this.callbacks.onStoryEvent(
        'Archive Core Data Bridge Connected',
        this.touchUi
          ? 'Central data link established! Tap Pulse beside the Archive Core Synchronizer to power the main archive.'
          : 'Central data link established! Press [Q] beside the Archive Core Synchronizer to power the main archive.'
      );
    }
    this.syncWorldToProgress();
    return sock;
  }

  public updateBlockadeCheck() {
    if (!this.progress.blockadeCleared) {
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

    if (!this.progress.fsPassageCleared) {
      const d1 = this.magneticObjects.find((o) => o.id === 'fs-debris-1');
      const d2 = this.magneticObjects.find((o) => o.id === 'fs-debris-2');
      if (d1 && d2) {
        const d1Dz = Math.abs(d1.mesh.position.z - -27.5);
        const d2Dz = Math.abs(d2.mesh.position.z - -27.5);
        const d1Dist = Math.hypot(d1.mesh.position.x - -37.2, d1.mesh.position.z - -27.5);
        const d2Dist = Math.hypot(d2.mesh.position.x - -37.2, d2.mesh.position.z - -27.5);
        const d1Clear = d1Dist > 2.1 || d1Dz > 1.8;
        const d2Clear = d2Dist > 2.1 || d2Dz > 1.8;
        if (d1Clear && d2Clear) {
          this.progress.fsPassageCleared = true;
          this.callbacks.onPuzzleSolvedSound();
          this.callbacks.onMachineStartupSound?.();
          this.callbacks.onStoryEvent(
            'Passage Cleared · Corridor Lights Restored',
            'With the fallen girders removed, emergency circuits illuminate the Maintenance Corridor leading into The Machine Hall.'
          );
          this.syncWorldToProgress();
        }
      }
    }
  }

  public syncWorldToProgress() {
    const inPast = this.timeState === 'past';
    this.pastGroup.visible = inPast;
    this.presentDynamicGroup.visible = !inPast;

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
    this.shuttleCollider.enabled = this.shuttleGroup.visible;
    this.railBridgeCollider.enabled = inPast || this.progress.railwayOperational;

    // Substation security gate clears once railway power bus is restored
    const gateOpen = this.progress.railwayOperational;
    this.substationLaserBarrier.visible = !gateOpen;
    this.substationGateCollider.enabled = !gateOpen;
    this.substationActiveBeacon.visible = !inPast && this.progress.core1Placed && this.progress.core2Placed;

    // Turbine spinner & Core #2 cage open once coolant valve pulled in past
    this.presentTurbineSpinner.visible = !inPast && this.progress.pulledPastValve;
    this.core2CageGroup.visible = !this.progress.pulledPastValve;
    this.cageCollider.enabled = !this.progress.pulledPastValve;

    // Conduit beam, trunk pylon relays & Origin door collider
    this.conduitBeamLine.visible = !inPast && this.progress.originGateOpened;
    this.trunkPylonLampsGroup.visible = !inPast && this.progress.originGateOpened;
    this.collisions.setBoxEnabled('origin-locked-door', !this.progress.originGateOpened);

    // Level 4: Forgotten Sector progression gates & targeted environmental restoration
    const fsUnlocked = this.progress.forgottenSectorUnlocked || this.progress.core2Placed;
    this.fsSubstationFeederBeam.visible = !inPast && fsUnlocked;
    this.fsDescentBarrier.visible = !fsUnlocked;
    this.fsDescentGateCollider.enabled = !fsUnlocked;

    const passageOpen = this.progress.fsPassageCleared;
    this.fsPassageDoorMesh.visible = !passageOpen;
    this.fsPassageDoorCollider.enabled = !passageOpen;
    this.fsCorridorLightMat.emissiveIntensity = passageOpen ? 1.85 : 0.08;
    this.fsCorridorLightMat.color.setHex(passageOpen ? 0x7ef7ff : 0x3b4852);

    this.fsChasmSafetyBarrier.visible = !this.progress.fsPlatformPositioned;
    this.fsChasmSafetyCollider.enabled = !this.progress.fsPlatformPositioned;
    this.fsDeployedBridgeGroup.visible = this.progress.fsPlatformPositioned;
    this.fsBridgeCollider.enabled = this.progress.fsPlatformPositioned;

    this.fsMachineRotor.visible = this.progress.fsMachineRestored;
    this.fsMachineHallLightMat.emissiveIntensity = this.progress.fsMachineRestored ? 1.9 : 0.08;
    this.fsMachineHallLightMat.color.setHex(this.progress.fsMachineRestored ? 0x7ef7ff : 0x3b4852);
    this.fsPowerDoorMesh.visible = !this.progress.fsMachineRestored;
    this.fsPowerDoorCollider.enabled = !this.progress.fsMachineRestored;

    this.fsPowerBus1Group.visible = this.progress.fsTransferStep1;
    this.fsRelay2CageGroup.visible = !this.progress.fsTransferStep1;
    this.fsRelay2CageCollider.enabled = !this.progress.fsTransferStep1;
    this.fsPowerBus2Group.visible = this.progress.fsPowerTransferred;
    this.fsTerminalDoorMesh.visible = !this.progress.fsPowerTransferred;
    this.fsTerminalDoorCollider.enabled = !this.progress.fsPowerTransferred;

    this.fsTerminalHoloGroup.visible = this.progress.fsTerminalActivated;
    this.fsTerminalBeaconMat.color.setHex(this.progress.fsTerminalActivated ? 0x6ef3ff : 0xffb347);
    this.fsTerminalBeaconMat.emissive.setHex(this.progress.fsTerminalActivated ? 0x22d3ee : 0xf59e0b);
    this.fsAscentExitDoorMesh.visible = !this.progress.fsTerminalActivated;
    this.fsAscentExitDoorCollider.enabled = !this.progress.fsTerminalActivated;

    // Sync locked magnetic objects if loaded from checkpoint save
    const syncLockedSocket = (objId: string, sockId: string, placed: boolean, hideObj = false) => {
      const sock = this.magneticSockets.find((s) => s.id === sockId);
      const obj = this.magneticObjects.find((o) => o.id === objId);
      if (placed && sock && obj && !sock.occupiedBy) {
        sock.occupiedBy = obj.id;
        obj.lockedToSocket = sock.id;
        if (sockId === 'socket-fs-platform') {
          obj.mesh.position.set(-64.9, -3.6, -31.0);
          obj.mesh.visible = !hideObj;
        } else {
          obj.mesh.position.copy(sock.position);
        }
        this.syncObjectCollider(obj, true);
        sock.ringMat.color.setHex(0x6ef3ff);
        sock.ringMat.emissive.setHex(0x22d3ee);
      }
    };

    syncLockedSocket('core-1', 'socket-1', this.progress.core1Placed);
    syncLockedSocket('core-2', 'socket-2', this.progress.core2Placed);
    syncLockedSocket('fs-bridge-platform', 'socket-fs-platform', this.progress.fsPlatformPositioned, true);
    syncLockedSocket('fs-machine-coupling', 'socket-fs-machine', this.progress.fsMachineRestored);
    syncLockedSocket('fs-relay-1', 'socket-fs-relay-1', this.progress.fsTransferStep1);
    syncLockedSocket('fs-relay-2', 'socket-fs-relay-2', this.progress.fsPowerTransferred);
    syncLockedSocket('ps-turbine-linkage', 'socket-ps-turbine', this.progress.psTurbineRestored);
    syncLockedSocket('ps-connector-a', 'socket-ps-conn-a', this.progress.psNetworkStep1);
    syncLockedSocket('ps-connector-b', 'socket-ps-conn-b', this.progress.psNetworkRestored);
    syncLockedSocket('ps-reactor-stabilizer', 'socket-ps-reactor', this.progress.psReactorStabilized);
    syncLockedSocket('ps-obs-breaker', 'socket-ps-obs-breaker', this.progress.psObservatoryMagnetPlaced);
    syncLockedSocket('la-storage-core', 'socket-la-storage', this.progress.laStorageMagnetPlaced);
    syncLockedSocket('la-memory-node-alpha', 'socket-la-memory', this.progress.laMemoryRestored);
    syncLockedSocket('la-exp-stabilizer', 'socket-la-exp', this.progress.laExperimentMagnetPlaced);
    syncLockedSocket('la-core-coupler', 'socket-la-core', this.progress.laCoreMagnetPlaced);

    // Level 5: Power Surge independent environmental restoration states & gates
    const psUnlocked = this.progress.psApproachUnlocked || this.progress.forgottenSectorCompleted;
    this.psLevel4FeederBeam.visible = !inPast && psUnlocked;
    this.psApproachDoorMesh.visible = !psUnlocked;
    this.psApproachDoorCollider.enabled = !psUnlocked;

    this.psTurbineLightMat.emissiveIntensity = this.progress.psTurbineRestored ? 1.9 : 0.08;
    this.psTurbineLightMat.color.setHex(this.progress.psTurbineRestored ? 0x7ef7ff : 0x3b4852);
    this.psTurbineExitDoorMesh.visible = !this.progress.psTurbineRestored;
    this.psTurbineExitDoorCollider.enabled = !this.progress.psTurbineRestored;

    this.psNetworkBus1Group.visible = this.progress.psNetworkStep1;
    this.psNetworkBus2Group.visible = this.progress.psNetworkRestored;
    this.psNetworkLightMat.emissiveIntensity = this.progress.psNetworkRestored ? 1.9 : 0.08;
    this.psNetworkLightMat.color.setHex(this.progress.psNetworkRestored ? 0x7ef7ff : 0x3b4852);
    this.psNetworkExitDoorMesh.visible = !this.progress.psNetworkRestored;
    this.psNetworkExitDoorCollider.enabled = !this.progress.psNetworkRestored;

    this.psReactorLightMat.emissiveIntensity = this.progress.psReactorStabilized ? 2.4 : 0.15;
    this.psReactorLightMat.color.setHex(this.progress.psReactorStabilized ? 0x7ef7ff : 0x3b4852);
    this.psReactorExitDoorMesh.visible = !this.progress.psReactorDoorPulsed;
    this.psReactorExitDoorCollider.enabled = !this.progress.psReactorDoorPulsed;
    if (this.progress.psReactorDoorPulsed) {
      this.psReactorPulseReceiverMat.color.setHex(0x6ef3ff);
      this.psReactorPulseReceiverMat.emissive.setHex(0x22d3ee);
      this.psReactorPulseReceiverMat.emissiveIntensity = 2.6;
    } else if (this.progress.psReactorStabilized) {
      this.psReactorPulseReceiverMat.color.setHex(0x9ff9ff);
      this.psReactorPulseReceiverMat.emissive.setHex(0x38e8ff);
      this.psReactorPulseReceiverMat.emissiveIntensity = 1.9;
    } else {
      this.psReactorPulseReceiverMat.color.setHex(0xffb347);
      this.psReactorPulseReceiverMat.emissive.setHex(0xf59e0b);
      this.psReactorPulseReceiverMat.emissiveIntensity = 1.1;
    }

    this.psObsScreenMat.emissiveIntensity = this.progress.psObservatoryPowered ? 2.1 : 0.1;
    this.psObsScreenMat.color.setHex(this.progress.psObservatoryPowered ? 0x7ef7ff : 0x2a3942);
    this.psObsExitDoorMesh.visible = !this.progress.psObservatoryPowered;
    this.psObsExitDoorCollider.enabled = !this.progress.psObservatoryPowered;
    this.psOriginFeederBeam.visible = !inPast && this.progress.originGateOpened;
    if (this.progress.psObservatoryPowered) {
      this.psObsPulseReceiverMat.color.setHex(0x6ef3ff);
      this.psObsPulseReceiverMat.emissive.setHex(0x22d3ee);
      this.psObsPulseReceiverMat.emissiveIntensity = 2.8;
    } else if (this.progress.psObservatoryMagnetPlaced) {
      this.psObsPulseReceiverMat.color.setHex(0x9ff9ff);
      this.psObsPulseReceiverMat.emissive.setHex(0x38e8ff);
      this.psObsPulseReceiverMat.emissiveIntensity = 2.0;
    } else {
      this.psObsPulseReceiverMat.color.setHex(0xffb347);
      this.psObsPulseReceiverMat.emissive.setHex(0xf59e0b);
      this.psObsPulseReceiverMat.emissiveIntensity = 1.2;
    }

    // Level 6: The Living Archive independent environmental restoration layers & doors
    const laUnlocked = this.progress.laEntranceUnlocked || this.progress.powerSurgeCompleted;
    this.laEntranceDoorMesh.visible = !laUnlocked;
    this.laEntranceDoorCollider.enabled = !laUnlocked;

    this.laSecurityLightMat.emissiveIntensity = this.progress.laSecurityRestored ? 1.9 : 0.08;
    this.laSecurityLightMat.color.setHex(this.progress.laSecurityRestored ? 0x7ef7ff : 0x3b4852);
    this.laVaultDoorMesh.visible = !this.progress.laSecurityRestored;
    this.laVaultDoorCollider.enabled = !this.progress.laSecurityRestored;
    this.laSecurityPulseMat.color.setHex(this.progress.laSecurityRestored ? 0x6ef3ff : 0xffb347);
    this.laSecurityPulseMat.emissive.setHex(this.progress.laSecurityRestored ? 0x22d3ee : 0xf59e0b);

    this.laStorageLightMat.emissiveIntensity = this.progress.laStoragePowered ? 2.0 : 0.08;
    this.laStorageLightMat.color.setHex(this.progress.laStoragePowered ? 0x7ef7ff : 0x3b4852);
    this.laStorageConduitsGroup.visible = this.progress.laStoragePowered;
    this.laVaultExitDoorMesh.visible = !this.progress.laStoragePowered;
    this.laVaultExitDoorCollider.enabled = !this.progress.laStoragePowered;
    this.laStoragePulseMat.color.setHex(
      this.progress.laStoragePowered ? 0x6ef3ff : this.progress.laStorageMagnetPlaced ? 0x9ff9ff : 0xffb347
    );
    this.laStoragePulseMat.emissive.setHex(
      this.progress.laStoragePowered || this.progress.laStorageMagnetPlaced ? 0x22d3ee : 0xf59e0b
    );

    this.laMemoryGhostGroup.visible = this.progress.laMemoryScanned && !this.progress.laMemoryRestored;
    this.laMemoryHologramGroup.visible = this.progress.laMemoryRestored;
    this.laMemoryLightMat.emissiveIntensity = this.progress.laMemoryRestored ? 2.1 : 0.1;
    this.laMemoryLightMat.color.setHex(this.progress.laMemoryRestored ? 0x7ef7ff : 0x3b4852);
    this.laMemoryExitDoorMesh.visible = !this.progress.laMemoryRestored;
    this.laMemoryExitDoorCollider.enabled = !this.progress.laMemoryRestored;

    this.laExperimentGhostGroup.visible =
      this.progress.laExperimentScanned && !this.progress.laExperimentRestored;
    this.laExperimentRotorGroup.visible = this.progress.laExperimentRestored;
    this.laExperimentLightMat.emissiveIntensity = this.progress.laExperimentRestored ? 2.1 : 0.1;
    this.laExperimentLightMat.color.setHex(this.progress.laExperimentRestored ? 0x7ef7ff : 0x3b4852);
    this.laExperimentExitDoorMesh.visible = !this.progress.laExperimentRestored;
    this.laExperimentExitDoorCollider.enabled = !this.progress.laExperimentRestored;
    this.laExperimentPulseMat.color.setHex(
      this.progress.laExperimentRestored
        ? 0x6ef3ff
        : this.progress.laExperimentMagnetPlaced
          ? 0x9ff9ff
          : 0xffb347
    );
    this.laExperimentPulseMat.emissive.setHex(
      this.progress.laExperimentRestored || this.progress.laExperimentMagnetPlaced ? 0x22d3ee : 0xf59e0b
    );

    this.laCoreLightMat.emissiveIntensity = this.progress.laCorePowered ? 2.3 : 0.14;
    this.laCoreLightMat.color.setHex(this.progress.laCorePowered ? 0x7ef7ff : 0x3b4852);
    this.laCorePulseMat.color.setHex(
      this.progress.laCorePowered ? 0x6ef3ff : this.progress.laCoreMagnetPlaced ? 0x9ff9ff : 0xffb347
    );
    this.laCorePulseMat.emissive.setHex(
      this.progress.laCorePowered || this.progress.laCoreMagnetPlaced ? 0x22d3ee : 0xf59e0b
    );
    this.laRecordingGhostGroup.visible = this.progress.laRecordingReconstructed;
    const laDone = this.progress.livingArchiveCompleted || this.progress.laRecordingReconstructed;
    this.laCoreReturnDoorMesh.visible = !laDone;
    this.laCoreReturnDoorCollider.enabled = !laDone;
    this.laOriginBridgeBeam.visible = !inPast && this.progress.originGateOpened;

    // Ensure platform mesh hides cleanly when deployed bridge is active
    const platObj = this.magneticObjects.find((o) => o.id === 'fs-bridge-platform');
    if (platObj) {
      platObj.mesh.visible = !this.progress.fsPlatformPositioned;
      if (this.progress.fsPlatformPositioned) platObj.collider.enabled = false;
    }

    if (this.progress.blockadeCleared) {
      const sock1 = this.magneticSockets.find((s) => s.id === 'socket-1');
      const blocker = this.magneticObjects.find((o) => o.id === 'blocker-crate');
      if (blocker && sock1 && blocker.mesh.position.distanceTo(sock1.position) < 2.2) {
        blocker.mesh.position.set(-19.5, groundHeightAt(-19.5, -10.5), -10.5);
        this.syncObjectCollider(blocker, false);
      }
    }

    if (this.progress.fsPassageCleared) {
      const d1 = this.magneticObjects.find((o) => o.id === 'fs-debris-1');
      const d2 = this.magneticObjects.find((o) => o.id === 'fs-debris-2');
      const doorCenter = _tmpVec.set(-37.2, -3.6, -27.5);
      if (d1 && d1.mesh.position.distanceTo(doorCenter) < 2.35) {
        d1.mesh.position.set(-35.4, -3.6, -25.5);
        this.syncObjectCollider(d1, false);
      }
      if (d2 && d2.mesh.position.distanceTo(doorCenter) < 2.35) {
        d2.mesh.position.set(-35.4, -3.6, -29.5);
        this.syncObjectCollider(d2, false);
      }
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
    if (p.fsPassageCleared) puzzlesSolved += 1;
    if (p.fsPlatformPositioned) puzzlesSolved += 1;
    if (p.fsMachineRestored) puzzlesSolved += 1;
    if (p.fsPowerTransferred) puzzlesSolved += 1;
    if (p.psTurbineRestored) puzzlesSolved += 1;
    if (p.psNetworkRestored) puzzlesSolved += 1;
    if (p.psReactorStabilized) puzzlesSolved += 1;
    if (p.psObservatoryPowered) puzzlesSolved += 1;
    if (p.laSecurityRestored) puzzlesSolved += 1;
    if (p.laStoragePowered) puzzlesSolved += 1;
    if (p.laMemoryRestored) puzzlesSolved += 1;
    if (p.laExperimentRestored) puzzlesSolved += 1;
    if (p.livingArchiveCompleted || p.laRecordingReconstructed) puzzlesSolved += 1;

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
          ? 'Carry unlocked Core II with Magnet onto Harmonic Relay Socket II to power the Forgotten Sector bulkhead.'
          : 'Carry unlocked Core II [F] onto Harmonic Relay Socket II to power the Forgotten Sector bulkhead.',
        puzzlesSolved,
        targetPos: this.getMagneticObjectivePosition('core-2', 'socket-2', carriedObjectId),
      };
    }

    if (!p.fsPassageCleared) {
      return {
        title: 'Enter The Descent & Clear the Passage',
        detail: touch
          ? 'Walk north-west down into The Descent and tap Magnet to pull both fallen steel girders away from the blocked corridor door.'
          : 'Walk north-west down into The Descent and use Magnetic Arm [F] to pull both fallen steel girders away from the blocked corridor door.',
        puzzlesSolved,
        targetPos: new THREE.Vector3(-36.1, -3.2, -27.5),
      };
    }

    if (!p.fsPlatformPositioned) {
      return {
        title: 'Reposition the Machine Hall Platform',
        detail: touch
          ? 'Follow the lit corridor into The Machine Hall and tap Magnet to place the Span Platform onto the Chasm Anchor Socket.'
          : 'Follow the lit corridor into The Machine Hall and use Magnet [F] to place the Span Platform onto the Chasm Anchor Socket.',
        puzzlesSolved,
        targetPos: this.getMagneticObjectivePosition(
          'fs-bridge-platform',
          'socket-fs-platform',
          carriedObjectId
        ),
      };
    }

    if (!p.fsMachineRestored) {
      return {
        title: 'Restore the Machine Hall Press',
        detail: touch
          ? 'Cross the bridge and tap Magnet to seat the detached Rotor Coupling into the stalled Drive Press.'
          : 'Cross the bridge and use Magnet [F] to seat the detached Rotor Coupling into the stalled Drive Press.',
        puzzlesSolved,
        targetPos: this.getMagneticObjectivePosition(
          'fs-machine-coupling',
          'socket-fs-machine',
          carriedObjectId
        ),
      };
    }

    if (!p.fsTransferStep1) {
      return {
        title: 'Power Transfer · Connect Primary Shunt',
        detail: touch
          ? 'Enter the Power Transfer Chamber and tap Magnet to carry Primary Shunt Coil A into Bus Junction Socket A.'
          : 'Enter the Power Transfer Chamber and use Magnet [F] to carry Primary Shunt Coil A into Bus Junction Socket A.',
        puzzlesSolved,
        targetPos: this.getMagneticObjectivePosition(
          'fs-relay-1',
          'socket-fs-relay-1',
          carriedObjectId
        ),
      };
    }

    if (!p.fsPowerTransferred) {
      return {
        title: 'Power Transfer · Complete Network Link',
        detail: touch
          ? 'Tap Magnet to carry newly unsealed Harmonic Shunt Coil B into Network Transfer Socket B.'
          : 'Use Magnet [F] to carry newly unsealed Harmonic Shunt Coil B into Network Transfer Socket B.',
        puzzlesSolved,
        targetPos: this.getMagneticObjectivePosition(
          'fs-relay-2',
          'socket-fs-relay-2',
          carriedObjectId
        ),
      };
    }

    if (!p.fsTerminalActivated) {
      return {
        title: 'Activate The Forgotten Terminal',
        detail: touch
          ? 'Step east into The Forgotten Terminal chamber and tap Use on the Research Terminal.'
          : 'Step east into The Forgotten Terminal chamber and activate the Research Terminal [E].',
        puzzlesSolved,
        targetPos: new THREE.Vector3(-37.5, -2.5, -40.5),
      };
    }

    if (!p.psTurbineRestored) {
      return {
        title: 'Restore Turbine Drive Linkage',
        detail: touch
          ? 'Ascend east to Origin Plaza, follow the lit power trunk into Level 5 Turbine Hall, and tap Magnet to connect the Turbine Linkage.'
          : 'Ascend east to Origin Plaza, follow the lit power trunk into Level 5 Turbine Hall, and use Magnet [F] to connect the Turbine Linkage.',
        puzzlesSolved,
        targetPos: this.getMagneticObjectivePosition('ps-turbine-linkage', 'socket-ps-turbine', carriedObjectId),
      };
    }

    if (!p.psNetworkStep1) {
      return {
        title: 'Electrical Network · Connect Shunt A',
        detail: touch
          ? 'Enter The Electrical Network and tap Magnet to carry Bus Shunt Connector A onto Socket A.'
          : 'Enter The Electrical Network and use Magnet [F] to carry Bus Shunt Connector A onto Socket A.',
        puzzlesSolved,
        targetPos: this.getMagneticObjectivePosition('ps-connector-a', 'socket-ps-conn-a', carriedObjectId),
      };
    }

    if (!p.psNetworkRestored) {
      return {
        title: 'Electrical Network · Connect Shunt B',
        detail: touch
          ? 'Tap Magnet to carry Bus Shunt Connector B onto Socket B to energize the Reactor route.'
          : 'Use Magnet [F] to carry Bus Shunt Connector B onto Socket B to energize the Reactor route.',
        puzzlesSolved,
        targetPos: this.getMagneticObjectivePosition('ps-connector-b', 'socket-ps-conn-b', carriedObjectId),
      };
    }

    if (!p.psReactorStabilized) {
      return {
        title: 'Stabilize Central Reactor Core',
        detail: touch
          ? 'Step north into The Reactor Chamber and tap Magnet to seat the Stabilizer Actuator.'
          : 'Step north into The Reactor Chamber and use Magnet [F] to seat the Stabilizer Actuator.',
        puzzlesSolved,
        targetPos: this.getMagneticObjectivePosition('ps-reactor-stabilizer', 'socket-ps-reactor', carriedObjectId),
      };
    }

    if (!p.psReactorDoorPulsed) {
      return {
        title: 'Trigger Energy Pulse at Reactor Exit',
        detail: touch
          ? 'Approach the glowing west Reactor Exit Relay and tap Pulse to discharge the containment seal.'
          : 'Approach the glowing west Reactor Exit Relay and press [Q] to discharge the containment seal with Energy Pulse.',
        puzzlesSolved,
        targetPos: new THREE.Vector3(57.2, 0.25 + 1.2, -61.5),
      };
    }

    if (!p.psObservatoryMagnetPlaced) {
      return {
        title: 'Control Observatory · Seat Breaker',
        detail: touch
          ? 'Ascend the ramp into The Control Observatory and tap Magnet to seat the Breaker Module.'
          : 'Ascend the ramp into The Control Observatory and use Magnet [F] to seat the Breaker Module.',
        puzzlesSolved,
        targetPos: this.getMagneticObjectivePosition('ps-obs-breaker', 'socket-ps-obs-breaker', carriedObjectId),
      };
    }

    if (!p.psObservatoryPowered) {
      return {
        title: 'Ignite Central Control Core (Pulse)',
        detail: touch
          ? 'Stand beside the Central Control Core and tap Pulse to unlock Level 6: The Living Archive.'
          : 'Stand beside the Central Control Core and press [Q] to emit an Energy Pulse and unlock Level 6: The Living Archive.',
        puzzlesSolved,
        targetPos: new THREE.Vector3(31.5, 2.65 + 1.2, -64.0),
      };
    }

    if (!p.laSecurityRestored) {
      return {
        title: 'Archive Entrance · Restore Security Access',
        detail: touch
          ? 'Step north from the Observatory into The Living Archive and tap Pulse beside the Security Relay.'
          : 'Step north from the Observatory into The Living Archive and press [Q] beside the Security Relay.',
        puzzlesSolved,
        targetPos: new THREE.Vector3(36.8, 2.65 + 1.2, -85.5),
      };
    }

    if (!p.laStorageMagnetPlaced) {
      return {
        title: 'Data Storage Vault · Insert Storage Module',
        detail: touch
          ? 'Proceed east into the Data Storage Vault and tap Magnet to seat the Cryo-Magnetic Storage Module.'
          : 'Proceed east into the Data Storage Vault and use Magnet [F] to seat the Cryo-Magnetic Storage Module.',
        puzzlesSolved,
        targetPos: this.getMagneticObjectivePosition('la-storage-core', 'socket-la-storage', carriedObjectId),
      };
    }

    if (!p.laStoragePowered) {
      return {
        title: 'Data Storage Vault · Activate Master Terminal',
        detail: touch
          ? 'Approach the Vault Master Terminal and tap Pulse to bring the server banks online.'
          : 'Approach the Vault Master Terminal and press [Q] to emit an Energy Pulse.',
        puzzlesSolved,
        targetPos: new THREE.Vector3(54.5, 2.65 + 1.2, -97.5),
      };
    }

    if (!p.temporalScannerUnlocked) {
      return {
        title: 'The Memory Chamber · Synchronize Temporal Scanner',
        detail: touch
          ? 'Pass north into The Memory Chamber and tap Use on the Optic Scanner Calibration Cradle.'
          : 'Pass north into The Memory Chamber and inspect the Optic Scanner Calibration Cradle [E].',
        puzzlesSolved,
        targetPos: new THREE.Vector3(60.2, 2.65 + 1.2, -106.5),
      };
    }

    if (!p.laMemoryScanned) {
      return {
        title: 'Memory Matrix · Inspect with Temporal Scanner',
        detail: touch
          ? 'Approach the central Memory Projection Matrix and tap Scan to reveal its missing component echo.'
          : 'Approach the central Memory Projection Matrix and press [V] to scan its historical configuration.',
        puzzlesSolved,
        targetPos: new THREE.Vector3(68.0, 2.65 + 1.2, -114.0),
      };
    }

    if (!p.laMemoryRestored) {
      return {
        title: 'Memory Reconstruction · Insert Harmonic Prism ALPHA',
        detail: touch
          ? 'Retrieve Harmonic Prism ALPHA from the east bay and tap Magnet to mount it in the Central Matrix.'
          : 'Retrieve Harmonic Prism ALPHA from the east bay and seat it [F] in the Central Matrix.',
        puzzlesSolved,
        targetPos: this.getMagneticObjectivePosition('la-memory-node-alpha', 'socket-la-memory', carriedObjectId),
      };
    }

    if (!p.laExperimentScanned) {
      return {
        title: 'Experimental Records · Scan Testbed Blueprint',
        detail: touch
          ? 'Step west into Experimental Records and tap Scan beside the damaged Containment Testbed.'
          : 'Step west into Experimental Records and press [V] beside the damaged Containment Testbed.',
        puzzlesSolved,
        targetPos: new THREE.Vector3(36.5, 2.65 + 1.2, -122.0),
      };
    }

    if (!p.laExperimentMagnetPlaced) {
      return {
        title: 'Experimental Records · Seat Containment Stabilizer',
        detail: touch
          ? 'Carry the Harmonic Containment Stabilizer with Magnet into the Central Testbed Socket.'
          : 'Carry the Harmonic Containment Stabilizer [F] into the Central Testbed Socket.',
        puzzlesSolved,
        targetPos: this.getMagneticObjectivePosition('la-exp-stabilizer', 'socket-la-exp', carriedObjectId),
      };
    }

    if (!p.laExperimentRestored) {
      return {
        title: 'Experimental Records · Energize Resonance Capacitor',
        detail: touch
          ? 'Stand beside the adjacent Resonance Capacitor and tap Pulse to restart containment.'
          : 'Stand beside the adjacent Resonance Capacitor and press [Q] to restart containment.',
        puzzlesSolved,
        targetPos: new THREE.Vector3(31.8, 2.65 + 1.2, -122.0),
      };
    }

    if (!p.laCoreMagnetPlaced) {
      return {
        title: 'The Archive Core · Connect Bridge Coupler',
        detail: touch
          ? 'Enter The Archive Core south of the lab and tap Magnet to connect the Central Bridge Coupler.'
          : 'Enter The Archive Core south of the lab and connect the Central Bridge Coupler [F].',
        puzzlesSolved,
        targetPos: this.getMagneticObjectivePosition('la-core-coupler', 'socket-la-core', carriedObjectId),
      };
    }

    if (!p.laCorePowered) {
      return {
        title: 'The Archive Core · Synchronize Main Archive',
        detail: touch
          ? 'Stand before the Core Activation Synchronizer and tap Pulse to restore the Archive Core.'
          : 'Stand before the Core Activation Synchronizer and press [Q] to restore the Archive Core.',
        puzzlesSolved,
        targetPos: new THREE.Vector3(35.2, 2.65 + 1.2, -100.0),
      };
    }

    if (!p.laRecordingReconstructed) {
      return {
        title: 'Archive Core · Reconstruct Damaged Recording',
        detail: touch
          ? 'Approach the Damaged Research Recording monument west of the Core and tap Scan to reveal the disaster truth.'
          : 'Approach the Damaged Research Recording monument west of the Core and press [V] to reconstruct it.',
        puzzlesSolved,
        targetPos: new THREE.Vector3(25.6, 2.65 + 1.2, -101.2),
      };
    }

    if (!p.readOriginPurposeLog) {
      return {
        title: 'Enter Level 7 · Read Unit 07 Origin Record',
        detail: touch
          ? 'Return south through the Observatory ramp to Origin Plaza, cross the viaduct, and tap Use on the archive terminal.'
          : 'Return south through the Observatory ramp to Origin Plaza, cross the viaduct, and read the archive terminal [E].',
        puzzlesSolved,
        targetPos: new THREE.Vector3(-4.8, groundHeightAt(-4.8, -96.5), -96.5),
      };
    }

    return {
      title: 'Level 7 · The Origin Central AI Chamber',
      detail: touch
        ? 'Approach the Directive Core inside The Origin Central AI Chamber and tap Use.'
        : 'Approach the Directive Core inside The Origin Central AI Chamber and interface [E].',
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
    if (showBeacon) {
      this.beaconRefreshTimer -= dt;
      if (this.beaconRefreshTimer <= 0) {
        this.beaconRefreshTimer = 0.08;
        const objective = this.getCurrentObjective(carriedObjectId);
        this.hasBeaconTarget = objective.targetPos !== null;
        if (objective.targetPos) this.beaconTargetPos.copy(objective.targetPos);
      }
    } else {
      this.beaconRefreshTimer = 0;
      this.hasBeaconTarget = false;
    }

    // Animate guidance beacon (fades out cleanly once player arrives within 3.2m of target)
    const closeToTarget =
      playerPos && this.hasBeaconTarget
        ? playerPos.distanceToSquared(this.beaconTargetPos) < 3.2 * 3.2
        : false;
    if (showBeacon && this.hasBeaconTarget && !closeToTarget) {
      this.guidanceBeacon.visible = true;
      this.guidanceBeacon.position.copy(this.beaconTargetPos);
      this.guidanceBeacon.rotation.y = elapsed * 0.9;
    } else {
      this.guidanceBeacon.visible = false;
    }

    // Pulse empty unlocked socket rings more strongly when the player carries a matching magnetic object
    for (let i = 0; i < this.magneticSockets.length; i++) {
      const sock = this.magneticSockets[i];
      if (!sock.occupiedBy) {
        const unlocked = sock.id !== 'socket-1' || this.progress.blockadeCleared;
        const matchingCarry =
          (carriedObjectId?.startsWith('core-') &&
            (sock.id === 'socket-1' || sock.id === 'socket-2') &&
            unlocked) ||
          (carriedObjectId === 'fs-bridge-platform' && sock.id === 'socket-fs-platform') ||
          (carriedObjectId === 'fs-machine-coupling' && sock.id === 'socket-fs-machine') ||
          (carriedObjectId === 'fs-relay-1' && sock.id === 'socket-fs-relay-1') ||
          (carriedObjectId === 'fs-relay-2' && sock.id === 'socket-fs-relay-2') ||
          (carriedObjectId === 'ps-turbine-linkage' && sock.id === 'socket-ps-turbine') ||
          (carriedObjectId === 'ps-connector-a' && sock.id === 'socket-ps-conn-a') ||
          (carriedObjectId === 'ps-connector-b' && sock.id === 'socket-ps-conn-b') ||
          (carriedObjectId === 'ps-reactor-stabilizer' && sock.id === 'socket-ps-reactor') ||
          (carriedObjectId === 'ps-obs-breaker' && sock.id === 'socket-ps-obs-breaker') ||
          (carriedObjectId === 'la-storage-core' && sock.id === 'socket-la-storage') ||
          (carriedObjectId === 'la-memory-node-alpha' &&
            sock.id === 'socket-la-memory' &&
            this.progress.laMemoryScanned) ||
          (carriedObjectId === 'la-exp-stabilizer' &&
            sock.id === 'socket-la-exp' &&
            this.progress.laExperimentScanned) ||
          (carriedObjectId === 'la-core-coupler' && sock.id === 'socket-la-core');
        sock.ringMat.emissiveIntensity = matchingCarry
          ? 2.2 + Math.sin(elapsed * 6.5) * 0.9
          : 1.45;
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
      this.shuttleCollider.minX = patrolX - 2.3;
      this.shuttleCollider.maxX = patrolX + 2.3;
      this.shuttleCollider.minY = this.shuttleGroup.position.y + 0.12;
      this.shuttleCollider.maxY = this.shuttleGroup.position.y + 1.4;
    }

    // Animate Past coolant valve wheel spin
    this.pastValveWheel.rotation.z = this.progress.pulledPastValve ? elapsed * 2.4 : Math.sin(elapsed) * 0.15;

    // Animate Present turbine ring spin when coolant fixed
    if (this.presentTurbineSpinner.visible) {
      this.presentTurbineSpinner.rotation.x += dt * 4.2;
    }

    // Animate Level 4 Machine Hall Rotor & Forgotten Terminal Holo Spire
    if (this.fsMachineRotor.visible) {
      this.fsMachineRotor.rotation.x += dt * 3.6;
    }
    if (this.fsTerminalHoloGroup.visible) {
      const crystal = this.fsTerminalHoloGroup.children[0];
      const halo = this.fsTerminalHoloGroup.children[1];
      if (crystal) {
        crystal.rotation.y += dt * 1.4;
        crystal.position.y = -3.6 + 2.75 + Math.sin(elapsed * 2.5) * 0.1;
      }
      if (halo) {
        halo.rotation.x = Math.sin(elapsed * 1.3) * 0.45;
        halo.rotation.y -= dt * 1.1;
      }
    }

    // Animate Level 5 Power Surge turbines, Reactor containment rings & Observatory hologram
    if (this.progress.psTurbineRestored) {
      this.psTurbineRotor1.rotation.x += dt * 4.4;
      this.psTurbineRotor2.rotation.x -= dt * 4.4;
    }
    if (this.progress.psReactorStabilized) {
      this.psReactorCoreOrb.rotation.y += dt * 1.6;
      this.psReactorCoreOrb.position.y = 3.35 + Math.sin(elapsed * 2.3) * 0.14;
      this.psReactorRing1.rotation.x += dt * 1.4;
      this.psReactorRing1.rotation.y += dt * 0.9;
      this.psReactorRing2.rotation.z -= dt * 1.1;
      this.psReactorRing2.rotation.y += dt * 1.25;
    }
    if (this.progress.psObservatoryPowered && this.psObsScreensGroup.children.length > 0) {
      const holo = this.psObsScreensGroup.children[this.psObsScreensGroup.children.length - 1];
      if (holo) {
        holo.rotation.y += dt * 1.3;
        holo.position.y = 5.25 + Math.sin(elapsed * 2.2) * 0.12;
      }
    }

    // Animate Level 6 Living Archive ghosts, holograms & core rings
    if (this.laMemoryGhostGroup.visible) {
      this.laMemoryGhostGroup.rotation.y += dt * 0.65;
      this.laMemoryGhostGroup.position.y = 2.65 + 0.42 + Math.sin(elapsed * 2.2) * 0.06;
    }
    if (this.laMemoryHologramGroup.visible) {
      const core = this.laMemoryHologramGroup.children[0];
      const halo1 = this.laMemoryHologramGroup.children[1];
      const halo2 = this.laMemoryHologramGroup.children[2];
      if (core) core.rotation.y += dt * 1.4;
      if (halo1) {
        halo1.rotation.x += dt * 0.95;
        halo1.rotation.y -= dt * 0.8;
      }
      if (halo2) {
        halo2.rotation.z += dt * 1.1;
        halo2.rotation.x = Math.cos(elapsed * 1.2) * 0.6;
      }
    }
    if (this.laExperimentGhostGroup.visible) {
      this.laExperimentGhostGroup.rotation.y -= dt * 0.55;
    }
    if (this.laExperimentRotorGroup.visible) {
      const orb = this.laExperimentRotorGroup.children[0];
      const rA = this.laExperimentRotorGroup.children[1];
      const rB = this.laExperimentRotorGroup.children[2];
      if (orb) orb.rotation.y += dt * 1.5;
      if (rA) {
        rA.rotation.x += dt * 1.3;
        rA.rotation.y += dt * 0.8;
      }
      if (rB) {
        rB.rotation.z -= dt * 1.15;
        rB.rotation.x -= dt * 0.7;
      }
    }
    if (this.progress.laCorePowered) {
      this.laCoreOrb.rotation.y += dt * 1.4;
      this.laCoreOrb.position.y = 2.87 + 2.6 + Math.sin(elapsed * 2.2) * 0.12;
      this.laCoreRing1.rotation.x += dt * 1.25;
      this.laCoreRing1.rotation.y += dt * 0.85;
      this.laCoreRing2.rotation.z -= dt * 1.05;
      this.laCoreRing2.rotation.y += dt * 1.15;
    }
    if (this.laRecordingGhostGroup.visible) {
      this.laRecordingGhostGroup.rotation.y += dt * 0.95;
      this.laRecordingGhostGroup.position.y = 2.65 + 2.15 + Math.sin(elapsed * 2.4) * 0.08;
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

    // Smoothly slide Origin Blast Doors open once unlocked
    const targetDoor = this.progress.originGateOpened ? 1 : 0;
    this.doorOpenProgress = THREE.MathUtils.damp(this.doorOpenProgress, targetDoor, 3.2, dt);
    if (this.doorLeft) this.doorLeft.position.x = -4.2 * this.doorOpenProgress;
    if (this.doorRight) this.doorRight.position.x = 4.2 * this.doorOpenProgress;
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
