import * as THREE from 'three';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { GLTFLoader, GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { CHARACTER_MAP, HAIRSTYLE_MAP, SELECTABLE_WEAPON_MAP } from '../../data/characters/characters';
import { ensureMaterialColorMapsSrgb } from '../../shared/utils/webglUtils';
import { ensureThreeAssetCacheEnabled, getMeshoptDecoder } from '../../shared/utils/assetCache';
import {
  BackpackId,
  CharacterCustomization,
  CharacterDef,
  CharacterId,
  EmoteId,
  HeadgearKind,
  MeleeId,
  WeaponSlotId,
} from '../../shared/types/lobby';
import { prepareWeaponHierarchy, WeaponHoldStyle } from '../weapons/weaponMaterials';
import { buildLuxuryWeaponPrepared, isProceduralWeaponUrl } from '../weapons/luxuryWeaponBuilder';

export type AnimState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'jump'
  | 'crouch'
  | 'prone'
  | 'aim'
  | 'fire'
  | 'reload'
  | 'heal'
  | 'emote'
  | 'downed'
  | 'reviving'
  | 'death';

ensureThreeAssetCacheEnabled();
const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath('/draco/gltf/');
const gltfLoader = new GLTFLoader();
gltfLoader.setDRACOLoader(dracoLoader);
gltfLoader.setMeshoptDecoder(getMeshoptDecoder());
const fbxLoader = new FBXLoader();
const gltfCache = new Map<string, Promise<GLTF>>();
interface BoneRestInfo {
  name: string;
  worldQuat: THREE.Quaternion;
  parentWorldQuat: THREE.Quaternion;
}

interface LoadedMixamoAnim {
  clip: THREE.AnimationClip;
  restByCanonical: Map<string, BoneRestInfo>;
}

const animClipCache = new Map<string, Promise<LoadedMixamoAnim | null>>();
const retargetedClipCache = new Map<string, THREE.AnimationClip | null>();

const SHARED_MIXAMO_ANIMS: Record<string, string> = {
  idle: '/models/animations/idle.fbx',
  rifle_idle: '/models/animations/rifle_idle.fbx',
  walk: '/models/animations/walk.fbx',
  rifle_run: '/models/animations/rifle_run.fbx',
  rifle_fire: '/models/animations/rifle_fire.fbx',
  jump: '/models/animations/jump.fbx',
  death: '/models/animations/death.fbx',
};

let cachedClothWeaveBump: THREE.CanvasTexture | null = null;
let cachedContactShadowTex: THREE.CanvasTexture | null = null;

function getClothWeaveBumpTex(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedClothWeaveBump) return cachedClothWeaveBump;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += 2) {
    for (let x = 0; x < size; x += 2) {
      const alt = ((x + y) >> 1) & 1;
      const v = alt ? 148 : 108;
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, y, 2, 1);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 14);
  tex.colorSpace = THREE.NoColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  cachedClothWeaveBump = tex;
  return tex;
}

function getContactShadowTex(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedContactShadowTex) return cachedContactShadowTex;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const half = size * 0.5;
  const grad = ctx.createRadialGradient(half, half, 4, half, half, half);
  grad.addColorStop(0, 'rgba(6, 9, 16, 0.92)');
  grad.addColorStop(0.52, 'rgba(6, 9, 16, 0.44)');
  grad.addColorStop(1, 'rgba(6, 9, 16, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedContactShadowTex = tex;
  return tex;
}

function cloneAndDownscaleTextureIfNeeded(tex: THREE.Texture, maxDim: number): THREE.Texture {
  const img = tex.image as
    | (HTMLImageElement & { width: number; height: number })
    | (ImageBitmap & { width: number; height: number })
    | (HTMLCanvasElement & { width: number; height: number })
    | null;
  if (!img || typeof img.width !== 'number' || typeof img.height !== 'number') return tex;
  const largest = Math.max(img.width, img.height);
  if (largest <= maxDim) return tex;
  try {
    const scale = maxDim / largest;
    const nw = Math.max(1, Math.round(img.width * scale));
    const nh = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = nw;
    canvas.height = nh;
    const ctx = canvas.getContext('2d');
    if (!ctx) return tex;
    ctx.drawImage(img as CanvasImageSource, 0, 0, nw, nh);
    const cloned = tex.clone();
    cloned.image = canvas;
    cloned.generateMipmaps = true;
    cloned.minFilter = THREE.LinearMipmapLinearFilter;
    cloned.needsUpdate = true;
    return cloned;
  } catch {
    return tex;
  }
}

export function loadGltfCached(url: string): Promise<GLTF> {
  ensureThreeAssetCacheEnabled();
  const existing = gltfCache.get(url);
  if (existing) return existing;
  const p = new Promise<GLTF>((resolve, reject) => {
    gltfLoader.load(
      url,
      (gltf) => {
        resolve(gltf);
      },
      undefined,
      (err) => {
        gltfCache.delete(url);
        reject(err);
      },
    );
  });
  gltfCache.set(url, p);
  return p;
}

function canonicalBoneKey(raw: string): string {
  return raw
    .replace(/^Armature_/i, '')
    .replace(/^mixamorig[:_]?/i, '')
    .replace(/[^a-z0-9]/gi, '')
    .toLowerCase();
}

function buildBoneRestMap(root: THREE.Object3D): Map<string, BoneRestInfo> {
  const map = new Map<string, BoneRestInfo>();
  root.updateMatrixWorld(true);
  root.traverse((obj) => {
    if (!obj.name) return;
    const key = canonicalBoneKey(obj.name);
    if (!key || map.has(key)) return;
    const worldQuat = new THREE.Quaternion();
    const parentWorldQuat = new THREE.Quaternion();
    obj.getWorldQuaternion(worldQuat);
    if (obj.parent) {
      obj.parent.getWorldQuaternion(parentWorldQuat);
    }
    map.set(key, { name: obj.name, worldQuat, parentWorldQuat });
  });
  return map;
}

function findBoneByKey(root: THREE.Object3D, canonicalKey: string): THREE.Object3D | null {
  let found: THREE.Object3D | null = null;
  root.traverse((obj) => {
    if (!found && obj.name && canonicalBoneKey(obj.name) === canonicalKey) {
      found = obj;
    }
  });
  return found;
}

function loadMixamoClipCached(key: string): Promise<LoadedMixamoAnim | null> {
  const url = SHARED_MIXAMO_ANIMS[key];
  if (!url) return Promise.resolve(null);
  const existing = animClipCache.get(key);
  if (existing) return existing;

  const p = new Promise<LoadedMixamoAnim | null>((resolve) => {
    fbxLoader.load(
      url,
      (fbx) => {
        const clip = fbx.animations && fbx.animations[0] ? fbx.animations[0] : null;
        if (!clip) {
          resolve(null);
          return;
        }
        clip.name = key;
        const restByCanonical = buildBoneRestMap(fbx);
        resolve({ clip, restByCanonical });
      },
      undefined,
      () => {
        animClipCache.delete(key);
        resolve(null);
      },
    );
  });
  animClipCache.set(key, p);
  return p;
}

function retargetClipToRig(
  loaded: LoadedMixamoAnim,
  targetRestMap: Map<string, BoneRestInfo>,
): THREE.AnimationClip | null {
  const tracks: THREE.KeyframeTrack[] = [];
  const leftBasis = new THREE.Quaternion();
  const rightBasis = new THREE.Quaternion();
  const srcQ = new THREE.Quaternion();
  const outQ = new THREE.Quaternion();
  const prevQ = new THREE.Quaternion();

  for (const track of loaded.clip.tracks) {
    const dotIdx = track.name.lastIndexOf('.');
    if (dotIdx <= 0) continue;
    const rawBone = track.name.slice(0, dotIdx);
    const prop = track.name.slice(dotIdx + 1);
    if (prop !== 'quaternion') continue;

    const key = canonicalBoneKey(rawBone);
    const targetInfo = targetRestMap.get(key);
    const srcInfo = loaded.restByCanonical.get(key);
    if (!targetInfo || !srcInfo) continue;

    leftBasis.copy(targetInfo.parentWorldQuat).invert().multiply(srcInfo.parentWorldQuat);
    rightBasis.copy(srcInfo.worldQuat).invert().multiply(targetInfo.worldQuat);

    const srcValues = track.values;
    const outValues = new Float32Array(srcValues.length);
    for (let i = 0; i < srcValues.length; i += 4) {
      srcQ.set(srcValues[i], srcValues[i + 1], srcValues[i + 2], srcValues[i + 3]).normalize();
      outQ.copy(leftBasis).multiply(srcQ).multiply(rightBasis).normalize();
      if (i > 0 && prevQ.dot(outQ) < 0) {
        outQ.set(-outQ.x, -outQ.y, -outQ.z, -outQ.w);
      }
      prevQ.copy(outQ);
      outValues[i] = outQ.x;
      outValues[i + 1] = outQ.y;
      outValues[i + 2] = outQ.z;
      outValues[i + 3] = outQ.w;
    }

    const retargeted = new THREE.QuaternionKeyframeTrack(
      `${targetInfo.name}.quaternion`,
      Array.from(track.times),
      Array.from(outValues),
    );
    tracks.push(retargeted);
  }
  if (tracks.length === 0) return null;
  return new THREE.AnimationClip(loaded.clip.name, loaded.clip.duration, tracks);
}

function getRetargetedClip(
  characterId: CharacterId,
  clipKey: string,
  loaded: LoadedMixamoAnim | null,
  targetRestMap: Map<string, BoneRestInfo>,
): THREE.AnimationClip | null {
  if (!loaded) return null;
  const cacheKey = `${characterId}:${clipKey}`;
  if (retargetedClipCache.has(cacheKey)) {
    return retargetedClipCache.get(cacheKey) ?? null;
  }
  const clip = retargetClipToRig(loaded, targetRestMap);
  retargetedClipCache.set(cacheKey, clip);
  return clip;
}

function findRightHandBone(root: THREE.Object3D): THREE.Object3D | null {
  const priorities = [
    /^mixamorig:RightHand$/i,
    /^Armature_mixamorig:RightHand$/i,
    /^mixamorigRightHand$/i,
    /^RightHand$/i,
    /^Hand\.R$/i,
  ];
  for (const regex of priorities) {
    let found: THREE.Object3D | null = null;
    root.traverse((obj) => {
      if (!found && regex.test(obj.name || '')) {
        found = obj;
      }
    });
    if (found) return found;
  }
  return findBoneByKey(root, 'righthand');
}

type MatRole = 'body' | 'skin' | 'eye' | 'hair' | 'top' | 'bottom' | 'shoes' | 'visor';

function classifyMaterial(name: string, meshName: string): MatRole {
  const matL = (name || '').toLowerCase();
  const meshL = (meshName || '').toLowerCase();
  const combined = `${matL} ${meshL}`;
  if (combined.includes('visor') || combined.includes('glow')) return 'visor';
  if (
    combined.includes('eyelash') ||
    combined.includes('eye') ||
    combined.includes('brow') ||
    combined.includes('mouth') ||
    combined.includes('teeth')
  ) {
    return 'eye';
  }
  if (combined.includes('hair')) return 'hair';
  if (
    /vest|armor|plate|pack|bag|strap|belt|pouch|holster|helmet|glove|gear|tactical/.test(combined)
  ) {
    return 'body';
  }
  if (
    matL.includes('bodymat') ||
    matL.includes('skin') ||
    matL.includes('head') ||
    matL.includes('face') ||
    meshL === 'body' ||
    meshL.includes('_body')
  ) {
    return 'skin';
  }
  if (
    matL.includes('topmat') ||
    meshL === 'tops' ||
    meshL.includes('hood') ||
    matL.includes('shirt') ||
    matL.includes('jacket')
  ) {
    return 'top';
  }
  if (matL.includes('bottommat') || meshL === 'bottoms' || meshL.includes('pant') || matL.includes('pants')) {
    return 'bottom';
  }
  if (
    matL.includes('shoesmat') ||
    meshL === 'shoes' ||
    meshL.includes('sneaker') ||
    matL.includes('boot')
  ) {
    return 'shoes';
  }
  return 'body';
}

function getWeaponWorldLength(weaponId: WeaponSlotId): number {
  switch (weaponId) {
    case 'awm':
    case 'awm_obsidian_crown':
      return 1.12;
    case 'm24':
      return 1.06;
    case 'sniper':
      return 1.02;
    case 'shotgun':
    case 'shotgun_inferno_damascus':
      return 0.88;
    case 'm4a1':
      return 0.88;
    case 'm249':
      return 0.94;
    case 'ar_heavy':
    case 'ak_dragon_gold':
      return 0.86;
    case 'scarl':
    case 'scar_titanium_royal':
      return 0.82;
    case 'ak':
      return 0.72;
    case 'mp5a5':
    case 'mp5_cyber_ruby':
      return 0.62;
    case 'smg':
      return 0.56;
    case 'pistol':
    case 'm1911':
    case 'deagle_imperial_gold':
      return 0.31;
    default:
      return 0.72;
  }
}

function disposeGroupMeshes(group: THREE.Group): void {
  while (group.children.length > 0) {
    const child = group.children[0];
    group.remove(child);
    child.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of ms) m.dispose();
      }
    });
  }
}

function buildHeadgearProp(
  kind: HeadgearKind,
  primaryHex: string,
  visorHex: string,
  skullTopY: number,
  eyeY: number,
): THREE.Group {
  const g = new THREE.Group();
  if (kind === 'none') return g;

  const mainMat = new THREE.MeshStandardMaterial({
    color: primaryHex,
    roughness: 0.48,
    metalness: 0.24,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: visorHex,
    roughness: 0.28,
    metalness: 0.68,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: '#12151c',
    roughness: 0.45,
    metalness: 0.35,
  });

  if (kind === 'cap') {
    const crown = new THREE.Mesh(
      new THREE.SphereGeometry(0.116, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.54),
      mainMat,
    );
    crown.position.set(0, skullTopY - 0.088, -0.005);
    g.add(crown);

    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.175, 0.016, 0.125), mainMat);
    brim.position.set(0, skullTopY - 0.082, 0.105);
    brim.rotation.x = 0.12;
    g.add(brim);

    const emblem = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.028, 0.014), trimMat);
    emblem.position.set(0, skullTopY - 0.042, 0.11);
    g.add(emblem);
  } else if (kind === 'helmet' || kind === 'goggles') {
    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(0.128, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
      mainMat,
    );
    shell.position.set(0, skullTopY - 0.088, -0.01);
    shell.scale.set(1.02, 1.0, 1.08);
    g.add(shell);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.126, 0.012, 8, 22), darkMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(0, skullTopY - 0.102, -0.01);
    g.add(rim);

    const nvgMount = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.036, 0.03), trimMat);
    nvgMount.position.set(0, skullTopY - 0.052, 0.115);
    g.add(nvgMount);

    if (kind === 'goggles') {
      const goggleMat = new THREE.MeshStandardMaterial({
        color: visorHex,
        emissive: visorHex,
        emissiveIntensity: 0.55,
        roughness: 0.14,
        metalness: 0.78,
      });
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.044, 0.042), darkMat);
      frame.position.set(0, eyeY + 0.008, 0.098);
      g.add(frame);

      const lensL = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.032, 0.016), goggleMat);
      lensL.position.set(-0.038, eyeY + 0.008, 0.116);
      const lensR = lensL.clone();
      lensR.position.x = 0.038;
      g.add(lensL, lensR);

      const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.116, 0.116, 0.024, 16, 1, true), darkMat);
      strap.position.set(0, eyeY + 0.008, 0);
      g.add(strap);
    }
  } else if (kind === 'beret') {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.114, 0.026, 18), darkMat);
    band.position.set(0, skullTopY - 0.088, 0);
    g.add(band);

    const beret = new THREE.Mesh(new THREE.SphereGeometry(0.125, 18, 12), mainMat);
    beret.scale.set(1.16, 0.46, 1.12);
    beret.position.set(-0.024, skullTopY - 0.042, -0.004);
    beret.rotation.z = 0.24;
    g.add(beret);

    const badge = new THREE.Mesh(new THREE.OctahedronGeometry(0.018, 0), trimMat);
    badge.position.set(0.045, skullTopY - 0.056, 0.108);
    g.add(badge);
  } else if (kind === 'aviator') {
    const lensMat = new THREE.MeshStandardMaterial({
      color: visorHex,
      emissive: visorHex,
      emissiveIntensity: 0.35,
      roughness: 0.12,
      metalness: 0.85,
    });
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.008, 0.012), trimMat);
    bridge.position.set(0, eyeY + 0.012, 0.112);
    g.add(bridge);

    for (const sx of [-0.036, 0.036]) {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.038, 0.014), darkMat);
      frame.position.set(sx, eyeY + 0.005, 0.112);
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.03, 0.016), lensMat);
      lens.position.set(sx, eyeY + 0.005, 0.114);
      const temple = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.008, 0.14), darkMat);
      temple.position.set(sx * 1.85, eyeY + 0.01, 0.042);
      g.add(frame, lens, temple);
    }
  }

  g.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = true;
      o.receiveShadow = false;
    }
  });
  return g;
}

const backpackTexCache = new Map<string, THREE.CanvasTexture>();

function getBackpackFabricTex(baseHex: string, stitchHex: string): THREE.CanvasTexture {
  const key = `${baseHex}_${stitchHex}`;
  const cached = backpackTexCache.get(key);
  if (cached) return cached;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 128, 128);
  // Subtle ballistic nylon crosshatch weave
  ctx.fillStyle = 'rgba(255,255,255,0.045)';
  for (let y = 0; y < 128; y += 4) {
    ctx.fillRect(0, y, 128, 1);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  for (let x = 0; x < 128; x += 4) {
    ctx.fillRect(x, 0, 1, 128);
  }
  // Tactical seam stitching bands
  ctx.strokeStyle = stitchHex;
  ctx.globalAlpha = 0.35;
  ctx.lineWidth = 2;
  ctx.setLineDash([4, 3]);
  ctx.strokeRect(8, 8, 112, 112);
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  backpackTexCache.set(key, tex);
  return tex;
}

function makeRoundedPackShape(w: number, h: number, rTop: number, rBot: number): THREE.Shape {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const s = new THREE.Shape();
  s.moveTo(-hw + rBot, -hh);
  s.lineTo(hw - rBot, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + rBot);
  s.lineTo(hw * 0.92, hh - rTop);
  s.quadraticCurveTo(hw * 0.92, hh, hw * 0.92 - rTop, hh);
  s.lineTo(-hw * 0.92 + rTop, hh);
  s.quadraticCurveTo(-hw * 0.92, hh, -hw * 0.92, hh - rTop);
  s.lineTo(-hw, -hh + rBot);
  s.quadraticCurveTo(-hw, -hh, -hw + rBot, -hh);
  s.closePath();
  return s;
}

function buildBackpackProp(packId?: BackpackId): THREE.Group {
  const g = new THREE.Group();
  if (!packId) return g;

  const isCobalt = packId === 'pack_cobalt';
  const isDragon = packId === 'pack_dragon';
  const isPhantom = packId === 'pack_phantom';

  const baseColor = isPhantom
    ? '#171923'
    : isDragon
      ? '#24143e'
      : isCobalt
        ? '#162b4a'
        : '#3c4737';
  const leatherColor = isPhantom
    ? '#2b231b'
    : isDragon
      ? '#190e2b'
      : isCobalt
        ? '#101e33'
        : '#272c23';
  const accentColor = isPhantom
    ? '#fbbf24'
    : isDragon
      ? '#c084fc'
      : isCobalt
        ? '#38bdf8'
        : '#d4a373';
  const metalColor = isPhantom ? '#fde047' : isDragon ? '#e879f9' : isCobalt ? '#93c5fd' : '#cbd5e1';

  const fabricTex = getBackpackFabricTex(baseColor, accentColor);
  const shellMat = new THREE.MeshStandardMaterial({
    map: fabricTex,
    color: '#ffffff',
    roughness: isPhantom || isDragon ? 0.36 : 0.62,
    metalness: isPhantom || isDragon ? 0.42 : 0.16,
  });
  const pouchMat = new THREE.MeshStandardMaterial({
    color: leatherColor,
    roughness: 0.72,
    metalness: 0.12,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: 0.24,
    metalness: 0.82,
    emissive: isPhantom || isDragon || isCobalt ? accentColor : '#000000',
    emissiveIntensity: isPhantom ? 0.38 : isDragon ? 0.42 : isCobalt ? 0.28 : 0,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: metalColor,
    roughness: 0.22,
    metalness: 0.9,
  });

  // 1. Contoured anatomical sculpted main compartment (beveled ExtrudeGeometry curving snugly to the spine)
  const mainShape = makeRoundedPackShape(0.245, 0.31, 0.065, 0.055);
  const mainGeo = new THREE.ExtrudeGeometry(mainShape, {
    depth: 0.105,
    bevelEnabled: true,
    bevelThickness: 0.028,
    bevelSize: 0.024,
    bevelSegments: 3,
    curveSegments: 10,
  });
  mainGeo.translate(0, -0.015, -0.222);
  const mainBody = new THREE.Mesh(mainGeo, shellMat);
  g.add(mainBody);

  // Breathable quilted spine lumbar pad resting cleanly against torso
  const padGeo = new THREE.ExtrudeGeometry(makeRoundedPackShape(0.20, 0.27, 0.04, 0.04), {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.01,
    bevelSegments: 2,
    curveSegments: 8,
  });
  padGeo.translate(0, -0.015, -0.122);
  g.add(new THREE.Mesh(padGeo, pouchMat));

  // 2. Sculpted dome top hood overlapping main compartment
  const domeGeo = new THREE.SphereGeometry(0.145, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56);
  const dome = new THREE.Mesh(domeGeo, shellMat);
  dome.scale.set(1.06, 0.58, 0.62);
  dome.position.set(0, 0.125, -0.185);
  g.add(dome);

  // Piped curved accent trim arch on top hood
  const hoodRim = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.01, 6, 18, Math.PI), trimMat);
  hoodRim.rotation.x = Math.PI * 0.38;
  hoodRim.scale.set(1.02, 0.72, 1);
  hoodRim.position.set(0, 0.145, -0.205);
  g.add(hoodRim);

  // Top tactical sleeping roll / canvas bedroll
  const bedroll = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.20, 6, 12), pouchMat);
  bedroll.rotation.z = Math.PI / 2;
  bedroll.position.set(0, 0.215, -0.182);
  g.add(bedroll);
  for (const side of [-1, 1]) {
    const cap = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.008, 6, 12), trimMat);
    cap.rotation.y = Math.PI / 2;
    cap.position.set(side * 0.075, 0.215, -0.182);
    g.add(cap);
  }

  // 3. Layered beveled front zippered cargo pockets + stitched MOLLE webbing
  const lowerPocketGeo = new THREE.ExtrudeGeometry(makeRoundedPackShape(0.195, 0.125, 0.038, 0.038), {
    depth: 0.048,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.016,
    bevelSegments: 2,
    curveSegments: 8,
  });
  lowerPocketGeo.translate(0, -0.095, -0.285);
  g.add(new THREE.Mesh(lowerPocketGeo, pouchMat));

  const upperPocketGeo = new THREE.ExtrudeGeometry(makeRoundedPackShape(0.17, 0.085, 0.032, 0.025), {
    depth: 0.036,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.014,
    bevelSegments: 2,
    curveSegments: 8,
  });
  upperPocketGeo.translate(0, 0.042, -0.278);
  g.add(new THREE.Mesh(upperPocketGeo, shellMat));

  // Zippered metallic pulls across pocket seams
  for (const zy of [-0.04, 0.078]) {
    const zipLine = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.008, 0.012), metalMat);
    zipLine.position.set(0, zy, -0.296);
    g.add(zipLine);
  }

  // 4. Ergonomic curved shoulder harness straps (TubeGeometry hugging shoulders & torso) + side hydration pouches
  for (const side of [-1, 1]) {
    const sx = side * 0.105;
    const strapCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 0.85, 0.155, -0.115),
      new THREE.Vector3(sx * 1.05, 0.185, -0.025),
      new THREE.Vector3(sx * 1.08, 0.06, 0.055),
      new THREE.Vector3(sx * 1.02, -0.09, 0.035),
      new THREE.Vector3(sx * 0.92, -0.145, -0.105),
    ]);
    const strapMesh = new THREE.Mesh(new THREE.TubeGeometry(strapCurve, 14, 0.017, 6, false), pouchMat);
    strapMesh.scale.set(1.25, 1, 0.55);
    g.add(strapMesh);

    // Compression strap curving down front pocket with metallic snap buckle
    const compCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.075, 0.155, -0.255),
      new THREE.Vector3(side * 0.078, 0.035, -0.298),
      new THREE.Vector3(side * 0.078, -0.145, -0.298),
    ]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(compCurve, 8, 0.009, 5, false), pouchMat));

    const buckle = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.005, 5, 10), metalMat);
    buckle.position.set(side * 0.078, -0.025, -0.304);
    g.add(buckle);

    // Rounded cylindrical side hydration bottle / utility pouch
    const sideCyl = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.115, 5, 10), pouchMat);
    sideCyl.position.set(side * 0.165, -0.045, -0.178);
    g.add(sideCyl);
    const sideBand = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.007, 5, 12), trimMat);
    sideBand.rotation.x = Math.PI / 2;
    sideBand.position.set(side * 0.165, 0.005, -0.178);
    g.add(sideBand);
  }

  // Sternum cross strap clip across chest
  const sternum = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.16, 6), pouchMat);
  sternum.rotation.z = Math.PI / 2;
  sternum.position.set(0, 0.055, 0.042);
  g.add(sternum);

  // Center luxury crest medallion
  const crestFrame = new THREE.Mesh(new THREE.OctahedronGeometry(0.038, 0), metalMat);
  crestFrame.scale.set(0.95, 1.15, 0.42);
  crestFrame.position.set(0, 0.042, -0.298);
  g.add(crestFrame);
  const crestGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.024, 0), trimMat);
  crestGem.scale.set(0.9, 1.1, 0.55);
  crestGem.position.set(0, 0.042, -0.306);
  g.add(crestGem);

  if (isDragon || isPhantom) {
    // Swept sculpted feathered/armored ExtrudeGeometry wings
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0);
    wingShape.quadraticCurveTo(0.14, 0.09, 0.28, 0.13);
    wingShape.quadraticCurveTo(0.22, 0.02, 0.18, -0.02);
    wingShape.lineTo(0.04, -0.06);
    wingShape.closePath();
    const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
      depth: 0.012,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.006,
      bevelSegments: 2,
    });
    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(wingGeo, trimMat);
      wing.position.set(side * 0.095, 0.085, -0.232);
      wing.scale.set(side, 1, 1);
      wing.rotation.y = side * -0.24;
      wing.rotation.z = side * 0.14;
      g.add(wing);
    }
  } else if (isCobalt) {
    // Dual pressurized energy canisters + radio whip antenna
    for (const side of [-1, 1]) {
      const canister = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.17, 5, 10), trimMat);
      canister.position.set(side * 0.165, 0.02, -0.215);
      g.add(canister);
      for (const ry of [-0.055, 0.085]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.031, 0.006, 5, 12), metalMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(side * 0.165, ry, -0.215);
        g.add(ring);
      }
    }
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.008, 0.22, 6), metalMat);
    antenna.position.set(0.11, 0.28, -0.17);
    g.add(antenna);
  } else {
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.008, 0.16, 6), metalMat);
    antenna.position.set(-0.105, 0.26, -0.17);
    g.add(antenna);
  }

  g.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = true;
      o.receiveShadow = false;
    }
  });
  return g;
}

function buildMeleeGeometry(meleeId: MeleeId): THREE.Group {
  const g = new THREE.Group();
  const obsidianMat = new THREE.MeshStandardMaterial({ color: '#14161f', metalness: 0.72, roughness: 0.26 });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.92, roughness: 0.14 });
  const gripMat = new THREE.MeshStandardMaterial({ color: '#18181b', metalness: 0.2, roughness: 0.7 });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#fbbf24', metalness: 0.9, roughness: 0.18 });

  if (meleeId === 'melee_scythe') {
    const plasmaMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#38bdf8',
      emissiveIntensity: 0.72,
      metalness: 0.78,
      roughness: 0.16,
    });
    // Long ornate obsidian-and-gold shaft along +Y
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.017, 1.05, 10), obsidianMat);
    shaft.position.set(0, 0.38, 0);
    g.add(shaft);
    for (const ry of [0.02, 0.24, 0.74, 0.88]) {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.032, 10), goldMat);
      band.position.set(0, ry, 0);
      g.add(band);
    }
    const pommel = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.09, 6), goldMat);
    pommel.rotation.x = Math.PI;
    pommel.position.set(0, -0.18, 0);
    g.add(pommel);

    // Ornate curved collar mount at top
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 0.055), goldMat);
    collar.position.set(0.01, 0.9, 0);
    g.add(collar);

    // Curved multi-segment Luxury Crescent Blade sweeping forward/outward (+X)
    const segs = 5;
    for (let i = 0; i < segs; i++) {
      const t = i / (segs - 1);
      const ang = -0.25 + t * 1.15;
      const len = 0.14 - t * 0.015;
      const x = 0.05 + i * 0.098;
      const y = 0.93 - Math.pow(t, 1.7) * 0.26;
      const spine = new THREE.Mesh(new THREE.BoxGeometry(len, 0.052 - t * 0.022, 0.022), obsidianMat);
      spine.position.set(x, y + 0.012, 0);
      spine.rotation.z = -ang;
      const edge = new THREE.Mesh(new THREE.BoxGeometry(len + 0.015, 0.028 - t * 0.012, 0.012), plasmaMat);
      edge.position.set(x - 0.01, y - 0.018, 0);
      edge.rotation.z = -ang;
      g.add(spine, edge);
    }
    // Glowing core gem at collar
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 0), plasmaMat);
    gem.position.set(0.01, 0.9, 0.03);
    g.add(gem);
  } else if (meleeId === 'melee_knife') {
    // Sleek tactical tanto combat knife extending along +Y
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.02, 0.14, 10), gripMat);
    handle.position.set(0, 0.0, 0);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.018, 0.034), goldMat);
    guard.position.set(0, 0.075, 0);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.24, 0.01), steelMat);
    blade.position.set(0, 0.2, 0);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.07, 4), steelMat);
    tip.rotation.y = Math.PI / 4;
    tip.scale.set(1.15, 1, 0.35);
    tip.position.set(0, 0.355, 0);
    const spineStrip = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.22, 0.014), obsidianMat);
    spineStrip.position.set(-0.014, 0.19, 0);
    const pommel = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.006, 6, 12), goldMat);
    pommel.position.set(0, -0.085, 0);
    g.add(handle, guard, blade, tip, spineStrip, pommel);
  } else if (meleeId === 'melee_pan') {
    const panDisk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.15, 0.032, 18), goldMat);
    panDisk.rotation.x = Math.PI / 2;
    panDisk.position.set(0, 0.32, 0);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.24, 8), gripMat);
    handle.position.set(0, 0.06, 0);
    g.add(panDisk, handle);
  } else if (meleeId === 'melee_katana') {
    const sheathMat = new THREE.MeshStandardMaterial({ color: '#991b1b', metalness: 0.55, roughness: 0.28 });
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.2, 8), gripMat);
    hilt.position.set(0, 0.02, 0);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.018, 0.06), goldMat);
    guard.position.set(0, 0.12, 0);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.72, 0.012), steelMat);
    blade.position.set(0, 0.49, 0);
    const edgeAccent = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.7, 0.014), sheathMat);
    edgeAccent.position.set(-0.014, 0.49, 0);
    g.add(hilt, guard, blade, edgeAccent);
  } else {
    // melee_baton
    const tipMat = new THREE.MeshStandardMaterial({
      color: '#60a5fa',
      emissive: '#3b82f6',
      emissiveIntensity: 0.52,
      metalness: 0.72,
      roughness: 0.22,
    });
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.38, 8), gripMat);
    rod.position.set(0, 0.12, 0);
    const shockTip = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.15, 8), tipMat);
    shockTip.position.set(0, 0.36, 0);
    g.add(rod, shockTip);
  }

  g.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = true;
      o.receiveShadow = false;
    }
  });
  return g;
}

function buildMeleeProp(meleeId?: MeleeId): THREE.Group {
  const g = new THREE.Group();
  if (!meleeId) return g;
  const geom = buildMeleeGeometry(meleeId);
  if (meleeId === 'melee_scythe') {
    geom.position.set(0.08, -0.34, -0.265);
    geom.rotation.z = 0.42;
    geom.scale.setScalar(0.86);
  } else if (meleeId === 'melee_knife') {
    geom.position.set(0.18, -0.14, -0.245);
    geom.rotation.z = -0.35;
  } else if (meleeId === 'melee_pan') {
    geom.position.set(-0.12, -0.26, -0.28);
    geom.rotation.z = 0.28;
  } else if (meleeId === 'melee_katana') {
    geom.position.set(0.22, -0.28, -0.265);
    geom.rotation.z = 0.48;
  } else {
    geom.position.set(0.14, -0.36, -0.22);
    geom.rotation.z = -0.62;
  }
  g.add(geom);
  return g;
}

export interface RigInstance {
  root: THREE.Group;
  modelRoot: THREE.Object3D;
  def: CharacterDef;
  mixer: THREE.AnimationMixer | null;
  actions: Partial<Record<AnimState, THREE.AnimationAction>>;
  currentState: AnimState;
  hasHandSocket: boolean;
  weaponPivot: THREE.Group | null;
  muzzleOffset: THREE.Vector3;
  getMuzzleWorldPosition: (out: THREE.Vector3) => THREE.Vector3;
  setAimPitch: (pitchRad: number) => void;
  setAiming?: (aiming: boolean) => void;
  setProne?: (prone: boolean) => void;
  setJumpPhase?: (phase: 'none' | 'prejump' | 'airborne' | 'vault', vaultT?: number) => void;
  playEmote: (emoteId: EmoteId, loop?: boolean) => void;
  stopEmote: () => void;
  setAnimState: (next: AnimState) => void;
  setMoveSpeed?: (speed: number) => void;
  setLocomotionContext?: (slopeDeg: number, slopeForwardDot: number, landingImpact01: number, isRunningHold?: boolean) => void;
  setDecelLean?: (decel01: number) => void;
  triggerRecoilKick?: (strength?: number) => void;
  triggerWeaponSwap?: () => void;
  setWeaponVisible: (visible: boolean) => void;
  setUnarmedMode?: (unarmed: boolean, meleeId?: MeleeId) => void;
  triggerMeleeSwing?: (kind: 'scythe' | 'knife' | 'fist') => void;
  update: (delta: number, elapsed: number) => void;
  applyCustomization: (custom: CharacterCustomization) => void;
  dispose: () => void;
}

export function preloadCoreAnimations(): Promise<unknown> {
  return Promise.all(
    ['idle', 'rifle_idle', 'walk', 'rifle_run', 'rifle_fire', 'jump'].map((k) =>
      loadMixamoClipCached(k),
    ),
  );
}

export function preloadCharacterModel(characterId: CharacterId): Promise<unknown> {
  const def = CHARACTER_MAP[characterId];
  if (!def?.modelUrl) return Promise.resolve(null);
  return loadGltfCached(def.modelUrl).catch(() => null);
}

export function preloadWeaponGlb(url: string): Promise<unknown> {
  return loadGltfCached(url).catch(() => null);
}

export async function createCharacterRigInstance(
  characterId: CharacterId,
  customization?: CharacterCustomization,
  options?: { isHero?: boolean; maxBotTexDim?: number },
): Promise<RigInstance> {
  const isHero = options?.isHero !== false;
  const botMaxTexDim = options?.maxBotTexDim ?? 1024;
  const def = CHARACTER_MAP[characterId];
  const [gltf, idleClipRaw, rifleIdleRaw] = await Promise.all([
    loadGltfCached(def.modelUrl),
    loadMixamoClipCached('idle'),
    loadMixamoClipCached('rifle_idle'),
  ]);

  const clonedScene = SkeletonUtils.clone(gltf.scene);
  const root = new THREE.Group();
  const modelWrap = new THREE.Group();

  clonedScene.position.set(0, 0, 0);
  clonedScene.rotation.set(0, 0, 0);
  clonedScene.scale.set(1, 1, 1);
  clonedScene.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(clonedScene);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const rawHeight = Math.max(size.y, 0.001);
  const scale = def.targetHeight / rawHeight;

  const targetRestMap = buildBoneRestMap(clonedScene);

  clonedScene.scale.setScalar(scale);
  clonedScene.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
  clonedScene.rotation.y = def.facingOffsetRad;
  clonedScene.updateMatrixWorld(true);

  const matMeta: {
    mat: THREE.MeshStandardMaterial | THREE.MeshBasicMaterial | THREE.MeshPhongMaterial;
    baseColor: THREE.Color;
    kind: MatRole;
  }[] = [];

  const hairMeshes: THREE.Object3D[] = [];
  let hasHatOrHelmetMesh = false;

  clonedScene.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      const meshLower = (obj.name || '').toLowerCase();
      if (/hat|helmet|cap|beanie/.test(meshLower)) {
        hasHatOrHelmetMesh = true;
      }
      if (/hair/.test(meshLower)) {
        hairMeshes.push(obj);
      }

      const geoIndexCount = obj.geometry.index
        ? obj.geometry.index.count
        : (obj.geometry.attributes.position?.count ?? 0);
      const triCount = Math.floor(geoIndexCount / 3);
      const isTinySecondary =
        triCount < 500 ||
        /eye|eyelash|brow|teeth|tongue|glasses|visor|cornea|pupil|mouth/.test(meshLower);
      obj.castShadow = !isTinySecondary;
      obj.receiveShadow = !/eye|eyelash|brow|teeth|tongue|cornea|pupil|mouth/.test(meshLower);
      if (!isHero) {
        obj.frustumCulled = false;
      }
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      const mapKeys = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap'] as const;
      const clonedMats = mats.map((m) => {
        const clone = m.clone();
        // Distant characters must NEVER dissolve into fog or appear transparent!
        clone.fog = false;
        if (!isHero) {
          // Reuse cached GPU textures directly (avoids blank canvas redraws on mobile WebView)
          const rec = clone as unknown as Record<string, THREE.Texture | null | undefined>;
          const diffuse = rec.map;
          if (diffuse && diffuse.anisotropy < 4) {
            diffuse.anisotropy = 4;
          }
        }
        if (
          clone instanceof THREE.MeshStandardMaterial ||
          clone instanceof THREE.MeshBasicMaterial ||
          clone instanceof THREE.MeshPhongMaterial
        ) {
          const kind = classifyMaterial(clone.name || '', obj.name || '');
          ensureMaterialColorMapsSrgb(clone);
          if (clone instanceof THREE.MeshStandardMaterial) {
            if (kind === 'hair') {
              clone.roughness = 0.78;
              clone.metalness = 0.04;
              clone.envMapIntensity = 0;
              clone.depthWrite = true;
              if (clone.map) {
                clone.alphaTest = 0.14;
                clone.transparent = false;
                clone.side = THREE.DoubleSide;
              }
            } else if (kind === 'eye') {
              if (meshLower.includes('eyelash') || (clone.name || '').toLowerCase().includes('eyelash')) {
                clone.alphaTest = 0.25;
                clone.transparent = true;
                clone.depthWrite = false;
                clone.side = THREE.DoubleSide;
              } else {
                clone.transparent = false;
                clone.depthWrite = true;
                clone.roughness = 0.18;
                clone.metalness = 0.04;
                clone.envMapIntensity = 0;
              }
            } else if (kind === 'visor') {
              clone.transparent = false;
              clone.depthWrite = true;
              clone.roughness = 0.2;
              clone.metalness = 0.65;
              clone.envMapIntensity = 0.8;
            } else if (def.preservePbrMaps) {
              clone.transparent = false;
              clone.depthWrite = true;
              clone.alphaTest = 0;
              clone.side = THREE.FrontSide;
              clone.roughness = clone.roughnessMap ? 1.0 : 0.58;
              clone.metalness = clone.metalnessMap ? 1.0 : 0.18;
              // Keep env reflection ONLY on metallic surfaces, off matte cloth garments
              clone.envMapIntensity = kind === 'skin' || kind === 'top' || kind === 'bottom' ? 0 : 0.65;
            } else {
              clone.transparent = false;
              clone.depthWrite = true;
              clone.alphaTest = 0;
              clone.side = THREE.FrontSide;
              clone.roughnessMap = null;
              clone.metalnessMap = null;
              clone.envMapIntensity = 0;
              if (kind === 'skin') {
                clone.roughness = 0.72;
                clone.metalness = 0;
              } else if (kind === 'top' || kind === 'bottom') {
                clone.roughness = 0.86;
                clone.metalness = 0.03;
                if (!clone.bumpMap) {
                  const weave = getClothWeaveBumpTex();
                  if (weave) {
                    clone.bumpMap = weave;
                    clone.bumpScale = 0.016;
                  }
                }
              } else if (kind === 'shoes') {
                clone.roughness = 0.62;
                clone.metalness = 0.08;
              } else {
                clone.roughness = 0.66;
                clone.metalness = 0.14;
              }
            }
            // Subtle textured readability lift on distant/bot rigs without washing out clothes/faces
            if (!isHero && kind !== 'eye' && kind !== 'visor' && kind !== 'hair') {
              if (clone.map) {
                clone.emissiveMap = clone.map;
                clone.emissive.setRGB(1, 1, 1);
                clone.emissiveIntensity = 0.14;
              } else {
                clone.emissive.setRGB(0.08, 0.09, 0.11);
                clone.emissiveIntensity = 0.12;
              }
            }
          }
          matMeta.push({
            mat: clone,
            baseColor: clone.color.clone(),
            kind,
          });
        }
        return clone;
      });
      obj.material = Array.isArray(obj.material) ? clonedMats : clonedMats[0];
    }
  });

  if (hasHatOrHelmetMesh && hairMeshes.length > 0) {
    for (const hm of hairMeshes) {
      hm.visible = false;
    }
  }

  modelWrap.add(clonedScene);
  root.add(modelWrap);

  // Ground contact AO shadow disc under feet for crisp human grounding
  const shadowTex = getContactShadowTex();
  const contactShadowGeo = new THREE.CircleGeometry(0.46, 16);
  contactShadowGeo.rotateX(-Math.PI / 2);
  const contactShadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex ?? undefined,
    color: '#060910',
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
  });
  const contactShadowMesh = new THREE.Mesh(contactShadowGeo, contactShadowMat);
  contactShadowMesh.position.set(0, 0.016, 0);
  contactShadowMesh.renderOrder = 1;
  root.add(contactShadowMesh);

  const handBone = findRightHandBone(clonedScene);
  const leftHandBone = findBoneByKey(clonedScene, 'lefthand');
  const headBone = findBoneByKey(clonedScene, 'head');
  const spineBone = findBoneByKey(clonedScene, 'spine');
  const spine2Bone = findBoneByKey(clonedScene, 'spine2') ?? spineBone;
  const rightArmBone = findBoneByKey(clonedScene, 'rightarm');
  const rightForeArmBone = findBoneByKey(clonedScene, 'rightforearm');
  const rightHandMidBone = findBoneByKey(clonedScene, 'righthandmiddle1');
  const leftArmBone = findBoneByKey(clonedScene, 'leftarm');
  const leftForeArmBone = findBoneByKey(clonedScene, 'leftforearm');
  const leftHandMidBone = findBoneByKey(clonedScene, 'lefthandmiddle1');
  const leftUpLegBone = findBoneByKey(clonedScene, 'leftupleg');
  const leftLegBone = findBoneByKey(clonedScene, 'leftleg');
  const rightUpLegBone = findBoneByKey(clonedScene, 'rightupleg');
  const rightLegBone = findBoneByKey(clonedScene, 'rightleg');
  const leftFootBone = findBoneByKey(clonedScene, 'leftfoot');
  const rightFootBone = findBoneByKey(clonedScene, 'rightfoot');
  const hasHandSocket = Boolean(handBone);

  // Capture upright forward-facing head orientation relative to root BEFORE mixer overrides it
  root.updateMatrixWorld(true);
  const headRestRelQ = new THREE.Quaternion();
  if (headBone) {
    const _qRootInit = new THREE.Quaternion();
    const _qHeadInit = new THREE.Quaternion();
    root.getWorldQuaternion(_qRootInit);
    headBone.getWorldQuaternion(_qHeadInit);
    headRestRelQ.copy(_qRootInit).invert().multiply(_qHeadInit);
  }

  let weaponPivot: THREE.Group | null = null;
  let weaponRootNode: THREE.Group | null = null;
  let weaponBaseX = 0;
  let weaponInvScale = 1;
  let muzzleSocket: THREE.Object3D | null = null;
  let forendSocket: THREE.Object3D | null = null;
  let currentHoldStyle: WeaponHoldStyle = 'rifle';
  let loadedWeaponId: WeaponSlotId | null = null;
  let weaponReqId = 0;
  let currentState: AnimState = 'idle';
  let disposed = false;
  let wantsWeaponVisible = Boolean(customization?.equipRifle && (customization?.weaponId ?? 'ak') !== 'none');

  const clearWeapon = () => {
    if (weaponPivot) {
      weaponPivot.parent?.remove(weaponPivot);
      weaponPivot.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          if (o.userData.isExtraWeaponGeo) {
            o.geometry.dispose();
          }
          const ms = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of ms) m.dispose();
        }
      });
      weaponPivot = null;
      weaponRootNode = null;
      muzzleSocket = null;
      forendSocket = null;
      loadedWeaponId = null;
    }
  };

  const attachWeapon = async (weaponId: WeaponSlotId, show: boolean) => {
    wantsWeaponVisible = show && weaponId !== 'none';
    if (weaponId === 'none' || !show) {
      clearWeapon();
      return;
    }
    if (loadedWeaponId === weaponId && weaponPivot) {
      weaponPivot.visible = show && currentState !== 'heal' && currentState !== 'emote';
      return;
    }
    const wDef = SELECTABLE_WEAPON_MAP[weaponId];
    if (!wDef || !wDef.modelUrl || !handBone) return;

    const req = ++weaponReqId;
    try {
      const isProc = isProceduralWeaponUrl(wDef.modelUrl);
      const wGltf = isProc ? null : await loadGltfCached(wDef.modelUrl);
      if (req !== weaponReqId || disposed) return;

      clearWeapon();
      handBone.updateWorldMatrix(true, false);
      const ws = new THREE.Vector3();
      handBone.getWorldScale(ws);
      const invScale = 1 / Math.max((ws.x + ws.y + ws.z) / 3, 0.001);

      const targetWorldLen = getWeaponWorldLength(weaponId);
      const prepared = isProc
        ? buildLuxuryWeaponPrepared(weaponId, targetWorldLen * invScale)
        : prepareWeaponHierarchy(wGltf!.scene, weaponId, targetWorldLen * invScale);
      if (isProc) {
        prepared.root.traverse((o) => {
          if (o instanceof THREE.Mesh) o.userData.isExtraWeaponGeo = true;
        });
      }

      const muzzleNode = new THREE.Object3D();
      muzzleNode.position.copy(prepared.muzzleLocal);
      prepared.root.add(muzzleNode);

      const forendNode = new THREE.Object3D();
      forendNode.position.copy(prepared.forendLocal);
      prepared.root.add(forendNode);

      const pivot = new THREE.Group();
      pivot.add(prepared.root);

      const basisMat = new THREE.Matrix4().makeBasis(
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(1, 0, 0),
        new THREE.Vector3(0, 0, -1),
      );
      pivot.quaternion.setFromRotationMatrix(basisMat);
      weaponBaseX = 0;
      weaponInvScale = invScale;
      // Anchor trigger/pistol grip snugly inside closed finger crease between palm and middle knuckle
      if (rightHandMidBone && rightHandMidBone.position.lengthSq() > 1e-6) {
        const palmLocal = rightHandMidBone.position.clone().normalize().multiplyScalar(0.066 * invScale);
        pivot.position.copy(palmLocal);
      } else {
        pivot.position.set(0, 0.066 * invScale, 0);
      }

      pivot.visible = show && currentState !== 'heal' && currentState !== 'emote';
      handBone.add(pivot);
      weaponPivot = pivot;
      weaponRootNode = prepared.root;
      muzzleSocket = muzzleNode;
      forendSocket = forendNode;
      currentHoldStyle = prepared.holdStyle;
      loadedWeaponId = weaponId;
      // Snap arm & weapon 2-bone IK immediately so the weapon never renders raised overhead on spawn frame 1
      if (!disposed) {
        try {
          update(0.016, 0);
        } catch {
          // update closure initialized below; guarded if invoked during initial sync setup
        }
      }
    } catch {
      // Optional prop
    }
  };

  // Setup AnimationMixer driven by motion-captured Mixamo FBX clips
  const mixer = new THREE.AnimationMixer(clonedScene);
  const actions: Partial<Record<AnimState, THREE.AnimationAction>> = {};

  const registerClip = (state: AnimState, clip: THREE.AnimationClip | null, loopOnce = false) => {
    if (!clip || disposed) return;
    const action = mixer.clipAction(clip);
    if (loopOnce) {
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
    } else {
      action.setLoop(THREE.LoopRepeat, Infinity);
    }
    actions[state] = action;
    if (currentState === state) {
      const prev = actions.idle;
      action.reset().play();
      if (prev && prev !== action) prev.crossFadeTo(action, 0.12, true);
    }
  };

  const hasWeaponEquipped = Boolean(
    customization?.equipRifle && (customization?.weaponId ?? 'ak') !== 'none',
  );
  const retargetedIdle = getRetargetedClip(characterId, 'idle', idleClipRaw, targetRestMap);
  const retargetedRifleIdle = getRetargetedClip(characterId, 'rifle_idle', rifleIdleRaw, targetRestMap);

  const initialIdleClip = hasWeaponEquipped
    ? (retargetedRifleIdle ?? retargetedIdle)
    : (retargetedIdle ?? retargetedRifleIdle);

  const builtInIdle = gltf.animations?.find((c) => c.name.toLowerCase().includes('idle')) ?? null;
  registerClip('idle', initialIdleClip ?? builtInIdle);
  if (retargetedRifleIdle) registerClip('aim', retargetedRifleIdle);
  if (actions.idle) {
    actions.idle.reset().play();
    mixer.update(0.016);
  }

  clonedScene.updateMatrixWorld(true);
  const posedBox = new THREE.Box3().setFromObject(clonedScene);
  if (Number.isFinite(posedBox.min.y)) {
    clonedScene.position.y -= posedBox.min.y;
    clonedScene.updateMatrixWorld(true);
  }
  const baseGroundedY = clonedScene.position.y;
  // Measure foot bone resting Y above ground (ankle-to-sole offset) for dynamic stride grounding
  let footSoleOffsetY = 0.085;
  if (leftFootBone || rightFootBone) {
    const _fp = new THREE.Vector3();
    let minFootY = Infinity;
    if (leftFootBone) {
      leftFootBone.getWorldPosition(_fp);
      minFootY = Math.min(minFootY, _fp.y);
    }
    if (rightFootBone) {
      rightFootBone.getWorldPosition(_fp);
      minFootY = Math.min(minFootY, _fp.y);
    }
    if (Number.isFinite(minFootY)) {
      footSoleOffsetY = Math.max(0.03, Math.min(0.18, minFootY));
    }
  }

  // Build world-aligned Headgear socket on Head bone & Back gear socket on Spine2 bone
  const posedHeadBox = new THREE.Box3().setFromObject(clonedScene);
  let headMount: THREE.Group | null = null;
  let headSkullTopY = 0.17;
  let headEyeY = 0.065;
  if (headBone) {
    const qHeadW = new THREE.Quaternion();
    const sHeadW = new THREE.Vector3();
    const pHeadW = new THREE.Vector3();
    headBone.getWorldQuaternion(qHeadW);
    headBone.getWorldScale(sHeadW);
    headBone.getWorldPosition(pHeadW);
    const invHeadS = 1 / Math.max((sHeadW.x + sHeadW.y + sHeadW.z) / 3, 0.001);
    headSkullTopY = Math.max(0.12, Math.min(0.24, posedHeadBox.max.y - pHeadW.y));
    headEyeY = headSkullTopY * 0.4;

    headMount = new THREE.Group();
    headMount.quaternion.copy(qHeadW).invert();
    headMount.scale.setScalar(invHeadS);
    headBone.add(headMount);
  }

  let backMount: THREE.Group | null = null;
  let meleeMount: THREE.Group | null = null;
  let heldMeleeMount: THREE.Group | null = null;
  if (spine2Bone) {
    const qSpineW = new THREE.Quaternion();
    const sSpineW = new THREE.Vector3();
    spine2Bone.getWorldQuaternion(qSpineW);
    spine2Bone.getWorldScale(sSpineW);
    const invSpineS = 1 / Math.max((sSpineW.x + sSpineW.y + sSpineW.z) / 3, 0.001);

    backMount = new THREE.Group();
    backMount.quaternion.copy(qSpineW).invert();
    backMount.scale.setScalar(invSpineS);
    spine2Bone.add(backMount);

    meleeMount = new THREE.Group();
    meleeMount.quaternion.copy(qSpineW).invert();
    meleeMount.scale.setScalar(invSpineS);
    spine2Bone.add(meleeMount);
  }
  if (handBone) {
    const sHandW = new THREE.Vector3();
    handBone.getWorldScale(sHandW);
    const invHandS = 1 / Math.max((sHandW.x + sHandW.y + sHandW.z) / 3, 0.001);
    heldMeleeMount = new THREE.Group();
    heldMeleeMount.scale.setScalar(invHandS);
    heldMeleeMount.position.set(0, 0.055 * invHandS, 0);
    heldMeleeMount.visible = false;
    handBone.add(heldMeleeMount);
  }

  // Visible 3D Bandage Wrap prop around right forearm for 'heal' animation
  let bandageWrapGroup: THREE.Group | null = null;
  const bandageCoils: THREE.Mesh[] = [];
  if (rightForeArmBone) {
    const sArmW = new THREE.Vector3();
    rightForeArmBone.getWorldScale(sArmW);
    const invArmS = 1 / Math.max((sArmW.x + sArmW.y + sArmW.z) / 3, 0.001);
    bandageWrapGroup = new THREE.Group();
    bandageWrapGroup.scale.setScalar(invArmS);
    bandageWrapGroup.visible = false;

    const wrapWhiteMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.72,
      metalness: 0.02,
      emissive: '#e2e8f0',
      emissiveIntensity: 0.12,
    });
    const crossGreenMat = new THREE.MeshStandardMaterial({
      color: '#10b981',
      emissive: '#34d399',
      emissiveIntensity: 0.55,
      roughness: 0.35,
    });

    for (let i = 0; i < 4; i++) {
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.015, 8, 18), wrapWhiteMat);
      coil.rotation.x = Math.PI * 0.5;
      coil.rotation.y = (i % 2 === 0 ? 1 : -1) * 0.14;
      coil.position.y = 0.07 + i * 0.028;
      bandageCoils.push(coil);
      bandageWrapGroup.add(coil);
    }

    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.014, 0.16), wrapWhiteMat);
    tail.position.set(0.052, 0.12, 0.06);
    tail.rotation.y = 0.4;
    bandageWrapGroup.add(tail);

    const medBadge = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.028, 0.015), crossGreenMat);
    medBadge.position.set(0, 0.11, 0.065);
    bandageWrapGroup.add(medBadge);

    rightForeArmBone.add(bandageWrapGroup);
  }

  // Stream remaining mocap combat animations in parallel without blocking initial hero spawn
  void Promise.all([
    loadMixamoClipCached('walk'),
    loadMixamoClipCached('rifle_run'),
    loadMixamoClipCached('rifle_fire'),
    loadMixamoClipCached('jump'),
    loadMixamoClipCached('death'),
  ]).then(([walkRaw, rifleRunRaw, fireRaw, jumpRaw, deathRaw]) => {
    if (disposed) return;
    const rWalk = getRetargetedClip(characterId, 'walk', walkRaw, targetRestMap);
    const rRifleRun = getRetargetedClip(characterId, 'rifle_run', rifleRunRaw, targetRestMap);
    const rFire = getRetargetedClip(characterId, 'rifle_fire', fireRaw, targetRestMap);
    const rJump = getRetargetedClip(characterId, 'jump', jumpRaw, targetRestMap);
    const rDeath = getRetargetedClip(characterId, 'death', deathRaw, targetRestMap);

    registerClip('walk', rWalk ?? gltf.animations?.find((c) => /walk/i.test(c.name)) ?? null);
    registerClip('run', rRifleRun ?? rWalk ?? gltf.animations?.find((c) => /run/i.test(c.name)) ?? null);
    registerClip('fire', rFire);
    registerClip('jump', rJump, true);
    registerClip('death', rDeath, true);
  });

  let fireKick = 0;
  let currentMoveSpeed = 0;
  let crouchBlend = 0;
  let proneBlend = 0;
  let aimPitchRad = 0;
  let isAimingFlag = false;
  let isProneFlag = false;
  let unarmedMode = false;
  let activeMeleeId: MeleeId | undefined = customization?.meleeId;
  let meleeSwingTimer = 0;
  let meleeSwingDuration = 0.28;
  let meleeSwingKind: 'scythe' | 'knife' | 'fist' = 'fist';
  let footGroundOffsetSmoothed = 0;
  let activeEmoteId: EmoteId | null = null;
  let emoteLoop = false;
  let emoteElapsed = 0;
  let jumpPhase: 'none' | 'prejump' | 'airborne' | 'vault' = 'none';
  let jumpVaultT = 0;
  let terrainSlopeDeg = 0;
  let terrainSlopeForwardDot = 0;
  let landingImpact01 = 0;
  let runningHoldFlag = false;
  let smoothedSlopeLean = 0;
  let smoothedLandingDip = 0;
  let decelLeanTarget = 0;
  let smoothedDecelLean = 0;
  let weaponSwapTimer = 0;
  const WEAPON_SWAP_SEC = 0.36;

  // Scratch vectors & quaternions for world-accurate bone & weapon orientation
  const _deltaQ = new THREE.Quaternion();
  const _euler = new THREE.Euler();
  const _muzzleFallback = new THREE.Vector3();
  const _pA = new THREE.Vector3();
  const _pB = new THREE.Vector3();
  const _curDirW = new THREE.Vector3();
  const _targetDirW = new THREE.Vector3();
  const _rootQuat = new THREE.Quaternion();
  const _boneWQ = new THREE.Quaternion();
  const _dqWorld = new THREE.Quaternion();
  const _dqLocal = new THREE.Quaternion();
  const _identQ = new THREE.Quaternion();
  const _aimDirW = new THREE.Vector3();
  const _gunUpW = new THREE.Vector3();
  const _gunRightW = new THREE.Vector3();
  const _gunWorldMat = new THREE.Matrix4();
  const _gunWorldQ = new THREE.Quaternion();
  const _recoilQ = new THREE.Quaternion();
  const _tmpV1 = new THREE.Vector3();
  const _tmpV2 = new THREE.Vector3();
  const _parentWQ = new THREE.Quaternion();
  const _desiredHeadWQ = new THREE.Quaternion();
  const _desiredHeadLQ = new THREE.Quaternion();
  const _ikS = new THREE.Vector3();
  const _ikE = new THREE.Vector3();
  const _ikW = new THREE.Vector3();
  const _ikDir = new THREE.Vector3();
  const _ikBendDir = new THREE.Vector3();
  const _ikElbowTarget = new THREE.Vector3();
  const _lShW = new THREE.Vector3();
  const _rShW = new THREE.Vector3();
  const _sternumW = new THREE.Vector3();
  const _rigLeftW = new THREE.Vector3();
  const _rigUpW = new THREE.Vector3();
  const _rigFwdW = new THREE.Vector3();
  const _gripTargetW = new THREE.Vector3();
  const _rHandTargetW = new THREE.Vector3();
  const _rHandAxisW = new THREE.Vector3();
  const _rPoleW = new THREE.Vector3();
  const _lPoleW = new THREE.Vector3();
  const _forendPosW = new THREE.Vector3();
  const _lHandAxisW = new THREE.Vector3();

  const applyLocalOffset = (bone: THREE.Object3D | null, rx: number, ry: number, rz: number) => {
    if (!bone) return;
    _euler.set(rx, ry, rz, 'XYZ');
    _deltaQ.setFromEuler(_euler);
    bone.quaternion.multiply(_deltaQ);
  };

  /** Rotates bone around rig +X axis (left). In rig space (+Z fwd, +Y up, +X left):
   *  NEGATIVE angle swings a hanging limb FORWARD (+Z) (hip flexion).
   *  POSITIVE angle bends a knee BACKWARD (-Z) or leans torso FORWARD (+Z).
   *  Immune to Mixamo's 180° Z-flipped local bone axes across all GLB rigs! */
  const rotateBoneAroundRigX = (bone: THREE.Object3D | null, angleRad: number) => {
    if (!bone || Math.abs(angleRad) < 1e-4) return;
    root.getWorldQuaternion(_rootQuat);
    _tmpV1.set(1, 0, 0).applyQuaternion(_rootQuat).normalize();
    _dqWorld.setFromAxisAngle(_tmpV1, angleRad);
    bone.getWorldQuaternion(_boneWQ);
    _dqLocal.copy(_boneWQ).invert().multiply(_dqWorld).multiply(_boneWQ);
    bone.quaternion.multiply(_dqLocal);
    bone.updateWorldMatrix(false, true);
  };

  /** Rotates bone around rig +Y axis cleanly across any Mixamo bone rest orientation */
  const rotateBoneAroundRigY = (bone: THREE.Object3D | null, angleRad: number) => {
    if (!bone || Math.abs(angleRad) < 1e-4) return;
    root.getWorldQuaternion(_rootQuat);
    _tmpV1.set(0, 1, 0).applyQuaternion(_rootQuat).normalize();
    _dqWorld.setFromAxisAngle(_tmpV1, angleRad);
    bone.getWorldQuaternion(_boneWQ);
    _dqLocal.copy(_boneWQ).invert().multiply(_dqWorld).multiply(_boneWQ);
    bone.quaternion.multiply(_dqLocal);
    bone.updateWorldMatrix(false, true);
  };

  /** Rotates bone around rig +Z axis (forward) cleanly across any Mixamo bone rest orientation */
  const rotateBoneAroundRigZ = (bone: THREE.Object3D | null, angleRad: number) => {
    if (!bone || Math.abs(angleRad) < 1e-4) return;
    root.getWorldQuaternion(_rootQuat);
    _tmpV1.set(0, 0, 1).applyQuaternion(_rootQuat).normalize();
    _dqWorld.setFromAxisAngle(_tmpV1, angleRad);
    bone.getWorldQuaternion(_boneWQ);
    _dqLocal.copy(_boneWQ).invert().multiply(_dqWorld).multiply(_boneWQ);
    bone.quaternion.multiply(_dqLocal);
    bone.updateWorldMatrix(false, true);
  };

  /** Rotates bone segment (bone -> childBone) directly toward a world-space unit direction */
  const rotateWorldSegmentToward = (
    bone: THREE.Object3D | null,
    childBone: THREE.Object3D | null,
    wx: number,
    wy: number,
    wz: number,
    blend: number,
  ) => {
    if (!bone || !childBone || blend <= 0.001) return;
    bone.getWorldPosition(_pA);
    childBone.getWorldPosition(_pB);
    _curDirW.subVectors(_pB, _pA);
    if (_curDirW.lengthSq() < 1e-6) return;
    _curDirW.normalize();

    _targetDirW.set(wx, wy, wz);
    if (_targetDirW.lengthSq() < 1e-6) return;
    _targetDirW.normalize();

    _dqWorld.setFromUnitVectors(_curDirW, _targetDirW);
    bone.getWorldQuaternion(_boneWQ);
    _dqLocal.copy(_boneWQ).invert().multiply(_dqWorld).multiply(_boneWQ);
    _identQ.identity().slerp(_dqLocal, THREE.MathUtils.clamp(blend, 0, 1));
    bone.quaternion.multiply(_identQ);
    bone.updateWorldMatrix(false, true);
  };

  /** Rotates bone in rig-relative direction (where +Z = forward, +Y = up, +X = character left) cleanly across any Mixamo rest roll */
  const rotateBoneSegmentToward = (
    bone: THREE.Object3D | null,
    childBone: THREE.Object3D | null,
    desiredLocalDirX: number,
    desiredLocalDirY: number,
    desiredLocalDirZ: number,
    blend: number,
  ) => {
    if (!bone || !childBone || blend <= 0.001) return;
    root.getWorldQuaternion(_rootQuat);
    _targetDirW.set(desiredLocalDirX, desiredLocalDirY, desiredLocalDirZ).normalize().applyQuaternion(_rootQuat);
    rotateWorldSegmentToward(bone, childBone, _targetDirW.x, _targetDirW.y, _targetDirW.z, blend);
  };

  /** Zero-allocation analytical 2-bone limb IK solver keeping wrist locked to exact world target */
  const solveTwoBoneIK = (
    shoulderBone: THREE.Object3D | null,
    elbowBone: THREE.Object3D | null,
    wristBone: THREE.Object3D | null,
    targetWristW: THREE.Vector3,
    poleDirW: THREE.Vector3,
    blend = 1.0,
  ) => {
    if (!shoulderBone || !elbowBone || !wristBone || blend <= 0.001) return;
    shoulderBone.getWorldPosition(_ikS);
    elbowBone.getWorldPosition(_ikE);
    wristBone.getWorldPosition(_ikW);

    const l1 = _ikS.distanceTo(_ikE);
    const l2 = _ikE.distanceTo(_ikW);
    if (l1 < 0.05 || l2 < 0.05) return;

    _ikDir.subVectors(targetWristW, _ikS);
    const rawDist = _ikDir.length();
    if (rawDist < 1e-5) return;
    _ikDir.divideScalar(rawDist);

    const minD = Math.abs(l1 - l2) + 0.025;
    const maxD = l1 + l2 - 0.008;
    const dist = THREE.MathUtils.clamp(rawDist, minD, maxD);

    const cosAngle = THREE.MathUtils.clamp(
      (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist),
      -0.999,
      0.999,
    );
    const a = l1 * cosAngle;
    const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));

    _ikBendDir.copy(poleDirW).addScaledVector(_ikDir, -poleDirW.dot(_ikDir));
    if (_ikBendDir.lengthSq() < 1e-5) {
      _ikBendDir.set(0, -1, 0).addScaledVector(_ikDir, _ikDir.y);
    }
    _ikBendDir.normalize();

    _ikElbowTarget.copy(_ikS).addScaledVector(_ikDir, a).addScaledVector(_ikBendDir, h);
    rotateWorldSegmentToward(
      shoulderBone,
      elbowBone,
      _ikElbowTarget.x - _ikS.x,
      _ikElbowTarget.y - _ikS.y,
      _ikElbowTarget.z - _ikS.z,
      blend,
    );

    elbowBone.getWorldPosition(_ikE);
    rotateWorldSegmentToward(
      elbowBone,
      wristBone,
      targetWristW.x - _ikE.x,
      targetWristW.y - _ikE.y,
      targetWristW.z - _ikE.z,
      blend,
    );
  };

  const setMoveSpeed = (speed: number) => {
    currentMoveSpeed = speed;
    if (currentState === 'run' && actions.run) {
      actions.run.timeScale = Math.max(0.68, Math.min(1.22, speed / 5.4));
    } else if (currentState === 'walk' && actions.walk) {
      actions.walk.timeScale = Math.max(0.55, Math.min(1.18, speed / 3.0));
    } else if (currentState === 'crouch' && actions.walk) {
      actions.walk.timeScale = Math.max(0.45, Math.min(1.05, speed / 2.6));
    }
  };

  const setLocomotionContext = (
    slopeDeg: number,
    slopeForwardDot: number,
    impact01: number,
    isRunningHold = false,
  ) => {
    terrainSlopeDeg = slopeDeg;
    terrainSlopeForwardDot = slopeForwardDot;
    landingImpact01 = impact01;
    runningHoldFlag = isRunningHold;
  };

  const setUnarmedMode = (unarmed: boolean, meleeId?: MeleeId) => {
    unarmedMode = unarmed;
    if (meleeId !== undefined) activeMeleeId = meleeId;
    if (weaponPivot) {
      weaponPivot.visible = !unarmedMode && wantsWeaponVisible && currentState !== 'heal' && currentState !== 'emote';
    }
    if (meleeMount) {
      meleeMount.visible = !unarmedMode;
    }
    if (heldMeleeMount) {
      disposeGroupMeshes(heldMeleeMount);
      if (unarmedMode && activeMeleeId) {
        const held = buildMeleeGeometry(activeMeleeId);
        held.rotation.set(Math.PI * 0.42, 0, -0.15);
        heldMeleeMount.add(held);
        heldMeleeMount.visible = currentState !== 'heal' && currentState !== 'emote';
      } else {
        heldMeleeMount.visible = false;
      }
    }
  };

  const triggerMeleeSwing = (kind: 'scythe' | 'knife' | 'fist') => {
    meleeSwingKind = kind;
    meleeSwingDuration = kind === 'scythe' ? 0.36 : kind === 'knife' ? 0.25 : 0.28;
    meleeSwingTimer = meleeSwingDuration;
  };

  const setAnimState = (next: AnimState) => {
    if (next === 'fire') {
      fireKick = 1.0;
      if (isProneFlag || currentState === 'prone') {
        return;
      }
      if (currentMoveSpeed > 0.25 && (currentState === 'run' || currentState === 'walk' || currentState === 'crouch')) {
        return;
      }
    }
    if (next !== 'emote') {
      activeEmoteId = null;
      emoteLoop = false;
    }
    if (next === currentState) {
      const curAction = actions[currentState];
      if (curAction && !curAction.isRunning()) {
        curAction.reset().play();
      }
      return;
    }
    const prevAction = actions[currentState];
    const resolvedTargetKey: AnimState =
      next === 'heal' || next === 'emote'
        ? 'idle'
        : next === 'crouch' && currentMoveSpeed > 0.35
          ? 'walk'
          : next;
    const nextAction = actions[resolvedTargetKey] ?? actions.idle;
    if (nextAction && nextAction !== prevAction) {
      nextAction.reset();
      if (next === 'death') {
        nextAction.setLoop(THREE.LoopOnce, 1);
        nextAction.clampWhenFinished = true;
        nextAction.timeScale = 1.35;
      } else if (next === 'jump') {
        nextAction.setLoop(THREE.LoopOnce, 1);
        nextAction.clampWhenFinished = true;
        // Start Mixamo jump.fbx right at takeoff extension for an athletic, crisp jump arc
        const dur = nextAction.getClip()?.duration ?? 0;
        if (dur > 1.2) nextAction.time = 0.22;
        nextAction.timeScale = 1.0;
      } else if (next === 'run') {
        nextAction.timeScale = Math.max(0.68, Math.min(1.22, (currentMoveSpeed || 5.2) / 5.4));
      } else if (next === 'walk') {
        nextAction.timeScale = Math.max(0.55, Math.min(1.18, (currentMoveSpeed || 3.0) / 3.0));
      } else if (next === 'crouch') {
        nextAction.timeScale = Math.max(0.45, Math.min(1.05, (currentMoveSpeed || 2.1) / 2.6));
      } else {
        nextAction.timeScale = 1.0;
      }
      nextAction.play();
      if (prevAction) {
        const fadeDur =
          next === 'death' ? 0.1 : currentState === 'jump' || next === 'jump' ? 0.04 : 0.1;
        prevAction.crossFadeTo(nextAction, fadeDur, true);
      }
    }
    currentState = next;
    if (weaponPivot) {
      weaponPivot.visible = wantsWeaponVisible && currentState !== 'heal' && currentState !== 'emote';
    }
    if (bandageWrapGroup) {
      bandageWrapGroup.visible = currentState === 'heal';
    }
  };

  const playEmote = (emoteId: EmoteId, loop = false) => {
    activeEmoteId = emoteId;
    emoteLoop = loop;
    emoteElapsed = 0;
    setAnimState('emote');
  };

  const stopEmote = () => {
    if (currentState === 'emote') {
      activeEmoteId = null;
      emoteLoop = false;
      setAnimState('idle');
    }
  };

  const applyCustomization = (custom: CharacterCustomization) => {
    const outfitHex = custom.outfitTintHex || '#ffffff';
    const isDefaultOutfit =
      custom.outfitId === 'outfit_default' && outfitHex.toLowerCase() === '#ffffff';
    const outfitColor = new THREE.Color(outfitHex);
    const pantsHex = custom.pantsHex || '#ffffff';
    const isDefaultPants = pantsHex.toLowerCase() === '#ffffff';
    const pantsColor = new THREE.Color(pantsHex);
    const visorColor = new THREE.Color(custom.visorHex || '#d4af37');

    for (const m of matMeta) {
      if (m.kind === 'eye' || m.kind === 'skin' || m.kind === 'hair') {
        m.mat.color.copy(m.baseColor);
      } else if (m.kind === 'top') {
        if (isDefaultOutfit) m.mat.color.copy(m.baseColor);
        else m.mat.color.copy(m.baseColor).lerp(outfitColor, 0.42);
      } else if (m.kind === 'bottom' || m.kind === 'shoes') {
        if (isDefaultPants) m.mat.color.copy(m.baseColor);
        else m.mat.color.copy(m.baseColor).lerp(pantsColor, 0.42);
      } else if (m.kind === 'visor') {
        m.mat.color.copy(visorColor);
        if ('emissive' in m.mat && m.mat.emissive) {
          m.mat.emissive.copy(visorColor);
          if ('emissiveIntensity' in m.mat) {
            m.mat.emissiveIntensity = 1.15;
          }
        }
      } else if (isDefaultOutfit) {
        m.mat.color.copy(m.baseColor);
      } else {
        m.mat.color.copy(m.baseColor).lerp(outfitColor, 0.36);
      }
      m.mat.needsUpdate = true;
    }

    // Mount 3D Headgear / Glasses onto Head bone
    if (headMount) {
      disposeGroupMeshes(headMount);
      const hg = HAIRSTYLE_MAP[custom.hairStyleId];
      const kind: HeadgearKind = hg?.headgearKind ?? 'none';
      if (kind !== 'none' && hg) {
        const gear = buildHeadgearProp(
          kind,
          hg.colorHex,
          custom.visorHex || hg.visorHex,
          headSkullTopY,
          headEyeY,
        );
        headMount.add(gear);
      }
    }

    // Mount 3D Backpack & Melee on Spine2 bone
    if (backMount) {
      disposeGroupMeshes(backMount);
      if (custom.backpackId) {
        backMount.add(buildBackpackProp(custom.backpackId));
      }
    }
    if (meleeMount) {
      disposeGroupMeshes(meleeMount);
      activeMeleeId = custom.meleeId;
      if (custom.meleeId) {
        meleeMount.add(buildMeleeProp(custom.meleeId));
      }
      meleeMount.visible = !unarmedMode;
    }
    if (heldMeleeMount && unarmedMode) {
      disposeGroupMeshes(heldMeleeMount);
      if (activeMeleeId) {
        const held = buildMeleeGeometry(activeMeleeId);
        held.rotation.set(Math.PI * 0.42, 0, -0.15);
        heldMeleeMount.add(held);
      }
    }

    const chosenWeapon: WeaponSlotId = custom.equipRifle
      ? (custom.weaponId ?? 'ak')
      : 'none';
    void attachWeapon(chosenWeapon, !unarmedMode && chosenWeapon !== 'none');

    if (retargetedRifleIdle && retargetedIdle && currentState === 'idle') {
      const targetClip = chosenWeapon !== 'none' ? retargetedRifleIdle : retargetedIdle;
      const curAction = actions.idle;
      if (curAction && curAction.getClip() !== targetClip) {
        const nextAction = mixer.clipAction(targetClip);
        nextAction.reset().play();
        curAction.crossFadeTo(nextAction, 0.25, true);
        actions.idle = nextAction;
      }
    }
  };

  if (customization) {
    applyCustomization(customization);
  }

  const setJumpPhase = (phase: 'none' | 'prejump' | 'airborne' | 'vault', vaultT = 0) => {
    jumpPhase = phase;
    jumpVaultT = vaultT;
  };

  const update = (delta: number, elapsed: number) => {
    mixer.update(delta);
    // Single authoritative matrix update per frame after mixer writes bone transforms
    root.updateMatrixWorld(true);

    const targetCrouch = !isProneFlag && (currentState === 'crouch' || jumpPhase === 'prejump') ? 1 : 0;
    const targetProne = isProneFlag || currentState === 'prone' ? 1 : 0;
    crouchBlend = THREE.MathUtils.damp(crouchBlend, targetCrouch, jumpPhase === 'airborne' ? 28 : jumpPhase === 'prejump' ? 26 : 14, delta);
    proneBlend = THREE.MathUtils.damp(proneBlend, targetProne, 22, delta);
    modelWrap.scale.y = 1;

    smoothedLandingDip = THREE.MathUtils.damp(smoothedLandingDip, landingImpact01, 20, delta);
    const vaultTuckY = jumpPhase === 'vault' ? Math.sin(jumpVaultT * Math.PI) * 0.14 : 0;
    // Note: actual crouch/stride vertical ground anchoring is computed AFTER leg/knee bone rotations below
    // so both stationary crouch and crouch-walk keep the lowest boot sole strictly flush at y=0 (never sinking!).
    if (jumpPhase === 'airborne') {
      footGroundOffsetSmoothed = THREE.MathUtils.damp(footGroundOffsetSmoothed, 0, 18, delta);
      clonedScene.position.y = baseGroundedY + footGroundOffsetSmoothed;
    } else if (proneBlend > 0.15) {
      footGroundOffsetSmoothed = THREE.MathUtils.damp(footGroundOffsetSmoothed, 0, 18, delta);
      clonedScene.position.y = baseGroundedY + proneBlend * 0.14;
    } else if (currentState === 'death') {
      footGroundOffsetSmoothed = THREE.MathUtils.damp(footGroundOffsetSmoothed, -0.02, 12, delta);
      clonedScene.position.y = baseGroundedY + footGroundOffsetSmoothed;
    } else if (jumpPhase === 'vault') {
      clonedScene.position.y = baseGroundedY + vaultTuckY;
    }

    const slopeIntensity = THREE.MathUtils.clamp((terrainSlopeDeg - 8) / 30, 0, 1);
    const isMoving = currentState === 'walk' || currentState === 'run' || currentState === 'crouch';
    const rawSlopeLean =
      isMoving && jumpPhase === 'none'
        ? slopeIntensity * (terrainSlopeForwardDot > 0.12 ? 0.16 : terrainSlopeForwardDot < -0.12 ? -0.08 : 0)
        : 0;
    smoothedSlopeLean = THREE.MathUtils.damp(smoothedSlopeLean, rawSlopeLean, 10, delta);
    smoothedDecelLean = THREE.MathUtils.damp(smoothedDecelLean, decelLeanTarget, 14, delta);
    decelLeanTarget = Math.max(0, decelLeanTarget - delta * 4.5);

    const isCombatAimState = isAimingFlag || currentState === 'aim' || currentState === 'fire' || fireKick > 0.02;
    // Note: in rig space (+Z forward, +Y up, +X left), POSITIVE rotation.x leans FORWARD (+Z)!
    const targetTilt =
      currentState === 'death' && !actions.death
        ? Math.PI * 0.48
        : proneBlend > 0.08
          ? proneBlend * 1.44
          : currentState === 'downed'
            ? 0.36
            : currentState === 'reviving'
              ? 0.32
              : jumpPhase === 'vault'
                ? 0.42 * Math.sin(jumpVaultT * Math.PI)
                : jumpPhase === 'prejump'
                  ? 0.22
                  : currentState === 'run' && !isCombatAimState
                    ? 0.09 + smoothedSlopeLean + smoothedDecelLean * 0.14
                    : crouchBlend * 0.22 + smoothedSlopeLean + smoothedDecelLean * 0.14 + smoothedLandingDip * 0.12;
    if (proneBlend > 0.02) {
      modelWrap.rotation.x = proneBlend * 1.44;
    } else {
      modelWrap.rotation.x = THREE.MathUtils.damp(modelWrap.rotation.x, targetTilt, 18, delta);
    }

    // Derive exact stride phase synced 1:1 with the active Mixamo mocap clip so arms, torso & slope lifts lock to real footfalls
    const activeLocomotionAction =
      currentState === 'run' ? actions.run : (currentState === 'walk' || (currentState === 'crouch' && isMoving)) ? actions.walk : null;
    const hasActiveMocapStride = Boolean(
      activeLocomotionAction &&
        activeLocomotionAction.getClip().duration > 0.05 &&
        activeLocomotionAction.getEffectiveWeight() > 0.15,
    );
    const clipPhaseRad =
      hasActiveMocapStride && activeLocomotionAction
        ? (activeLocomotionAction.time / activeLocomotionAction.getClip().duration) * Math.PI * 2
        : elapsed * (runningHoldFlag || currentState === 'run' ? 6.2 : currentState === 'crouch' ? 3.8 : 4.2);

    // 0.5 Exact Rig-Space Leg & Knee Articulation (preserves Mixamo mocap's 74°–105° knee flexion!)
    // Negative rig-X rotates thigh FORWARD (+Z); POSITIVE rig-X bends knee BACKWARD (-Z).
    if (currentState !== 'death') {
      if (proneBlend > 0.25) {
        // Flat prone legs extended backward behind character with subtle natural knee rest bend
        rotateBoneAroundRigX(leftUpLegBone, 0.06 * proneBlend);
        rotateBoneAroundRigZ(leftUpLegBone, -0.08 * proneBlend);
        rotateBoneAroundRigX(leftLegBone, 0.18 * proneBlend);
        rotateBoneAroundRigX(rightUpLegBone, 0.06 * proneBlend);
        rotateBoneAroundRigZ(rightUpLegBone, 0.08 * proneBlend);
        rotateBoneAroundRigX(rightLegBone, 0.18 * proneBlend);
      } else if (jumpPhase === 'prejump') {
        // Spring coil before launch: thighs forward, knees deeply bent backward
        rotateBoneAroundRigX(leftUpLegBone, -0.44);
        rotateBoneAroundRigX(leftLegBone, 0.78);
        rotateBoneAroundRigX(rightUpLegBone, -0.44);
        rotateBoneAroundRigX(rightLegBone, 0.78);
      } else if (jumpPhase === 'airborne' && !actions.jump) {
        // Fallback tuck only when Mixamo jump.fbx has not loaded yet
        rotateBoneAroundRigX(leftUpLegBone, -0.36);
        rotateBoneAroundRigX(leftLegBone, 0.62);
        rotateBoneAroundRigX(rightUpLegBone, 0.22);
        rotateBoneAroundRigX(rightLegBone, 0.72);
      } else if (currentState === 'downed') {
        rotateBoneAroundRigX(leftUpLegBone, -0.88);
        rotateBoneAroundRigX(leftLegBone, 1.28);
        rotateBoneAroundRigX(rightUpLegBone, -0.42);
        rotateBoneAroundRigX(rightLegBone, 1.05);
      } else if (currentState === 'reviving') {
        rotateBoneAroundRigX(leftUpLegBone, -0.78);
        rotateBoneAroundRigX(leftLegBone, 1.12);
        rotateBoneAroundRigX(rightUpLegBone, -0.62);
        rotateBoneAroundRigX(rightLegBone, 0.96);
      } else {
        // When Mixamo rifle_run.fbx / walk.fbx is active, DO NOT overwrite its real mocap knee bends!
        // Only run procedural stride fallback if the clip is still streaming.
        if (isMoving && jumpPhase === 'none' && !hasActiveMocapStride) {
          const swingAmp = currentState === 'run' ? 0.56 : 0.34;
          const thighSwingL = Math.sin(clipPhaseRad);
          const thighSwingR = -thighSwingL;
          // Swing thigh forward/back around rig X (negative = forward, positive = back)
          rotateBoneAroundRigX(leftUpLegBone, -thighSwingL * swingAmp);
          rotateBoneAroundRigX(rightUpLegBone, -thighSwingR * swingAmp);
          // Anatomical knee bend ALWAYS POSITIVE (bends shin backward, peak on swing recovery!)
          const kneeL = (0.14 + Math.max(0, Math.cos(clipPhaseRad)) * 0.85) * (currentState === 'run' ? 1.0 : 0.68);
          const kneeR = (0.14 + Math.max(0, -Math.cos(clipPhaseRad)) * 0.85) * (currentState === 'run' ? 1.0 : 0.68);
          rotateBoneAroundRigX(leftLegBone, kneeL);
          rotateBoneAroundRigX(rightLegBone, kneeR);
        }

        // Smooth natural crouch hip/knee flexion works cleanly for BOTH stationary crouch AND crouch-walking
        if (crouchBlend > 0.04 && jumpPhase === 'none') {
          const scaleC = isMoving && hasActiveMocapStride ? 0.52 : 1.0;
          rotateBoneAroundRigX(leftUpLegBone, -0.52 * crouchBlend * scaleC);
          rotateBoneAroundRigX(leftLegBone, 0.94 * crouchBlend * scaleC);
          rotateBoneAroundRigX(rightUpLegBone, -0.44 * crouchBlend * scaleC);
          rotateBoneAroundRigX(rightLegBone, 0.84 * crouchBlend * scaleC);
        }

        const uphillFactor =
          isMoving && terrainSlopeForwardDot > 0.12 ? slopeIntensity * terrainSlopeForwardDot : 0;
        const downhillFactor =
          isMoving && terrainSlopeForwardDot < -0.12 ? slopeIntensity * -terrainSlopeForwardDot : 0;
        if (uphillFactor > 0.04) {
          const strideSin = Math.sin(clipPhaseRad);
          const liftL = Math.max(0, strideSin) * uphillFactor * 0.28;
          const liftR = Math.max(0, -strideSin) * uphillFactor * 0.28;
          rotateBoneAroundRigX(leftUpLegBone, -liftL);
          rotateBoneAroundRigX(leftLegBone, liftL * 1.1);
          rotateBoneAroundRigX(rightUpLegBone, -liftR);
          rotateBoneAroundRigX(rightLegBone, liftR * 1.1);
        } else if (downhillFactor > 0.04) {
          const ext = downhillFactor * 0.16;
          rotateBoneAroundRigX(leftUpLegBone, -ext * 0.45);
          rotateBoneAroundRigX(leftLegBone, ext * 0.65);
          rotateBoneAroundRigX(rightUpLegBone, -ext * 0.45);
          rotateBoneAroundRigX(rightLegBone, ext * 0.65);
        }
        // Cross-slope differential foot leveling
        const crossSlope = slopeIntensity * Math.max(0, 1 - Math.abs(terrainSlopeForwardDot));
        if (crossSlope > 0.1 && terrainSlopeDeg > 12) {
          rotateBoneAroundRigX(leftUpLegBone, -crossSlope * 0.18);
          rotateBoneAroundRigX(leftLegBone, crossSlope * 0.28);
          rotateBoneAroundRigX(rightUpLegBone, crossSlope * 0.06);
          rotateBoneAroundRigX(rightLegBone, crossSlope * 0.08);
        }
        // Landing shock absorption: thighs forward & knees bend BACKWARD up to ~40° (0.70 rad)
        if (smoothedLandingDip > 0.025) {
          const flex = smoothedLandingDip * 0.7;
          rotateBoneAroundRigX(leftUpLegBone, -flex * 0.52);
          rotateBoneAroundRigX(leftLegBone, flex);
          rotateBoneAroundRigX(rightUpLegBone, -flex * 0.52);
          rotateBoneAroundRigX(rightLegBone, flex);
        }
      }
    }

    // Post-leg-rotation exact foot-bone ground anchoring: prevents legs from sinking into floor during crouch, crouch-walk, prejump & landing dip
    if (
      jumpPhase !== 'airborne' &&
      jumpPhase !== 'vault' &&
      currentState !== 'death' &&
      currentState !== 'downed' &&
      proneBlend <= 0.15 &&
      (leftFootBone || rightFootBone)
    ) {
      let minFootWorldY = Infinity;
      if (leftFootBone) {
        leftFootBone.updateWorldMatrix(true, false);
        leftFootBone.getWorldPosition(_tmpV1);
        minFootWorldY = Math.min(minFootWorldY, _tmpV1.y);
      }
      if (rightFootBone) {
        rightFootBone.updateWorldMatrix(true, false);
        rightFootBone.getWorldPosition(_tmpV1);
        minFootWorldY = Math.min(minFootWorldY, _tmpV1.y);
      }
      if (Number.isFinite(minFootWorldY)) {
        const currentFootAboveRoot = minFootWorldY - root.position.y;
        const deltaLift = footSoleOffsetY - currentFootAboveRoot;
        const targetSceneY = THREE.MathUtils.clamp(
          clonedScene.position.y + deltaLift,
          baseGroundedY - 0.5,
          baseGroundedY + 0.55,
        );
        // Snap firmly upward so soles never penetrate the ground; damp gently downward for natural weight
        const prevY = clonedScene.position.y;
        const nextY =
          targetSceneY > prevY
            ? Math.max(targetSceneY - 0.008, THREE.MathUtils.damp(prevY, targetSceneY, 46, delta))
            : THREE.MathUtils.damp(prevY, targetSceneY, 20, delta);
        clonedScene.position.y = nextY;
        if (Math.abs(nextY - prevY) > 0.0005) {
          clonedScene.updateMatrixWorld(true);
        }
        footGroundOffsetSmoothed = nextY - baseGroundedY;
      }
    }

    // 1. Heal procedural bandage-wrapping animation + spinning cloth bands
    if (currentState === 'heal') {
      if (bandageWrapGroup) bandageWrapGroup.visible = true;
      if (weaponPivot) weaponPivot.visible = false;

      const wrapPhase = elapsed * 7.2;
      // Hold right forearm cleanly out in front of chest so white gauze wrap is unmistakable
      rotateBoneSegmentToward(rightArmBone, rightForeArmBone, -0.32, -0.58, 0.74, 0.92);
      rotateBoneSegmentToward(rightForeArmBone, handBone, 0.78, 0.28, 0.56, 0.95);
      // Left forearm smoothly orbits around the right wrist simulating active bandaging
      const orbX = Math.sin(wrapPhase) * 0.34;
      const orbY = Math.cos(wrapPhase) * 0.34;
      rotateBoneSegmentToward(leftArmBone, leftForeArmBone, 0.36 + orbX * 0.25, -0.48 + orbY * 0.25, 0.8, 0.9);
      rotateBoneSegmentToward(leftForeArmBone, leftHandBone, -0.62 + orbX, 0.24 + orbY, 0.68, 0.94);

      for (let i = 0; i < bandageCoils.length; i++) {
        bandageCoils[i].rotation.z = wrapPhase + i * 0.8;
      }
    } else if (bandageWrapGroup) {
      bandageWrapGroup.visible = false;
    }

    // 2. Expressive 3D Emote animations using universal world-space limb targeting
    let posedGunInBranch = false;
    if (currentState === 'emote' && activeEmoteId) {
      if (weaponPivot) weaponPivot.visible = false;
      emoteElapsed += delta;
      if (!emoteLoop && emoteElapsed >= 2.6) {
        activeEmoteId = null;
        setAnimState('idle');
      } else {
        const t = emoteElapsed;
        const blend = Math.min(1, t * 8.5 + 0.35);
        if (activeEmoteId === 'emote_salute') {
          applyLocalOffset(spine2Bone, -0.04 * blend, 0, 0);
          rotateBoneSegmentToward(rightArmBone, rightForeArmBone, -0.82, 0.42, 0.38, blend);
          rotateBoneSegmentToward(rightForeArmBone, handBone, 0.44, 0.86, 0.24, blend);
          rotateBoneSegmentToward(leftArmBone, leftForeArmBone, 0.2, -0.94, 0.08, blend);
        } else if (activeEmoteId === 'emote_victory') {
          const pump = Math.sin(t * 7.5) * 0.16;
          applyLocalOffset(spine2Bone, -0.06 * blend, 0, Math.sin(t * 3.7) * 0.05);
          rotateBoneSegmentToward(rightArmBone, rightForeArmBone, -0.32, 0.94 + pump * 0.25, 0.14, blend);
          rotateBoneSegmentToward(rightForeArmBone, handBone, -0.22, 0.97 + pump * 0.35, 0.1, blend);
          rotateBoneSegmentToward(leftArmBone, leftForeArmBone, 0.32, 0.94 - pump * 0.25, 0.14, blend);
          rotateBoneSegmentToward(leftForeArmBone, leftHandBone, 0.22, 0.97 - pump * 0.35, 0.1, blend);
        } else if (activeEmoteId === 'emote_taunt') {
          const beckon = Math.sin(t * 8.5) * 0.38;
          applyLocalOffset(spine2Bone, 0.04, Math.sin(t * 3.2) * 0.14, 0);
          rotateBoneSegmentToward(rightArmBone, rightForeArmBone, -0.38, 0.34, 0.86, blend);
          rotateBoneSegmentToward(rightForeArmBone, handBone, 0.06, 0.56 + beckon, 0.78, blend);
          rotateBoneSegmentToward(leftArmBone, leftForeArmBone, 0.26, -0.88, 0.18, blend);
        } else if (activeEmoteId === 'emote_throne') {
          const sway = Math.sin(t * 2.4) * 0.05;
          applyLocalOffset(spine2Bone, -0.09, sway, 0);
          rotateBoneSegmentToward(rightArmBone, rightForeArmBone, -0.56, -0.36, 0.74, blend);
          rotateBoneSegmentToward(rightForeArmBone, handBone, 0.86, 0.22, 0.46, blend);
          rotateBoneSegmentToward(leftArmBone, leftForeArmBone, 0.56, -0.36, 0.74, blend);
          rotateBoneSegmentToward(leftForeArmBone, leftHandBone, -0.86, 0.22, 0.46, blend);
        }
      }
    } else if (meleeSwingTimer > 0) {
      // 2.2 Melee Slash / Stab / Punch procedural animation (takes priority when swinging)
      meleeSwingTimer = Math.max(0, meleeSwingTimer - delta);
      const t = 1 - meleeSwingTimer / Math.max(0.05, meleeSwingDuration);
      const swingSin = Math.sin(t * Math.PI);
      if (meleeSwingKind === 'scythe') {
        // Wide dramatic sweeping horizontal crescent slash
        const sweep = -1.05 + t * 2.15;
        applyLocalOffset(spine2Bone, 0.08 * swingSin, sweep * 0.35, 0);
        rotateBoneSegmentToward(rightArmBone, rightForeArmBone, sweep * 0.72, 0.08, 0.72, 0.94);
        rotateBoneSegmentToward(rightForeArmBone, handBone, sweep * 0.92, 0.04, 0.45, 0.96);
        rotateBoneSegmentToward(leftArmBone, leftForeArmBone, 0.45, -0.32, 0.76, 0.65);
      } else if (meleeSwingKind === 'knife') {
        // Fast sharp forward thrust stab
        const thrust = Math.sin(t * Math.PI);
        applyLocalOffset(spine2Bone, 0.06 * thrust, -0.22 * thrust, 0);
        rotateBoneSegmentToward(rightArmBone, rightForeArmBone, -0.22, -0.14 + thrust * 0.22, 0.95, 0.95);
        rotateBoneSegmentToward(rightForeArmBone, handBone, 0.06, 0.04 + thrust * 0.16, 0.99, 0.96);
      } else {
        // Snappy right-hand punch jab
        const jab = Math.sin(t * Math.PI);
        applyLocalOffset(spine2Bone, 0.05 * jab, -0.18 * jab, 0);
        rotateBoneSegmentToward(rightArmBone, rightForeArmBone, -0.18, -0.05 + jab * 0.28, 0.97, 0.94);
        rotateBoneSegmentToward(rightForeArmBone, handBone, 0.04, 0.06, 0.99, 0.96);
      }
      if (heldMeleeMount && unarmedMode) {
        heldMeleeMount.visible = currentState !== 'heal' && currentState !== 'emote';
        if (meleeSwingKind === 'scythe') {
          heldMeleeMount.rotation.set(0.35, -0.9 + t * 2.1, -0.45);
        } else if (meleeSwingKind === 'knife') {
          heldMeleeMount.rotation.set(Math.PI * 0.5, 0, -0.1 + swingSin * 0.28);
        }
      }
    } else if (jumpPhase === 'vault') {
      // Grab window sill cleanly with both arms & push torso through the wide window opening
      const reach = Math.sin(jumpVaultT * Math.PI);
      applyLocalOffset(spine2Bone, 0.16 * reach, 0, 0);
      rotateBoneSegmentToward(rightArmBone, rightForeArmBone, -0.24, -0.35 * reach, 0.88, 0.9);
      rotateBoneSegmentToward(rightForeArmBone, handBone, -0.05, -0.58 * reach, 0.72, 0.92);
      rotateBoneSegmentToward(leftArmBone, leftForeArmBone, 0.24, -0.35 * reach, 0.88, 0.9);
      rotateBoneSegmentToward(leftForeArmBone, leftHandBone, 0.05, -0.58 * reach, 0.72, 0.92);
    } else if (jumpPhase === 'prejump') {
      // Brief pre-jump spring coil: torso leans slightly forward & arms pull back slightly before launch
      applyLocalOffset(spine2Bone, 0.09, 0, 0);
      rotateBoneSegmentToward(rightArmBone, rightForeArmBone, -0.28, -0.62, -0.38, 0.75);
      rotateBoneSegmentToward(leftArmBone, leftForeArmBone, 0.28, -0.62, -0.38, 0.75);
    } else if (currentState === 'reviving') {
      // Crouching forward hands-extended revive posture
      const pulse = Math.sin(elapsed * 5.0) * 0.06;
      rotateBoneSegmentToward(rightArmBone, rightForeArmBone, -0.28, -0.42 + pulse, 0.86, 0.9);
      rotateBoneSegmentToward(rightForeArmBone, handBone, -0.05, -0.32, 0.94, 0.92);
      rotateBoneSegmentToward(leftArmBone, leftForeArmBone, 0.28, -0.42 - pulse, 0.86, 0.9);
      rotateBoneSegmentToward(leftForeArmBone, leftHandBone, 0.05, -0.32, 0.94, 0.92);
    } else if (weaponSwapTimer > 0 && !unarmedMode && !isProneFlag) {
      // Weapon draw/swap reach from back/belt
      weaponSwapTimer = Math.max(0, weaponSwapTimer - delta);
      const sw = Math.sin((weaponSwapTimer / WEAPON_SWAP_SEC) * Math.PI);
      rotateBoneSegmentToward(rightArmBone, rightForeArmBone, -0.45, 0.42 * sw - 0.18, 0.72 - sw * 0.5, 0.86);
      rotateBoneSegmentToward(rightForeArmBone, handBone, -0.25, 0.65 * sw, 0.75, 0.88);
    } else if (currentState === 'reload' && !unarmedMode) {
      // Realistic mag-remove / insert reload hand articulation
      const rp = Math.sin(elapsed * 6.5);
      rotateBoneSegmentToward(rightArmBone, rightForeArmBone, -0.32, -0.34, 0.88, 0.85);
      rotateBoneSegmentToward(rightForeArmBone, handBone, -0.05, 0.06, 0.98, 0.88);
      rotateBoneSegmentToward(leftArmBone, leftForeArmBone, 0.24 + rp * 0.18, -0.62 + rp * 0.22, 0.72, 0.92);
      rotateBoneSegmentToward(leftForeArmBone, leftHandBone, -0.42, 0.28 + rp * 0.26, 0.78, 0.94);
    } else if (
      !unarmedMode &&
      wantsWeaponVisible &&
      weaponPivot &&
      handBone &&
      currentState !== 'heal' &&
      currentState !== 'death' &&
      currentState !== 'downed' &&
      leftArmBone &&
      rightArmBone &&
      rightForeArmBone &&
      leftForeArmBone &&
      leftHandBone
    ) {
      posedGunInBranch = true;
      // Tactical bladed torso turn brings left shoulder toward forend & tucks buttstock firmly against right shoulder
      const pitchClamp = THREE.MathUtils.clamp(aimPitchRad, -0.56, 0.56);
      const recPitch = fireKick * 0.08;
      if (isCombatAimState) {
        rotateBoneAroundRigY(spine2Bone, currentHoldStyle === 'pistol' ? -0.14 : -0.34);
        rotateBoneAroundRigX(spine2Bone, pitchClamp * 0.16 - recPitch * 0.3);
      } else {
        const isSprinting = currentState === 'run';
        const twistAmp = isMoving ? (isSprinting ? 0.17 : 0.09) : 0;
        const torsoCounterTwist = isMoving ? Math.sin(clipPhaseRad) * twistAmp : 0;
        const torsoBobPitch = isMoving ? Math.cos(clipPhaseRad * 2) * (isSprinting ? 0.045 : 0.02) : Math.sin(elapsed * 2.2) * 0.012;
        rotateBoneAroundRigY(spine2Bone, (currentHoldStyle === 'pistol' ? -0.10 : -0.20) + torsoCounterTwist);
        rotateBoneAroundRigX(spine2Bone, torsoBobPitch);
      }

      root.getWorldQuaternion(_rootQuat);
      _rigLeftW.set(1, 0, 0).applyQuaternion(_rootQuat).normalize();
      _rigUpW.set(0, 1, 0).applyQuaternion(_rootQuat).normalize();
      _rigFwdW.set(0, 0, 1).applyQuaternion(_rootQuat).normalize();

      leftArmBone.getWorldPosition(_lShW);
      rightArmBone.getWorldPosition(_rShW);
      _sternumW.addVectors(_lShW, _rShW).multiplyScalar(0.5);

      if (isCombatAimState) {
        // Shoulder-tucked aiming / scope stance (or two-handed extended weaver stance for pistols)
        _aimDirW
          .set(0, Math.sin(pitchClamp + recPitch * 0.4), Math.cos(pitchClamp + recPitch * 0.4))
          .normalize()
          .applyQuaternion(_rootQuat);

        if (currentHoldStyle === 'pistol') {
          _gripTargetW
            .copy(_sternumW)
            .addScaledVector(_rigLeftW, -0.04)
            .addScaledVector(_rigUpW, 0.035)
            .addScaledVector(_rigFwdW, 0.38 - fireKick * 0.025);
        } else if (currentHoldStyle === 'sniper' || currentHoldStyle === 'lmg') {
          _gripTargetW
            .copy(_sternumW)
            .addScaledVector(_rigLeftW, -0.14)
            .addScaledVector(_rigUpW, 0.042)
            .addScaledVector(_rigFwdW, 0.25 - fireKick * 0.03);
        } else {
          _gripTargetW
            .copy(_sternumW)
            .addScaledVector(_rigLeftW, -0.13)
            .addScaledVector(_rigUpW, 0.045)
            .addScaledVector(_rigFwdW, 0.255 - fireKick * 0.025);
        }
      } else {
        // Dynamic rhythmic two-handed tactical carry synced 1:1 with real mocap footfalls (never frozen!)
        const isSprinting = currentState === 'run';
        const stridePhase = isMoving ? clipPhaseRad : elapsed * 2.1;
        const bobU = isMoving
          ? Math.sin(stridePhase * 2) * (isSprinting ? 0.068 : 0.032)
          : Math.sin(stridePhase) * 0.015;
        const bobL = isMoving
          ? Math.cos(stridePhase) * (isSprinting ? 0.062 : 0.030)
          : Math.cos(stridePhase * 0.5) * 0.006;
        const bobF = isMoving
          ? Math.sin(stridePhase) * (isSprinting ? 0.056 : 0.026)
          : 0;
        const aimSwayX = isMoving ? Math.cos(stridePhase) * (isSprinting ? 0.16 : 0.07) : 0;
        const aimSwayY = isMoving ? Math.sin(stridePhase * 2) * (isSprinting ? 0.085 : 0.035) : Math.sin(stridePhase) * 0.018;

        if (currentHoldStyle === 'pistol') {
          _aimDirW.set(0.24 + aimSwayX, 0.30 + aimSwayY, 0.92).normalize().applyQuaternion(_rootQuat);
          _gripTargetW
            .copy(_sternumW)
            .addScaledVector(_rigLeftW, -0.05 + bobL)
            .addScaledVector(_rigUpW, -0.15 + bobU)
            .addScaledVector(_rigFwdW, 0.24 + bobF);
        } else if (currentHoldStyle === 'sniper' || currentHoldStyle === 'lmg') {
          _aimDirW.set(0.46 + aimSwayX, 0.24 + aimSwayY, 0.85).normalize().applyQuaternion(_rootQuat);
          _gripTargetW
            .copy(_sternumW)
            .addScaledVector(_rigLeftW, -0.11 + bobL)
            .addScaledVector(_rigUpW, -0.145 + bobU)
            .addScaledVector(_rigFwdW, 0.19 + bobF);
        } else if (currentHoldStyle === 'compact') {
          _aimDirW.set(0.48 + aimSwayX, 0.26 + aimSwayY, 0.83).normalize().applyQuaternion(_rootQuat);
          _gripTargetW
            .copy(_sternumW)
            .addScaledVector(_rigLeftW, -0.095 + bobL)
            .addScaledVector(_rigUpW, -0.14 + bobU)
            .addScaledVector(_rigFwdW, 0.205 + bobF);
        } else {
          // Rifle / Shotgun expressive chest carry swinging rhythmically with stride
          _aimDirW.set(0.46 + aimSwayX, 0.25 + aimSwayY, 0.845).normalize().applyQuaternion(_rootQuat);
          _gripTargetW
            .copy(_sternumW)
            .addScaledVector(_rigLeftW, -0.105 + bobL)
            .addScaledVector(_rigUpW, -0.145 + bobU)
            .addScaledVector(_rigFwdW, 0.195 + bobF);
        }
      }

      // Build weapon world basis: +X = barrel forward, +Y = upright sights, +Z = weapon right
      _gunUpW.copy(_rigUpW);
      _gunRightW.crossVectors(_aimDirW, _gunUpW);
      if (_gunRightW.lengthSq() < 1e-4) {
        _gunRightW.copy(_rigLeftW).negate();
      }
      _gunRightW.normalize();
      _gunUpW.crossVectors(_gunRightW, _aimDirW).normalize();

      // Orient right palm/fingers wrapping naturally down-forward around trigger grip BEFORE wrist IK
      _rHandAxisW
        .copy(_aimDirW)
        .multiplyScalar(0.68)
        .addScaledVector(_gunUpW, -0.64)
        .addScaledVector(_gunRightW, -0.36)
        .normalize();
      _rHandTargetW.copy(_gripTargetW).addScaledVector(_rHandAxisW, -0.066);

      // Right Arm 2-bone IK (elbow tucked naturally down-inward-back like tactical shooting posture)
      _rPoleW
        .copy(_rigLeftW)
        .multiplyScalar(isCombatAimState ? -0.52 : -0.64)
        .addScaledVector(_rigUpW, isCombatAimState ? -0.78 : -0.68)
        .addScaledVector(_rigFwdW, -0.34)
        .normalize();
      solveTwoBoneIK(rightArmBone, rightForeArmBone, handBone, _rHandTargetW, _rPoleW, 0.96);

      if (rightHandMidBone) {
        rotateWorldSegmentToward(
          handBone,
          rightHandMidBone,
          _rHandAxisW.x,
          _rHandAxisW.y,
          _rHandAxisW.z,
          0.95,
        );
      }

      // Mount weapon cleanly at palm grip with straight -X recoil kick
      weaponPivot.visible = true;
      _gunWorldMat.makeBasis(_aimDirW, _gunUpW, _gunRightW);
      _gunWorldQ.setFromRotationMatrix(_gunWorldMat);
      handBone.getWorldQuaternion(_boneWQ);
      weaponPivot.quaternion.copy(_boneWQ).invert().multiply(_gunWorldQ);

      if (fireKick > 0.001) {
        _recoilQ.setFromAxisAngle(_tmpV1.set(0, 0, 1), fireKick * 0.055);
        weaponPivot.quaternion.multiply(_recoilQ);
        if (weaponRootNode) {
          weaponRootNode.position.x = -fireKick * 0.028 * weaponInvScale;
        }
      } else if (weaponRootNode) {
        weaponRootNode.position.x = 0;
      }
      weaponPivot.updateWorldMatrix(false, true);

      // Resolve exact world coordinates of the weapon's underside forend socket
      if (forendSocket) {
        forendSocket.getWorldPosition(_forendPosW);
      } else {
        handBone.getWorldPosition(_forendPosW).addScaledVector(_aimDirW, currentHoldStyle === 'pistol' ? 0.09 : 0.27);
      }
      // Shift target slightly beneath barrel/forend & toward left palm so left hand supports from underneath
      const underOffset = currentHoldStyle === 'pistol' ? 0.022 : 0.032;
      _forendPosW
        .addScaledVector(_gunUpW, -underOffset)
        .addScaledVector(_gunRightW, -0.012);

      // Desired left-hand palm direction cradling upward-right beneath forend (straighter forearm for long rifles/snipers)
      _lHandAxisW
        .copy(_aimDirW)
        .multiplyScalar(currentHoldStyle === 'pistol' ? 0.45 : 0.62)
        .addScaledVector(_gunUpW, 0.44)
        .addScaledVector(_gunRightW, 0.65)
        .normalize();

      // Left Arm 2-bone IK (elbow drops down-left-back cleanly directly below the supported forend)
      _lPoleW
        .copy(_rigLeftW)
        .multiplyScalar(currentHoldStyle === 'sniper' || currentHoldStyle === 'rifle' || currentHoldStyle === 'lmg' ? 0.42 : 0.56)
        .addScaledVector(_rigUpW, -0.86)
        .addScaledVector(_rigFwdW, -0.28)
        .normalize();
      solveTwoBoneIK(leftArmBone, leftForeArmBone, leftHandBone, _forendPosW, _lPoleW, 0.96);

      if (leftHandMidBone) {
        rotateWorldSegmentToward(
          leftHandBone,
          leftHandMidBone,
          _lHandAxisW.x,
          _lHandAxisW.y,
          _lHandAxisW.z,
          0.9,
        );
      }
    } else if (unarmedMode && (currentState === 'run' || currentState === 'walk')) {
      // Expressive opposite-phase arm pumping with bent elbows synced to footfalls
      const isRun = currentState === 'run';
      const pump = Math.sin(clipPhaseRad);
      const swingZ = isRun ? 0.62 : 0.42;
      const elbowFwd = isRun ? 0.72 : 0.45;
      rotateBoneAroundRigY(spine2Bone, pump * (isRun ? 0.14 : 0.08));
      rotateBoneSegmentToward(rightArmBone, rightForeArmBone, -0.22, -0.62 + pump * (isRun ? 0.28 : 0.14), pump * swingZ, 0.85);
      rotateBoneSegmentToward(rightForeArmBone, handBone, -0.08, 0.12 + Math.max(0, pump) * 0.42, elbowFwd + pump * 0.28, 0.88);
      rotateBoneSegmentToward(leftArmBone, leftForeArmBone, 0.22, -0.62 - pump * (isRun ? 0.28 : 0.14), -pump * swingZ, 0.85);
      rotateBoneSegmentToward(leftForeArmBone, leftHandBone, 0.08, 0.12 + Math.max(0, -pump) * 0.42, elbowFwd - pump * 0.28, 0.88);
      if (heldMeleeMount) {
        heldMeleeMount.visible = Boolean(activeMeleeId);
        heldMeleeMount.rotation.set(0.25, 0, 0);
      }
    } else if (heldMeleeMount) {
      heldMeleeMount.visible = unarmedMode && Boolean(activeMeleeId) && currentState !== 'heal' && currentState !== 'emote';
      heldMeleeMount.rotation.set(0, 0, 0);
    }

    // 2.5. Stabilize head straight forward & level across idle/run/aim/fire (never flips with camera pitch!)
    if (headBone && currentState !== 'death' && currentState !== 'emote') {
      root.getWorldQuaternion(_rootQuat);
      _desiredHeadWQ.copy(_rootQuat).multiply(headRestRelQ);
      if (headBone.parent) {
        headBone.parent.getWorldQuaternion(_parentWQ);
        _desiredHeadLQ.copy(_parentWQ).invert().multiply(_desiredHeadWQ);
        const headLockBlend = currentState === 'idle' ? 0.92 : 0.85;
        headBone.quaternion.slerp(_desiredHeadLQ, headLockBlend);
        headBone.updateWorldMatrix(false, true);
      }
    }

    // 3. Orient weapon during special transient states (reload / swap) and decay fire recoil
    if (fireKick > 0) {
      fireKick = Math.max(0, fireKick - delta * 8.4);
    }
    if (weaponPivot && handBone) {
      weaponPivot.visible = !unarmedMode && wantsWeaponVisible && currentState !== 'heal' && currentState !== 'emote';
      if (weaponPivot.visible && !posedGunInBranch) {
        root.getWorldQuaternion(_rootQuat);
        _aimDirW.set(0.32, 0.16, 0.93).normalize().applyQuaternion(_rootQuat);
        _gunUpW.set(0, 1, 0).applyQuaternion(_rootQuat).normalize();
        _gunRightW.crossVectors(_aimDirW, _gunUpW);
        if (_gunRightW.lengthSq() < 1e-4) {
          _gunRightW.set(1, 0, 0).applyQuaternion(_rootQuat);
        }
        _gunRightW.normalize();
        _gunUpW.crossVectors(_gunRightW, _aimDirW).normalize();

        _gunWorldMat.makeBasis(_aimDirW, _gunUpW, _gunRightW);
        _gunWorldQ.setFromRotationMatrix(_gunWorldMat);
        handBone.getWorldQuaternion(_boneWQ);
        weaponPivot.quaternion.copy(_boneWQ).invert().multiply(_gunWorldQ);
        if (weaponRootNode) {
          weaponRootNode.position.x = -fireKick * 0.025 * weaponInvScale;
        }
      }
    }

    // Subtle grounded contact shadow response (softens when airborne/jumping, hides when eliminated)
    if (currentState === 'death') {
      contactShadowMesh.visible = false;
    } else {
      contactShadowMesh.visible = true;
      const airLift = Math.max(0, clonedScene.position.y - baseGroundedY);
      const scaleF = THREE.MathUtils.clamp(1 + airLift * 0.45 + proneBlend * 0.35, 0.85, 1.45);
      contactShadowMesh.scale.set(scaleF, 1, scaleF * (1 + proneBlend * 0.55));
      contactShadowMat.opacity = THREE.MathUtils.clamp(
        0.44 - airLift * 0.65 - (jumpPhase === 'airborne' ? 0.18 : 0),
        0.08,
        0.46,
      );
    }
  };

  return {
    root,
    modelRoot: modelWrap,
    def,
    mixer,
    actions,
    get currentState() {
      return currentState;
    },
    hasHandSocket,
    get weaponPivot() {
      return weaponPivot;
    },
    muzzleOffset: new THREE.Vector3(0.22, 1.34, 0.72),
    getMuzzleWorldPosition: (out: THREE.Vector3) => {
      if (muzzleSocket && weaponPivot && weaponPivot.visible) {
        muzzleSocket.updateWorldMatrix(true, false);
        return muzzleSocket.getWorldPosition(out);
      }
      root.updateMatrixWorld(true);
      _muzzleFallback.set(0.22, 1.34, 0.72);
      return out.copy(_muzzleFallback).applyMatrix4(root.matrixWorld);
    },
    setAimPitch: (pitchRad: number) => {
      aimPitchRad = pitchRad;
    },
    setAiming: (aiming: boolean) => {
      isAimingFlag = aiming;
    },
    setProne: (prone: boolean) => {
      isProneFlag = prone;
    },
    setJumpPhase,
    playEmote,
    stopEmote,
    setAnimState,
    setMoveSpeed,
    setLocomotionContext,
    setDecelLean: (decel01: number) => {
      decelLeanTarget = THREE.MathUtils.clamp(decel01, 0, 1);
    },
    triggerRecoilKick: (strength = 1.0) => {
      fireKick = Math.min(1.35, fireKick + Math.max(0.35, strength));
    },
    triggerWeaponSwap: () => {
      weaponSwapTimer = WEAPON_SWAP_SEC;
    },
    setWeaponVisible: (v: boolean) => {
      wantsWeaponVisible = v;
      if (weaponPivot) weaponPivot.visible = !unarmedMode && v && currentState !== 'heal' && currentState !== 'emote';
    },
    setUnarmedMode,
    triggerMeleeSwing,
    update,
    applyCustomization,
    dispose: () => {
      disposed = true;
      weaponReqId += 1;
      clearWeapon();
      if (headMount) disposeGroupMeshes(headMount);
      if (backMount) disposeGroupMeshes(backMount);
      if (meleeMount) disposeGroupMeshes(meleeMount);
      if (heldMeleeMount) disposeGroupMeshes(heldMeleeMount);
      if (bandageWrapGroup) disposeGroupMeshes(bandageWrapGroup);
      mixer.stopAllAction();
      contactShadowGeo.dispose();
      contactShadowMat.dispose();
      for (const m of matMeta) m.mat.dispose();
    },
  };
}
