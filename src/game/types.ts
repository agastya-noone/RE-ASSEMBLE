import * as THREE from 'three';
import type { MapSnapshot } from './MapSystem';

export interface BoxCollider {
  id: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  /** Walkable top surface if player is above topY - stepTolerance */
  walkable?: boolean;
  /** Optional runtime enable/disable for dynamic doors, timelines, and puzzles */
  enabled?: boolean;
  timelineState?: TimeState;
}

export interface CylinderCollider {
  id: string;
  x: number;
  z: number;
  radius: number;
  minY: number;
  maxY: number;
  walkable?: boolean;
  enabled?: boolean;
  timelineState?: TimeState;
}

export interface InteractableTarget {
  id: string;
  label: string;
  title: string;
  description: string;
  position: THREE.Vector3;
  radius: number;
  activated: boolean;
  /** Optional visibility predicate depending on timeline or quest progress */
  isAvailable?: () => boolean;
  onActivate?: () => void;
}

export type GamePhase =
  | 'menu'
  | 'loading'
  | 'intro'
  | 'tutorial'
  | 'gameplay'
  | 'paused'
  | 'ending'
  | 'ending_cinematic'
  | 'campaign_complete';

export type LevelId =
  | 'level1'
  | 'level2'
  | 'level3'
  | 'level4'
  | 'level5'
  | 'level6'
  | 'level7'
  | 'level8'
  | 'origin';

export type TimeState = 'present' | 'past';

export type CheckpointId =
  | 'awakening'
  | 'railway'
  | 'substation'
  | 'forgotten_sector'
  | 'forgotten_terminal'
  | 'power_surge'
  | 'reactor_chamber'
  | 'living_archive'
  | 'archive_core'
  | 'fractured_reality'
  | 'fracture_core'
  | 'stabilization_control'
  | 'beyond_walls'
  | 'transit_network'
  | 'exterior_power'
  | 'observation_platform'
  | 'origin_gate'
  | 'origin_chamber';

export type TutorialStepId =
  | 'look'
  | 'move'
  | 'jump'
  | 'interact'
  | 'chrono'
  | 'pause';

export type EndingChoice = 'restore' | 'destroy';

export type TouchControlsMode = 'auto' | 'on' | 'off';
export type GraphicsQuality = 'low' | 'medium' | 'high';

export interface GameSettings {
  /** Master audio mute toggle. Retains the legacy setting key. */
  soundEnabled: boolean;
  soundVolume: number; // Master volume, 0..1
  musicEnabled: boolean;
  effectsEnabled: boolean;
  vibrationEnabled: boolean;
  musicVolume: number;
  effectsVolume: number;
  mouseSensitivity: number; // 0.5..2.0
  graphicsQuality: GraphicsQuality;
  invertY: boolean;
  shadowsEnabled: boolean;
  touchControls: TouchControlsMode;
}

export interface QuestProgress {
  tutorialCompleted: boolean;
  chronoUnlocked: boolean;
  seenChronoMoment: boolean;
  magneticArmUnlocked: boolean;
  readUnit07Log: boolean;
  awakeningBridgeActivated: boolean;
  inspectedRailTerminal: boolean;
  readRailwayPlaque: boolean;
  pickedUpMagneticTool: boolean;
  returnedToolToEngineer: boolean;
  railwayOperational: boolean;
  blockadeCleared: boolean;
  readSubstationTruthLog: boolean;
  core1Placed: boolean;
  pulledPastValve: boolean;
  core2Placed: boolean;
  forgottenSectorUnlocked: boolean;
  fsPassageCleared: boolean;
  fsPlatformPositioned: boolean;
  fsMachineRestored: boolean;
  fsTransferStep1: boolean;
  fsPowerTransferred: boolean;
  fsTerminalActivated: boolean;
  forgottenSectorCompleted: boolean;
  readForgottenSectorLog: boolean;
  psApproachUnlocked: boolean;
  psTurbineRestored: boolean;
  psNetworkStep1: boolean;
  psNetworkRestored: boolean;
  psReactorStabilized: boolean;
  energyPulseUnlocked: boolean;
  psReactorDoorPulsed: boolean;
  psObservatoryMagnetPlaced: boolean;
  psObservatoryPowered: boolean;
  powerSurgeCompleted: boolean;
  readPowerSurgeLog: boolean;
  laEntranceUnlocked: boolean;
  laSecurityRestored: boolean;
  laStorageMagnetPlaced: boolean;
  laStoragePowered: boolean;
  temporalScannerUnlocked: boolean;
  laMemoryScanned: boolean;
  laMemoryRestored: boolean;
  laExperimentScanned: boolean;
  laExperimentMagnetPlaced: boolean;
  laExperimentRestored: boolean;
  laCoreMagnetPlaced: boolean;
  laCorePowered: boolean;
  laRecordingReconstructed: boolean;
  livingArchiveCompleted: boolean;
  readArchiveLoreLog: boolean;
  frEntranceUnlocked: boolean;
  frEntranceScanned: boolean;
  frEntranceRestored: boolean;
  frHallSpan1Placed: boolean;
  frHallPlatformPositioned: boolean;
  frHallRestored: boolean;
  frObservatoryScanned: boolean;
  frObservatoryMagnetPlaced: boolean;
  frObservatoryRestored: boolean;
  temporalAnchorUnlocked: boolean;
  frBridgeScanned: boolean;
  frBridgeMagnetPlaced: boolean;
  frBridgeRestored: boolean;
  frCoreScanned: boolean;
  frCoreMagnetPlaced: boolean;
  frCoreRestored: boolean;
  fracturedRealityCompleted: boolean;
  level8GateOpened: boolean;
  readFracturedLoreLog: boolean;
  bwGateRestored: boolean;
  bwCourtyardDebrisCleared: boolean;
  bwCourtyardRestored: boolean;
  bwTransitScanned: boolean;
  bwTransitBridgePlaced: boolean;
  bwTransitRestored: boolean;
  bwPowerScanned: boolean;
  bwPowerShuntPlaced: boolean;
  bwPowerRestored: boolean;
  magneticTetherUnlocked: boolean;
  bwObsTether1Reached: boolean;
  bwObsTether2Reached: boolean;
  bwObservationActivated: boolean;
  beyondWallsCompleted: boolean;
  level9GateOpened: boolean;
  readBwUnitLog: boolean;
  readBwMaintenanceLog: boolean;
  readBwTransitRecord: boolean;
  originGateOpened: boolean;
  enteredOriginChamber: boolean;
  readOriginPurposeLog: boolean;
  seenRailwayView: boolean;
  seenSubstationView: boolean;
  seenPowerActivation: boolean;
  seenForgottenSectorView: boolean;
  seenMachineHallView: boolean;
  seenPowerTransferView: boolean;
  seenForgottenTerminalView: boolean;
  seenPsApproachView: boolean;
  seenPsTurbineView: boolean;
  seenPsNetworkView: boolean;
  seenPsReactorView: boolean;
  seenPsObservatoryView: boolean;
  seenLaEntranceView: boolean;
  seenLaVaultView: boolean;
  seenLaMemoryView: boolean;
  seenLaExperimentView: boolean;
  seenLaCoreView: boolean;
  seenFrEntranceView: boolean;
  seenFrHallView: boolean;
  seenFrObservatoryView: boolean;
  seenFrCoreView: boolean;
  seenFrControlView: boolean;
  seenBwGateView: boolean;
  seenBwCourtyardView: boolean;
  seenBwTransitView: boolean;
  seenBwPowerView: boolean;
  seenBwObsView: boolean;
  seenOriginGateView: boolean;
}

export interface SaveData {
  version: number;
  phase: 'tutorial' | 'gameplay';
  checkpoint: CheckpointId;
  timeState: TimeState;
  progress: QuestProgress;
  discoveredIds: string[];
  discoveredMapIds: string[];
  completedEndings: EndingChoice[];
  playTimeSeconds: number;
  updatedAt: number;
}

export interface TutorialHudState {
  step: TutorialStepId;
  stepIndex: number;
  totalSteps: number;
  title: string;
  instruction: string;
  keyHint: string;
  progressRatio: number; // 0..1
}

export interface AreaDiscoveryHudState {
  id: string;
  title: string;
  subtitle: string;
  screenOpacity: number;
  titleOpacity: number;
}

export interface IntroSubtitle {
  speaker: string;
  heading: string;
  body: string;
  index: number;
  total: number;
}

export interface LoadingHudState {
  progress: number; // 0..1
  assetsCompleted: number;
  assetsTotal: number;
  message: string;
  ready: boolean;
}

export interface CinematicHudState {
  active: boolean;
  kind: 'shot' | 'abilityUnlock';
  abilityPhase?: 'animation' | 'announcement';
  title: string;
  subtitle: string;
  body?: string;
  opacity: number;
}

export interface EndingCinematicHudState {
  choice: EndingChoice;
  title: string;
  narrative: string;
  quote: string;
  progress: number; // 0..1
}

export interface ScanInspectionHudState {
  id: string;
  title: string;
  era: string;
  summary: string;
  diagnosis: string;
  nextAction: string;
  resolved: boolean;
}

export interface GameHudState {
  phase: GamePhase;
  previousActivePhase: 'tutorial' | 'gameplay';
  hasSaveData: boolean;
  saveCheckpointLabel: string | null;

  loading: LoadingHudState;
  intro: IntroSubtitle;
  tutorial: TutorialHudState | null;

  levelId: LevelId;
  levelLabel: string;
  areaDiscovery: AreaDiscoveryHudState | null;
  cinematic: CinematicHudState | null;

  timeState: TimeState;
  chronoCooldown: number; // seconds remaining
  chronoUnlocked: boolean;
  magneticArmUnlocked: boolean;
  energyPulseUnlocked: boolean;
  energyPulseCooldown: number;
  temporalScannerUnlocked: boolean;
  temporalScannerCooldown: number;
  temporalAnchorUnlocked: boolean;
  temporalAnchorCooldown: number;
  activeTemporalAnchor: {
    id: string;
    label: string;
    remaining: number;
    duration: number;
  } | null;
  magneticTetherUnlocked: boolean;
  magneticTetherCooldown: number;
  nearbyTetherTarget: {
    id: string;
    label: string;
    inRange: boolean;
    blocked: boolean;
    distance: number;
  } | null;
  activeTetherPull: boolean;
  carryingMagnetObject: string | null;
  nearbyMagnetTarget: string | null;

  checkpoint: CheckpointId;
  checkpointLabel: string;
  checkpointNotice: string | null;
  objectiveTitle: string;
  objectiveDetail: string;
  objectiveDirectionDegrees: number | null;
  puzzlesSolved: number;
  totalPuzzles: number;

  pointerLocked: boolean;
  hasInteractedOnce: boolean;
  outOfBounds: boolean;
  nearbyInteractable: {
    id: string;
    label: string;
    title: string;
    activated: boolean;
  } | null;
  activeLog: {
    title: string;
    text: string;
  } | null;
  activeScanInspection: ScanInspectionHudState | null;
  discoveredCount: number;
  totalInteractables: number;

  endingChoice: EndingChoice | null;
  endingCompleted: boolean;
  endingCinematic: EndingCinematicHudState | null;
  completedEndings: EndingChoice[];
  playTimeSeconds: number;

  settings: GameSettings;
  soundEnabled: boolean;
  vibrationSupported: boolean;
  touchDeviceDetected: boolean;
  webglError: string | null;
  mapOpen: boolean;
  map: MapSnapshot | null;
}
