import * as THREE from 'three';
import type { AssetManager, LoadedModelInstance } from './assets/AssetManager';
import type { WorldMaterials } from './materials';

export type RobotAnimationEvent =
  | 'awakening'
  | 'interaction'
  | 'pickup'
  | 'magnet'
  | 'tether'
  | 'pulse'
  | 'scan'
  | 'anchor'
  | 'chrono'
  | 'victory'
  | 'landing';

type RobotClipState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'takeoff'
  | 'airborne'
  | 'fall'
  | 'landing'
  | 'interaction'
  | 'pickup'
  | 'carry'
  | 'magnet'
  | 'tether'
  | 'pulse'
  | 'scan'
  | 'anchor'
  | 'chrono'
  | 'awakening'
  | 'victory';

const EVENT_DURATIONS: Record<RobotAnimationEvent, number> = {
  awakening: 2.4,
  interaction: 0.9,
  pickup: 1.15,
  magnet: 0.85,
  tether: 1.05,
  pulse: 1.05,
  scan: 1.15,
  anchor: 1.28,
  chrono: 1.35,
  victory: 1.4,
  landing: 0.42,
};

const EVENT_PRIORITIES: Record<RobotAnimationEvent, number> = {
  awakening: 2,
  interaction: 1,
  pickup: 2,
  magnet: 2,
  tether: 3,
  pulse: 3,
  scan: 3,
  anchor: 3,
  chrono: 3,
  victory: 4,
  landing: 1,
};

const EVENT_CLIPS: Record<RobotAnimationEvent, RobotClipState> = {
  awakening: 'awakening',
  interaction: 'interaction',
  pickup: 'pickup',
  magnet: 'magnet',
  tether: 'tether',
  pulse: 'pulse',
  scan: 'scan',
  anchor: 'anchor',
  chrono: 'chrono',
  victory: 'victory',
  landing: 'landing',
};

function smoothstep01(value: number): number {
  const t = THREE.MathUtils.clamp(value, 0, 1);
  return t * t * (3 - 2 * t);
}

function createRoundedBoxShape(w: number, h: number, r: number): THREE.Shape {
  const hw = w / 2;
  const hh = h / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return shape;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 6, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(8, 12, 16, 0.58)');
  grad.addColorStop(0.55, 'rgba(8, 12, 16, 0.26)');
  grad.addColorStop(1, 'rgba(8, 12, 16, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class RobotCharacter {
  public readonly root = new THREE.Group();
  public readonly proceduralVisual = new THREE.Group();
  public readonly externalVisual = new THREE.Group();
  public readonly bodyPivot = new THREE.Group();
  private readonly headPivot = new THREE.Group();
  private readonly leftArmPivot = new THREE.Group();
  private readonly rightArmPivot = new THREE.Group();
  private readonly leftLegPivot = new THREE.Group();
  private readonly rightLegPivot = new THREE.Group();
  private readonly leftForearmPivot = new THREE.Group();
  private readonly rightForearmPivot = new THREE.Group();
  private readonly leftShinPivot = new THREE.Group();
  private readonly rightShinPivot = new THREE.Group();
  private readonly antennaPivot = new THREE.Group();

  private readonly leftEye: THREE.Mesh;
  private readonly rightEye: THREE.Mesh;
  private readonly chestCore: THREE.Mesh;
  private readonly coreLight: THREE.PointLight;
  private readonly antennaTip: THREE.Mesh;
  private readonly contactShadow: THREE.Mesh;
  private readonly eyeMat: THREE.MeshStandardMaterial;
  private readonly coreMat: THREE.MeshStandardMaterial;

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly localMaterials: THREE.Material[] = [];
  private readonly localTextures: THREE.Texture[] = [];

  private externalInstance: LoadedModelInstance | null = null;
  private mixer: THREE.AnimationMixer | null = null;
  private readonly clipActions: Partial<Record<RobotClipState, THREE.AnimationAction>> = {};
  private activeClipAction: THREE.AnimationAction | null = null;
  private disposed = false;

  private walkPhase = 0;
  private blinkTimer = 2.4;
  private blinkProgress = 0;
  private interactPulse = 0;
  private lastStepHalfCycle = -1;
  private animationEvent: RobotAnimationEvent | null = null;
  private animationEventTime = 0;
  private unlockChargeBoost = 0;
  private carrying = false;
  private carryBlend = 0;
  private wasGrounded = true;
  private airborneTime = 0;

  public constructor(
    mats: WorldMaterials,
    assetManager?: AssetManager,
    options?: { castShadow?: boolean }
  ) {
    this.root.name = 'MaintenanceRobotRoot';
    this.proceduralVisual.name = 'MaintenanceRobotProceduralFallback';
    this.externalVisual.name = 'MaintenanceRobotExternalGLTF';
    this.externalVisual.visible = false;
    this.eyeMat = mats.robotEyeGlow.clone();
    this.coreMat = mats.robotCoreGlow.clone();
    this.localMaterials.push(this.eyeMat, this.coreMat);

    const track = <T extends THREE.BufferGeometry>(g: T): T => {
      this.geometries.push(g);
      return g;
    };

    // Contact shadow grounding plane
    const shadowTex = createContactShadowTexture();
    this.localTextures.push(shadowTex);
    const shadowGeo = track(new THREE.PlaneGeometry(1.22, 1.22));
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    });
    this.localMaterials.push(shadowMat);
    this.contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    this.contactShadow.position.y = 0.015;
    this.root.add(this.contactShadow);

    this.bodyPivot.position.y = 0;
    this.proceduralVisual.add(this.bodyPivot);
    this.root.add(this.proceduralVisual);
    this.root.add(this.externalVisual);

    // Reusable hex bolt mesh builder
    const boltGeo = track(new THREE.CylinderGeometry(0.014, 0.014, 0.018, 6));
    const addBolt = (parent: THREE.Object3D, x: number, y: number, z: number, rx = Math.PI / 2, rz = 0) => {
      const bolt = new THREE.Mesh(boltGeo, mats.steelBrushed);
      bolt.position.set(x, y, z);
      bolt.rotation.set(rx, 0, rz);
      parent.add(bolt);
    };

    // =========================================================================
    // 1. PELVIS, WAIST GIMBAL & EXPOSED HYDRAULIC PISTONS
    // =========================================================================
    const pelvisFrameGeo = track(new THREE.BoxGeometry(0.38, 0.11, 0.3));
    const pelvisPlateGeo = track(new THREE.BoxGeometry(0.44, 0.09, 0.24));
    const hipAxleGeo = track(new THREE.CylinderGeometry(0.048, 0.048, 0.5, 16));
    hipAxleGeo.rotateZ(Math.PI / 2);
    const hipCollarGeo = track(new THREE.CylinderGeometry(0.072, 0.072, 0.06, 16));
    hipCollarGeo.rotateZ(Math.PI / 2);
    const waistCoreGeo = track(new THREE.CylinderGeometry(0.13, 0.15, 0.14, 16));
    const waistRibGeo = track(new THREE.TorusGeometry(0.145, 0.014, 8, 18));
    waistRibGeo.rotateX(Math.PI / 2);

    const pelvisFrame = new THREE.Mesh(pelvisFrameGeo, mats.robotDarkFrame);
    pelvisFrame.position.y = 0.45;
    pelvisFrame.castShadow = true;
    this.bodyPivot.add(pelvisFrame);

    const pelvisPlate = new THREE.Mesh(pelvisPlateGeo, mats.robotTitanium);
    pelvisPlate.position.set(0, 0.46, 0.04);
    pelvisPlate.castShadow = true;
    this.bodyPivot.add(pelvisPlate);

    const hipAxle = new THREE.Mesh(hipAxleGeo, mats.steelBrushed);
    hipAxle.position.y = 0.43;
    this.bodyPivot.add(hipAxle);

    for (const sx of [-0.14, 0.14]) {
      const collar = new THREE.Mesh(hipCollarGeo, mats.robotCopperJoint);
      collar.position.set(sx, 0.43, 0);
      this.bodyPivot.add(collar);
    }

    const waistCore = new THREE.Mesh(waistCoreGeo, mats.robotDarkFrame);
    waistCore.position.y = 0.56;
    this.bodyPivot.add(waistCore);

    const waistRib = new THREE.Mesh(waistRibGeo, mats.robotCopperJoint);
    waistRib.position.y = 0.55;
    this.bodyPivot.add(waistRib);

    // Dual exposed waist hydraulic struts
    const pistonSleeveGeo = track(new THREE.CylinderGeometry(0.022, 0.022, 0.12, 10));
    const pistonRodGeo = track(new THREE.CylinderGeometry(0.013, 0.013, 0.14, 10));
    for (const side of [-1, 1]) {
      const sleeve = new THREE.Mesh(pistonSleeveGeo, mats.robotDarkFrame);
      sleeve.position.set(side * 0.15, 0.53, 0.07);
      sleeve.rotation.z = side * 0.14;
      this.bodyPivot.add(sleeve);

      const rod = new THREE.Mesh(pistonRodGeo, mats.steelBrushed);
      rod.position.set(side * 0.16, 0.59, 0.07);
      rod.rotation.z = side * 0.14;
      this.bodyPivot.add(rod);
    }

    // =========================================================================
    // 2. ARTICULATED LEGS & INDUSTRIAL HYDRAULIC FEET
    // =========================================================================
    const buildLeg = (side: -1 | 1, hipPivot: THREE.Group, shinPivot: THREE.Group) => {
      hipPivot.position.set(side * 0.185, 0.43, 0);

      const hipBallGeo = track(new THREE.SphereGeometry(0.068, 14, 12));
      const thighCoreGeo = track(new THREE.BoxGeometry(0.095, 0.19, 0.105));
      const thighPlateGeo = track(new THREE.BoxGeometry(0.125, 0.15, 0.125));
      const thighPistonGeo = track(new THREE.CylinderGeometry(0.016, 0.016, 0.16, 8));
      const kneeDrumGeo = track(new THREE.CylinderGeometry(0.056, 0.056, 0.135, 16));
      kneeDrumGeo.rotateZ(Math.PI / 2);
      const kneeCapGeo = track(new THREE.BoxGeometry(0.11, 0.075, 0.06));

      const hipBall = new THREE.Mesh(hipBallGeo, mats.robotTitanium);
      hipPivot.add(hipBall);

      const thighCore = new THREE.Mesh(thighCoreGeo, mats.robotDarkFrame);
      thighCore.position.y = -0.105;
      thighCore.castShadow = true;
      hipPivot.add(thighCore);

      const thighPlate = new THREE.Mesh(thighPlateGeo, mats.robotArmor);
      thighPlate.position.set(side * 0.008, -0.1, 0.015);
      thighPlate.castShadow = true;
      hipPivot.add(thighPlate);
      addBolt(hipPivot, side * 0.068, -0.05, 0.04, 0, Math.PI / 2);
      addBolt(hipPivot, side * 0.068, -0.15, 0.04, 0, Math.PI / 2);

      const thighPiston = new THREE.Mesh(thighPistonGeo, mats.steelBrushed);
      thighPiston.position.set(0, -0.11, -0.065);
      hipPivot.add(thighPiston);

      // Lower leg articulated at knee
      shinPivot.position.set(0, -0.21, 0);
      hipPivot.add(shinPivot);

      const kneeDrum = new THREE.Mesh(kneeDrumGeo, mats.robotCopperJoint);
      kneeDrum.castShadow = true;
      shinPivot.add(kneeDrum);

      const kneeCap = new THREE.Mesh(kneeCapGeo, mats.robotArmorAccent);
      kneeCap.position.set(0, 0.01, 0.058);
      shinPivot.add(kneeCap);

      const shinStrutGeo = track(new THREE.BoxGeometry(0.088, 0.16, 0.095));
      const shinGuardGeo = track(new THREE.BoxGeometry(0.125, 0.145, 0.08));
      const ankleGeo = track(new THREE.CylinderGeometry(0.04, 0.04, 0.12, 12));
      ankleGeo.rotateZ(Math.PI / 2);
      const footSoleGeo = track(new THREE.BoxGeometry(0.165, 0.042, 0.28));
      const footArchGeo = track(new THREE.BoxGeometry(0.145, 0.055, 0.16));
      const toePadGeo = track(new THREE.BoxGeometry(0.068, 0.042, 0.095));

      const shinStrut = new THREE.Mesh(shinStrutGeo, mats.robotDarkFrame);
      shinStrut.position.set(0, -0.09, -0.005);
      shinStrut.castShadow = true;
      shinPivot.add(shinStrut);

      const shinGuard = new THREE.Mesh(shinGuardGeo, mats.robotArmor);
      shinGuard.position.set(0, -0.085, 0.032);
      shinGuard.castShadow = true;
      shinPivot.add(shinGuard);
      addBolt(shinPivot, -0.04, -0.04, 0.075);
      addBolt(shinPivot, 0.04, -0.04, 0.075);

      const ankle = new THREE.Mesh(ankleGeo, mats.robotCopperJoint);
      ankle.position.set(0, -0.165, 0);
      shinPivot.add(ankle);

      const footSole = new THREE.Mesh(footSoleGeo, mats.robotDarkFrame);
      footSole.position.set(0, -0.199, 0.04);
      footSole.castShadow = true;
      footSole.receiveShadow = true;
      shinPivot.add(footSole);

      const footArch = new THREE.Mesh(footArchGeo, mats.robotTitanium);
      footArch.position.set(0, -0.165, 0.01);
      footArch.castShadow = true;
      shinPivot.add(footArch);

      // Split industrial toe pads
      for (const tx of [-0.042, 0.042]) {
        const toe = new THREE.Mesh(toePadGeo, mats.robotArmorAccent);
        toe.position.set(tx, -0.19, 0.155);
        toe.castShadow = true;
        shinPivot.add(toe);
      }

      this.bodyPivot.add(hipPivot);
    };
    buildLeg(-1, this.leftLegPivot, this.leftShinPivot);
    buildLeg(1, this.rightLegPivot, this.rightShinPivot);

    // =========================================================================
    // 3. TORSO CHASSIS, BOLTS, ENERGY CORE & BACKPACK POWER UNIT
    // =========================================================================
    // Dark recessed endoskeleton core
    const endoGeo = track(new THREE.BoxGeometry(0.48, 0.38, 0.34));
    const endo = new THREE.Mesh(endoGeo, mats.robotDarkFrame);
    endo.position.set(0, 0.81, 0);
    endo.castShadow = true;
    this.bodyPivot.add(endo);

    // Layered beveled steel chest carapace
    const chestShape = createRoundedBoxShape(0.56, 0.39, 0.08);
    const chestGeo = track(
      new THREE.ExtrudeGeometry(chestShape, {
        depth: 0.34,
        bevelEnabled: true,
        bevelThickness: 0.032,
        bevelSize: 0.028,
        bevelSegments: 3,
      })
    );
    chestGeo.center();

    const chest = new THREE.Mesh(chestGeo, mats.robotArmor);
    chest.position.set(0, 0.82, 0.01);
    chest.castShadow = true;
    chest.receiveShadow = true;
    this.bodyPivot.add(chest);

    // Upper chest cowl / orange industrial trim plate
    const cowlGeo = track(new THREE.BoxGeometry(0.46, 0.075, 0.38));
    const cowl = new THREE.Mesh(cowlGeo, mats.robotArmorAccent);
    cowl.position.set(0, 1.01, 0.01);
    cowl.castShadow = true;
    this.bodyPivot.add(cowl);

    // Lower chest front armor apron + recessed side vent slats
    const apronGeo = track(new THREE.BoxGeometry(0.36, 0.11, 0.05));
    const apron = new THREE.Mesh(apronGeo, mats.robotTitanium);
    apron.position.set(0, 0.67, 0.21);
    this.bodyPivot.add(apron);

    // Torso panel bolts
    addBolt(this.bodyPivot, -0.22, 0.94, 0.215);
    addBolt(this.bodyPivot, 0.22, 0.94, 0.215);
    addBolt(this.bodyPivot, -0.22, 0.7, 0.215);
    addBolt(this.bodyPivot, 0.22, 0.7, 0.215);
    addBolt(this.bodyPivot, -0.14, 0.67, 0.238);
    addBolt(this.bodyPivot, 0.14, 0.67, 0.238);

    // Side cooling vent louvers
    const ventGeo = track(new THREE.BoxGeometry(0.03, 0.024, 0.22));
    for (const sx of [-0.305, 0.305]) {
      for (let v = 0; v < 3; v++) {
        const vent = new THREE.Mesh(ventGeo, mats.robotDarkFrame);
        vent.position.set(sx, 0.76 + v * 0.045, 0);
        this.bodyPivot.add(vent);
      }
    }

    // --- CHEST ENERGY CORE (Machined bezel + copper ring + glowing plasma + glass lens) ---
    const coreHousingGeo = track(new THREE.CylinderGeometry(0.125, 0.135, 0.055, 16));
    coreHousingGeo.rotateX(Math.PI / 2);
    const coreCopperRingGeo = track(new THREE.TorusGeometry(0.092, 0.013, 10, 20));
    const coreGlowGeo = track(new THREE.CylinderGeometry(0.072, 0.072, 0.035, 18));
    coreGlowGeo.rotateX(Math.PI / 2);
    const coreGlassGeo = track(new THREE.CylinderGeometry(0.088, 0.088, 0.015, 18));
    coreGlassGeo.rotateX(Math.PI / 2);

    const coreHousing = new THREE.Mesh(coreHousingGeo, mats.robotDarkFrame);
    coreHousing.position.set(0, 0.84, 0.205);
    this.bodyPivot.add(coreHousing);

    const coreCopperRing = new THREE.Mesh(coreCopperRingGeo, mats.robotCopperJoint);
    coreCopperRing.position.set(0, 0.84, 0.235);
    this.bodyPivot.add(coreCopperRing);

    this.chestCore = new THREE.Mesh(coreGlowGeo, this.coreMat);
    this.chestCore.position.set(0, 0.84, 0.222);
    this.bodyPivot.add(this.chestCore);

    const coreGlass = new THREE.Mesh(coreGlassGeo, mats.robotLensGlass);
    coreGlass.position.set(0, 0.84, 0.242);
    this.bodyPivot.add(coreGlass);

    // Subtle chest PointLight for realistic illumination
    this.coreLight = new THREE.PointLight(0x45e8ff, 0.85, 3.2, 2);
    this.coreLight.position.set(0, 0.84, 0.35);
    this.bodyPivot.add(this.coreLight);

    // --- BACKPACK POWER MODULE WITH CONDUITS ---
    const packBodyGeo = track(new THREE.BoxGeometry(0.38, 0.34, 0.16));
    const cellGeo = track(new THREE.CylinderGeometry(0.056, 0.056, 0.27, 14));
    const cellCapGeo = track(new THREE.CylinderGeometry(0.062, 0.062, 0.035, 14));
    const radFinGeo = track(new THREE.BoxGeometry(0.14, 0.018, 0.06));

    const packBody = new THREE.Mesh(packBodyGeo, mats.robotTitanium);
    packBody.position.set(0, 0.82, -0.24);
    packBody.castShadow = true;
    this.bodyPivot.add(packBody);

    for (const cx of [-0.11, 0.11]) {
      const cell = new THREE.Mesh(cellGeo, mats.robotArmorAccent);
      cell.position.set(cx, 0.83, -0.34);
      cell.castShadow = true;
      this.bodyPivot.add(cell);

      const capTop = new THREE.Mesh(cellCapGeo, mats.robotCopperJoint);
      capTop.position.set(cx, 0.96, -0.34);
      this.bodyPivot.add(capTop);

      const capBot = new THREE.Mesh(cellCapGeo, mats.robotDarkFrame);
      capBot.position.set(cx, 0.7, -0.34);
      this.bodyPivot.add(capBot);

      // Braided umbilical cable from backpack cell into waist
      const cableCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(cx, 0.69, -0.34),
        new THREE.Vector3(cx * 1.1, 0.58, -0.28),
        new THREE.Vector3(cx * 0.75, 0.53, -0.14),
      ]);
      const cableGeo = track(new THREE.TubeGeometry(cableCurve, 10, 0.016, 6, false));
      this.bodyPivot.add(new THREE.Mesh(cableGeo, mats.cableRubber));
    }

    for (let f = 0; f < 4; f++) {
      const fin = new THREE.Mesh(radFinGeo, mats.robotDarkFrame);
      fin.position.set(0, 0.74 + f * 0.052, -0.33);
      this.bodyPivot.add(fin);
    }

    // =========================================================================
    // 4. REALISTIC ARTICULATED ARMS & MECHANICAL FINGERS
    // =========================================================================
    const buildArm = (side: -1 | 1, shoulderPivot: THREE.Group, forearmPivot: THREE.Group) => {
      shoulderPivot.position.set(side * 0.39, 0.91, 0);

      const pauldronGeo = track(new THREE.BoxGeometry(0.135, 0.1, 0.17));
      const shoulderBallGeo = track(new THREE.SphereGeometry(0.072, 14, 12));
      const servoDrumGeo = track(new THREE.CylinderGeometry(0.052, 0.052, 0.08, 12));
      servoDrumGeo.rotateZ(Math.PI / 2);
      const upperArmGeo = track(new THREE.BoxGeometry(0.075, 0.16, 0.085));
      const upperPistonGeo = track(new THREE.CylinderGeometry(0.015, 0.015, 0.15, 8));

      const shoulderBall = new THREE.Mesh(shoulderBallGeo, mats.robotDarkFrame);
      shoulderPivot.add(shoulderBall);

      const servoDrum = new THREE.Mesh(servoDrumGeo, mats.robotCopperJoint);
      servoDrum.position.set(-side * 0.03, 0, 0);
      shoulderPivot.add(servoDrum);

      const pauldron = new THREE.Mesh(pauldronGeo, mats.robotArmorAccent);
      pauldron.position.set(side * 0.035, 0.055, 0);
      pauldron.rotation.z = -side * 0.22;
      pauldron.castShadow = true;
      shoulderPivot.add(pauldron);
      addBolt(shoulderPivot, side * 0.075, 0.06, 0.05, 0, Math.PI / 2);

      const upperArm = new THREE.Mesh(upperArmGeo, mats.robotTitanium);
      upperArm.position.set(0, -0.11, 0);
      upperArm.castShadow = true;
      shoulderPivot.add(upperArm);

      const upperPiston = new THREE.Mesh(upperPistonGeo, mats.steelBrushed);
      upperPiston.position.set(side * 0.042, -0.11, -0.02);
      shoulderPivot.add(upperPiston);

      // Elbow joint & articulated forearm
      forearmPivot.position.set(0, -0.21, 0);
      shoulderPivot.add(forearmPivot);

      const elbowDrumGeo = track(new THREE.CylinderGeometry(0.048, 0.048, 0.095, 14));
      elbowDrumGeo.rotateZ(Math.PI / 2);
      const forearmHousingGeo = track(new THREE.BoxGeometry(0.105, 0.165, 0.11));
      const wristCollarGeo = track(new THREE.CylinderGeometry(0.042, 0.046, 0.04, 12));
      const palmGeo = track(new THREE.BoxGeometry(0.088, 0.065, 0.092));
      const phalanx1Geo = track(new THREE.BoxGeometry(0.019, 0.042, 0.022));
      const phalanx2Geo = track(new THREE.BoxGeometry(0.016, 0.036, 0.018));
      const knucklePinGeo = track(new THREE.CylinderGeometry(0.008, 0.008, 0.024, 6));
      knucklePinGeo.rotateZ(Math.PI / 2);

      const elbowDrum = new THREE.Mesh(elbowDrumGeo, mats.robotCopperJoint);
      elbowDrum.castShadow = true;
      forearmPivot.add(elbowDrum);

      const forearmHousing = new THREE.Mesh(forearmHousingGeo, mats.robotArmor);
      forearmHousing.position.set(0, -0.095, 0.01);
      forearmHousing.castShadow = true;
      forearmPivot.add(forearmHousing);
      addBolt(forearmPivot, side * 0.054, -0.06, 0.035, 0, Math.PI / 2);

      const wristCollar = new THREE.Mesh(wristCollarGeo, mats.robotDarkFrame);
      wristCollar.position.set(0, -0.195, 0.015);
      forearmPivot.add(wristCollar);

      // Palm assembly
      const palm = new THREE.Mesh(palmGeo, mats.robotTitanium);
      palm.position.set(0, -0.24, 0.02);
      palm.castShadow = true;
      forearmPivot.add(palm);

      // 3 Articulated Mechanical Fingers (Index, Middle, Ring)
      for (const fz of [0.046, 0.018, -0.01]) {
        const fingerBase = new THREE.Group();
        fingerBase.position.set(0, -0.274, fz);

        const pin = new THREE.Mesh(knucklePinGeo, mats.robotCopperJoint);
        fingerBase.add(pin);

        const seg1 = new THREE.Mesh(phalanx1Geo, mats.robotDarkFrame);
        seg1.position.set(-side * 0.008, -0.022, 0);
        seg1.rotation.z = -side * 0.16;
        fingerBase.add(seg1);

        const seg2 = new THREE.Mesh(phalanx2Geo, mats.steelBrushed);
        seg2.position.set(-side * 0.02, -0.054, 0);
        seg2.rotation.z = -side * 0.42;
        fingerBase.add(seg2);

        forearmPivot.add(fingerBase);
      }

      // Opposable Mechanical Thumb
      const thumbBase = new THREE.Group();
      thumbBase.position.set(-side * 0.042, -0.248, 0.052);
      thumbBase.rotation.set(0.35, 0, side * 0.52);

      const thumbPin = new THREE.Mesh(knucklePinGeo, mats.robotCopperJoint);
      thumbBase.add(thumbPin);

      const thumbSeg1 = new THREE.Mesh(phalanx1Geo, mats.robotDarkFrame);
      thumbSeg1.position.y = -0.02;
      thumbBase.add(thumbSeg1);

      const thumbSeg2 = new THREE.Mesh(phalanx2Geo, mats.robotArmorAccent);
      thumbSeg2.position.set(side * 0.008, -0.048, 0);
      thumbSeg2.rotation.z = side * 0.35;
      thumbBase.add(thumbSeg2);

      forearmPivot.add(thumbBase);

      this.bodyPivot.add(shoulderPivot);
    };
    buildArm(-1, this.leftArmPivot, this.leftForearmPivot);
    buildArm(1, this.rightArmPivot, this.rightForearmPivot);

    // =========================================================================
    // 5. HEAD, SENSOR PODS, OPTICAL LENSES & ANTENNA
    // =========================================================================
    const neckCollarGeo = track(new THREE.CylinderGeometry(0.105, 0.12, 0.06, 16));
    const neckPistonGeo = track(new THREE.CylinderGeometry(0.065, 0.075, 0.1, 14));
    const neckCollar = new THREE.Mesh(neckCollarGeo, mats.robotTitanium);
    neckCollar.position.set(0, 1.05, 0);
    this.bodyPivot.add(neckCollar);

    const neckPiston = new THREE.Mesh(neckPistonGeo, mats.robotDarkFrame);
    neckPiston.position.set(0, 1.095, 0);
    this.bodyPivot.add(neckPiston);

    this.headPivot.position.set(0, 1.255, 0.02);
    this.bodyPivot.add(this.headPivot);

    const headShape = createRoundedBoxShape(0.62, 0.35, 0.095);
    const headGeo = track(
      new THREE.ExtrudeGeometry(headShape, {
        depth: 0.42,
        bevelEnabled: true,
        bevelThickness: 0.036,
        bevelSize: 0.032,
        bevelSegments: 3,
      })
    );
    headGeo.center();

    const headShell = new THREE.Mesh(headGeo, mats.robotArmor);
    headShell.castShadow = true;
    headShell.receiveShadow = true;
    this.headPivot.add(headShell);

    // Top dark titanium crest plate with bolts
    const crestGeo = track(new THREE.BoxGeometry(0.46, 0.04, 0.34));
    const crest = new THREE.Mesh(crestGeo, mats.robotTitanium);
    crest.position.set(0, 0.2, -0.02);
    crest.castShadow = true;
    this.headPivot.add(crest);
    addBolt(this.headPivot, -0.19, 0.222, 0.1, 0, 0);
    addBolt(this.headPivot, 0.19, 0.222, 0.1, 0, 0);
    addBolt(this.headPivot, -0.19, 0.222, -0.14, 0, 0);
    addBolt(this.headPivot, 0.19, 0.222, -0.14, 0, 0);

    // Detailed Side Telemetry Ear Pods
    const earOuterGeo = track(new THREE.CylinderGeometry(0.115, 0.115, 0.065, 18));
    earOuterGeo.rotateZ(Math.PI / 2);
    const earInnerGeo = track(new THREE.CylinderGeometry(0.075, 0.075, 0.08, 16));
    earInnerGeo.rotateZ(Math.PI / 2);
    for (const side of [-1, 1]) {
      const earOuter = new THREE.Mesh(earOuterGeo, mats.robotArmorAccent);
      earOuter.position.set(side * 0.35, 0, -0.02);
      earOuter.castShadow = true;
      this.headPivot.add(earOuter);

      const earInner = new THREE.Mesh(earInnerGeo, mats.robotDarkFrame);
      earInner.position.set(side * 0.365, 0, -0.02);
      this.headPivot.add(earInner);
    }

    // Recessed Dark Optical Visor Bay + Curved Glass Shield
    const visorBezelGeo = track(
      new THREE.ExtrudeGeometry(createRoundedBoxShape(0.54, 0.26, 0.065), {
        depth: 0.04,
        bevelEnabled: true,
        bevelThickness: 0.01,
        bevelSize: 0.01,
        bevelSegments: 2,
      })
    );
    visorBezelGeo.center();
    const visorBezel = new THREE.Mesh(visorBezelGeo, mats.robotDarkFrame);
    visorBezel.position.set(0, 0, 0.225);
    this.headPivot.add(visorBezel);

    const visorGlassGeo = track(
      new THREE.ExtrudeGeometry(createRoundedBoxShape(0.49, 0.22, 0.055), {
        depth: 0.02,
        bevelEnabled: true,
        bevelThickness: 0.008,
        bevelSize: 0.008,
        bevelSegments: 2,
      })
    );
    visorGlassGeo.center();
    const visorGlass = new THREE.Mesh(visorGlassGeo, mats.robotVisorGlass);
    visorGlass.position.set(0, 0, 0.245);
    this.headPivot.add(visorGlass);

    // Twin Multi-Part Optical Camera Lenses (Barrel + Copper Ring + Glowing Iris + Glass Dome)
    const barrelGeo = track(new THREE.CylinderGeometry(0.068, 0.072, 0.045, 20));
    barrelGeo.rotateX(Math.PI / 2);
    const focusRingGeo = track(new THREE.TorusGeometry(0.062, 0.009, 8, 20));
    const irisGeo = track(new THREE.CapsuleGeometry(0.036, 0.032, 6, 12));
    const lensDomeGeo = track(new THREE.SphereGeometry(0.054, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.5));
    lensDomeGeo.rotateX(Math.PI / 2);

    const buildEyeLens = (xOffset: number): THREE.Mesh => {
      const barrel = new THREE.Mesh(barrelGeo, mats.robotTitanium);
      barrel.position.set(xOffset, 0.005, 0.255);
      this.headPivot.add(barrel);

      const ring = new THREE.Mesh(focusRingGeo, mats.robotCopperJoint);
      ring.position.set(xOffset, 0.005, 0.275);
      this.headPivot.add(ring);

      const iris = new THREE.Mesh(irisGeo, this.eyeMat);
      iris.position.set(xOffset, 0.005, 0.268);
      this.headPivot.add(iris);

      const dome = new THREE.Mesh(lensDomeGeo, mats.robotLensGlass);
      dome.position.set(xOffset, 0.005, 0.262);
      this.headPivot.add(dome);

      return iris;
    };

    this.leftEye = buildEyeLens(-0.125);
    this.rightEye = buildEyeLens(0.125);

    // Articulated Spring-Base Communications Antenna
    this.antennaPivot.position.set(0.21, 0.21, -0.06);
    const antBaseGeo = track(new THREE.CylinderGeometry(0.028, 0.034, 0.04, 10));
    const antSpringGeo = track(new THREE.TorusGeometry(0.018, 0.005, 6, 12));
    antSpringGeo.rotateX(Math.PI / 2);
    const antStemGeo = track(new THREE.CylinderGeometry(0.011, 0.017, 0.22, 10));
    const antTipGeo = track(new THREE.SphereGeometry(0.034, 12, 12));

    const antBase = new THREE.Mesh(antBaseGeo, mats.robotCopperJoint);
    antBase.position.y = 0.02;
    this.antennaPivot.add(antBase);

    for (let s = 0; s < 3; s++) {
      const coil = new THREE.Mesh(antSpringGeo, mats.steelBrushed);
      coil.position.y = 0.048 + s * 0.014;
      this.antennaPivot.add(coil);
    }

    const antStem = new THREE.Mesh(antStemGeo, mats.robotDarkFrame);
    antStem.position.y = 0.16;
    this.antennaPivot.add(antStem);

    this.antennaTip = new THREE.Mesh(antTipGeo, this.coreMat);
    this.antennaTip.position.y = 0.285;
    this.antennaPivot.add(this.antennaTip);
    this.headPivot.add(this.antennaPivot);

    if (assetManager) {
      void this.loadExternalModel(assetManager, options?.castShadow ?? true);
    }
  }

  public async loadExternalModel(
    assetManager: AssetManager,
    castShadow = true
  ): Promise<boolean> {
    const instance = await assetManager.instantiateModel('robot', {
      castShadow,
      receiveShadow: true,
      targetHeight: 1.48,
      groundBottom: true,
      centerXZ: true,
    });

    if (!instance || this.disposed) {
      instance?.dispose();
      return false;
    }

    if (this.mixer && this.externalInstance) {
      this.mixer.stopAllAction();
      this.mixer.uncacheRoot(this.externalInstance.group);
    }
    this.mixer = null;
    this.activeClipAction = null;
    for (const state of Object.keys(this.clipActions) as RobotClipState[]) {
      delete this.clipActions[state];
    }
    this.externalInstance?.dispose();
    this.externalVisual.clear();
    this.externalVisual.add(instance.group);
    this.externalInstance = instance;

    if (instance.animations.length > 0) {
      const mixer = new THREE.AnimationMixer(instance.group);
      this.mixer = mixer;

      const findClip = (keywords: string[]) =>
        instance.animations.find((clip) => {
          const words = clip.name.toLowerCase().replace(/[^a-z0-9]+/g, ' ');
          return keywords.some((keyword) => {
            const phrase = keyword.replace(/_/g, ' ');
            return new RegExp(`(^| )${phrase}($| )`).test(words);
          });
        });

      const clipKeywords: Record<RobotClipState, string[]> = {
        idle: ['idle', 'stand', 'breath'],
        walk: ['walk', 'walking', 'move', 'locomotion'],
        run: ['run', 'running', 'sprint', 'jog'],
        takeoff: ['takeoff', 'jumpstart'],
        airborne: ['airborne', 'jump', 'hop'],
        fall: ['fall', 'descending'],
        landing: ['landing', 'land'],
        interaction: ['interact', 'use', 'activate', 'repair'],
        pickup: ['pickup', 'pick_up', 'collect'],
        carry: ['carry', 'carrying', 'hold'],
        magnet: ['magnet', 'magnetic', 'grapple'],
        pulse: ['pulse', 'energy_pulse', 'surge'],
        scan: ['scan', 'scanner', 'inspect', 'analyze'],
        anchor: ['anchor', 'stabilize', 'lock', 'chrono'],
        tether: ['tether', 'grapple', 'magnet'],
        chrono: ['chrono', 'time_shift', 'anchor'],
        awakening: ['wake', 'awakening', 'boot', 'rise'],
        victory: ['victory', 'celebrate', 'cheer', 'win'],
      };

      for (const state of Object.keys(clipKeywords) as RobotClipState[]) {
        const clip = findClip(clipKeywords[state]);
        if (!clip) continue;

        const action = mixer.clipAction(clip);
        const isOneShot =
          state === 'takeoff' ||
          state === 'landing' ||
          state === 'interaction' ||
          state === 'pickup' ||
          state === 'magnet' ||
          state === 'pulse' ||
          state === 'scan' ||
          state === 'anchor' ||
          state === 'tether' ||
          state === 'chrono' ||
          state === 'awakening' ||
          state === 'victory';
        action.setLoop(isOneShot ? THREE.LoopOnce : THREE.LoopRepeat, isOneShot ? 1 : Infinity);
        action.clampWhenFinished = isOneShot;
        this.clipActions[state] = action;
      }

      if (!this.clipActions.idle && instance.animations[0]) {
        this.clipActions.idle = mixer.clipAction(instance.animations[0]);
        this.clipActions.idle.setLoop(THREE.LoopRepeat, Infinity);
      }

      if (this.clipActions.idle) {
        this.clipActions.idle.play();
        this.activeClipAction = this.clipActions.idle;
      }
    }

    this.proceduralVisual.visible = false;
    this.externalVisual.visible = true;
    return true;
  }

  public isUsingExternalModel(): boolean {
    return this.externalInstance !== null;
  }

  public triggerInteractPulse() {
    this.interactPulse = 1.0;
  }

  public triggerAnimation(event: RobotAnimationEvent) {
    if (
      this.animationEvent &&
      EVENT_PRIORITIES[this.animationEvent] > EVENT_PRIORITIES[event] &&
      this.animationEventTime < EVENT_DURATIONS[this.animationEvent] * 0.72
    ) {
      this.triggerInteractPulse();
      return;
    }
    this.animationEvent = event;
    this.animationEventTime = 0;
    this.triggerInteractPulse();
  }

  public setCarryingState(carrying: boolean) {
    this.carrying = carrying;
  }

  public setUnlockChargeBoost(level: number) {
    this.unlockChargeBoost = THREE.MathUtils.clamp(level, 0, 2);
  }

  public update(
    dt: number,
    elapsed: number,
    horizontalSpeed: number,
    verticalVelocity: number,
    isGrounded: boolean,
    turnRate: number,
    onFootstep?: () => void
  ) {
    const moveFactor = THREE.MathUtils.clamp(horizontalSpeed / 7.5, 0, 1);
    const gaitFactor = smoothstep01((horizontalSpeed - 0.22) / 1.65);
    const runFactor = smoothstep01((horizontalSpeed - 4.2) / 1.8);

    if (!isGrounded) {
      this.airborneTime += dt;
      this.wasGrounded = false;
    } else {
      if (!this.wasGrounded) {
        this.triggerAnimation('landing');
      }
      this.airborneTime = 0;
      this.wasGrounded = true;
    }

    if (this.animationEvent) {
      this.animationEventTime += dt;
      if (this.animationEventTime >= EVENT_DURATIONS[this.animationEvent]) {
        this.animationEvent = null;
        this.animationEventTime = 0;
      }
    }
    this.carryBlend = THREE.MathUtils.damp(this.carryBlend, this.carrying ? 1 : 0, 7, dt);

    if (isGrounded && horizontalSpeed > 0.38) {
      this.walkPhase += dt * (4.6 + moveFactor * 3.2 + runFactor * 2.2);
      const halfCycle = Math.floor(this.walkPhase / Math.PI);
      if (halfCycle !== this.lastStepHalfCycle) {
        this.lastStepHalfCycle = halfCycle;
        onFootstep?.();
      }
    } else if (isGrounded) {
      this.walkPhase += dt * 1.8;
      this.lastStepHalfCycle = -1;
    }

    if (this.interactPulse > 0) {
      this.interactPulse = Math.max(0, this.interactPulse - dt * 2.2);
    }

    if (this.externalInstance) {
      if (this.mixer) {
        let desiredState: RobotClipState = 'idle';
        const eventState = this.animationEvent ? EVENT_CLIPS[this.animationEvent] : null;
        if (eventState && this.clipActions[eventState]) {
          desiredState = eventState;
        } else if (!isGrounded) {
          desiredState =
            this.airborneTime < 0.2 && this.clipActions.takeoff
              ? 'takeoff'
              : verticalVelocity > 0
                ? this.clipActions.airborne
                  ? 'airborne'
                  : this.clipActions.takeoff
                    ? 'takeoff'
                    : 'idle'
                : this.clipActions.fall
                  ? 'fall'
                  : this.clipActions.airborne
                    ? 'airborne'
                    : 'idle';
        } else if (this.carryBlend > 0.5 && horizontalSpeed < 0.25 && this.clipActions.carry) {
          desiredState = 'carry';
        } else if (runFactor > 0.15) {
          desiredState = this.clipActions.run
            ? 'run'
            : this.clipActions.walk
              ? 'walk'
              : 'idle';
        } else if (gaitFactor > 0.08) {
          desiredState = this.clipActions.walk
            ? 'walk'
            : this.clipActions.run
              ? 'run'
              : 'idle';
        }
        const desiredAction = this.clipActions[desiredState] ?? this.clipActions.idle;
        if (desiredAction && desiredAction !== this.activeClipAction) {
          desiredAction.reset().play();
          if (this.activeClipAction) {
            this.activeClipAction.crossFadeTo(desiredAction, 0.24, true);
          } else {
            desiredAction.fadeIn(0.24);
          }
          this.activeClipAction = desiredAction;
        }
        if (desiredAction && (desiredState === 'walk' || desiredState === 'run')) {
          desiredAction.timeScale =
            desiredState === 'run'
              ? THREE.MathUtils.lerp(1.0, 1.45, runFactor)
              : THREE.MathUtils.lerp(0.72, 1.2, moveFactor);
        }
        this.mixer.update(dt);
      }

      const targetLeanX = isGrounded
        ? moveFactor * (0.06 + runFactor * 0.08) + this.carryBlend * 0.035
        : THREE.MathUtils.clamp(-verticalVelocity * 0.018, -0.16, 0.16);
      const targetLeanZ = THREE.MathUtils.clamp(-turnRate * 0.06, -0.14, 0.14);
      const bob = !this.mixer && isGrounded ? Math.abs(Math.cos(this.walkPhase)) * 0.032 * gaitFactor : 0;
      this.externalVisual.rotation.x = THREE.MathUtils.damp(this.externalVisual.rotation.x, targetLeanX, 10, dt);
      this.externalVisual.rotation.z = THREE.MathUtils.damp(this.externalVisual.rotation.z, targetLeanZ, 10, dt);
      this.externalVisual.position.y = THREE.MathUtils.damp(this.externalVisual.position.y, bob, 14, dt);
      return;
    }

    const eventProgress = this.animationEvent
      ? this.animationEventTime / EVENT_DURATIONS[this.animationEvent]
      : 0;
    const eventFadeIn = smoothstep01(eventProgress / 0.2);
    const eventFadeOut = 1 - smoothstep01((eventProgress - 0.68) / 0.32);
    const eventWeight = this.animationEvent ? eventFadeIn * eventFadeOut : 0;
    const interactionWeight =
      this.animationEvent === 'interaction' ||
      this.animationEvent === 'pickup' ||
      this.animationEvent === 'magnet' ||
      this.animationEvent === 'chrono'
        ? eventWeight
        : 0;
    const pickupWeight = this.animationEvent === 'pickup' ? eventWeight : 0;
    const chronoWeight = this.animationEvent === 'chrono' ? eventWeight : 0;
    const awakeningWeight = this.animationEvent === 'awakening' ? eventWeight : 0;
    const victoryWeight = this.animationEvent === 'victory' ? eventWeight : 0;
    const landingWeight = this.animationEvent === 'landing' ? eventWeight : 0;
    const magnetWeight = this.animationEvent === 'magnet' ? eventWeight : 0;
    const tetherWeight = this.animationEvent === 'tether' ? eventWeight : 0;
    const pulseWeight = this.animationEvent === 'pulse' ? eventWeight : 0;
    const scanWeight = this.animationEvent === 'scan' ? eventWeight : 0;
    const anchorWeight = this.animationEvent === 'anchor' ? eventWeight : 0;
    const takeoffWeight = !isGrounded ? 1 - smoothstep01(this.airborneTime / 0.22) : 0;

    const stride = isGrounded ? Math.sin(this.walkPhase) * 0.58 * gaitFactor : 0;
    const bounce = isGrounded
      ? Math.abs(Math.cos(this.walkPhase)) * 0.04 * gaitFactor +
        Math.sin(elapsed * 2.4) * 0.011 * (1 - gaitFactor)
      : 0;

    const dampLambda = 14;
    const landingCrouch = pickupWeight * 0.34 + landingWeight * 0.32;
    this.leftLegPivot.rotation.x = THREE.MathUtils.damp(
      this.leftLegPivot.rotation.x,
      (isGrounded ? stride : -0.38) + landingCrouch,
      dampLambda,
      dt
    );
    this.rightLegPivot.rotation.x = THREE.MathUtils.damp(
      this.rightLegPivot.rotation.x,
      (isGrounded ? -stride : 0.24) + landingCrouch,
      dampLambda,
      dt
    );

    const leftKneeBend = isGrounded
      ? Math.max(0, -Math.cos(this.walkPhase) * 0.42 * gaitFactor) + landingCrouch
      : 0.2 + takeoffWeight * 0.28;
    const rightKneeBend = isGrounded
      ? Math.max(0, Math.cos(this.walkPhase) * 0.42 * gaitFactor) + landingCrouch
      : 0.18 + takeoffWeight * 0.3;
    this.leftShinPivot.rotation.x = THREE.MathUtils.damp(this.leftShinPivot.rotation.x, leftKneeBend, 14, dt);
    this.rightShinPivot.rotation.x = THREE.MathUtils.damp(this.rightShinPivot.rotation.x, rightKneeBend, 14, dt);

    const baseLeftArmX = isGrounded ? -stride * 0.78 : -0.82;
    const baseRightArmX = isGrounded ? stride * 0.78 : -0.82;
    const gestureReach = interactionWeight * 0.92 + magnetWeight * 0.48 + tetherWeight * 0.96 + pulseWeight * 0.38 + scanWeight * 0.45 + anchorWeight * 0.52;
    const rightArmTarget =
      baseRightArmX -
      gestureReach -
      pickupWeight * 0.38 -
      chronoWeight * 0.52 -
      this.carryBlend * 0.34 -
      victoryWeight * 0.58 -
      landingWeight * 0.22 +
      awakeningWeight * 0.24 -
      takeoffWeight * 0.24;
    const leftArmTarget =
      baseLeftArmX -
      tetherWeight * 0.42 -
      pulseWeight * 0.38 -
      scanWeight * 0.22 -
      anchorWeight * 0.52 -
      chronoWeight * 0.48 -
      this.carryBlend * 0.28 -
      victoryWeight * 0.52 +
      awakeningWeight * 0.2 -
      takeoffWeight * 0.24;
    this.leftArmPivot.rotation.x = THREE.MathUtils.damp(this.leftArmPivot.rotation.x, leftArmTarget, dampLambda, dt);
    this.rightArmPivot.rotation.x = THREE.MathUtils.damp(this.rightArmPivot.rotation.x, rightArmTarget, dampLambda, dt);

    const leftElbowBend =
      (isGrounded ? -0.22 - Math.max(0, -stride) * 0.35 : -0.55) -
      chronoWeight * 0.4 -
      tetherWeight * 0.24 -
      pulseWeight * 0.3 -
      scanWeight * 0.45 -
      anchorWeight * 0.48 -
      this.carryBlend * 0.42 -
      victoryWeight * 0.3;
    const rightElbowBend =
      (isGrounded ? -0.22 - Math.max(0, stride) * 0.35 : -0.55) -
      interactionWeight * 0.6 -
      pickupWeight * 0.72 -
      magnetWeight * 0.55 -
      tetherWeight * 0.18 -
      pulseWeight * 0.3 -
      scanWeight * 0.65 -
      anchorWeight * 0.48 -
      chronoWeight * 0.35 -
      this.carryBlend * 0.42 -
      victoryWeight * 0.3;
    this.leftForearmPivot.rotation.x = THREE.MathUtils.damp(this.leftForearmPivot.rotation.x, leftElbowBend, 12, dt);
    this.rightForearmPivot.rotation.x = THREE.MathUtils.damp(this.rightForearmPivot.rotation.x, rightElbowBend, 12, dt);

    const targetArmZ = isGrounded ? 0.14 : 0.44;
    this.leftArmPivot.rotation.z = THREE.MathUtils.damp(
      this.leftArmPivot.rotation.z,
      -targetArmZ - chronoWeight * 0.32 - victoryWeight * 0.2 - pulseWeight * 0.36 - scanWeight * 0.16 - anchorWeight * 0.46,
      10,
      dt
    );
    this.rightArmPivot.rotation.z = THREE.MathUtils.damp(
      this.rightArmPivot.rotation.z,
      targetArmZ + chronoWeight * 0.32 + victoryWeight * 0.2 + pulseWeight * 0.36 + scanWeight * 0.16 + anchorWeight * 0.46,
      10,
      dt
    );

    const targetLeanX = isGrounded
      ? moveFactor * (0.1 + runFactor * 0.12) +
        this.carryBlend * 0.035 +
        pickupWeight * 0.12 +
        tetherWeight * 0.18 +
        landingWeight * 0.1 -
        chronoWeight * 0.08 -
        pulseWeight * 0.08 -
        scanWeight * 0.05 -
        anchorWeight * 0.09 -
        victoryWeight * 0.06
      : THREE.MathUtils.clamp(-verticalVelocity * 0.024, -0.22, 0.22) - takeoffWeight * 0.1 + tetherWeight * 0.18;
    const targetLeanZ = THREE.MathUtils.clamp(-turnRate * 0.075, -0.18, 0.18);
    this.bodyPivot.rotation.x = THREE.MathUtils.damp(this.bodyPivot.rotation.x, targetLeanX, 10, dt);
    this.bodyPivot.rotation.z = THREE.MathUtils.damp(this.bodyPivot.rotation.z, targetLeanZ, 10, dt);
    const targetBodyY =
      bounce -
      landingCrouch * 0.16 +
      awakeningWeight * 0.045 +
      pulseWeight * 0.055 +
      anchorWeight * 0.06 +
      victoryWeight * Math.max(0, Math.sin(eventProgress * Math.PI * 3)) * 0.06;
    this.bodyPivot.position.y = THREE.MathUtils.damp(this.bodyPivot.position.y, targetBodyY, 14, dt);

    const scanSweepYaw = scanWeight * Math.sin(eventProgress * Math.PI * 2) * 0.34;
    const idleLookY = gaitFactor < 0.08 ? Math.sin(elapsed * 0.85) * 0.16 : 0;
    const headBob = Math.sin(elapsed * 2.4) * 0.025 * (1 - gaitFactor);
    this.headPivot.rotation.y = THREE.MathUtils.damp(
      this.headPivot.rotation.y,
      idleLookY + turnRate * 0.06 + scanSweepYaw,
      10,
      dt
    );
    this.headPivot.rotation.x = THREE.MathUtils.damp(
      this.headPivot.rotation.x,
      headBob +
        (isGrounded ? -moveFactor * 0.05 : THREE.MathUtils.clamp(verticalVelocity * 0.02, -0.2, 0.15)) +
        pickupWeight * 0.28 -
        tetherWeight * 0.16 -
        chronoWeight * 0.14 -
        pulseWeight * 0.12 -
        scanWeight * 0.08 -
        anchorWeight * 0.12 -
        victoryWeight * 0.1,
      10,
      dt
    );

    this.antennaPivot.rotation.x = THREE.MathUtils.damp(
      this.antennaPivot.rotation.x,
      -moveFactor * 0.36 + Math.sin(elapsed * 5.2) * 0.05 + scanWeight * 0.25 + anchorWeight * 0.22 + tetherWeight * 0.28,
      8,
      dt
    );

    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) {
      this.blinkProgress += dt * 7.5;
      if (this.blinkProgress >= Math.PI) {
        this.blinkProgress = 0;
        this.blinkTimer = 2.6 + Math.random() * 2.8;
      }
    }
    const blinkScaleY = this.blinkTimer <= 0 ? Math.max(0.12, Math.cos(this.blinkProgress) ** 2) : 1;
    const excitedScale = this.interactPulse > 0 || scanWeight > 0 || anchorWeight > 0 || tetherWeight > 0 ? 1 + Math.max(this.interactPulse * 0.24, scanWeight * 0.28, anchorWeight * 0.3, tetherWeight * 0.26) : 1;
    this.leftEye.scale.set(excitedScale, blinkScaleY * excitedScale, 1);
    this.rightEye.scale.set(excitedScale, blinkScaleY * excitedScale, 1);

    const totalBoost = this.interactPulse + this.unlockChargeBoost + pulseWeight * 1.4 + scanWeight * 1.35 + anchorWeight * 1.5 + tetherWeight * 1.35;
    const coreIntensity = 1.9 + Math.sin(elapsed * 3.0) * 0.3 + totalBoost * 2.2;
    this.coreMat.emissiveIntensity = coreIntensity;
    this.coreLight.intensity = 0.75 + totalBoost * 1.25;
    this.coreLight.distance = 3.2 + this.unlockChargeBoost * 2.8;
    this.eyeMat.emissiveIntensity = 2.2 + totalBoost * 1.45 + scanWeight * 1.8;
    this.chestCore.scale.setScalar(1 + totalBoost * 0.15);
    this.antennaTip.scale.setScalar(1 + totalBoost * 0.28 + scanWeight * 0.32);
  }

  public updateContactShadow(heightAboveGround: number) {
    const t = THREE.MathUtils.clamp(1 - heightAboveGround / 3.5, 0.15, 1);
    this.contactShadow.position.y = -heightAboveGround + 0.02;
    this.contactShadow.scale.setScalar(0.65 + 0.35 * t);
    (this.contactShadow.material as THREE.MeshBasicMaterial).opacity = 0.72 * t;
  }

  public dispose() {
    this.disposed = true;
    if (this.mixer && this.externalInstance) {
      this.mixer.stopAllAction();
      this.mixer.uncacheRoot(this.externalInstance.group);
    }
    this.mixer = null;
    this.externalInstance?.dispose();
    this.externalInstance = null;

    this.geometries.forEach((g) => g.dispose());
    this.localMaterials.forEach((m) => m.dispose());
    this.localTextures.forEach((t) => t.dispose());
  }
}
