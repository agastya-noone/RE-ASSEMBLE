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
  invertY: false,
  shadowsEnabled: true,
  touchControls: 'auto',
};

export function createInitialProgress(): QuestProgress {
  return {
    tutorialCompleted: false,
    chronoUnlocked: false,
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
    originGateOpened: false,
    enteredOriginChamber: false,
    readOriginPurposeLog: false,
    seenRailwayView: false,
    seenSubstationView: false,
    seenPowerActivation: false,
    seenOriginGateView: false,
  };
}

export const CHECKPOINT_LABELS: Record<CheckpointId, string> = {
  awakening: 'Level 1 · The Awakening',
  railway: 'Level 2 · The Forgotten Railway',
  substation: 'Level 3 · Substation 02',
  origin_gate: 'Level 4 · Origin Viaduct',
  origin_chamber: 'Level 4 · Central AI Chamber',
};

export const LEVEL_LABELS: Record<LevelId, string> = {
  level1: 'Level 1 · The Awakening',
  level2: 'Level 2 · The Forgotten Railway',
  level3: 'Level 3 · Substation 02',
  level4: 'Level 4 · The Origin',
};

export function loadSettings(): GameSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    const touchControls =
      parsed.touchControls === 'on' || parsed.touchControls === 'off' || parsed.touchControls === 'auto'
        ? parsed.touchControls
        : DEFAULT_SETTINGS.touchControls;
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
    return {
      version: 1,
      phase: parsed.phase === 'gameplay' ? 'gameplay' : 'tutorial',
      checkpoint: parsed.checkpoint ?? 'awakening',
      timeState: parsed.timeState === 'past' ? 'past' : 'present',
      progress,
      discoveredIds: Array.isArray(parsed.discoveredIds) ? parsed.discoveredIds : [],
      discoveredMapIds: Array.isArray(parsed.discoveredMapIds) ? parsed.discoveredMapIds : [],
      completedEndings: Array.isArray(parsed.completedEndings) ? parsed.completedEndings : [],
      playTimeSeconds: typeof parsed.playTimeSeconds === 'number' ? parsed.playTimeSeconds : 0,
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export function writeSavedGame(data: SaveData): void {
  try {
    window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(data));
  } catch (error) {
    console.warn('[RE:ASSEMBLE] Campaign save could not be written:', error);
  }
}

export function clearSavedGame(): void {
  try {
    window.localStorage.removeItem(SAVE_STORAGE_KEY);
  } catch (error) {
    console.warn('[RE:ASSEMBLE] Campaign save could not be cleared:', error);
  }
}
