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
const animClipCache = new Map<string, Promise<THREE.AnimationClip | null>>();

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

function loadMixamoClipCached(key: string): Promise<THREE.AnimationClip | null> {
  const url = SHARED_MIXAMO_ANIMS[key];
  if (!url) return Promise.resolve(null);
  const existing = animClipCache.get(key);
  if (existing) return existing;

  const p = new Promise<THREE.AnimationClip | null>((resolve) => {
    fbxLoader.load(
      url,
      (fbx) => {
        const clip = fbx.animations && fbx.animations[0] ? fbx.animations[0] : null;
        if (clip) clip.name = key;
        resolve(clip);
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

function canonicalBoneKey(raw: string): string {
  return raw
    .replace(/^Armature_/i, '')
    .replace(/^mixamorig[:_]?/i, '')
    .replace(/[^a-z0-9]/gi, '')
    .toLowerCase();
}

/**
 * Retargets a Mixamo FBX AnimationClip onto ANY Mixamo-rigged GLB character
 * regardless of bone name prefix (`mixamorig:Hips` vs `mixamorigHips`).
 * Uses scale-invariant `.quaternion` tracks only so limbs never explode, sink, or float.
 */
function retargetClipToRig(
  clip: THREE.AnimationClip,
  boneNameLookup: Map<string, string>,
): THREE.AnimationClip | null {
  const tracks: THREE.KeyframeTrack[] = [];
  for (const track of clip.tracks) {
    const dotIdx = track.name.lastIndexOf('.');
    if (dotIdx <= 0) continue;
    const rawBone = track.name.slice(0, dotIdx);
    const prop = track.name.slice(dotIdx + 1);
    if (prop !== 'quaternion') continue;

    const targetBone = boneNameLookup.get(canonicalBoneKey(rawBone));
    if (!targetBone) continue;

    const cloned = track.clone();
    cloned.name = `${targetBone}.quaternion`;
    tracks.push(cloned);
  }
  if (tracks.length === 0) return null;
  return new THREE.AnimationClip(clip.name, clip.duration, tracks);
}

function buildBoneLookup(root: THREE.Object3D): Map<string, string> {
  const map = new Map<string, string>();
  root.traverse((obj) => {
    if (obj.name) {
      const key = canonicalBoneKey(obj.name);
      if (key && !map.has(key)) {
        map.set(key, obj.name);
      }
    }
  });
  return map;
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
    meshL === 'body'
  ) {
    return 'skin';
  }
  if (matL.includes('topmat') || meshL === 'tops' || matL.includes('shirt') || matL.includes('jacket')) {
    return 'top';
  }
  if (matL.includes('bottommat') || meshL === 'bottoms' || matL.includes('pants')) {
    return 'bottom';
  }
  if (matL.includes('shoesmat') || meshL === 'shoes' || matL.includes('boot')) {
    return 'shoes';
  }
  return 'body';
}

function getWeaponWorldLength(weaponId: WeaponSlotId): number {
  switch (weaponId) {
    case 'sniper':
      return 1.02;
    case 'shotgun':
      return 0.86;
    case 'ar_heavy':
      return 0.84;
    case 'ak':
      return 0.8;
    case 'smg':
      return 0.56;
    case 'uzi_gold':
      return 0.44;
    case 'pistol':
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
  setWeaponVisible: (visible: boolean) => void;
  update: (delta: number, elapsed: number) => void;
  applyCustomization: (custom: CharacterCustomization) => void;
  dispose: () => void;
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
            if (kind === 'skin') {
              // Authentic natural skin matte finish (never shiny plastic)
              clone.roughness = Math.min(0.8, Math.max(0.58, clone.roughness));
              clone.metalness = 0;
              clone.side = THREE.FrontSide;
            } else if (kind === 'hair') {
              // Crisp hair cards with clean alpha cutout & zero back-face holes
              clone.roughness = Math.min(0.75, Math.max(0.5, clone.roughness));
              clone.metalness = 0.08;
              if (clone.map) {
                clone.alphaTest = 0.35;
                clone.transparent = true;
                clone.side = THREE.DoubleSide;
              }
            } else if (kind === 'eye') {
              if (meshLower.includes('eyelash') || (clone.name || '').toLowerCase().includes('eyelash')) {
                clone.alphaTest = 0.35;
                clone.transparent = true;
                clone.side = THREE.DoubleSide;
              } else {
                clone.roughness = 0.14;
                clone.metalness = 0.05;
              }
            } else {
              // Fitted clothing & tactical gear: clean front-face rendering prevents z-fighting
              clone.roughness = Math.min(0.84, Math.max(0.32, clone.roughness));
              clone.side = THREE.FrontSide;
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

  const boneLookup = buildBoneLookup(clonedScene);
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

      gun.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.castShadow = true;
          o.receiveShadow = false;
          if (o.material instanceof THREE.Material) {
            o.material = o.material.clone();
          }
        }
      });

      const pivot = new THREE.Group();
      pivot.add(gun);

      // RightHand bone grip alignment for Mixamo humanoid skeletons
      pivot.position.set(0.03 * invScale, 0.08 * invScale, 0.1 * invScale);
      pivot.rotation.set(Math.PI * 0.5, 0, Math.PI * 0.5);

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
  const retargetedIdle = idleClipRaw ? retargetClipToRig(idleClipRaw, boneLookup) : null;
  const retargetedRifleIdle = rifleIdleRaw ? retargetClipToRig(rifleIdleRaw, boneLookup) : null;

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
    const rWalk = walkRaw ? retargetClipToRig(walkRaw, boneLookup) : null;
    const rRun = runRaw ? retargetClipToRig(runRaw, boneLookup) : null;
    const rRifleRun = rifleRunRaw ? retargetClipToRig(rifleRunRaw, boneLookup) : null;
    const rFire = fireRaw ? retargetClipToRig(fireRaw, boneLookup) : null;
    const rJump = jumpRaw ? retargetClipToRig(jumpRaw, boneLookup) : null;
    const rDeath = deathRaw ? retargetClipToRig(deathRaw, boneLookup) : null;

    registerClip('walk', rWalk ?? gltf.animations?.find((c) => /walk/i.test(c.name)) ?? null);
    registerClip('run', rRifleRun ?? rRun ?? gltf.animations?.find((c) => /run/i.test(c.name)) ?? null);
    registerClip('fire', rFire);
    registerClip('jump', rJump);
    registerClip('death', rDeath, true);
  });

  let currentState: AnimState = 'idle';
  let fireKick = 0;

  const setAnimState = (next: AnimState) => {
    if (next === 'fire') fireKick = 1.0;
    if (next === currentState) return;
    const prevAction = actions[currentState];
    const nextAction = actions[next] ?? actions.idle;
    if (nextAction && nextAction !== prevAction) {
      nextAction.reset();
      if (next === 'death') {
        nextAction.setLoop(THREE.LoopOnce, 1);
        nextAction.clampWhenFinished = true;
      }
      nextAction.play();
      if (prevAction) {
        prevAction.crossFadeTo(nextAction, next === 'death' ? 0.14 : 0.18, true);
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

    const targetScaleY = currentState === 'crouch' ? 0.78 : 1;
    modelWrap.scale.y = THREE.MathUtils.damp(modelWrap.scale.y, targetScaleY, 12, delta);

    const targetDeathTilt = currentState === 'death' && !actions.death ? Math.PI * 0.48 : 0;
    modelWrap.rotation.x = THREE.MathUtils.damp(modelWrap.rotation.x, targetDeathTilt, 8, delta);

    if (fireKick > 0) {
      fireKick = Math.max(0, fireKick - delta * 6.5);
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
