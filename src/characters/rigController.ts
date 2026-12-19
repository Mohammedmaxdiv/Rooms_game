import * as THREE from 'three';
import { GLTFLoader, GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { CHARACTER_MAP, WEAPON_RIFLE_MODEL_URL } from '../data/characters';
import { CharacterCustomization, CharacterDef, CharacterId } from '../types/lobby';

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
const gltfCache = new Map<string, Promise<GLTF>>();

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

function findRightHandBone(root: THREE.Object3D): THREE.Bone | THREE.Object3D | null {
  let match: THREE.Object3D | null = null;
  root.traverse((obj) => {
    if (match) return;
    const n = obj.name || '';
    if (
      /^(mixamorig:|Armature_mixamorig:)?RightHand$/i.test(n) ||
      /^Hand\.R$/i.test(n) ||
      (/righthand/i.test(n) && !/(thumb|index|middle|ring|pinky)/i.test(n))
    ) {
      match = obj;
    }
  });
  return match;
}

function pickClip(clips: THREE.AnimationClip[], candidates: string[]): THREE.AnimationClip | null {
  for (const cand of candidates) {
    const found = clips.find((c) => c.name.toLowerCase() === cand.toLowerCase());
    if (found) return found;
  }
  for (const cand of candidates) {
    const found = clips.find((c) => c.name.toLowerCase().includes(cand.toLowerCase()));
    if (found) return found;
  }
  return null;
}

function classifyMaterial(name: string): 'hair' | 'visor' | 'skin' | 'body' {
  const lower = name.toLowerCase();
  if (lower.includes('visor')) return 'visor';
  if (lower.includes('hair')) return 'hair';
  if (
    lower.includes('skin') ||
    lower.includes('face') ||
    lower.includes('pupil') ||
    lower.includes('iris') ||
    lower.includes('white')
  ) {
    return 'skin';
  }
  return 'body';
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
 * Loads a real rigged .glb / .vrm humanoid character, attaches the real
 * assaultRifle_low.glb inside the character's RightHand bone socket,
 * and drives real skeletal animations via AnimationMixer crossFadeTo blending.
 */
export async function createCharacterRigInstance(
  characterId: CharacterId,
  customization?: CharacterCustomization,
): Promise<RigInstance> {
  const def = CHARACTER_MAP[characterId];
  const gltf = await loadGltfCached(def.modelUrl);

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

  const matMeta: {
    mat: THREE.MeshStandardMaterial | THREE.MeshBasicMaterial | THREE.MeshPhongMaterial;
    baseColor: THREE.Color;
    kind: 'hair' | 'visor' | 'skin' | 'body';
  }[] = [];

  clonedScene.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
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
          matMeta.push({
            mat: clone,
            baseColor: clone.color.clone(),
            kind: classifyMaterial(clone.name || obj.name || ''),
          });
        }
        return clone;
      });
      obj.material = Array.isArray(obj.material) ? clonedMats : clonedMats[0];
    }
  });

  modelWrap.add(clonedScene);
  root.add(modelWrap);

  // Attach real assaultRifle_low.glb directly to RightHand bone socket when available
  const handBone = findRightHandBone(clonedScene);
  let weaponPivot: THREE.Group | null = null;
  let hasHandSocket = false;

  try {
    const rifleGltf = await loadGltfCached(WEAPON_RIFLE_MODEL_URL);
    const rifleClone = rifleGltf.scene.clone(true);
    const rBox = new THREE.Box3().setFromObject(rifleClone);
    const rSize = rBox.getSize(new THREE.Vector3());
    const rMax = Math.max(rSize.x, rSize.y, rSize.z, 0.001);
    // Normalize weapon size against world length ~0.78m (compensated by bone scale)
    const invParentScale = handBone ? 1 / Math.max(scale, 0.001) : 1;
    const targetLen = 0.78 * (handBone ? invParentScale : 1);
    const rs = targetLen / rMax;
    rifleClone.scale.setScalar(rs);
    const rCenter = rBox.getCenter(new THREE.Vector3());
    rifleClone.position.sub(rCenter.multiplyScalar(rs));

    rifleClone.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.castShadow = true;
        o.receiveShadow = false;
      }
    });

    weaponPivot = new THREE.Group();
    weaponPivot.add(rifleClone);

    if (handBone) {
      hasHandSocket = true;
      // Align rifle grip cleanly inside Mixamo / Robot RightHand socket
      if (def.id === 'robot_expressive') {
        weaponPivot.position.set(0, 0.05 * invParentScale, 0.16 * invParentScale);
        weaponPivot.rotation.set(Math.PI * 0.45, 0, Math.PI * 0.5);
      } else {
        weaponPivot.position.set(0.03 * invParentScale, 0.12 * invParentScale, 0.14 * invParentScale);
        weaponPivot.rotation.set(Math.PI * 0.5, Math.PI, Math.PI * 0.5);
      }
      handBone.add(weaponPivot);
    } else {
      // Fallback for cesium_man (19 joints without hand bone): mount closely to right side of torso
      weaponPivot.position.set(0.32, 1.05, 0.25);
      weaponPivot.rotation.set(0, Math.PI * 0.5, 0);
      root.add(weaponPivot);
    }
  } catch {
    weaponPivot = null;
  }

  // Setup real AnimationMixer & Animation State Machine
  let mixer: THREE.AnimationMixer | null = null;
  const actions: Partial<Record<AnimState, THREE.AnimationAction>> = {};
  if (gltf.animations && gltf.animations.length > 0) {
    mixer = new THREE.AnimationMixer(clonedScene);
    const clipMap: Record<AnimState, string[]> = {
      idle: [...def.idleClipNames, 'Standing', 'Idle', 'idle'],
      walk: ['Walk', 'Walking', 'soldier_forward', 'walk'],
      run: ['Run', 'Running', 'soldier_forward', 'run'],
      jump: ['Jump', 'WalkJump', 'Run', 'Idle'],
      crouch: ['sneak_pose', 'Sitting', 'Idle', 'idle'],
      aim: ['Idle', 'idle', 'Standing', 'soldier_idle'],
      fire: ['Punch', 'Idle', 'idle', 'soldier_idle'],
      reload: ['Idle', 'idle', 'Standing'],
      death: ['Death', 'soldier_death1', 'sad_pose'],
    };

    for (const state of Object.keys(clipMap) as AnimState[]) {
      const clip = pickClip(gltf.animations, clipMap[state]);
      if (clip) {
        const action = mixer.clipAction(clip);
        if (state === 'death') {
          action.setLoop(THREE.LoopOnce, 1);
          action.clampWhenFinished = true;
        } else {
          action.setLoop(THREE.LoopRepeat, Infinity);
        }
        actions[state] = action;
      }
    }

    if (actions.idle) {
      actions.idle.reset().play();
    }
  }

  let currentState: AnimState = 'idle';
  let fireKick = 0;

  const setAnimState = (next: AnimState) => {
    if (next === 'fire') {
      fireKick = 1.0;
    }
    if (next === currentState) return;
    const prevAction = actions[currentState];
    const nextAction = actions[next] ?? actions.idle;
    if (mixer && nextAction && nextAction !== prevAction) {
      nextAction.reset();
      if (next === 'death') {
        nextAction.setLoop(THREE.LoopOnce, 1);
        nextAction.clampWhenFinished = true;
      }
      nextAction.play();
      if (prevAction) {
        prevAction.crossFadeTo(nextAction, next === 'death' ? 0.12 : 0.18, true);
      }
    }
    currentState = next;
  };

  const applyCustomization = (custom: CharacterCustomization) => {
    const outfitTint = new THREE.Color(custom.outfitTintHex || '#ffffff');
    const hairColor = new THREE.Color(custom.hairColorHex || '#ffffff');
    const visorColor = new THREE.Color(custom.visorHex || '#d4af37');

    for (const m of matMeta) {
      if (m.kind === 'visor') {
        m.mat.color.copy(visorColor);
        if ('emissive' in m.mat && m.mat.emissive) {
          m.mat.emissive.copy(visorColor);
          if ('emissiveIntensity' in m.mat) {
            m.mat.emissiveIntensity = 1.35;
          }
        }
      } else if (m.kind === 'hair') {
        m.mat.color.copy(custom.hairColorHex.toLowerCase() === '#ffffff' ? m.baseColor : hairColor);
      } else if (m.kind === 'body') {
        if (custom.outfitTintHex.toLowerCase() === '#ffffff') {
          m.mat.color.copy(m.baseColor);
        } else {
          m.mat.color.copy(m.baseColor).lerp(outfitTint, 0.56);
        }
      } else {
        m.mat.color.copy(m.baseColor);
      }
      m.mat.needsUpdate = true;
    }

    if (weaponPivot) {
      weaponPivot.visible = custom.equipRifle;
    }
  };

  if (customization) {
    applyCustomization(customization);
  }

  const update = (delta: number, elapsed: number) => {
    if (mixer) {
      mixer.update(delta);
    } else if (currentState !== 'death') {
      // Natural procedural idle/run sway for VRM / un-animated models
      const speed = currentState === 'run' ? 9.5 : currentState === 'walk' ? 6.0 : 2.1;
      const amp = currentState === 'run' ? 0.045 : currentState === 'walk' ? 0.025 : 0.012;
      modelWrap.position.y = Math.sin(elapsed * speed) * amp;
      modelWrap.rotation.z = Math.sin(elapsed * speed * 0.5) * amp * 0.9;
    }

    // Crouch / Death posture layering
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
    weaponPivot,
    muzzleOffset: new THREE.Vector3(0.28, 1.32, 0.72),
    setAnimState,
    setWeaponVisible: (v: boolean) => {
      if (weaponPivot) weaponPivot.visible = v;
    },
    update,
    applyCustomization,
    dispose: () => {
      if (mixer) mixer.stopAllAction();
      for (const m of matMeta) m.mat.dispose();
    },
  };
}
