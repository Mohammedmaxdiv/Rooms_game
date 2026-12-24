import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { GLTFLoader, GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { CHARACTER_MAP, SELECTABLE_WEAPON_MAP } from '../data/characters';
import { CharacterCustomization, CharacterDef, CharacterId, WeaponSlotId } from '../types/lobby';

export type AnimState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'jump'
  | 'crouch'
  | 'aim'
  | 'fire'
  | 'reload'
  | 'death';

const gltfLoader = new GLTFLoader();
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
  run: '/models/animations/run.fbx',
  rifle_run: '/models/animations/rifle_run.fbx',
  rifle_fire: '/models/animations/rifle_fire.fbx',
  jump: '/models/animations/jump.fbx',
  death: '/models/animations/death.fbx',
};

export function loadGltfCached(url: string): Promise<GLTF> {
  const existing = gltfCache.get(url);
  if (existing) return existing;
  const p = new Promise<GLTF>((resolve, reject) => {
    gltfLoader.load(
      url,
      (gltf) => resolve(gltf),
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

/**
 * Retargets a Mixamo FBX AnimationClip onto ANY Mixamo-rigged GLB character
 * using exact parent/bone rest-pose basis conversion:
 *   q_target(t) = inv(W_parent_target) * W_parent_src * q_src(t) * inv(W_bone_src) * W_bone_target
 *
 * This preserves the GLB's Armature/Hips coordinate frame (fixing the 90° Z-up->Y-up
 * offset where Armature = Rx(+90°) and Hips rest = Rx(-90°)), matches T-pose/A-pose
 * arm/hand angles accurately, and maintains quaternion sign continuity.
 */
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

    // leftBasis  = inv(W_parent_target) * W_parent_src
    // rightBasis = inv(W_bone_src)      * W_bone_target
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
  return null;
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
      return 1.12;
    case 'm24':
      return 1.06;
    case 'sniper':
      return 1.02;
    case 'shotgun':
      return 0.88;
    case 'm4a1':
      return 0.88;
    case 'm249':
      return 0.94;
    case 'ar_heavy':
      return 0.86;
    case 'scarl':
      return 0.82;
    case 'ak':
      return 0.72;
    case 'mp5a5':
      return 0.62;
    case 'smg':
      return 0.56;
    case 'pistol':
    case 'm1911':
      return 0.31;
    default:
      return 0.72;
  }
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
  setAnimState: (next: AnimState) => void;
  setMoveSpeed?: (speed: number) => void;
  setWeaponVisible: (visible: boolean) => void;
  update: (delta: number, elapsed: number) => void;
  applyCustomization: (custom: CharacterCustomization) => void;
  dispose: () => void;
}

export function preloadCoreAnimations(): Promise<unknown> {
  return Promise.all(Object.keys(SHARED_MIXAMO_ANIMS).map((k) => loadMixamoClipCached(k)));
}

export function preloadWeaponGlb(url: string): Promise<unknown> {
  return loadGltfCached(url).catch(() => null);
}

/**
 * Loads a high-detail AAA Mixamo humanoid shooter character (9K–27K tris, PBR textures,
 * 49–73 skeletal joints), drives it with real motion-captured Mixamo FBX animations
 * (quaternion-retargeted across all rigs), and mounts real 3D firearms on RightHand.
 */
export async function createCharacterRigInstance(
  characterId: CharacterId,
  customization?: CharacterCustomization,
): Promise<RigInstance> {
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

  // Capture the GLB skeleton's true rest-pose world quaternions BEFORE applying facingOffsetRad or animations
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

      obj.castShadow = true;
      obj.receiveShadow = true;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      const clonedMats = mats.map((m) => {
        const clone = m.clone();
        if (
          clone instanceof THREE.MeshStandardMaterial ||
          clone instanceof THREE.MeshBasicMaterial ||
          clone instanceof THREE.MeshPhongMaterial
        ) {
          const kind = classifyMaterial(clone.name || '', obj.name || '');
          if (clone instanceof THREE.MeshStandardMaterial) {
            if (kind === 'hair') {
              // Crisp hair cards with alpha cutout, depthWrite ON so hair never disappears behind skin
              clone.roughness = 0.78;
              clone.metalness = 0.04;
              clone.envMapIntensity = 0.28;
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
              }
            } else if (kind === 'visor') {
              clone.transparent = false;
              clone.depthWrite = true;
              clone.roughness = 0.2;
              clone.metalness = 0.65;
            } else {
              // Force opaque depth-sorted rendering on all body/skin/clothing meshes
              // (fixes Mixamo GLBs like david_striker exported with alphaMode=BLEND which pops eyeballs through the skull!)
              clone.transparent = false;
              clone.depthWrite = true;
              clone.alphaTest = 0;
              clone.side = THREE.FrontSide;
              // Replace wet-plastic Mixamo baked metallic/roughness gloss with realistic matte skin & tactical fabric
              clone.roughnessMap = null;
              clone.metalnessMap = null;
              clone.envMapIntensity = kind === 'skin' ? 0.22 : 0.3;
              if (kind === 'skin') {
                clone.roughness = 0.76;
                clone.metalness = 0;
              } else if (kind === 'top' || kind === 'bottom') {
                clone.roughness = 0.84;
                clone.metalness = 0.04;
              } else if (kind === 'shoes') {
                clone.roughness = 0.64;
                clone.metalness = 0.08;
              } else {
                // Tactical armor / blended body suits (SWAT, Commando, Racer, Ninja)
                clone.roughness = 0.66;
                clone.metalness = 0.14;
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

  // Guard against hair clipping through any separate hat/helmet geometry
  if (hasHatOrHelmetMesh && hairMeshes.length > 0) {
    for (const hm of hairMeshes) {
      hm.visible = false;
    }
  }

  modelWrap.add(clonedScene);
  root.add(modelWrap);

  const handBone = findRightHandBone(clonedScene);
  const hasHandSocket = Boolean(handBone);

  let weaponPivot: THREE.Group | null = null;
  let loadedWeaponId: WeaponSlotId | null = null;
  let weaponReqId = 0;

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
      loadedWeaponId = null;
    }
  };

  const attachWeapon = async (weaponId: WeaponSlotId, show: boolean) => {
    if (weaponId === 'none' || !show) {
      clearWeapon();
      return;
    }
    if (loadedWeaponId === weaponId && weaponPivot) {
      weaponPivot.visible = show;
      return;
    }
    const wDef = SELECTABLE_WEAPON_MAP[weaponId];
    if (!wDef || !wDef.modelUrl || !handBone) return;

    const req = ++weaponReqId;
    try {
      const wGltf = await loadGltfCached(wDef.modelUrl);
      if (req !== weaponReqId) return;

      clearWeapon();
      const gun = wGltf.scene.clone(true);
      gun.updateMatrixWorld(true);
      const gBox = new THREE.Box3().setFromObject(gun);
      const gSize = gBox.getSize(new THREE.Vector3());
      const gMax = Math.max(gSize.x, gSize.y, gSize.z, 0.001);

      handBone.updateWorldMatrix(true, false);
      const ws = new THREE.Vector3();
      handBone.getWorldScale(ws);
      const invScale = 1 / Math.max((ws.x + ws.y + ws.z) / 3, 0.001);

      const targetWorldLen = getWeaponWorldLength(weaponId);
      const s = (targetWorldLen / gMax) * invScale;
      gun.scale.setScalar(s);
      const gCenter = gBox.getCenter(new THREE.Vector3());
      gun.position.set(-gCenter.x * s, -gCenter.y * s, -gCenter.z * s);

      // Normalize weapon GLBs whose barrel runs along -Z (awm, m24, scarl, m4a1, mp5a5, m1911) to point along +X
      const weaponNormalize = new THREE.Group();
      weaponNormalize.add(gun);
      if (gSize.z > gSize.x * 1.3) {
        weaponNormalize.rotation.y = -Math.PI * 0.5;
      }

      gun.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.castShadow = true;
          o.receiveShadow = false;
          if (o.material instanceof THREE.Material) {
            const mat = o.material.clone();
            if (weaponId === 'm249' && mat instanceof THREE.MeshStandardMaterial) {
              mat.color.lerp(new THREE.Color('#2d5a3c'), 0.65);
              mat.roughness = 0.44;
              mat.metalness = 0.58;
            }
            o.material = mat;
          }
        }
      });

      // Add distinctive tactical drum magazine & extended shroud for M249 LMG
      if (weaponId === 'm249') {
        const drumGeo = new THREE.CylinderGeometry(0.11 * invScale, 0.11 * invScale, 0.13 * invScale, 12);
        const drumMat = new THREE.MeshStandardMaterial({
          color: '#1e3a28',
          roughness: 0.42,
          metalness: 0.68,
        });
        const drumMesh = new THREE.Mesh(drumGeo, drumMat);
        drumMesh.rotation.z = Math.PI / 2;
        drumMesh.position.set(0.02 * invScale, -0.09 * invScale, 0);
        drumMesh.userData.isExtraWeaponGeo = true;
        weaponNormalize.add(drumMesh);
      }

      const pivot = new THREE.Group();
      pivot.add(weaponNormalize);

      // Exact Mixamo RightHand local basis alignment measured in rifle_idle:
      //   +Y_hand points along forearm/toward LeftHand (barrel forward)
      //   +X_hand points UP (scope/top of receiver)
      //   -Z_hand points forward-out (right-handed weapon thickness)
      const basisMat = new THREE.Matrix4().makeBasis(
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(1, 0, 0),
        new THREE.Vector3(0, 0, -1),
      );
      pivot.quaternion.setFromRotationMatrix(basisMat);
      pivot.position.set(-0.02 * invScale, 0.1 * invScale, -0.02 * invScale);

      pivot.visible = show;
      handBone.add(pivot);
      weaponPivot = pivot;
      loadedWeaponId = weaponId;
    } catch {
      // Optional prop
    }
  };

  // Setup real AnimationMixer driven by motion-captured Mixamo FBX clips
  const mixer = new THREE.AnimationMixer(clonedScene);
  const actions: Partial<Record<AnimState, THREE.AnimationAction>> = {};
  let disposed = false;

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

  // Re-ground shoes flush on y = 0 AFTER the Mixamo idle pose is applied
  clonedScene.updateMatrixWorld(true);
  const posedBox = new THREE.Box3().setFromObject(clonedScene);
  if (Number.isFinite(posedBox.min.y)) {
    clonedScene.position.y -= posedBox.min.y;
    clonedScene.updateMatrixWorld(true);
  }
  const baseGroundedY = clonedScene.position.y;

  // Stream remaining mocap combat animations in parallel without blocking initial hero spawn
  void Promise.all([
    loadMixamoClipCached('walk'),
    loadMixamoClipCached('run'),
    loadMixamoClipCached('rifle_run'),
    loadMixamoClipCached('rifle_fire'),
    loadMixamoClipCached('jump'),
    loadMixamoClipCached('death'),
  ]).then(([walkRaw, runRaw, rifleRunRaw, fireRaw, jumpRaw, deathRaw]) => {
    if (disposed) return;
    const rWalk = getRetargetedClip(characterId, 'walk', walkRaw, targetRestMap);
    const rRun = getRetargetedClip(characterId, 'run', runRaw, targetRestMap);
    const rRifleRun = getRetargetedClip(characterId, 'rifle_run', rifleRunRaw, targetRestMap);
    const rFire = getRetargetedClip(characterId, 'rifle_fire', fireRaw, targetRestMap);
    const rJump = getRetargetedClip(characterId, 'jump', jumpRaw, targetRestMap);
    const rDeath = getRetargetedClip(characterId, 'death', deathRaw, targetRestMap);

    registerClip('walk', rWalk ?? gltf.animations?.find((c) => /walk/i.test(c.name)) ?? null);
    registerClip('run', rRifleRun ?? rRun ?? gltf.animations?.find((c) => /run/i.test(c.name)) ?? null);
    registerClip('fire', rFire);
    registerClip('jump', rJump, true);
    registerClip('death', rDeath, true);
  });

  let currentState: AnimState = 'idle';
  let fireKick = 0;
  let currentMoveSpeed = 0;
  let crouchBlend = 0;

  const setMoveSpeed = (speed: number) => {
    currentMoveSpeed = speed;
    if (currentState === 'run' && actions.run) {
      actions.run.timeScale = Math.max(0.75, Math.min(1.42, speed / 7.8));
    } else if (currentState === 'walk' && actions.walk) {
      actions.walk.timeScale = Math.max(0.72, Math.min(1.32, speed / 4.8));
    } else if (currentState === 'crouch' && actions.walk) {
      actions.walk.timeScale = Math.max(0.6, Math.min(1.1, speed / 4.5));
    }
  };

  const setAnimState = (next: AnimState) => {
    if (next === 'fire') {
      fireKick = 1.0;
      // Do NOT freeze moving legs into static 'fire' pose while running/walking/crouching!
      if (currentMoveSpeed > 0.25 && (currentState === 'run' || currentState === 'walk' || currentState === 'crouch')) {
        return;
      }
    }
    if (next === currentState) return;
    const prevAction = actions[currentState];
    const nextAction =
      next === 'crouch' && currentMoveSpeed > 0.35
        ? (actions.walk ?? actions.idle)
        : (actions[next] ?? actions.idle);
    if (nextAction && nextAction !== prevAction) {
      nextAction.reset();
      if (next === 'death') {
        nextAction.setLoop(THREE.LoopOnce, 1);
        nextAction.clampWhenFinished = true;
        nextAction.timeScale = 1.0;
      } else if (next === 'jump') {
        nextAction.setLoop(THREE.LoopOnce, 1);
        nextAction.clampWhenFinished = true;
        nextAction.timeScale = 1.25;
      } else if (next === 'run') {
        nextAction.timeScale = Math.max(0.75, Math.min(1.42, (currentMoveSpeed || 7.8) / 7.8));
      } else if (next === 'walk' || next === 'crouch') {
        nextAction.timeScale = Math.max(0.65, Math.min(1.32, (currentMoveSpeed || 4.8) / 4.8));
      } else {
        nextAction.timeScale = 1.0;
      }
      nextAction.play();
      if (prevAction) {
        const fadeDur =
          next === 'death' ? 0.14 : currentState === 'jump' || next === 'jump' ? 0.055 : 0.14;
        prevAction.crossFadeTo(nextAction, fadeDur, true);
      }
    }
    currentState = next;
  };

  const applyCustomization = (custom: CharacterCustomization) => {
    const outfitHex = custom.outfitTintHex || '#ffffff';
    const isDefaultOutfit =
      custom.outfitId === 'outfit_default' && outfitHex.toLowerCase() === '#ffffff';
    const outfitColor = new THREE.Color(outfitHex);
    const pantsHex = custom.pantsHex || '#ffffff';
    const isDefaultPants = pantsHex.toLowerCase() === '#ffffff';
    const pantsColor = new THREE.Color(pantsHex);
    const hairHex = custom.hairColorHex || '#ffffff';
    const isDefaultHair =
      custom.hairStyleId === 'hair_default' && hairHex.toLowerCase() === '#ffffff';
    const hairColor = new THREE.Color(hairHex);
    const visorColor = new THREE.Color(custom.visorHex || '#d4af37');

    for (const m of matMeta) {
      if (m.kind === 'eye' || m.kind === 'skin') {
        // Keep faces, eyes, eyelashes, eyebrows, teeth, and skin 100% authentic natural human tones
        m.mat.color.copy(m.baseColor);
      } else if (m.kind === 'hair') {
        // Color separated hair meshes independently without touching clothes or skin
        if (isDefaultHair) m.mat.color.copy(m.baseColor);
        else m.mat.color.copy(m.baseColor).lerp(hairColor, 0.78);
      } else if (m.kind === 'top') {
        if (isDefaultOutfit) m.mat.color.copy(m.baseColor);
        else m.mat.color.copy(m.baseColor).lerp(outfitColor, 0.8);
      } else if (m.kind === 'bottom' || m.kind === 'shoes') {
        if (isDefaultPants) m.mat.color.copy(m.baseColor);
        else m.mat.color.copy(m.baseColor).lerp(pantsColor, 0.78);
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
        // Preserve underlying PBR leather/fabric texture shading while visibly swapping outfit tone
        m.mat.color.copy(m.baseColor).lerp(outfitColor, 0.72);
      }
      m.mat.needsUpdate = true;
    }

    const chosenWeapon: WeaponSlotId = custom.equipRifle
      ? (custom.weaponId ?? 'ak')
      : 'none';
    void attachWeapon(chosenWeapon, chosenWeapon !== 'none');

    // Switch idle pose between armed tactical stance and relaxed natural stance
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

  const update = (delta: number, _elapsed: number) => {
    mixer.update(delta);

    const targetCrouch = currentState === 'crouch' ? 1 : 0;
    crouchBlend = THREE.MathUtils.damp(crouchBlend, targetCrouch, 14, delta);
    // Natural crouch vertical drop & forward tactical stance without squashing skeletal proportions
    modelWrap.scale.y = 1;
    clonedScene.position.y = baseGroundedY - crouchBlend * 0.24;

    const targetTilt =
      currentState === 'death' && !actions.death ? Math.PI * 0.48 : crouchBlend * 0.2;
    modelWrap.rotation.x = THREE.MathUtils.damp(modelWrap.rotation.x, targetTilt, 10, delta);

    if (fireKick > 0) {
      fireKick = Math.max(0, fireKick - delta * 7.2);
      if (weaponPivot) {
        weaponPivot.rotation.z = fireKick * 0.085;
      }
    } else if (weaponPivot && Math.abs(weaponPivot.rotation.z) > 0.001) {
      weaponPivot.rotation.z = THREE.MathUtils.damp(weaponPivot.rotation.z, 0, 18, delta);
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
    muzzleOffset: new THREE.Vector3(0.28, 1.32, 0.72),
    setAnimState,
    setMoveSpeed,
    setWeaponVisible: (v: boolean) => {
      if (weaponPivot) weaponPivot.visible = v;
    },
    update,
    applyCustomization,
    dispose: () => {
      disposed = true;
      weaponReqId += 1;
      clearWeapon();
      mixer.stopAllAction();
      for (const m of matMeta) m.mat.dispose();
    },
  };
}
