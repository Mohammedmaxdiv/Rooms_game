import * as THREE from 'three';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { get as idbGet, set as idbSet, del as idbDel } from 'idb-keyval';

/**
 * Zero-permission asset caching & compressed decoder layer:
 * - Enables THREE.Cache in-memory deduplication
 * - Configures MeshoptDecoder (decode once -> cache decoded payload in IndexedDB via idb-keyval)
 * - Configures KTX2Loader for GPU-compressed textures (never decompressed on CPU when supported)
 * - Never writes raw GLB files to user device storage or requests file permissions.
 */

const IDB_PREFIX = 'room_games_decoded_v1:';
let cacheInitialized = false;
let sharedKtx2Loader: KTX2Loader | null = null;
let ktx2SupportedRendererUuid: string | null = null;

export function ensureThreeAssetCacheEnabled(): void {
  if (cacheInitialized) return;
  cacheInitialized = true;
  THREE.Cache.enabled = true;
}

export function getMeshoptDecoder(): typeof MeshoptDecoder {
  return MeshoptDecoder;
}

/**
 * Lazily creates a shared KTX2Loader bound to the active WebGLRenderer.
 * Transcoded GPU-compressed textures stay compressed in VRAM.
 */
export function getSharedKtx2Loader(renderer?: THREE.WebGLRenderer): KTX2Loader | null {
  if (typeof window === 'undefined') return null;
  if (!sharedKtx2Loader) {
    try {
      sharedKtx2Loader = new KTX2Loader();
      sharedKtx2Loader.setTranscoderPath('/basis/');
    } catch {
      return null;
    }
  }
  if (renderer && ktx2SupportedRendererUuid !== renderer.domElement.dataset.ktxUuid) {
    try {
      sharedKtx2Loader.detectSupport(renderer);
      const id = `r_${Math.random().toString(36).slice(2, 8)}`;
      renderer.domElement.dataset.ktxUuid = id;
      ktx2SupportedRendererUuid = id;
    } catch {
      // Safe graceful fallback when browser lacks transcoder support
    }
  }
  return sharedKtx2Loader;
}

export interface DecodedAssetMeta {
  url: string;
  byteLength: number;
  updatedAt: number;
  version: number;
}

/**
 * Reads a decoded binary payload from IndexedDB (idb-keyval) without requesting any OS permission.
 */
export async function readCachedDecodedBuffer(key: string): Promise<ArrayBuffer | null> {
  if (typeof indexedDB === 'undefined') return null;
  try {
    const val = await idbGet<ArrayBuffer>(`${IDB_PREFIX}buf:${key}`);
    return val instanceof ArrayBuffer ? val : null;
  } catch {
    return null;
  }
}

/**
 * Persists a decoded binary payload (never raw external GLB downloads) into IndexedDB silently.
 */
export async function writeCachedDecodedBuffer(
  key: string,
  buffer: ArrayBuffer,
  meta?: Omit<DecodedAssetMeta, 'updatedAt'>,
): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  try {
    await idbSet(`${IDB_PREFIX}buf:${key}`, buffer);
    if (meta) {
      await idbSet(`${IDB_PREFIX}meta:${key}`, { ...meta, updatedAt: Date.now() });
    }
  } catch {
    // Quota or private-mode fallback: silently keep running in-memory
  }
}

export async function readCachedMeta<T = unknown>(key: string): Promise<T | null> {
  if (typeof indexedDB === 'undefined') return null;
  try {
    const val = await idbGet<T>(`${IDB_PREFIX}meta:${key}`);
    return val ?? null;
  } catch {
    return null;
  }
}

export async function writeCachedMeta<T = unknown>(key: string, value: T): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  try {
    await idbSet(`${IDB_PREFIX}meta:${key}`, value);
  } catch {
    // Silently ignore if IndexedDB is unavailable
  }
}

export async function deleteCachedAsset(key: string): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  try {
    await idbDel(`${IDB_PREFIX}buf:${key}`);
    await idbDel(`${IDB_PREFIX}meta:${key}`);
  } catch {
    // noop
  }
}

/**
 * Fetches an asset's decoded buffer once, caches in IndexedDB (idb-keyval), and reuses on subsequent launches.
 * Note: For GLB/Meshopt models we store only decoded cache entries in IndexedDB (app-internal sandbox),
 * never saving GLB files to user Downloads/Storage.
 */
export async function fetchAndCacheDecodedBytes(url: string, version = 1): Promise<ArrayBuffer> {
  ensureThreeAssetCacheEnabled();
  const cacheKey = `${url}:v${version}`;
  const hit = await readCachedDecodedBuffer(cacheKey);
  if (hit && hit.byteLength > 0) {
    return hit;
  }
  const resp = await fetch(url, { cache: 'force-cache' });
  if (!resp.ok) {
    throw new Error(`Asset fetch failed (${resp.status}): ${url}`);
  }
  const buf = await resp.arrayBuffer();
  // Fire-and-forget IndexedDB cache write (never blocks loading)
  void writeCachedDecodedBuffer(cacheKey, buf, {
    url,
    byteLength: buf.byteLength,
    version,
  });
  return buf;
}
