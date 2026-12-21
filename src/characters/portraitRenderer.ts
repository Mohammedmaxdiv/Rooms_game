import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CHARACTER_MAP } from '../data/characters';
import { CharacterCustomization, CharacterId } from '../types/lobby';
import { createCharacterRigInstance } from './rigController';

const CACHE_KEY_PREFIX = 'rg_portrait_v6_';
const SIZE = 192;

const memoryCache = new Map<string, string>();
const inflight = new Map<string, Promise<string>>();
const listeners = new Map<string, Set<(url: string) => void>>();

let sharedRenderer: THREE.WebGLRenderer | null = null;
let sharedEnvTarget: THREE.WebGLRenderTarget | null = null;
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
    powerPreference: 'default',
  });
  renderer.setSize(SIZE, SIZE, false);
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = new RoomEnvironment();
  sharedEnvTarget = pmrem.fromScene(env, 0.04);
  env.dispose();
  pmrem.dispose();

  sharedRenderer = renderer;
  return renderer;
}

function buildStudioBg(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, '#1f1a0f');
  g.addColorStop(0.55, '#0e0e12');
  g.addColorStop(1, '#060608');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 16, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function readStoredPortrait(key: string): string | null {
  if (memoryCache.has(key)) return memoryCache.get(key)!;
  try {
    const raw = sessionStorage.getItem(CACHE_KEY_PREFIX + key);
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
    sessionStorage.setItem(CACHE_KEY_PREFIX + key, dataUrl);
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
        if (sharedEnvTarget) {
          scene.environment = sharedEnvTarget.texture;
        }

        const hemi = new THREE.HemisphereLight('#f5f5f8', '#141008', 0.85);
        const keyLight = new THREE.DirectionalLight('#fff5e4', 1.9);
        keyLight.position.set(1.8, 3.0, 2.8);
        const faceFill = new THREE.DirectionalLight('#fff0dc', 0.6);
        faceFill.position.set(-1.5, 2.0, 3.2);
        const rimGold = new THREE.DirectionalLight('#d4af37', 1.35);
        rimGold.position.set(-2.2, 2.2, -1.8);
        scene.add(hemi, keyLight, faceFill, rimGold);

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

        // Compute upper-body portrait framing from actual world bounds
        rig.root.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(rig.root);
        const h = Math.max(box.max.y - box.min.y, 1.0);
        const headY = box.min.y + h * 0.81;
        const dist = Math.max(0.82, h * 0.62);

        const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 20);
        camera.position.set(0, headY + 0.02, dist);
        camera.lookAt(0, headY - 0.04, 0);

        renderer.render(scene, camera);
        const dataUrl = renderer.domElement.toDataURL('image/png');
        saveStoredPortrait(key, dataUrl);

        const subs = listeners.get(key);
        if (subs) {
          for (const fn of subs) fn(dataUrl);
          listeners.delete(key);
        }
        resolve(dataUrl);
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
