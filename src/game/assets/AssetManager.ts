import * as THREE from 'three';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { MODEL_ASSET_MANIFEST, type ModelAssetId, type ModelAssetSpec } from './AssetManifest';

export type AssetLoadStatus = 'idle' | 'loading' | 'loaded' | 'missing' | 'error';

export interface AssetProgressInfo {
  assetId: string;
  url: string;
  loadedBytes: number;
  totalBytes: number;
  ratio: number;
  status: AssetLoadStatus;
  errorMessage?: string;
}

export interface ModelTransformOptions {
  position?: THREE.Vector3 | [number, number, number];
  rotation?: THREE.Euler | [number, number, number];
  scale?: number | [number, number, number];
  /** Uniformly fit model inside [width, height, depth] bounds */
  targetFit?: [number, number, number];
  /** Uniformly scale model so bounding box height matches targetHeight */
  targetHeight?: number;
  /** Align bounding box min.y to local y = 0 */
  groundBottom?: boolean;
  /** Center bounding box X and Z at local (0, _, 0) */
  centerXZ?: boolean;
  castShadow?: boolean;
  receiveShadow?: boolean;
  envMapIntensity?: number;
}

export interface LoadedModelInstance {
  assetId: string;
  url: string;
  /** Root container with requested position/rotation/scale transforms */
  group: THREE.Group;
  animations: THREE.AnimationClip[];
  boundingBox: THREE.Box3;
  dispose: () => void;
}

export interface MountWithFallbackOptions {
  assetId: ModelAssetId;
  /** Existing procedural 3D group shown immediately (and kept if external asset is missing) */
  fallbackGroup: THREE.Object3D;
  /** Optional transform overrides applied on top of manifest defaults */
  transform?: ModelTransformOptions;
  /** Optional callback invoked when the external GLTF asset has finished mounting */
  onLoaded?: (instance: LoadedModelInstance) => void;
  /** Optional callback invoked if the asset is absent or failed to load */
  onFallback?: (status: AssetLoadStatus, reason?: string) => void;
}

export interface MountedAssetAnchor {
  anchor: THREE.Group;
  promise: Promise<LoadedModelInstance | null>;
}

interface CachedGltfPrototype {
  key: string;
  url: string;
  gltf: GLTF;
  /** Clone of original unscaled prototype scene before instance transforms */
  prototypeScene: THREE.Group;
  animations: THREE.AnimationClip[];
}

const PBR_LINEAR_TEX_KEYS = [
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'aoMap',
  'bumpMap',
  'displacementMap',
  'alphaMap',
] as const;

const PBR_ALL_TEX_KEYS = [
  'map',
  'emissiveMap',
  'envMap',
  ...PBR_LINEAR_TEX_KEYS,
] as const;

const _box = new THREE.Box3();
const _size = new THREE.Vector3();
const _center = new THREE.Vector3();

function isValidGlbHeader(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength < 12) return false;
  const view = new DataView(buffer);
  // Little-endian 'glTF' magic number (0x46546C67)
  return view.getUint32(0, true) === 0x46546c67;
}

function getResourceBasePath(url: string): string {
  const cleanUrl = url.split('?')[0].split('#')[0];
  const lastSlash = cleanUrl.lastIndexOf('/');
  return lastSlash >= 0 ? cleanUrl.slice(0, lastSlash + 1) : '/';
}

function configureMaterialsAndShadows(
  root: THREE.Object3D,
  castShadow: boolean,
  receiveShadow: boolean,
  envMapIntensity?: number
) {
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    obj.castShadow = castShadow;
    obj.receiveShadow = receiveShadow;

    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (!mat) continue;

      if (mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshPhysicalMaterial) {
        if (envMapIntensity !== undefined) {
          mat.envMapIntensity = envMapIntensity;
        }
        if (mat.map && mat.map.colorSpace === THREE.NoColorSpace) {
          mat.map.colorSpace = THREE.SRGBColorSpace;
          mat.map.needsUpdate = true;
        }
        if (mat.emissiveMap && mat.emissiveMap.colorSpace === THREE.NoColorSpace) {
          mat.emissiveMap.colorSpace = THREE.SRGBColorSpace;
          mat.emissiveMap.needsUpdate = true;
        }
        for (const key of PBR_LINEAR_TEX_KEYS) {
          const tex = mat[key];
          if (tex && tex.colorSpace !== THREE.NoColorSpace) {
            tex.colorSpace = THREE.NoColorSpace;
            tex.needsUpdate = true;
          }
        }
        mat.needsUpdate = true;
      }
    }
  });
}

function disposeObjectSubtree(root: THREE.Object3D, disposeTextures: boolean) {
  const disposedGeos = new Set<THREE.BufferGeometry>();
  const disposedMats = new Set<THREE.Material>();
  const disposedTexs = new Set<THREE.Texture>();

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if (obj.geometry && !disposedGeos.has(obj.geometry)) {
        disposedGeos.add(obj.geometry);
        obj.geometry.dispose();
      }
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (!mat || disposedMats.has(mat)) continue;
        disposedMats.add(mat);

        if (disposeTextures) {
          const record = mat as unknown as Record<string, unknown>;
          for (const key of PBR_ALL_TEX_KEYS) {
            const tex = record[key];
            if (tex instanceof THREE.Texture && !disposedTexs.has(tex)) {
              disposedTexs.add(tex);
              tex.dispose();
            }
          }
        }
        mat.dispose();
      }
    }
  });
}

export class AssetManager {
  private readonly loadingManager: THREE.LoadingManager;
  private readonly gltfLoader: GLTFLoader;
  private dracoLoader: DRACOLoader | null = null;
  private readonly cache = new Map<string, CachedGltfPrototype>();
  private readonly inFlight = new Map<string, Promise<CachedGltfPrototype | null>>();
  private readonly statuses = new Map<string, AssetProgressInfo>();
  private readonly progressListeners = new Set<(info: AssetProgressInfo) => void>();
  private readonly activeInstances = new Set<LoadedModelInstance>();
  private readonly abortController = new AbortController();
  private disposed = false;

  public constructor(options?: { dracoDecoderPath?: string }) {
    this.loadingManager = new THREE.LoadingManager();
    this.loadingManager.onError = (url) => {
      const current = this.findStatusByUrl(url);
      if (current && current.status === 'loading') {
        this.updateStatus({
          ...current,
          status: 'error',
          errorMessage: `Failed to resolve sub-resource: ${url}`,
        });
      }
    };

    this.gltfLoader = new GLTFLoader(this.loadingManager);
    if (options?.dracoDecoderPath) {
      this.dracoLoader = new DRACOLoader(this.loadingManager);
      this.dracoLoader.setDecoderPath(options.dracoDecoderPath);
      this.gltfLoader.setDRACOLoader(this.dracoLoader);
    }
  }

  public onProgress(listener: (info: AssetProgressInfo) => void): () => void {
    this.progressListeners.add(listener);
    return () => {
      this.progressListeners.delete(listener);
    };
  }

  public getStatus(assetIdOrUrl: string): AssetProgressInfo | undefined {
    return this.statuses.get(assetIdOrUrl);
  }

  public getAllStatuses(): AssetProgressInfo[] {
    return Array.from(this.statuses.values());
  }

  private findStatusByUrl(url: string): AssetProgressInfo | undefined {
    for (const info of this.statuses.values()) {
      if (info.url === url) return info;
    }
    return undefined;
  }

  private updateStatus(info: AssetProgressInfo) {
    this.statuses.set(info.assetId, info);
    for (const listener of this.progressListeners) {
      listener(info);
    }
  }

  private resolveSpec(idOrUrl: ModelAssetId | string): { key: string; url: string; spec?: ModelAssetSpec } {
    if (idOrUrl in MODEL_ASSET_MANIFEST) {
      const spec = MODEL_ASSET_MANIFEST[idOrUrl as ModelAssetId];
      return { key: spec.id, url: spec.url, spec };
    }
    return { key: idOrUrl, url: idOrUrl };
  }

  /**
   * Loads and caches a .glb or .gltf asset cleanly.
   * Returns null (without throwing) when the asset file is not yet present on disk.
   */
  public async loadPrototype(idOrUrl: ModelAssetId | string): Promise<CachedGltfPrototype | null> {
    if (this.disposed) return null;
    const { key, url } = this.resolveSpec(idOrUrl);

    const existing = this.cache.get(key);
    if (existing) {
      return existing;
    }

    const pending = this.inFlight.get(key);
    if (pending) {
      return pending;
    }

    const loadPromise = this.fetchAndParseAsset(key, url).finally(() => {
      this.inFlight.delete(key);
    });

    this.inFlight.set(key, loadPromise);
    return loadPromise;
  }

  private async fetchAndParseAsset(key: string, url: string): Promise<CachedGltfPrototype | null> {
    this.updateStatus({
      assetId: key,
      url,
      loadedBytes: 0,
      totalBytes: 0,
      ratio: 0,
      status: 'loading',
    });

    let fetchTimer: ReturnType<typeof setTimeout> | undefined;
    let onParentAbort: (() => void) | null = null;
    try {
      const requestController = new AbortController();
      onParentAbort = () => requestController.abort();
      this.abortController.signal.addEventListener('abort', onParentAbort, { once: true });
      fetchTimer = setTimeout(() => requestController.abort(), 3500);

      const response = await fetch(url, { signal: requestController.signal });
      if (!response.ok) {
        this.updateStatus({
          assetId: key,
          url,
          loadedBytes: 0,
          totalBytes: 0,
          ratio: 0,
          status: response.status === 404 ? 'missing' : 'error',
          errorMessage: `HTTP ${response.status} while fetching ${url}`,
        });
        return null;
      }

      // Guard against Vite / SPA HTML fallbacks returning 200 text/html for missing model URLs
      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      if (contentType.includes('text/html')) {
        this.updateStatus({
          assetId: key,
          url,
          loadedBytes: 0,
          totalBytes: 0,
          ratio: 0,
          status: 'missing',
          errorMessage: `Asset unavailable at ${url} (received HTML fallback)`,
        });
        return null;
      }

      const contentLength = Number(response.headers.get('content-length') || 0);
      let arrayBuffer: ArrayBuffer;

      if (response.body && typeof response.body.getReader === 'function') {
        const reader = response.body.getReader();
        const chunks: Uint8Array[] = [];
        let received = 0;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            chunks.push(value);
            received += value.byteLength;
            this.updateStatus({
              assetId: key,
              url,
              loadedBytes: received,
              totalBytes: contentLength || received,
              ratio: contentLength > 0 ? Math.min(1, received / contentLength) : 0.5,
              status: 'loading',
            });
          }
        }

        const merged = new Uint8Array(received);
        let offset = 0;
        for (const chunk of chunks) {
          merged.set(chunk, offset);
          offset += chunk.byteLength;
        }
        arrayBuffer = merged.buffer;
      } else {
        arrayBuffer = await response.arrayBuffer();
      }

      if (this.disposed) return null;

      const isGltfJson = url.toLowerCase().endsWith('.gltf');
      let parseInput: ArrayBuffer | string = arrayBuffer;

      if (isGltfJson) {
        const text = new TextDecoder().decode(arrayBuffer);
        const trimmed = text.trimStart();
        if (!trimmed.startsWith('{')) {
          this.updateStatus({
            assetId: key,
            url,
            loadedBytes: arrayBuffer.byteLength,
            totalBytes: arrayBuffer.byteLength,
            ratio: 0,
            status: 'missing',
            errorMessage: `Invalid .gltf JSON payload at ${url}`,
          });
          return null;
        }
        parseInput = text;
      } else if (!isValidGlbHeader(arrayBuffer)) {
        this.updateStatus({
          assetId: key,
          url,
          loadedBytes: arrayBuffer.byteLength,
          totalBytes: arrayBuffer.byteLength,
          ratio: 0,
          status: 'missing',
          errorMessage: `Invalid .glb binary header at ${url}`,
        });
        return null;
      }

      const resourcePath = getResourceBasePath(url);
      const gltf = await new Promise<GLTF>((resolve, reject) => {
        this.gltfLoader.parse(parseInput, resourcePath, resolve, reject);
      });

      if (this.disposed) {
        disposeObjectSubtree(gltf.scene, true);
        return null;
      }

      gltf.scene.updateMatrixWorld(true);
      const cached: CachedGltfPrototype = {
        key,
        url,
        gltf,
        prototypeScene: gltf.scene,
        animations: gltf.animations || [],
      };
      this.cache.set(key, cached);

      this.updateStatus({
        assetId: key,
        url,
        loadedBytes: arrayBuffer.byteLength,
        totalBytes: arrayBuffer.byteLength,
        ratio: 1,
        status: 'loaded',
      });

      return cached;
    } catch (err) {
      if (this.disposed || this.abortController.signal.aborted) return null;
      const timedOut = err instanceof DOMException && err.name === 'AbortError';
      const message = timedOut
        ? `Timed out while fetching ${url}`
        : err instanceof Error
          ? err.message
          : String(err);
      this.updateStatus({
        assetId: key,
        url,
        loadedBytes: 0,
        totalBytes: 0,
        ratio: 0,
        status: 'error',
        errorMessage: message,
      });
      return null;
    } finally {
      if (fetchTimer !== undefined) clearTimeout(fetchTimer);
      if (onParentAbort) {
        this.abortController.signal.removeEventListener('abort', onParentAbort);
      }
    }
  }

  /**
   * Instantiates a cloned, transform-normalized instance from a cached or freshly loaded GLTF.
   */
  public async instantiateModel(
    idOrUrl: ModelAssetId | string,
    transform?: ModelTransformOptions
  ): Promise<LoadedModelInstance | null> {
    const { key, url, spec } = this.resolveSpec(idOrUrl);
    const prototype = await this.loadPrototype(idOrUrl);
    if (!prototype || this.disposed) return null;

    // Clone via SkeletonUtils so both SkinnedMesh rigs and static meshes clone safely
    const clonedRoot = SkeletonUtils.clone(prototype.prototypeScene) as THREE.Group;

    const castShadow = transform?.castShadow ?? true;
    const receiveShadow = transform?.receiveShadow ?? true;
    const envMapIntensity = transform?.envMapIntensity ?? spec?.envMapIntensity;
    configureMaterialsAndShadows(clonedRoot, castShadow, receiveShadow, envMapIntensity);

    // Inner normalization group aligns scale, bottom pivot, and XZ centering cleanly
    const normalizeGroup = new THREE.Group();
    normalizeGroup.name = `${key}_Normalized`;
    normalizeGroup.add(clonedRoot);

    normalizeGroup.updateMatrixWorld(true);
    _box.setFromObject(clonedRoot);

    if (!_box.isEmpty()) {
      _box.getSize(_size);

      // Determine uniform scale factor from targetHeight or targetFit
      const targetHeight = transform?.targetHeight ?? spec?.targetHeight;
      const targetFit = transform?.targetFit ?? spec?.targetFit;
      let autoScale = 1;

      if (targetHeight && _size.y > 1e-4) {
        autoScale = targetHeight / _size.y;
      } else if (targetFit) {
        const sx = _size.x > 1e-4 ? targetFit[0] / _size.x : 1;
        const sy = _size.y > 1e-4 ? targetFit[1] / _size.y : 1;
        const sz = _size.z > 1e-4 ? targetFit[2] / _size.z : 1;
        autoScale = Math.min(sx, sy, sz);
      }

      if (autoScale !== 1 && Number.isFinite(autoScale) && autoScale > 0) {
        clonedRoot.scale.multiplyScalar(autoScale);
        clonedRoot.updateMatrixWorld(true);
        _box.setFromObject(clonedRoot);
      }

      const groundBottom = transform?.groundBottom ?? spec?.groundBottom ?? true;
      const centerXZ = transform?.centerXZ ?? spec?.centerXZ ?? false;
      _box.getCenter(_center);

      if (centerXZ) {
        clonedRoot.position.x -= _center.x;
        clonedRoot.position.z -= _center.z;
      }
      if (groundBottom) {
        clonedRoot.position.y -= _box.min.y;
      }
    }

    if (spec?.rotationOffset) {
      clonedRoot.rotation.x += spec.rotationOffset[0];
      clonedRoot.rotation.y += spec.rotationOffset[1];
      clonedRoot.rotation.z += spec.rotationOffset[2];
    }
    if (spec?.positionOffset) {
      clonedRoot.position.x += spec.positionOffset[0];
      clonedRoot.position.y += spec.positionOffset[1];
      clonedRoot.position.z += spec.positionOffset[2];
    }

    const outerGroup = new THREE.Group();
    outerGroup.name = `${key}_ExternalAsset`;
    outerGroup.add(normalizeGroup);

    if (transform?.position) {
      if (Array.isArray(transform.position)) {
        outerGroup.position.set(transform.position[0], transform.position[1], transform.position[2]);
      } else {
        outerGroup.position.copy(transform.position);
      }
    }
    if (transform?.rotation) {
      if (Array.isArray(transform.rotation)) {
        outerGroup.rotation.set(transform.rotation[0], transform.rotation[1], transform.rotation[2]);
      } else {
        outerGroup.rotation.copy(transform.rotation);
      }
    }
    if (transform?.scale !== undefined) {
      if (typeof transform.scale === 'number') {
        outerGroup.scale.setScalar(transform.scale);
      } else {
        outerGroup.scale.set(transform.scale[0], transform.scale[1], transform.scale[2]);
      }
    }

    outerGroup.updateMatrixWorld(true);
    const finalBounds = new THREE.Box3().setFromObject(outerGroup);

    const instance: LoadedModelInstance = {
      assetId: key,
      url,
      group: outerGroup,
      animations: prototype.animations,
      boundingBox: finalBounds,
      dispose: () => {
        this.activeInstances.delete(instance);
        outerGroup.removeFromParent();
      },
    };

    this.activeInstances.add(instance);
    return instance;
  }

  /**
   * Attaches the procedural fallback immediately inside an anchor group, then
   * asynchronously attempts to load the external .glb model.
   * When valid, hides the procedural fallback and mounts the external model cleanly.
   */
  public mountWithFallback(options: MountWithFallbackOptions): MountedAssetAnchor {
    const anchor = new THREE.Group();
    anchor.name = `AssetAnchor_${options.assetId}`;
    anchor.add(options.fallbackGroup);

    const promise = this.instantiateModel(options.assetId, options.transform).then((instance) => {
      if (this.disposed) {
        instance?.dispose();
        return null;
      }
      if (!instance) {
        const statusInfo = this.statuses.get(options.assetId);
        options.onFallback?.(statusInfo?.status ?? 'missing', statusInfo?.errorMessage);
        return null;
      }

      options.fallbackGroup.visible = false;
      anchor.add(instance.group);
      options.onLoaded?.(instance);
      return instance;
    });

    return { anchor, promise };
  }

  /**
   * Preloads a list of model asset IDs in parallel (silent on missing optional files).
   */
  public async preloadAll(ids: ModelAssetId[] = Object.keys(MODEL_ASSET_MANIFEST) as ModelAssetId[]): Promise<void> {
    await Promise.all(ids.map((id) => this.loadPrototype(id)));
  }

  public dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.abortController.abort();

    for (const instance of Array.from(this.activeInstances)) {
      instance.dispose();
    }
    this.activeInstances.clear();

    for (const entry of this.cache.values()) {
      disposeObjectSubtree(entry.prototypeScene, true);
    }
    this.cache.clear();
    this.inFlight.clear();
    this.progressListeners.clear();
    this.dracoLoader?.dispose();
    this.dracoLoader = null;
  }
}
