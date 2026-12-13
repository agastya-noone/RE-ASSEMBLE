import * as THREE from 'three';
import type { AssetManager } from './assets/AssetManager';
import {
  buildOriginGateAndMegastructure,
  buildRuinsAndBuildings,
  buildStartPadAndGantry,
  buildVegetationAndRocks,
  type AnimatedRingEntry,
} from './landmarks/EnvironmentBuilder';
import { buildBeyondWallsArchitecture } from './landmarks/BeyondWallsBuilder';
import { buildForgottenSectorArchitecture } from './landmarks/ForgottenSectorBuilder';
import { buildFracturedRealityArchitecture } from './landmarks/FracturedRealityBuilder';
import { buildLivingArchiveArchitecture } from './landmarks/LivingArchiveBuilder';
import { buildPowerSurgeArchitecture } from './landmarks/PowerSurgeBuilder';
import { buildPowerStationLandmark } from './landmarks/PowerStationBuilder';
import { buildRailwayLandmark } from './landmarks/RailwayBuilder';
import { type PulsingMeshEntry, seededRandom } from './landmarks/shared';
import type { WorldMaterials } from './materials';
import { CollisionWorld, groundHeightAt } from './physics';
import type { InteractableTarget, TimeState } from './types';

export interface BuiltWorld {
  group: THREE.Group;
  interactables: InteractableTarget[];
  setTimeState: (timeState: TimeState) => void;
  update: (elapsed: number, dt: number) => void;
  dispose: () => void;
}

export function buildAbandonedWorld(
  mats: WorldMaterials,
  collisions: CollisionWorld,
  assetManager?: AssetManager
): BuiltWorld {
  const worldGroup = new THREE.Group();
  worldGroup.name = 'AbandonedWorld';

  const geometries: THREE.BufferGeometry[] = [];
  const localMaterials: THREE.Material[] = [];
  const interactables: InteractableTarget[] = [];
  const animatedRings: AnimatedRingEntry[] = [];
  const pulsingMeshes: PulsingMeshEntry[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };

  // =========================================================================
  // 1. CONTINUOUS TERRAIN & CANYON ABYSS FLOOR
  // =========================================================================
  const terrainSize = 150;
  const terrainSegs = 112;
  const terrainGeo = trackGeo(new THREE.PlaneGeometry(terrainSize, terrainSize, terrainSegs, terrainSegs));
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);
  const cMoss = new THREE.Color(0x6c7c62);
  const cDust = new THREE.Color(0x7a7e73);
  const cCorridor = new THREE.Color(0x70746e);
  const cRust = new THREE.Color(0x7d6556);
  const cSlate = new THREE.Color(0x4b555d);
  const tmpColor = new THREE.Color();

  const distToSeg = (px: number, pz: number, ax: number, az: number, bx: number, bz: number) => {
    const dx = bx - ax;
    const dz = bz - az;
    const lenSq = dx * dx + dz * dz || 1;
    const t = THREE.MathUtils.clamp(((px - ax) * dx + (pz - az) * dz) / lenSq, 0, 1);
    return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
  };

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i) - 10;
    posAttr.setZ(i, z);
    const y = groundHeightAt(x, z);
    posAttr.setY(i, y);

    tmpColor.copy(cMoss);
    const railProximity = Math.max(0, 1 - Math.abs(z + 2) / 5.2);
    const powerProximity = Math.max(0, 1 - Math.hypot(x + 24, z + 18) / 16);
    const pathAwakening = Math.max(0, 1 - distToSeg(x, z, 0, 11.4, 2.8, 1.0) / 3.4);
    const pathSubstation = Math.max(0, 1 - distToSeg(x, z, -14.6, -2.0, -15.6, -15.0) / 3.6);
    const pathDescent = Math.max(0, 1 - distToSeg(x, z, -17.8, -24.8, -24.0, -27.5) / 3.8);
    const pathAscentExit = Math.max(0, 1 - distToSeg(x, z, -17.5, -40.5, -6.6, -41.4) / 4.2);
    const pathOrigin = Math.max(0, 1 - distToSeg(x, z, -17.5, -24.5, 0, -49.0) / 4.2);
    const pathApproach = Math.max(0, 1 - distToSeg(x, z, 0, -39.0, 0, -52.0) / 5.4);
    const pathPowerSurge = Math.max(0, 1 - distToSeg(x, z, -17.0, -40.5, 14.0, -43.5) / 4.2);
    const corridorProximity = Math.max(
      pathAwakening,
      pathSubstation,
      pathDescent,
      pathAscentExit,
      pathOrigin,
      pathApproach,
      pathPowerSurge
    );
    const cliffFactor = y < -0.5 ? THREE.MathUtils.clamp((-y - 0.5) / 4, 0, 1) : 0;

    if (corridorProximity > 0.08) tmpColor.lerp(cCorridor, corridorProximity * 0.72);
    if (railProximity > 0.1) tmpColor.lerp(cRust, railProximity * 0.65);
    if (powerProximity > 0.1) tmpColor.lerp(cDust, powerProximity * 0.65);
    if (cliffFactor > 0.05) tmpColor.lerp(cSlate, cliffFactor * 0.9);

    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }

  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = mats.terrainGround.clone();
  terrainMat.vertexColors = true;
  localMaterials.push(terrainMat);

  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  worldGroup.add(terrainMesh);

  const abyssGeo = trackGeo(new THREE.PlaneGeometry(760, 860, 24, 24));
  abyssGeo.rotateX(-Math.PI / 2);
  const abyssMesh = new THREE.Mesh(abyssGeo, mats.concreteDark);
  abyssMesh.position.set(16, -18.2, -210);
  worldGroup.add(abyssMesh);

  // =========================================================================
  // 2. ASSEMBLE ALL UPGRADED LANDMARKS
  // =========================================================================
  worldGroup.add(
    buildStartPadAndGantry(
      mats,
      collisions,
      trackGeo,
      localMaterials,
      pulsingMeshes,
      interactables,
      assetManager
    )
  );
  worldGroup.add(
    buildRailwayLandmark(
      mats,
      collisions,
      trackGeo,
      localMaterials,
      pulsingMeshes,
      interactables,
      assetManager
    )
  );
  worldGroup.add(
    buildPowerStationLandmark(
      mats,
      collisions,
      trackGeo,
      localMaterials,
      pulsingMeshes,
      interactables,
      assetManager
    )
  );
  worldGroup.add(
    buildForgottenSectorArchitecture(
      mats,
      collisions,
      trackGeo,
      localMaterials,
      pulsingMeshes
    )
  );
  worldGroup.add(
    buildPowerSurgeArchitecture(
      mats,
      collisions,
      trackGeo,
      localMaterials,
      pulsingMeshes
    )
  );
  worldGroup.add(
    buildLivingArchiveArchitecture(
      mats,
      collisions,
      trackGeo,
      localMaterials,
      pulsingMeshes
    )
  );
  worldGroup.add(
    buildFracturedRealityArchitecture(
      mats,
      collisions,
      trackGeo,
      localMaterials,
      pulsingMeshes
    )
  );
  worldGroup.add(
    buildBeyondWallsArchitecture(
      mats,
      collisions,
      trackGeo,
      localMaterials,
      pulsingMeshes
    )
  );
  worldGroup.add(buildRuinsAndBuildings(mats, collisions, trackGeo, assetManager, localMaterials));
  worldGroup.add(
    buildOriginGateAndMegastructure(
      mats,
      collisions,
      trackGeo,
      localMaterials,
      pulsingMeshes,
      animatedRings,
      interactables,
      assetManager
    )
  );
  worldGroup.add(buildVegetationAndRocks(mats, collisions, trackGeo, localMaterials));

  // =========================================================================
  // 3. ATMOSPHERIC DRIFTING DUST MOTES
  // =========================================================================
  const rand = seededRandom(9912);
  const particleCount = 280;
  const particlePositions = new Float32Array(particleCount * 3);
  for (let i = 0; i < particleCount; i++) {
    particlePositions[i * 3] = (rand() - 0.5) * 100;
    particlePositions[i * 3 + 1] = 0.8 + rand() * 12;
    particlePositions[i * 3 + 2] = -60 + rand() * 96;
  }
  const particleGeo = trackGeo(new THREE.BufferGeometry());
  particleGeo.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
  const particleMat = new THREE.PointsMaterial({
    color: 0xe6f7ff,
    size: 0.13,
    transparent: true,
    opacity: 0.5,
    sizeAttenuation: true,
  });
  localMaterials.push(particleMat);
  const particles = new THREE.Points(particleGeo, particleMat);
  worldGroup.add(particles);

  const setTimeState = (timeState: TimeState) => {
    worldGroup.traverse((object) => {
      const layerState = object.userData.timelineState;
      if (layerState === 'past' || layerState === 'present') {
        object.visible = layerState === timeState;
      }
    });
    for (const collider of [...collisions.boxes, ...collisions.cylinders]) {
      if (collider.timelineState) {
        collider.enabled = collider.timelineState === timeState;
      }
    }
  };
  setTimeState('present');

  return {
    group: worldGroup,
    interactables,
    setTimeState,
    update: (elapsed: number, dt: number) => {
      for (let i = 0; i < animatedRings.length; i++) {
        const r = animatedRings[i];
        r.mesh.rotation.x += r.speedX * dt;
        r.mesh.rotation.y += r.speedY * dt;
        r.mesh.rotation.z += r.speedZ * dt;
      }
      for (let i = 0; i < pulsingMeshes.length; i++) {
        const p = pulsingMeshes[i];
        if (p.flicker) {
          const wave = Math.sin(elapsed * 5.5 + i) * 0.5 + Math.sin(elapsed * 13.0) * 0.35;
          p.mat.emissiveIntensity = Math.max(0.25, p.baseIntensity + wave);
        } else {
          p.mat.emissiveIntensity = p.baseIntensity + Math.sin(elapsed * 2.5 + i) * 0.45;
        }
      }
      particles.position.y = Math.sin(elapsed * 0.45) * 0.35;
      particles.rotation.y = elapsed * 0.008;
    },
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      localMaterials.forEach((m) => m.dispose());
    },
  };
}
