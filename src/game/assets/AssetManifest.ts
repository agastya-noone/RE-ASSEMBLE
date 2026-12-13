export type ModelAssetId =
  | 'robot'
  | 'freight_train'
  | 'rail_tracks'
  | 'railway_station_intact'
  | 'railway_station_ruined'
  | 'generator'
  | 'transformer'
  | 'industrial_building'
  | 'industrial_crane'
  | 'origin_gate'
  | 'origin_archive';

export interface ModelAssetSpec {
  id: ModelAssetId;
  url: string;
  description: string;
  /** Target world-space bounding dimensions [width, height, depth] in meters for uniform auto-fit */
  targetFit?: [number, number, number];
  /** Target world-space height in meters when height should govern uniform scale */
  targetHeight?: number;
  /** Shift bottom of loaded mesh bounding box to local y = 0 */
  groundBottom?: boolean;
  /** Center X and Z bounding box center at local origin (0, _, 0) */
  centerXZ?: boolean;
  /** Optional Euler rotation correction [rx, ry, rz] in radians */
  rotationOffset?: [number, number, number];
  /** Optional local position offset [x, y, z] applied after grounding */
  positionOffset?: [number, number, number];
  /** EnvMap reflection strength multiplier for PBR materials */
  envMapIntensity?: number;
}

export const MODEL_ASSET_MANIFEST: Record<ModelAssetId, ModelAssetSpec> = {
  robot: {
    id: 'robot',
    url: '/assets/models/robot.glb',
    description: 'Player maintenance robot character model',
    targetHeight: 1.48,
    groundBottom: true,
    centerXZ: true,
    envMapIntensity: 1.05,
  },
  freight_train: {
    id: 'freight_train',
    url: '/assets/models/railway/freight_train.glb',
    description: 'Derailed rusted industrial freight car',
    targetFit: [7.6, 2.75, 2.55],
    groundBottom: true,
    centerXZ: true,
    envMapIntensity: 0.95,
  },
  rail_tracks: {
    id: 'rail_tracks',
    url: '/assets/models/railway/rail_tracks.glb',
    description: 'Railway track bed, sleepers, and steel Vignoles rails',
    targetFit: [86.0, 0.55, 4.7],
    groundBottom: true,
    centerXZ: false,
    envMapIntensity: 0.9,
  },
  railway_station_intact: {
    id: 'railway_station_intact',
    url: '/assets/models/railway/station_intact.glb',
    description: 'Maintained automated railway station with canopy and concourse',
    targetFit: [13.2, 4.4, 4.4],
    groundBottom: true,
    centerXZ: true,
    envMapIntensity: 0.95,
  },
  railway_station_ruined: {
    id: 'railway_station_ruined',
    url: '/assets/models/railway/station_ruined.glb',
    description: 'Collapsed railway station canopy with exposed structural steel',
    targetFit: [13.2, 4.4, 4.4],
    groundBottom: true,
    centerXZ: true,
    envMapIntensity: 0.8,
  },
  generator: {
    id: 'generator',
    url: '/assets/models/power_station/generator.glb',
    description: 'Substation industrial turbine generator unit',
    targetFit: [2.9, 2.55, 1.85],
    groundBottom: true,
    centerXZ: true,
    envMapIntensity: 1.0,
  },
  transformer: {
    id: 'transformer',
    url: '/assets/models/power_station/transformer.glb',
    description: 'High-voltage electrical substation transformer',
    targetFit: [2.45, 3.15, 2.45],
    groundBottom: true,
    centerXZ: true,
    envMapIntensity: 1.0,
  },
  industrial_building: {
    id: 'industrial_building',
    url: '/assets/models/environment/industrial_building.glb',
    description: 'Abandoned reinforced concrete industrial building & overpass ruin',
    targetFit: [11.2, 7.6, 8.6],
    groundBottom: true,
    centerXZ: true,
    envMapIntensity: 0.85,
  },
  industrial_crane: {
    id: 'industrial_crane',
    url: '/assets/models/environment/industrial_crane.glb',
    description: 'Awakening Pad overhead gantry crane structure',
    targetFit: [10.6, 6.0, 2.2],
    groundBottom: true,
    centerXZ: true,
    envMapIntensity: 0.95,
  },
  origin_gate: {
    id: 'origin_gate',
    url: '/assets/models/environment/origin_gate.glb',
    description: 'Sealed Origin Gate monolith pillars and blast doors',
    targetFit: [17.8, 13.1, 4.4],
    groundBottom: true,
    centerXZ: true,
    envMapIntensity: 1.05,
  },
  origin_archive: {
    id: 'origin_archive',
    url: '/assets/models/environment/origin_archive.glb',
    description: 'Monumental central archive chamber and spire shell',
    targetFit: [50, 97, 50],
    groundBottom: true,
    centerXZ: true,
    envMapIntensity: 0.85,
  },
};
