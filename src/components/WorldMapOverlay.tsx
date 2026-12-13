import { useRef, useState } from 'react';
import { LocateFixed, Map as MapIcon, Minus, Plus, X } from 'lucide-react';
import type { MapSnapshot } from '../game/MapSystem';
import { formatDistance } from '../game/MapSystem';

interface WorldMapOverlayProps {
  map: MapSnapshot;
  onClose: () => void;
}

const VIEW_WIDTH = 1000;
const VIEW_HEIGHT = 660;
const MAP_PADDING = 42;

function mapScale(map: MapSnapshot): number {
  return Math.min(
    (VIEW_WIDTH - MAP_PADDING * 2) / (map.maxX - map.minX),
    (VIEW_HEIGHT - MAP_PADDING * 2) / (map.maxZ - map.minZ)
  );
}

function mapPoint(map: MapSnapshot, x: number, z: number) {
  const scale = mapScale(map);
  const offsetX = (VIEW_WIDTH - (map.maxX - map.minX) * scale) / 2;
  const offsetY = (VIEW_HEIGHT - (map.maxZ - map.minZ) * scale) / 2;
  return {
    x: offsetX + (x - map.minX) * scale,
    y: offsetY + (z - map.minZ) * scale,
  };
}

function mapRect(map: MapSnapshot, x: number, z: number, width: number, depth: number) {
  const topLeft = mapPoint(map, x - width / 2, z - depth / 2);
  return { x: topLeft.x, y: topLeft.y, width: width * mapScale(map), height: depth * mapScale(map) };
}

function mapPath(map: MapSnapshot, points: Array<[number, number]>): string {
  return points
    .map(([x, z], index) => {
      const point = mapPoint(map, x, z);
      return `${index === 0 ? 'M' : 'L'}${point.x},${point.y}`;
    })
    .join(' ');
}

function AerialFeatures({ map }: { map: MapSnapshot }) {
  const scale = mapScale(map);
  const point = (x: number, z: number) => mapPoint(map, x, z);

  if (map.level === 'level1') {
    const pad = point(0, 18);
    const bay = mapRect(map, 0, 17.8, 16.2, 11.4);
    return (
      <g aria-label="Awakening maintenance bay">
        <path d={mapPath(map, [[0, 11.4], [2.8, 1]])} fill="none" stroke="#43534e" strokeWidth={3.4 * scale} strokeLinecap="round" />
        <rect {...bay} rx={2 * scale} fill="#35464a" stroke="#718083" strokeWidth={0.16 * scale} />
        <rect {...mapRect(map, 0, 18.1, 18.2, 13.4)} fill="none" stroke="#869293" strokeWidth={0.24 * scale} />
        <path d={mapPath(map, [[-9.1, 11.4], [-3.3, 11.4]])} stroke="#b2b9ae" strokeWidth={0.38 * scale} />
        <path d={mapPath(map, [[3.3, 11.4], [9.1, 11.4]])} stroke="#b2b9ae" strokeWidth={0.38 * scale} />
        <circle cx={pad.x} cy={pad.y} r={6.6 * scale} fill="#253b43" stroke="#62d8e7" strokeWidth={0.3 * scale} />
        <circle cx={pad.x} cy={pad.y} r={2.3 * scale} fill="none" stroke="#81e8ee" strokeWidth={0.22 * scale} />
        <path d={mapPath(map, [[-5.2, 23], [5.2, 23]])} stroke="#c2a15b" strokeWidth={0.45 * scale} />
        <text x={pad.x + 7 * scale} y={pad.y - 5 * scale} className="map-feature-label">AWAKENING BAY</text>
      </g>
    );
  }

  if (map.level === 'level2') {
    const railbed = mapPath(map, [[map.minX, -2], [map.maxX, -2]]);
    const rails: Array<[number, number]> = map.timeline === 'past' || map.railwayOperational
      ? [[map.minX, map.maxX]]
      : [[map.minX, 5.4], [13.5, map.maxX]];
    const railLines = rails.flatMap(([start, end]) =>
      [-0.95, 0.95].map((offset) => mapPath(map, [[start, -2 + offset], [end, -2 + offset]]))
    );
    const sleeperPath: string[] = [];
    for (let x = Math.ceil(map.minX); x < map.maxX; x += 2) {
      if (map.timeline !== 'past' && !map.railwayOperational && x > 5.4 && x < 13.5) continue;
      sleeperPath.push(mapPath(map, [[x, -3.25], [x, -0.75]]));
    }
    const railcar = mapRect(map, -11, -2.6, 7.6, 3.1);
    const terminal = mapRect(map, 3.6, 0.8, 1.4, 1.1);
    return (
      <g aria-label="Freight railway and service path">
        <path d={mapPath(map, [[-14.6, -2], [-15.6, -15.05]])} fill="none" stroke="#40504b" strokeWidth={3.2 * scale} strokeLinecap="round" />
        <path d={railbed} fill="none" stroke="#48514d" strokeWidth={4.7 * scale} strokeLinecap="round" />
        {sleeperPath.map((d, index) => <path key={`sleeper-${index}`} d={d} stroke="#8c7865" strokeWidth={0.18 * scale} />)}
        {railLines.map((d, index) => <path key={`rail-${index}`} d={d} stroke="#bbc4c1" strokeWidth={0.16 * scale} />)}
        {rails.length > 1 && <path d={mapPath(map, [[5.4, -2], [13.5, -2]])} stroke="#f0aa53" strokeWidth={0.18 * scale} strokeDasharray={`${0.35 * scale} ${0.35 * scale}`} />}
        <rect {...railcar} rx={1.2 * scale} fill="#3c5057" stroke="#829194" strokeWidth={0.2 * scale} transform={`rotate(-7 ${railcar.x + railcar.width / 2} ${railcar.y + railcar.height / 2})`} />
        <rect {...terminal} rx={0.2 * scale} fill="#183c48" stroke="#58c9d6" strokeWidth={0.2 * scale} />
        <text x={point(-11, -5).x} y={point(-11, -5).y} className="map-feature-label">FREIGHT LINE</text>
      </g>
    );
  }

  if (map.level === 'level3') {
    const slab = mapRect(map, -24, -18, 15.2, 13.2);
    const fence = mapRect(map, -24, -18, 15.2, 13);
    const silos = [[-28.2, -21.2], [-28.4, -15.2]] as const;
    const turbine = mapRect(map, -22.6, -17.3, 2.8, 1.8);
    const coolant = mapRect(map, -23.8, -13.6, 3.6, 1.8);
    const transformerOne = mapRect(map, -22.5, -21.8, 2.15, 2.15);
    const transformerTwo = mapRect(map, -19, -21.8, 2.15, 2.15);
    return (
      <g aria-label="Substation 02 equipment and perimeter">
        <path d={mapPath(map, [[-15.6, -15.05], [-14.6, -2]])} fill="none" stroke="#40504b" strokeWidth={3.2 * scale} strokeLinecap="round" />
        <path d={mapPath(map, [[-17.5, -24.5], [-12.5, -32], [-11, -35]])} fill="none" stroke="#40504b" strokeWidth={3.2 * scale} strokeLinecap="round" />
        <rect {...slab} fill="#35454a" stroke="#909b98" strokeWidth={0.22 * scale} />
        <rect {...fence} fill="none" stroke="#a9b5b0" strokeWidth={0.2 * scale} strokeDasharray={`${0.7 * scale} ${0.45 * scale}`} />
        {silos.map(([x, z], index) => {
          const center = point(x, z);
          return <circle key={`silo-${index}`} cx={center.x} cy={center.y} r={2.55 * scale} fill="#657477" stroke="#b2beb9" strokeWidth={0.22 * scale} />;
        })}
        <rect {...turbine} rx={0.25 * scale} fill="#1e6871" stroke="#7ee6df" strokeWidth={0.2 * scale} />
        <rect {...coolant} rx={0.7 * scale} fill="#526367" stroke="#a5b1ad" strokeWidth={0.2 * scale} />
        <rect {...transformerOne} fill="#586b6c" stroke="#acb8b2" strokeWidth={0.17 * scale} />
        <rect {...transformerTwo} fill="#586b6c" stroke="#acb8b2" strokeWidth={0.17 * scale} />
        <text x={point(-24, -27).x} y={point(-24, -27).y} className="map-feature-label">SUBSTATION 02</text>
      </g>
    );
  }

  if (map.level === 'level4') {
    const fs = map.forgottenSector;
    const entryApron = mapRect(map, -21, -27.5, 6, 5.4);
    const descentRamp = mapRect(map, -30.5, -27.5, 13, 5.4);
    const corridor = mapRect(map, -46.5, -27.5, 19, 6);
    const machineHallEast = mapRect(map, -59.2, -30, 6.4, 19);
    const chasmTrench = mapRect(map, -64.9, -30, 5.0, 19);
    const machineHallWest = mapRect(map, -71.7, -30, 8.6, 19);
    const deployedBridge = mapRect(map, -64.9, -31.0, 5.5, 4.0);
    const drivePress = mapRect(map, -73.2, -28.0, 2.8, 3.6);
    const powerChamber = mapRect(map, -62.5, -44.75, 23, 10.5);
    const forgottenTerminalRoom = mapRect(map, -38.0, -40.25, 20, 9.5);
    const terminalDais = point(-37.5, -40.5);
    const ascentRamp = mapRect(map, -22.75, -40.5, 10.5, 5.0);
    return (
      <g aria-label="The Forgotten Sector subterranean layout">
        <path d={mapPath(map, [[-18, -24.5], [-18, -27.5]])} fill="none" stroke="#40504b" strokeWidth={3.2 * scale} strokeLinecap="round" />
        <path d={mapPath(map, [[-17.5, -40.5], [-11, -43.5]])} fill="none" stroke="#40504b" strokeWidth={3.0 * scale} strokeLinecap="round" />
        <rect {...entryApron} fill="#35454a" stroke="#7c8b8d" strokeWidth={0.2 * scale} />
        <rect {...descentRamp} fill="#2c3e45" stroke="#7c8b8d" strokeWidth={0.2 * scale} />
        <rect {...corridor} fill={fs.passageCleared ? '#314c54' : '#293940'} stroke={fs.passageCleared ? '#6ee7ef' : '#7c8b8d'} strokeWidth={0.22 * scale} />
        <rect {...machineHallEast} fill={fs.machineRestored ? '#314c54' : '#2b3b42'} stroke="#7f9195" strokeWidth={0.2 * scale} />
        <rect {...chasmTrench} fill="#141e24" stroke="#465961" strokeWidth={0.18 * scale} />
        <rect {...machineHallWest} fill={fs.machineRestored ? '#314c54' : '#2b3b42'} stroke="#7f9195" strokeWidth={0.2 * scale} />
        {fs.platformPositioned ? (
          <rect {...deployedBridge} fill="#255d69" stroke="#7ef7ff" strokeWidth={0.24 * scale} />
        ) : (
          <rect {...deployedBridge} fill="none" stroke="#f0aa53" strokeWidth={0.18 * scale} strokeDasharray={`${0.4 * scale} ${0.35 * scale}`} />
        )}
        <rect {...drivePress} rx={0.25 * scale} fill={fs.machineRestored ? '#1e6871' : '#4a585c'} stroke={fs.machineRestored ? '#7ef7ff' : '#9ca8a6'} strokeWidth={0.2 * scale} />
        <rect {...powerChamber} fill={fs.powerTransferred ? '#2e4a54' : '#27373e'} stroke={fs.powerTransferred ? '#6ee7ef' : '#7f9195'} strokeWidth={0.2 * scale} />
        <rect {...forgottenTerminalRoom} fill={fs.terminalActivated ? '#2b4f5a' : '#25363f'} stroke={fs.terminalActivated ? '#7ef7ff' : '#7f9195'} strokeWidth={0.22 * scale} />
        <rect {...ascentRamp} fill="#34484d" stroke={fs.terminalActivated ? '#7ef7ff' : '#7c8b8d'} strokeWidth={0.2 * scale} />
        <circle cx={terminalDais.x} cy={terminalDais.y} r={2.3 * scale} fill={fs.terminalActivated ? '#1d6975' : '#20323a'} stroke={fs.terminalActivated ? '#84f7ff' : '#eab354'} strokeWidth={0.24 * scale} />
        <text x={point(-34, -31.8).x} y={point(-34, -31.8).y} className="map-feature-label">THE DESCENT</text>
        <text x={point(-52, -31.8).x} y={point(-52, -31.8).y} className="map-feature-label">CORRIDOR</text>
        <text x={point(-75, -21.8).x} y={point(-75, -21.8).y} className="map-feature-label">MACHINE HALL</text>
        <text x={point(-72, -49.2).x} y={point(-72, -49.2).y} className="map-feature-label">POWER TRANSFER</text>
        <text x={point(-46.5, -46.2).x} y={point(-46.5, -46.2).y} className="map-feature-label">FORGOTTEN TERMINAL</text>
      </g>
    );
  }

  if (map.level === 'level5') {
    const ps = map.powerSurge;
    const approachCorridor = mapRect(map, 32.5, -43.5, 38, 8);
    const turbineHall = mapRect(map, 61.75, -43.0, 20.5, 16);
    const turbineSouth = point(63.0, -47.0);
    const turbineNorth = point(63.0, -39.0);
    const electricalNetwork = mapRect(map, 80.0, -39.0, 16, 26);
    const reactorChamber = mapRect(map, 69.5, -64.0, 29, 24);
    const reactorCore = point(69.5, -64.0);
    const pulseExitRelay = point(57.2, -61.5);
    const ascentRamp = mapRect(map, 50.5, -64.0, 9.0, 6.4);
    const observatory = mapRect(map, 34.0, -66.0, 24, 16);
    const obsCore = point(31.5, -64.0);
    const returnRamp = mapRect(map, 17.75, -64.0, 8.5, 5.0);
    const plazaLink = mapRect(map, 11.25, -58.0, 4.5, 17.0);
    return (
      <g aria-label="Power Surge central generation facility layout">
        <path d={mapPath(map, [[-10, -42.5], [13.5, -43.5]])} fill="none" stroke="#40504b" strokeWidth={3.2 * scale} strokeLinecap="round" />
        <path d={mapPath(map, [[11.25, -52.0], [7.0, -52.0]])} fill="none" stroke="#40504b" strokeWidth={3.0 * scale} strokeLinecap="round" />
        <rect {...approachCorridor} fill="#2e3f45" stroke="#7c8b8d" strokeWidth={0.2 * scale} />
        <rect {...turbineHall} fill={ps.turbineRestored ? '#2a4a52' : '#28383f'} stroke={ps.turbineRestored ? '#6ee7ef' : '#7f9195'} strokeWidth={0.22 * scale} />
        <circle cx={turbineSouth.x} cy={turbineSouth.y} r={2.3 * scale} fill={ps.turbineRestored ? '#1e6871' : '#3a494e'} stroke={ps.turbineRestored ? '#7ef7ff' : '#8b9998'} strokeWidth={0.2 * scale} />
        <circle cx={turbineNorth.x} cy={turbineNorth.y} r={2.3 * scale} fill={ps.turbineRestored ? '#1e6871' : '#3a494e'} stroke={ps.turbineRestored ? '#7ef7ff' : '#8b9998'} strokeWidth={0.2 * scale} />
        <rect {...electricalNetwork} fill={ps.networkRestored ? '#2a4a52' : '#28383f'} stroke={ps.networkRestored ? '#6ee7ef' : '#7f9195'} strokeWidth={0.22 * scale} />
        <path d={mapPath(map, [[78.0, -34.5], [82.0, -42.5]])} stroke={ps.networkRestored ? '#7ef7ff' : '#d89b48'} strokeWidth={0.28 * scale} strokeDasharray={ps.networkRestored ? undefined : `${0.4 * scale} ${0.3 * scale}`} />
        <rect {...reactorChamber} fill={ps.reactorStabilized ? '#264a54' : '#24353d'} stroke={ps.reactorStabilized ? '#7ef7ff' : '#7f9195'} strokeWidth={0.24 * scale} />
        <circle cx={reactorCore.x} cy={reactorCore.y} r={4.6 * scale} fill={ps.reactorStabilized ? '#1a5a68' : '#1b2830'} stroke={ps.reactorStabilized ? '#84f7ff' : '#6c8088'} strokeWidth={0.26 * scale} />
        <circle cx={reactorCore.x} cy={reactorCore.y} r={2.2 * scale} fill={ps.reactorStabilized ? '#3de4f7' : '#2c3d46'} />
        <circle cx={pulseExitRelay.x} cy={pulseExitRelay.y} r={1.25 * scale} fill={ps.reactorDoorPulsed ? '#46e6f5' : '#233a44'} stroke="#84f7ff" strokeWidth={0.18 * scale} />
        <rect {...ascentRamp} fill="#31454b" stroke={ps.reactorDoorPulsed ? '#7ef7ff' : '#7c8b8d'} strokeWidth={0.2 * scale} />
        <rect {...observatory} fill={ps.observatoryPowered ? '#28525e' : '#263943'} stroke={ps.observatoryPowered ? '#84f7ff' : '#7f9195'} strokeWidth={0.24 * scale} />
        <circle cx={obsCore.x} cy={obsCore.y} r={2.2 * scale} fill={ps.observatoryPowered ? '#32dbe8' : ps.observatoryMagnetPlaced ? '#225e6b' : '#23343d'} stroke={ps.observatoryPowered ? '#aefbff' : '#eab354'} strokeWidth={0.24 * scale} />
        {ps.observatoryPowered && (
          <path d={mapPath(map, [[31.5, -64.0], [11.25, -55.0], [7.0, -55.0]])} fill="none" stroke="#7ef7ff" strokeWidth={0.32 * scale} strokeDasharray={`${0.55 * scale} ${0.35 * scale}`} />
        )}
        <rect {...returnRamp} fill="#34484d" stroke={ps.observatoryPowered ? '#7ef7ff' : '#7c8b8d'} strokeWidth={0.2 * scale} />
        <rect {...plazaLink} fill="#34484d" stroke={ps.observatoryPowered ? '#7ef7ff' : '#7c8b8d'} strokeWidth={0.2 * scale} />
        <text x={point(22, -48.8).x} y={point(22, -48.8).y} className="map-feature-label">APPROACH</text>
        <text x={point(54, -52.2).x} y={point(54, -52.2).y} className="map-feature-label">TURBINE HALL</text>
        <text x={point(72.5, -24.2).x} y={point(72.5, -24.2).y} className="map-feature-label">ELECTRICAL NETWORK</text>
        <text x={point(59, -77.2).x} y={point(59, -77.2).y} className="map-feature-label">REACTOR CHAMBER</text>
        <text x={point(24, -75.2).x} y={point(24, -75.2).y} className="map-feature-label">OBSERVATORY</text>
      </g>
    );
  }

  if (map.level === 'level6') {
    const la = map.livingArchive;
    const areaA = mapRect(map, 34.0, -82.25, 14.0, 15.5);
    const linkAB = mapRect(map, 43.0, -86.0, 4.0, 6.0);
    const areaB = mapRect(map, 57.0, -90.0, 24.0, 24.0);
    const areaC = mapRect(map, 68.0, -114.0, 32.0, 24.0);
    const areaD = mapRect(map, 36.5, -122.0, 31.0, 24.0);
    const areaE = mapRect(map, 30.5, -100.0, 19.0, 20.0);
    const memDais = point(68.0, -114.0);
    const expTestbed = point(36.5, -122.0);
    const coreDais = point(30.5, -100.0);
    const recMonument = point(25.6, -101.2);
    return (
      <g aria-label="The Living Archive research sector layout">
        <path d={mapPath(map, [[34.0, -68.0], [34.0, -74.5]])} fill="none" stroke="#40504b" strokeWidth={3.6 * scale} strokeLinecap="round" />
        <rect {...areaA} fill={la.securityRestored ? '#2a4a55' : '#25363e'} stroke={la.securityRestored ? '#6ee7ef' : '#7f9195'} strokeWidth={0.22 * scale} />
        <rect {...linkAB} fill="#283d46" stroke={la.securityRestored ? '#6ee7ef' : '#7f9195'} strokeWidth={0.2 * scale} />
        <rect {...areaB} fill={la.storagePowered ? '#294c57' : '#24353e'} stroke={la.storagePowered ? '#6ee7ef' : '#7f9195'} strokeWidth={0.22 * scale} />
        <rect {...areaC} fill={la.memoryRestored ? '#284f5c' : '#23343d'} stroke={la.memoryRestored ? '#7ef7ff' : '#7f9195'} strokeWidth={0.22 * scale} />
        <circle cx={memDais.x} cy={memDais.y} r={5.4 * scale} fill={la.memoryRestored ? '#1a5a68' : '#1d2d35'} stroke={la.memoryRestored ? '#84f7ff' : la.memoryScanned ? '#38bdf8' : '#738890'} strokeWidth={0.24 * scale} />
        <rect {...areaD} fill={la.experimentRestored ? '#284f5c' : '#23343d'} stroke={la.experimentRestored ? '#7ef7ff' : '#7f9195'} strokeWidth={0.22 * scale} />
        <circle cx={expTestbed.x} cy={expTestbed.y} r={2.2 * scale} fill={la.experimentRestored ? '#2ce2f0' : la.experimentScanned ? '#235e6c' : '#263943'} stroke={la.experimentRestored ? '#aefbff' : '#eab354'} strokeWidth={0.22 * scale} />
        <rect {...areaE} fill={la.corePowered ? '#295462' : '#23353e'} stroke={la.corePowered ? '#84f7ff' : '#7f9195'} strokeWidth={0.24 * scale} />
        <circle cx={coreDais.x} cy={coreDais.y} r={4.4 * scale} fill={la.corePowered ? '#1a5e6d' : '#1b2b33'} stroke={la.corePowered ? '#8ef9ff' : '#738890'} strokeWidth={0.26 * scale} />
        <circle cx={recMonument.x} cy={recMonument.y} r={1.2 * scale} fill={la.recordingReconstructed ? '#46e6f5' : '#223a44'} stroke="#84f7ff" strokeWidth={0.18 * scale} />
        {la.recordingReconstructed && (
          <path d={mapPath(map, [[30.5, -100.0], [18.0, -78.0]])} fill="none" stroke="#7ef7ff" strokeWidth={0.34 * scale} strokeDasharray={`${0.6 * scale} ${0.35 * scale}`} />
        )}
        <text x={point(28.5, -76.0).x} y={point(28.5, -76.0).y} className="map-feature-label">ENTRANCE</text>
        <text x={point(50.0, -98.5).x} y={point(50.0, -98.5).y} className="map-feature-label">DATA VAULT</text>
        <text x={point(58.5, -123.5).x} y={point(58.5, -123.5).y} className="map-feature-label">MEMORY CHAMBER</text>
        <text x={point(26.5, -131.0).x} y={point(26.5, -131.0).y} className="map-feature-label">EXPERIMENTAL RECORDS</text>
        <text x={point(23.5, -107.2).x} y={point(23.5, -107.2).y} className="map-feature-label">ARCHIVE CORE</text>
      </g>
    );
  }

  if (map.level === 'level7') {
    const fr = map.fracturedReality;
    const areaA = mapRect(map, 37.0, -145.0, 18.0, 22.0);
    const hallWest = mapRect(map, 51.0, -151.0, 10.0, 30.0);
    const hallPier = mapRect(map, 65.0, -150.0, 6.0, 12.0);
    const hallEast = mapRect(map, 79.0, -151.0, 10.0, 30.0);
    const hallSpan1 = mapRect(map, 59.0, -150.0, 6.2, 5.2);
    const hallSpan2 = mapRect(map, 71.0, -150.0, 6.2, 5.2);
    const areaC = mapRect(map, 76.0, -180.0, 32.0, 28.0);
    const bridgeSpan = mapRect(map, 55.0, -180.0, 10.0, 6.0);
    const areaD = mapRect(map, 36.0, -186.0, 28.0, 36.0);
    const areaE = mapRect(map, 34.0, -216.0, 24.0, 24.0);
    const l8Vestibule = mapRect(map, 34.0, -233.0, 9.0, 10.0);
    const skywalkDeck = mapRect(map, 18.2, -169.0, 3.2, 80.0);
    const obsDais = point(76.0, -180.0);
    const coreDais = point(36.0, -186.0);
    const ctrlDais = point(34.0, -216.0);
    return (
      <g aria-label="Fractured Reality temporal chamber layout">
        <path d={mapPath(map, [[37.0, -131.0], [37.0, -134.5]])} fill="none" stroke="#40504b" strokeWidth={3.6 * scale} strokeLinecap="round" />
        <rect {...areaA} fill={fr.entranceRestored ? '#2a4a55' : '#25363e'} stroke={fr.entranceRestored ? '#6ee7ef' : '#7f9195'} strokeWidth={0.22 * scale} />
        <rect {...hallWest} fill={fr.hallRestored ? '#294c57' : '#24353e'} stroke={fr.hallRestored ? '#6ee7ef' : '#7f9195'} strokeWidth={0.22 * scale} />
        <rect {...hallPier} fill={fr.hallRestored ? '#2b5563' : '#2b3b42'} stroke="#7f9195" strokeWidth={0.2 * scale} />
        <rect {...hallEast} fill={fr.hallRestored ? '#294c57' : '#24353e'} stroke={fr.hallRestored ? '#6ee7ef' : '#7f9195'} strokeWidth={0.22 * scale} />
        <rect {...hallSpan1} fill={fr.hallRestored ? '#255d69' : 'none'} stroke={fr.hallRestored ? '#7ef7ff' : '#f0aa53'} strokeWidth={0.2 * scale} strokeDasharray={fr.hallRestored ? undefined : `${0.4 * scale} ${0.3 * scale}`} />
        <rect {...hallSpan2} fill={fr.hallRestored ? '#255d69' : 'none'} stroke={fr.hallRestored ? '#7ef7ff' : '#f0aa53'} strokeWidth={0.2 * scale} strokeDasharray={fr.hallRestored ? undefined : `${0.4 * scale} ${0.3 * scale}`} />
        <rect {...areaC} fill={fr.observatoryRestored ? '#284f5c' : '#23343d'} stroke={fr.observatoryRestored ? '#7ef7ff' : '#7f9195'} strokeWidth={0.22 * scale} />
        <circle cx={obsDais.x} cy={obsDais.y} r={5.0 * scale} fill={fr.observatoryRestored ? '#1a5a68' : '#1d2d35'} stroke={fr.observatoryRestored ? '#84f7ff' : '#738890'} strokeWidth={0.24 * scale} />
        <rect {...bridgeSpan} fill={fr.bridgeRestored ? '#255d69' : 'none'} stroke={fr.bridgeRestored ? '#7ef7ff' : '#f0aa53'} strokeWidth={0.22 * scale} strokeDasharray={fr.bridgeRestored ? undefined : `${0.45 * scale} ${0.3 * scale}`} />
        <rect {...areaD} fill={fr.coreRestored ? '#284f5c' : '#23343d'} stroke={fr.coreRestored ? '#7ef7ff' : '#7f9195'} strokeWidth={0.22 * scale} />
        <circle cx={coreDais.x} cy={coreDais.y} r={5.4 * scale} fill={fr.coreRestored ? '#1a5e6d' : '#213038'} stroke={fr.coreRestored ? '#8ef9ff' : '#f59e0b'} strokeWidth={0.26 * scale} />
        <rect {...areaE} fill={fr.stabilized ? '#295462' : '#23353e'} stroke={fr.stabilized ? '#84f7ff' : '#7f9195'} strokeWidth={0.24 * scale} />
        <circle cx={ctrlDais.x} cy={ctrlDais.y} r={4.1 * scale} fill={fr.stabilized ? '#1d6975' : '#20323a'} stroke={fr.stabilized ? '#8ef9ff' : '#738890'} strokeWidth={0.24 * scale} />
        <rect {...l8Vestibule} fill={fr.stabilized ? '#2a4d58' : '#1e2c34'} stroke={fr.stabilized ? '#7ef7ff' : '#64767d'} strokeWidth={0.2 * scale} />
        <rect {...skywalkDeck} fill="#2c4149" stroke={fr.stabilized ? '#7ef7ff' : '#6b7e86'} strokeWidth={0.2 * scale} />
        <path d={mapPath(map, [[22.0, -209.0], [18.2, -209.0], [18.2, -131.0]])} fill="none" stroke={fr.stabilized ? '#7ef7ff' : '#64767d'} strokeWidth={0.32 * scale} strokeDasharray={`${0.55 * scale} ${0.35 * scale}`} />
        <text x={point(29.0, -136.5).x} y={point(29.0, -136.5).y} className="map-feature-label">ENTRANCE</text>
        <text x={point(57.5, -163.5).x} y={point(57.5, -163.5).y} className="map-feature-label">SUSPENDED HALL</text>
        <text x={point(65.0, -191.5).x} y={point(65.0, -191.5).y} className="map-feature-label">OBSERVATORY</text>
        <text x={point(25.0, -201.5).x} y={point(25.0, -201.5).y} className="map-feature-label">FRACTURE CORE</text>
        <text x={point(24.5, -225.5).x} y={point(24.5, -225.5).y} className="map-feature-label">STABILIZATION</text>
      </g>
    );
  }

  if (map.level === 'level8') {
    const bw = map.beyondWalls;
    const entryRamp = mapRect(map, 34.0, -242.0, 9.0, 8.2);
    const areaA = mapRect(map, 34.0, -258.0, 32.0, 24.0);
    const areaB = mapRect(map, 14.0, -292.0, 80.0, 44.0);
    const courtyardDais = point(14.0, -292.0);
    const westPav = mapRect(map, -14.0, -294.0, 10.5, 9.5);
    const eastAtrium = mapRect(map, 38.5, -286.5, 10.5, 10.5);
    const areaCWest = mapRect(map, -10.0, -335.0, 48.0, 42.0);
    const areaCChasm = mapRect(map, 20.0, -335.0, 12.0, 42.0);
    const areaCEast = mapRect(map, 39.0, -335.0, 26.0, 42.0);
    const chasmBridge = mapRect(map, 20.0, -334.0, 12.6, 6.4);
    const areaD = mapRect(map, 75.0, -337.0, 46.0, 50.0);
    const coolingTower1 = point(89.5, -322.0);
    const coolingTower2 = point(89.5, -350.0);
    const substation = point(72.0, -336.0);
    const tetherCradle = point(70.0, -356.0);
    const terrace1 = mapRect(map, 70.0, -370.0, 16.0, 8.0);
    const terrace2 = mapRect(map, 69.0, -383.5, 30.0, 9.0);
    const terrace3 = mapRect(map, 69.0, -399.5, 34.0, 13.0);
    const l9Vestibule = mapRect(map, 68.0, -410.0, 10.0, 8.0);
    const obsDish = point(79.0, -400.0);
    const obsTerm = point(68.0, -399.0);
    const returnSkybridge = mapRect(map, 49.0, -377.0, 6.0, 38.0);
    return (
      <g aria-label="Beyond the Walls outdoor campus layout">
        <path d={mapPath(map, [[34.0, -237.0], [34.0, -246.0]])} fill="none" stroke="#40504b" strokeWidth={3.6 * scale} strokeLinecap="round" />
        <rect {...entryRamp} fill="#30434a" stroke="#7c8b8d" strokeWidth={0.2 * scale} />
        <rect {...areaA} fill={bw.gateRestored ? '#2a4a55' : '#25363e'} stroke={bw.gateRestored ? '#6ee7ef' : '#7f9195'} strokeWidth={0.22 * scale} />
        <rect {...areaB} fill={bw.courtyardRestored ? '#2b4743' : '#263a35'} stroke={bw.courtyardRestored ? '#6ee7ef' : '#6f877b'} strokeWidth={0.22 * scale} />
        <rect {...westPav} fill="#2d413e" stroke="#859691" strokeWidth={0.18 * scale} />
        <rect {...eastAtrium} fill="#2d413e" stroke="#859691" strokeWidth={0.18 * scale} />
        <circle cx={courtyardDais.x} cy={courtyardDais.y} r={4.2 * scale} fill={bw.courtyardRestored ? '#1d6975' : bw.courtyardDebrisCleared ? '#2b4f58' : '#3a4240'} stroke={bw.courtyardRestored ? '#84f7ff' : '#eab354'} strokeWidth={0.24 * scale} />
        <rect {...areaCWest} fill={bw.transitRestored ? '#2a4954' : '#24343d'} stroke={bw.transitRestored ? '#6ee7ef' : '#7f9195'} strokeWidth={0.22 * scale} />
        <rect {...areaCChasm} fill="#111a20" stroke="#445760" strokeWidth={0.18 * scale} />
        <rect {...areaCEast} fill={bw.transitRestored ? '#2a4954' : '#24343d'} stroke={bw.transitRestored ? '#6ee7ef' : '#7f9195'} strokeWidth={0.22 * scale} />
        <path d={mapPath(map, [[-32.0, -334.0], [10.0, -334.0]])} stroke="#7c8e94" strokeWidth={1.6 * scale} opacity="0.5" />
        <path d={mapPath(map, [[29.0, -334.0], [50.0, -334.0]])} stroke="#7c8e94" strokeWidth={1.6 * scale} opacity="0.5" />
        <rect {...chasmBridge} fill={bw.transitRestored ? '#255d69' : 'none'} stroke={bw.transitRestored ? '#7ef7ff' : bw.transitScanned ? '#38bdf8' : '#f0aa53'} strokeWidth={0.22 * scale} strokeDasharray={bw.transitRestored ? undefined : `${0.45 * scale} ${0.3 * scale}`} />
        <rect {...areaD} fill={bw.powerRestored ? '#284f5c' : '#243640'} stroke={bw.powerRestored ? '#7ef7ff' : '#7f9195'} strokeWidth={0.22 * scale} />
        <circle cx={coolingTower1.x} cy={coolingTower1.y} r={4.8 * scale} fill={bw.powerRestored ? '#1f5b69' : '#35454a'} stroke={bw.powerRestored ? '#84f7ff' : '#9aa7a5'} strokeWidth={0.24 * scale} />
        <circle cx={coolingTower2.x} cy={coolingTower2.y} r={4.8 * scale} fill={bw.powerRestored ? '#1f5b69' : '#35454a'} stroke={bw.powerRestored ? '#84f7ff' : '#9aa7a5'} strokeWidth={0.24 * scale} />
        <circle cx={substation.x} cy={substation.y} r={2.2 * scale} fill={bw.powerRestored ? '#32dbe8' : bw.powerShuntPlaced ? '#225e6b' : '#23343d'} stroke={bw.powerRestored ? '#aefbff' : '#eab354'} strokeWidth={0.22 * scale} />
        <circle cx={tetherCradle.x} cy={tetherCradle.y} r={1.6 * scale} fill={bw.tetherUnlocked ? '#46e6f5' : bw.powerRestored ? '#eab354' : '#253942'} stroke="#84f7ff" strokeWidth={0.2 * scale} />
        <rect {...terrace1} fill={bw.tetherUnlocked ? '#294c57' : '#22333b'} stroke={bw.tetherUnlocked ? '#6ee7ef' : '#73858a'} strokeWidth={0.2 * scale} />
        <rect {...terrace2} fill={bw.tetherUnlocked ? '#294f5c' : '#22333b'} stroke={bw.tetherUnlocked ? '#6ee7ef' : '#73858a'} strokeWidth={0.2 * scale} />
        <rect {...terrace3} fill={bw.observationActivated ? '#2b5866' : '#23353e'} stroke={bw.observationActivated ? '#8ef9ff' : '#7f9195'} strokeWidth={0.24 * scale} />
        <rect {...l9Vestibule} fill={bw.observationActivated ? '#2a4d58' : '#1e2c34'} stroke={bw.observationActivated ? '#7ef7ff' : '#64767d'} strokeWidth={0.2 * scale} />
        <path d={mapPath(map, [[70.0, -356.0], [70.0, -366.6], [70.0, -380.2], [68.0, -394.2]])} fill="none" stroke={bw.tetherUnlocked ? '#67e8f9' : '#64767d'} strokeWidth={0.34 * scale} strokeDasharray={`${0.55 * scale} ${0.35 * scale}`} />
        <circle cx={obsDish.x} cy={obsDish.y} r={2.6 * scale} fill={bw.observationActivated ? '#1f6473' : '#32444a'} stroke={bw.observationActivated ? '#8ef9ff' : '#8da0a4'} strokeWidth={0.22 * scale} />
        <circle cx={obsTerm.x} cy={obsTerm.y} r={1.4 * scale} fill={bw.observationActivated ? '#46e6f5' : '#223a44'} stroke="#84f7ff" strokeWidth={0.2 * scale} />
        <rect {...returnSkybridge} fill="#2d444d" stroke={bw.observationActivated ? '#7ef7ff' : '#6b7e86'} strokeWidth={0.2 * scale} />
        <text x={point(22.0, -249.0).x} y={point(22.0, -249.0).y} className="map-feature-label">OUTER GATE</text>
        <text x={point(-4.0, -274.0).x} y={point(-4.0, -274.0).y} className="map-feature-label">OVERGROWN COURTYARD</text>
        <text x={point(-25.0, -319.0).x} y={point(-25.0, -319.0).y} className="map-feature-label">TRANSIT NETWORK</text>
        <text x={point(58.0, -316.0).x} y={point(58.0, -316.0).y} className="map-feature-label">EXTERIOR POWER</text>
        <text x={point(55.5, -404.0).x} y={point(55.5, -404.0).y} className="map-feature-label">OBSERVATION</text>
        <text x={point(41.0, -369.0).x} y={point(41.0, -369.0).y} className="map-feature-label">SKYBRIDGE</text>
      </g>
    );
  }

  const plaza = point(0, -52);
  const chamber = point(0, -104);
  const bridgeLeft = mapPath(map, [[-4.55, -57.5], [-4.55, -90.5]]);
  const bridgeRight = mapPath(map, [[4.55, -57.5], [4.55, -90.5]]);
  const bridgeDeck = mapRect(map, 0, -74, 9.1, 33);
  return (
    <g aria-label="Origin viaduct and central archive">
      <path d={mapPath(map, [[-17.5, -24.5], [-8.7, -37], [0, -49]])} fill="none" stroke="#40504b" strokeWidth={3.2 * scale} strokeLinecap="round" />
      <circle cx={plaza.x} cy={plaza.y} r={14 * scale} fill="#38494d" stroke="#82918f" strokeWidth={0.2 * scale} />
      <rect {...bridgeDeck} fill="#45575c" stroke="#a4b2b0" strokeWidth={0.22 * scale} />
      <path d={bridgeLeft} stroke="#c1c9c4" strokeWidth={0.23 * scale} />
      <path d={bridgeRight} stroke="#c1c9c4" strokeWidth={0.23 * scale} />
      <path d={mapPath(map, [[0, -57.5], [0, -90.5]])} stroke="#657a7e" strokeWidth={5.8 * scale} />
      <circle cx={chamber.x} cy={chamber.y} r={15.2 * scale} fill="#263943" stroke="#7798a0" strokeWidth={0.28 * scale} />
      <circle cx={chamber.x} cy={chamber.y} r={4.2 * scale} fill="#3c6874" stroke="#a1edf0" strokeWidth={0.26 * scale} />
      <text x={chamber.x + 4 * scale} y={chamber.y - 7 * scale} className="map-feature-label">CENTRAL ARCHIVE</text>
    </g>
  );
}

export function WorldMapOverlay({ map, onClose }: WorldMapOverlayProps) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const drag = useRef<{ id: number; x: number; y: number; startX: number; startY: number } | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinchDistance = useRef<number | null>(null);

  const changeZoom = (next: number) => setZoom(Math.max(0.85, Math.min(3, next)));
  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.current.size === 1) {
      drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, startX: pan.x, startY: pan.y };
    } else if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinchDistance.current = Math.hypot(a.x - b.x, a.y - b.y);
      drag.current = null;
    }
  };
  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(event.pointerId)) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const nextDistance = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchDistance.current && pinchDistance.current > 0) {
        const ratio = nextDistance / pinchDistance.current;
        setZoom((current) => Math.max(0.85, Math.min(3, current * ratio)));
      }
      pinchDistance.current = nextDistance;
      return;
    }
    if (!drag.current || drag.current.id !== event.pointerId) return;
    const rect = event.currentTarget.getBoundingClientRect();
    setPan({
      x: drag.current.startX + ((event.clientX - drag.current.x) / rect.width) * VIEW_WIDTH,
      y: drag.current.startY + ((event.clientY - drag.current.y) / rect.height) * VIEW_HEIGHT,
    });
  };
  const onPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    pointers.current.delete(event.pointerId);
    if (pointers.current.size < 2) pinchDistance.current = null;
    if (drag.current?.id === event.pointerId) drag.current = null;
  };

  const objectivePoint = map.objective
    ? mapPoint(
        map,
        Math.max(map.minX, Math.min(map.maxX, map.objective.x)),
        Math.max(map.minZ, Math.min(map.maxZ, map.objective.z))
      )
    : null;
  const playerPoint = mapPoint(map, map.player.x, map.player.z);
  const offMapVector = map.objective && objectivePoint
    ? {
        x: mapPoint(map, map.objective.x, map.objective.z).x - objectivePoint.x,
        y: mapPoint(map, map.objective.x, map.objective.z).y - objectivePoint.y,
      }
    : null;
  const edgeArrowAngle = offMapVector
    ? (Math.atan2(offMapVector.x, -offMapVector.y) * 180) / Math.PI
    : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#030a11]/92 p-2 backdrop-blur-md sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Aerial region map"
      style={{
        paddingTop: 'max(0.5rem, env(safe-area-inset-top))',
        paddingRight: 'max(0.5rem, env(safe-area-inset-right))',
        paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))',
        paddingLeft: 'max(0.5rem, env(safe-area-inset-left))',
      }}
    >
      <div className="flex h-full max-h-[950px] w-full max-w-[1500px] flex-col overflow-hidden rounded-xl border border-cyan-300/25 bg-[#08121c]/95 shadow-[0_0_70px_rgba(8,145,178,0.12)]">
        <header className="flex min-h-14 shrink-0 items-center justify-between gap-3 border-b border-cyan-300/15 px-3 py-2.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-cyan-300/30 bg-cyan-400/10 text-cyan-200">
              <MapIcon className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display truncate text-xs font-bold tracking-[0.16em] text-cyan-100 sm:text-base">AERIAL MAP</h1>
              <p className="truncate text-[10px] tracking-wide text-slate-400">{map.regionName}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className={`rounded border px-2 py-1 text-[9px] font-semibold tracking-wider sm:px-3 sm:text-[10px] ${
              map.timeline === 'past'
                ? 'border-amber-300/25 bg-amber-300/5 text-amber-200'
                : 'border-cyan-300/20 bg-cyan-300/5 text-cyan-200'
            }`}>
              {map.timeline.toUpperCase()}
            </span>
            <button type="button" onClick={onClose} aria-label="Close map" className="flex h-11 w-11 items-center justify-center rounded-lg border border-white/15 text-slate-200 hover:border-cyan-300/50 hover:text-cyan-100">
              <X className="h-5 w-5" />
            </button>
          </div>
        </header>

        <main className="aerial-map-main flex min-h-0 flex-1 flex-col lg:flex-row">
          <section className="aerial-map-viewport relative min-h-[220px] min-w-0 flex-1 overflow-hidden bg-[#101c22]">
            <div
              className="absolute inset-0 touch-none cursor-grab active:cursor-grabbing"
              onWheel={(event) => {
                event.preventDefault();
                changeZoom(zoom * (event.deltaY < 0 ? 1.12 : 0.9));
              }}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              onDoubleClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }}
            >
              <svg
                viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
                className="h-full w-full"
                aria-label={`${map.regionName} top-down map`}
                preserveAspectRatio="xMidYMid meet"
              >
                <defs>
                  <pattern id="aerial-map-grid" width="48" height="48" patternUnits="userSpaceOnUse">
                    <path d="M48 0H0V48" fill="none" stroke="#557079" strokeWidth="0.8" opacity="0.16" />
                  </pattern>
                  <radialGradient id="aerial-map-light">
                    <stop offset="0%" stopColor="#285360" stopOpacity="0.28" />
                    <stop offset="100%" stopColor="#101c22" stopOpacity="0" />
                  </radialGradient>
                </defs>
                <rect width={VIEW_WIDTH} height={VIEW_HEIGHT} fill="#101c22" />
                <rect width={VIEW_WIDTH} height={VIEW_HEIGHT} fill="url(#aerial-map-grid)" />
                <rect width={VIEW_WIDTH} height={VIEW_HEIGHT} fill="url(#aerial-map-light)" />
                <g transform={`translate(${pan.x} ${pan.y}) translate(${VIEW_WIDTH / 2} ${VIEW_HEIGHT / 2}) scale(${zoom}) translate(${-VIEW_WIDTH / 2} ${-VIEW_HEIGHT / 2})`}>
                  <AerialFeatures map={map} />
                  {map.objective && objectivePoint && (
                    <>
                      <path
                        d={`M${playerPoint.x},${playerPoint.y} L${objectivePoint.x},${objectivePoint.y}`}
                        fill="none"
                        stroke="#67e8f9"
                        strokeWidth="1.8"
                        strokeDasharray="5 6"
                        opacity="0.7"
                        vectorEffect="non-scaling-stroke"
                      />
                      <circle cx={objectivePoint.x} cy={objectivePoint.y} r="23" fill="none" stroke="#67e8f9" strokeWidth="1.5" opacity="0.75">
                        <animate attributeName="r" values="17;25;17" dur="2.6s" repeatCount="indefinite" />
                      </circle>
                      <circle cx={objectivePoint.x} cy={objectivePoint.y} r="11" fill="#67e8f9" stroke="#f0fdff" strokeWidth="2" />
                      {map.objective.edge && offMapVector && (
                        <path
                          d="M0 -9 L7 8 L0 4 L-7 8 Z"
                          transform={`translate(${objectivePoint.x} ${objectivePoint.y}) rotate(${edgeArrowAngle})`}
                          fill="#f8fafc"
                          stroke="#164e63"
                          strokeWidth="1"
                        />
                      )}
                      <text x={objectivePoint.x + 17} y={objectivePoint.y - 15} className="map-objective-label">
                        {map.objective.name}
                      </text>
                    </>
                  )}
                  <g transform={`translate(${playerPoint.x} ${playerPoint.y}) rotate(${180 - (map.player.yaw * 180) / Math.PI})`} className="transition-transform duration-200 ease-out">
                    <circle r="18" fill="rgba(34,211,238,.18)" stroke="#67e8f9" strokeWidth="1.5" />
                    <path d="M0 -12 L8 9 L0 5 L-8 9 Z" fill="#e0fbff" stroke="#0891b2" strokeWidth="1.5" />
                  </g>
                  <text x={playerPoint.x + 15} y={playerPoint.y + 21} className="map-player-label">R-07</text>
                </g>
              </svg>
            </div>
            <div className="pointer-events-none absolute left-3 top-3 rounded bg-[#07111a]/75 px-2.5 py-1.5 text-[9px] tracking-wide text-slate-400 sm:left-5 sm:top-5 sm:text-[10px]">
              BUILT GEOMETRY · NOT TO SCALE FOR WALKING DISTANCE
            </div>
          </section>

          <aside className="aerial-map-sidebar flex shrink-0 flex-col justify-between gap-3 border-t border-cyan-300/15 bg-[#0a1621] p-3 sm:p-4 lg:w-[300px] lg:border-l lg:border-t-0">
            <div className="min-w-0">
              <p className="text-[9px] font-semibold tracking-[0.18em] text-cyan-300">ACTIVE DESTINATION</p>
              {map.objective ? (
                <>
                  <h2 className="mt-1 truncate text-sm font-semibold text-slate-100">{map.objective.name}</h2>
                  <div className="mt-2 flex justify-end">
                    <p className="shrink-0 font-mono-tabular text-lg font-bold text-cyan-100">
                      {map.navigation.arrived ? 'ARRIVED' : `${formatDistance(map.navigation.distance)} m`}
                    </p>
                  </div>
                </>
              ) : (
                <p className="mt-2 text-sm leading-snug text-slate-200">
                  {map.inactiveObjective
                    ? `Switch to the ${map.inactiveObjective.timeline} timeline to reveal your next destination.`
                    : 'No destination is currently assigned.'}
                </p>
              )}
              {map.objective?.edge && (
                <p className="aerial-map-edge-warning mt-1 text-[10px] text-slate-400">
                  Destination is beyond this region; follow the edge indicator.
                </p>
              )}
            </div>

            <div className="aerial-map-controls flex items-center justify-between gap-2 border-t border-white/8 pt-3 lg:flex-wrap">
              <div className="flex items-center gap-1.5">
                <button type="button" onClick={() => changeZoom(zoom / 1.2)} aria-label="Zoom out" className="map-control h-11 w-11">
                  <Minus className="h-4 w-4" />
                </button>
                <span className="min-w-11 text-center font-mono-tabular text-[10px] text-slate-300">{Math.round(zoom * 100)}%</span>
                <button type="button" onClick={() => changeZoom(zoom * 1.2)} aria-label="Zoom in" className="map-control h-11 w-11">
                  <Plus className="h-4 w-4" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }}
                className="map-control h-11 gap-2 px-3 text-xs"
              >
                <LocateFixed className="h-4 w-4" /> Recenter
              </button>
            </div>
            <p className="hidden text-[10px] leading-relaxed text-slate-500 lg:block">
              Drag to pan · Wheel or pinch to zoom. Distance is horizontal world distance, not route length.
            </p>
          </aside>
        </main>
      </div>
    </div>
  );
}
