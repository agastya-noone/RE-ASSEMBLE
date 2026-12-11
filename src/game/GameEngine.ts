import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createWorldMaterials } from './materials';
import { CollisionWorld, groundHeightAt, PLAYABLE_BOUNDS } from './physics';
import { RobotCharacter } from './RobotCharacter';
import { SoundEffects } from './sound';
import type { GameHudState, InteractableTarget } from './types';
import { buildAbandonedWorld } from './WorldBuilder';

// Pre-allocated math helpers for zero GC pressure in the render loop
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _moveDir = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _desiredCamPos = new THREE.Vector3();
const _currentCamPos = new THREE.Vector3();
const _currentLookTarget = new THREE.Vector3();
const _probePos = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const testCanvas = document.createElement('canvas');
    const gl = testCanvas.getContext('webgl2') || testCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function shortestAngleDiff(current: number, target: number): number {
  let diff = (target - current) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

export class GameEngine {
  private readonly container: HTMLElement;
  private readonly onHudUpdate: (state: GameHudState) => void;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly isSoftwareGl: boolean;
  private readonly materials: ReturnType<typeof createWorldMaterials>;
  private readonly collisions = new CollisionWorld();
  private readonly robot: RobotCharacter;
  private readonly world: ReturnType<typeof buildAbandonedWorld>;
  private readonly sound = new SoundEffects();
  private readonly clock = new THREE.Clock();

  private readonly envRT: THREE.WebGLRenderTarget;

  private frameId = 0;
  private disposed = false;

  // Input state
  private readonly keys: Record<string, boolean> = {};
  private pointerLocked = false;
  private isDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private hasInteractedOnce = false;

  // Player physics state
  private readonly playerPos = new THREE.Vector3(0, groundHeightAt(0, 18) + 0.35, 18);
  private readonly playerVel = new THREE.Vector3(0, 0, 0);
  private playerYaw = Math.PI; // Facing -Z (north toward The Origin)
  private isGrounded = true;
  private coyoteTimer = 0;
  private jumpQueued = false;
  private outOfBounds = false;

  // Camera state
  private camYaw = 0; // 0 => camera sits at +Z looking toward -Z
  private camPitch = 0.34;
  private readonly camDist = 5.6;

  // Interaction & UI state
  private activeLog: { title: string; text: string } | null = null;
  private logTimer = 0;
  private lastHudPush = 0;
  private lastNearbyId: string | null = null;
  private webglError: string | null = null;

  public constructor(container: HTMLElement, onHudUpdate: (state: GameHudState) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.isSoftwareGl = detectSoftwareWebGL();

    // Scene & Horizon-matched Atmospheric Fog
    const skyColor = new THREE.Color(0x6d8998);
    this.scene = new THREE.Scene();
    this.scene.background = skyColor;
    this.scene.fog = new THREE.FogExp2(0x6d8998, 0.0115);

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(58, width / height, 0.15, 320);

    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      this.webglError = 'WebGL is unavailable in this browser environment.';
      this.pushHudState(true);
      throw new Error(this.webglError);
    }

    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.outline = 'none';
    this.container.appendChild(this.renderer.domElement);

    // Mandatory studio environment reflection (RoomEnvironment)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRT = pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRT.texture;
    roomEnv.dispose();
    pmrem.dispose();

    // Lighting rig: warm directional sun + cool hemisphere sky/ground + subtle Origin rim
    this.setupLighting();

    // Procedural materials, world, and articulated robot
    this.materials = createWorldMaterials(this.renderer);
    this.world = buildAbandonedWorld(this.materials, this.collisions);
    this.scene.add(this.world.group);

    this.robot = new RobotCharacter(this.materials);
    this.robot.root.position.copy(this.playerPos);
    this.robot.root.rotation.y = this.playerYaw;
    this.scene.add(this.robot.root);

    // Initialize smooth camera start behind the robot facing The Origin
    this.computeDesiredCamera(_currentLookTarget, _currentCamPos);
    this.camera.position.copy(_currentCamPos);
    this.camera.lookAt(_currentLookTarget);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.pushHudState(true);
    this.clock.start();
    this.startLoop();
  }

  private setupLighting() {
    // Cool overcast-teal sky vs mossy earth hemisphere fill
    const hemi = new THREE.HemisphereLight(0xbbe0f2, 0x3b483d, 0.85);
    hemi.position.set(0, 60, 0);
    this.scene.add(hemi);

    // Warm golden-afternoon directional key light casting crisp soft shadows
    const sun = new THREE.DirectionalLight(0xffe6c2, 1.85);
    sun.position.set(42, 68, 34);
    sun.castShadow = !this.isSoftwareGl;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    sun.shadow.camera.near = 5;
    sun.shadow.camera.far = 190;
    const d = 62;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.025;
    this.scene.add(sun);

    // Cool northern rim light coming from The Origin direction
    const rim = new THREE.DirectionalLight(0x6bdcff, 0.55);
    rim.position.set(-15, 32, -85);
    this.scene.add(rim);
  }

  private bindEvents() {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
    document.addEventListener('mousemove', this.handleMouseMove);
    window.addEventListener('mouseup', this.handleMouseUp);

    const canvas = this.renderer.domElement;
    canvas.addEventListener('mousedown', this.handleCanvasMouseDown);
    canvas.addEventListener('webglcontextlost', this.handleContextLost);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored);
  }

  private unbindEvents() {
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
    document.removeEventListener('mousemove', this.handleMouseMove);
    window.removeEventListener('mouseup', this.handleMouseUp);

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('mousedown', this.handleCanvasMouseDown);
    canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);
  }

  private handleResize = () => {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  };

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.webglError = 'WebGL rendering context was interrupted. Attempting recovery...';
    this.pushHudState(true);
  };

  private handleContextRestored = () => {
    this.webglError = null;
    this.pushHudState(true);
  };

  private handleWindowBlur = () => {
    for (const k of Object.keys(this.keys)) {
      this.keys[k] = false;
    }
    this.isDragging = false;
  };

  private handlePointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    if (this.pointerLocked) {
      this.hasInteractedOnce = true;
    }
    this.pushHudState(true);
  };

  private handleCanvasMouseDown = (e: MouseEvent) => {
    if (e.button !== 0) return;
    this.hasInteractedOnce = true;
    this.isDragging = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;

    if (!this.pointerLocked && this.renderer.domElement.requestPointerLock) {
      try {
        const res = this.renderer.domElement.requestPointerLock() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') {
          res.catch(() => {
            // Pointer lock may be blocked in some embedded frames; drag fallback handles rotation seamlessly.
          });
        }
      } catch {
        // Ignore if pointer lock is restricted
      }
    }
    this.pushHudState(true);
  };

  private handleMouseUp = () => {
    this.isDragging = false;
  };

  private handleMouseMove = (e: MouseEvent) => {
    let dx = 0;
    let dy = 0;
    if (this.pointerLocked) {
      dx = e.movementX;
      dy = e.movementY;
    } else if (this.isDragging) {
      dx = e.clientX - this.lastPointerX;
      dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    } else {
      return;
    }

    const sensitivity = 0.0028;
    this.camYaw -= dx * sensitivity;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * sensitivity, -0.08, 1.08);
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      e.preventDefault();
    }

    if (!this.keys[e.code]) {
      if (e.code === 'Space') {
        this.jumpQueued = true;
      } else if (e.code === 'KeyE') {
        this.triggerInteraction();
      } else if (e.code === 'KeyR') {
        this.restartPlayer();
      }
    }

    this.keys[e.code] = true;
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys[e.code] = false;
  };

  public requestPointerLock() {
    this.hasInteractedOnce = true;
    try {
      const res = this.renderer.domElement.requestPointerLock?.() as unknown as Promise<void> | undefined;
      if (res && typeof res.catch === 'function') {
        res.catch(() => {});
      }
    } catch {
      // Fallback drag still works
    }
    this.pushHudState(true);
  }

  public toggleSound(): boolean {
    this.sound.enabled = !this.sound.enabled;
    this.pushHudState(true);
    return this.sound.enabled;
  }

  public restartPlayer() {
    this.playerPos.set(0, groundHeightAt(0, 18) + 0.35, 18);
    this.playerVel.set(0, 0, 0);
    this.playerYaw = Math.PI;
    this.camYaw = 0;
    this.camPitch = 0.34;
    this.isGrounded = true;
    this.outOfBounds = false;
    this.jumpQueued = false;
    this.computeDesiredCamera(_currentLookTarget, _currentCamPos);
    this.camera.position.copy(_currentCamPos);
    this.camera.lookAt(_currentLookTarget);
    this.pushHudState(true);
  }

  public dismissLog() {
    this.activeLog = null;
    this.logTimer = 0;
    this.pushHudState(true);
  }

  private getNearestInteractable(): InteractableTarget | null {
    let best: InteractableTarget | null = null;
    let bestDistSq = Infinity;
    for (let i = 0; i < this.world.interactables.length; i++) {
      const item = this.world.interactables[i];
      const dSq = this.playerPos.distanceToSquared(item.position);
      if (dSq <= item.radius * item.radius && dSq < bestDistSq) {
        best = item;
        bestDistSq = dSq;
      }
    }
    return best;
  }

  private triggerInteraction() {
    const target = this.getNearestInteractable();
    if (!target) return;

    target.activated = true;
    target.onActivate?.();
    this.robot.triggerInteractPulse();
    this.sound.playInteract();

    this.activeLog = {
      title: target.title,
      text: target.description,
    };
    this.logTimer = 7.5;
    this.pushHudState(true);
  }

  private computeDesiredCamera(outTarget: THREE.Vector3, outPos: THREE.Vector3) {
    outTarget.set(this.playerPos.x, this.playerPos.y + 1.15, this.playerPos.z);

    const horizDist = Math.cos(this.camPitch) * this.camDist;
    const vertDist = Math.sin(this.camPitch) * this.camDist;

    let desiredDist = this.camDist;
    const dirX = Math.sin(this.camYaw) * Math.cos(this.camPitch);
    const dirY = Math.sin(this.camPitch);
    const dirZ = Math.cos(this.camYaw) * Math.cos(this.camPitch);

    // Pull camera forward slightly if obstructed by large box colliders (pillars/gate)
    const steps = 6;
    for (let s = 1; s <= steps; s++) {
      const frac = (s / steps) * this.camDist;
      _probePos.set(
        outTarget.x + dirX * frac,
        outTarget.y + dirY * frac,
        outTarget.z + dirZ * frac
      );
      for (let i = 0; i < this.collisions.boxes.length; i++) {
        const b = this.collisions.boxes[i];
        if (
          _probePos.x > b.minX - 0.25 &&
          _probePos.x < b.maxX + 0.25 &&
          _probePos.y > b.minY &&
          _probePos.y < b.maxY + 0.2 &&
          _probePos.z > b.minZ - 0.25 &&
          _probePos.z < b.maxZ + 0.25
        ) {
          desiredDist = Math.min(desiredDist, Math.max(1.8, frac - 0.35));
          break;
        }
      }
    }

    const scale = desiredDist / this.camDist;
    outPos.set(
      outTarget.x + Math.sin(this.camYaw) * horizDist * scale,
      outTarget.y + vertDist * scale,
      outTarget.z + Math.cos(this.camYaw) * horizDist * scale
    );

    // Prevent camera from passing through the ground
    const minGroundCamY = groundHeightAt(outPos.x, outPos.z) + 0.55;
    if (outPos.y < minGroundCamY) {
      outPos.y = minGroundCamY;
    }
  }

  private stepSimulation(dt: number, elapsed: number) {
    // 1. Determine camera-relative movement vector on XZ plane
    _forward.set(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw)).normalize();
    _right.set(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw)).normalize();

    let inputForward = 0;
    let inputRight = 0;
    if (this.keys['KeyW'] || this.keys['ArrowUp']) inputForward += 1;
    if (this.keys['KeyS'] || this.keys['ArrowDown']) inputForward -= 1;
    if (this.keys['KeyD'] || this.keys['ArrowRight']) inputRight += 1;
    if (this.keys['KeyA'] || this.keys['ArrowLeft']) inputRight -= 1;

    _moveDir.set(0, 0, 0);
    _moveDir.addScaledVector(_forward, inputForward);
    _moveDir.addScaledVector(_right, inputRight);

    const hasInput = _moveDir.lengthSq() > 0.001;
    if (hasInput) {
      _moveDir.normalize();
    }

    // 2. Smooth acceleration & deceleration
    const maxSpeed = 7.4;
    const accel = this.isGrounded ? 15 : 6.5;
    const targetVx = hasInput ? _moveDir.x * maxSpeed : 0;
    const targetVz = hasInput ? _moveDir.z * maxSpeed : 0;

    this.playerVel.x = THREE.MathUtils.damp(this.playerVel.x, targetVx, accel, dt);
    this.playerVel.z = THREE.MathUtils.damp(this.playerVel.z, targetVz, accel, dt);

    // 3. Jumping & gravity
    if (this.isGrounded) {
      this.coyoteTimer = 0.11;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    if (this.jumpQueued) {
      if (this.coyoteTimer > 0 && !this.outOfBounds) {
        this.playerVel.y = 8.8;
        this.isGrounded = false;
        this.coyoteTimer = 0;
        this.sound.playJump();
      }
      this.jumpQueued = false;
    }

    this.playerVel.y -= 23.0 * dt;
    this.playerVel.y = Math.max(-28, this.playerVel.y);

    // 4. Integrate position & resolve collisions
    this.playerPos.x += this.playerVel.x * dt;
    this.playerPos.z += this.playerVel.z * dt;
    this.collisions.resolveHorizontal(this.playerPos, 0.42, 1.45);

    this.playerPos.y += this.playerVel.y * dt;

    const supportY = this.collisions.getSupportHeight(this.playerPos.x, this.playerPos.z, this.playerPos.y, 0.42);
    const wasGrounded = this.isGrounded;

    if (this.playerPos.y <= supportY + 0.02 && this.playerVel.y <= 0) {
      if (!wasGrounded && this.playerVel.y < -3.5) {
        this.sound.playLand();
      }
      this.playerPos.y = supportY;
      this.playerVel.y = 0;
      this.isGrounded = true;
    } else if (this.playerPos.y > supportY + 0.08) {
      this.isGrounded = false;
    }

    // Out-of-bounds check (fell off plateau chasm or far outside playable perimeter)
    const outsideHorizontal =
      this.playerPos.x < PLAYABLE_BOUNDS.minX - 6 ||
      this.playerPos.x > PLAYABLE_BOUNDS.maxX + 6 ||
      this.playerPos.z < PLAYABLE_BOUNDS.minZ - 10 ||
      this.playerPos.z > PLAYABLE_BOUNDS.maxZ + 8;
    const fellIntoAbyss = this.playerPos.y < PLAYABLE_BOUNDS.abyssY;

    if ((fellIntoAbyss || outsideHorizontal) && !this.outOfBounds) {
      this.outOfBounds = true;
      this.pushHudState(true);
    }

    // 5. Smooth character facing toward velocity / input direction
    const horizSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
    let turnRate = 0;
    if (hasInput) {
      const targetYaw = Math.atan2(_moveDir.x, _moveDir.z);
      const diff = shortestAngleDiff(this.playerYaw, targetYaw);
      const prevYaw = this.playerYaw;
      this.playerYaw += diff * (1 - Math.exp(-12 * dt));
      turnRate = (this.playerYaw - prevYaw) / Math.max(dt, 0.001);
    }

    this.robot.root.position.copy(this.playerPos);
    this.robot.root.rotation.y = this.playerYaw;
    this.robot.update(dt, elapsed, horizSpeed, this.playerVel.y, this.isGrounded, turnRate, () => {
      this.sound.playStep(0.92 + Math.random() * 0.16);
    });
    this.robot.updateContactShadow(Math.max(0, this.playerPos.y - supportY));

    // 6. Smooth third-person camera follow
    this.computeDesiredCamera(_lookTarget, _desiredCamPos);
    const camDamp = 10.5;
    _currentCamPos.x = THREE.MathUtils.damp(_currentCamPos.x, _desiredCamPos.x, camDamp, dt);
    _currentCamPos.y = THREE.MathUtils.damp(_currentCamPos.y, _desiredCamPos.y, camDamp, dt);
    _currentCamPos.z = THREE.MathUtils.damp(_currentCamPos.z, _desiredCamPos.z, camDamp, dt);

    // Hard ground clamp after damping so camera never dips into terrain
    const postGroundY = groundHeightAt(_currentCamPos.x, _currentCamPos.z) + 0.45;
    if (_currentCamPos.y < postGroundY) {
      _currentCamPos.y = postGroundY;
    }

    _currentLookTarget.x = THREE.MathUtils.damp(_currentLookTarget.x, _lookTarget.x, 14, dt);
    _currentLookTarget.y = THREE.MathUtils.damp(_currentLookTarget.y, _lookTarget.y, 14, dt);
    _currentLookTarget.z = THREE.MathUtils.damp(_currentLookTarget.z, _lookTarget.z, 14, dt);

    this.camera.position.copy(_currentCamPos);
    this.camera.lookAt(_currentLookTarget);

    // 7. World ambient animation & log fade timer
    this.world.update(elapsed, dt);

    if (this.activeLog && this.logTimer > 0) {
      this.logTimer -= dt;
      if (this.logTimer <= 0) {
        this.activeLog = null;
        this.pushHudState(true);
      }
    }

    // Check nearby interactable changes
    const nearby = this.getNearestInteractable();
    const nearbyId = nearby?.id ?? null;
    if (nearbyId !== this.lastNearbyId || elapsed - this.lastHudPush > 0.25) {
      this.lastNearbyId = nearbyId;
      this.pushHudState(false, nearby);
    }
  }

  private pushHudState(force: boolean, precomputedNearby?: InteractableTarget | null) {
    const now = performance.now() * 0.001;
    if (!force && now - this.lastHudPush < 0.08) return;
    this.lastHudPush = now;

    const nearby = precomputedNearby !== undefined ? precomputedNearby : this.getNearestInteractable();
    const discoveredCount = this.world.interactables.filter((i) => i.activated).length;

    this.onHudUpdate({
      pointerLocked: this.pointerLocked,
      hasInteractedOnce: this.hasInteractedOnce,
      outOfBounds: this.outOfBounds,
      nearbyInteractable: nearby
        ? {
            id: nearby.id,
            label: nearby.label,
            title: nearby.title,
            activated: nearby.activated,
          }
        : null,
      activeLog: this.activeLog,
      discoveredCount,
      totalInteractables: this.world.interactables.length,
      soundEnabled: this.sound.enabled,
      webglError: this.webglError,
    });
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 80);
    }
  }

  private startLoop() {
    const tick = () => {
      if (this.disposed) return;
      const rawDt = this.clock.getDelta();
      // Clamp dt to prevent huge physics steps after tab switch
      const dt = Math.min(rawDt, 0.05);
      const elapsed = this.clock.elapsedTime;

      this.stepSimulation(dt, elapsed);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.frameId = window.setTimeout(tick, 16);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock?.();
    }

    this.unbindEvents();
    this.sound.dispose();
    this.robot.dispose();
    this.world.dispose();
    this.materials.dispose();
    this.envRT.dispose();
    this.renderer.dispose();

    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
