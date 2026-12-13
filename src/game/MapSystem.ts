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
  powerSurge: {
    turbineRestored: boolean;
    networkRestored: boolean;
    reactorStabilized: boolean;
    reactorDoorPulsed: boolean;
    observatoryMagnetPlaced: boolean;
    observatoryPowered: boolean;
  };
  livingArchive: {
    securityRestored: boolean;
    storageMagnetPlaced: boolean;
    storagePowered: boolean;
    scannerUnlocked: boolean;
    memoryScanned: boolean;
    memoryRestored: boolean;
    experimentScanned: boolean;
    experimentRestored: boolean;
    coreMagnetPlaced: boolean;
    corePowered: boolean;
    recordingReconstructed: boolean;
  };
  fracturedReality: {
    entranceRestored: boolean;
    hallRestored: boolean;
    observatoryRestored: boolean;
    anchorUnlocked: boolean;
    bridgeRestored: boolean;
    coreRestored: boolean;
    stabilized: boolean;
  };
  beyondWalls: {
    gateRestored: boolean;
    courtyardDebrisCleared: boolean;
    courtyardRestored: boolean;
    transitScanned: boolean;
    transitRestored: boolean;
    powerScanned: boolean;
    powerShuntPlaced: boolean;
    powerRestored: boolean;
    tetherUnlocked: boolean;
    observationActivated: boolean;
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
  { id: 'fs-ascent-exit', level: 'level4', name: 'Surface Ascent Exit', description: 'East ramp returning toward the Central Power Facility.', x: -22.5, z: -40.5, kind: 'exit', timeline: 'both', available: (p) => p.fsTerminalActivated, completed: (p) => p.psApproachUnlocked },

  { id: 'ps-approach-corridor', level: 'level5', name: 'The Industrial Approach', description: 'Damaged main conduit corridor into the Central Power Facility.', x: 24.0, z: -43.5, kind: 'landmark', timeline: 'both', available: always },
  { id: 'ps-approach-log', level: 'level5', name: 'Grid Telemetry Log', description: 'Record detailing the cascading shutdown of the central reactor.', x: 25.0, z: -40.5, kind: 'story', timeline: 'both', available: always, completed: (p) => p.readPowerSurgeLog },
  { id: 'ps-turbine-hall', level: 'level5', name: 'The Turbine Hall', description: 'Twin industrial turbines disconnected from the main drive rail.', x: 62.0, z: -43.0, kind: 'landmark', timeline: 'both', available: always },
  { id: 'ps-turbine-linkage', level: 'level5', name: 'Magnetic Turbine Linkage', description: 'Heavy mechanical coupling beside the west generator bay.', x: 56.5, z: -45.2, kind: 'collectible', timeline: 'both', available: (p) => !p.psTurbineRestored },
  { id: 'socket-ps-turbine', level: 'level5', name: 'Turbine Drive Socket', description: 'Reconnect the turbine linkage using the Magnetic Arm.', x: 61.5, z: -40.8, kind: 'puzzle', timeline: 'both', available: always, completed: (p) => p.psTurbineRestored },
  { id: 'ps-electrical-network', level: 'level5', name: 'The Electrical Network', description: 'Transformer switching deck requiring two bus shunt connectors.', x: 80.0, z: -39.0, kind: 'landmark', timeline: 'both', available: (p) => p.psTurbineRestored },
  { id: 'ps-connector-a', level: 'level5', name: 'Bus Shunt Connector A', description: 'Metallic bus connector near the south transformer wall.', x: 75.0, z: -28.0, kind: 'collectible', timeline: 'both', available: (p) => p.psTurbineRestored && !p.psNetworkStep1 },
  { id: 'socket-ps-conn-a', level: 'level5', name: 'Grid Junction Socket A', description: 'First electrical bridge socket.', x: 78.0, z: -34.5, kind: 'puzzle', timeline: 'both', available: (p) => p.psTurbineRestored, completed: (p) => p.psNetworkStep1 },
  { id: 'ps-connector-b', level: 'level5', name: 'Bus Shunt Connector B', description: 'Metallic bus connector near the southeast cabinet.', x: 85.0, z: -29.5, kind: 'collectible', timeline: 'both', available: (p) => p.psTurbineRestored && !p.psNetworkRestored },
  { id: 'socket-ps-conn-b', level: 'level5', name: 'Grid Junction Socket B', description: 'Second electrical bridge socket; unseals Reactor Chamber.', x: 82.0, z: -42.5, kind: 'puzzle', timeline: 'both', available: (p) => p.psTurbineRestored, completed: (p) => p.psNetworkRestored },
  { id: 'ps-reactor-checkpoint', level: 'level5', name: 'Reactor Checkpoint', description: 'Checkpoint saved upon entering the Reactor Chamber.', x: 78.5, z: -55.0, kind: 'checkpoint', timeline: 'both', available: (p) => p.psNetworkRestored, completed: (p) => p.psNetworkRestored },
  { id: 'ps-reactor-chamber', level: 'level5', name: 'The Reactor Chamber', description: 'Central containment ring housing the dormant fusion core.', x: 69.5, z: -64.0, kind: 'landmark', timeline: 'both', available: (p) => p.psNetworkRestored },
  { id: 'ps-reactor-stabilizer', level: 'level5', name: 'Reactor Stabilizer Actuator', description: 'Heavy actuator needed to stabilize the reactor containment ring.', x: 78.5, z: -60.0, kind: 'collectible', timeline: 'both', available: (p) => p.psNetworkRestored && !p.psReactorStabilized },
  { id: 'socket-ps-reactor', level: 'level5', name: 'Reactor Containment Socket', description: 'Restore mechanical containment to stabilize the reactor.', x: 65.0, z: -60.8, kind: 'puzzle', timeline: 'both', available: (p) => p.psNetworkRestored, completed: (p) => p.psReactorStabilized },
  { id: 'pulse-reactor-exit', level: 'level5', name: 'Reactor Exit Pulse Relay', description: 'Discharge Energy Pulse near this receiver to open The Control Observatory.', x: 57.2, z: -61.5, kind: 'puzzle', timeline: 'both', available: (p) => p.psReactorStabilized, completed: (p) => p.psReactorDoorPulsed },
  { id: 'ps-control-observatory', level: 'level5', name: 'The Control Observatory', description: 'Elevated command deck overlooking Origin Plaza.', x: 34.0, z: -64.0, kind: 'landmark', timeline: 'both', available: (p) => p.psReactorDoorPulsed },
  { id: 'ps-obs-breaker', level: 'level5', name: 'Observatory Breaker Module', description: 'Metallic breaker module for the Central Control Core.', x: 40.5, z: -60.5, kind: 'collectible', timeline: 'both', available: (p) => p.psReactorDoorPulsed && !p.psObservatoryMagnetPlaced },
  { id: 'socket-ps-obs-breaker', level: 'level5', name: 'Observatory Breaker Socket', description: 'Slot the Breaker Module via Magnetic Arm before pulsing the core.', x: 35.2, z: -64.0, kind: 'puzzle', timeline: 'both', available: (p) => p.psReactorDoorPulsed, completed: (p) => p.psObservatoryMagnetPlaced },
  { id: 'pulse-observatory-core', level: 'level5', name: 'Central Control Pulse Receiver', description: 'Discharge Energy Pulse once the breaker is seated to unlock The Origin.', x: 31.5, z: -64.0, kind: 'puzzle', timeline: 'both', available: (p) => p.psObservatoryMagnetPlaced, completed: (p) => p.psObservatoryPowered },
  { id: 'ps-origin-link', level: 'level5', name: 'Origin Plaza Return Ramp', description: 'West descent back to Origin Plaza and The Origin Access Gate.', x: 11.5, z: -52.0, kind: 'exit', timeline: 'both', available: (p) => p.psObservatoryPowered, completed: (p) => p.originGateOpened },

  { id: 'la-entrance', level: 'level6', name: 'Archive Entrance', description: 'Secured reception chamber connected north of The Control Observatory.', x: 34.0, z: -82.25, kind: 'landmark', timeline: 'both', available: always },
  { id: 'la-entrance-log', level: 'level6', name: 'Archive Reception Manifest', description: 'Registry log detailing Sector 06 preservation vaults.', x: 30.2, z: -79.5, kind: 'story', timeline: 'both', available: always, completed: (p) => p.readArchiveLoreLog },
  { id: 'la-security-relay', level: 'level6', name: 'Archive Security Relay', description: 'Emit an Energy Pulse beside this relay to unlock the Data Storage Vault.', x: 36.8, z: -85.5, kind: 'puzzle', timeline: 'both', available: always, completed: (p) => p.laSecurityRestored },
  { id: 'la-data-vault', level: 'level6', name: 'Data Storage Vault', description: 'Dual-aisle cryo server vault storing pre-disaster archive banks.', x: 57.0, z: -90.0, kind: 'landmark', timeline: 'both', available: (p) => p.laSecurityRestored },
  { id: 'la-storage-core', level: 'level6', name: 'Cryo-Magnetic Storage Module', description: 'Metallic storage core beside the northeast vault rack.', x: 62.2, z: -82.0, kind: 'collectible', timeline: 'both', available: (p) => p.laSecurityRestored && !p.laStorageMagnetPlaced },
  { id: 'socket-la-storage', level: 'level6', name: 'Vault Data Bus Socket', description: 'Seat the Storage Module with Magnetic Arm before pulsing the vault terminal.', x: 59.5, z: -93.8, kind: 'puzzle', timeline: 'both', available: (p) => p.laSecurityRestored, completed: (p) => p.laStorageMagnetPlaced },
  { id: 'pulse-la-vault', level: 'level6', name: 'Data Vault Master Terminal', description: 'Discharge Energy Pulse here once the Storage Module is seated.', x: 54.5, z: -97.5, kind: 'puzzle', timeline: 'both', available: (p) => p.laStorageMagnetPlaced, completed: (p) => p.laStoragePowered },
  { id: 'la-memory-chamber', level: 'level6', name: 'The Memory Chamber', description: 'Octagonal holographic atrium housing the Memory Projection Matrix.', x: 68.0, z: -114.0, kind: 'landmark', timeline: 'both', available: (p) => p.laStoragePowered },
  { id: 'la-scanner-cradle', level: 'level6', name: 'Optic Scanner Cradle', description: 'Synchronize your Temporal Scanner upgrade at this cradle.', x: 60.2, z: -106.5, kind: 'story', timeline: 'both', available: (p) => p.laStoragePowered, completed: (p) => p.temporalScannerUnlocked },
  { id: 'la-memory-matrix', level: 'level6', name: 'Memory Projection Matrix', description: 'Scan with Temporal Scanner to reveal the missing Harmonic Prism ALPHA.', x: 68.0, z: -114.0, kind: 'puzzle', timeline: 'both', available: (p) => p.temporalScannerUnlocked, completed: (p) => p.laMemoryRestored },
  { id: 'la-memory-node-alpha', level: 'level6', name: 'Harmonic Prism ALPHA', description: 'Compatible cool-cyan crystalline key located in the northeast alcove.', x: 78.2, z: -109.2, kind: 'collectible', timeline: 'both', available: (p) => p.laMemoryScanned && !p.laMemoryRestored },
  { id: 'la-exp-records', level: 'level6', name: 'Experimental Records', description: 'Western observation lab overlooking The Origin chasm.', x: 36.5, z: -122.0, kind: 'landmark', timeline: 'both', available: (p) => p.laMemoryRestored },
  { id: 'la-exp-testbed', level: 'level6', name: 'Chrono-Lattice Testbed', description: 'Scan with Temporal Scanner, seat the Stabilizer, and emit an Energy Pulse.', x: 36.5, z: -122.0, kind: 'puzzle', timeline: 'both', available: (p) => p.laMemoryRestored, completed: (p) => p.laExperimentRestored },
  { id: 'la-exp-stabilizer', level: 'level6', name: 'Harmonic Containment Stabilizer', description: 'Metallic containment core inside the east experimental alcove.', x: 45.2, z: -126.5, kind: 'collectible', timeline: 'both', available: (p) => p.laExperimentScanned && !p.laExperimentMagnetPlaced },
  { id: 'la-core-chamber', level: 'level6', name: 'The Archive Core', description: 'Heart of The Living Archive overlooking The Origin viaduct.', x: 30.5, z: -100.0, kind: 'landmark', timeline: 'both', available: (p) => p.laExperimentRestored },
  { id: 'archive-core-checkpoint', level: 'level6', name: 'Archive Core Checkpoint', description: 'Checkpoint saved upon entering The Archive Core.', x: 30.5, z: -106.5, kind: 'checkpoint', timeline: 'both', available: (p) => p.laExperimentRestored, completed: (p) => p.laExperimentRestored },
  { id: 'la-core-coupler', level: 'level6', name: 'Central Archive Bridge Coupler', description: 'Main Archive power coupler in the northwest corner.', x: 24.5, z: -94.0, kind: 'collectible', timeline: 'both', available: (p) => p.laExperimentRestored && !p.laCoreMagnetPlaced },
  { id: 'pulse-la-archive-core', level: 'level6', name: 'Archive Core Synchronizer', description: 'Pulse this relay once the Central Bridge Coupler is seated.', x: 35.2, z: -100.0, kind: 'puzzle', timeline: 'both', available: (p) => p.laCoreMagnetPlaced, completed: (p) => p.laCorePowered },
  { id: 'la-recording-monument', level: 'level6', name: 'Research Recording 09-Delta', description: 'Use Temporal Scanner beside this monument once the Core is online.', x: 25.6, z: -101.2, kind: 'story', timeline: 'both', available: (p) => p.laCorePowered, completed: (p) => p.laRecordingReconstructed },
  { id: 'la-core-return-exit', level: 'level6', name: 'Archive Return Bulkhead', description: 'South shutter returning to the Observatory ramp toward The Origin Gate.', x: 30.5, z: -90.0, kind: 'exit', timeline: 'both', available: (p) => p.laRecordingReconstructed, completed: (p) => p.originGateOpened },

  { id: 'fr-entrance-array', level: 'level7', name: 'Distorted Entrance Array', description: 'Scan the misaligned frequency array and discharge Energy Pulse at the relay.', x: 37.0, z: -143.0, kind: 'puzzle', timeline: 'both', available: always, completed: (p) => p.frEntranceRestored },
  { id: 'fr-suspended-hall', level: 'level7', name: 'The Suspended Hall', description: 'Elevated chasm crossed via Magnetic span decks.', x: 65.0, z: -150.0, kind: 'landmark', timeline: 'both', available: (p) => p.frEntranceRestored },
  { id: 'fr-hall-span-1', level: 'level7', name: 'West Suspended Span Deck', description: 'Bridge deck for the West Chasm Span Socket.', x: 51.0, z: -140.2, kind: 'collectible', timeline: 'both', available: (p) => p.frEntranceRestored && !p.frHallSpan1Placed },
  { id: 'fr-hall-span-2', level: 'level7', name: 'East Suspended Span Deck', description: 'Bridge deck on the central pier for the East Chasm Span Socket.', x: 65.0, z: -145.6, kind: 'collectible', timeline: 'both', available: (p) => p.frEntranceRestored && !p.frHallRestored },
  { id: 'fr-observatory', level: 'level7', name: 'The Temporal Observatory', description: 'Observation array chamber unlocking the Temporal Anchor ability.', x: 76.0, z: -180.0, kind: 'landmark', timeline: 'both', available: (p) => p.frHallRestored },
  { id: 'fr-obs-gimbal', level: 'level7', name: 'Harmonic Observatory Gimbal', description: 'Mount this gimbal in the central Astrolabe Socket before pulsing the console.', x: 86.2, z: -174.5, kind: 'collectible', timeline: 'both', available: (p) => p.frHallRestored && !p.frObservatoryMagnetPlaced },
  { id: 'fr-anchor-cradle', level: 'level7', name: 'Temporal Anchor Matrix Cradle', description: 'Awakens the Temporal Anchor [T] ability once the Observatory is restored.', x: 64.8, z: -176.2, kind: 'story', timeline: 'both', available: (p) => p.frObservatoryRestored, completed: (p) => p.temporalAnchorUnlocked },
  { id: 'fr-bridge-node', level: 'level7', name: 'Bridge Keystone Actuator', description: 'Slot into the Fractured Bridge abutment before applying Temporal Anchor.', x: 64.5, z: -189.0, kind: 'collectible', timeline: 'both', available: (p) => p.temporalAnchorUnlocked && !p.frBridgeMagnetPlaced },
  { id: 'fr-fractured-bridge', level: 'level7', name: 'The Fractured Bridge', description: 'Scan, mount the Keystone, and cast Temporal Anchor [T] to cross west.', x: 55.0, z: -180.0, kind: 'puzzle', timeline: 'both', available: (p) => p.temporalAnchorUnlocked, completed: (p) => p.frBridgeRestored },
  { id: 'fr-core-checkpoint', level: 'level7', name: 'Fracture Core Checkpoint', description: 'Checkpoint saved after crossing the stabilized Fractured Bridge.', x: 47.0, z: -180.0, kind: 'checkpoint', timeline: 'both', available: (p) => p.frBridgeRestored, completed: (p) => p.frBridgeRestored },
  { id: 'fr-core-regulator', level: 'level7', name: 'Core Harmonic Regulator', description: 'Seat into the Fracture Core Socket before phase-locking with Temporal Anchor.', x: 44.2, z: -195.5, kind: 'collectible', timeline: 'both', available: (p) => p.frBridgeRestored && !p.frCoreMagnetPlaced },
  { id: 'fr-fracture-core', level: 'level7', name: 'The Fracture Core', description: 'Scan, mount Regulator, cast Temporal Anchor [T], and discharge Energy Pulse [Q].', x: 36.0, z: -186.0, kind: 'puzzle', timeline: 'both', available: (p) => p.frBridgeRestored, completed: (p) => p.frCoreRestored },
  { id: 'fr-control-console', level: 'level7', name: 'Stabilization Control Console', description: 'Master synchronizer stabilizing Level 7 and opening Sector 08 + Origin Gate.', x: 34.0, z: -216.0, kind: 'story', timeline: 'both', available: (p) => p.frCoreRestored, completed: (p) => p.fracturedRealityCompleted },
  { id: 'fr-level8-gate', level: 'level7', name: 'Sector 08 Threshold', description: 'Bulkhead perimeter toward Level 8: Beyond the Walls.', x: 34.0, z: -228.0, kind: 'exit', timeline: 'both', available: (p) => p.level8GateOpened, completed: (p) => p.level8GateOpened },
  { id: 'fr-return-skywalk', level: 'level7', name: 'West Return Skywalk', description: 'Direct elevated walkway south to Origin Plaza and The Origin Gate.', x: 18.2, z: -140.0, kind: 'exit', timeline: 'both', available: (p) => p.fracturedRealityCompleted, completed: (p) => p.originGateOpened },

  { id: 'bw-outer-gate', level: 'level8', name: 'The Outer Gate', description: 'Exterior blast gate perimeter separating Level 7 from the surface research campus.', x: 34.0, z: -258.0, kind: 'landmark', timeline: 'both', available: always },
  { id: 'pulse-bw-gate', level: 'level8', name: 'Perimeter Gate Control', description: 'Discharge Energy Pulse [Q] to power floodlights and open the Outer Blast Gate.', x: 41.5, z: -258.0, kind: 'puzzle', timeline: 'both', available: always, completed: (p) => p.bwGateRestored },
  { id: 'bw-overgrown-courtyard', level: 'level8', name: 'The Overgrown Courtyard', description: 'Nature-reclaimed campus plaza surrounded by ruined pavilions.', x: 14.0, z: -292.0, kind: 'landmark', timeline: 'both', available: (p) => p.bwGateRestored },
  { id: 'bw-courtyard-girder', level: 'level8', name: 'Fallen Courtyard Girder', description: 'Use Magnetic Arm [F] to drag this steel beam clear of the Plaza Conduit Socket.', x: 14.0, z: -292.0, kind: 'puzzle', timeline: 'both', available: (p) => p.bwGateRestored, completed: (p) => p.bwCourtyardDebrisCleared },
  { id: 'bw-courtyard-core', level: 'level8', name: 'Courtyard Conduit Core', description: 'Conductive relay core inside the ruined East Research Atrium.', x: 38.5, z: -286.5, kind: 'collectible', timeline: 'both', available: (p) => p.bwGateRestored && !p.bwCourtyardRestored },
  { id: 'bw-unit-log', level: 'level8', name: 'Reconnaissance Pavilion Log', description: 'Scout telemetry confirming twelve continental research complexes.', x: -14.0, z: -294.0, kind: 'story', timeline: 'both', available: (p) => p.bwGateRestored, completed: (p) => p.readBwUnitLog },
  { id: 'bw-maintenance-log', level: 'level8', name: 'Exterior Maintenance Notice', description: 'Final dispatch noting the Courtyard Conduit Core relocation.', x: 46.0, z: -278.0, kind: 'story', timeline: 'both', available: (p) => p.bwGateRestored, completed: (p) => p.readBwMaintenanceLog },
  { id: 'bw-transit-network', level: 'level8', name: 'The Collapsed Transit Network', description: 'Shattered monorail viaduct split by a wide exterior chasm.', x: 11.2, z: -334.0, kind: 'landmark', timeline: 'both', available: (p) => p.bwCourtyardRestored },
  { id: 'bw-transit-deck', level: 'level8', name: 'Collapsible Viaduct Deck Span', description: 'Spare bridge module waiting on the north transit deck.', x: 2.5, z: -321.5, kind: 'collectible', timeline: 'both', available: (p) => p.bwCourtyardRestored && !p.bwTransitRestored },
  { id: 'bw-transit-bridge', level: 'level8', name: 'Transit Chasm Bridge', description: 'Scan with Temporal Scanner [V] and mount the Deck Span with Magnet [F].', x: 20.0, z: -334.0, kind: 'puzzle', timeline: 'both', available: (p) => p.bwCourtyardRestored, completed: (p) => p.bwTransitRestored },
  { id: 'bw-transit-record', level: 'level8', name: 'Monorail Transit Manifest', description: 'Archived departure record for Line 04 to the Coastal Observatory.', x: -24.5, z: -342.0, kind: 'story', timeline: 'both', available: (p) => p.bwCourtyardRestored, completed: (p) => p.readBwTransitRecord },
  { id: 'bw-power-station', level: 'level8', name: 'The Exterior Power Station', description: 'Twin hyperbolic cooling towers and outdoor high-voltage substation.', x: 72.0, z: -336.0, kind: 'landmark', timeline: 'both', available: (p) => p.bwTransitRestored },
  { id: 'bw-power-shunt', level: 'level8', name: 'Substation Harmonic Shunt', description: 'Metallic bus shunt beside the southwest transformer deck.', x: 60.0, z: -348.0, kind: 'collectible', timeline: 'both', available: (p) => p.bwTransitRestored && !p.bwPowerShuntPlaced },
  { id: 'bw-power-breaker', level: 'level8', name: 'Substation Ignition Breaker', description: 'Scan [V], mount Shunt [F], freeze with Temporal Anchor [T], and Pulse [Q].', x: 75.5, z: -336.0, kind: 'puzzle', timeline: 'both', available: (p) => p.bwTransitRestored, completed: (p) => p.bwPowerRestored },
  { id: 'bw-tether-cradle', level: 'level8', name: 'Magnetic Tether Calibration Cradle', description: 'Energized cliffside emitter unlocking the Magnetic Tether [G] ability.', x: 70.0, z: -356.0, kind: 'story', timeline: 'both', available: (p) => p.bwPowerRestored, completed: (p) => p.magneticTetherUnlocked },
  { id: 'bw-observation-checkpoint', level: 'level8', name: 'Observation Approach Checkpoint', description: 'Checkpoint saved upon calibrating the Magnetic Tether emitter.', x: 70.0, z: -356.0, kind: 'checkpoint', timeline: 'both', available: (p) => p.magneticTetherUnlocked, completed: (p) => p.magneticTetherUnlocked },
  { id: 'bw-observation-platform', level: 'level8', name: 'The Observation Platform', description: 'Three-tier cliffside communications terrace overlooking the northern canyon.', x: 68.0, z: -399.0, kind: 'landmark', timeline: 'both', available: (p) => p.magneticTetherUnlocked },
  { id: 'bw-observation-terminal', level: 'level8', name: 'Observation Relay Terminal', description: 'Recover the external research transmission and open Level 9 + The Origin Gate.', x: 68.0, z: -399.0, kind: 'story', timeline: 'both', available: (p) => p.magneticTetherUnlocked, completed: (p) => p.bwObservationActivated },
  { id: 'bw-return-skybridge', level: 'level8', name: 'West Observation Return Skybridge', description: 'Elevated descent leading back toward Level 7 and The Origin Gate.', x: 49.0, z: -377.0, kind: 'exit', timeline: 'both', available: (p) => p.bwObservationActivated, completed: (p) => p.originGateOpened },
  { id: 'bw-level9-gate', level: 'level8', name: 'Sector 09 · The Last Experiment', description: 'Northern threshold gate leading toward the next campaign sector.', x: 65.2, z: -409.5, kind: 'exit', timeline: 'both', available: (p) => p.level9GateOpened, completed: (p) => p.level9GateOpened },

  { id: 'origin-access-gate', level: 'origin', name: 'Origin Access Gate', description: 'Northern viaduct gate powered from Sector 07 Stabilization Control.', x: 0, z: -55, kind: 'exit', timeline: 'both', available: always, completed: (p) => p.originGateOpened },
  { id: 'origin-archive', level: 'origin', name: 'Origin Archive Core', description: 'Central AI archive at the heart of The Origin.', x: 0, z: -106.5, kind: 'story', timeline: 'both', available: (p) => p.originGateOpened, completed: (p) => p.enteredOriginChamber },
  { id: 'origin-interaction', level: 'origin', name: 'Final Interaction', description: 'Interface with the archive core to reach the final choice.', x: 0, z: -106.5, kind: 'story', timeline: 'both', available: (p) => p.originGateOpened, completed: (p) => p.enteredOriginChamber },
];

const REGIONS: Record<LevelId, { name: string; minX: number; maxX: number; minZ: number; maxZ: number }> = {
  level1: { name: 'THE AWAKENING', minX: -12, maxX: 12, minZ: 8, maxZ: 26 },
  level2: { name: 'THE FORGOTTEN RAILWAY', minX: -43, maxX: 16, minZ: -18, maxZ: 12 },
  level3: { name: 'SUBSTATION 02', minX: -31, maxX: -11, minZ: -32, maxZ: -7 },
  level4: { name: 'THE FORGOTTEN SECTOR', minX: -78, maxX: -16, minZ: -52, maxZ: -19 },
  level5: { name: 'POWER SURGE', minX: 7, maxX: 90, minZ: -78, maxZ: -24 },
  level6: { name: 'THE LIVING ARCHIVE', minX: 18, maxX: 87, minZ: -138, maxZ: -72 },
  level7: { name: 'FRACTURED REALITY', minX: 14, maxX: 95, minZ: -241, maxZ: -131 },
  level8: { name: 'BEYOND THE WALLS', minX: -37, maxX: 101, minZ: -416, maxZ: -237 },
  origin: { name: 'THE ORIGIN', minX: -17, maxX: 17, minZ: -112, maxZ: -45 },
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
      powerSurge: {
        turbineRestored: input.progress.psTurbineRestored,
        networkRestored: input.progress.psNetworkRestored,
        reactorStabilized: input.progress.psReactorStabilized,
        reactorDoorPulsed: input.progress.psReactorDoorPulsed,
        observatoryMagnetPlaced: input.progress.psObservatoryMagnetPlaced,
        observatoryPowered: input.progress.psObservatoryPowered,
      },
      livingArchive: {
        securityRestored: input.progress.laSecurityRestored,
        storageMagnetPlaced: input.progress.laStorageMagnetPlaced,
        storagePowered: input.progress.laStoragePowered,
        scannerUnlocked: input.progress.temporalScannerUnlocked,
        memoryScanned: input.progress.laMemoryScanned,
        memoryRestored: input.progress.laMemoryRestored,
        experimentScanned: input.progress.laExperimentScanned,
        experimentRestored: input.progress.laExperimentRestored,
        coreMagnetPlaced: input.progress.laCoreMagnetPlaced,
        corePowered: input.progress.laCorePowered,
        recordingReconstructed: input.progress.laRecordingReconstructed,
      },
      fracturedReality: {
        entranceRestored: input.progress.frEntranceRestored,
        hallRestored: input.progress.frHallRestored,
        observatoryRestored: input.progress.frObservatoryRestored,
        anchorUnlocked: input.progress.temporalAnchorUnlocked,
        bridgeRestored: input.progress.frBridgeRestored,
        coreRestored: input.progress.frCoreRestored,
        stabilized: input.progress.fracturedRealityCompleted,
      },
      beyondWalls: {
        gateRestored: input.progress.bwGateRestored,
        courtyardDebrisCleared: input.progress.bwCourtyardDebrisCleared,
        courtyardRestored: input.progress.bwCourtyardRestored,
        transitScanned: input.progress.bwTransitScanned,
        transitRestored: input.progress.bwTransitRestored,
        powerScanned: input.progress.bwPowerScanned,
        powerShuntPlaced: input.progress.bwPowerShuntPlaced,
        powerRestored: input.progress.bwPowerRestored,
        tetherUnlocked: input.progress.magneticTetherUnlocked,
        observationActivated: input.progress.bwObservationActivated,
      },
    };
  }
}

export function formatDistance(distance: number | null): string {
  if (distance === null) return '--';
  return Math.round(distance).toString();
}
