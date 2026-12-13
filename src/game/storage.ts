import type { CheckpointId, GameSettings, LevelId, QuestProgress, SaveData } from './types';

const SAVE_STORAGE_KEY = 'reassemble_save_v1';
const SETTINGS_STORAGE_KEY = 'reassemble_settings_v1';

export const DEFAULT_SETTINGS: GameSettings = {
  soundEnabled: true,
  soundVolume: 0.75,
  musicEnabled: true,
  effectsEnabled: true,
  vibrationEnabled: true,
  musicVolume: 0.55,
  effectsVolume: 0.8,
  mouseSensitivity: 1.0,
  graphicsQuality: 'medium',
  invertY: false,
  shadowsEnabled: true,
  touchControls: 'auto',
};

export function createInitialProgress(): QuestProgress {
  return {
    tutorialCompleted: false,
    chronoUnlocked: false,
    seenChronoMoment: false,
    magneticArmUnlocked: false,
    readUnit07Log: false,
    awakeningBridgeActivated: false,
    inspectedRailTerminal: false,
    readRailwayPlaque: false,
    pickedUpMagneticTool: false,
    returnedToolToEngineer: false,
    railwayOperational: false,
    blockadeCleared: false,
    readSubstationTruthLog: false,
    core1Placed: false,
    pulledPastValve: false,
    core2Placed: false,
    forgottenSectorUnlocked: false,
    fsPassageCleared: false,
    fsPlatformPositioned: false,
    fsMachineRestored: false,
    fsTransferStep1: false,
    fsPowerTransferred: false,
    fsTerminalActivated: false,
    forgottenSectorCompleted: false,
    readForgottenSectorLog: false,
    psApproachUnlocked: false,
    psTurbineRestored: false,
    psNetworkStep1: false,
    psNetworkRestored: false,
    psReactorStabilized: false,
    energyPulseUnlocked: false,
    psReactorDoorPulsed: false,
    psObservatoryMagnetPlaced: false,
    psObservatoryPowered: false,
    powerSurgeCompleted: false,
    readPowerSurgeLog: false,
    laEntranceUnlocked: false,
    laSecurityRestored: false,
    laStorageMagnetPlaced: false,
    laStoragePowered: false,
    temporalScannerUnlocked: false,
    laMemoryScanned: false,
    laMemoryRestored: false,
    laExperimentScanned: false,
    laExperimentMagnetPlaced: false,
    laExperimentRestored: false,
    laCoreMagnetPlaced: false,
    laCorePowered: false,
    laRecordingReconstructed: false,
    livingArchiveCompleted: false,
    readArchiveLoreLog: false,
    frEntranceUnlocked: false,
    frEntranceScanned: false,
    frEntranceRestored: false,
    frHallSpan1Placed: false,
    frHallPlatformPositioned: false,
    frHallRestored: false,
    frObservatoryScanned: false,
    frObservatoryMagnetPlaced: false,
    frObservatoryRestored: false,
    temporalAnchorUnlocked: false,
    frBridgeScanned: false,
    frBridgeMagnetPlaced: false,
    frBridgeRestored: false,
    frCoreScanned: false,
    frCoreMagnetPlaced: false,
    frCoreRestored: false,
    fracturedRealityCompleted: false,
    level8GateOpened: false,
    readFracturedLoreLog: false,
    bwGateRestored: false,
    bwCourtyardDebrisCleared: false,
    bwCourtyardRestored: false,
    bwTransitScanned: false,
    bwTransitBridgePlaced: false,
    bwTransitRestored: false,
    bwPowerScanned: false,
    bwPowerShuntPlaced: false,
    bwPowerRestored: false,
    magneticTetherUnlocked: false,
    bwObsTether1Reached: false,
    bwObsTether2Reached: false,
    bwObservationActivated: false,
    beyondWallsCompleted: false,
    level9GateOpened: false,
    readBwUnitLog: false,
    readBwMaintenanceLog: false,
    readBwTransitRecord: false,
    originGateOpened: false,
    enteredOriginChamber: false,
    readOriginPurposeLog: false,
    seenRailwayView: false,
    seenSubstationView: false,
    seenPowerActivation: false,
    seenForgottenSectorView: false,
    seenMachineHallView: false,
    seenPowerTransferView: false,
    seenForgottenTerminalView: false,
    seenPsApproachView: false,
    seenPsTurbineView: false,
    seenPsNetworkView: false,
    seenPsReactorView: false,
    seenPsObservatoryView: false,
    seenLaEntranceView: false,
    seenLaVaultView: false,
    seenLaMemoryView: false,
    seenLaExperimentView: false,
    seenLaCoreView: false,
    seenFrEntranceView: false,
    seenFrHallView: false,
    seenFrObservatoryView: false,
    seenFrCoreView: false,
    seenFrControlView: false,
    seenBwGateView: false,
    seenBwCourtyardView: false,
    seenBwTransitView: false,
    seenBwPowerView: false,
    seenBwObsView: false,
    seenOriginGateView: false,
  };
}

export const CHECKPOINT_LABELS: Record<CheckpointId, string> = {
  awakening: 'Level 1 · The Awakening',
  railway: 'Level 2 · The Forgotten Railway',
  substation: 'Level 3 · Substation 02',
  forgotten_sector: 'Level 4 · The Forgotten Sector',
  forgotten_terminal: 'Level 4 · The Forgotten Terminal',
  power_surge: 'Level 5 · Power Surge',
  reactor_chamber: 'Level 5 · Reactor Chamber',
  living_archive: 'Level 6 · The Living Archive',
  archive_core: 'Level 6 · The Archive Core',
  fractured_reality: 'Level 7 · Fractured Reality',
  fracture_core: 'Level 7 · The Fracture Core',
  stabilization_control: 'Level 7 · Stabilization Control',
  beyond_walls: 'Level 8 · Beyond the Walls',
  transit_network: 'Level 8 · Collapsed Transit Network',
  exterior_power: 'Level 8 · Exterior Power Station',
  observation_platform: 'Level 8 · Observation Platform',
  origin_gate: 'Final Chapter · Origin Viaduct',
  origin_chamber: 'Final Chapter · Central AI Chamber',
};

export const LEVEL_LABELS: Record<LevelId, string> = {
  level1: 'Level 1 · The Awakening',
  level2: 'Level 2 · The Forgotten Railway',
  level3: 'Level 3 · Substation 02',
  level4: 'Level 4 · The Forgotten Sector',
  level5: 'Level 5 · Power Surge',
  level6: 'Level 6 · The Living Archive',
  level7: 'Level 7 · Fractured Reality',
  level8: 'Level 8 · Beyond the Walls',
  origin: 'Final Chapter · The Origin',
};

const CHECKPOINT_IDS: readonly string[] = [
  'awakening',
  'railway',
  'substation',
  'forgotten_sector',
  'forgotten_terminal',
  'power_surge',
  'reactor_chamber',
  'living_archive',
  'archive_core',
  'fractured_reality',
  'fracture_core',
  'stabilization_control',
  'beyond_walls',
  'transit_network',
  'exterior_power',
  'observation_platform',
  'origin_gate',
  'origin_chamber',
];

function isCheckpointId(value: unknown): value is CheckpointId {
  return typeof value === 'string' && CHECKPOINT_IDS.includes(value);
}

function inferCheckpoint(progress: QuestProgress): CheckpointId {
  if (progress.enteredOriginChamber) return 'origin_chamber';
  if (progress.originGateOpened || progress.beyondWallsCompleted) return 'origin_gate';
  if (progress.magneticTetherUnlocked || progress.bwObsTether1Reached) return 'observation_platform';
  if (progress.bwTransitRestored || progress.bwPowerScanned) return 'exterior_power';
  if (progress.bwCourtyardRestored || progress.bwTransitScanned) return 'transit_network';
  if (progress.level8GateOpened || progress.fracturedRealityCompleted) return 'beyond_walls';
  if (progress.frCoreRestored) return 'stabilization_control';
  if (progress.frBridgeRestored || progress.frCoreScanned) return 'fracture_core';
  if (progress.frEntranceUnlocked || progress.livingArchiveCompleted) return 'fractured_reality';
  if (progress.laExperimentRestored || progress.laCoreMagnetPlaced) return 'archive_core';
  if (progress.laEntranceUnlocked || progress.powerSurgeCompleted) return 'living_archive';
  if (progress.psNetworkRestored || progress.psReactorStabilized) return 'reactor_chamber';
  if (progress.psApproachUnlocked || progress.forgottenSectorCompleted) return 'power_surge';
  if (progress.fsPowerTransferred || progress.fsTerminalActivated) return 'forgotten_terminal';
  if (progress.forgottenSectorUnlocked || progress.core2Placed) return 'forgotten_sector';
  if (progress.core1Placed) return 'substation';
  if (progress.returnedToolToEngineer || progress.railwayOperational || progress.inspectedRailTerminal) {
    return 'railway';
  }
  return 'awakening';
}

export function loadSettings(): GameSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    const touchControls =
      parsed.touchControls === 'on' || parsed.touchControls === 'off' || parsed.touchControls === 'auto'
        ? parsed.touchControls
        : DEFAULT_SETTINGS.touchControls;
    const graphicsQuality =
      parsed.graphicsQuality === 'low' || parsed.graphicsQuality === 'medium' || parsed.graphicsQuality === 'high'
        ? parsed.graphicsQuality
        : DEFAULT_SETTINGS.graphicsQuality;
    return {
      soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : DEFAULT_SETTINGS.soundEnabled,
      soundVolume: typeof parsed.soundVolume === 'number' ? Math.max(0, Math.min(1, parsed.soundVolume)) : DEFAULT_SETTINGS.soundVolume,
      musicEnabled: typeof parsed.musicEnabled === 'boolean' ? parsed.musicEnabled : DEFAULT_SETTINGS.musicEnabled,
      effectsEnabled: typeof parsed.effectsEnabled === 'boolean' ? parsed.effectsEnabled : DEFAULT_SETTINGS.effectsEnabled,
      vibrationEnabled: typeof parsed.vibrationEnabled === 'boolean' ? parsed.vibrationEnabled : DEFAULT_SETTINGS.vibrationEnabled,
      musicVolume: typeof parsed.musicVolume === 'number' ? Math.max(0, Math.min(1, parsed.musicVolume)) : DEFAULT_SETTINGS.musicVolume,
      effectsVolume: typeof parsed.effectsVolume === 'number' ? Math.max(0, Math.min(1, parsed.effectsVolume)) : DEFAULT_SETTINGS.effectsVolume,
      mouseSensitivity:
        typeof parsed.mouseSensitivity === 'number'
          ? Math.max(0.4, Math.min(2.2, parsed.mouseSensitivity))
          : DEFAULT_SETTINGS.mouseSensitivity,
      graphicsQuality,
      invertY: typeof parsed.invertY === 'boolean' ? parsed.invertY : DEFAULT_SETTINGS.invertY,
      shadowsEnabled:
        typeof parsed.shadowsEnabled === 'boolean' ? parsed.shadowsEnabled : DEFAULT_SETTINGS.shadowsEnabled,
      touchControls,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch (error) {
    console.warn('[RE:ASSEMBLE] Audio and gameplay settings could not be saved:', error);
  }
}

export function loadSavedGame(): SaveData | null {
  try {
    const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    if (!parsed || parsed.version !== 1 || !parsed.progress) return null;
    const initial = createInitialProgress();
    const rawProgress = parsed.progress as Partial<QuestProgress>;
    const progress = { ...initial };
    for (const key of Object.keys(initial) as (keyof QuestProgress)[]) {
      const value = rawProgress[key];
      if (typeof value === 'boolean') {
        progress[key] = value;
      }
    }
    const checkpoint = isCheckpointId(parsed.checkpoint)
      ? parsed.checkpoint
      : inferCheckpoint(progress);
    const completedEndings = Array.isArray(parsed.completedEndings)
      ? parsed.completedEndings.filter(
          (ending): ending is 'restore' | 'destroy' => ending === 'restore' || ending === 'destroy'
        )
      : [];
    return {
      version: 1,
      phase: parsed.phase === 'gameplay' || progress.tutorialCompleted ? 'gameplay' : 'tutorial',
      checkpoint,
      timeState: parsed.timeState === 'past' ? 'past' : 'present',
      progress,
      discoveredIds: Array.isArray(parsed.discoveredIds)
        ? parsed.discoveredIds.filter((id): id is string => typeof id === 'string')
        : [],
      discoveredMapIds: Array.isArray(parsed.discoveredMapIds)
        ? parsed.discoveredMapIds.filter((id): id is string => typeof id === 'string')
        : [],
      completedEndings,
      playTimeSeconds:
        typeof parsed.playTimeSeconds === 'number' && Number.isFinite(parsed.playTimeSeconds)
          ? Math.max(0, parsed.playTimeSeconds)
          : 0,
      updatedAt:
        typeof parsed.updatedAt === 'number' && Number.isFinite(parsed.updatedAt)
          ? parsed.updatedAt
          : Date.now(),
    };
  } catch {
    return null;
  }
}

export function writeSavedGame(data: SaveData): boolean {
  try {
    window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch (error) {
    console.warn('[RE:ASSEMBLE] Campaign save could not be written:', error);
    return false;
  }
}

export function clearSavedGame(): boolean {
  try {
    window.localStorage.removeItem(SAVE_STORAGE_KEY);
    return true;
  } catch (error) {
    console.warn('[RE:ASSEMBLE] Campaign save could not be cleared:', error);
    return false;
  }
}
