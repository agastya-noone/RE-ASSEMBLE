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
  regionName: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  markers: MapMarker[];
  discoveredIds: string[];
  player: { x: number; z: number; yaw: number };
  timeline: TimeState;
  objective: { name: string; x: number; z: number; timeline: TimeState | 'both' } | null;
  navigation: { distance: number | null; direction: string; relativeDirection: string; bearing: number };
  discoveryNotice: string | null;
}

interface MapLocation extends Omit<MapMarker, 'status'> {
  level: LevelId;
  available: (progress: QuestProgress, timeline: TimeState) => boolean;
  completed?: (progress: QuestProgress) => boolean;
}

const always = () => true;
const relativeDirections = [
  'Ahead',
  'Ahead-right',
  'Right',
  'Behind-right',
  'Behind',
  'Behind-left',
  'Left',
  'Ahead-left',
];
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
  { id: 'origin-access-gate', level: 'level3', name: 'Origin Access Gate', description: 'Northern viaduct gate powered by both substation cores.', x: 0, z: -55, kind: 'exit', timeline: 'both', available: (p) => p.core2Placed, completed: (p) => p.originGateOpened },

  { id: 'origin-archive', level: 'level4', name: 'Origin Archive Core', description: 'Central AI archive at the heart of The Origin.', x: 0, z: -106.5, kind: 'story', timeline: 'both', available: (p) => p.originGateOpened, completed: (p) => p.enteredOriginChamber },
  { id: 'origin-interaction', level: 'level4', name: 'Final Interaction', description: 'Interface with the archive core to reach the final choice.', x: 0, z: -106.5, kind: 'story', timeline: 'both', available: (p) => p.originGateOpened, completed: (p) => p.enteredOriginChamber },
];

const REGIONS: Record<LevelId, { name: string; minX: number; maxX: number; minZ: number; maxZ: number }> = {
  level1: { name: 'THE AWAKENING', minX: -12, maxX: 12, minZ: 8, maxZ: 26 },
  level2: { name: 'THE FORGOTTEN RAILWAY', minX: -43, maxX: 16, minZ: -18, maxZ: 12 },
  level3: { name: 'SUBSTATION 02', minX: -31, maxX: -11, minZ: -58, maxZ: -7 },
  level4: { name: 'THE ORIGIN', minX: -17, maxX: 17, minZ: -112, maxZ: -45 },
};

function compassDirection(bearing: number): string {
  const directions = ['North', 'North-East', 'East', 'South-East', 'South', 'South-West', 'West', 'North-West'];
  return directions[Math.round(((bearing + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)) % 8] ?? 'North';
}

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
    discovered: Set<string>;
    objective: { name: string; x: number; z: number; timeline: TimeState | 'both' } | null;
    discoveryNotice: string | null;
    positionOverrides?: Record<string, { x: number; z: number }>;
  }): MapSnapshot {
    const region = REGIONS[input.level];
    const markers = locations
      .filter((item) => {
        const completed = item.kind !== 'collectible' && item.completed?.(input.progress);
        const inTimeline = item.timeline === 'both' || item.timeline === input.timeline;
        return item.level === input.level &&
          (inTimeline || completed) &&
          (item.available(input.progress, input.timeline) || completed);
      })
      .map((item): MapMarker => ({
        id: item.id,
        name: item.name,
        description: item.description,
        x: input.positionOverrides?.[item.id]?.x ?? item.x,
        z: input.positionOverrides?.[item.id]?.z ?? item.z,
        kind: item.kind,
        timeline: item.timeline,
        status: item.completed?.(input.progress)
          ? 'completed'
          : input.discovered.has(item.id)
            ? 'available'
            : 'undiscovered',
      }));

    let distance: number | null = null;
    let direction = 'No active destination';
    let relativeDirection = 'Ahead';
    let bearing = 0;
    if (input.objective) {
      const dx = input.objective.x - input.player.x;
      const dz = input.objective.z - input.player.z;
      distance = Math.hypot(dx, dz);
      bearing = Math.atan2(dx, -dz);
      direction = distance < 1.5 ? 'Arrived' : compassDirection(bearing);
      const facingBearing = Math.PI - input.player.yaw;
      const relativeBearing = (bearing - facingBearing + Math.PI * 2) % (Math.PI * 2);
      const relativeIndex = Math.round(relativeBearing / (Math.PI / 4)) % relativeDirections.length;
      relativeDirection = relativeDirections[relativeIndex] ?? 'Ahead';
      markers.push({
        id: 'active-objective',
        name: input.objective.name,
        description:
          input.objective.timeline !== 'both' && input.objective.timeline !== input.timeline
            ? `Next objective in the ${input.objective.timeline}; it is unavailable in the current timeline.`
            : 'Current campaign objective. Direction and distance use your live world position.',
        x: input.objective.x,
        z: input.objective.z,
        kind: 'story',
        status:
          input.objective.timeline !== 'both' && input.objective.timeline !== input.timeline
            ? 'other-timeline'
            : 'active',
        timeline: input.objective.timeline,
        edge:
          input.objective.x < region.minX ||
          input.objective.x > region.maxX ||
          input.objective.z < region.minZ ||
          input.objective.z > region.maxZ,
      });
      const marker = markers[markers.length - 1];
      marker.x = Math.max(region.minX, Math.min(region.maxX, input.objective.x));
      marker.z = Math.max(region.minZ, Math.min(region.maxZ, input.objective.z));
    }

    return {
      regionName: region.name,
      minX: region.minX,
      maxX: region.maxX,
      minZ: region.minZ,
      maxZ: region.maxZ,
      markers,
      discoveredIds: [...input.discovered],
      player: input.player,
      timeline: input.timeline,
      objective: input.objective,
      navigation: { distance, direction, relativeDirection, bearing },
      discoveryNotice: input.discoveryNotice,
    };
  }
}

export function formatDistance(distance: number | null): string {
  if (distance === null) return '--';
  return distance < 10 ? distance.toFixed(1) : Math.round(distance).toString();
}
