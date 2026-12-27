import * as THREE from 'three';
import { CHARACTER_MAP } from '../../data/characters/characters';
import { CharacterCustomization, CharacterId } from '../../shared/types/lobby';
import { createCharacterRigInstance } from './rigController';

const CACHE_KEY_PREFIX = 'rg_portrait_v8_';
const SIZE = 160;

const memoryCache = new Map<string, string>();
const inflight = new Map<string, Promise<string>>();
const listeners = new Map<string, Set<(url: string) => void>>();

let sharedRenderer: THREE.WebGLRenderer | null = null;
let renderQueue: Promise<void> = Promise.resolve();

function getCacheKey(id: CharacterId, custom?: CharacterCustomization): string {
  const c = custom ?? CHARACTER_MAP[id].defaultCustomization;
  return `${id}|${c.outfitId}|${c.outfitTintHex}|${c.pantsHex ?? ''}|${c.hairColorHex}`;
}

function getOrCreatePortraitRenderer(): THREE.WebGLRenderer {
  if (sharedRenderer) return sharedRenderer;
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    preserveDrawingBuffer: true,
    powerPreference: 'low-power',
  });
  renderer.setSize(SIZE, SIZE, false);
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;

  sharedRenderer = renderer;
  return renderer;
}

function buildStudioBg(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, '#2e1065');
  g.addColorStop(0.55, '#171738');
  g.addColorStop(1, '#090a16');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 16, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function readStoredPortrait(key: string): string | null {
  if (memoryCache.has(key)) return memoryCache.get(key)!;
  try {
    const raw = localStorage.getItem(CACHE_KEY_PREFIX + key);
    if (raw && raw.startsWith('data:image/')) {
      memoryCache.set(key, raw);
      return raw;
    }
  } catch {
    // Ignore storage access errors
  }
  return null;
}

function saveStoredPortrait(key: string, dataUrl: string): void {
  memoryCache.set(key, dataUrl);
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(CACHE_KEY_PREFIX)) keys.push(k);
    }
    const maxEntries = 16;
    while (keys.length >= maxEntries) {
      const oldest = keys.shift();
      if (oldest) localStorage.removeItem(oldest);
    }
    localStorage.setItem(CACHE_KEY_PREFIX + key, dataUrl);
  } catch {
    // Quota reached — keep in memory only
  }
}

export function getCachedPortrait(id: CharacterId, custom?: CharacterCustomization): string | null {
  return readStoredPortrait(getCacheKey(id, custom));
}

export function subscribePortrait(
  id: CharacterId,
  custom: CharacterCustomization | undefined,
  cb: (url: string) => void,
): () => void {
  const key = getCacheKey(id, custom);
  const cached = readStoredPortrait(key);
  if (cached) {
    cb(cached);
    return () => {};
  }

  let set = listeners.get(key);
  if (!set) {
    set = new Set();
    listeners.set(key, set);
  }
  set.add(cb);

  void requestCharacterPortrait(id, custom).catch(() => {
    // Portrait capture failures are non-fatal; placeholder stays cleanly in place
  });

  return () => {
    set?.delete(cb);
  };
}

export function requestCharacterPortrait(
  id: CharacterId,
  custom?: CharacterCustomization,
): Promise<string> {
  const key = getCacheKey(id, custom);
  const cached = readStoredPortrait(key);
  if (cached) return Promise.resolve(cached);

  const active = inflight.get(key);
  if (active) return active;

  const job = new Promise<string>((resolve, reject) => {
    renderQueue = renderQueue.then(async () => {
      const doubleCheck = readStoredPortrait(key);
      if (doubleCheck) {
        resolve(doubleCheck);
        return;
      }

      let rig: Awaited<ReturnType<typeof createCharacterRigInstance>> | null = null;
      let bgTex: THREE.CanvasTexture | null = null;
      try {
        const renderer = getOrCreatePortraitRenderer();
        const scene = new THREE.Scene();
        bgTex = buildStudioBg();
        scene.background = bgTex;

        const ambient = new THREE.AmbientLight('#ffffff', 0.45);
        const hemi = new THREE.HemisphereLight('#f5f5f8', '#141008', 1.2);
        const keyLight = new THREE.DirectionalLight('#fff5e4', 2.05);
        keyLight.position.set(1.8, 3.0, 2.8);
        const faceFill = new THREE.DirectionalLight('#fff0dc', 0.9);
        faceFill.position.set(-1.5, 2.0, 3.2);
        const rimAccent = new THREE.DirectionalLight('#8b5cf6', 1.4);
        rimAccent.position.set(-2.2, 2.2, -1.8);
        scene.add(ambient, hemi, keyLight, faceFill, rimAccent);

        const snapCustom: CharacterCustomization = {
          ...(custom ?? CHARACTER_MAP[id].defaultCustomization),
          equipRifle: false,
          weaponId: 'none',
        };
        rig = await createCharacterRigInstance(id, snapCustom);
        rig.setAnimState('idle');
        rig.update(0.05, 0.05);
        rig.root.rotation.y = 0.2;
        scene.add(rig.root);

        // Compute upper-body portrait framing from actual world bounds with generous top headroom
        rig.root.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(rig.root);
        const h = Math.max(box.max.y - box.min.y, 1.0);
        const headY = box.min.y + h * 0.77;
        const dist = Math.max(1.12, h * 0.82);

        const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 20);
        camera.position.set(0, headY + 0.06, dist);
        camera.lookAt(0, headY - 0.02, 0);

        renderer.render(scene, camera);
        const dataUrl = renderer.domElement.toDataURL('image/jpeg', 0.84);
        saveStoredPortrait(key, dataUrl);

        const subs = listeners.get(key);
        if (subs) {
          for (const fn of subs) fn(dataUrl);
          listeners.delete(key);
        }
        resolve(dataUrl);
        await new Promise((r) => setTimeout(r, 16));
      } catch (err) {
        reject(err);
      } finally {
        rig?.dispose();
        bgTex?.dispose();
        inflight.delete(key);
      }
    });
  });

  inflight.set(key, job);
  return job;
}
