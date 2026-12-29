import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { tryBuildSafeRoomEnv } from '../../shared/utils/webglUtils';
import { WEAPON_CATALOG, WeaponDef } from './weaponCatalog';
import { prepareWeaponHierarchy } from './weaponMaterials';
import { buildLuxuryWeaponPrepared, isProceduralWeaponUrl } from './luxuryWeaponBuilder';

const CACHE_PREFIX = 'rg_wpn_thumb_v6_';
const WIDTH = 280;
const HEIGHT = 136;

const memoryCache = new Map<string, string>();
const inflight = new Map<string, Promise<string>>();
const listeners = new Map<string, Set<(url: string) => void>>();

let sharedRenderer: THREE.WebGLRenderer | null = null;
let queue: Promise<void> = Promise.resolve();
const loader = new GLTFLoader();

function getRenderer(): THREE.WebGLRenderer {
  if (sharedRenderer) return sharedRenderer;
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    preserveDrawingBuffer: true,
    powerPreference: 'low-power',
  });
  renderer.setSize(WIDTH, HEIGHT, false);
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.42;
  sharedRenderer = renderer;
  return renderer;
}

function buildWeaponBackdrop(category: WeaponDef['category']): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 64, 64);
  if (category === 'lmg') {
    g.addColorStop(0, '#14261c');
    g.addColorStop(1, '#090e1a');
  } else if (category === 'sniper') {
    g.addColorStop(0, '#0f223d');
    g.addColorStop(1, '#080c18');
  } else if (category === 'shotgun') {
    g.addColorStop(0, '#2a1622');
    g.addColorStop(1, '#0b0c18');
  } else if (category === 'smg') {
    g.addColorStop(0, '#1b183a');
    g.addColorStop(1, '#080b18');
  } else {
    g.addColorStop(0, '#221c12');
    g.addColorStop(1, '#090d1a');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function readStored(weaponId: WeaponDef['id']): string | null {
  if (memoryCache.has(weaponId)) return memoryCache.get(weaponId)!;
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + weaponId);
    if (raw && raw.startsWith('data:image/')) {
      memoryCache.set(weaponId, raw);
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function saveStored(weaponId: WeaponDef['id'], dataUrl: string): void {
  memoryCache.set(weaponId, dataUrl);
  try {
    localStorage.setItem(CACHE_PREFIX + weaponId, dataUrl);
  } catch {
    // ignore quota errors
  }
}

export function getCachedWeaponThumbnail(weaponId: WeaponDef['id']): string | null {
  return readStored(weaponId);
}

export function subscribeWeaponThumbnail(
  weaponId: WeaponDef['id'],
  cb: (url: string) => void,
): () => void {
  const cached = readStored(weaponId);
  if (cached) {
    cb(cached);
    return () => {};
  }
  let set = listeners.get(weaponId);
  if (!set) {
    set = new Set();
    listeners.set(weaponId, set);
  }
  set.add(cb);
  void requestWeaponThumbnail(weaponId).catch(() => {});
  return () => {
    set?.delete(cb);
  };
}

export function requestWeaponThumbnail(weaponId: WeaponDef['id']): Promise<string> {
  const cached = readStored(weaponId);
  if (cached) return Promise.resolve(cached);
  const active = inflight.get(weaponId);
  if (active) return active;

  const def = WEAPON_CATALOG.find((w) => w.id === weaponId);
  if (!def) return Promise.reject(new Error(`Unknown weapon ${weaponId}`));

  const job = new Promise<string>((resolve, reject) => {
    queue = queue.then(async () => {
      const check = readStored(weaponId);
      if (check) {
        resolve(check);
        return;
      }

      let bgTex: THREE.CanvasTexture | null = null;
      let envTarget: THREE.WebGLRenderTarget | null = null;
      const disposeMats: THREE.Material[] = [];
      const disposeGeos: THREE.BufferGeometry[] = [];
      try {
        const renderer = getRenderer();
        const scene = new THREE.Scene();
        envTarget = tryBuildSafeRoomEnv(renderer);
        if (envTarget) {
          scene.environment = envTarget.texture;
        }
        bgTex = buildWeaponBackdrop(def.category);
        scene.background = bgTex;

        scene.add(new THREE.AmbientLight('#f8fafc', 0.72));
        scene.add(new THREE.HemisphereLight('#ffffff', '#334155', 2.4));
        const key = new THREE.DirectionalLight('#fff8e6', 3.4);
        key.position.set(2.8, 3.8, 4.2);
        const fill = new THREE.DirectionalLight('#dbeafe', 1.5);
        fill.position.set(-2.6, 0.8, 3.2);
        const rim = new THREE.DirectionalLight(
          def.category === 'lmg' ? '#34d399' : def.category === 'sniper' ? '#60a5fa' : '#fbbf24',
          2.2,
        );
        rim.position.set(-2.2, 2.1, -3.0);
        scene.add(key, fill, rim);

        const targetLen = def.category === 'pistol' ? 0.96 : 1.56;
        const prepared = isProceduralWeaponUrl(def.modelUrl)
          ? buildLuxuryWeaponPrepared(weaponId, targetLen)
          : prepareWeaponHierarchy((await loader.loadAsync(def.modelUrl)).scene, weaponId, targetLen);
        disposeMats.push(...prepared.materials);
        disposeGeos.push(...prepared.extraGeometries);

        const pivot = new THREE.Group();
        pivot.add(prepared.root);
        prepared.root.updateMatrixWorld(true);
        const center = new THREE.Box3().setFromObject(prepared.root).getCenter(new THREE.Vector3());
        prepared.root.position.sub(center);

        // Clean hero broadside 3/4 framing
        pivot.rotation.y = 0.22;
        pivot.rotation.x = 0.06;

        scene.add(pivot);

        const camera = new THREE.PerspectiveCamera(26, WIDTH / HEIGHT, 0.05, 20);
        camera.position.set(0, 0.06, 2.05);
        camera.lookAt(0, 0, 0);

        renderer.render(scene, camera);
        const dataUrl = renderer.domElement.toDataURL('image/jpeg', 0.86);
        saveStored(weaponId, dataUrl);

        const subs = listeners.get(weaponId);
        if (subs) {
          for (const fn of subs) fn(dataUrl);
          listeners.delete(weaponId);
        }
        resolve(dataUrl);
        await new Promise((r) => setTimeout(r, 10));
      } catch (err) {
        reject(err);
      } finally {
        bgTex?.dispose();
        envTarget?.dispose();
        disposeGeos.forEach((g) => g.dispose());
        disposeMats.forEach((m) => m.dispose());
        inflight.delete(weaponId);
      }
    });
  });

  inflight.set(weaponId, job);
  return job;
}
