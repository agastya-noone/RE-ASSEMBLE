import * as THREE from 'three';
import type { WorldMaterials } from './materials';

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
  grad.addColorStop(0, 'rgba(8, 12, 16, 0.55)');
  grad.addColorStop(0.55, 'rgba(8, 12, 16, 0.24)');
  grad.addColorStop(1, 'rgba(8, 12, 16, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class RobotCharacter {
  public readonly root = new THREE.Group();
  public readonly bodyPivot = new THREE.Group();
  private readonly headPivot = new THREE.Group();
  private readonly leftArmPivot = new THREE.Group();
  private readonly rightArmPivot = new THREE.Group();
  private readonly leftLegPivot = new THREE.Group();
  private readonly rightLegPivot = new THREE.Group();
  private readonly antennaPivot = new THREE.Group();
  private readonly leftEye: THREE.Mesh;
  private readonly rightEye: THREE.Mesh;
  private readonly chestCore: THREE.Mesh;
  private readonly antennaTip: THREE.Mesh;
  private readonly contactShadow: THREE.Mesh;
  private readonly eyeMat: THREE.MeshStandardMaterial;
  private readonly coreMat: THREE.MeshStandardMaterial;

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly localMaterials: THREE.Material[] = [];
  private readonly localTextures: THREE.Texture[] = [];

  private walkPhase = 0;
  private blinkTimer = 2.4;
  private blinkProgress = 0;
  private interactPulse = 0;
  private lastStepHalfCycle = -1;

  public constructor(mats: WorldMaterials) {
    this.root.name = 'MaintenanceRobot';
    this.eyeMat = mats.robotEyeGlow.clone();
    this.coreMat = mats.robotCoreGlow.clone();
    this.localMaterials.push(this.eyeMat, this.coreMat);

    // Contact shadow plane directly under feet
    const shadowTex = createContactShadowTexture();
    this.localTextures.push(shadowTex);
    const shadowGeo = new THREE.PlaneGeometry(1.15, 1.15);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    });
    this.geometries.push(shadowGeo);
    this.localMaterials.push(shadowMat);
    this.contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    this.contactShadow.position.y = 0.015;
    this.root.add(this.contactShadow);

    // Body pivot at waist height so hops/squashes feel lively
    this.bodyPivot.position.y = 0;
    this.root.add(this.bodyPivot);

    // --- PELVIS & WAIST ---
    const pelvisGeo = new THREE.BoxGeometry(0.42, 0.14, 0.34);
    const waistGeo = new THREE.CylinderGeometry(0.14, 0.16, 0.1, 12);
    const hipAxleGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.5, 10);
    hipAxleGeo.rotateZ(Math.PI / 2);
    this.geometries.push(pelvisGeo, waistGeo, hipAxleGeo);

    const pelvis = new THREE.Mesh(pelvisGeo, mats.robotDarkFrame);
    pelvis.position.y = 0.45;
    pelvis.castShadow = true;
    this.bodyPivot.add(pelvis);

    const hipAxle = new THREE.Mesh(hipAxleGeo, mats.robotCopperJoint);
    hipAxle.position.y = 0.42;
    this.bodyPivot.add(hipAxle);

    const waist = new THREE.Mesh(waistGeo, mats.robotDarkFrame);
    waist.position.y = 0.55;
    this.bodyPivot.add(waist);

    // --- LEGS (Left & Right) ---
    const buildLeg = (side: -1 | 1, pivot: THREE.Group) => {
      pivot.position.set(side * 0.17, 0.42, 0);

      const thighGeo = new THREE.BoxGeometry(0.11, 0.2, 0.12);
      const kneeGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.13, 10);
      kneeGeo.rotateZ(Math.PI / 2);
      const shinGeo = new THREE.BoxGeometry(0.12, 0.18, 0.14);
      const footGeo = new THREE.BoxGeometry(0.16, 0.09, 0.26);
      const toeGeo = new THREE.BoxGeometry(0.14, 0.05, 0.08);
      this.geometries.push(thighGeo, kneeGeo, shinGeo, footGeo, toeGeo);

      const thigh = new THREE.Mesh(thighGeo, mats.robotDarkFrame);
      thigh.position.y = -0.1;
      thigh.castShadow = true;
      pivot.add(thigh);

      const knee = new THREE.Mesh(kneeGeo, mats.robotCopperJoint);
      knee.position.y = -0.2;
      pivot.add(knee);

      const shin = new THREE.Mesh(shinGeo, mats.robotArmor);
      shin.position.set(0, -0.29, 0.01);
      shin.castShadow = true;
      pivot.add(shin);

      const foot = new THREE.Mesh(footGeo, mats.robotDarkFrame);
      foot.position.set(0, -0.375, 0.04);
      foot.castShadow = true;
      pivot.add(foot);

      const toe = new THREE.Mesh(toeGeo, mats.robotArmorAccent);
      toe.position.set(0, -0.395, 0.16);
      pivot.add(toe);

      this.bodyPivot.add(pivot);
    };
    buildLeg(-1, this.leftLegPivot);
    buildLeg(1, this.rightLegPivot);

    // --- TORSO (Beveled extruded shell + chest energy indicator + backpack) ---
    const torsoShape = createRoundedBoxShape(0.56, 0.42, 0.09);
    const torsoGeo = new THREE.ExtrudeGeometry(torsoShape, {
      depth: 0.36,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.035,
      bevelSegments: 2,
    });
    torsoGeo.center();
    this.geometries.push(torsoGeo);

    const torso = new THREE.Mesh(torsoGeo, mats.robotArmor);
    torso.position.set(0, 0.8, 0);
    torso.castShadow = true;
    torso.receiveShadow = true;
    this.bodyPivot.add(torso);

    // Orange chest collar / trim
    const collarGeo = new THREE.BoxGeometry(0.46, 0.07, 0.4);
    this.geometries.push(collarGeo);
    const collar = new THREE.Mesh(collarGeo, mats.robotArmorAccent);
    collar.position.set(0, 0.99, 0);
    collar.castShadow = true;
    this.bodyPivot.add(collar);

    // Chest energy core frame & glowing core
    const coreRingGeo = new THREE.CylinderGeometry(0.115, 0.115, 0.05, 12);
    coreRingGeo.rotateX(Math.PI / 2);
    const coreGlowGeo = new THREE.CylinderGeometry(0.072, 0.072, 0.06, 12);
    coreGlowGeo.rotateX(Math.PI / 2);
    this.geometries.push(coreRingGeo, coreGlowGeo);

    const coreRing = new THREE.Mesh(coreRingGeo, mats.robotDarkFrame);
    coreRing.position.set(0, 0.81, 0.215);
    this.bodyPivot.add(coreRing);

    this.chestCore = new THREE.Mesh(coreGlowGeo, this.coreMat);
    this.chestCore.position.set(0, 0.81, 0.22);
    this.bodyPivot.add(this.chestCore);

    // Backpack power module (on -Z back)
    const packGeo = new THREE.BoxGeometry(0.38, 0.34, 0.18);
    const cellGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.26, 10);
    this.geometries.push(packGeo, cellGeo);

    const pack = new THREE.Mesh(packGeo, mats.robotDarkFrame);
    pack.position.set(0, 0.81, -0.25);
    pack.castShadow = true;
    this.bodyPivot.add(pack);

    const cellL = new THREE.Mesh(cellGeo, mats.robotArmorAccent);
    cellL.position.set(-0.1, 0.82, -0.34);
    this.bodyPivot.add(cellL);

    const cellR = new THREE.Mesh(cellGeo, mats.robotArmorAccent);
    cellR.position.set(0.1, 0.82, -0.34);
    this.bodyPivot.add(cellR);

    // --- ARMS (Left & Right) ---
    const buildArm = (side: -1 | 1, pivot: THREE.Group) => {
      pivot.position.set(side * 0.38, 0.9, 0);

      const shoulderGeo = new THREE.SphereGeometry(0.085, 10, 10);
      const upperArmGeo = new THREE.CylinderGeometry(0.048, 0.044, 0.18, 8);
      const elbowGeo = new THREE.SphereGeometry(0.055, 8, 8);
      const forearmGeo = new THREE.BoxGeometry(0.1, 0.18, 0.1);
      const clawBaseGeo = new THREE.BoxGeometry(0.08, 0.05, 0.09);
      const prongGeo = new THREE.BoxGeometry(0.025, 0.075, 0.045);
      this.geometries.push(shoulderGeo, upperArmGeo, elbowGeo, forearmGeo, clawBaseGeo, prongGeo);

      const shoulder = new THREE.Mesh(shoulderGeo, mats.robotArmorAccent);
      shoulder.castShadow = true;
      pivot.add(shoulder);

      const upperArm = new THREE.Mesh(upperArmGeo, mats.robotDarkFrame);
      upperArm.position.y = -0.12;
      upperArm.castShadow = true;
      pivot.add(upperArm);

      const elbow = new THREE.Mesh(elbowGeo, mats.robotCopperJoint);
      elbow.position.y = -0.22;
      pivot.add(elbow);

      const forearm = new THREE.Mesh(forearmGeo, mats.robotArmor);
      forearm.position.set(0, -0.33, 0.02);
      forearm.castShadow = true;
      pivot.add(forearm);

      const clawBase = new THREE.Mesh(clawBaseGeo, mats.robotDarkFrame);
      clawBase.position.set(0, -0.44, 0.03);
      pivot.add(clawBase);

      const prongA = new THREE.Mesh(prongGeo, mats.robotCopperJoint);
      prongA.position.set(0, -0.49, 0.06);
      pivot.add(prongA);

      const prongB = new THREE.Mesh(prongGeo, mats.robotCopperJoint);
      prongB.position.set(0, -0.49, 0.0);
      pivot.add(prongB);

      this.bodyPivot.add(pivot);
    };
    buildArm(-1, this.leftArmPivot);
    buildArm(1, this.rightArmPivot);

    // --- HEAD & EXPRESSIVE VISOR ---
    const neckGeo = new THREE.CylinderGeometry(0.09, 0.11, 0.11, 10);
    this.geometries.push(neckGeo);
    const neck = new THREE.Mesh(neckGeo, mats.robotDarkFrame);
    neck.position.set(0, 1.07, 0);
    this.bodyPivot.add(neck);

    this.headPivot.position.set(0, 1.24, 0.02);
    this.bodyPivot.add(this.headPivot);

    const headShape = createRoundedBoxShape(0.62, 0.36, 0.1);
    const headGeo = new THREE.ExtrudeGeometry(headShape, {
      depth: 0.42,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.035,
      bevelSegments: 2,
    });
    headGeo.center();
    this.geometries.push(headGeo);

    const headShell = new THREE.Mesh(headGeo, mats.robotArmor);
    headShell.castShadow = true;
    headShell.receiveShadow = true;
    this.headPivot.add(headShell);

    // Side sensor ear pods
    const earGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.07, 12);
    earGeo.rotateZ(Math.PI / 2);
    this.geometries.push(earGeo);
    const earL = new THREE.Mesh(earGeo, mats.robotArmorAccent);
    earL.position.set(-0.35, 0, -0.02);
    this.headPivot.add(earL);
    const earR = new THREE.Mesh(earGeo, mats.robotArmorAccent);
    earR.position.set(0.35, 0, -0.02);
    this.headPivot.add(earR);

    // Glossy recessed visor
    const visorShape = createRoundedBoxShape(0.5, 0.24, 0.06);
    const visorGeo = new THREE.ExtrudeGeometry(visorShape, {
      depth: 0.04,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.01,
      bevelSegments: 1,
    });
    visorGeo.center();
    this.geometries.push(visorGeo);

    const visor = new THREE.Mesh(visorGeo, mats.robotVisorGlass);
    visor.position.set(0, 0, 0.235);
    this.headPivot.add(visor);

    // Expressive glowing eyes
    const eyeGeo = new THREE.CapsuleGeometry(0.038, 0.045, 4, 8);
    this.geometries.push(eyeGeo);

    this.leftEye = new THREE.Mesh(eyeGeo, this.eyeMat);
    this.leftEye.position.set(-0.11, 0.01, 0.265);
    this.headPivot.add(this.leftEye);

    this.rightEye = new THREE.Mesh(eyeGeo, this.eyeMat);
    this.rightEye.position.set(0.11, 0.01, 0.265);
    this.headPivot.add(this.rightEye);

    // Head antenna
    this.antennaPivot.position.set(0.19, 0.2, -0.05);
    const stemGeo = new THREE.CylinderGeometry(0.014, 0.02, 0.24, 8);
    const tipGeo = new THREE.SphereGeometry(0.038, 10, 10);
    this.geometries.push(stemGeo, tipGeo);

    const stem = new THREE.Mesh(stemGeo, mats.robotDarkFrame);
    stem.position.y = 0.12;
    this.antennaPivot.add(stem);

    this.antennaTip = new THREE.Mesh(tipGeo, this.coreMat);
    this.antennaTip.position.y = 0.25;
    this.antennaPivot.add(this.antennaTip);
    this.headPivot.add(this.antennaPivot);
  }

  public triggerInteractPulse() {
    this.interactPulse = 1.0;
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

    // Walk cycle vs idle breathing
    if (isGrounded && moveFactor > 0.05) {
      this.walkPhase += dt * (6.5 + moveFactor * 5.5);
      const halfCycle = Math.floor(this.walkPhase / Math.PI);
      if (halfCycle !== this.lastStepHalfCycle) {
        this.lastStepHalfCycle = halfCycle;
        onFootstep?.();
      }
    } else if (isGrounded) {
      // Gently return walk phase toward neutral
      this.walkPhase += dt * 1.8;
      this.lastStepHalfCycle = -1;
    }

    const stride = isGrounded ? Math.sin(this.walkPhase) * 0.72 * moveFactor : 0;
    const bounce = isGrounded
      ? Math.abs(Math.cos(this.walkPhase)) * 0.045 * moveFactor + Math.sin(elapsed * 2.4) * 0.012 * (1 - moveFactor)
      : 0;

    // Legs & arms swing in opposition
    const targetLeftLeg = isGrounded ? stride : -0.35;
    const targetRightLeg = isGrounded ? -stride : 0.25;
    const targetLeftArm = isGrounded ? -stride * 0.85 : -0.9;
    const targetRightArm = isGrounded ? stride * 0.85 : -0.9;

    const dampLambda = 14;
    this.leftLegPivot.rotation.x = THREE.MathUtils.damp(this.leftLegPivot.rotation.x, targetLeftLeg, dampLambda, dt);
    this.rightLegPivot.rotation.x = THREE.MathUtils.damp(this.rightLegPivot.rotation.x, targetRightLeg, dampLambda, dt);
    this.leftArmPivot.rotation.x = THREE.MathUtils.damp(this.leftArmPivot.rotation.x, targetLeftArm, dampLambda, dt);
    this.rightArmPivot.rotation.x = THREE.MathUtils.damp(this.rightArmPivot.rotation.x, targetRightArm, dampLambda, dt);

    // Slight outward splay on arms when jumping
    const targetArmZ = isGrounded ? 0.12 : 0.42;
    this.leftArmPivot.rotation.z = THREE.MathUtils.damp(this.leftArmPivot.rotation.z, -targetArmZ, 10, dt);
    this.rightArmPivot.rotation.z = THREE.MathUtils.damp(this.rightArmPivot.rotation.z, targetArmZ, 10, dt);

    // Body lean forward when running, tilt slightly into turns
    const targetLeanX = isGrounded ? moveFactor * 0.14 : THREE.MathUtils.clamp(-verticalVelocity * 0.025, -0.22, 0.22);
    const targetLeanZ = THREE.MathUtils.clamp(-turnRate * 0.08, -0.18, 0.18);
    this.bodyPivot.rotation.x = THREE.MathUtils.damp(this.bodyPivot.rotation.x, targetLeanX, 10, dt);
    this.bodyPivot.rotation.z = THREE.MathUtils.damp(this.bodyPivot.rotation.z, targetLeanZ, 10, dt);
    this.bodyPivot.position.y = THREE.MathUtils.damp(this.bodyPivot.position.y, bounce, 14, dt);

    // Cute head bob + subtle curious scan when idle
    const idleLookY = moveFactor < 0.08 ? Math.sin(elapsed * 0.9) * 0.14 : 0;
    const headBob = Math.sin(elapsed * 2.4) * 0.03 * (1 - moveFactor);
    this.headPivot.rotation.y = THREE.MathUtils.damp(this.headPivot.rotation.y, idleLookY + turnRate * 0.06, 8, dt);
    this.headPivot.rotation.x = THREE.MathUtils.damp(
      this.headPivot.rotation.x,
      headBob + (isGrounded ? -moveFactor * 0.06 : THREE.MathUtils.clamp(verticalVelocity * 0.02, -0.2, 0.15)),
      10,
      dt
    );

    // Antenna wobble
    this.antennaPivot.rotation.x = THREE.MathUtils.damp(
      this.antennaPivot.rotation.x,
      -moveFactor * 0.35 + Math.sin(elapsed * 5.2) * 0.06,
      8,
      dt
    );

    // Eye blinking & expression
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) {
      this.blinkProgress += dt * 7.5;
      if (this.blinkProgress >= Math.PI) {
        this.blinkProgress = 0;
        this.blinkTimer = 2.6 + Math.random() * 2.8;
      }
    }
    const blinkScaleY = this.blinkTimer <= 0 ? Math.max(0.12, Math.cos(this.blinkProgress) ** 2) : 1;
    const excitedScale = this.interactPulse > 0 ? 1 + this.interactPulse * 0.25 : 1;
    this.leftEye.scale.set(excitedScale, blinkScaleY * excitedScale, 1);
    this.rightEye.scale.set(excitedScale, blinkScaleY * excitedScale, 1);

    // Energy core & interaction glow pulse
    if (this.interactPulse > 0) {
      this.interactPulse = Math.max(0, this.interactPulse - dt * 2.2);
    }
    const corePulse = 1.6 + Math.sin(elapsed * 3.0) * 0.25 + this.interactPulse * 2.0;
    this.coreMat.emissiveIntensity = corePulse;
    this.eyeMat.emissiveIntensity = 2.1 + this.interactPulse * 1.4;
    this.chestCore.scale.setScalar(1 + this.interactPulse * 0.14);
    this.antennaTip.scale.setScalar(1 + this.interactPulse * 0.25);
  }

  public updateContactShadow(heightAboveGround: number) {
    const t = THREE.MathUtils.clamp(1 - heightAboveGround / 3.5, 0.15, 1);
    this.contactShadow.position.y = -heightAboveGround + 0.02;
    this.contactShadow.scale.setScalar(0.65 + 0.35 * t);
    (this.contactShadow.material as THREE.MeshBasicMaterial).opacity = 0.72 * t;
  }

  public dispose() {
    this.geometries.forEach((g) => g.dispose());
    this.localMaterials.forEach((m) => m.dispose());
    this.localTextures.forEach((t) => t.dispose());
  }
}
