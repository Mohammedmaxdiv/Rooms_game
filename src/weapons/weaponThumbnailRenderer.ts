import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { WEAPON_CATALOG, WeaponDef } from '../weapons/weaponCatalog';

const CACHE_PREFIX = 'rg_wpn_thumb_v2_';
const WIDTH = 220;
const HEIGHT = 124;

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
  renderer.toneMappingExposure = 1.28;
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
      const disposeMats: THREE.Material[] = [];
      const disposeGeos: THREE.BufferGeometry[] = [];
      try {
        const renderer = getRenderer();
        const scene = new THREE.Scene();
        bgTex = buildWeaponBackdrop(def.category);
        scene.background = bgTex;

        scene.add(new THREE.HemisphereLight('#ffffff', '#1e293b', 2.0));
        const key = new THREE.DirectionalLight('#fff5db', 2.6);
        key.position.set(2.5, 3.4, 4.0);
        const rim = new THREE.DirectionalLight(
          def.category === 'lmg' ? '#22c55e' : def.category === 'sniper' ? '#38bdf8' : '#fbbf24',
          1.8,
        );
        rim.position.set(-2.5, 1.8, -3.0);
        scene.add(key, rim);

        const gltf = await loader.loadAsync(def.modelUrl);
        const root = gltf.scene.clone(true);
        root.traverse((obj) => {
          if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
            const clonedMat = obj.material.clone();
            if (!clonedMat.map && clonedMat.color.r < 0.09 && clonedMat.color.g < 0.09 && clonedMat.color.b < 0.09) {
              clonedMat.color.setHex(0x64748b);
            }
            if (weaponId === 'm249') {
              clonedMat.color.lerp(new THREE.Color('#22c55e'), 0.22);
            }
            clonedMat.metalness = Math.min(clonedMat.metalness, 0.7);
            obj.material = clonedMat;
            disposeMats.push(clonedMat);
          }
        });

        const rawBox = new THREE.Box3().setFromObject(root);
        const rawSize = rawBox.getSize(new THREE.Vector3());
        const maxDim = Math.max(rawSize.x, rawSize.y, rawSize.z, 0.01);
        const normScale = (def.category === 'pistol' ? 0.92 : 1.56) / maxDim;
        root.scale.setScalar(normScale);
        root.updateMatrixWorld(true);

        const scaledBox = new THREE.Box3().setFromObject(root);
        const center = scaledBox.getCenter(new THREE.Vector3());
        root.position.sub(center);

        const pivot = new THREE.Group();
        pivot.add(root);
        if (rawSize.z > rawSize.x * 1.3) {
          pivot.rotation.y = -Math.PI * 0.5;
        }
        // Subtle 3/4 dynamic weapon showcase tilt matching reference arsenal cards
        pivot.rotation.y += 0.22;
        pivot.rotation.x = 0.06;

        // Add distinctive tactical box drum + bipod cue on M249 heavy LMG
        if (weaponId === 'm249') {
          const drumGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.14, 14);
          const drumMat = new THREE.MeshStandardMaterial({ color: '#166534', metalness: 0.5, roughness: 0.35 });
          disposeGeos.push(drumGeo);
          disposeMats.push(drumMat);
          const drum = new THREE.Mesh(drumGeo, drumMat);
          drum.rotation.z = Math.PI * 0.5;
          drum.position.set(0.02, -0.13, 0.04);
          pivot.add(drum);
        }

        scene.add(pivot);

        const camera = new THREE.PerspectiveCamera(28, WIDTH / HEIGHT, 0.05, 20);
        camera.position.set(0, 0.08, 2.25);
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
        disposeGeos.forEach((g) => g.dispose());
        disposeMats.forEach((m) => m.dispose());
        inflight.delete(weaponId);
      }
    });
  });

  inflight.set(weaponId, job);
  return job;
}
