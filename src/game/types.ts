import * as THREE from 'three';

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
}

export interface CylinderCollider {
  id: string;
  x: number;
  z: number;
  radius: number;
  minY: number;
  maxY: number;
  walkable?: boolean;
}

export interface InteractableTarget {
  id: string;
  label: string;
  title: string;
  description: string;
  position: THREE.Vector3;
  radius: number;
  activated: boolean;
  onActivate?: () => void;
}

export interface GameHudState {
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
  discoveredCount: number;
  totalInteractables: number;
  soundEnabled: boolean;
  webglError: string | null;
}
