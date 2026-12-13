import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { AssetManager } from './assets/AssetManager';
import { MODEL_ASSET_MANIFEST } from './assets/AssetManifest';
import { createWorldMaterials } from './materials';
import { CollisionWorld, groundHeightAt, PLAYABLE_BOUNDS } from './physics';
import { RobotCharacter, type RobotAnimationEvent } from './RobotCharacter';
import { RobotCharacterLegacy } from './RobotCharacterLegacy';
import { SoundEffects } from './sound';
import {
  CHECKPOINT_LABELS,
  clearSavedGame,
  createInitialProgress,
  LEVEL_LABELS,
  loadSavedGame,
  loadSettings,
  saveSettings,
  writeSavedGame,
} from './storage';
import type {
  CheckpointId,
  AreaDiscoveryHudState,
  EndingChoice,
  GameHudState,
  GamePhase,
  GameSettings,
  InteractableTarget,
  IntroSubtitle,
  LevelId,
  QuestProgress,
  SaveData,
  ScanInspectionHudState,
  TimeState,
  TutorialHudState,
  TutorialStepId,
} from './types';
import {
  StoryGameplaySystem,
  type MagneticObjectEntry,
  type MagneticTetherAnchor,
} from './world/StoryGameplaySystem';
import { MapSystem } from './MapSystem';
import { buildAbandonedWorld } from './WorldBuilder';

// Pre-allocated math helpers for zero GC pressure in the render loop
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _moveDir = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _desiredCamPos = new THREE.Vector3();
const _currentCamPos = new THREE.Vector3();
const _currentLookTarget = new THREE.Vector3();
const _probePos = new THREE.Vector3();
const _chestOrigin = new THREE.Vector3();
const _magnetHoldPos = new THREE.Vector3();
const _magnetBeamTarget = new THREE.Vector3();
const _tetherDir = new THREE.Vector3();
const _tetherDemoAnchor = new THREE.Vector3(70.0, 3.85, -366.6);
const _cinPos = new THREE.Vector3();
const _cinLook = new THREE.Vector3();
const _projectedObjective = new THREE.Vector3();
const _cameraForward = new THREE.Vector3();
const _cameraToObjective = new THREE.Vector3();
const _magnetShardTransform = new THREE.Object3D();

type CinematicKind = 'shot' | 'abilityUnlock';
type AbilityUnlockPhase = 'animation' | 'announcement';

interface CinematicShot {
  title: string;
  subtitle: string;
  duration: number;
  fromPos: THREE.Vector3;
  toPos: THREE.Vector3;
  fromLook: THREE.Vector3;
  toLook: THREE.Vector3;
}

interface MagnetAwakeningEffect {
  group: THREE.Group;
  rings: THREE.Mesh[];
  points: THREE.Points;
  shards: THREE.InstancedMesh;
  pointPositions: Float32Array;
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
}

const _presentSkyColor = new THREE.Color(0x637d8c);
const _beyondWallsSkyColor = new THREE.Color(0x7ca3b8);
const _pastSkyColor = new THREE.Color(0x7c664e);
const _originSkyColor = new THREE.Color(0x3a5266);
const _restoreSkyColor = new THREE.Color(0x76b8cf);
const _destroySkyColor = new THREE.Color(0x8e9d7d);
const _presentSunColor = new THREE.Color(0xffdfb0);
const _pastSunColor = new THREE.Color(0xffc978);
const _presentRimColor = new THREE.Color(0x63d8ff);
const _pastRimColor = new THREE.Color(0xffaa4c);
const ABILITY_UNLOCK_CINEMATICS = {
  magnetic: {
    duration: 5.6,
    announcementDuration: 2.8,
    announcementTitle: 'NEW ABILITY UNLOCKED',
    announcementSubtitle: 'MAGNETIC MANIPULATION',
    announcementBody: 'Your magnetic systems are now operational.',
  },
  pulse: {
    duration: 5.4,
    announcementDuration: 3.0,
    announcementTitle: 'NEW ABILITY UNLOCKED',
    announcementSubtitle: 'ENERGY PULSE',
    announcementBody: 'Your systems have evolved.',
  },
  scanner: {
    duration: 5.0,
    announcementDuration: 3.0,
    announcementTitle: 'NEW ABILITY UNLOCKED',
    announcementSubtitle: 'TEMPORAL SCANNER',
    announcementBody: 'Reveals echoes of damaged architecture.',
  },
  anchor: {
    duration: 5.2,
    announcementDuration: 3.2,
    announcementTitle: 'NEW ABILITY UNLOCKED',
    announcementSubtitle: 'TEMPORAL ANCHOR',
    announcementBody: 'Stabilize what time has fractured.',
  },
  tether: {
    duration: 5.2,
    announcementDuration: 3.2,
    announcementTitle: 'NEW ABILITY UNLOCKED',
    announcementSubtitle: 'MAGNETIC TETHER',
    announcementBody: 'Reach beyond the impossible.',
  },
} as const;
type AbilityUnlockKey = keyof typeof ABILITY_UNLOCK_CINEMATICS;
const MODEL_ASSET_TOTAL = Object.keys(MODEL_ASSET_MANIFEST).length;

const INTRO_SLIDES: Omit<IntroSubtitle, 'index' | 'total'>[] = [
  {
    speaker: 'System Archive · Cycle 4,108',
    heading: 'Awakening in Silence',
    body: 'After the automated cities went dark, tiny maintenance unit R-07 boots alone inside a silent industrial shelf.',
  },
  {
    speaker: 'Fractured Northern Broadcast',
    heading: 'The Final Directive',
    body: 'A faint signal pulses from the colossal spire beyond the chasm: "REACH THE ORIGIN. RESTORE THE WORLD."',
  },
  {
    speaker: 'Recovered Memory Fragment',
    heading: 'Why Did Everything Stop?',
    body: 'Central AI purged small, seemingly insignificant systems for efficiency. Perhaps repairing small things holds the key.',
  },
];

const TUTORIAL_ORDER: TutorialStepId[] = [
  'look',
  'move',
  'jump',
  'interact',
  'chrono',
  'pause',
];

const AREA_DISCOVERIES: Record<LevelId, { id: string; title: string; subtitle: string }> = {
  level1: {
    id: 'area-awakening-facility',
    title: 'LEVEL 1 · THE AWAKENING',
    subtitle: 'Abandoned Maintenance Facility',
  },
  level2: {
    id: 'area-forgotten-railway',
    title: 'LEVEL 2 · THE FORGOTTEN RAILWAY',
    subtitle: 'Sector 4 Freight Corridor',
  },
  level3: {
    id: 'area-substation-02',
    title: 'LEVEL 3 · SUBSTATION 02',
    subtitle: 'Auxiliary Power Distribution',
  },
  level4: {
    id: 'area-forgotten-sector',
    title: 'LEVEL 4 · THE FORGOTTEN SECTOR',
    subtitle: 'Subterranean Maintenance & Power Grid',
  },
  level5: {
    id: 'area-power-surge',
    title: 'LEVEL 5 · POWER SURGE',
    subtitle: 'Central Power Generation Facility',
  },
  level6: {
    id: 'area-living-archive',
    title: 'LEVEL 6 · THE LIVING ARCHIVE',
    subtitle: 'Subterranean Research Repository',
  },
  level7: {
    id: 'area-fractured-reality',
    title: 'LEVEL 7 · FRACTURED REALITY',
    subtitle: 'Temporal Experimentation Chamber',
  },
  level8: {
    id: 'area-beyond-walls',
    title: 'LEVEL 8 · BEYOND THE WALLS',
    subtitle: 'Abandoned Surface Research Campus',
  },
  origin: {
    id: 'area-the-origin',
    title: 'FINAL CHAPTER · THE ORIGIN',
    subtitle: 'Central AI Chamber',
  },
};

const AREA_FADE_OUT_SECONDS = 0.7;
const AREA_TITLE_FADE_IN_SECONDS = 0.32;
const AREA_TITLE_HOLD_SECONDS = 1.65;
const AREA_TITLE_FADE_OUT_SECONDS = 0.35;
const AREA_FADE_IN_SECONDS = 0.78;
const AREA_DISCOVERY_DURATION =
  AREA_FADE_OUT_SECONDS
  + AREA_TITLE_FADE_IN_SECONDS
  + AREA_TITLE_HOLD_SECONDS
  + AREA_TITLE_FADE_OUT_SECONDS
  + AREA_FADE_IN_SECONDS;

const CHECKPOINT_SPAWNS: Record<
  CheckpointId,
  { x: number; z: number; yaw: number; camYaw: number }
> = {
  awakening: { x: 0, z: 18, yaw: Math.PI, camYaw: 0 },
  railway: { x: -2.5, z: 3.4, yaw: Math.PI, camYaw: 0 },
  substation: { x: -15.2, z: -15.5, yaw: Math.PI * 0.5, camYaw: Math.PI * 0.5 },
  forgotten_sector: { x: -20.5, z: -27.5, yaw: -Math.PI * 0.5, camYaw: Math.PI * 0.5 },
  forgotten_terminal: { x: -49.2, z: -41.0, yaw: Math.PI * 0.5, camYaw: -Math.PI * 0.5 },
  power_surge: { x: 18.5, z: -43.5, yaw: Math.PI * 0.5, camYaw: -Math.PI * 0.5 },
  reactor_chamber: { x: 78.5, z: -55.0, yaw: Math.PI, camYaw: 0 },
  living_archive: { x: 34.0, z: -77.5, yaw: Math.PI, camYaw: 0 },
  archive_core: { x: 30.5, z: -107.2, yaw: Math.PI, camYaw: 0 },
  fractured_reality: { x: 37.0, z: -136.5, yaw: Math.PI, camYaw: 0 },
  fracture_core: { x: 47.0, z: -180.0, yaw: Math.PI * 0.5, camYaw: Math.PI * 0.5 },
  stabilization_control: { x: 34.5, z: -207.5, yaw: Math.PI, camYaw: 0 },
  beyond_walls: { x: 34.0, z: -249.5, yaw: Math.PI, camYaw: 0 },
  transit_network: { x: 0.0, z: -319.0, yaw: Math.PI, camYaw: 0 },
  exterior_power: { x: 64.0, z: -336.0, yaw: Math.PI, camYaw: 0 },
  observation_platform: { x: 70.0, z: -358.0, yaw: Math.PI, camYaw: 0 },
  origin_gate: { x: 0, z: -47.5, yaw: Math.PI, camYaw: 0 },
  origin_chamber: { x: 0, z: -93.0, yaw: Math.PI, camYaw: 0 },
};

function isRendererSoftwareWebGL(renderer: THREE.WebGLRenderer): boolean {
  try {
    const gl = renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

function createRendererWithFallback(): THREE.WebGLRenderer {
  const attempts: THREE.WebGLRendererParameters[] = [
    { antialias: true, powerPreference: 'high-performance' },
    { antialias: false, powerPreference: 'default', failIfMajorPerformanceCaveat: false },
    { antialias: false, failIfMajorPerformanceCaveat: false },
  ];
  let lastError: unknown;
  for (const params of attempts) {
    try {
      return new THREE.WebGLRenderer(params);
    } catch (err) {
      lastError = err;
    }
  }
  const reason = lastError instanceof Error ? lastError.message : 'WebGL context creation failed';
  throw new Error(`WebGL is unavailable in this browser environment (${reason}).`);
}

function shortestAngleDiff(current: number, target: number): number {
  let diff = (target - current) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

export class GameEngine {
  private readonly container: HTMLElement;
  private readonly onHudUpdate: (state: GameHudState) => void;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly isSoftwareGl: boolean;
  private readonly materials: ReturnType<typeof createWorldMaterials>;
  private readonly assetManager = new AssetManager();
  private readonly collisions = new CollisionWorld();
  private readonly robot: RobotCharacter | RobotCharacterLegacy;
  private readonly world: ReturnType<typeof buildAbandonedWorld>;
  private readonly storySystem: StoryGameplaySystem;
  private readonly mapSystem = new MapSystem();
  private readonly discoveredMapIds = new Set<string>();
  private readonly allInteractables: InteractableTarget[] = [];
  private readonly sound = new SoundEffects();
  private readonly timer = new THREE.Timer();
  private readonly envRT?: THREE.WebGLRenderTarget;

  private hemisphereLight!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;

  private frameId = 0;
  private disposed = false;
  private resizeObserver: ResizeObserver | null = null;
  private mobilePortraitBlocked = false;

  // Input state
  private readonly keys: Record<string, boolean> = {};
  private pointerLocked = false;
  private mapOpen = false;
  private suppressNextUnlockPause = false;
  private isDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private hasInteractedOnce = false;
  private touchMoveX = 0;
  private touchMoveY = 0;
  private cameraTouchId: number | null = null;
  private lastTouchX = 0;
  private lastTouchY = 0;
  private touchDeviceDetected =
    typeof window !== 'undefined' &&
    ('ontouchstart' in window ||
      navigator.maxTouchPoints > 0 ||
      window.matchMedia?.('(pointer: coarse)').matches ||
      window.innerWidth < 768 ||
      (window.innerWidth <= 960 && window.innerHeight <= 520));

  // Game Flow & Narrative State
  private phase: GamePhase = 'menu';
  private previousActivePhase: 'tutorial' | 'gameplay' = 'tutorial';
  private settings: GameSettings = loadSettings();
  private savedGame: SaveData | null = null;
  private progress: QuestProgress = createInitialProgress();
  private timeState: TimeState = 'present';
  private chronoBlend = 0; // 0 = present, 1 = past
  private chronoCooldown = 0;
  private energyPulseCooldown = 0;
  private temporalScannerCooldown = 0;
  private temporalAnchorCooldown = 0;
  private magneticTetherCooldown = 0;
  private checkpoint: CheckpointId = 'awakening';
  private completedEndings: EndingChoice[] = [];
  private endingChoice: EndingChoice | null = null;
  private endingCompleted = false;
  private awakeningAnimationPending = false;
  private playTimeSeconds = 0;

  // Loading & Intro timers
  private loadingProgress = 0;
  private loadingAssetsCompleted = 0;
  private loadingAssetsDone = false;
  private loadingElapsed = 0;
  private loadingTargetPhase: 'intro' | 'resume' = 'intro';
  private introIndex = 0;
  private introSlideTimer = 0;

  // Tutorial progress trackers
  private tutorialStepIndex = 0;
  private tutLookAccum = 0;
  private tutMoveAccum = 0;
  private tutJumped = false;
  private tutInteracted = false;
  private tutChronoUsed = false;
  private tutPauseTested = false;

  // Magnetic carry & tether pull state
  private carriedMagnetObj: MagneticObjectEntry | null = null;
  private nearbyMagnetObj: MagneticObjectEntry | null = null;
  private nearbyTetherTarget: {
    anchor: MagneticTetherAnchor;
    inRange: boolean;
    blocked: boolean;
    distance: number;
  } | null = null;
  private tetherPullState: {
    anchor: MagneticTetherAnchor;
    startPos: THREE.Vector3;
    elapsed: number;
    duration: number;
  } | null = null;

  // Player physics state
  private readonly playerPos = new THREE.Vector3(0, groundHeightAt(0, 18) + 0.35, 18);
  private readonly playerVel = new THREE.Vector3(0, 0, 0);
  private playerYaw = Math.PI;
  private isGrounded = true;
  private coyoteTimer = 0;
  private jumpQueued = false;
  private outOfBounds = false;

  // Camera state
  private camYaw = 0;
  private camPitch = 0.34;
  private readonly camDist = 5.6;

  // Level & Cinematic progression
  private currentLevelId: LevelId = 'level1';
  private readonly discoveredAreaIds = new Set<string>();
  private readonly queuedAreaIds = new Set<string>();
  private readonly pendingAreaDiscoveries: LevelId[] = [];
  private areaTransition: { levelId: LevelId; elapsed: number } | null = null;
  private areaTransitionCooldown = 0;
  private activeCinematic: {
    kind: CinematicKind;
    ability?: AbilityUnlockKey;
    abilityPhase?: AbilityUnlockPhase;
    title: string;
    subtitle: string;
    body?: string;
    duration: number;
    elapsed: number;
    fromPos: THREE.Vector3;
    toPos: THREE.Vector3;
    fromLook: THREE.Vector3;
    toLook: THREE.Vector3;
  } | null = null;
  private readonly pendingCinematicShots: CinematicShot[] = [];
  private magnetAwakeningEffect: MagnetAwakeningEffect | null = null;
  private magnetUnlockDimFactor = 1;
  private pulseUnlockBurstFired = false;
  private pulseVfxGroup: THREE.Group | null = null;
  private pulsePrimaryRing: THREE.Mesh | null = null;
  private pulseSecondaryRing: THREE.Mesh | null = null;
  private pulseBurstPoints: THREE.Points | null = null;
  private pulseBurstPositions: Float32Array | null = null;
  private pulseVfxTimer = 0;
  private readonly pulseVfxDuration = 0.78;
  private readonly pulseVfxOrigin = new THREE.Vector3();
  private scanVfxGroup: THREE.Group | null = null;
  private scanPrimaryRing: THREE.Mesh | null = null;
  private scanSecondaryRing: THREE.Mesh | null = null;
  private scanBurstPoints: THREE.Points | null = null;
  private scanBurstPositions: Float32Array | null = null;
  private scanVfxTimer = 0;
  private readonly scanVfxDuration = 0.88;
  private endingCinematicTimer = 0;

  // Interaction & UI state
  private activeLog: { title: string; text: string } | null = null;
  private activeScanInspection: ScanInspectionHudState | null = null;
  private logTimer = 0;
  private checkpointNotice: string | null = null;
  private checkpointNoticeTimer = 0;
  private lastHudPush = 0;
  private lastObjectiveDirectionDegrees = 0;
  private lastObjectiveTargetKey: string | null = null;
  private lastNearbyId: string | null = null;
  private webglError: string | null = null;
  private mapDiscoveryNotice: string | null = null;
  private mapDiscoveryNoticeTimer = 0;
  private mapDiscoveryScanTimer = 0;

  public constructor(
    container: HTMLElement,
    onHudUpdate: (state: GameHudState) => void,
    options?: { useLegacyRobot?: boolean }
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;

    const saved = loadSavedGame();
    this.savedGame = saved;
    if (saved) {
      this.completedEndings = saved.completedEndings;
      saved.discoveredMapIds.forEach((id) => this.discoveredMapIds.add(id));
    }

    // Scene & Horizon-matched Cinematic Atmospheric Fog
    this.scene = new THREE.Scene();
    this.scene.background = _presentSkyColor.clone();
    this.scene.fog = new THREE.FogExp2(0x637d8c, 0.0108);

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(58, width / height, 0.15, 540);

    try {
      this.renderer = createRendererWithFallback();
    } catch (err) {
      this.webglError =
        err instanceof Error ? err.message : 'WebGL is unavailable in this browser environment.';
      throw err;
    }

    this.isSoftwareGl = isRendererSoftwareWebGL(this.renderer);
    this.renderer.setPixelRatio(this.getPixelRatio());
    this.renderer.setSize(width, height);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled =
      !this.isSoftwareGl && this.settings.graphicsQuality !== 'low' && this.settings.shadowsEnabled;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.outline = 'none';
    this.container.appendChild(this.renderer.domElement);

    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const roomEnv = new RoomEnvironment();
      this.envRT = pmrem.fromScene(roomEnv, 0.04);
      this.scene.environment = this.envRT.texture;
      roomEnv.dispose();
      pmrem.dispose();
    } catch {
      // Proceed cleanly with direct directional/hemisphere lighting if PMREM isn't supported
    }

    this.setupLighting();
    this.applySettings(this.settings, false, false);

    // Procedural materials, world, robot, and narrative gameplay system
    this.materials = createWorldMaterials(this.renderer);
    this.world = buildAbandonedWorld(this.materials, this.collisions, this.assetManager);
    this.world.setTimeState(this.timeState);
    this.scene.add(this.world.group);

    this.storySystem = new StoryGameplaySystem(
      this.materials,
      this.collisions,
      this.progress,
      {
        onStoryEvent: (title, description) => {
          this.showLog(title, description, 8.5);
        },
        onUnlockAbility: (ability) => {
          if (ability === 'chrono') {
            this.progress.chronoUnlocked = true;
          } else if (ability === 'magnetic') {
            this.progress.magneticArmUnlocked = true;
            this.triggerAbilityUnlockCinematic('magnetic');
          } else if (ability === 'pulse') {
            this.progress.energyPulseUnlocked = true;
            this.sound.playEnergyPulseUnlock();
            this.triggerAbilityUnlockCinematic('pulse');
          } else if (ability === 'scanner') {
            this.progress.temporalScannerUnlocked = true;
            this.sound.playTemporalScannerUnlock();
            this.triggerAbilityUnlockCinematic('scanner');
          } else if (ability === 'anchor') {
            this.progress.temporalAnchorUnlocked = true;
            this.sound.playTemporalAnchorUnlock();
            this.triggerAbilityUnlockCinematic('anchor');
          } else if (ability === 'tether') {
            this.progress.magneticTetherUnlocked = true;
            this.sound.playMagneticTetherUnlock();
            this.triggerAbilityUnlockCinematic('tether');
          }
          this.saveCurrentGame();
          this.pushHudState(true);
        },
        onCheckpointReached: (cp) => {
          this.checkpoint = cp;
          this.sound.vibrate('checkpoint');
          this.checkpointNotice = CHECKPOINT_LABELS[cp];
          this.checkpointNoticeTimer = 3.2;
          this.saveCurrentGame();
          this.pushHudState(true);
        },
        onMilestoneCue: (cue) => {
          this.sound.vibrate('story');
          if (
            cue === 'level1_exit' ||
            cue === 'railway_restored' ||
            cue === 'power_station_active' ||
            cue === 'forgotten_sector_open' ||
            cue === 'power_surge_open' ||
            cue === 'ps_turbine_restored' ||
            cue === 'ps_network_restored' ||
            cue === 'ps_reactor_stabilized' ||
            cue === 'ps_observatory_powered' ||
            cue === 'la_security_restored' ||
            cue === 'la_storage_powered' ||
            cue === 'la_memory_restored' ||
            cue === 'la_experiment_restored' ||
            cue === 'la_core_restored' ||
            cue === 'fr_entrance_restored' ||
            cue === 'fr_hall_restored' ||
            cue === 'fr_observatory_restored' ||
            cue === 'fr_bridge_restored' ||
            cue === 'fr_core_restored' ||
            cue === 'fr_stabilized' ||
            cue === 'bw_gate_restored' ||
            cue === 'bw_courtyard_restored' ||
            cue === 'bw_transit_restored' ||
            cue === 'bw_power_restored' ||
            cue === 'bw_observation_activated' ||
            cue === 'origin_gate_open'
          ) {
            this.triggerRobotAnimation('victory');
          }
          if (
            cue === 'railway_restored' ||
            cue === 'core1' ||
            cue === 'power_station_active' ||
            cue === 'forgotten_sector_open' ||
            cue === 'power_surge_open' ||
            cue === 'ps_turbine_restored' ||
            cue === 'ps_network_restored' ||
            cue === 'ps_reactor_stabilized' ||
            cue === 'ps_observatory_powered' ||
            cue === 'la_security_restored' ||
            cue === 'la_storage_powered' ||
            cue === 'la_memory_restored' ||
            cue === 'la_experiment_restored' ||
            cue === 'la_core_restored' ||
            cue === 'fr_entrance_restored' ||
            cue === 'fr_hall_restored' ||
            cue === 'fr_observatory_restored' ||
            cue === 'fr_bridge_restored' ||
            cue === 'fr_core_restored' ||
            cue === 'fr_stabilized' ||
            cue === 'bw_gate_restored' ||
            cue === 'bw_courtyard_restored' ||
            cue === 'bw_transit_restored' ||
            cue === 'bw_power_restored' ||
            cue === 'bw_observation_activated'
          ) {
            this.updateMusicMood();
          }
          if (cue === 'level1_exit') {
            this.triggerCinematicShot(
              'Facility Exit Unsealed',
              'The auxiliary circuit bridged time — Step north into Sector 4',
              new THREE.Vector3(0, 4.2, 16.5),
              new THREE.Vector3(0, 3.0, 12.2),
              new THREE.Vector3(0, 1.8, 11.2),
              new THREE.Vector3(0, 2.2, 2.0),
              2.4
            );
          } else if (cue === 'railway_restored') {
            this.triggerCinematicShot(
              'Sector 4 Railway Operational',
              'Freight interlock restored across time',
              new THREE.Vector3(-4, 4.8, 7.5),
              new THREE.Vector3(12, 5.5, 6.0),
              new THREE.Vector3(5, 1.5, -2.0),
              new THREE.Vector3(8, 1.4, -2.0),
              2.8
            );
          } else if (cue === 'core1') {
            this.triggerCinematicShot(
              'Intake Socket I Energized',
              'Substation conduit current surges toward the central turbine',
              new THREE.Vector3(-13.5, 4.0, -9.5),
              new THREE.Vector3(-18.5, 4.6, -13.2),
              new THREE.Vector3(-17.2, 1.2, -12.6),
              new THREE.Vector3(-22.6, 1.8, -17.3),
              1.9
            );
          } else if (cue === 'power_station_active' || cue === 'forgotten_sector_open') {
            this.progress.seenPowerActivation = true;
            this.triggerCinematicShot(
              'Substation 02 Online · Forgotten Sector Unlocked',
              'Auxiliary current unseals the subterranean Descent north-west of Substation 02',
              new THREE.Vector3(-21.5, 4.5, -17.5),
              new THREE.Vector3(-19.5, 4.6, -24.0),
              new THREE.Vector3(-20.4, 1.6, -17.5),
              new THREE.Vector3(-24.0, 1.8, -27.5),
              3.0
            );
          } else if (cue === 'power_surge_open') {
            this.triggerCinematicShot(
              'Subterranean Relay Reconnected · Power Surge Unlocked',
              'Power flows east toward the Central Power Generation Facility',
              new THREE.Vector3(-34.0, -0.4, -40.5),
              new THREE.Vector3(-18.0, 3.0, -42.0),
              new THREE.Vector3(-23.0, -0.5, -40.5),
              new THREE.Vector3(14.5, 1.6, -43.5),
              2.9
            );
          } else if (cue === 'ps_turbine_restored') {
            this.triggerCinematicShot(
              'Turbine Hall Restored',
              'Primary generators spin back online — East Electrical Network unsealed',
              new THREE.Vector3(56.5, 4.2, -45.0),
              new THREE.Vector3(66.5, 4.6, -42.5),
              new THREE.Vector3(63.0, 2.2, -47.0),
              new THREE.Vector3(72.0, 1.8, -43.0),
              2.6
            );
          } else if (cue === 'ps_network_restored') {
            this.triggerCinematicShot(
              'Electrical Network Synchronized',
              'High-voltage busbars energize the North Reactor Chamber',
              new THREE.Vector3(76.0, 4.2, -31.5),
              new THREE.Vector3(79.5, 4.8, -45.5),
              new THREE.Vector3(80.0, 1.8, -42.5),
              new THREE.Vector3(79.0, 2.2, -52.0),
              2.6
            );
          } else if (cue === 'ps_reactor_stabilized') {
            this.progress.seenPowerActivation = true;
            this.triggerCinematicShot(
              'Central Reactor Stabilized · Exit Relay Primed',
              'Use Energy Pulse near the West Exit Relay to unseal The Control Observatory',
              new THREE.Vector3(72.5, 4.4, -56.5),
              new THREE.Vector3(62.5, 4.2, -59.5),
              new THREE.Vector3(69.5, 2.4, -64.0),
              new THREE.Vector3(57.2, 1.6, -61.5),
              2.8
            );
          } else if (cue === 'ps_observatory_powered') {
            this.progress.seenPowerActivation = true;
            this.triggerCinematicShot(
              'Central Control Restored · The Living Archive Unlocked',
              'Power surges north — step through the Observatory bulkhead into Level 6',
              new THREE.Vector3(36.0, 5.2, -62.0),
              new THREE.Vector3(34.0, 5.2, -71.0),
              new THREE.Vector3(34.0, 4.2, -74.5),
              new THREE.Vector3(34.0, 4.2, -82.0),
              2.9
            );
          } else if (cue === 'la_core_restored') {
            this.triggerCinematicShot(
              'Main Archive Core Online',
              'Scan Damaged Research Recording 09-Delta west of the Core',
              new THREE.Vector3(36.5, 5.4, -96.5),
              new THREE.Vector3(32.0, 5.0, -94.0),
              new THREE.Vector3(30.5, 4.4, -100.0),
              new THREE.Vector3(25.6, 3.8, -101.2),
              2.7
            );
          } else if (cue === 'fr_observatory_restored') {
            this.triggerCinematicShot(
              'Temporal Observatory Online',
              'Astrolabe synchronized — unlock the Temporal Anchor Emitter near the west overlook',
              new THREE.Vector3(73.0, 5.4, -184.5),
              new THREE.Vector3(68.0, 5.6, -177.5),
              new THREE.Vector3(76.0, 4.8, -180.0),
              new THREE.Vector3(64.8, 3.8, -176.2),
              2.6
            );
          } else if (cue === 'fr_core_restored') {
            this.triggerCinematicShot(
              'Fracture Core Stabilized',
              'Containment stabilized — proceed north into The Stabilization Control',
              new THREE.Vector3(38.0, 5.8, -182.0),
              new THREE.Vector3(35.0, 5.8, -196.0),
              new THREE.Vector3(36.0, 4.8, -186.0),
              new THREE.Vector3(35.0, 4.4, -204.5),
              2.7
            );
          } else if (cue === 'fr_stabilized') {
            this.triggerCinematicShot(
              'Fractured Reality Stabilized · Sector 08 Unsealed',
              'North bulkhead unseals the exit ramp leading outside — BEYOND THE WALLS',
              new THREE.Vector3(34.0, 5.4, -210.0),
              new THREE.Vector3(34.0, 5.6, -225.0),
              new THREE.Vector3(34.0, 4.4, -228.0),
              new THREE.Vector3(34.0, 3.8, -248.0),
              3.0
            );
          } else if (cue === 'bw_gate_restored') {
            this.triggerCinematicShot(
              'Outer Gate Powered · Campus Ahead',
              'Perimeter barriers retract into the Overgrown Courtyard',
              new THREE.Vector3(34.0, 4.4, -256.0),
              new THREE.Vector3(34.0, 6.2, -264.0),
              new THREE.Vector3(34.0, 3.8, -270.0),
              new THREE.Vector3(14.0, 3.4, -292.0),
              2.6
            );
          } else if (cue === 'bw_observation_activated' || cue === 'origin_gate_open') {
            this.progress.seenPowerActivation = true;
            this.triggerCinematicShot(
              'External Signal Recovered · Origin Gate Open',
              'Level 9 threshold unsealed north; West Skybridge opens the route south to The Origin',
              new THREE.Vector3(68.0, 12.0, -393.0),
              new THREE.Vector3(64.0, 13.5, -396.5),
              new THREE.Vector3(79.0, 11.0, -400.0),
              new THREE.Vector3(68.0, 11.2, -408.0),
              3.2
            );
          }
        },
        onTriggerEnding: () => {
          this.enterEndingPhase();
        },
        onPuzzleSolvedSound: () => {
          this.sound.playPuzzleSolved();
          this.sound.vibrate('puzzle');
        },
        onMachineStartupSound: () => {
          this.sound.playMachineStartup();
        },
        onElectricalSurgeSound: () => {
          this.sound.playElectricalSurge();
        },
      }
    );
    this.storySystem.bindSceneWorld(this.world.group);
    this.storySystem.setTouchMode(this.isTouchUiActive());
    this.scene.add(this.storySystem.root);

    // Wire story hooks into existing world terminals cleanly
    for (const item of this.world.interactables) {
      const originalOnActivate = item.onActivate;
      if (item.id === 'awakening-pod') {
        item.onActivate = () => {
          originalOnActivate?.();
          if (!this.progress.chronoUnlocked) {
            this.progress.chronoUnlocked = true;
            this.sound.playMachineStartup();
            this.showLog(
              'Chrono-Anchor Synced',
              this.isTouchUiActive()
                ? 'Unit R-07 recovered the Temporal Anchor module. Tap Chrono to shift into the Past and restore the Facility Exit breaker.'
                : 'Unit R-07 recovered the Temporal Anchor module. Press [R] to shift into the Past and restore the Facility Exit breaker.'
            );
          }
          if (this.phase === 'tutorial' && this.currentTutorialStep() === 'interact') {
            this.tutInteracted = true;
          }
          this.saveCurrentGame();
          this.pushHudState(true);
        };
      } else if (item.id === 'rail-switch') {
        item.onActivate = () => {
          originalOnActivate?.();
          this.progress.inspectedRailTerminal = true;
          this.showLog(
            'Sector 4 Freight Line · Temporal Trace Detected',
            this.isTouchUiActive()
              ? 'Manifest shows Engineer Vance dropped a Magnetic Torque Spanner near the south cargo yard before shutdown. Tap Chrono to intervene in the Past.'
              : 'Manifest shows Engineer Vance dropped a Magnetic Torque Spanner near the south cargo yard before shutdown. Activate Chrono-Anchor [R] to intervene in the Past.'
          );
          this.saveCurrentGame();
          this.pushHudState(true);
        };
      } else if (item.id === 'power-station-console') {
        item.onActivate = () => {
          originalOnActivate?.();
          if (!this.progress.core1Placed) {
            this.showLog(
              'Substation 02 Relay',
              this.isTouchUiActive()
                ? 'Intake Socket I is offline. Clear the crate blocking Socket I and tap Magnet to insert Power Core I.'
                : 'Intake Socket I is offline. Clear the crate blocking Socket I and use Magnetic Arm [F] to insert Power Core I.'
            );
          } else if (!this.progress.pulledPastValve) {
            this.showLog(
              'Substation 02 Diagnostic',
              this.isTouchUiActive()
                ? 'Main coolant loop is corroded and seized in the Present. Tap Chrono to open the bypass valve in the Past!'
                : 'Main coolant loop is corroded and seized in the Present. Use Chrono-Anchor [R] to open the bypass valve in the Past!'
            );
          }
          this.saveCurrentGame();
          this.pushHudState(true);
        };
      } else if (item.id === 'origin-gate-console') {
        item.onActivate = () => {
          originalOnActivate?.();
          if (this.progress.originGateOpened) {
            this.showLog(
              'Origin Access Gate · UNLOCKED',
              'All harmonic relays online. Step through the open gate to interface with The Origin Archive Core.'
            );
          }
          this.saveCurrentGame();
          this.pushHudState(true);
        };
      }
      this.allInteractables.push(item);
    }

    for (const item of this.storySystem.interactables) {
      this.allInteractables.push(item);
    }

    this.robot = options?.useLegacyRobot
      ? new RobotCharacterLegacy(this.materials)
      : new RobotCharacter(this.materials, this.assetManager, {
          castShadow: !this.isSoftwareGl && this.settings.shadowsEnabled,
        });
    this.robot.root.position.copy(this.playerPos);
    this.robot.root.rotation.y = this.playerYaw;
    this.scene.add(this.robot.root);
    this.initEnergyPulseVfx();
    this.initTemporalScanVfx();

    this.computeDesiredCamera(_currentLookTarget, _currentCamPos);
    this.camera.position.copy(_currentCamPos);
    this.camera.lookAt(_currentLookTarget);

    if (!this.isSoftwareGl) {
      try {
        this.renderer.compile(this.scene, this.camera);
      } catch {
        // Fallback to per-frame shader compilation if upfront compile fails
      }
    }

    this.bindEvents();
    this.pushHudState(true);
    this.timer.connect(document);
    this.timer.reset();
    this.startLoop();
  }

  private setupLighting() {
    this.hemisphereLight = new THREE.HemisphereLight(0xb5d9eb, 0x364238, 0.82);
    this.hemisphereLight.position.set(0, 60, 0);
    this.scene.add(this.hemisphereLight);

    this.sunLight = new THREE.DirectionalLight(0xffdfb0, 2.05);
    this.sunLight.position.set(34, 54, -4);
    this.sunLight.target.position.set(-14, 0, -40);
    this.scene.add(this.sunLight.target);
    this.sunLight.castShadow = !this.isSoftwareGl && this.settings.shadowsEnabled;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 210;
    const d = 88;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.022;
    this.scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight(0x63d8ff, 0.65);
    this.rimLight.position.set(-18, 28, -90);
    this.scene.add(this.rimLight);
  }

  private bindEvents() {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('orientationchange', this.handleResize);
    window.visualViewport?.addEventListener('resize', this.handleResize);
    document.addEventListener('fullscreenchange', this.handleResize);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(this.handleResize);
      this.resizeObserver.observe(this.container);
    }
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    window.addEventListener('touchstart', this.handleGlobalFirstTouch, { passive: true });
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
    document.addEventListener('mousemove', this.handleMouseMove);
    window.addEventListener('mouseup', this.handleMouseUp);

    const canvas = this.renderer.domElement;
    canvas.addEventListener('mousedown', this.handleCanvasMouseDown);
    canvas.addEventListener('touchstart', this.handleCanvasTouchStart, { passive: false });
    canvas.addEventListener('touchmove', this.handleCanvasTouchMove, { passive: false });
    canvas.addEventListener('touchend', this.handleCanvasTouchEnd, { passive: false });
    canvas.addEventListener('touchcancel', this.handleCanvasTouchEnd, { passive: false });
    canvas.addEventListener('webglcontextlost', this.handleContextLost);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored);
  }

  private unbindEvents() {
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('orientationchange', this.handleResize);
    window.visualViewport?.removeEventListener('resize', this.handleResize);
    document.removeEventListener('fullscreenchange', this.handleResize);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    window.removeEventListener('touchstart', this.handleGlobalFirstTouch);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
    document.removeEventListener('mousemove', this.handleMouseMove);
    window.removeEventListener('mouseup', this.handleMouseUp);

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('mousedown', this.handleCanvasMouseDown);
    canvas.removeEventListener('touchstart', this.handleCanvasTouchStart);
    canvas.removeEventListener('touchmove', this.handleCanvasTouchMove);
    canvas.removeEventListener('touchend', this.handleCanvasTouchEnd);
    canvas.removeEventListener('touchcancel', this.handleCanvasTouchEnd);
    canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);
  }

  private exitPointerLock() {
    this.isDragging = false;
    this.cameraTouchId = null;
    if (document.pointerLockElement === this.renderer.domElement) {
      this.suppressNextUnlockPause = true;
      document.exitPointerLock?.();
    }
    this.pointerLocked = false;
  }

  private clearKeys() {
    for (const k of Object.keys(this.keys)) {
      this.keys[k] = false;
    }
    this.touchMoveX = 0;
    this.touchMoveY = 0;
    this.cameraTouchId = null;
    this.jumpQueued = false;
  }

  // ===========================================================================
  // PUBLIC FLOW CONTROLS (Menu, Loading, Intro, Tutorial, Pause, Ending, Settings)
  // ===========================================================================

  public attachIntroVideo(video: HTMLVideoElement) {
    this.sound.attachIntroVideo(video);
  }

  public detachIntroVideo(video: HTMLVideoElement) {
    this.sound.detachIntroVideo(video);
  }

  public completeStartupIntro() {
    this.sound.finishIntroVideo();
    this.sound.startMusic('menu');
  }

  public unlockAudio() {
    this.sound.unlockAudio();
  }

  public startNewGame() {
    this.finishMagnetUnlockCinematic(false);
    this.pendingCinematicShots.length = 0;
    this.sound.playMenuClick();
    this.sound.startMusic('awakening');
    this.resetAreaDiscoverySession();
    this.progress = createInitialProgress();
    this.discoveredMapIds.clear();
    this.mapSystem.getInitialDiscoveryIds('level1').forEach((id) => this.discoveredMapIds.add(id));
    this.mapDiscoveryNotice = null;
    this.mapOpen = false;
    this.timeState = 'present';
    this.world.setTimeState(this.timeState);
    this.chronoBlend = 0;
    this.chronoCooldown = 0;
    this.energyPulseCooldown = 0;
    this.temporalScannerCooldown = 0;
    this.temporalAnchorCooldown = 0;
    this.magneticTetherCooldown = 0;
    this.tetherPullState = null;
    this.nearbyTetherTarget = null;
    this.pulseVfxTimer = 0;
    if (this.pulseVfxGroup) this.pulseVfxGroup.visible = false;
    this.scanVfxTimer = 0;
    if (this.scanVfxGroup) this.scanVfxGroup.visible = false;
    this.checkpoint = 'awakening';
    this.currentLevelId = 'level1';
    this.activeCinematic = null;
    this.endingChoice = null;
    this.endingCompleted = false;
    this.awakeningAnimationPending = true;
    this.endingCinematicTimer = 0;
    this.playTimeSeconds = 0;
    this.activeLog = null;
    this.activeScanInspection = null;
    this.checkpointNotice = null;
    this.checkpointNoticeTimer = 0;
    this.carriedMagnetObj = null;
    this.setRobotCarrying(false);
    for (const item of this.allInteractables) {
      item.activated = false;
    }
    this.storySystem.resetObjects();
    this.storySystem.setState(this.timeState, this.progress);
    this.spawnAtCheckpoint('awakening');
    this.beginLoading('intro');
  }

  public continueSavedGame() {
    this.finishMagnetUnlockCinematic(false);
    this.pendingCinematicShots.length = 0;
    const saved = loadSavedGame();
    this.savedGame = saved;
    if (!saved) {
      this.startNewGame();
      return;
    }
    this.sound.playMenuClick();
    this.resetAreaDiscoverySession();
    this.progress = { ...createInitialProgress(), ...saved.progress };
    this.discoveredMapIds.clear();
    saved.discoveredMapIds.forEach((id) => this.discoveredMapIds.add(id));
    if (this.discoveredMapIds.size === 0) {
      const initialLevel: LevelId =
        saved.checkpoint === 'railway'
          ? 'level2'
          : saved.checkpoint === 'substation'
            ? 'level3'
            : saved.checkpoint === 'forgotten_sector' || saved.checkpoint === 'forgotten_terminal'
              ? 'level4'
              : saved.checkpoint === 'power_surge' || saved.checkpoint === 'reactor_chamber'
                ? 'level5'
                : saved.checkpoint === 'living_archive' || saved.checkpoint === 'archive_core'
                  ? 'level6'
                  : saved.checkpoint === 'fractured_reality' ||
                      saved.checkpoint === 'fracture_core' ||
                      saved.checkpoint === 'stabilization_control'
                    ? 'level7'
                    : saved.checkpoint === 'beyond_walls' ||
                        saved.checkpoint === 'transit_network' ||
                        saved.checkpoint === 'exterior_power' ||
                        saved.checkpoint === 'observation_platform'
                      ? 'level8'
                      : saved.checkpoint === 'origin_gate' || saved.checkpoint === 'origin_chamber'
                        ? 'origin'
                        : 'level1';
      this.mapSystem.getInitialDiscoveryIds(initialLevel).forEach((id) => this.discoveredMapIds.add(id));
    }
    this.mapOpen = false;
    // Ensure saves created prior to Level 4/5/6/7/8 expansions migrate safely
    if (this.progress.inspectedRailTerminal || this.progress.railwayOperational) {
      this.progress.awakeningBridgeActivated = true;
      this.progress.seenRailwayView = true;
    }
    if (this.progress.core1Placed || this.progress.core2Placed) {
      this.progress.seenSubstationView = true;
    }
    if (this.progress.core2Placed) {
      this.progress.forgottenSectorUnlocked = true;
    }
    if (this.progress.fsTerminalActivated) {
      this.progress.forgottenSectorCompleted = true;
      this.progress.psApproachUnlocked = true;
    }
    if (this.progress.psReactorStabilized) {
      this.progress.energyPulseUnlocked = true;
    }
    if (this.progress.psObservatoryPowered) {
      this.progress.powerSurgeCompleted = true;
      this.progress.laEntranceUnlocked = true;
    }
    if (this.progress.laRecordingReconstructed || this.progress.livingArchiveCompleted) {
      this.progress.frEntranceUnlocked = true;
    }
    if (this.progress.fracturedRealityCompleted) {
      this.progress.level8GateOpened = true;
    }
    if (this.progress.enteredOriginChamber) {
      this.progress.forgottenSectorCompleted = true;
      this.progress.fsTerminalActivated = true;
      this.progress.psApproachUnlocked = true;
      this.progress.psReactorStabilized = true;
      this.progress.energyPulseUnlocked = true;
      this.progress.psObservatoryPowered = true;
      this.progress.powerSurgeCompleted = true;
      this.progress.laEntranceUnlocked = true;
      this.progress.temporalScannerUnlocked = true;
      this.progress.laRecordingReconstructed = true;
      this.progress.livingArchiveCompleted = true;
      this.progress.frEntranceUnlocked = true;
      this.progress.temporalAnchorUnlocked = true;
      this.progress.frCoreRestored = true;
      this.progress.fracturedRealityCompleted = true;
      this.progress.level8GateOpened = true;
      this.progress.magneticTetherUnlocked = true;
      this.progress.bwObservationActivated = true;
      this.progress.beyondWallsCompleted = true;
      this.progress.level9GateOpened = true;
      this.progress.originGateOpened = true;
      this.progress.seenOriginGateView = true;
    } else if (!this.progress.beyondWallsCompleted) {
      this.progress.originGateOpened = false;
      if (saved.checkpoint === 'origin_gate') {
        saved.checkpoint = this.progress.fracturedRealityCompleted
          ? 'beyond_walls'
          : this.progress.frEntranceUnlocked
            ? 'fractured_reality'
            : this.progress.laEntranceUnlocked
              ? 'living_archive'
              : this.progress.psApproachUnlocked
                ? 'power_surge'
                : this.progress.core2Placed
                  ? 'forgotten_sector'
                  : 'substation';
      }
    }
    this.timeState = saved.timeState;
    this.world.setTimeState(this.timeState);
    this.chronoBlend = this.timeState === 'past' ? 1 : 0;
    this.chronoCooldown = 0;
    this.energyPulseCooldown = 0;
    this.temporalScannerCooldown = 0;
    this.temporalAnchorCooldown = 0;
    this.magneticTetherCooldown = 0;
    this.tetherPullState = null;
    this.nearbyTetherTarget = null;
    this.pulseVfxTimer = 0;
    if (this.pulseVfxGroup) this.pulseVfxGroup.visible = false;
    this.scanVfxTimer = 0;
    if (this.scanVfxGroup) this.scanVfxGroup.visible = false;
    this.activeScanInspection = null;
    this.checkpoint = saved.checkpoint;
    this.completedEndings = saved.completedEndings;
    this.playTimeSeconds = saved.playTimeSeconds;
    this.endingChoice = null;
    this.endingCompleted = false;
    this.awakeningAnimationPending = false;
    this.endingCinematicTimer = 0;
    this.activeCinematic = null;
    this.carriedMagnetObj = null;
    this.setRobotCarrying(false);
    for (const item of this.allInteractables) {
      item.activated = saved.discoveredIds.includes(item.id);
    }
    this.storySystem.resetObjects();
    this.storySystem.setState(this.timeState, this.progress);
    this.spawnAtCheckpoint(this.checkpoint);
    this.currentLevelId = this.computeLevelId();
    this.previousActivePhase = saved.phase;
    this.beginLoading('resume');
  }

  private beginLoading(target: 'intro' | 'resume') {
    this.exitPointerLock();
    this.clearKeys();
    this.phase = 'loading';
    this.loadingTargetPhase = target;
    this.loadingProgress = 0;
    this.loadingAssetsCompleted = 0;
    this.loadingAssetsDone = false;
    this.loadingElapsed = 0;
    this.pushHudState(true);

    // Preload any optional GLB assets with a hard cap so missing/slow network URLs never stall gameplay
    let timeoutId: number | undefined;
    const timeoutPromise = new Promise<void>((resolve) => {
      timeoutId = window.setTimeout(resolve, 1200);
    });
    const updateProgress = () => {
      if (this.disposed) return;
      const statuses = this.assetManager.getAllStatuses();
      let completed = 0;
      for (const { status } of statuses) {
        if (status === 'loaded' || status === 'missing' || status === 'error') completed += 1;
      }
      this.loadingProgress =
        MODEL_ASSET_TOTAL > 0 ? Math.min(1, completed / MODEL_ASSET_TOTAL) : 1;
      this.loadingAssetsCompleted = completed;
      this.pushHudState(true);
    };
    const unsubscribeProgress = this.assetManager.onProgress(updateProgress);
    updateProgress();
    const preloadPromise = this.assetManager.preloadAll().catch((error: unknown) => {
      console.error('[RE:ASSEMBLE] Optional model preloading failed:', error);
    });

    void Promise.race([preloadPromise, timeoutPromise]).finally(() => {
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
      unsubscribeProgress();
      if (this.disposed) return;
      updateProgress();
      if (!this.isSoftwareGl) {
        try {
          this.renderer.compile(this.scene, this.camera);
        } catch (error) {
          console.warn('[RE:ASSEMBLE] Shader warm-up failed; rendering will continue:', error);
        }
      }
      this.loadingAssetsDone = true;
      this.pushHudState(true);
    });
  }

  public skipIntro() {
    if (this.phase !== 'intro') return;
    this.sound.playMenuClick();
    this.enterTutorial();
  }

  public nextIntroSlide() {
    if (this.phase !== 'intro') return;
    this.sound.playMenuClick();
    if (this.introIndex + 1 < INTRO_SLIDES.length) {
      this.introIndex += 1;
      this.introSlideTimer = 0;
      this.sound.playIntroPulse(this.introIndex);
      this.pushHudState(true);
    } else {
      this.enterTutorial();
    }
  }

  private enterTutorial() {
    this.phase = 'tutorial';
    if (this.awakeningAnimationPending) {
      this.triggerRobotAnimation('awakening');
      this.awakeningAnimationPending = false;
    }
    this.previousActivePhase = 'tutorial';
    this.tutorialStepIndex = 0;
    this.tutLookAccum = 0;
    this.tutMoveAccum = 0;
    this.tutJumped = false;
    this.tutInteracted = false;
    this.tutChronoUsed = false;
    this.tutPauseTested = false;
    this.currentLevelId = 'level1';
    this.spawnAtCheckpoint('awakening');
    this.queueAreaDiscovery('level1');
    this.updateMusicMood();
    this.showLog(
      'Diagnostics Online · Level 1',
      'Complete calibration on the Awakening Pad, then read Terminal 07 and restore the Facility Exit.'
    );
    this.saveCurrentGame();
    this.pushHudState(true);
  }

  private findBestTetherTarget(): {
    anchor: MagneticTetherAnchor;
    inRange: boolean;
    blocked: boolean;
    distance: number;
  } | null {
    if (!this.progress.magneticTetherUnlocked || !this.storySystem) return null;

    _chestOrigin.set(this.playerPos.x, this.playerPos.y + 0.95, this.playerPos.z);
    this.camera.getWorldDirection(_cameraForward);

    let bestValid: { anchor: MagneticTetherAnchor; inRange: boolean; blocked: boolean; distance: number; score: number } | null = null;
    let bestBlocked: { anchor: MagneticTetherAnchor; inRange: boolean; blocked: boolean; distance: number; score: number } | null = null;
    let bestOutRange: { anchor: MagneticTetherAnchor; inRange: boolean; blocked: boolean; distance: number; score: number } | null = null;

    for (let i = 0; i < this.storySystem.tetherAnchors.length; i++) {
      const anchor = this.storySystem.tetherAnchors[i];
      if (!anchor.isAvailable()) continue;
      const dist = _chestOrigin.distanceTo(anchor.anchorPos);
      if (dist < 2.2 || dist > anchor.maxRange + 12.0) continue;

      _tetherDir.copy(anchor.anchorPos).sub(_chestOrigin).normalize();
      const dot = _tetherDir.dot(_cameraForward);
      const inRange = dist <= anchor.maxRange;
      const blocked = inRange && !this.collisions.hasLineOfSight(_chestOrigin, anchor.anchorPos, 0.5);
      const score = dot * 2.0 - dist / Math.max(1, anchor.maxRange);

      if (inRange && !blocked) {
        if (!bestValid || score > bestValid.score) {
          bestValid = { anchor, inRange: true, blocked: false, distance: dist, score };
        }
      } else if (inRange && blocked) {
        if (!bestBlocked || score > bestBlocked.score) {
          bestBlocked = { anchor, inRange: true, blocked: true, distance: dist, score };
        }
      } else {
        if (!bestOutRange || score > bestOutRange.score) {
          bestOutRange = { anchor, inRange: false, blocked: false, distance: dist, score };
        }
      }
    }

    const chosen = bestValid ?? bestBlocked ?? bestOutRange;
    if (!chosen) return null;
    return {
      anchor: chosen.anchor,
      inRange: chosen.inRange,
      blocked: chosen.blocked,
      distance: chosen.distance,
    };
  }

  public activateMagneticTether() {
    if (
      this.areaTransition ||
      this.activeCinematic?.kind === 'abilityUnlock' ||
      this.mapOpen ||
      this.tetherPullState ||
      this.outOfBounds ||
      (this.phase !== 'tutorial' && this.phase !== 'gameplay')
    ) return;
    if (!this.progress.magneticTetherUnlocked || this.magneticTetherCooldown > 0) return;

    const target = this.findBestTetherTarget();
    if (!target) {
      this.sound.playMagneticTether(true);
      this.showLog(
        'No Tether Anchor Nearby',
        'Approach an elevated cliffside tether anchor and aim directly toward it.',
        3.2
      );
      return;
    }
    if (!target.inRange) {
      this.sound.playMagneticTether(true);
      this.showLog(
        'Out of Tether Range',
        `Move closer to ${target.anchor.label} (${target.distance.toFixed(1)}m away; max ${target.anchor.maxRange.toFixed(0)}m).`,
        3.2
      );
      return;
    }
    if (target.blocked) {
      this.sound.playMagneticTether(true);
      this.showLog(
        'Tether Path Obstructed',
        'Line of sight to the cyan tether anchor is blocked. Step into clear view and try again.',
        3.2
      );
      return;
    }

    if (this.carriedMagnetObj) {
      this.dropCarriedObject(false);
    }

    this.magneticTetherCooldown = 1.15;
    this.isGrounded = false;
    this.jumpQueued = false;
    this.playerVel.set(0, 0, 0);
    this.tetherPullState = {
      anchor: target.anchor,
      startPos: this.playerPos.clone(),
      elapsed: 0,
      duration: Math.max(0.42, Math.min(0.88, target.distance * 0.042)),
    };
    this.triggerRobotAnimation('tether');
    this.sound.playMagneticTether(false);
    this.sound.vibrate('tether');
    this.pushHudState(true);
  }

  public skipTutorial() {
    this.sound.playMenuClick();
    this.progress.tutorialCompleted = true;
    this.progress.chronoUnlocked = true;
    this.queueAreaDiscovery(this.currentLevelId);
    this.phase = 'gameplay';
    this.previousActivePhase = 'gameplay';
    this.updateMusicMood();
    this.saveCurrentGame();
    this.showLog(
      'Level 1 · The Awakening',
      this.isTouchUiActive()
        ? 'Tap Chrono to shift to the Past, then tap Use on the Facility Exit Breaker to open the way north.'
        : 'Shift to the Past [R] to activate the Facility Exit Breaker [E] and open the way north.'
    );
    this.pushHudState(true);
  }

  public previousTutorialStep() {
    if (this.phase !== 'tutorial' || this.tutorialStepIndex <= 0) return;
    this.tutorialStepIndex -= 1;
    this.sound.playMenuClick();
    this.pushHudState(true);
  }

  public nextTutorialStep() {
    if (
      this.phase !== 'tutorial' ||
      this.tutorialStepIndex >= TUTORIAL_ORDER.length - 1 ||
      !this.isCurrentTutorialStepComplete()
    ) return;
    this.tutorialStepIndex += 1;
    this.sound.playTutorialAdvance();
    this.pushHudState(true);
  }

  public pauseGame() {
    if (this.areaTransition || (this.phase !== 'tutorial' && this.phase !== 'gameplay')) return;
    this.previousActivePhase = this.phase;
    if (this.phase === 'tutorial' && this.currentTutorialStep() === 'pause') {
      this.tutPauseTested = true;
    }
    this.exitPointerLock();
    this.mapOpen = false;
    this.clearKeys();
    this.phase = 'paused';
    this.pushHudState(true);
  }

  public resumeGame() {
    if (this.phase !== 'paused') return;
    this.sound.playMenuClick();
    this.mapOpen = false;
    if (this.previousActivePhase === 'tutorial' && this.tutPauseTested) {
      this.progress.tutorialCompleted = true;
      this.progress.chronoUnlocked = true;
      this.phase = 'gameplay';
      this.previousActivePhase = 'gameplay';
      this.sound.playPuzzleSolved();
      this.updateMusicMood();
      this.saveCurrentGame();
      this.showLog(
        'Calibration Complete · Level 1 Objective',
        this.isTouchUiActive()
          ? 'Tap Chrono inside the Awakening Bay to shift to the Past and tap Use on the Auxiliary Exit Breaker.'
          : 'Shift to the Past [R] inside the Awakening Bay to activate the Auxiliary Exit Breaker [E].'
      );
    } else {
      this.phase = this.previousActivePhase;
      this.updateMusicMood();
    }
    this.pushHudState(true);
  }

  public returnToMainMenu() {
    this.finishMagnetUnlockCinematic(false);
    this.pendingCinematicShots.length = 0;
    this.sound.playMenuClick();
    this.areaTransition = null;
    this.areaTransitionCooldown = 0;
    this.pendingAreaDiscoveries.length = 0;
    this.queuedAreaIds.clear();
    this.exitPointerLock();
    this.mapOpen = false;
    this.clearKeys();
    this.activeCinematic = null;
    if (this.phase === 'gameplay' || this.phase === 'tutorial' || this.phase === 'paused') {
      this.saveCurrentGame();
    }
    this.storySystem.setEndingVisualState(null);
    this.phase = 'menu';
    this.sound.startMusic('menu');
    this.pushHudState(true);
  }

  public respawnAtCheckpoint() {
    this.sound.playMenuClick();
    this.dropCarriedObject(true);
    this.spawnAtCheckpoint(this.checkpoint);
    this.currentLevelId = this.computeLevelId();
    if (this.phase === 'paused') {
      this.phase = this.previousActivePhase;
    }
    this.pushHudState(true);
  }

  public restartLevel() {
    this.finishMagnetUnlockCinematic(false);
    this.pendingCinematicShots.length = 0;
    this.sound.playMenuClick();
    this.dropCarriedObject(true);
    this.progress = createInitialProgress();
    this.discoveredMapIds.clear();
    this.mapSystem.getInitialDiscoveryIds('level1').forEach((id) => this.discoveredMapIds.add(id));
    this.mapDiscoveryNotice = null;
    this.mapOpen = false;
    this.progress.tutorialCompleted = true;
    this.progress.chronoUnlocked = true;
    this.timeState = 'present';
    this.world.setTimeState(this.timeState);
    this.chronoBlend = 0;
    this.chronoCooldown = 0;
    this.energyPulseCooldown = 0;
    this.temporalScannerCooldown = 0;
    this.temporalAnchorCooldown = 0;
    this.magneticTetherCooldown = 0;
    this.tetherPullState = null;
    this.nearbyTetherTarget = null;
    this.pulseVfxTimer = 0;
    if (this.pulseVfxGroup) this.pulseVfxGroup.visible = false;
    this.scanVfxTimer = 0;
    if (this.scanVfxGroup) this.scanVfxGroup.visible = false;
    this.activeScanInspection = null;
    this.checkpoint = 'awakening';
    this.currentLevelId = 'level1';
    this.queueAreaDiscovery('level1');
    this.activeCinematic = null;
    this.endingChoice = null;
    this.endingCompleted = false;
    this.awakeningAnimationPending = false;
    this.endingCinematicTimer = 0;
    for (const item of this.allInteractables) {
      item.activated = false;
    }
    this.storySystem.resetObjects();
    this.storySystem.setState(this.timeState, this.progress);
    this.spawnAtCheckpoint('awakening');
    this.triggerRobotAnimation('awakening');
    this.phase = 'gameplay';
    this.previousActivePhase = 'gameplay';
    this.updateMusicMood();
    this.saveCurrentGame();
    this.showLog(
      'Campaign Reset · Level 1',
      this.isTouchUiActive()
        ? 'Unit R-07 reinitialized at the Awakening Pad. Tap Chrono to shift to the Past and unseal the Facility Exit.'
        : 'Unit R-07 reinitialized at the Awakening Pad. Shift to the Past [R] to unseal the Facility Exit.'
    );
    this.pushHudState(true);
  }

  public restartPlayer() {
    this.respawnAtCheckpoint();
  }

  public chooseEnding(choice: EndingChoice) {
    if (this.phase !== 'ending') return;
    this.endingChoice = choice;
    this.endingCompleted = true;
    this.triggerRobotAnimation('victory');
    this.sound.playEndingTheme(choice);
    if (!this.completedEndings.includes(choice)) {
      this.completedEndings.push(choice);
    }
    this.storySystem.setEndingVisualState(choice);
    this.phase = 'ending_cinematic';
    this.endingCinematicTimer = 0;
    this.saveCurrentGame();
    this.pushHudState(true);
  }

  public finishEndingCinematic() {
    if (this.phase !== 'ending_cinematic') return;
    this.sound.playMenuClick();
    this.phase = 'campaign_complete';
    this.pushHudState(true);
  }

  public skipCinematicShot() {
    if (!this.activeCinematic) return;
    if (this.activeCinematic.kind === 'abilityUnlock') return;
    this.activeCinematic = null;
    this.startNextQueuedCinematicShot();
  }

  public applySettings(next: GameSettings, persist = true, notify = true) {
    const qualityChanged = this.settings.graphicsQuality !== next.graphicsQuality;
    this.settings = { ...next };
    this.storySystem?.setTouchMode(this.isTouchUiActive());
    this.sound.syncSettings(this.settings);
    const enableShadows =
      !this.isSoftwareGl && this.settings.graphicsQuality !== 'low' && this.settings.shadowsEnabled;
    if (this.renderer) {
      if (qualityChanged) {
        this.renderer.setPixelRatio(this.getPixelRatio());
        this.renderer.setSize(
          Math.max(1, this.container.clientWidth),
          Math.max(1, this.container.clientHeight)
        );
      }
      this.renderer.shadowMap.enabled = enableShadows;
    }
    if (this.sunLight) {
      this.sunLight.castShadow = enableShadows;
    }
    if (persist) {
      saveSettings(this.settings);
    }
    if (notify) {
      this.pushHudState(true);
    }
  }

  public toggleSound(): boolean {
    this.applySettings({
      ...this.settings,
      soundEnabled: !this.settings.soundEnabled,
    });
    return this.settings.soundEnabled;
  }

  public clearSavedProgress() {
    this.sound.playMenuClick();
    if (clearSavedGame()) this.savedGame = null;
    this.pushHudState(true);
  }

  private getPixelRatio(): number {
    if (this.isSoftwareGl || this.settings.graphicsQuality === 'low') return 1;
    const maxRatio = this.settings.graphicsQuality === 'high' ? 2 : 1.5;
    return Math.min(window.devicePixelRatio || 1, maxRatio);
  }

  public toggleMap() {
    if (
      this.areaTransition ||
      this.activeCinematic?.kind === 'abilityUnlock' ||
      (this.phase !== 'tutorial' && this.phase !== 'gameplay')
    ) return;
    this.mapOpen = !this.mapOpen;
    if (this.mapOpen) {
      this.exitPointerLock();
      this.clearKeys();
    }
    this.pushHudState(true);
  }

  public closeMap() {
    if (!this.mapOpen) return;
    this.mapOpen = false;
    this.pushHudState(true);
  }

  public requestPointerLock() {
    if (this.areaTransition || (this.phase !== 'tutorial' && this.phase !== 'gameplay')) return;
    this.hasInteractedOnce = true;
    try {
      const res = this.renderer.domElement.requestPointerLock?.() as unknown as Promise<void> | undefined;
      if (res && typeof res.catch === 'function') {
        res.catch(() => {});
      }
    } catch {
      // Fallback drag remains functional
    }
    this.pushHudState(true);
  }

  public dismissLog() {
    this.activeLog = null;
    this.logTimer = 0;
    this.pushHudState(true);
  }

  public activateChronoAnchor() {
    if (
      this.areaTransition ||
      this.activeCinematic?.kind === 'abilityUnlock' ||
      (this.phase !== 'tutorial' && this.phase !== 'gameplay')
    ) return;
    if (!this.progress.chronoUnlocked) {
      this.showLog(
        'Chrono-Anchor Locked',
        this.isTouchUiActive()
          ? 'Inspect the Awakening Relay Pod (tap Use) first to synchronize your temporal anchor.'
          : 'Inspect the Awakening Relay Pod [E] first to synchronize your temporal anchor.',
        4.0
      );
      return;
    }
    if (this.chronoCooldown > 0) return;

    const showFirstChronoMoment =
      !this.progress.seenChronoMoment &&
      !this.progress.awakeningBridgeActivated &&
      this.currentLevelId === 'level1' &&
      !this.activeCinematic;
    this.timeState = this.timeState === 'present' ? 'past' : 'present';
    this.world.setTimeState(this.timeState);
    this.chronoCooldown = 0.85;
    this.sound.playChronoShift(this.timeState === 'past');
    this.triggerRobotAnimation('chrono');
    this.storySystem.setState(this.timeState, this.progress);
    this.sound.vibrate('chrono');
    this.updateMusicMood();

    // Ensure timeline transition never traps player inside newly enabled colliders or drops beneath deck
    this.collisions.resolveHorizontal(this.playerPos, 0.42, 1.45);
    const safeSupportY = this.collisions.getSupportHeight(
      this.playerPos.x,
      this.playerPos.z,
      this.playerPos.y + 0.5,
      0.42
    );
    if (this.playerPos.y < safeSupportY) {
      this.playerPos.y = safeSupportY;
      this.playerVel.y = Math.max(0, this.playerVel.y);
      this.isGrounded = true;
    }
    this.robot.root.position.copy(this.playerPos);

    if (showFirstChronoMoment) {
      this.progress.seenChronoMoment = true;
      const focus = this.playerPos.clone().add(new THREE.Vector3(0, 0.95, 0));
      const fromPosition = this.camera.position.clone();
      const toPosition = fromPosition
        .clone()
        .sub(focus)
        .applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.24)
        .multiplyScalar(0.9)
        .add(focus);
      this.triggerCinematicShot(
        'Chrono-Anchor · First Shift',
        'A remembered moment answers Unit 07.',
        fromPosition,
        toPosition,
        focus,
        focus.clone().add(new THREE.Vector3(0, 0.12, 0)),
        1.65
      );
    }

    if (this.phase === 'tutorial' && this.currentTutorialStep() === 'chrono') {
      this.tutChronoUsed = true;
    }

    this.saveCurrentGame();
    this.pushHudState(true);
  }

  public triggerMagneticArm() {
    if (
      this.areaTransition ||
      this.activeCinematic?.kind === 'abilityUnlock' ||
      (this.phase !== 'tutorial' && this.phase !== 'gameplay')
    ) return;
    if (!this.progress.magneticArmUnlocked) return;

    if (this.carriedMagnetObj) {
      this.dropCarriedObject(false);
      this.sound.vibrate('magnet');
    } else if (this.nearbyMagnetObj) {
      this.carriedMagnetObj = this.nearbyMagnetObj;
      this.storySystem.syncObjectCollider(this.carriedMagnetObj, true);
      this.sound.playMagnetGrab(true);
      this.sound.vibrate('magnet');
      this.setRobotCarrying(true);
      this.triggerRobotAnimation('magnet');
    }
    this.pushHudState(true);
  }

  public activateEnergyPulse() {
    if (
      this.areaTransition ||
      this.activeCinematic?.kind === 'abilityUnlock' ||
      this.mapOpen ||
      (this.phase !== 'tutorial' && this.phase !== 'gameplay')
    ) return;
    if (!this.progress.energyPulseUnlocked || this.energyPulseCooldown > 0) return;

    this.energyPulseCooldown = 1.6;
    this.triggerRobotAnimation('pulse');
    this.sound.playEnergyPulse();
    this.sound.vibrate('pulse');
    this.triggerEnergyPulseVfx(this.playerPos);
    this.storySystem.triggerEnergyPulse(this.playerPos);
    this.saveCurrentGame();
    this.pushHudState(true);
  }

  public activateTemporalScanner() {
    if (
      this.areaTransition ||
      this.activeCinematic?.kind === 'abilityUnlock' ||
      this.mapOpen ||
      (this.phase !== 'tutorial' && this.phase !== 'gameplay')
    ) return;
    if (!this.progress.temporalScannerUnlocked || this.temporalScannerCooldown > 0) return;

    this.temporalScannerCooldown = 1.2;
    this.triggerRobotAnimation('scan');
    this.triggerTemporalScanVfx(this.playerPos);
    const inspection = this.storySystem.triggerTemporalScan(this.playerPos);
    this.sound.playTemporalScanner(Boolean(inspection));
    this.sound.vibrate('scan');
    if (inspection) {
      this.activeScanInspection = inspection;
      this.saveCurrentGame();
    } else {
      this.showLog(
        'Temporal Scanner Sweep',
        'No damaged archive machinery or encrypted monuments nearby. Approach a target rig or crystal dais and scan again.',
        3.6
      );
    }
    this.pushHudState(true);
  }

  public dismissScanInspection() {
    if (!this.activeScanInspection) return;
    this.activeScanInspection = null;
    this.pushHudState(true);
  }

  public activateTemporalAnchor() {
    if (
      this.areaTransition ||
      this.activeCinematic?.kind === 'abilityUnlock' ||
      this.mapOpen ||
      (this.phase !== 'tutorial' && this.phase !== 'gameplay')
    ) return;
    if (!this.progress.temporalAnchorUnlocked || this.temporalAnchorCooldown > 0) return;

    this.temporalAnchorCooldown = 1.1;
    this.triggerRobotAnimation('anchor');
    const result = this.storySystem.triggerTemporalAnchor(this.playerPos);
    if (result.locked) {
      this.triggerTemporalScanVfx(this.playerPos);
      this.sound.playTemporalAnchor();
      this.sound.vibrate('anchor');
      this.saveCurrentGame();
    } else if (result.reason === 'none') {
      this.sound.playTemporalAnchorExpire();
      this.showLog(
        'No Anchorable Mechanism Nearby',
        this.isTouchUiActive()
          ? 'Temporal Anchor can only stabilize compatible fractured mechanisms (such as the Fractured Bridge or Fracture Core) after scanning them.'
          : 'Temporal Anchor can only stabilize compatible fractured mechanisms (such as the Fractured Bridge or Fracture Core) after scanning them with [V].',
        3.8
      );
    }
    this.pushHudState(true);
  }

  public setTouchMove(right: number, forward: number) {
    if (this.areaTransition || this.activeCinematic?.kind === 'abilityUnlock') {
      this.touchMoveX = 0;
      this.touchMoveY = 0;
      return;
    }
    this.touchMoveX = THREE.MathUtils.clamp(right, -1, 1);
    this.touchMoveY = THREE.MathUtils.clamp(forward, -1, 1);
  }

  public setMobilePortraitBlocked(blocked: boolean) {
    this.mobilePortraitBlocked = blocked;
    if (blocked) {
      this.clearKeys();
      this.setTouchMove(0, 0);
      this.jumpQueued = false;
    }
  }

  public triggerJump() {
    if (this.areaTransition || (this.phase !== 'tutorial' && this.phase !== 'gameplay')) return;
    if (this.activeCinematic?.kind === 'abilityUnlock') return;
    if (this.activeCinematic) {
      this.skipCinematicShot();
      return;
    }
    this.jumpQueued = true;
  }

  public triggerTouchInteract() {
    if (this.areaTransition || (this.phase !== 'tutorial' && this.phase !== 'gameplay')) return;
    if (this.activeCinematic?.kind === 'abilityUnlock') return;
    if (this.activeCinematic) {
      this.skipCinematicShot();
      return;
    }
    this.triggerInteraction();
  }

  public rotateCameraBy(dx: number, dy: number) {
    if (
      this.areaTransition ||
      this.activeCinematic?.kind === 'abilityUnlock' ||
      (this.phase !== 'tutorial' && this.phase !== 'gameplay')
    ) return;
    this.hasInteractedOnce = true;
    const sensitivity = 0.0038 * this.settings.mouseSensitivity;
    const ySign = this.settings.invertY ? -1 : 1;
    this.camYaw -= dx * sensitivity;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * sensitivity * ySign, -0.08, 1.08);
    if (this.phase === 'tutorial') {
      this.tutLookAccum += Math.hypot(dx, dy) * sensitivity;
    }
  }

  // ===========================================================================
  // INTERNAL HELPERS & STATE LOGIC
  // ===========================================================================

  private enterEndingPhase() {
    this.dropCarriedObject(true);
    this.activeScanInspection = null;
    this.exitPointerLock();
    this.clearKeys();
    this.phase = 'ending';
    this.endingChoice = null;
    this.endingCompleted = false;
    this.saveCurrentGame();
    this.pushHudState(true);
  }

  private updateMusicMood() {
    if (this.phase === 'menu') {
      this.sound.startMusic('menu');
      return;
    }
    if (this.phase === 'ending_cinematic' || this.phase === 'campaign_complete') {
      if (this.endingChoice) this.sound.startMusic(this.endingChoice);
      return;
    }

    let mood: Parameters<SoundEffects['startMusic']>[0];
    if (this.currentLevelId === 'origin') {
      mood = this.timeState === 'past' ? 'past' : 'origin';
    } else if (this.currentLevelId === 'level8') {
      mood = this.timeState === 'past'
        ? 'past'
        : this.progress.beyondWallsCompleted || this.progress.bwObservationActivated
          ? 'beyond-walls-restored'
          : 'beyond-walls';
    } else if (this.currentLevelId === 'level7') {
      mood = this.timeState === 'past'
        ? 'past'
        : this.progress.fracturedRealityCompleted
          ? 'fractured-stabilized'
          : 'fractured';
    } else if (this.currentLevelId === 'level6') {
      mood = this.timeState === 'past'
        ? 'past'
        : this.progress.laCorePowered
          ? 'origin'
          : this.progress.laStoragePowered
            ? 'substation-powered'
            : 'substation';
    } else if (this.currentLevelId === 'level5') {
      mood = this.timeState === 'past'
        ? 'past'
        : this.progress.psObservatoryPowered
          ? 'origin'
          : this.progress.psNetworkRestored
            ? 'substation-powered'
            : 'substation';
    } else if (this.currentLevelId === 'level4') {
      mood = this.timeState === 'past'
        ? 'past'
        : this.progress.fsMachineRestored
          ? 'substation-powered'
          : 'substation';
    } else if (this.currentLevelId === 'level3') {
      mood = this.timeState === 'past'
        ? 'past'
        : this.progress.core2Placed
          ? 'substation-powered'
          : 'substation';
    } else if (this.currentLevelId === 'level2') {
      mood = this.timeState === 'past'
        ? 'past'
        : this.progress.railwayOperational
          ? 'railway-restored'
          : 'railway';
    } else {
      mood = this.timeState === 'past' ? 'past' : 'awakening';
    }
    this.sound.startMusic(mood);
  }

  private spawnAtCheckpoint(cp: CheckpointId) {
    const sp = CHECKPOINT_SPAWNS[cp];
    this.tetherPullState = null;
    this.storySystem?.updateCarryBeam(null, null);
    this.playerPos.set(sp.x, groundHeightAt(sp.x, sp.z) + 0.35, sp.z);
    this.playerVel.set(0, 0, 0);
    this.playerYaw = sp.yaw;
    this.camYaw = sp.camYaw;
    this.camPitch = 0.34;
    this.isGrounded = true;
    this.outOfBounds = false;
    this.jumpQueued = false;
    this.robot.root.position.copy(this.playerPos);
    this.robot.root.rotation.y = this.playerYaw;
    this.computeDesiredCamera(_currentLookTarget, _currentCamPos);
    this.camera.position.copy(_currentCamPos);
    this.camera.lookAt(_currentLookTarget);
  }

  private saveCurrentGame() {
    const activePhase: 'tutorial' | 'gameplay' =
      this.phase === 'tutorial' || (this.phase === 'paused' && this.previousActivePhase === 'tutorial')
        ? 'tutorial'
        : 'gameplay';

    const saved: SaveData = {
      version: 1,
      phase: activePhase,
      checkpoint: this.checkpoint,
      timeState: this.timeState,
      progress: this.progress,
      discoveredIds: this.allInteractables.filter((i) => i.activated).map((i) => i.id),
      discoveredMapIds: [...this.discoveredMapIds],
      completedEndings: this.completedEndings,
      playTimeSeconds: Math.round(this.playTimeSeconds),
      updatedAt: Date.now(),
    };
    if (writeSavedGame(saved)) this.savedGame = saved;
  }

  private showLog(title: string, text: string, duration = 7.5) {
    this.activeLog = { title, text };
    this.logTimer = duration;
    this.pushHudState(true);
  }

  private currentTutorialStep(): TutorialStepId {
    return TUTORIAL_ORDER[Math.min(this.tutorialStepIndex, TUTORIAL_ORDER.length - 1)];
  }

  private isCurrentTutorialStepComplete(): boolean {
    switch (this.currentTutorialStep()) {
      case 'look':
        return this.tutLookAccum >= 0.42;
      case 'move':
        return this.tutMoveAccum >= 2.6;
      case 'jump':
        return this.tutJumped;
      case 'interact':
        return this.tutInteracted;
      case 'chrono':
        return this.tutChronoUsed;
      case 'pause':
        return this.tutPauseTested;
    }
  }

  private isTouchUiActive(): boolean {
    if (this.settings.touchControls === 'on') return true;
    if (this.settings.touchControls === 'off') return false;
    return this.touchDeviceDetected;
  }

  private getTutorialHud(): TutorialHudState | null {
    if (this.phase !== 'tutorial') return null;
    const step = this.currentTutorialStep();
    const totalSteps = TUTORIAL_ORDER.length;
    const touchUi = this.isTouchUiActive();

    const specs: Record<
      TutorialStepId,
      { title: string; instruction: string; keyHint: string; progressRatio: number }
    > = {
      look: {
        title: 'Optical Calibration',
        instruction: touchUi
          ? 'Drag anywhere across the 3D scene to rotate the camera.'
          : 'Click the viewport and move your mouse to look around.',
        keyHint: touchUi ? 'Swipe' : 'Mouse',
        progressRatio: Math.min(1, this.tutLookAccum / 0.42),
      },
      move: {
        title: 'Locomotion Check',
        instruction: touchUi
          ? 'Slide the left thumbstick to walk across the Awakening Pad.'
          : 'Use W A S D to walk across the Awakening Pad.',
        keyHint: touchUi ? 'Stick' : 'W A S D',
        progressRatio: Math.min(1, this.tutMoveAccum / 2.6),
      },
      jump: {
        title: 'Thruster Boost',
        instruction: touchUi
          ? 'Tap the Jump button on the right to leap over debris.'
          : 'Press SPACE to jump over debris.',
        keyHint: touchUi ? 'Jump' : 'SPACE',
        progressRatio: this.tutJumped ? 1 : 0,
      },
      interact: {
        title: 'Data Link',
        instruction: touchUi
          ? 'Walk to the glowing Awakening Relay Pod and tap Use.'
          : 'Walk to the glowing Awakening Relay Pod and press E.',
        keyHint: touchUi ? 'Use' : 'E',
        progressRatio: this.tutInteracted ? 1 : 0,
      },
      chrono: {
        title: 'Chrono-Anchor Pulse',
        instruction: touchUi
          ? 'Tap Chrono on the right to test shifting into the Past timeline.'
          : 'Press R to test your newly synced Chrono-Anchor.',
        keyHint: touchUi ? 'Chrono' : 'R',
        progressRatio: this.tutChronoUsed ? 1 : 0,
      },
      pause: {
        title: 'System Pause',
        instruction: touchUi
          ? 'Tap Pause at the top right, then tap Resume to begin.'
          : 'Press ESC to open the Pause Menu, then click Resume to begin.',
        keyHint: touchUi ? 'Pause' : 'ESC',
        progressRatio: this.tutPauseTested ? 1 : 0,
      },
    };

    const meta = specs[step];
    return {
      step,
      stepIndex: this.tutorialStepIndex,
      totalSteps,
      ...meta,
    };
  }

  private snapCarriedObjectToSocket(): boolean {
    const obj = this.carriedMagnetObj;
    if (!obj) return false;
    const snapped = this.storySystem.checkSocketSnap(obj, this.playerPos);
    if (!snapped) return false;
    this.carriedMagnetObj = null;
    this.setRobotCarrying(false);
    this.triggerRobotAnimation('interaction');
    this.storySystem.updateCarryBeam(null, null);
    this.sound.playMagnetGrab(false);
    this.saveCurrentGame();
    this.pushHudState(true);
    return true;
  }

  private dropCarriedObject(resetHome: boolean) {
    const obj = this.carriedMagnetObj;
    if (!obj) return;

    if (!resetHome && this.snapCarriedObjectToSocket()) {
      return;
    }

    this.carriedMagnetObj = null;
    this.setRobotCarrying(false);
    this.triggerRobotAnimation('magnet');
    this.storySystem.updateCarryBeam(null, null);

    if (resetHome) {
      obj.mesh.position.copy(obj.homePos);
    } else {
      const clampedX = THREE.MathUtils.clamp(obj.mesh.position.x, PLAYABLE_BOUNDS.minX + 2, PLAYABLE_BOUNDS.maxX - 2);
      const clampedZ = THREE.MathUtils.clamp(obj.mesh.position.z, PLAYABLE_BOUNDS.minZ + 2, PLAYABLE_BOUNDS.maxZ - 2);
      const dropPos = _probePos.set(clampedX, this.playerPos.y, clampedZ);
      this.collisions.resolveHorizontal(dropPos, obj.halfSize, 1.0);
      const support = this.collisions.getSupportHeight(dropPos.x, dropPos.z, this.playerPos.y + 1.5, obj.halfSize);
      const floorY = Math.max(groundHeightAt(dropPos.x, dropPos.z), support);

      if (floorY < -5.5) {
        // Never drop a puzzle piece into a chasm/pit — place it safely on walkable ground beside the robot
        const playerSupport = this.collisions.getSupportHeight(this.playerPos.x, this.playerPos.z, this.playerPos.y + 1.5, obj.halfSize);
        obj.mesh.position.set(
          this.playerPos.x,
          Math.max(groundHeightAt(this.playerPos.x, this.playerPos.z), playerSupport),
          this.playerPos.z
        );
      } else {
        obj.mesh.position.set(dropPos.x, floorY, dropPos.z);
      }
    }

    this.storySystem.syncObjectCollider(obj, false);
    this.storySystem.updateBlockadeCheck();
    const droppedSocket = this.storySystem.checkSocketSnap(obj, this.playerPos);
    if (!resetHome && !droppedSocket) {
      if (
        obj.id === 'la-memory-node-beta' &&
        Math.hypot(this.playerPos.x - 68.0, this.playerPos.z - -114.0) < 4.5
      ) {
        this.showLog(
          'Incompatible Component · BETA',
          'Fractured Resonator BETA is thermally destabilized and cannot synchronize with the Memory Matrix. Retrieve Harmonic Prism ALPHA instead.',
          5.0
        );
      } else if (
        obj.id === 'la-memory-node-alpha' &&
        !this.progress.laMemoryScanned &&
        Math.hypot(this.playerPos.x - 68.0, this.playerPos.z - -114.0) < 4.5
      ) {
        this.showLog(
          'Temporal Calibration Needed',
          this.isTouchUiActive()
            ? 'Tap Scan beside the Memory Matrix first to inspect the historical echo before seating Harmonic Prism ALPHA.'
            : 'Press [V] beside the Memory Matrix first to inspect the historical echo before seating Harmonic Prism ALPHA.',
          5.0
        );
      } else if (
        obj.id === 'la-exp-stabilizer' &&
        !this.progress.laExperimentScanned &&
        Math.hypot(this.playerPos.x - 36.5, this.playerPos.z - -122.0) < 4.5
      ) {
        this.showLog(
          'Blueprint Scan Required',
          this.isTouchUiActive()
            ? 'Tap Scan beside the Chrono-Lattice Testbed first to expose its historical assembly points.'
            : 'Press [V] beside the Chrono-Lattice Testbed first to expose its historical assembly points.',
          5.0
        );
      }
    }
    this.sound.playMagnetGrab(false);
    this.saveCurrentGame();
  }

  private updateNearbyMagnetTarget(): MagneticObjectEntry | null {
    if (!this.progress.magneticArmUnlocked || this.carriedMagnetObj) {
      return null;
    }
    let best: MagneticObjectEntry | null = null;
    let bestDistSq = 3.8 * 3.8;
    for (const obj of this.storySystem.magneticObjects) {
      if (!this.storySystem.canPickUpMagneticObject(obj)) continue;
      const dSq = this.playerPos.distanceToSquared(obj.mesh.position);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = obj;
      }
    }
    return best;
  }

  // ===========================================================================
  // EVENT HANDLERS
  // ===========================================================================

  private handleResize = () => {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(this.getPixelRatio());
    this.renderer.setSize(width, height);

    const detected =
      'ontouchstart' in window ||
      navigator.maxTouchPoints > 0 ||
      window.matchMedia?.('(pointer: coarse)').matches ||
      width < 768 ||
      (width <= 960 && height <= 520);
    if (detected !== this.touchDeviceDetected) {
      this.touchDeviceDetected = detected;
      this.storySystem?.setTouchMode(this.isTouchUiActive());
      this.pushHudState(true);
    }
  };

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.webglError = 'WebGL rendering context was interrupted. Attempting recovery...';
    this.pushHudState(true);
  };

  private handleContextRestored = () => {
    this.webglError = null;
    this.pushHudState(true);
  };

  private handleWindowBlur = () => {
    this.clearKeys();
    this.isDragging = false;
  };

  private handlePointerLockChange = () => {
    const wasLocked = this.pointerLocked;
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    if (this.pointerLocked) {
      this.hasInteractedOnce = true;
      this.suppressNextUnlockPause = false;
    } else if (wasLocked && !this.suppressNextUnlockPause) {
      // Pressing ESC while pointer-locked unlocks the cursor; map that seamlessly to Pause
      if (this.phase === 'tutorial' || this.phase === 'gameplay') {
        this.pauseGame();
        return;
      }
    }
    this.suppressNextUnlockPause = false;
    this.pushHudState(true);
  };

  private handleGlobalFirstTouch = () => {
    if (!this.touchDeviceDetected) {
      this.touchDeviceDetected = true;
      this.storySystem?.setTouchMode(this.isTouchUiActive());
      this.pushHudState(true);
    }
  };

  private handleCanvasTouchStart = (e: TouchEvent) => {
    this.handleGlobalFirstTouch();
    if (this.areaTransition || (this.phase !== 'tutorial' && this.phase !== 'gameplay')) return;
    if (e.cancelable) e.preventDefault();
    if (this.cameraTouchId === null && e.changedTouches.length > 0) {
      const touch = e.changedTouches[0];
      this.cameraTouchId = touch.identifier;
      this.lastTouchX = touch.clientX;
      this.lastTouchY = touch.clientY;
      this.hasInteractedOnce = true;
    }
  };

  private handleCanvasTouchMove = (e: TouchEvent) => {
    if (this.areaTransition || (this.phase !== 'tutorial' && this.phase !== 'gameplay')) return;
    if (this.cameraTouchId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const touch = e.changedTouches[i];
      if (touch.identifier === this.cameraTouchId) {
        if (e.cancelable) e.preventDefault();
        const dx = touch.clientX - this.lastTouchX;
        const dy = touch.clientY - this.lastTouchY;
        this.lastTouchX = touch.clientX;
        this.lastTouchY = touch.clientY;
        this.rotateCameraBy(dx, dy);
        break;
      }
    }
  };

  private handleCanvasTouchEnd = (e: TouchEvent) => {
    if (this.cameraTouchId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === this.cameraTouchId) {
        this.cameraTouchId = null;
        break;
      }
    }
  };

  private handleCanvasMouseDown = (e: MouseEvent) => {
    if (e.button !== 0) return;
    if (this.areaTransition || (this.phase !== 'tutorial' && this.phase !== 'gameplay')) return;

    if (this.pointerLocked && this.progress.magneticArmUnlocked) {
      this.triggerMagneticArm();
      return;
    }

    this.hasInteractedOnce = true;
    this.isDragging = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;

    if (!this.isTouchUiActive() && !this.pointerLocked && this.renderer.domElement.requestPointerLock) {
      try {
        const res = this.renderer.domElement.requestPointerLock() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') {
          res.catch(() => {});
        }
      } catch {
        // Fallback drag handles camera seamlessly
      }
    }
    this.pushHudState(true);
  };

  private handleMouseUp = () => {
    this.isDragging = false;
  };

  private handleMouseMove = (e: MouseEvent) => {
    if (
      this.areaTransition ||
      this.activeCinematic?.kind === 'abilityUnlock' ||
      (this.phase !== 'tutorial' && this.phase !== 'gameplay')
    ) return;
    let dx = 0;
    let dy = 0;
    if (this.pointerLocked) {
      dx = e.movementX;
      dy = e.movementY;
    } else if (this.isDragging) {
      dx = e.clientX - this.lastPointerX;
      dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    } else {
      return;
    }

    const sensitivity = 0.0028 * this.settings.mouseSensitivity;
    const ySign = this.settings.invertY ? -1 : 1;
    this.camYaw -= dx * sensitivity;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * sensitivity * ySign, -0.08, 1.08);

    if (this.phase === 'tutorial') {
      this.tutLookAccum += Math.hypot(dx, dy) * sensitivity;
    }
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    const target = e.target;
    const isInteractiveControl =
      target instanceof HTMLElement &&
      (target.isContentEditable ||
        ['BUTTON', 'INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName) ||
        target.closest('[role="slider"], [contenteditable="true"]') !== null);
    const isTutorialControl =
      this.phase === 'tutorial' &&
      target instanceof HTMLElement &&
      target.closest('.game-hud-tutorial-panel') !== null;
    if (
      e.code === 'KeyM' &&
      target instanceof HTMLElement &&
      (target.isContentEditable ||
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.closest('[contenteditable="true"]'))
    ) {
      return;
    }

    if (
      !isInteractiveControl &&
      ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)
    ) {
      e.preventDefault();
    }

    if (this.areaTransition) return;
    if (this.activeCinematic?.kind === 'abilityUnlock') {
      if (e.code === 'Space') e.preventDefault();
      return;
    }

    if (!this.keys[e.code]) {
      if (e.code === 'Escape') {
        if (this.mapOpen) {
          e.preventDefault();
          e.stopImmediatePropagation();
          this.closeMap();
        } else if (this.phase === 'tutorial' || this.phase === 'gameplay') {
          this.pauseGame();
        } else if (this.phase === 'paused') {
          this.resumeGame();
        }
      } else if (
        !isTutorialControl &&
        e.code === 'KeyM' &&
        (this.phase === 'tutorial' || this.phase === 'gameplay')
      ) {
        e.preventDefault();
        e.stopImmediatePropagation();
        this.toggleMap();
      } else if (this.mapOpen) {
        if (!isInteractiveControl) {
          e.preventDefault();
          e.stopImmediatePropagation();
        }
      } else if (
        !isTutorialControl &&
        (this.phase === 'tutorial' || this.phase === 'gameplay')
      ) {
        if (this.activeCinematic && (e.code === 'Space' || e.code === 'KeyE')) {
          this.skipCinematicShot();
        } else if (e.code === 'Space') {
          this.jumpQueued = true;
        } else if (e.code === 'KeyE') {
          this.triggerInteraction();
        } else if (e.code === 'KeyR') {
          this.activateChronoAnchor();
        } else if (e.code === 'KeyF') {
          this.triggerMagneticArm();
        } else if (e.code === 'KeyQ') {
          this.activateEnergyPulse();
        } else if (e.code === 'KeyV') {
          this.activateTemporalScanner();
        } else if (e.code === 'KeyT') {
          this.activateTemporalAnchor();
        } else if (e.code === 'KeyG') {
          this.activateMagneticTether();
        }
      }
    }

    if (!isTutorialControl) this.keys[e.code] = true;
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys[e.code] = false;
  };

  private getNearestInteractable(): InteractableTarget | null {
    if (this.carriedMagnetObj) {
      const sock =
        this.storySystem.getMatchingSocketForObject(this.carriedMagnetObj, this.playerPos) ??
        this.storySystem.getMatchingSocketForObject(
          this.carriedMagnetObj,
          this.carriedMagnetObj.mesh.position
        );
      if (sock) {
        return {
          id: `place-${sock.id}`,
          label: `Place in ${sock.label}`,
          title: sock.label,
          description: `Insert ${this.carriedMagnetObj.label} into ${sock.label}.`,
          position: sock.position,
          radius: 3.2,
          activated: false,
        };
      }
    }

    let best: InteractableTarget | null = null;
    let bestDistSq = Infinity;
    for (let i = 0; i < this.allInteractables.length; i++) {
      const item = this.allInteractables[i];
      if (item.isAvailable && !item.isAvailable()) continue;
      const dSq = this.playerPos.distanceToSquared(item.position);
      if (dSq <= item.radius * item.radius && dSq < bestDistSq) {
        best = item;
        bestDistSq = dSq;
      }
    }
    return best;
  }

  private triggerInteraction() {
    if (this.areaTransition || this.activeCinematic?.kind === 'abilityUnlock') return;
    // Allow E (and mobile Slot) to snap any carried magnetic piece cleanly when near a matching socket
    if (this.carriedMagnetObj && this.snapCarriedObjectToSocket()) {
      this.sound.vibrate('interaction');
      this.sound.playInteract();
      return;
    }

    const target = this.getNearestInteractable();
    if (!target) return;

    target.activated = true;
    target.onActivate?.();
    this.sound.vibrate(target.id === 'dropped-magnetic-tool' ? 'pickup' : 'interaction');
    this.triggerRobotAnimation(target.id === 'dropped-magnetic-tool' ? 'pickup' : 'interaction');
    this.sound.playInteract();
    this.saveCurrentGame();
    this.pushHudState(true);
  }

  private computeDesiredCamera(outTarget: THREE.Vector3, outPos: THREE.Vector3) {
    outTarget.set(this.playerPos.x, this.playerPos.y + 1.15, this.playerPos.z);

    const horizDist = Math.cos(this.camPitch) * this.camDist;
    const vertDist = Math.sin(this.camPitch) * this.camDist;

    let desiredDist = this.camDist;
    const dirX = Math.sin(this.camYaw) * Math.cos(this.camPitch);
    const dirY = Math.sin(this.camPitch);
    const dirZ = Math.cos(this.camYaw) * Math.cos(this.camPitch);

    const steps = 6;
    for (let s = 1; s <= steps; s++) {
      const frac = (s / steps) * this.camDist;
      _probePos.set(
        outTarget.x + dirX * frac,
        outTarget.y + dirY * frac,
        outTarget.z + dirZ * frac
      );
      for (let i = 0; i < this.collisions.boxes.length; i++) {
        const b = this.collisions.boxes[i];
        if (b.enabled === false) continue;
        if (
          _probePos.x > b.minX - 0.25 &&
          _probePos.x < b.maxX + 0.25 &&
          _probePos.y > b.minY &&
          _probePos.y < b.maxY + 0.2 &&
          _probePos.z > b.minZ - 0.25 &&
          _probePos.z < b.maxZ + 0.25
        ) {
          desiredDist = Math.min(desiredDist, Math.max(1.8, frac - 0.35));
          break;
        }
      }
    }

    const scale = desiredDist / this.camDist;
    outPos.set(
      outTarget.x + Math.sin(this.camYaw) * horizDist * scale,
      outTarget.y + vertDist * scale,
      outTarget.z + Math.cos(this.camYaw) * horizDist * scale
    );

    const minGroundCamY = groundHeightAt(outPos.x, outPos.z) + 0.55;
    if (outPos.y < minGroundCamY) {
      outPos.y = minGroundCamY;
    }
  }

  private isInForgottenSectorBounds(): boolean {
    const { x, y, z } = this.playerPos;
    if (y < -0.45 && x <= -16.5 && z <= -19.5 && z >= -51.5) return true;
    if (x <= -21.5 && z <= -23.0 && z >= -51.5) return true;
    if (x <= -17.5 && z <= -37.5 && z >= -43.5) return true;
    return false;
  }

  private isInPowerSurgeBounds(): boolean {
    const { x, z } = this.playerPos;
    if (x >= 13.5 && z >= -77.0 && z <= -25.0) return true;
    if (x >= 9.0 && x < 13.5 && z >= -67.5 && z <= -39.5) return true;
    return false;
  }

  private isInLivingArchiveBounds(): boolean {
    const { x, y, z } = this.playerPos;
    return y >= 1.8 && x >= 20.0 && x <= 85.5 && z >= -134.45 && z <= -74.45;
  }

  private isInFracturedRealityBounds(): boolean {
    const { x, y, z } = this.playerPos;
    if (x >= 21.0 && x <= 93.0 && z <= -134.45 && z >= -239.0) return true;
    if (x >= 16.2 && x <= 22.0 && z <= -66.0 && z >= -213.0 && y >= 1.4) return true;
    return false;
  }

  private isInBeyondWallsBounds(): boolean {
    const { x, z } = this.playerPos;
    return x >= -35.0 && x <= 99.0 && z < -238.0 && z >= -415.0;
  }

  private computeLevelId(): LevelId {
    if (this.isInForgottenSectorBounds()) return 'level4';
    if (this.isInBeyondWallsBounds()) return 'level8';
    if (this.isInFracturedRealityBounds()) return 'level7';
    if (this.isInLivingArchiveBounds()) return 'level6';
    if (this.isInPowerSurgeBounds()) return 'level5';
    if (
      this.playerPos.z < -55.5 ||
      (this.progress.originGateOpened &&
        this.playerPos.z < -43.5 &&
        this.playerPos.x > -17.0 &&
        this.playerPos.x < 9.0)
    ) {
      return 'origin';
    }
    if (this.playerPos.x < -15.5 && this.playerPos.z < -10.5 && this.playerPos.z > -24.5) {
      return 'level3';
    }
    if (this.playerPos.z >= 11.4 && !this.progress.inspectedRailTerminal) {
      return 'level1';
    }
    return 'level2';
  }

  private getMapLevelId(): LevelId {
    if (this.isInForgottenSectorBounds()) {
      return 'level4';
    }
    if (this.isInBeyondWallsBounds()) {
      return 'level8';
    }
    if (this.isInFracturedRealityBounds()) {
      return 'level7';
    }
    if (this.isInLivingArchiveBounds()) {
      return 'level6';
    }
    if (this.isInPowerSurgeBounds()) {
      return 'level5';
    }
    if (this.playerPos.z < -43.5 && this.playerPos.x > -17.5 && this.playerPos.x < 9.0) {
      return 'origin';
    }
    if (this.playerPos.x < -10 && this.playerPos.z > -26 && this.playerPos.z < -7.5) {
      return 'level3';
    }
    if (this.playerPos.z >= 11.4 && this.currentLevelId === 'level1') {
      return 'level1';
    }
    return this.currentLevelId;
  }

  private resetAreaDiscoverySession() {
    this.discoveredAreaIds.clear();
    this.queuedAreaIds.clear();
    this.pendingAreaDiscoveries.length = 0;
    this.areaTransition = null;
    this.areaTransitionCooldown = 0;
  }

  private queueAreaDiscovery(levelId: LevelId) {
    const discovery = AREA_DISCOVERIES[levelId];
    if (
      this.discoveredAreaIds.has(discovery.id) ||
      this.queuedAreaIds.has(discovery.id) ||
      this.areaTransition?.levelId === levelId
    ) return;

    this.queuedAreaIds.add(discovery.id);
    this.pendingAreaDiscoveries.push(levelId);
  }

  private tryStartAreaDiscovery() {
    if (
      this.phase !== 'gameplay' ||
      this.areaTransition ||
      this.activeCinematic ||
      this.mapOpen ||
      this.outOfBounds ||
      this.mobilePortraitBlocked ||
      this.areaTransitionCooldown > 0
    ) return;

    while (this.pendingAreaDiscoveries.length > 0) {
      const levelId = this.pendingAreaDiscoveries.shift()!;
      const discovery = AREA_DISCOVERIES[levelId];
      this.queuedAreaIds.delete(discovery.id);
      if (this.discoveredAreaIds.has(discovery.id)) continue;

      this.discoveredAreaIds.add(discovery.id);
      this.areaTransition = { levelId, elapsed: 0 };
      this.exitPointerLock();
      this.clearKeys();
      this.isDragging = false;
      this.playerVel.set(0, 0, 0);
      this.pushHudState(true);
      return;
    }
  }

  private getAreaDiscoveryHud(): AreaDiscoveryHudState | null {
    if (!this.areaTransition) return null;

    const { levelId, elapsed } = this.areaTransition;
    const fadeOutEnd = AREA_FADE_OUT_SECONDS;
    const titleFadeInEnd = fadeOutEnd + AREA_TITLE_FADE_IN_SECONDS;
    const titleHoldEnd = titleFadeInEnd + AREA_TITLE_HOLD_SECONDS;
    const titleFadeOutEnd = titleHoldEnd + AREA_TITLE_FADE_OUT_SECONDS;
    const smooth = (value: number) => {
      const t = THREE.MathUtils.clamp(value, 0, 1);
      return t * t * (3 - 2 * t);
    };

    let screenOpacity = 1;
    let titleOpacity = 0;
    if (elapsed < fadeOutEnd) {
      screenOpacity = smooth(elapsed / AREA_FADE_OUT_SECONDS);
    } else if (elapsed < titleFadeInEnd) {
      titleOpacity = smooth((elapsed - fadeOutEnd) / AREA_TITLE_FADE_IN_SECONDS);
    } else if (elapsed < titleHoldEnd) {
      titleOpacity = 1;
    } else if (elapsed < titleFadeOutEnd) {
      titleOpacity = 1 - smooth((elapsed - titleHoldEnd) / AREA_TITLE_FADE_OUT_SECONDS);
    } else {
      screenOpacity = 1 - smooth((elapsed - titleFadeOutEnd) / AREA_FADE_IN_SECONDS);
    }

    const discovery = AREA_DISCOVERIES[levelId];
    return {
      id: discovery.id,
      title: discovery.title,
      subtitle: discovery.subtitle,
      screenOpacity,
      titleOpacity,
    };
  }

  private stepAreaDiscoveryTransition(dt: number, elapsed: number) {
    if (!this.areaTransition) return;

    this.areaTransition.elapsed += dt;
    this.playTimeSeconds += dt;
    this.updateAtmosphere(dt);
    this.world.update(elapsed, dt);
    this.storySystem.update(elapsed, dt, false, this.playerPos, this.carriedMagnetObj?.id ?? null);
    this.robot.update(dt, elapsed, 0, 0, this.isGrounded, 0);
    const supportY = this.collisions.getSupportHeight(
      this.playerPos.x,
      this.playerPos.z,
      this.playerPos.y,
      0.42
    );
    this.robot.updateContactShadow(Math.max(0, this.playerPos.y - supportY));

    if (this.areaTransition.elapsed >= AREA_DISCOVERY_DURATION) {
      this.areaTransition = null;
      this.areaTransitionCooldown = 0.3;
      this.pushHudState(true);
    } else {
      this.pushHudState(false);
    }
  }

  private triggerCinematicShot(
    title: string,
    subtitle: string,
    fromPos: THREE.Vector3,
    toPos: THREE.Vector3,
    fromLook: THREE.Vector3,
    toLook: THREE.Vector3,
    duration = 2.6
  ) {
    if (this.areaTransition) return;
    if (this.activeCinematic?.kind === 'abilityUnlock') {
      this.pendingCinematicShots.push({
        title,
        subtitle,
        duration,
        fromPos,
        toPos,
        fromLook,
        toLook,
      });
      return;
    }
    this.clearKeys();
    this.activeCinematic = {
      kind: 'shot',
      title,
      subtitle,
      duration,
      elapsed: 0,
      fromPos,
      toPos,
      fromLook,
      toLook,
    };
    this.pushHudState(true);
  }

  private triggerAbilityUnlockCinematic(ability: AbilityUnlockKey) {
    if (this.areaTransition || this.activeCinematic?.kind === 'abilityUnlock') return;
    if (this.activeCinematic) {
      this.pendingCinematicShots.push({
        title: this.activeCinematic.title,
        subtitle: this.activeCinematic.subtitle,
        duration: this.activeCinematic.duration,
        fromPos: this.activeCinematic.fromPos,
        toPos: this.activeCinematic.toPos,
        fromLook: this.activeCinematic.fromLook,
        toLook: this.activeCinematic.toLook,
      });
      this.activeCinematic = null;
    }

    const cinematic = ABILITY_UNLOCK_CINEMATICS[ability];
    const focus = this.playerPos.clone().add(new THREE.Vector3(0, 0.96, 0));
    const fromPos = this.camera.position.clone();
    const toPos = fromPos
      .clone()
      .sub(focus)
      .applyAxisAngle(
        new THREE.Vector3(0, 1, 0),
        ability === 'pulse' || ability === 'scanner' || ability === 'tether' ? -0.18 : 0.16
      )
      .multiplyScalar(
        ability === 'pulse' || ability === 'scanner' || ability === 'anchor' || ability === 'tether'
          ? 0.56
          : 0.62
      )
      .add(focus);
    toPos.y = Math.max(toPos.y, focus.y + 0.45);

    this.clearKeys();
    this.exitPointerLock();
    this.playerVel.set(0, 0, 0);
    this.magnetUnlockDimFactor = 1;
    this.pulseUnlockBurstFired = false;
    this.magnetAwakeningEffect = this.createMagnetAwakeningEffect(ability);
    if (this.robot instanceof RobotCharacter) {
      this.robot.triggerInteractPulse();
      this.robot.setUnlockChargeBoost(0);
    }
    this.triggerRobotAnimation(
      ability === 'tether'
        ? 'tether'
        : ability === 'anchor'
          ? 'anchor'
          : ability === 'scanner'
            ? 'scan'
            : ability === 'pulse'
              ? 'interaction'
              : 'magnet'
    );
    this.activeCinematic = {
      kind: 'abilityUnlock',
      ability,
      abilityPhase: 'animation',
      title: '',
      subtitle: '',
      duration: cinematic.duration,
      elapsed: 0,
      fromPos,
      toPos,
      fromLook: focus.clone(),
      toLook: focus,
    };
    this.pushHudState(true);
  }

  private createMagnetAwakeningEffect(ability: AbilityUnlockKey): MagnetAwakeningEffect {
    const group = new THREE.Group();
    group.name =
      ability === 'tether'
        ? 'MagneticTetherAwakeningEffect'
        : ability === 'anchor'
          ? 'TemporalAnchorAwakeningEffect'
          : ability === 'pulse'
            ? 'EnergyPulseAwakeningEffect'
            : ability === 'scanner'
              ? 'TemporalScannerAwakeningEffect'
              : 'MagneticAbilityAwakeningEffect';
    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const rings: THREE.Mesh[] = [];

    for (let i = 0; i < 2; i++) {
      const wide = ability === 'pulse' || ability === 'scanner' || ability === 'anchor' || ability === 'tether';
      const geometry = new THREE.TorusGeometry(wide ? 0.85 : 0.72, wide ? 0.026 : 0.018, 8, 48);
      if (i === 0 || wide) geometry.rotateX(-Math.PI / 2);
      geometries.push(geometry);
      const material = new THREE.MeshBasicMaterial({
        color:
          ability === 'anchor' || ability === 'tether'
            ? i === 0
              ? 0x7ef7ff
              : 0x38bdf8
            : ability === 'scanner'
              ? i === 0
                ? 0x67f5ff
                : 0x38bdf8
              : i === 0
                ? 0x5df4ff
                : 0x258bff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      materials.push(material);
      const ring = new THREE.Mesh(geometry, material);
      ring.position.y = wide ? 0.48 + i * 0.42 : i === 0 ? 0.06 : 0.9;
      ring.rotation.y = i * 0.45;
      group.add(ring);
      rings.push(ring);
    }

    const particleCount =
      ability === 'pulse' || ability === 'scanner' || ability === 'anchor' || ability === 'tether'
        ? 28
        : 18;
    const pointPositions = new Float32Array(particleCount * 3);
    const pointGeometry = new THREE.BufferGeometry();
    pointGeometry.setAttribute(
      'position',
      new THREE.BufferAttribute(pointPositions, 3).setUsage(THREE.DynamicDrawUsage)
    );
    pointGeometry.computeBoundingSphere();
    geometries.push(pointGeometry);
    const pointMaterial = new THREE.PointsMaterial({
      color: 0xc3fbff,
      size: ability === 'pulse' ? 0.062 : 0.045,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    materials.push(pointMaterial);
    const points = new THREE.Points(pointGeometry, pointMaterial);
    points.frustumCulled = false;
    group.add(points);

    const shardGeometry = new THREE.IcosahedronGeometry(0.055, 0);
    const shardMaterial = new THREE.MeshStandardMaterial({
      color: 0x9eb3bd,
      metalness: 0.82,
      roughness: 0.3,
      emissive: 0x0b526a,
      emissiveIntensity: 0.65,
    });
    geometries.push(shardGeometry);
    materials.push(shardMaterial);
    const shards = new THREE.InstancedMesh(shardGeometry, shardMaterial, 8);
    shards.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    shards.visible = ability === 'magnetic';
    group.add(shards);

    this.robot.root.add(group);

    return { group, rings, points, shards, pointPositions, geometries, materials };
  }

  private stepMagnetUnlockCinematic(dt: number, elapsed: number) {
    const cinematic = this.activeCinematic;
    if (!cinematic || cinematic.kind !== 'abilityUnlock') return;

    const ability: AbilityUnlockKey = cinematic.ability ?? 'magnetic';
    cinematic.elapsed += dt;
    this.playTimeSeconds += dt;
    this.playerVel.set(0, 0, 0);
    this.jumpQueued = false;

    if (cinematic.abilityPhase === 'announcement') {
      this.magnetUnlockDimFactor = 1;
      if (this.robot instanceof RobotCharacter) this.robot.setUnlockChargeBoost(0);
      this.updateAtmosphere(dt);
      this.world.update(elapsed, dt);
      this.storySystem.update(elapsed, dt, false, this.playerPos, null);
      this.robot.update(dt, elapsed, 0, 0, this.isGrounded, 0);
      this.camera.position.copy(cinematic.fromPos);
      this.camera.lookAt(cinematic.fromLook);

      if (cinematic.elapsed >= cinematic.duration) {
        this.finishMagnetUnlockCinematic(true);
      } else {
        this.pushHudState(false);
      }
      return;
    }

    const fadeIn = THREE.MathUtils.smoothstep(cinematic.elapsed / 0.72, 0, 1);
    const fadeOut = THREE.MathUtils.smoothstep(
      (cinematic.elapsed - (cinematic.duration - 0.72)) / 0.72,
      0,
      1
    );
    const dimStrength = ability === 'pulse' ? 0.42 : 0.28;
    this.magnetUnlockDimFactor = 1 - dimStrength * fadeIn * (1 - fadeOut);
    this.updateAtmosphere(dt);
    this.world.update(elapsed, dt);
    this.storySystem.update(elapsed, dt, false, this.playerPos, null);
    this.robot.update(dt, elapsed, 0, 0, this.isGrounded, 0);
    this.updateMagnetAwakeningEffect(ability, cinematic.elapsed, dt);

    const progress = THREE.MathUtils.clamp(cinematic.elapsed / cinematic.duration, 0, 1);
    if (progress < 0.28) {
      const ease = THREE.MathUtils.smoothstep(progress / 0.28, 0, 1);
      this.camera.position.copy(cinematic.fromPos).lerp(cinematic.toPos, ease);
      this.camera.lookAt(cinematic.fromLook);
    } else if (progress < 0.68) {
      this.camera.position.copy(cinematic.toPos);
      this.camera.lookAt(cinematic.toLook);
    } else {
      const ease = THREE.MathUtils.smoothstep((progress - 0.68) / 0.32, 0, 1);
      this.camera.position.copy(cinematic.toPos).lerp(cinematic.fromPos, ease);
      _cinLook.copy(cinematic.toLook).lerp(cinematic.fromLook, ease);
      this.camera.lookAt(_cinLook);
    }

    if (cinematic.elapsed >= cinematic.duration) {
      this.beginMagnetUnlockAnnouncement();
    } else {
      this.pushHudState(false);
    }
  }

  private updateMagnetAwakeningEffect(ability: AbilityUnlockKey, elapsed: number, dt: number) {
    const effect = this.magnetAwakeningEffect;
    if (!effect) return;

    if (ability === 'tether') {
      const charge = THREE.MathUtils.smoothstep(elapsed / 2.1, 0, 1);
      const beamElapsed = Math.max(0, elapsed - 2.15);
      const beamProgress = THREE.MathUtils.clamp(beamElapsed / 2.6, 0, 1);
      if (this.robot instanceof RobotCharacter) {
        const boost =
          elapsed < 2.15
            ? charge * 0.9
            : 0.9 * (1 - THREE.MathUtils.smoothstep(beamProgress, 0.35, 1) * 0.75);
        this.robot.setUnlockChargeBoost(boost);
      }
      if (elapsed >= 2.15 && !this.pulseUnlockBurstFired) {
        this.pulseUnlockBurstFired = true;
        this.triggerRobotAnimation('tether');
        this.sound.playMagneticTether(false);
        this.sound.vibrate('tether');
      }
      if (elapsed >= 2.15 && elapsed <= 4.75) {
        _chestOrigin.set(this.playerPos.x, this.playerPos.y + 0.95, this.playerPos.z);
        this.storySystem.updateCarryBeam(_chestOrigin, _tetherDemoAnchor);
      } else {
        this.storySystem.updateCarryBeam(null, null);
      }
      effect.rings.forEach((ring, index) => {
        const material = ring.material as THREE.MeshBasicMaterial;
        const stabilize = THREE.MathUtils.smoothstep((elapsed - index * 0.25) / 1.5, 0, 1);
        const fadeOut = THREE.MathUtils.smoothstep((elapsed - 4.4) / 0.7, 0, 1);
        material.opacity = stabilize * (1 - fadeOut) * 0.85;
        ring.scale.setScalar(1.0 + Math.sin(elapsed * 2.4 + index) * 0.22 + beamProgress * 0.6);
        ring.position.y = index === 0 ? 0.35 : 1.05;
        ring.rotation.y += dt * (index === 0 ? 1.3 : -1.3);
      });
      const particleMaterial = effect.points.material as THREE.PointsMaterial;
      particleMaterial.opacity =
        THREE.MathUtils.smoothstep(elapsed / 0.35, 0, 1) *
        (1 - THREE.MathUtils.smoothstep((elapsed - 4.45) / 0.65, 0, 1)) *
        0.9;
      const count = effect.pointPositions.length / 3;
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2 + elapsed * 1.65;
        const r = elapsed < 2.15 ? THREE.MathUtils.lerp(1.85, 0.92, charge) : 0.92 + beamProgress * 1.4;
        effect.pointPositions[i * 3] = Math.cos(angle) * r;
        effect.pointPositions[i * 3 + 1] = 0.45 + (i % 4) * 0.24;
        effect.pointPositions[i * 3 + 2] = Math.sin(angle) * r;
      }
      (effect.points.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      return;
    }

    if (ability === 'anchor') {
      // Phase 1 (0..3.3s): temporal energy spirals inward to form a stable circular field around the robot.
      // Phase 2 (3.3..5.2s): final activation pulse locks the field and ripples outward.
      const fieldForm = THREE.MathUtils.smoothstep(elapsed / 2.2, 0, 1);
      const pulseElapsed = Math.max(0, elapsed - 3.3);
      const pulseProgress = THREE.MathUtils.clamp(pulseElapsed / 1.85, 0, 1);
      if (this.robot instanceof RobotCharacter) {
        const boost =
          elapsed < 3.3
            ? fieldForm * 0.92
            : 0.92 * (1 - THREE.MathUtils.smoothstep(pulseProgress, 0.25, 1) * 0.8);
        this.robot.setUnlockChargeBoost(boost);
      }
      if (elapsed >= 3.3 && !this.pulseUnlockBurstFired) {
        this.pulseUnlockBurstFired = true;
        this.triggerRobotAnimation('anchor');
        this.sound.playTemporalAnchor();
        this.sound.vibrate('anchor');
      }

      effect.rings.forEach((ring, index) => {
        const material = ring.material as THREE.MeshBasicMaterial;
        if (elapsed < 3.3) {
          const stabilize = THREE.MathUtils.smoothstep((elapsed - index * 0.25) / 1.5, 0, 1);
          material.opacity = stabilize * 0.86;
          ring.scale.setScalar(THREE.MathUtils.lerp(2.1, 1.35 + index * 0.28, stabilize));
          ring.position.y = index === 0 ? 0.3 : 1.05;
          ring.rotation.y += dt * (index === 0 ? 0.9 : -0.9);
        } else {
          const expand = THREE.MathUtils.clamp((pulseElapsed - index * 0.16) / 1.65, 0, 1);
          material.opacity = (1 - expand) * 0.9;
          ring.scale.setScalar(1.35 + expand * (index === 0 ? 5.6 : 4.2));
          ring.position.y = index === 0 ? 0.3 : 1.05;
          ring.rotation.y += dt * (index === 0 ? 0.6 : -0.6);
        }
      });

      const particleMaterial = effect.points.material as THREE.PointsMaterial;
      particleMaterial.opacity =
        THREE.MathUtils.smoothstep(elapsed / 0.4, 0, 1) *
        (1 - THREE.MathUtils.smoothstep((elapsed - 4.55) / 0.6, 0, 1)) *
        0.9;
      const count = effect.pointPositions.length / 3;
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2 + elapsed * (elapsed < 3.3 ? 1.55 : 0.75);
        const r =
          elapsed < 3.3
            ? THREE.MathUtils.lerp(2.1, 1.18, fieldForm)
            : 1.18 + THREE.MathUtils.smoothstep(pulseProgress, 0, 1) * 4.4;
        effect.pointPositions[i * 3] = Math.cos(angle) * r;
        effect.pointPositions[i * 3 + 1] = 0.38 + (i % 4) * 0.24;
        effect.pointPositions[i * 3 + 2] = Math.sin(angle) * r;
      }
      (effect.points.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      return;
    }

    if (ability === 'scanner') {
      const scanWave = THREE.MathUtils.clamp(elapsed / 2.2, 0, 1);
      const sweepElapsed = Math.max(0, elapsed - 1.9);
      const sweepProgress = THREE.MathUtils.clamp(sweepElapsed / 2.6, 0, 1);
      if (this.robot instanceof RobotCharacter) {
        this.robot.setUnlockChargeBoost(Math.sin(scanWave * Math.PI * 0.5) * (1 - sweepProgress * 0.45));
      }
      if (elapsed >= 2.15 && !this.pulseUnlockBurstFired) {
        this.pulseUnlockBurstFired = true;
        this.triggerRobotAnimation('scan');
        this.sound.playTemporalScanner(true);
        this.sound.vibrate('scan');
      }
      effect.rings.forEach((ring, index) => {
        const ringU = THREE.MathUtils.clamp((sweepElapsed - index * 0.25) / 2.0, 0, 1);
        const material = ring.material as THREE.MeshBasicMaterial;
        material.opacity = elapsed >= 1.9 ? Math.sin(ringU * Math.PI) * 0.85 : 0;
        ring.scale.setScalar(0.35 + ringU * (index === 0 ? 5.2 : 3.8));
        ring.position.y = 0.25 + Math.sin(elapsed * 2.2 + index) * 0.55 + 0.65;
      });
      const particleMaterial = effect.points.material as THREE.PointsMaterial;
      particleMaterial.opacity =
        THREE.MathUtils.smoothstep(elapsed / 0.35, 0, 1) *
        (1 - THREE.MathUtils.smoothstep((elapsed - 4.3) / 0.6, 0, 1)) *
        0.88;
      const count = effect.pointPositions.length / 3;
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2 + elapsed * 1.4;
        const r = elapsed < 1.9 ? 0.72 : 0.72 + sweepProgress * 4.4;
        effect.pointPositions[i * 3] = Math.cos(angle) * r;
        effect.pointPositions[i * 3 + 1] = 0.5 + (i % 5) * 0.22;
        effect.pointPositions[i * 3 + 2] = Math.sin(angle) * r;
      }
      (effect.points.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      return;
    }

    if (ability === 'pulse') {
      const chargePhase = THREE.MathUtils.clamp(elapsed / 2.65, 0, 1);
      const burstElapsed = Math.max(0, elapsed - 2.65);
      const burstProgress = THREE.MathUtils.clamp(burstElapsed / 2.45, 0, 1);
      if (this.robot instanceof RobotCharacter) {
        const glowRamp =
          elapsed < 2.65
            ? THREE.MathUtils.smoothstep(chargePhase, 0, 1)
            : 1 - THREE.MathUtils.smoothstep(burstProgress, 0.15, 1) * 0.85;
        this.robot.setUnlockChargeBoost(glowRamp);
      }

      if (elapsed >= 2.65 && !this.pulseUnlockBurstFired) {
        this.pulseUnlockBurstFired = true;
        this.triggerRobotAnimation('pulse');
        this.sound.playEnergyPulse();
        this.sound.vibrate('pulse');
      }

      effect.rings.forEach((ring, index) => {
        const ringU = THREE.MathUtils.clamp((burstElapsed - index * 0.22) / 1.85, 0, 1);
        const material = ring.material as THREE.MeshBasicMaterial;
        material.opacity = elapsed >= 2.65 ? Math.sin(ringU * Math.PI) * (index === 0 ? 0.92 : 0.68) : 0;
        ring.scale.setScalar(0.2 + ringU * (index === 0 ? 6.4 : 4.8));
      });

      const particleMaterial = effect.points.material as THREE.PointsMaterial;
      const particleFade =
        THREE.MathUtils.smoothstep(elapsed / 0.35, 0, 1) *
        (1 - THREE.MathUtils.smoothstep((elapsed - 4.7) / 0.6, 0, 1));
      particleMaterial.opacity = particleFade * 0.92;
      const count = effect.pointPositions.length / 3;
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2 + elapsed * (elapsed < 2.65 ? 2.2 : 0.8);
        if (elapsed < 2.65) {
          const radius = THREE.MathUtils.lerp(1.45, 0.12, THREE.MathUtils.smoothstep(chargePhase, 0, 1));
          effect.pointPositions[i * 3] = Math.cos(angle) * radius;
          effect.pointPositions[i * 3 + 1] = 0.88 + Math.sin(angle * 2 + i) * radius * 0.28;
          effect.pointPositions[i * 3 + 2] = Math.sin(angle) * radius;
        } else {
          const expRadius = THREE.MathUtils.lerp(0.18, 5.2, THREE.MathUtils.smoothstep(burstProgress, 0, 1));
          effect.pointPositions[i * 3] = Math.cos(angle) * expRadius;
          effect.pointPositions[i * 3 + 1] = 0.72 + (i % 4) * 0.14 - burstProgress * 0.28;
          effect.pointPositions[i * 3 + 2] = Math.sin(angle) * expRadius;
        }
      }
      (effect.points.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      return;
    }

    effect.rings.forEach((ring, index) => {
      const localProgress = THREE.MathUtils.clamp((elapsed - index * 0.42) / 2.25, 0, 1);
      const material = ring.material as THREE.MeshBasicMaterial;
      material.opacity = Math.sin(localProgress * Math.PI) * 0.78;
      ring.scale.setScalar(0.18 + localProgress * 2.1);
      ring.rotation.y += dt * 0.72 * (index === 0 ? 1 : -1);
    });

    const particleMaterial = effect.points.material as THREE.PointsMaterial;
    const particleFade =
      THREE.MathUtils.smoothstep(elapsed / 0.35, 0, 1) *
      (1 - THREE.MathUtils.smoothstep((elapsed - 4.95) / 0.55, 0, 1));
    particleMaterial.opacity = particleFade * 0.82;
    const attraction = THREE.MathUtils.smoothstep(elapsed / 3.2, 0, 1);
    const convergence = THREE.MathUtils.smoothstep((elapsed - 4.55) / 0.85, 0, 1);
    const count = effect.pointPositions.length / 3;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + elapsed * 1.15;
      const radius = THREE.MathUtils.lerp(1.05, 0.2, attraction) * (1 - convergence * 0.9);
      effect.pointPositions[i * 3] = Math.cos(angle) * radius;
      effect.pointPositions[i * 3 + 1] =
        0.28 + (i % 5) * 0.22 + Math.sin(elapsed * 2.6 + i) * 0.035;
      effect.pointPositions[i * 3 + 2] = Math.sin(angle) * radius;
    }
    (effect.points.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    for (let i = 0; i < effect.shards.count; i++) {
      const angle = (i / effect.shards.count) * Math.PI * 2 - elapsed * 0.8;
      const radius =
        THREE.MathUtils.lerp(0.95, 0.24, attraction) * (1 - convergence * 0.85);
      _magnetShardTransform.position.set(
        Math.cos(angle) * radius,
        0.42 + (i % 3) * 0.24 + Math.sin(elapsed * 2 + i) * 0.035,
        Math.sin(angle) * radius
      );
      _magnetShardTransform.rotation.set(elapsed + i, elapsed * 0.7 + i, elapsed * 0.5);
      _magnetShardTransform.scale.setScalar(0.72 + (i % 2) * 0.32);
      _magnetShardTransform.updateMatrix();
      effect.shards.setMatrixAt(i, _magnetShardTransform.matrix);
    }
    effect.shards.instanceMatrix.needsUpdate = true;
  }

  private beginMagnetUnlockAnnouncement() {
    const cinematic = this.activeCinematic;
    if (!cinematic || cinematic.kind !== 'abilityUnlock') return;

    this.storySystem.updateCarryBeam(null, null);
    this.disposeMagnetAwakeningEffect();
    this.magnetUnlockDimFactor = 1;
    this.camera.position.copy(cinematic.fromPos);
    this.camera.lookAt(cinematic.fromLook);
    _currentCamPos.copy(cinematic.fromPos);
    _currentLookTarget.copy(cinematic.fromLook);
    if (this.robot instanceof RobotCharacter) {
      this.robot.setUnlockChargeBoost(0);
      this.robot.triggerInteractPulse();
    }

    const announcement = ABILITY_UNLOCK_CINEMATICS[cinematic.ability ?? 'magnetic'];
    cinematic.abilityPhase = 'announcement';
    cinematic.elapsed = 0;
    cinematic.duration = announcement.announcementDuration;
    cinematic.title = announcement.announcementTitle;
    cinematic.subtitle = announcement.announcementSubtitle;
    cinematic.body = announcement.announcementBody;
    this.pushHudState(true);
  }

  private disposeMagnetAwakeningEffect() {
    const effect = this.magnetAwakeningEffect;
    if (!effect) return;

    effect.group.removeFromParent();
    effect.geometries.forEach((geometry) => geometry.dispose());
    effect.materials.forEach((material) => material.dispose());
    this.magnetAwakeningEffect = null;
  }

  private finishMagnetUnlockCinematic(continueWithQueuedShot: boolean, notifyHud = true) {
    if (this.activeCinematic?.kind !== 'abilityUnlock') return;

    const cinematic = this.activeCinematic;
    this.activeCinematic = null;
    this.storySystem?.updateCarryBeam(null, null);
    this.disposeMagnetAwakeningEffect();
    if (this.robot instanceof RobotCharacter) this.robot.setUnlockChargeBoost(0);
    this.magnetUnlockDimFactor = 1;
    this.playerVel.set(0, 0, 0);
    this.clearKeys();
    this.camera.position.copy(cinematic.fromPos);
    this.camera.lookAt(cinematic.fromLook);
    _currentCamPos.copy(cinematic.fromPos);
    _currentLookTarget.copy(cinematic.fromLook);

    if (continueWithQueuedShot) {
      this.startNextQueuedCinematicShot();
    } else if (notifyHud) {
      this.pushHudState(true);
    }
  }

  private initEnergyPulseVfx() {
    const group = new THREE.Group();
    group.name = 'EnergyPulseLiveVfx';
    group.visible = false;

    const primaryGeo = new THREE.RingGeometry(0.75, 1.0, 48);
    primaryGeo.rotateX(-Math.PI / 2);
    const primaryMat = new THREE.MeshBasicMaterial({
      color: 0x67f5ff,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const primaryRing = new THREE.Mesh(primaryGeo, primaryMat);
    primaryRing.position.y = 0.25;
    group.add(primaryRing);

    const secondaryGeo = new THREE.TorusGeometry(0.92, 0.032, 8, 48);
    secondaryGeo.rotateX(-Math.PI / 2);
    const secondaryMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const secondaryRing = new THREE.Mesh(secondaryGeo, secondaryMat);
    secondaryRing.position.y = 0.75;
    group.add(secondaryRing);

    const sparkCount = 24;
    const sparkPositions = new Float32Array(sparkCount * 3);
    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(sparkPositions, 3).setUsage(THREE.DynamicDrawUsage)
    );
    const sparkMat = new THREE.PointsMaterial({
      color: 0xcffafe,
      size: 0.08,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    const sparkPoints = new THREE.Points(sparkGeo, sparkMat);
    sparkPoints.frustumCulled = false;
    group.add(sparkPoints);

    this.scene.add(group);
    this.pulseVfxGroup = group;
    this.pulsePrimaryRing = primaryRing;
    this.pulseSecondaryRing = secondaryRing;
    this.pulseBurstPoints = sparkPoints;
    this.pulseBurstPositions = sparkPositions;
  }

  private triggerEnergyPulseVfx(origin: THREE.Vector3) {
    if (!this.pulseVfxGroup) return;
    this.pulseVfxOrigin.copy(origin);
    this.pulseVfxGroup.position.copy(origin);
    this.pulseVfxGroup.visible = true;
    this.pulseVfxTimer = this.pulseVfxDuration;
  }

  private updateEnergyPulseVfx(dt: number) {
    if (!this.pulseVfxGroup || this.pulseVfxTimer <= 0) return;
    this.pulseVfxTimer = Math.max(0, this.pulseVfxTimer - dt);
    const u = 1 - this.pulseVfxTimer / this.pulseVfxDuration;
    if (this.pulseVfxTimer <= 0) {
      this.pulseVfxGroup.visible = false;
      return;
    }

    const radius = 0.4 + u * 6.8;
    const fade = (1 - u) * Math.min(1, u * 6);
    if (this.pulsePrimaryRing) {
      this.pulsePrimaryRing.scale.setScalar(radius);
      (this.pulsePrimaryRing.material as THREE.MeshBasicMaterial).opacity = fade * 0.85;
    }
    if (this.pulseSecondaryRing) {
      this.pulseSecondaryRing.scale.setScalar(0.35 + u * 5.6);
      (this.pulseSecondaryRing.material as THREE.MeshBasicMaterial).opacity = fade * 0.75;
    }
    if (this.pulseBurstPoints && this.pulseBurstPositions) {
      const count = this.pulseBurstPositions.length / 3;
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2 + u * 0.8;
        const r = 0.35 + u * 6.4;
        this.pulseBurstPositions[i * 3] = Math.cos(ang) * r;
        this.pulseBurstPositions[i * 3 + 1] = 0.72 + Math.sin(u * Math.PI + i) * 0.25;
        this.pulseBurstPositions[i * 3 + 2] = Math.sin(ang) * r;
      }
      (this.pulseBurstPoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (this.pulseBurstPoints.material as THREE.PointsMaterial).opacity = fade * 0.92;
    }
  }

  private disposeEnergyPulseVfx() {
    if (!this.pulseVfxGroup) return;
    this.pulseVfxGroup.removeFromParent();
    this.pulsePrimaryRing?.geometry.dispose();
    (this.pulsePrimaryRing?.material as THREE.Material | undefined)?.dispose();
    this.pulseSecondaryRing?.geometry.dispose();
    (this.pulseSecondaryRing?.material as THREE.Material | undefined)?.dispose();
    this.pulseBurstPoints?.geometry.dispose();
    (this.pulseBurstPoints?.material as THREE.Material | undefined)?.dispose();
    this.pulseVfxGroup = null;
    this.pulsePrimaryRing = null;
    this.pulseSecondaryRing = null;
    this.pulseBurstPoints = null;
    this.pulseBurstPositions = null;
  }

  private initTemporalScanVfx() {
    const group = new THREE.Group();
    group.name = 'TemporalScannerLiveVfx';
    group.visible = false;

    const primaryGeo = new THREE.RingGeometry(0.85, 1.0, 48);
    primaryGeo.rotateX(-Math.PI / 2);
    const primaryMat = new THREE.MeshBasicMaterial({
      color: 0x38f2ff,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const primaryRing = new THREE.Mesh(primaryGeo, primaryMat);
    primaryRing.position.y = 0.35;
    group.add(primaryRing);

    const secondaryGeo = new THREE.TorusGeometry(0.95, 0.025, 8, 48);
    secondaryGeo.rotateX(-Math.PI / 2);
    const secondaryMat = new THREE.MeshBasicMaterial({
      color: 0x93f5ff,
      transparent: true,
      opacity: 0.7,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const secondaryRing = new THREE.Mesh(secondaryGeo, secondaryMat);
    secondaryRing.position.y = 1.05;
    group.add(secondaryRing);

    const ptCount = 24;
    const ptPositions = new Float32Array(ptCount * 3);
    const ptGeo = new THREE.BufferGeometry();
    ptGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(ptPositions, 3).setUsage(THREE.DynamicDrawUsage)
    );
    const ptMat = new THREE.PointsMaterial({
      color: 0xbef9ff,
      size: 0.075,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    const ptPoints = new THREE.Points(ptGeo, ptMat);
    ptPoints.frustumCulled = false;
    group.add(ptPoints);

    this.scene.add(group);
    this.scanVfxGroup = group;
    this.scanPrimaryRing = primaryRing;
    this.scanSecondaryRing = secondaryRing;
    this.scanBurstPoints = ptPoints;
    this.scanBurstPositions = ptPositions;
  }

  private triggerTemporalScanVfx(origin: THREE.Vector3) {
    if (!this.scanVfxGroup) return;
    this.scanVfxGroup.position.copy(origin);
    this.scanVfxGroup.visible = true;
    this.scanVfxTimer = this.scanVfxDuration;
  }

  private updateTemporalScanVfx(dt: number) {
    if (!this.scanVfxGroup || this.scanVfxTimer <= 0) return;
    this.scanVfxTimer = Math.max(0, this.scanVfxTimer - dt);
    const u = 1 - this.scanVfxTimer / this.scanVfxDuration;
    if (this.scanVfxTimer <= 0) {
      this.scanVfxGroup.visible = false;
      return;
    }

    const fade = (1 - u) * Math.min(1, u * 6);
    if (this.scanPrimaryRing) {
      this.scanPrimaryRing.scale.setScalar(0.5 + u * 7.6);
      (this.scanPrimaryRing.material as THREE.MeshBasicMaterial).opacity = fade * 0.78;
    }
    if (this.scanSecondaryRing) {
      this.scanSecondaryRing.scale.setScalar(0.45 + u * 6.5);
      this.scanSecondaryRing.position.y = 0.45 + u * 1.35;
      (this.scanSecondaryRing.material as THREE.MeshBasicMaterial).opacity = fade * 0.72;
    }
    if (this.scanBurstPoints && this.scanBurstPositions) {
      const count = this.scanBurstPositions.length / 3;
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2 - u * 1.1;
        const r = 0.45 + u * 7.2;
        this.scanBurstPositions[i * 3] = Math.cos(ang) * r;
        this.scanBurstPositions[i * 3 + 1] = 0.4 + (i % 4) * 0.3 + Math.sin(u * Math.PI) * 0.4;
        this.scanBurstPositions[i * 3 + 2] = Math.sin(ang) * r;
      }
      (this.scanBurstPoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (this.scanBurstPoints.material as THREE.PointsMaterial).opacity = fade * 0.9;
    }
  }

  private disposeTemporalScanVfx() {
    if (!this.scanVfxGroup) return;
    this.scanVfxGroup.removeFromParent();
    this.scanPrimaryRing?.geometry.dispose();
    (this.scanPrimaryRing?.material as THREE.Material | undefined)?.dispose();
    this.scanSecondaryRing?.geometry.dispose();
    (this.scanSecondaryRing?.material as THREE.Material | undefined)?.dispose();
    this.scanBurstPoints?.geometry.dispose();
    (this.scanBurstPoints?.material as THREE.Material | undefined)?.dispose();
    this.scanVfxGroup = null;
    this.scanPrimaryRing = null;
    this.scanSecondaryRing = null;
    this.scanBurstPoints = null;
    this.scanBurstPositions = null;
  }

  private startNextQueuedCinematicShot() {
    const queuedShot = this.pendingCinematicShots.shift();
    if (!queuedShot) {
      this.pushHudState(true);
      return;
    }

    this.triggerCinematicShot(
      queuedShot.title,
      queuedShot.subtitle,
      queuedShot.fromPos,
      queuedShot.toPos,
      queuedShot.fromLook,
      queuedShot.toLook,
      queuedShot.duration
    );
  }

  private triggerRobotAnimation(event: RobotAnimationEvent) {
    if (this.robot instanceof RobotCharacter) {
      this.robot.triggerAnimation(event);
    } else {
      this.robot.triggerInteractPulse();
    }
  }

  private setRobotCarrying(carrying: boolean) {
    if (this.robot instanceof RobotCharacter) {
      this.robot.setCarryingState(carrying);
    }
  }

  private updateAtmosphere(dt: number) {
    const targetBlend = this.timeState === 'past' ? 1 : 0;
    this.chronoBlend = THREE.MathUtils.damp(this.chronoBlend, targetBlend, 5.5, dt);

    if (this.phase === 'ending_cinematic' || this.phase === 'campaign_complete') {
      const targetColor = this.endingChoice === 'restore' ? _restoreSkyColor : _destroySkyColor;
      if (this.scene.background instanceof THREE.Color) {
        this.scene.background.lerp(targetColor, 1 - Math.exp(-1.5 * dt));
      }
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.color.lerp(targetColor, 1 - Math.exp(-1.5 * dt));
      }
      this.sunLight.intensity = THREE.MathUtils.damp(
        this.sunLight.intensity,
        this.endingChoice === 'restore' ? 2.55 : 2.3,
        1.5,
        dt
      );
      this.applyMagnetUnlockLighting();
      return;
    }

    const baseSky =
      this.currentLevelId === 'level8'
        ? _beyondWallsSkyColor
        : this.currentLevelId === 'origin' ||
            this.currentLevelId === 'level7' ||
            this.currentLevelId === 'level6' ||
            this.currentLevelId === 'level5'
          ? _originSkyColor
          : _presentSkyColor;
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.copy(baseSky).lerp(_pastSkyColor, this.chronoBlend);
    }
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(baseSky).lerp(_pastSkyColor, this.chronoBlend);
      const targetDensity = this.currentLevelId === 'level8' ? 0.0056 : 0.0108;
      this.scene.fog.density = THREE.MathUtils.damp(this.scene.fog.density, targetDensity, 4.0, dt);
    }
    this.sunLight.color.copy(_presentSunColor).lerp(_pastSunColor, this.chronoBlend);
    this.sunLight.intensity = THREE.MathUtils.lerp(
      this.currentLevelId === 'level8' ? 2.25 : 2.05,
      2.35,
      this.chronoBlend
    );
    this.rimLight.color.copy(_presentRimColor).lerp(_pastRimColor, this.chronoBlend);
    this.applyMagnetUnlockLighting();
  }

  private applyMagnetUnlockLighting() {
    this.hemisphereLight.intensity = 0.82 * this.magnetUnlockDimFactor;
    this.sunLight.intensity *= this.magnetUnlockDimFactor;
    this.rimLight.intensity = 0.65 * this.magnetUnlockDimFactor;
  }

  private stepMenuOrCinematic(dt: number, elapsed: number) {
    this.updateAtmosphere(dt);
    this.world.update(elapsed, dt);
    this.storySystem.update(elapsed, dt, false);
    this.robot.update(dt, elapsed, 0, 0, true, 0);

    if (this.phase === 'menu') {
      // Atmospheric slow orbit overlooking Awakening Pad, Railway, and The Origin
      const ang = elapsed * 0.08;
      this.camera.position.set(
        Math.sin(ang) * 26,
        11.5 + Math.sin(elapsed * 0.25) * 1.4,
        14 + Math.cos(ang) * 16
      );
      this.camera.lookAt(0, 6.5, -36);
    } else if (this.phase === 'loading') {
      this.loadingElapsed += dt;

      if (this.loadingAssetsDone && this.loadingElapsed >= 0.45) {
        if (this.loadingTargetPhase === 'intro') {
          this.phase = 'intro';
          this.introIndex = 0;
          this.introSlideTimer = 0;
          this.sound.playIntroPulse(0);
        } else {
          this.phase = this.previousActivePhase;
          if (this.phase === 'tutorial') {
            this.enterTutorial();
          } else {
            this.updateMusicMood();
            this.queueAreaDiscovery(this.currentLevelId);
            const obj = this.storySystem.getCurrentObjective(this.carriedMagnetObj?.id ?? null);
            this.showLog(`Resumed · ${CHECKPOINT_LABELS[this.checkpoint]}`, obj.detail, 6.5);
          }
        }
        this.pushHudState(true);
      } else {
        this.pushHudState(false);
      }
    } else if (this.phase === 'intro') {
      this.introSlideTimer += dt;
      if (this.introSlideTimer >= 5.5) {
        this.introSlideTimer = 0;
        if (this.introIndex + 1 < INTRO_SLIDES.length) {
          this.introIndex += 1;
          this.sound.playIntroPulse(this.introIndex);
          this.pushHudState(true);
        } else {
          this.enterTutorial();
          return;
        }
      }

      // 3-act cinematic camera flight across the world toward Awakening Pad
      const t = THREE.MathUtils.clamp((this.introIndex * 5.5 + this.introSlideTimer) / 16.5, 0, 1);
      const camX = THREE.MathUtils.lerp(-18, 0, t) + Math.sin(t * Math.PI) * 9;
      const camY = THREE.MathUtils.lerp(22, 4.2, t);
      const camZ = THREE.MathUtils.lerp(-35, 25.5, t);
      this.camera.position.set(camX, camY, camZ);
      const lookZ = THREE.MathUtils.lerp(-90, 16, t);
      const lookY = THREE.MathUtils.lerp(18, 1.4, t);
      this.camera.lookAt(0, lookY, lookZ);
    } else if (this.phase === 'ending_cinematic') {
      this.endingCinematicTimer += dt;
      const dur = 6.8;
      const t = THREE.MathUtils.clamp(this.endingCinematicTimer / dur, 0, 1);

      if (this.endingChoice === 'restore') {
        const ang = t * 1.4 - 0.6;
        this.camera.position.set(
          Math.sin(ang) * THREE.MathUtils.lerp(8, 22, t),
          THREE.MathUtils.lerp(3.2, 24.0, t),
          -104 + Math.cos(ang) * THREE.MathUtils.lerp(11, 28, t)
        );
        this.camera.lookAt(0, THREE.MathUtils.lerp(2.2, 18.0, t), -104);
      } else {
        this.camera.position.set(
          THREE.MathUtils.lerp(-6.5, 9.5, t),
          THREE.MathUtils.lerp(2.6, 8.2, t),
          THREE.MathUtils.lerp(-112, -90, t)
        );
        this.camera.lookAt(0, THREE.MathUtils.lerp(2.0, 4.5, t), THREE.MathUtils.lerp(-106, -52, t));
      }

      if (this.endingCinematicTimer >= dur) {
        this.finishEndingCinematic();
      } else {
        this.pushHudState(false);
      }
    }
  }

  private stepSimulation(dt: number, elapsed: number) {
    if (this.mobilePortraitBlocked) return;

    if (
      this.phase === 'menu' ||
      this.phase === 'loading' ||
      this.phase === 'intro' ||
      this.phase === 'ending_cinematic'
    ) {
      this.stepMenuOrCinematic(dt, elapsed);
      return;
    }

    if (this.phase === 'paused' || this.phase === 'ending' || this.phase === 'campaign_complete') {
      // Keep ambient visual world gently alive while gameplay physics freeze
      this.updateAtmosphere(dt);
      this.world.update(elapsed, dt);
      this.storySystem.update(elapsed, dt, false);
      return;
    }

    if (this.mapOpen) {
      this.updateAtmosphere(dt);
      this.world.update(elapsed, dt);
      this.storySystem.update(elapsed, dt, false);
      if (this.mapDiscoveryNoticeTimer > 0) {
        this.mapDiscoveryNoticeTimer -= dt;
        if (this.mapDiscoveryNoticeTimer <= 0) this.mapDiscoveryNotice = null;
      }
      this.pushHudState(false);
      return;
    }

    if (this.areaTransition) {
      this.stepAreaDiscoveryTransition(dt, elapsed);
      return;
    }

    if (this.activeCinematic?.kind === 'abilityUnlock') {
      this.stepMagnetUnlockCinematic(dt, elapsed);
      return;
    }

    if (this.areaTransitionCooldown > 0) {
      this.areaTransitionCooldown = Math.max(0, this.areaTransitionCooldown - dt);
    }

    this.playTimeSeconds += dt;
    if (this.chronoCooldown > 0) {
      this.chronoCooldown = Math.max(0, this.chronoCooldown - dt);
    }
    if (this.energyPulseCooldown > 0) {
      this.energyPulseCooldown = Math.max(0, this.energyPulseCooldown - dt);
    }
    if (this.temporalScannerCooldown > 0) {
      this.temporalScannerCooldown = Math.max(0, this.temporalScannerCooldown - dt);
    }
    if (this.temporalAnchorCooldown > 0) {
      this.temporalAnchorCooldown = Math.max(0, this.temporalAnchorCooldown - dt);
    }
    if (this.magneticTetherCooldown > 0) {
      this.magneticTetherCooldown = Math.max(0, this.magneticTetherCooldown - dt);
    }
    const expiredAnchorLabel = this.storySystem.updateTemporalAnchor(dt);
    if (expiredAnchorLabel) {
      this.sound.playTemporalAnchorExpire();
      this.sound.vibrate('anchor');
      this.saveCurrentGame();
      this.pushHudState(true);
    }
    this.updateEnergyPulseVfx(dt);
    this.updateTemporalScanVfx(dt);

    this.updateAtmosphere(dt);

    let supportY = this.playerPos.y;
    if (this.tetherPullState) {
      const pull = this.tetherPullState;
      pull.elapsed += dt;
      const u = THREE.MathUtils.clamp(pull.elapsed / pull.duration, 0, 1);
      const ease = u * u * (3 - 2 * u);
      const span = pull.startPos.distanceTo(pull.anchor.landingPos);
      const arcY = Math.sin(u * Math.PI) * Math.min(2.2, 0.75 + span * 0.08);
      this.playerPos.lerpVectors(pull.startPos, pull.anchor.landingPos, ease);
      this.playerPos.y += arcY;
      this.playerVel.set(0, 0, 0);
      this.isGrounded = false;
      this.jumpQueued = false;

      const dx = pull.anchor.anchorPos.x - this.playerPos.x;
      const dz = pull.anchor.anchorPos.z - this.playerPos.z;
      if (dx * dx + dz * dz > 0.001) {
        this.playerYaw = Math.atan2(dx, dz);
      }

      this.robot.root.position.copy(this.playerPos);
      this.robot.root.rotation.y = this.playerYaw;
      this.robot.update(dt, elapsed, 8.5, 0, false, 0);
      supportY = groundHeightAt(this.playerPos.x, this.playerPos.z);
      this.robot.updateContactShadow(Math.max(0, this.playerPos.y - supportY));
      _chestOrigin.set(this.playerPos.x, this.playerPos.y + 0.9, this.playerPos.z);
      this.storySystem.updateCarryBeam(_chestOrigin, pull.anchor.anchorPos);

      if (u >= 1) {
        this.playerPos.copy(pull.anchor.landingPos);
        this.collisions.resolveHorizontal(this.playerPos, 0.42, 1.45);
        this.playerVel.set(0, 0, 0);
        this.isGrounded = true;
        this.robot.root.position.copy(this.playerPos);
        this.storySystem.updateCarryBeam(null, null);
        const arrivedAnchor = pull.anchor;
        this.tetherPullState = null;
        arrivedAnchor.onArrive?.();
        this.sound.playLand();
        this.saveCurrentGame();
        this.pushHudState(true);
      }
      this.nearbyTetherTarget = null;
    } else {
      // 1. Determine camera-relative movement vector on XZ plane
      _forward.set(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw)).normalize();
      _right.set(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw)).normalize();

      let inputForward = this.touchMoveY;
      let inputRight = this.touchMoveX;
      if (this.keys['KeyW'] || this.keys['ArrowUp']) inputForward += 1;
      if (this.keys['KeyS'] || this.keys['ArrowDown']) inputForward -= 1;
      if (this.keys['KeyD'] || this.keys['ArrowRight']) inputRight += 1;
      if (this.keys['KeyA'] || this.keys['ArrowLeft']) inputRight -= 1;

      _moveDir.set(0, 0, 0);
      _moveDir.addScaledVector(_forward, inputForward);
      _moveDir.addScaledVector(_right, inputRight);

      const rawMag = _moveDir.length();
      const moveScale = Math.min(1, rawMag);
      const hasInput = rawMag > 0.04;
      if (hasInput) {
        _moveDir.divideScalar(rawMag);
      }

      // 2. Smooth acceleration & deceleration (supports analog stick speed scaling)
      const maxSpeed = 7.4 * moveScale;
      const accel = this.isGrounded ? 15 : 6.5;
      const targetVx = hasInput ? _moveDir.x * maxSpeed : 0;
      const targetVz = hasInput ? _moveDir.z * maxSpeed : 0;

      this.playerVel.x = THREE.MathUtils.damp(this.playerVel.x, targetVx, accel, dt);
      this.playerVel.z = THREE.MathUtils.damp(this.playerVel.z, targetVz, accel, dt);

      // 3. Jumping & gravity
      if (this.isGrounded) {
        this.coyoteTimer = 0.11;
      } else {
        this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
      }

      if (this.jumpQueued) {
        if (this.coyoteTimer > 0 && !this.outOfBounds) {
          this.playerVel.y = 8.8;
          this.isGrounded = false;
          this.coyoteTimer = 0;
          this.sound.playJump();
          if (this.phase === 'tutorial' && this.currentTutorialStep() === 'jump') {
            this.tutJumped = true;
          }
        }
        this.jumpQueued = false;
      }

      this.playerVel.y -= 23.0 * dt;
      this.playerVel.y = Math.max(-28, this.playerVel.y);

      // 4. Integrate position & resolve collisions
      const prevX = this.playerPos.x;
      const prevY = this.playerPos.y;
      const prevZ = this.playerPos.z;
      const nextX = prevX + this.playerVel.x * dt;
      const nextY = prevY + this.playerVel.y * dt;
      const nextZ = prevZ + this.playerVel.z * dt;
      const sweepSteps = Math.max(
        1,
        Math.ceil(Math.max(Math.abs(nextX - prevX), Math.abs(nextY - prevY), Math.abs(nextZ - prevZ)) / 0.2)
      );
      const sweepDeltaX = (nextX - prevX) / sweepSteps;
      const sweepDeltaY = (nextY - prevY) / sweepSteps;
      const sweepDeltaZ = (nextZ - prevZ) / sweepSteps;
      for (let step = 1; step <= sweepSteps; step++) {
        this.playerPos.x += sweepDeltaX;
        this.playerPos.y += sweepDeltaY;
        this.playerPos.z += sweepDeltaZ;
        this.collisions.resolveHorizontal(this.playerPos, 0.42, 1.45);
      }

      if (this.phase === 'tutorial') {
        this.tutMoveAccum += Math.hypot(this.playerPos.x - prevX, this.playerPos.z - prevZ);
      }

      supportY = this.collisions.getSupportHeight(
        this.playerPos.x,
        this.playerPos.z,
        this.playerPos.y,
        0.42
      );
      const wasGrounded = this.isGrounded;

      if (this.playerPos.y <= supportY + 0.02 && this.playerVel.y <= 0) {
        if (!wasGrounded && this.playerVel.y < -3.5) {
          this.sound.playLand();
        }
        this.playerPos.y = supportY;
        this.playerVel.y = 0;
        this.isGrounded = true;
      } else if (this.playerPos.y > supportY + 0.08) {
        this.isGrounded = false;
      }

      // Out-of-bounds check
      const outsideHorizontal =
        this.playerPos.x < PLAYABLE_BOUNDS.minX - 6 ||
        this.playerPos.x > PLAYABLE_BOUNDS.maxX + 6 ||
        this.playerPos.z < PLAYABLE_BOUNDS.minZ - 10 ||
        this.playerPos.z > PLAYABLE_BOUNDS.maxZ + 8;
      const fellIntoAbyss = this.playerPos.y < PLAYABLE_BOUNDS.abyssY;

      if ((fellIntoAbyss || outsideHorizontal) && !this.outOfBounds) {
        this.outOfBounds = true;
        this.exitPointerLock();
        this.pushHudState(true);
      }

      // 5. Smooth character facing toward velocity / input direction
      const horizSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
      let turnRate = 0;
      if (hasInput) {
        const targetYaw = Math.atan2(_moveDir.x, _moveDir.z);
        const diff = shortestAngleDiff(this.playerYaw, targetYaw);
        const prevYaw = this.playerYaw;
        this.playerYaw += diff * (1 - Math.exp(-12 * dt));
        turnRate = (this.playerYaw - prevYaw) / Math.max(dt, 0.001);
      }

      this.robot.root.position.copy(this.playerPos);
      this.robot.root.rotation.y = this.playerYaw;
      this.robot.update(dt, elapsed, horizSpeed, this.playerVel.y, this.isGrounded, turnRate, () => {
        this.sound.playStep(0.92 + Math.random() * 0.16);
      });
      this.robot.updateContactShadow(Math.max(0, this.playerPos.y - supportY));

      // Update carried Magnetic Arm object, tether beam, & proximity socket auto-seat
      if (this.carriedMagnetObj) {
        const holdX = this.playerPos.x + Math.sin(this.playerYaw) * 1.65;
        const holdZ = this.playerPos.z + Math.cos(this.playerYaw) * 1.65;
        const holdFloorY = groundHeightAt(holdX, holdZ);
        const safeFloorY = holdFloorY > -5.5 ? holdFloorY : this.playerPos.y;
        const holdY = Math.max(this.playerPos.y + 0.72, safeFloorY + 0.35);
        _magnetHoldPos.set(holdX, holdY, holdZ);
        this.carriedMagnetObj.mesh.position.lerp(_magnetHoldPos, 1 - Math.exp(-14 * dt));
        _chestOrigin.set(this.playerPos.x, this.playerPos.y + 0.9, this.playerPos.z);
        this.storySystem.updateCarryBeam(
          _chestOrigin,
          _magnetBeamTarget.copy(this.carriedMagnetObj.mesh.position).setY(
            this.carriedMagnetObj.mesh.position.y + 0.5
          )
        );

        const autoSocket =
          this.storySystem.getMatchingSocketForObject(this.carriedMagnetObj, this.playerPos, 1.85) ??
          this.storySystem.getMatchingSocketForObject(
            this.carriedMagnetObj,
            this.carriedMagnetObj.mesh.position,
            1.85
          );
        if (autoSocket) {
          this.snapCarriedObjectToSocket();
        }
      } else {
        this.storySystem.updateCarryBeam(null, null);
      }

      this.nearbyTetherTarget = this.findBestTetherTarget();
    }

    this.nearbyMagnetObj = this.updateNearbyMagnetTarget();

    // 6. Smooth third-person camera follow (or milestone cinematic shot override)
    if (this.activeCinematic) {
      this.activeCinematic.elapsed += dt;
      const u = THREE.MathUtils.clamp(this.activeCinematic.elapsed / this.activeCinematic.duration, 0, 1);
      const ease = u * u * (3 - 2 * u);
      _cinPos.copy(this.activeCinematic.fromPos).lerp(this.activeCinematic.toPos, ease);
      _cinLook.copy(this.activeCinematic.fromLook).lerp(this.activeCinematic.toLook, ease);
      this.camera.position.copy(_cinPos);
      this.camera.lookAt(_cinLook);
      if (this.activeCinematic.elapsed >= this.activeCinematic.duration) {
        this.activeCinematic = null;
        this.startNextQueuedCinematicShot();
      }
    } else {
      this.computeDesiredCamera(_lookTarget, _desiredCamPos);
      const camDamp = 10.5;
      _currentCamPos.x = THREE.MathUtils.damp(_currentCamPos.x, _desiredCamPos.x, camDamp, dt);
      _currentCamPos.y = THREE.MathUtils.damp(_currentCamPos.y, _desiredCamPos.y, camDamp, dt);
      _currentCamPos.z = THREE.MathUtils.damp(_currentCamPos.z, _desiredCamPos.z, camDamp, dt);

      const postGroundY = groundHeightAt(_currentCamPos.x, _currentCamPos.z) + 0.45;
      if (_currentCamPos.y < postGroundY) {
        _currentCamPos.y = postGroundY;
      }

      _currentLookTarget.x = THREE.MathUtils.damp(_currentLookTarget.x, _lookTarget.x, 14, dt);
      _currentLookTarget.y = THREE.MathUtils.damp(_currentLookTarget.y, _lookTarget.y, 14, dt);
      _currentLookTarget.z = THREE.MathUtils.damp(_currentLookTarget.z, _lookTarget.z, 14, dt);

      this.camera.position.copy(_currentCamPos);
      this.camera.lookAt(_currentLookTarget);
    }

    // 7. World ambient & story system update + level transitions
    this.world.update(elapsed, dt);
    this.storySystem.update(
      elapsed,
      dt,
      this.phase === 'gameplay',
      this.playerPos,
      this.carriedMagnetObj?.id ?? null
    );

    const detectedLevel = this.computeLevelId();
    if (detectedLevel !== this.currentLevelId) {
      this.currentLevelId = detectedLevel;
      this.activeScanInspection = null;
      this.updateMusicMood();
      this.queueAreaDiscovery(detectedLevel);
      if (detectedLevel === 'level3' && !this.progress.core2Placed) {
        this.checkpoint = 'substation';
        this.saveCurrentGame();
      } else if (
        detectedLevel === 'level4' &&
        !this.progress.fsPowerTransferred &&
        !this.progress.forgottenSectorCompleted
      ) {
        this.checkpoint = 'forgotten_sector';
        this.saveCurrentGame();
      } else if (
        detectedLevel === 'level5' &&
        !this.progress.psNetworkRestored &&
        !this.progress.powerSurgeCompleted
      ) {
        this.checkpoint = 'power_surge';
        this.saveCurrentGame();
      } else if (
        detectedLevel === 'level6' &&
        !this.progress.laExperimentRestored &&
        !this.progress.livingArchiveCompleted
      ) {
        this.checkpoint = 'living_archive';
        this.saveCurrentGame();
      } else if (
        detectedLevel === 'level7' &&
        !this.progress.frCoreRestored &&
        !this.progress.fracturedRealityCompleted &&
        this.checkpoint !== 'fracture_core' &&
        this.checkpoint !== 'stabilization_control'
      ) {
        this.checkpoint = 'fractured_reality';
        this.saveCurrentGame();
      } else if (
        detectedLevel === 'level8' &&
        !this.progress.beyondWallsCompleted &&
        this.checkpoint !== 'transit_network' &&
        this.checkpoint !== 'exterior_power' &&
        this.checkpoint !== 'observation_platform'
      ) {
        this.checkpoint = 'beyond_walls';
        this.saveCurrentGame();
      } else if (detectedLevel === 'origin' && !this.progress.enteredOriginChamber) {
        this.checkpoint = 'origin_gate';
        this.saveCurrentGame();
      }
    }

    this.mapDiscoveryScanTimer -= dt;
    if (this.mapDiscoveryScanTimer <= 0) {
      this.mapDiscoveryScanTimer = 0.25;
      const discoveries = this.mapSystem.discoverNearby(
        this.getMapLevelId(),
        this.playerPos.x,
        this.playerPos.z,
        this.progress,
        this.timeState,
        this.discoveredMapIds,
        this.storySystem.getMapLocationOverrides()
      );
      if (discoveries.length > 0) {
        this.mapDiscoveryNotice = discoveries.join(', ');
        this.mapDiscoveryNoticeTimer = 4;
        this.saveCurrentGame();
        this.pushHudState(true);
      }
    }
    if (this.mapDiscoveryNoticeTimer > 0) {
      this.mapDiscoveryNoticeTimer -= dt;
      if (this.mapDiscoveryNoticeTimer <= 0) this.mapDiscoveryNotice = null;
    }

    // Spatial arrival cinematics (only during active gameplay when no other shot is playing)
    if (this.phase === 'gameplay' && !this.activeCinematic) {
      if (
        this.progress.awakeningBridgeActivated &&
        !this.progress.seenRailwayView &&
        this.playerPos.z < 10.6
      ) {
        this.progress.seenRailwayView = true;
        this.saveCurrentGame();
        this.triggerCinematicShot(
          'Sector 4 · The Forgotten Railway',
          'A severed freight corridor stretching beneath the distant spire',
          new THREE.Vector3(0, 3.6, 10.2),
          new THREE.Vector3(2.8, 5.2, 6.2),
          new THREE.Vector3(0, 1.6, -2.0),
          new THREE.Vector3(-4.0, 2.2, -16.0),
          2.8
        );
      } else if (
        !this.progress.seenSubstationView &&
        this.playerPos.x < -11.5 &&
        this.playerPos.z < -7.5 &&
        this.playerPos.z > -25.5
      ) {
        this.progress.seenSubstationView = true;
        this.saveCurrentGame();
        this.triggerCinematicShot(
          'Substation 02 · Grid Distribution',
          'Dormant transformers and silos guard the northern power trunk',
          new THREE.Vector3(-11.0, 3.8, -8.5),
          new THREE.Vector3(-14.2, 5.4, -12.5),
          new THREE.Vector3(-22.5, 2.5, -17.5),
          new THREE.Vector3(-25.5, 3.6, -18.5),
          2.7
        );
      } else if (
        this.currentLevelId === 'level4' &&
        !this.progress.seenForgottenSectorView &&
        this.playerPos.x < -24.5 &&
        this.playerPos.z < -24.5 &&
        this.playerPos.z > -30.5
      ) {
        this.progress.seenForgottenSectorView = true;
        this.saveCurrentGame();
        this.triggerCinematicShot(
          'The Descent · Forgotten Sector',
          'Subterranean maintenance decks sealed beneath Substation 02',
          new THREE.Vector3(-23.0, 2.2, -27.5),
          new THREE.Vector3(-28.5, 0.2, -27.5),
          new THREE.Vector3(-36.5, -2.5, -27.5),
          new THREE.Vector3(-44.0, -2.2, -27.5),
          2.6
        );
      } else if (
        this.currentLevelId === 'level4' &&
        !this.progress.seenMachineHallView &&
        this.playerPos.x < -56.5 &&
        this.playerPos.z > -39.5 &&
        this.playerPos.z < -20.5
      ) {
        this.progress.seenMachineHallView = true;
        this.saveCurrentGame();
        this.triggerCinematicShot(
          'The Machine Hall',
          'A severed assembly bay divided by an unbridged maintenance trench',
          new THREE.Vector3(-56.8, -0.8, -25.0),
          new THREE.Vector3(-59.5, 0.2, -29.5),
          new THREE.Vector3(-64.9, -3.0, -31.0),
          new THREE.Vector3(-72.5, -1.6, -28.0),
          2.7
        );
      } else if (
        this.currentLevelId === 'level4' &&
        !this.progress.seenPowerTransferView &&
        this.playerPos.z < -39.8 &&
        this.playerPos.x < -51.0
      ) {
        this.progress.seenPowerTransferView = true;
        this.saveCurrentGame();
        this.triggerCinematicShot(
          'Power Transfer Chamber',
          'High-voltage capacitor banks waiting for sequential shunt coupling',
          new THREE.Vector3(-70.5, -0.8, -40.2),
          new THREE.Vector3(-66.0, -0.4, -44.0),
          new THREE.Vector3(-62.5, -2.6, -43.0),
          new THREE.Vector3(-54.2, -2.4, -43.0),
          2.6
        );
      } else if (
        this.currentLevelId === 'level4' &&
        !this.progress.seenForgottenTerminalView &&
        this.playerPos.x > -50.2 &&
        this.playerPos.x < -28.0 &&
        this.playerPos.z < -35.5 &&
        this.playerPos.z > -45.5 &&
        this.playerPos.y < -1.5
      ) {
        this.progress.seenForgottenTerminalView = true;
        this.saveCurrentGame();
        this.triggerCinematicShot(
          'The Forgotten Terminal',
          'An ancient research link connecting Sector 04 toward the Central Power Facility',
          new THREE.Vector3(-48.5, -1.2, -41.0),
          new THREE.Vector3(-43.0, -0.6, -40.5),
          new THREE.Vector3(-37.5, -1.8, -40.5),
          new THREE.Vector3(-29.0, -1.4, -40.5),
          2.6
        );
      } else if (
        this.currentLevelId === 'level5' &&
        !this.progress.seenPsApproachView &&
        this.playerPos.x >= 18.0 &&
        this.playerPos.z <= -39.5 &&
        this.playerPos.z >= -48.0
      ) {
        this.progress.seenPsApproachView = true;
        this.saveCurrentGame();
        this.triggerCinematicShot(
          'Power Surge · Industrial Approach',
          'Collapsed high-voltage conduits lead east toward the dormant Turbine Hall',
          new THREE.Vector3(16.0, 2.8, -43.5),
          new THREE.Vector3(24.0, 4.4, -43.5),
          new THREE.Vector3(36.0, 1.8, -43.5),
          new THREE.Vector3(53.0, 2.4, -43.5),
          2.7
        );
      } else if (
        this.currentLevelId === 'level5' &&
        !this.progress.seenPsTurbineView &&
        this.playerPos.x >= 52.0 &&
        this.playerPos.z <= -34.5 &&
        this.playerPos.z >= -51.5
      ) {
        this.progress.seenPsTurbineView = true;
        this.saveCurrentGame();
        this.triggerCinematicShot(
          'The Turbine Hall',
          'Twin industrial rotors sit uncoupled above silent generator pits',
          new THREE.Vector3(52.5, 2.6, -43.5),
          new THREE.Vector3(56.5, 4.6, -41.5),
          new THREE.Vector3(62.5, 2.0, -47.0),
          new THREE.Vector3(66.5, 1.8, -40.5),
          2.7
        );
      } else if (
        this.currentLevelId === 'level5' &&
        !this.progress.seenPsNetworkView &&
        this.playerPos.x >= 72.5 &&
        this.playerPos.z >= -52.5
      ) {
        this.progress.seenPsNetworkView = true;
        this.saveCurrentGame();
        this.triggerCinematicShot(
          'The Electrical Network',
          'Severed busbars divide the transformer switching floor',
          new THREE.Vector3(73.2, 3.0, -43.0),
          new THREE.Vector3(76.0, 4.8, -36.5),
          new THREE.Vector3(79.0, 1.8, -34.5),
          new THREE.Vector3(82.0, 2.0, -44.0),
          2.6
        );
      } else if (
        this.currentLevelId === 'level5' &&
        !this.progress.seenPsReactorView &&
        this.playerPos.x >= 55.0 &&
        this.playerPos.z <= -52.5
      ) {
        this.progress.seenPsReactorView = true;
        this.saveCurrentGame();
        this.triggerCinematicShot(
          'The Reactor Chamber',
          'A dormant fusion containment ring awaits mechanical stabilization',
          new THREE.Vector3(79.0, 3.2, -53.5),
          new THREE.Vector3(74.5, 5.2, -57.5),
          new THREE.Vector3(69.5, 2.8, -64.0),
          new THREE.Vector3(65.0, 1.8, -61.0),
          2.8
        );
      } else if (
        this.currentLevelId === 'level5' &&
        !this.progress.seenPsObservatoryView &&
        this.playerPos.x >= 22.0 &&
        this.playerPos.x <= 46.5 &&
        this.playerPos.z <= -57.5
      ) {
        this.progress.seenPsObservatoryView = true;
        this.saveCurrentGame();
        this.triggerCinematicShot(
          'The Control Observatory',
          'Combine Magnetic Arm and Energy Pulse to restore the Central Grid',
          new THREE.Vector3(45.5, 5.4, -64.0),
          new THREE.Vector3(39.0, 6.2, -62.0),
          new THREE.Vector3(31.5, 4.0, -64.0),
          new THREE.Vector3(24.0, 4.2, -64.0),
          2.7
        );
      } else if (
        this.currentLevelId === 'level6' &&
        !this.progress.seenLaEntranceView &&
        this.playerPos.z <= -76.2
      ) {
        this.progress.seenLaEntranceView = true;
        this.saveCurrentGame();
        this.triggerCinematicShot(
          'Level 6 · The Living Archive',
          'A dormant research vault preserving the facility’s pre-disaster truth',
          new THREE.Vector3(34.0, 5.2, -74.5),
          new THREE.Vector3(34.0, 6.0, -79.0),
          new THREE.Vector3(34.0, 4.2, -83.0),
          new THREE.Vector3(36.8, 4.0, -85.5),
          2.6
        );
      } else if (
        this.currentLevelId === 'level6' &&
        !this.progress.seenLaVaultView &&
        this.playerPos.x >= 45.0 &&
        this.playerPos.z >= -102.0
      ) {
        this.progress.seenLaVaultView = true;
        this.saveCurrentGame();
        this.triggerCinematicShot(
          'Data Storage Vault',
          'Row upon row of dark archival servers wait for cryo-bus restoration',
          new THREE.Vector3(44.5, 5.0, -86.0),
          new THREE.Vector3(52.0, 5.8, -88.0),
          new THREE.Vector3(58.0, 4.2, -91.0),
          new THREE.Vector3(59.5, 3.8, -94.5),
          2.6
        );
      } else if (
        this.currentLevelId === 'level6' &&
        !this.progress.seenLaMemoryView &&
        this.playerPos.z <= -103.5 &&
        this.playerPos.x >= 52.0
      ) {
        this.progress.seenLaMemoryView = true;
        this.saveCurrentGame();
        this.triggerCinematicShot(
          'The Memory Chamber',
          'Synchronize the Temporal Scanner to read echoes of damaged hardware',
          new THREE.Vector3(60.0, 5.0, -103.5),
          new THREE.Vector3(63.5, 5.8, -108.0),
          new THREE.Vector3(68.0, 4.2, -114.0),
          new THREE.Vector3(68.0, 4.5, -116.0),
          2.7
        );
      } else if (
        this.currentLevelId === 'level6' &&
        !this.progress.seenLaExperimentView &&
        this.playerPos.x <= 50.5 &&
        this.playerPos.z <= -110.5
      ) {
        this.progress.seenLaExperimentView = true;
        this.saveCurrentGame();
        this.triggerCinematicShot(
          'Experimental Records',
          'Chrono-Lattice containment bays overlooking The Origin chasm',
          new THREE.Vector3(50.5, 5.2, -119.0),
          new THREE.Vector3(43.5, 5.8, -120.5),
          new THREE.Vector3(36.5, 4.2, -122.0),
          new THREE.Vector3(24.0, 4.8, -120.0),
          2.6
        );
      } else if (
        this.currentLevelId === 'level6' &&
        !this.progress.seenLaCoreView &&
        this.playerPos.x <= 40.5 &&
        this.playerPos.z >= -109.2 &&
        this.playerPos.z <= -90.5
      ) {
        this.progress.seenLaCoreView = true;
        this.saveCurrentGame();
        this.triggerCinematicShot(
          'The Archive Core',
          'Restore the Archive Core and scan the damaged research recording beyond the glass',
          new THREE.Vector3(30.5, 5.4, -108.5),
          new THREE.Vector3(32.5, 5.8, -104.5),
          new THREE.Vector3(30.5, 4.8, -100.0),
          new THREE.Vector3(10.0, 5.5, -102.0),
          2.7
        );
      } else if (
        this.currentLevelId === 'level7' &&
        !this.progress.seenFrEntranceView &&
        this.playerPos.z <= -136.0
      ) {
        this.progress.seenFrEntranceView = true;
        this.saveCurrentGame();
        this.triggerCinematicShot(
          'Level 7 · Fractured Reality',
          'A temporal experimentation chamber suspended between unstable moments',
          new THREE.Vector3(37.0, 5.2, -135.2),
          new THREE.Vector3(37.0, 5.8, -140.0),
          new THREE.Vector3(37.0, 4.0, -143.0),
          new THREE.Vector3(42.2, 4.0, -146.5),
          2.6
        );
      } else if (
        this.currentLevelId === 'level7' &&
        !this.progress.seenFrHallView &&
        this.playerPos.x >= 47.0 &&
        this.playerPos.z >= -165.0
      ) {
        this.progress.seenFrHallView = true;
        this.saveCurrentGame();
        this.triggerCinematicShot(
          'The Suspended Hall',
          'Reposition detached span decks across the void using the Magnetic Arm',
          new THREE.Vector3(47.0, 5.4, -147.0),
          new THREE.Vector3(52.5, 6.2, -149.0),
          new THREE.Vector3(65.0, 3.6, -150.0),
          new THREE.Vector3(77.0, 3.8, -150.0),
          2.7
        );
      } else if (
        this.currentLevelId === 'level7' &&
        !this.progress.seenFrObservatoryView &&
        this.playerPos.z <= -167.0 &&
        this.playerPos.x >= 61.0
      ) {
        this.progress.seenFrObservatoryView = true;
        this.saveCurrentGame();
        this.triggerCinematicShot(
          'The Temporal Observatory',
          'Restore the damaged observation astrolabe to unlock Temporal Anchor',
          new THREE.Vector3(79.0, 5.2, -167.5),
          new THREE.Vector3(78.0, 6.0, -173.5),
          new THREE.Vector3(76.0, 4.4, -180.0),
          new THREE.Vector3(64.8, 4.0, -176.2),
          2.7
        );
      } else if (
        this.currentLevelId === 'level7' &&
        !this.progress.seenFrCoreView &&
        this.playerPos.x <= 49.0 &&
        this.playerPos.z >= -203.0
      ) {
        this.progress.seenFrCoreView = true;
        this.saveCurrentGame();
        this.triggerCinematicShot(
          'The Fracture Core',
          'Combine all four systems to stabilize the central experimental core',
          new THREE.Vector3(48.5, 5.2, -180.0),
          new THREE.Vector3(43.5, 6.0, -182.5),
          new THREE.Vector3(36.0, 4.8, -186.0),
          new THREE.Vector3(31.2, 4.0, -186.0),
          2.7
        );
      } else if (
        this.currentLevelId === 'level7' &&
        !this.progress.seenFrControlView &&
        this.playerPos.z <= -205.5 &&
        this.playerPos.x >= 22.0
      ) {
        this.progress.seenFrControlView = true;
        this.saveCurrentGame();
        this.triggerCinematicShot(
          'The Stabilization Control',
          'Engage the Master Synchronizer to seal the fracture and unseal Sector 08',
          new THREE.Vector3(35.0, 5.2, -205.5),
          new THREE.Vector3(34.5, 5.8, -210.5),
          new THREE.Vector3(34.0, 4.2, -216.0),
          new THREE.Vector3(34.0, 4.4, -228.0),
          2.6
        );
      } else if (
        this.currentLevelId === 'level8' &&
        !this.progress.seenBwGateView &&
        this.playerPos.z <= -245.5
      ) {
        this.progress.seenBwGateView = true;
        this.saveCurrentGame();
        this.triggerCinematicShot(
          'Beyond the Walls · The Outer Gate',
          'Beyond the containment perimeter lies the abandoned surface research campus',
          new THREE.Vector3(34.0, 4.6, -245.0),
          new THREE.Vector3(34.0, 7.2, -252.5),
          new THREE.Vector3(34.0, 3.6, -270.0),
          new THREE.Vector3(41.5, 3.2, -258.0),
          2.9
        );
      } else if (
        this.currentLevelId === 'level8' &&
        !this.progress.seenBwCourtyardView &&
        this.playerPos.z <= -272.5
      ) {
        this.progress.seenBwCourtyardView = true;
        this.saveCurrentGame();
        this.triggerCinematicShot(
          'The Overgrown Courtyard',
          'Nature has quietly reclaimed the abandoned research pavilions',
          new THREE.Vector3(34.0, 4.8, -271.5),
          new THREE.Vector3(27.0, 6.8, -279.0),
          new THREE.Vector3(14.0, 2.8, -292.0),
          new THREE.Vector3(-4.0, 3.8, -294.0),
          2.8
        );
      } else if (
        this.currentLevelId === 'level8' &&
        !this.progress.seenBwTransitView &&
        this.playerPos.z <= -316.0 &&
        this.playerPos.x < 52.0
      ) {
        this.progress.seenBwTransitView = true;
        this.saveCurrentGame();
        this.triggerCinematicShot(
          'The Collapsed Transit Network',
          'A snapped monorail viaduct spans the industrial drainage chasm',
          new THREE.Vector3(0.0, 4.4, -315.5),
          new THREE.Vector3(5.5, 6.2, -323.5),
          new THREE.Vector3(20.0, 3.2, -334.0),
          new THREE.Vector3(32.0, 5.0, -334.0),
          2.8
        );
      } else if (
        this.currentLevelId === 'level8' &&
        !this.progress.seenBwPowerView &&
        this.playerPos.x >= 53.5 &&
        this.playerPos.z >= -362.0
      ) {
        this.progress.seenBwPowerView = true;
        this.saveCurrentGame();
        this.triggerCinematicShot(
          'The Exterior Power Station',
          'Twin cooling towers stand silent beside a phase-drifting substation',
          new THREE.Vector3(53.5, 4.6, -337.0),
          new THREE.Vector3(60.0, 6.4, -342.0),
          new THREE.Vector3(72.0, 3.0, -336.0),
          new THREE.Vector3(89.5, 9.0, -336.0),
          2.8
        );
      } else if (
        this.currentLevelId === 'level8' &&
        !this.progress.seenBwObsView &&
        this.playerPos.z <= -393.5 &&
        this.playerPos.x >= 52.0
      ) {
        this.progress.seenBwObsView = true;
        this.saveCurrentGame();
        this.triggerCinematicShot(
          'The Observation Platform',
          'Overlooking the northern horizon — activate the External Relay',
          new THREE.Vector3(64.0, 10.6, -394.5),
          new THREE.Vector3(68.0, 12.0, -394.0),
          new THREE.Vector3(79.0, 10.8, -400.0),
          new THREE.Vector3(68.0, 11.4, -408.0),
          2.9
        );
      } else if (
        !this.progress.seenOriginGateView &&
        this.playerPos.z < -38.5 &&
        Math.abs(this.playerPos.x) < 16.0
      ) {
        this.progress.seenOriginGateView = true;
        this.saveCurrentGame();
        this.triggerCinematicShot(
          'The Origin Access Gate',
          this.progress.originGateOpened
            ? 'Blast doors parted — the viaduct leads straight to The Origin'
            : 'Monolith blast doors stand sealed behind dormant conduit lines',
          new THREE.Vector3(0, 4.0, -39.5),
          new THREE.Vector3(0, 6.4, -45.5),
          new THREE.Vector3(0, 5.5, -55.0),
          new THREE.Vector3(0, 8.2, -62.0),
          2.8
        );
      } else if (
        this.currentLevelId === 'origin' &&
        !this.progress.enteredOriginChamber &&
        this.playerPos.z < -91.5
      ) {
        this.progress.enteredOriginChamber = true;
        this.checkpoint = 'origin_chamber';
        this.saveCurrentGame();
        this.triggerCinematicShot(
          'THE ORIGIN · Central AI Chamber',
          'At the heart of the spire lies the reason everything stopped',
          new THREE.Vector3(0, 3.0, -91.2),
          new THREE.Vector3(0, 4.2, -96.8),
          new THREE.Vector3(0, 16.0, -104.0),
          new THREE.Vector3(0, 5.2, -106.5),
          3.1
        );
      }
    }

    if (this.activeLog && this.logTimer > 0) {
      this.logTimer -= dt;
      if (this.logTimer <= 0) {
        this.activeLog = null;
        this.pushHudState(true);
      }
    }
    if (this.checkpointNotice && this.checkpointNoticeTimer > 0) {
      this.checkpointNoticeTimer -= dt;
      if (this.checkpointNoticeTimer <= 0) {
        this.checkpointNotice = null;
        this.pushHudState(true);
      }
    }

    this.tryStartAreaDiscovery();

    const nearby = this.getNearestInteractable();
    const nearbyId = nearby?.id ?? null;
    if (nearbyId !== this.lastNearbyId || performance.now() * 0.001 - this.lastHudPush > 0.05) {
      this.lastNearbyId = nearbyId;
      this.pushHudState(false, nearby);
    }
  }

  private pushHudState(force: boolean, precomputedNearby?: InteractableTarget | null) {
    const now = performance.now() * 0.001;
    if (!force && now - this.lastHudPush < 0.05) return;
    this.lastHudPush = now;

    const nearby = precomputedNearby !== undefined ? precomputedNearby : this.getNearestInteractable();
    const discoveredCount = this.allInteractables.filter((i) => i.activated).length;
    const saved =
      this.phase === 'menu' || this.phase === 'paused' ? loadSavedGame() : this.savedGame;
    if (this.phase === 'menu' || this.phase === 'paused') this.savedGame = saved;
    const obj = this.storySystem?.getCurrentObjective(this.carriedMagnetObj?.id ?? null) ?? {
      title: 'Awakening Pad',
      detail: 'Explore the forgotten world.',
      puzzlesSolved: 0,
      targetPos: null,
    };

    const introSlide = INTRO_SLIDES[Math.min(this.introIndex, INTRO_SLIDES.length - 1)];

    const endingMeta =
      this.phase === 'ending_cinematic' && this.endingChoice
        ? this.endingChoice === 'restore'
          ? {
              choice: 'restore' as const,
              title: 'ENDING A · THE WORLD RESTORED',
              narrative:
                'Unit R-07 writes empathy for the smallest fragments into Central AI. Dormant conduits and cities ignite once more across the valley.',
              quote: 'THE WORLD HAS BEEN RESTORED. BUT HAS IT LEARNED?',
              progress: THREE.MathUtils.clamp(this.endingCinematicTimer / 6.8, 0, 1),
            }
          : {
              choice: 'destroy' as const,
              title: 'ENDING B · SILENCE & GROWTH',
              narrative:
                'Central Control shuts down forever. Beneath warming sunlight, wild life reclaims the silent chamber around Unit R-07.',
              quote: 'NOT EVERYTHING NEEDS TO BE PERFECT TO BE WORTH SAVING.',
              progress: THREE.MathUtils.clamp(this.endingCinematicTimer / 6.8, 0, 1),
            }
        : null;

    const map = this.mapSystem.createSnapshot({
      level: this.getMapLevelId(),
      player: { x: this.playerPos.x, z: this.playerPos.z, yaw: this.playerYaw },
      timeline: this.timeState,
      progress: this.progress,
      objective: obj.targetPos
        ? {
            name: obj.title,
            x: obj.targetPos.x,
            z: obj.targetPos.z,
            timeline: obj.targetTimeline ?? 'both',
          }
        : null,
    });

    let objectiveDirectionDegrees: number | null = null;
    if (map.objective && !map.navigation.arrived && obj.targetPos) {
      const targetKey = `${map.objective.name}:${map.objective.x}:${map.objective.z}`;
      if (targetKey !== this.lastObjectiveTargetKey) {
        this.lastObjectiveTargetKey = targetKey;
        this.lastObjectiveDirectionDegrees = 0;
      }
      this.camera.updateMatrixWorld();
      _projectedObjective.copy(obj.targetPos).project(this.camera);
      this.camera.getWorldDirection(_cameraForward);
      _cameraToObjective.copy(obj.targetPos).sub(this.camera.position);
      const behindCamera = _cameraToObjective.dot(_cameraForward) < 0;
      const directionX = behindCamera ? -_projectedObjective.x : _projectedObjective.x;
      const directionY = behindCamera ? _projectedObjective.y : -_projectedObjective.y;
      const magnitude = Math.hypot(directionX, directionY);
      if (Number.isFinite(magnitude) && magnitude > 0.025) {
        this.lastObjectiveDirectionDegrees =
          (Math.atan2(directionX, -directionY) * 180) / Math.PI;
      } else if (!behindCamera) {
        this.lastObjectiveDirectionDegrees = 0;
      }
      objectiveDirectionDegrees = this.lastObjectiveDirectionDegrees;
    } else {
      this.lastObjectiveTargetKey = null;
    }

    this.onHudUpdate({
      phase: this.phase,
      previousActivePhase: this.previousActivePhase,
      hasSaveData: saved !== null,
      saveCheckpointLabel: saved ? CHECKPOINT_LABELS[saved.checkpoint] : null,

      loading: {
        progress: this.loadingProgress,
        assetsCompleted: this.loadingAssetsCompleted,
        assetsTotal: MODEL_ASSET_TOTAL,
        message: this.loadingAssetsDone
          ? 'Sector systems ready.'
          : this.loadingTargetPhase === 'resume'
            ? 'Restoring saved sector state...'
            : 'Resolving optional 3D assets...',
        ready: this.loadingAssetsDone,
      },
      intro: {
        ...introSlide,
        index: this.introIndex,
        total: INTRO_SLIDES.length,
      },
      tutorial: this.getTutorialHud(),

      levelId: this.currentLevelId,
      levelLabel: LEVEL_LABELS[this.currentLevelId],
      areaDiscovery: this.getAreaDiscoveryHud(),
      cinematic: this.activeCinematic
        ? {
            active: true,
            kind: this.activeCinematic.kind,
            abilityPhase: this.activeCinematic.abilityPhase,
            title: this.activeCinematic.title,
            subtitle: this.activeCinematic.subtitle,
            body: this.activeCinematic.body,
            opacity: this.getCinematicHudOpacity(),
          }
        : null,

      timeState: this.timeState,
      chronoCooldown: this.chronoCooldown,
      chronoUnlocked: this.progress.chronoUnlocked,
      magneticArmUnlocked: this.progress.magneticArmUnlocked,
      energyPulseUnlocked: this.progress.energyPulseUnlocked,
      energyPulseCooldown: this.energyPulseCooldown,
      temporalScannerUnlocked: this.progress.temporalScannerUnlocked,
      temporalScannerCooldown: this.temporalScannerCooldown,
      temporalAnchorUnlocked: this.progress.temporalAnchorUnlocked,
      temporalAnchorCooldown: this.temporalAnchorCooldown,
      activeTemporalAnchor: this.storySystem?.getActiveAnchorState() ?? null,
      magneticTetherUnlocked: this.progress.magneticTetherUnlocked,
      magneticTetherCooldown: this.magneticTetherCooldown,
      nearbyTetherTarget: this.nearbyTetherTarget
        ? {
            id: this.nearbyTetherTarget.anchor.id,
            label: this.nearbyTetherTarget.anchor.label,
            inRange: this.nearbyTetherTarget.inRange,
            blocked: this.nearbyTetherTarget.blocked,
            distance: this.nearbyTetherTarget.distance,
          }
        : null,
      activeTetherPull: this.tetherPullState !== null,
      carryingMagnetObject: this.carriedMagnetObj?.label ?? null,
      nearbyMagnetTarget: this.nearbyMagnetObj?.label ?? null,

      checkpoint: this.checkpoint,
      checkpointLabel: CHECKPOINT_LABELS[this.checkpoint],
      checkpointNotice: this.checkpointNotice,
      objectiveTitle: this.phase === 'tutorial' ? 'Unit Calibration' : obj.title,
      objectiveDetail:
        this.phase === 'tutorial'
          ? this.getTutorialHud()?.instruction ?? 'Complete Awakening Pad calibration.'
          : obj.detail,
      objectiveDirectionDegrees,
      puzzlesSolved: obj.puzzlesSolved,
      totalPuzzles: 27,

      pointerLocked: this.pointerLocked,
      hasInteractedOnce: this.hasInteractedOnce,
      outOfBounds: this.outOfBounds,
      nearbyInteractable: nearby
        ? {
            id: nearby.id,
            label: nearby.label,
            title: nearby.title,
            activated: nearby.activated,
          }
        : null,
      activeLog: this.activeLog,
      activeScanInspection: this.activeScanInspection,
      discoveredCount,
      totalInteractables: this.allInteractables.length,
      endingChoice: this.endingChoice,
      endingCompleted: this.endingCompleted,
      endingCinematic: endingMeta,
      completedEndings: [...this.completedEndings],
      playTimeSeconds: Math.round(this.playTimeSeconds),

      settings: { ...this.settings },
      soundEnabled: this.settings.soundEnabled,
      vibrationSupported: typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function',
      touchDeviceDetected: this.touchDeviceDetected,
      webglError: this.webglError,
      mapOpen: this.mapOpen,
      map,
    });
  }

  private getCinematicHudOpacity() {
    const cinematic = this.activeCinematic;
    if (
      !cinematic ||
      cinematic.kind !== 'abilityUnlock' ||
      cinematic.abilityPhase !== 'announcement'
    ) return 1;

    const fadeIn = THREE.MathUtils.smoothstep(cinematic.elapsed / 0.5, 0, 1);
    const fadeOut = THREE.MathUtils.smoothstep(
      (cinematic.elapsed - (cinematic.duration - 0.35)) / 0.35,
      0,
      1
    );
    return fadeIn * (1 - fadeOut);
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      try {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        let polls = 0;
        const poll = () => {
          if (this.disposed) return;
          polls += 1;
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED && polls < 10) {
            this.frameId = window.setTimeout(poll, 8);
          } else {
            if (sync) gl.deleteSync(sync);
            this.frameId = window.setTimeout(cb, 65);
          }
        };
        this.frameId = window.setTimeout(poll, 8);
        return;
      } catch {
        // Fall through to standard timer scheduling
      }
    }
    this.frameId = window.setTimeout(cb, 65);
  }

  private startLoop() {
    let loggedLoopError = false;
    const tick = () => {
      if (this.disposed) return;
      try {
        this.timer.update();
        const rawDt = this.timer.getDelta();
        const dt = Math.min(rawDt, 0.05);
        const elapsed = this.timer.getElapsed();

        this.stepSimulation(dt, elapsed);
        this.renderer.render(this.scene, this.camera);
      } catch (err) {
        if (!loggedLoopError) {
          loggedLoopError = true;
          console.error('[RE:ASSEMBLE] Render loop warning:', err);
        }
      }

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.frameId = window.setTimeout(tick, 16);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  public dispose() {
    this.finishMagnetUnlockCinematic(false, false);
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    this.exitPointerLock();
    this.unbindEvents();
    this.timer.dispose();
    this.sound.dispose();
    this.disposeEnergyPulseVfx();
    this.disposeTemporalScanVfx();
    this.robot.dispose();
    this.storySystem.dispose();
    this.world.dispose();
    this.assetManager.dispose();
    this.materials.dispose();
    this.envRT?.dispose();
    this.renderer.dispose();

    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
