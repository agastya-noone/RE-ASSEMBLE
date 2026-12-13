import * as THREE from 'three';
import type { BoxCollider, CylinderCollider } from './types';

export const PLAYABLE_BOUNDS = {
  minX: -85,
  maxX: 112,
  minZ: -420,
  maxZ: 38,
  abyssY: -9.5,
};

function plateauHeightAt(x: number, z: number): number {
  let h =
    Math.sin(x * 0.065) * Math.cos(z * 0.055) * 0.32 +
    Math.sin(x * 0.14 + 1.2) * Math.sin(z * 0.12) * 0.14;

  // Flatten Awakening Pad area (0, 18)
  const distStart = Math.hypot(x - 0, z - 18);
  if (distStart < 9) {
    const t = THREE.MathUtils.smoothstep(distStart, 4.5, 9);
    h = THREE.MathUtils.lerp(0.0, h, t);
  }

  // Flatten Power Station pad (-24, -18)
  const distPower = Math.hypot(x + 24, z + 18);
  if (distPower < 13) {
    const t = THREE.MathUtils.smoothstep(distPower, 7.5, 13);
    h = THREE.MathUtils.lerp(0.15, h, t);
  }

  // Flatten Gate Plaza (0, -52)
  const distGate = Math.hypot(x - 0, z + 52);
  if (distGate < 14) {
    const t = THREE.MathUtils.smoothstep(distGate, 8, 14);
    h = THREE.MathUtils.lerp(0.2, h, t);
  }

  // Raised railway embankment running along z = -2 (slight gentle slope)
  const distRail = Math.abs(z + 2);
  if (distRail < 3.6 && x > -46 && x < 44) {
    const railBlend = 1 - THREE.MathUtils.smoothstep(distRail, 1.5, 3.6);
    h += railBlend * 0.38;
  }

  return h;
}

/**
 * Computes walkable height inside Level 4 (The Forgotten Sector), or null if outside its footprint.
 */
function forgottenSectorFloorHeight(x: number, z: number): number | null {
  // Entry landing outside Descent Bulkhead (-24..-18, -30.2..-24.8)
  if (x >= -24.0 && x <= -18.0 && z >= -30.2 && z <= -24.8) {
    return 0.15;
  }

  // 1. The Descent sloping concrete ramp (-35..-24, -30.2..-24.8)
  if (x >= -35.0 && x < -24.0 && z >= -30.2 && z <= -24.8) {
    const t = THREE.MathUtils.clamp((-24.0 - x) / 11.0, 0, 1);
    return THREE.MathUtils.lerp(0.15, -3.6, t);
  }

  // 2. Descent Bottom Landing & Maintenance Corridor (-56..-35, -30.5..-24.5)
  if (x >= -56.0 && x < -35.0 && z >= -30.5 && z <= -24.5) {
    return -3.6;
  }

  // 3. The Machine Hall (-76..-56, -39.5..-20.5) with sunken chasm trench (-67.4..-62.4)
  if (x >= -76.0 && x < -56.0 && z >= -39.5 && z <= -20.5) {
    if (x > -67.4 && x < -62.4) {
      return -11.0;
    }
    return -3.6;
  }

  // Machine Hall -> Power Transfer connecting gateway (-73.5..-67.4, -40.5..-39.5)
  if (x >= -73.5 && x <= -67.4 && z >= -40.5 && z < -39.5) {
    return -3.6;
  }

  // 4. Power Transfer Chamber (-74..-51, -50..-39.5)
  if (x >= -74.0 && x <= -51.0 && z >= -50.0 && z <= -39.5) {
    return -3.6;
  }

  // Power Transfer -> Forgotten Terminal passage (-51..-48, -44.2..-37.8)
  if (x > -51.0 && x < -48.0 && z >= -44.2 && z <= -37.8) {
    return -3.6;
  }

  // 5. The Forgotten Terminal Chamber (-48..-28, -45.0..-35.5)
  if (x >= -48.0 && x <= -28.0 && z >= -45.0 && z <= -35.5) {
    return -3.6;
  }

  // Terminal Ascent Ramp emerging near Origin Approach (-28..-17.5, -43.0..-38.0)
  if (x > -28.0 && x <= -17.5 && z >= -43.0 && z <= -38.0) {
    const t = THREE.MathUtils.clamp((x - -28.0) / 10.5, 0, 1);
    const exitY = plateauHeightAt(-17.5, THREE.MathUtils.clamp(z, -43.0, -38.0));
    return THREE.MathUtils.lerp(-3.6, exitY, t);
  }

  return null;
}

/**
 * Computes walkable ground height inside Level 8 (Beyond the Walls), or null if outside its footprint.
 */
export function beyondWallsFloorHeight(x: number, z: number): number | null {
  // Threshold exit ramp descending north from Level 7 Vestibule (z = -238..-246, y = 2.65 -> 1.40)
  if (x >= 29.5 && x <= 38.5 && z >= -246.0 && z < -238.0) {
    const t = THREE.MathUtils.clamp((-238.0 - z) / 8.0, 0, 1);
    return THREE.MathUtils.lerp(2.65, 1.4, t);
  }

  // Area A: The Outer Gate (x = 18.0..50.0, z = -270.0..-246.0)
  if (x >= 18.0 && x <= 50.0 && z >= -270.0 && z < -246.0) {
    return 1.4;
  }

  // Area B: The Overgrown Courtyard (x = -26.0..54.0, z = -314.0..-270.0)
  if (x >= -26.0 && x <= 54.0 && z >= -314.0 && z < -270.0) {
    let h =
      1.4 +
      Math.sin(x * 0.09) * Math.cos(z * 0.085) * 0.16 +
      Math.cos(x * 0.17 + 0.5) * Math.sin(z * 0.14) * 0.08;
    // Keep main walkways & socket plinths crisp and level
    const distCenter = Math.hypot(x - 14.0, z + 292.0);
    if (distCenter < 11.0) {
      h = THREE.MathUtils.lerp(1.4, h, THREE.MathUtils.smoothstep(distCenter, 5.5, 11.0));
    }
    const distGateWalk = Math.abs(x - 34.0);
    if (distGateWalk < 6.0 && z > -286.0) {
      h = THREE.MathUtils.lerp(1.4, h, THREE.MathUtils.smoothstep(distGateWalk, 2.5, 6.0));
    }
    const distNorthExit = Math.hypot(x - 0.0, z + 312.0);
    if (distNorthExit < 9.0) {
      h = THREE.MathUtils.lerp(1.4, h, THREE.MathUtils.smoothstep(distNorthExit, 4.5, 9.0));
    }
    return h;
  }

  // Area C: The Collapsed Transit Network (x = -34.0..52.0, z = -356.0..-314.0)
  // Split by an industrial drainage chasm (x = 14.0..26.0) crossed via Magnetic Viaduct Span
  if (x >= -34.0 && x <= 52.0 && z >= -356.0 && z < -314.0) {
    if (x > 14.0 && x < 26.0) {
      return -11.0;
    }
    return 1.4;
  }

  // Area D: The Exterior Power Station (x = 52.0..98.0, z = -362.0..-312.0)
  if (x > 52.0 && x <= 98.0 && z >= -362.0 && z <= -312.0) {
    return 1.4;
  }

  // Area E: The Observation Platform & Canyon Overlook (x = 46.0..92.0, z = -414.0..-362.0)
  // West Observation Return Skybridge (x = 46.0..52.0, z = -400.0..-356.0)
  if (x >= 46.0 && x <= 52.0 && z >= -400.0 && z <= -356.0) {
    if (z <= -392.0) return 8.0;
    if (z >= -362.0) return 1.4;
    const t = THREE.MathUtils.clamp((z - -392.0) / 30.0, 0, 1);
    return THREE.MathUtils.lerp(8.0, 1.4, t);
  }

  if (x > 52.0 && x <= 92.0 && z >= -414.0 && z < -362.0) {
    // South Calibration Terrace (x = 62.0..78.0, z = -374.0..-366.0)
    if (x >= 62.0 && x <= 78.0 && z >= -374.0 && z <= -366.0) {
      return 2.0;
    }
    // Mid Observation Terrace (x = 54.0..84.0, z = -388.0..-379.0)
    if (x >= 54.0 && x <= 84.0 && z >= -388.0 && z <= -379.0) {
      return 5.0;
    }
    // Upper Observation Deck (x = 52.0..86.0, z = -406.0..-393.0)
    if (x >= 52.0 && x <= 86.0 && z >= -406.0 && z <= -393.0) {
      return 8.0;
    }
    // Level 9 Threshold Vestibule: THE LAST EXPERIMENT (x = 63.0..73.0, z = -414.0..-406.0)
    if (x >= 63.0 && x <= 73.0 && z >= -414.0 && z < -406.0) {
      return 8.0;
    }
    return -11.0;
  }

  return null;
}

/**
 * Distance outside the sunken Forgotten Sector plateau footprint (-50..-24) for smooth trench banks.
 */
function forgottenSectorExcavationMargin(x: number, z: number): number | null {
  // Corridor/Descent excavation trench (-50..-25, -31..-24.6)
  if (x >= -50.5 && x <= -24.5 && z >= -32.8 && z <= -24.2) {
    const dz = Math.max(0, -30.2 - z, z - -24.8);
    if (dz <= 2.4) return dz / 2.4;
  }
  // Forgotten Terminal + Ascent excavation trench (-50..-18, -46.8..-33.8)
  if (x >= -50.5 && x <= -18.0 && z >= -46.8 && z <= -33.8) {
    const dz = Math.max(0, -45.0 - z, z - -35.5);
    if (dz <= 2.0) return dz / 2.0;
  }
  return null;
}

/**
 * Computes walkable height inside Level 5 (Power Surge), or null if outside its footprint.
 */
function powerSurgeFloorHeight(x: number, z: number): number | null {
  // Area A: The Industrial Approach (x = 13.5..51.5, z = -47.5..-39.5)
  if (x >= 13.5 && x <= 51.5 && z >= -47.5 && z <= -39.5) {
    return 0.25;
  }

  // Area B: The Turbine Hall (x = 51.5..72.0, z = -51.0..-35.0)
  if (x > 51.5 && x <= 72.0 && z >= -51.0 && z <= -35.0) {
    return 0.25;
  }

  // Area C: The Electrical Network (x = 72.0..88.0, z = -52.0..-26.0)
  if (x > 72.0 && x <= 88.0 && z >= -52.0 && z <= -26.0) {
    return 0.25;
  }

  // Area D: The Reactor Chamber (x = 55.0..84.0, z = -76.0..-52.0)
  if (x >= 55.0 && x <= 84.0 && z >= -76.0 && z < -52.0) {
    return 0.25;
  }

  // Ramp from Reactor West Exit (x = 55.0, y = 0.25) up to Control Observatory (x = 46.0, y = 2.65)
  if (x >= 46.0 && x < 55.0 && z >= -67.2 && z <= -60.8) {
    const t = THREE.MathUtils.clamp((55.0 - x) / 9.0, 0, 1);
    return THREE.MathUtils.lerp(0.25, 2.65, t);
  }

  // Area E: The Control Observatory (x = 22.0..46.0, z = -74.0..-58.0, y = 2.65)
  if (x >= 22.0 && x < 46.0 && z >= -74.0 && z <= -58.0) {
    return 2.65;
  }

  // Observatory Return Ramp down West (x = 13.5..22.0, z = -66.5..-61.5, y = 2.65 -> 0.25)
  if (x >= 13.5 && x < 22.0 && z >= -66.5 && z <= -61.5) {
    const t = THREE.MathUtils.clamp((22.0 - x) / 8.5, 0, 1);
    return THREE.MathUtils.lerp(2.65, 0.25, t);
  }

  // Observatory Return Plaza Link heading South to Origin Gate Plaza (x = 9.0..14.5, z = -66.5..-49.5)
  if (x >= 9.0 && x <= 14.5 && z >= -66.5 && z <= -49.5) {
    return 0.25;
  }

  return null;
}

/**
 * Computes walkable height inside Level 6 (The Living Archive), or null if outside its footprint.
 */
function livingArchiveFloorHeight(x: number, z: number): number | null {
  // Area A: Archive Entrance (x = 27.0..41.0, z = -90.0..-74.0, y = 2.65)
  if (x >= 27.0 && x <= 41.0 && z >= -90.0 && z <= -74.0) {
    return 2.65;
  }

  // East Link Corridor A -> B (x = 41.0..45.0, z = -89.0..-83.0, y = 2.65)
  if (x > 41.0 && x < 45.0 && z >= -89.0 && z <= -83.0) {
    return 2.65;
  }

  // Area B: Data Storage Vault (x = 45.0..69.0, z = -102.0..-78.0, y = 2.65)
  if (x >= 45.0 && x <= 69.0 && z >= -102.0 && z <= -78.0) {
    return 2.65;
  }

  // Area C: The Memory Chamber (x = 52.0..84.0, z = -126.0..-102.0, y = 2.65)
  if (x >= 52.0 && x <= 84.0 && z >= -126.0 && z < -102.0) {
    return 2.65;
  }

  // Area D: Experimental Records (x = 21.0..52.0, z = -134.0..-110.0, y = 2.65)
  if (x >= 21.0 && x < 52.0 && z >= -134.0 && z <= -110.0) {
    return 2.65;
  }

  // Area E: The Archive Core (x = 21.0..40.0, z = -110.0..-90.0, y = 2.65)
  if (x >= 21.0 && x <= 40.0 && z > -110.0 && z < -90.0) {
    return 2.65;
  }

  return null;
}

/**
 * Computes walkable height inside Level 7 (Fractured Reality), Level 8 Threshold,
 * and the West Stabilization Return Skywalk to Origin Plaza, or null if outside.
 */
function fracturedRealityFloorHeight(x: number, z: number): number | null {
  // Area A: The Distorted Entrance (x = 28.0..46.0, z = -156.0..-134.0, y = 2.65)
  if (x >= 28.0 && x <= 46.0 && z >= -156.0 && z <= -134.0) {
    return 2.65;
  }

  // Area B: The Suspended Hall (x = 46.0..84.0, z = -166.0..-136.0)
  // West landing (46..56), central suspended pier (62..68, -156..-144), east landing (74..84),
  // with a sunken abyss chasm in between bridged by magnetic span decks.
  if (x > 46.0 && x <= 84.0 && z >= -166.0 && z <= -136.0) {
    if (x <= 56.0 || x >= 74.0) {
      return 2.65;
    }
    if (x >= 62.0 && x <= 68.0 && z >= -156.0 && z <= -144.0) {
      return 2.65;
    }
    return -11.0;
  }

  // Area C: The Temporal Observatory (x = 60.0..92.0, z = -194.0..-166.0, y = 2.65)
  if (x >= 60.0 && x <= 92.0 && z >= -194.0 && z < -166.0) {
    return 2.65;
  }

  // Area D: The Fracture Core (x = 22.0..50.0, z = -204.0..-168.0, y = 2.65)
  if (x >= 22.0 && x <= 50.0 && z >= -204.0 && z <= -168.0) {
    return 2.65;
  }

  // Area E: The Stabilization Control (x = 22.0..46.0, z = -228.0..-204.0, y = 2.65)
  if (x >= 22.0 && x <= 46.0 && z >= -228.0 && z < -204.0) {
    return 2.65;
  }

  // Level 8 Threshold Vestibule: BEYOND THE WALLS (x = 29.5..38.5, z = -238.0..-228.0, y = 2.65)
  if (x >= 29.5 && x <= 38.5 && z >= -238.0 && z < -228.0) {
    return 2.65;
  }

  // West Stabilization Return Skywalk connecting Area E (x = 22.0, z = -212..-206) down to Origin Plaza
  if (x >= 16.6 && x < 22.0 && z >= -212.5 && z <= -205.5) {
    return 2.65;
  }
  if (x >= 16.6 && x <= 19.8 && z >= -205.5 && z < -72.0) {
    return 2.65;
  }
  if (x >= 16.6 && x <= 19.8 && z >= -72.0 && z <= -60.0) {
    const t = THREE.MathUtils.clamp((z - -72.0) / 12.0, 0, 1);
    return THREE.MathUtils.lerp(2.65, 0.25, t);
  }
  if (x >= 14.0 && x <= 20.2 && z > -60.0 && z <= -51.0) {
    return 0.25;
  }

  return null;
}

/**
 * Deterministic ground height function shared by terrain mesh, prop placement,
 * player ground collision, and camera anti-clipping.
 */
export function groundHeightAt(x: number, z: number): number {
  const onNorthBridge = Math.abs(x) < 4.55 && z <= -57.5 && z >= -90.5;
  const distChamber = Math.hypot(x, z + 104);
  const onOriginChamber = distChamber <= 15.2;

  if (onOriginChamber || onNorthBridge) {
    return 0.22;
  }

  const sectorH = forgottenSectorFloorHeight(x, z);
  if (sectorH !== null) {
    return sectorH;
  }

  const powerSurgeH = powerSurgeFloorHeight(x, z);
  if (powerSurgeH !== null) {
    return powerSurgeH;
  }

  const livingArchiveH = livingArchiveFloorHeight(x, z);
  if (livingArchiveH !== null) {
    return livingArchiveH;
  }

  const fracturedRealityH = fracturedRealityFloorHeight(x, z);
  if (fracturedRealityH !== null) {
    return fracturedRealityH;
  }

  const beyondWallsH = beyondWallsFloorHeight(x, z);
  if (beyondWallsH !== null) {
    return beyondWallsH;
  }

  // Check if outside the main industrial plateau shelf -> drops into the chasm
  const edgeX = Math.max(0, Math.abs(x) - 50);
  const edgeSouth = Math.max(0, z - 36);
  const edgeNorth = Math.max(0, -60 - z);

  const dropDist = Math.max(edgeX, edgeSouth, edgeNorth);
  if (dropDist > 0.001) {
    // Smooth cliff drop into the outer industrial canyon
    return -Math.min(18, dropDist * 2.1);
  }

  let h = plateauHeightAt(x, z);

  // Carve smooth retaining banks into the plateau around the subterranean excavation so terrain never clips floors
  const rimT = forgottenSectorExcavationMargin(x, z);
  if (rimT !== null) {
    const targetFloor =
      x > -24.5 && z > -33
        ? THREE.MathUtils.lerp(0.15, -3.6, THREE.MathUtils.clamp((-24.0 - x) / 11.0, 0, 1))
        : x > -28.0 && z < -33
          ? THREE.MathUtils.lerp(-3.6, plateauHeightAt(-17.5, -40.5), THREE.MathUtils.clamp((x - -28.0) / 10.5, 0, 1))
          : -3.6;
    const smooth = THREE.MathUtils.smoothstep(rimT, 0, 1);
    h = THREE.MathUtils.lerp(targetFloor - 0.15, h, smooth);
  }

  return h;
}

export class CollisionWorld {
  public boxes: BoxCollider[] = [];
  public cylinders: CylinderCollider[] = [];

  public addBox(collider: BoxCollider) {
    this.boxes.push(collider);
  }

  public addCylinder(collider: CylinderCollider) {
    this.cylinders.push(collider);
  }

  public getBox(id: string): BoxCollider | undefined {
    return this.boxes.find((b) => b.id === id);
  }

  public setBoxEnabled(id: string, enabled: boolean) {
    const b = this.boxes.find((box) => box.id === id);
    if (b) b.enabled = enabled;
  }

  public clear() {
    this.boxes.length = 0;
    this.cylinders.length = 0;
  }

  /**
   * Computes highest walkable surface under (x, z) that is at or below feetY + stepUp.
   */
  public getSupportHeight(x: number, z: number, feetY: number, radius: number): number {
    let supportY = groundHeightAt(x, z);
    const stepUp = 0.45;

    for (let i = 0; i < this.boxes.length; i++) {
      const b = this.boxes[i];
      if (b.enabled === false || !b.walkable) continue;
      if (
        x + radius * 0.65 > b.minX &&
        x - radius * 0.65 < b.maxX &&
        z + radius * 0.65 > b.minZ &&
        z - radius * 0.65 < b.maxZ
      ) {
        if (b.maxY <= feetY + stepUp && b.maxY > supportY) {
          supportY = b.maxY;
        }
      }
    }

    for (let i = 0; i < this.cylinders.length; i++) {
      const c = this.cylinders[i];
      if (c.enabled === false || !c.walkable) continue;
      const dx = x - c.x;
      const dz = z - c.z;
      if (dx * dx + dz * dz < (c.radius + radius * 0.5) ** 2) {
        if (c.maxY <= feetY + stepUp && c.maxY > supportY) {
          supportY = c.maxY;
        }
      }
    }

    return supportY;
  }

  /**
   * Resolves horizontal circle-vs-AABB and circle-vs-cylinder collisions
   * so the player slides smoothly along obstacles.
   */
  public resolveHorizontal(
    pos: THREE.Vector3,
    radius: number,
    playerHeight: number
  ): void {
    const feetY = pos.y;
    const headY = pos.y + playerHeight;
    const stepAllowance = 0.32;

    // Two iterations for clean corner sliding
    for (let iter = 0; iter < 2; iter++) {
      for (let i = 0; i < this.boxes.length; i++) {
        const b = this.boxes[i];
        if (b.enabled === false) continue;
        // Skip if player is cleanly above or below collider
        if (feetY >= b.maxY - stepAllowance || headY <= b.minY) continue;

        const closestX = Math.max(b.minX, Math.min(pos.x, b.maxX));
        const closestZ = Math.max(b.minZ, Math.min(pos.z, b.maxZ));
        const dx = pos.x - closestX;
        const dz = pos.z - closestZ;
        const distSq = dx * dx + dz * dz;

        if (distSq < radius * radius) {
          if (distSq > 1e-6) {
            const dist = Math.sqrt(distSq);
            const overlap = radius - dist;
            pos.x += (dx / dist) * overlap;
            pos.z += (dz / dist) * overlap;
          } else {
            // Center is inside box: push out along minimum penetration axis
            const penLeft = Math.abs(pos.x - b.minX);
            const penRight = Math.abs(b.maxX - pos.x);
            const penTop = Math.abs(pos.z - b.minZ);
            const penBottom = Math.abs(b.maxZ - pos.z);
            const minPen = Math.min(penLeft, penRight, penTop, penBottom);
            if (minPen === penLeft) pos.x = b.minX - radius;
            else if (minPen === penRight) pos.x = b.maxX + radius;
            else if (minPen === penTop) pos.z = b.minZ - radius;
            else pos.z = b.maxZ + radius;
          }
        }
      }

      for (let i = 0; i < this.cylinders.length; i++) {
        const c = this.cylinders[i];
        if (c.enabled === false) continue;
        if (feetY >= c.maxY - stepAllowance || headY <= c.minY) continue;

        const dx = pos.x - c.x;
        const dz = pos.z - c.z;
        const minDist = radius + c.radius;
        const distSq = dx * dx + dz * dz;
        if (distSq < minDist * minDist) {
          if (distSq > 1e-6) {
            const dist = Math.sqrt(distSq);
            const overlap = minDist - dist;
            pos.x += (dx / dist) * overlap;
            pos.z += (dz / dist) * overlap;
          } else {
            pos.x += minDist;
          }
        }
      }
    }
  }

  /**
   * Checks whether a clear line-of-sight exists between `from` and `to` without intersecting enabled solid colliders.
   */
  public hasLineOfSight(from: THREE.Vector3, to: THREE.Vector3, step = 0.55): boolean {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dz = to.z - from.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist <= 0.6) return true;

    const steps = Math.max(4, Math.ceil(dist / step));
    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      // Skip immediate anchor pylon collision right at target end
      if (t > 0.9) continue;
      const px = from.x + dx * t;
      const py = from.y + dy * t;
      const pz = from.z + dz * t;

      for (let i = 0; i < this.boxes.length; i++) {
        const b = this.boxes[i];
        if (b.enabled === false) continue;
        if (
          px >= b.minX &&
          px <= b.maxX &&
          py >= b.minY &&
          py <= b.maxY &&
          pz >= b.minZ &&
          pz <= b.maxZ
        ) {
          return false;
        }
      }

      for (let i = 0; i < this.cylinders.length; i++) {
        const c = this.cylinders[i];
        if (c.enabled === false) continue;
        if (py < c.minY || py > c.maxY) continue;
        const cx = px - c.x;
        const cz = pz - c.z;
        if (cx * cx + cz * cz <= c.radius * c.radius) {
          return false;
        }
      }
    }
    return true;
  }
}
