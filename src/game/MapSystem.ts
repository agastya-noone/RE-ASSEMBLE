import type { LevelId, QuestProgress, TimeState } from './types';

export type MapMarkerKind = 'story' | 'landmark' | 'collectible' | 'puzzle' | 'checkpoint' | 'exit';
export type MapMarkerStatus = 'active' | 'other-timeline' | 'available' | 'completed' | 'undiscovered';

export interface MapMarker {
  id: string;
  name: string;
  description: string;
  x: number;
  z: number;
  kind: MapMarkerKind;
  status: MapMarkerStatus;
  timeline: TimeState | 'both';
  edge?: boolean;
}

export interface MapSnapshot {
  level: LevelId;
  regionName: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  player: { x: number; z: number; yaw: number };
  timeline: TimeState;
  objective: { name: string; x: number; z: number; timeline: TimeState | 'both'; edge: boolean } | null;
  inactiveObjective: { name: string; timeline: TimeState } | null;
  navigation: { distance: number | null; arrowRotationDegrees: number; arrived: boolean };
  railwayOperational: boolean;
  forgottenSector: {
    passageCleared: boolean;
    platformPositioned: boolean;
    machineRestored: boolean;
    powerTransferred: boolean;
    terminalActivated: boolean;
  };
}

interface MapLocation extends Omit<MapMarker, 'status'> {
  level: LevelId;
  available: (progress: QuestProgress, timeline: TimeState) => boolean;
  completed?: (progress: QuestProgress) => boolean;
}

const always = () => true;
const locations: MapLocation[] = [
  { id: 'awakening-pad', level: 'level1', name: 'Awakening Pad', description: 'R-07 boot and calibration platform.', x: 0, z: 18, kind: 'landmark', timeline: 'both', available: always },
  { id: 'maintenance-terminal', level: 'level1', name: 'Maintenance Terminal', description: 'Unit 07 facility boot log terminal.', x: 3.8, z: 16, kind: 'story', timeline: 'both', available: always },
  { id: 'chrono-anchor', level: 'level1', name: 'Chrono-Anchor', description: 'Awakening relay pod where the temporal anchor is synchronized.', x: -3.8, z: 16, kind: 'story', timeline: 'both', available: always, completed: (p) => p.chronoUnlocked },
  { id: 'level1-exit', level: 'level1', name: 'Exit Gate', description: 'Facility exit; the Past breaker opens this gate.', x: 0, z: 11.4, kind: 'exit', timeline: 'both', available: always, completed: (p) => p.awakeningBridgeActivated },

  { id: 'railway-entrance', level: 'level2', name: 'Railway Entrance', description: 'North archway from the Awakening facility into Sector 4.', x: 0, z: 11.4, kind: 'exit', timeline: 'both', available: (p) => p.awakeningBridgeActivated },
  { id: 'track-junction', level: 'level2', name: 'Track Junction Terminal', description: 'Freight line switch and temporal manifest.', x: 3.6, z: 0.8, kind: 'story', timeline: 'both', available: always, completed: (p) => p.inspectedRailTerminal },
  { id: 'magnetic-spanner', level: 'level2', name: 'Magnetic Torque Spanner', description: 'Vance’s dropped tool in the Past cargo yard.', x: -9.5, z: 6.2, kind: 'collectible', timeline: 'past', available: (p) => !p.pickedUpMagneticTool, completed: (p) => p.pickedUpMagneticTool },
  { id: 'engineer-vance', level: 'level2', name: 'Engineer Vance', description: 'Railway engineer waiting beside the tracks in the Past.', x: -2.2, z: 1.2, kind: 'story', timeline: 'past', available: (p) => !p.returnedToolToEngineer, completed: (p) => p.returnedToolToEngineer },
  { id: 'freight-shuttle', level: 'level2', name: 'Freight Shuttle', description: 'Operational Sector 4 freight shuttle. The marker tracks its current position.', x: 2, z: -2, kind: 'landmark', timeline: 'present', available: (p, timeline) => p.railwayOperational && timeline === 'present' },
  { id: 'collapsed-bridge', level: 'level2', name: 'Collapsed Bridge', description: 'Rail crossing restored by returning Vance’s tool in the Past.', x: 9.5, z: -2, kind: 'puzzle', timeline: 'present', available: always, completed: (p) => p.railwayOperational },
  { id: 'substation-entrance', level: 'level2', name: 'Railway Exit · Substation 02', description: 'East service gate into Substation 02.', x: -15.6, z: -15.05, kind: 'exit', timeline: 'both', available: (p) => p.railwayOperational },

  { id: 'substation-entry', level: 'level3', name: 'Substation Entrance', description: 'Auxiliary Power Distribution service entrance.', x: -15.6, z: -15.05, kind: 'exit', timeline: 'both', available: always },
  { id: 'steel-crate', level: 'level3', name: 'Steel Crate', description: 'Magnetized crate blocking Socket I.', x: -17.2, z: -12.6, kind: 'puzzle', timeline: 'present', available: always, completed: (p) => p.blockadeCleared },
  { id: 'power-core-one', level: 'level3', name: 'Power Core I', description: 'Conductive core beside the power cables.', x: -13.8, z: -8.5, kind: 'collectible', timeline: 'both', available: (p) => !p.core1Placed },
  { id: 'socket-one', level: 'level3', name: 'Socket I', description: 'Substation intake socket; clear the crate and seat Power Core I.', x: -17.2, z: -12.6, kind: 'puzzle', timeline: 'both', available: always, completed: (p) => p.core1Placed },
  { id: 'coolant-valve', level: 'level3', name: 'Coolant Bypass Valve', description: 'Past-only valve beside the west tank.', x: -23.8, z: -14.7, kind: 'puzzle', timeline: 'past', available: (p, timeline) => (p.core1Placed && timeline === 'past') || p.pulledPastValve, completed: (p) => p.pulledPastValve },
  { id: 'power-core-two', level: 'level3', name: 'Power Core II', description: 'Reserve core released after the Past coolant bypass is opened.', x: -22.6, z: -19.8, kind: 'collectible', timeline: 'present', available: (p) => p.pulledPastValve && !p.core2Placed },
  { id: 'socket-two', level: 'level3', name: 'Socket II', description: 'Harmonic relay socket for Reserve Power Core II.', x: -20.4, z: -17.5, kind: 'puzzle', timeline: 'both', available: (p) => p.pulledPastValve, completed: (p) => p.core2Placed },
  { id: 'substation-checkpoint', level: 'level3', name: 'Checkpoint', description: 'Checkpoint activated when Power Core I is placed.', x: -15.2, z: -15.5, kind: 'checkpoint', timeline: 'both', available: (p) => p.core1Placed, completed: (p) => p.core1Placed },
  { id: 'fs-descent-entrance', level: 'level3', name: 'Forgotten Sector Descent', description: 'Subterranean maintenance ramp unlocked by Substation Power Core II.', x: -24.0, z: -27.5, kind: 'exit', timeline: 'both', available: (p) => p.core2Placed, completed: (p) => p.forgottenSectorUnlocked },

  { id: 'fs-descent', level: 'level4', name: 'The Descent', description: 'Subterranean entrance ramp leading down from Substation 02.', x: -29.0, z: -27.5, kind: 'landmark', timeline: 'both', available: always },
  { id: 'fs-debris-gate', level: 'level4', name: 'Blocked Corridor Door', description: 'Pull both fallen steel girders away using the Magnetic Arm.', x: -36.5, z: -27.5, kind: 'puzzle', timeline: 'both', available: always, completed: (p) => p.fsPassageCleared },
  { id: 'fs-corridor-log', level: 'level4', name: 'Sub-Grid Maintenance Log', description: 'Archived report explaining why Sector 04 was sealed.', x: -45.5, z: -25.1, kind: 'story', timeline: 'both', available: (p) => p.fsPassageCleared, completed: (p) => p.readForgottenSectorLog },
  { id: 'fs-machine-hall', level: 'level4', name: 'The Machine Hall', description: 'Heavy industrial bay split by a deep maintenance chasm.', x: -64.9, z: -30.0, kind: 'landmark', timeline: 'both', available: (p) => p.fsPassageCleared },
  { id: 'fs-platform-module', level: 'level4', name: 'Magnetized Span Platform', description: 'Carry this span deck onto the Chasm Anchor Socket.', x: -59.5, z: -24.2, kind: 'collectible', timeline: 'both', available: (p) => p.fsPassageCleared && !p.fsPlatformPositioned },
  { id: 'socket-fs-platform', level: 'level4', name: 'Chasm Bridge Anchor', description: 'Socket deploying a walkable bridge across the Machine Hall trench.', x: -61.5, z: -31.0, kind: 'puzzle', timeline: 'both', available: (p) => p.fsPassageCleared, completed: (p) => p.fsPlatformPositioned },
  { id: 'fs-rotor-coupling', level: 'level4', name: 'Magnetic Rotor Coupling', description: 'Detached coupling required to restart the Drive Press.', x: -69.5, z: -23.5, kind: 'collectible', timeline: 'both', available: (p) => p.fsPlatformPositioned && !p.fsMachineRestored },
  { id: 'socket-fs-machine', level: 'level4', name: 'Drive Press Rotor Socket', description: 'Seat the rotor coupling to restore the Machine Hall press and south door.', x: -70.2, z: -28.0, kind: 'puzzle', timeline: 'both', available: (p) => p.fsPlatformPositioned, completed: (p) => p.fsMachineRestored },
  { id: 'fs-power-chamber', level: 'level4', name: 'Power Transfer Chamber', description: 'Sequential high-voltage capacitor room.', x: -62.5, z: -45.0, kind: 'landmark', timeline: 'both', available: (p) => p.fsMachineRestored },
  { id: 'fs-shunt-coil-1', level: 'level4', name: 'Primary Shunt Coil A', description: 'First relay coil for Bus Junction Socket A.', x: -69.0, z: -47.0, kind: 'collectible', timeline: 'both', available: (p) => p.fsMachineRestored && !p.fsTransferStep1 },
  { id: 'socket-fs-relay-1', level: 'level4', name: 'Bus Junction Socket A', description: 'Step 1 of the Power Transfer sequence.', x: -62.5, z: -43.0, kind: 'puzzle', timeline: 'both', available: (p) => p.fsMachineRestored, completed: (p) => p.fsTransferStep1 },
  { id: 'fs-shunt-coil-2', level: 'level4', name: 'Harmonic Shunt Coil B', description: 'Unsealed once Primary Shunt Coil A is connected.', x: -57.0, z: -47.0, kind: 'collectible', timeline: 'both', available: (p) => p.fsTransferStep1 && !p.fsPowerTransferred },
  { id: 'socket-fs-relay-2', level: 'level4', name: 'Network Transfer Socket B', description: 'Step 2 of the Power Transfer sequence; unlocks The Forgotten Terminal.', x: -54.2, z: -43.0, kind: 'puzzle', timeline: 'both', available: (p) => p.fsTransferStep1, completed: (p) => p.fsPowerTransferred },
  { id: 'forgotten-terminal-checkpoint', level: 'level4', name: 'Checkpoint', description: 'Checkpoint saved upon completing Power Transfer.', x: -49.2, z: -41.0, kind: 'checkpoint', timeline: 'both', available: (p) => p.fsPowerTransferred, completed: (p) => p.fsPowerTransferred },
  { id: 'fs-forgotten-terminal', level: 'level4', name: 'The Forgotten Terminal', description: 'Research console that reconnects Sector 04 power to The Origin Gate.', x: -37.5, z: -40.5, kind: 'story', timeline: 'both', available: (p) => p.fsPowerTransferred, completed: (p) => p.fsTerminalActivated },
  { id: 'fs-ascent-exit', level: 'level4', name: 'Surface Ascent Exit', description: 'East ramp returning to Origin Plaza and Level 5.', x: -22.5, z: -40.5, kind: 'exit', timeline: 'both', available: (p) => p.fsTerminalActivated, completed: (p) => p.originGateOpened },

  { id: 'origin-access-gate', level: 'level5', name: 'Origin Access Gate', description: 'Northern viaduct gate powered from The Forgotten Terminal.', x: 0, z: -55, kind: 'exit', timeline: 'both', available: always, completed: (p) => p.originGateOpened },
  { id: 'origin-archive', level: 'level5', name: 'Origin Archive Core', description: 'Central AI archive at the heart of The Origin.', x: 0, z: -106.5, kind: 'story', timeline: 'both', available: (p) => p.originGateOpened, completed: (p) => p.enteredOriginChamber },
  { id: 'origin-interaction', level: 'level5', name: 'Final Interaction', description: 'Interface with the archive core to reach the final choice.', x: 0, z: -106.5, kind: 'story', timeline: 'both', available: (p) => p.originGateOpened, completed: (p) => p.enteredOriginChamber },
];

const REGIONS: Record<LevelId, { name: string; minX: number; maxX: number; minZ: number; maxZ: number }> = {
  level1: { name: 'THE AWAKENING', minX: -12, maxX: 12, minZ: 8, maxZ: 26 },
  level2: { name: 'THE FORGOTTEN RAILWAY', minX: -43, maxX: 16, minZ: -18, maxZ: 12 },
  level3: { name: 'SUBSTATION 02', minX: -31, maxX: -11, minZ: -32, maxZ: -7 },
  level4: { name: 'THE FORGOTTEN SECTOR', minX: -78, maxX: -16, minZ: -52, maxZ: -19 },
  level5: { name: 'THE ORIGIN', minX: -17, maxX: 17, minZ: -112, maxZ: -45 },
};

export class MapSystem {
  public getInitialDiscoveryIds(level: LevelId): string[] {
    return locations.filter((item) => item.level === level && item.kind === 'landmark').map((item) => item.id);
  }

  public discoverNearby(
    level: LevelId,
    x: number,
    z: number,
    progress: QuestProgress,
    timeline: TimeState,
    discovered: Set<string>,
    positionOverrides: Record<string, { x: number; z: number }> = {}
  ): string[] {
    const revealed: string[] = [];
    for (const item of locations) {
      if (
        item.level !== level ||
        (item.timeline !== 'both' && item.timeline !== timeline) ||
        !item.available(progress, timeline) ||
        discovered.has(item.id)
      ) continue;
      const position = positionOverrides[item.id] ?? item;
      if (Math.hypot(position.x - x, position.z - z) <= 10) {
        discovered.add(item.id);
        revealed.push(item.name);
      }
    }
    return revealed;
  }

  public createSnapshot(input: {
    level: LevelId;
    player: { x: number; z: number; yaw: number };
    timeline: TimeState;
    progress: QuestProgress;
    objective: { name: string; x: number; z: number; timeline: TimeState | 'both' } | null;
  }): MapSnapshot {
    const region = REGIONS[input.level];
    const activeObjective = input.objective &&
      (input.objective.timeline === 'both' || input.objective.timeline === input.timeline)
      ? input.objective
      : null;
    const inactiveObjective = input.objective && !activeObjective &&
      input.objective.timeline !== 'both'
      ? { name: input.objective.name, timeline: input.objective.timeline }
      : null;

    let distance: number | null = null;
    let arrowRotationDegrees = 0;
    let arrived = false;
    if (activeObjective) {
      const dx = activeObjective.x - input.player.x;
      const dz = activeObjective.z - input.player.z;
      distance = Math.hypot(dx, dz);
      arrived = distance <= 2.5;
      if (!arrived) {
        // The aerial map maps +X right and +Z down; a zero-degree arrow points up.
        arrowRotationDegrees = (Math.atan2(dz, dx) * 180) / Math.PI + 90;
      }
    }

    const objective = activeObjective
      ? {
          ...activeObjective,
          edge:
            activeObjective.x < region.minX ||
            activeObjective.x > region.maxX ||
            activeObjective.z < region.minZ ||
            activeObjective.z > region.maxZ,
        }
      : null;

    return {
      level: input.level,
      regionName: region.name,
      minX: region.minX,
      maxX: region.maxX,
      minZ: region.minZ,
      maxZ: region.maxZ,
      player: input.player,
      timeline: input.timeline,
      objective,
      inactiveObjective,
      navigation: {
        distance,
        arrowRotationDegrees,
        arrived,
      },
      railwayOperational: input.progress.railwayOperational,
      forgottenSector: {
        passageCleared: input.progress.fsPassageCleared,
        platformPositioned: input.progress.fsPlatformPositioned,
        machineRestored: input.progress.fsMachineRestored,
        powerTransferred: input.progress.fsPowerTransferred,
        terminalActivated: input.progress.fsTerminalActivated,
      },
    };
  }
}

export function formatDistance(distance: number | null): string {
  if (distance === null) return '--';
  return Math.round(distance).toString();
}
