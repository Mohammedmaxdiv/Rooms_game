import * as THREE from 'three';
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
const gltfCache = new Map<string, Promise<GLTF>>();

const BUILTIN_WEAPON_NODES = new Set([
  'AK',
  'GrenadeLauncher',
  'Knife_1',
  'Knife_2',
  'Pistol',
  'Revolver',
  'Revolver_Small',
  'RocketLauncher',
  'ShortCannon',
  'Shotgun',
  'Shovel',
  'SMG',
  'Sniper',
  'Sniper_2',
]);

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

function findRightHandBone(root: THREE.Object3D): THREE.Object3D | null {
  const priorities = [
    /^mixamorig:RightHand$/i,
    /^Armature_mixamorig:RightHand$/i,
    /^FistR$/i,
    /^Fist\.R$/i,
    /^Middle1\.R$/i,
    /^Hand\.R$/i,
    /^LowerArmR$/i,
    /^LowerArm\.R$/i,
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

type MatRole = 'shirt' | 'pants' | 'hair' | 'visor' | 'skin' | 'accent';

function classifyMaterial(name: string, meshName: string): MatRole {
  const lower = (name || meshName || '').toLowerCase();
  if (lower.includes('visor')) return 'visor';
  if (lower.includes('hair')) return 'hair';
  if (lower.includes('pant') || lower.includes('belt')) return 'pants';
  if (
    lower.includes('skin') ||
    lower.includes('face') ||
    lower.includes('pupil') ||
    lower.includes('iris') ||
    lower === 'white'
  ) {
    return 'skin';
  }
  if (
    lower.includes('shirt') ||
    lower.includes('character_main') ||
    lower.includes('enemy_red') ||
    lower.includes('hazmat_main') ||
    lower.includes('vanguardbodymat')
  ) {
    return 'shirt';
  }
  return 'accent';
}

function getWeaponWorldLength(weaponId: WeaponSlotId): number {
  switch (weaponId) {
    case 'sniper':
      return 0.98;
    case 'shotgun':
      return 0.84;
    case 'ar_heavy':
      return 0.82;
    case 'ak':
      return 0.78;
    case 'smg':
      return 0.54;
    case 'uzi_gold':
      return 0.42;
    case 'pistol':
      return 0.3;
    default:
      return 0.7;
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
 * Loads a real articulated humanoid shooter character with full skeletal joints,
 * real clothing material slots (shirt/pants/hair/visor), selectable bone-attached
 * 3D firearms (built-in or CC0 GLB), and AnimationMixer crossFadeTo blending.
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

  // Measure body bounding box WITHOUT hidden built-in guns throwing off height
  const builtInGuns = new Map<string, THREE.Object3D>();
  clonedScene.traverse((obj) => {
    if (BUILTIN_WEAPON_NODES.has(obj.name)) {
      builtInGuns.set(obj.name, obj);
      obj.visible = false;
    }
  });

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
    isWeaponMesh: boolean;
  }[] = [];

  const isInsideBuiltInGun = (obj: THREE.Object3D): boolean => {
    let cur: THREE.Object3D | null = obj;
    while (cur) {
      if (BUILTIN_WEAPON_NODES.has(cur.name)) return true;
      cur = cur.parent;
    }
    return false;
  };

  clonedScene.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      const gunMesh = isInsideBuiltInGun(obj);
      obj.castShadow = true;
      obj.receiveShadow = !gunMesh;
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
            kind: classifyMaterial(clone.name || '', obj.name || ''),
            isWeaponMesh: gunMesh,
          });
        }
        return clone;
      });
      obj.material = Array.isArray(obj.material) ? clonedMats : clonedMats[0];
    }
  });

  modelWrap.add(clonedScene);
  root.add(modelWrap);

  const handBone = findRightHandBone(clonedScene);
  const hasHandSocket = Boolean(handBone);
  const hasBuiltInWeapons = builtInGuns.size > 0;

  let externalWeaponPivot: THREE.Group | null = null;
  let loadedExternalWeaponId: WeaponSlotId | null = null;
  let weaponReqId = 0;

  const clearExternalWeapon = () => {
    if (externalWeaponPivot) {
      externalWeaponPivot.parent?.remove(externalWeaponPivot);
      externalWeaponPivot.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          const ms = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of ms) m.dispose();
        }
      });
      externalWeaponPivot = null;
      loadedExternalWeaponId = null;
    }
  };

  const attachExternalWeapon = async (weaponId: WeaponSlotId, show: boolean) => {
    if (weaponId === 'none' || !show) {
      clearExternalWeapon();
      return;
    }
    if (loadedExternalWeaponId === weaponId && externalWeaponPivot) {
      externalWeaponPivot.visible = show;
      return;
    }
    const wDef = SELECTABLE_WEAPON_MAP[weaponId];
    if (!wDef || !wDef.modelUrl || !handBone) return;

    const req = ++weaponReqId;
    try {
      const wGltf = await loadGltfCached(wDef.modelUrl);
      if (req !== weaponReqId) return;

      clearExternalWeapon();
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

      if (def.id === 'qt_street_m' || def.id === 'qt_street_f' || def.id === 'qt_urban_m') {
        pivot.position.set(0.02 * invScale, 0.08 * invScale, 0.14 * invScale);
        pivot.rotation.set(0, 0, -Math.PI * 0.5);
      } else if (def.id === 'qt_soldier' || def.id === 'qt_commando' || def.id === 'qt_hazmat') {
        pivot.position.set(0, 0.08 * invScale, 0.16 * invScale);
        pivot.rotation.set(0, 0, 0);
      } else {
        // Mixamo RightHand socket (soldier_alpha, hvgirl)
        pivot.position.set(0.04 * invScale, 0.1 * invScale, 0.12 * invScale);
        pivot.rotation.set(Math.PI * 0.5, 0, 0);
      }

      pivot.visible = show;
      handBone.add(pivot);
      externalWeaponPivot = pivot;
      loadedExternalWeaponId = weaponId;
    } catch {
      // Weapon mesh optional if missing
    }
  };

  // Setup real AnimationMixer & Animation State Machine
  let mixer: THREE.AnimationMixer | null = null;
  const actions: Partial<Record<AnimState, THREE.AnimationAction>> = {};
  if (gltf.animations && gltf.animations.length > 0) {
    mixer = new THREE.AnimationMixer(clonedScene);
    const clipMap: Record<AnimState, string[]> = {
      idle: [...def.idleClipNames, 'Idle', 'idle'],
      walk: ['Walk_Shoot', 'Walk', 'Walking', 'walk'],
      run: ['Run_Gun', 'Run_Shoot', 'Run', 'run'],
      jump: ['Jump', 'Jump_Idle', 'Run'],
      crouch: ['Duck', 'Idle', 'idle'],
      aim: ['Idle_Shoot', 'Shoot_OneHanded', 'Idle', 'idle'],
      fire: ['Idle_Shoot', 'Run_Shoot', 'Shoot_OneHanded', 'Punch', 'Idle'],
      reload: ['Idle', 'idle'],
      death: ['Death', 'death'],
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
        prevAction.crossFadeTo(nextAction, next === 'death' ? 0.12 : 0.16, true);
      }
    }
    currentState = next;
  };

  const applyCustomization = (custom: CharacterCustomization) => {
    const shirtHex = custom.outfitTintHex || '#ffffff';
    const pantsHex = custom.pantsHex || '#ffffff';
    const hairHex = custom.hairColorHex || '#ffffff';
    const visorHex = custom.visorHex || '#d4af37';

    const shirtColor = new THREE.Color(shirtHex);
    const pantsColor = new THREE.Color(pantsHex);
    const hairColor = new THREE.Color(hairHex);
    const visorColor = new THREE.Color(visorHex);

    for (const m of matMeta) {
      if (m.isWeaponMesh) continue;
      if (m.kind === 'visor') {
        m.mat.color.copy(visorColor);
        if ('emissive' in m.mat && m.mat.emissive) {
          m.mat.emissive.copy(visorColor);
          if ('emissiveIntensity' in m.mat) {
            m.mat.emissiveIntensity = 1.2;
          }
        }
      } else if (m.kind === 'hair') {
        m.mat.color.copy(hairHex.toLowerCase() === '#ffffff' ? m.baseColor : hairColor);
      } else if (m.kind === 'shirt') {
        if (shirtHex.toLowerCase() === '#ffffff' && custom.outfitId === 'outfit_default') {
          m.mat.color.copy(m.baseColor);
        } else {
          // Strong visible clothing swap (not barely tinted!)
          m.mat.color.copy(shirtColor);
        }
      } else if (m.kind === 'pants') {
        if (pantsHex.toLowerCase() === '#ffffff') {
          m.mat.color.copy(m.baseColor);
        } else {
          m.mat.color.copy(pantsColor);
        }
      } else if (m.kind === 'skin') {
        m.mat.color.copy(m.baseColor);
      } else {
        m.mat.color.copy(m.baseColor);
      }
      m.mat.needsUpdate = true;
    }

    // Real weapon switching: built-in bone-rigged weapons OR external CC0 weapon GLBs
    const chosenWeapon: WeaponSlotId = custom.equipRifle
      ? custom.weaponId ?? 'ak'
      : 'none';
    const wDef = SELECTABLE_WEAPON_MAP[chosenWeapon];

    if (hasBuiltInWeapons) {
      for (const node of builtInGuns.values()) node.visible = false;
      if (chosenWeapon !== 'none' && chosenWeapon !== 'uzi_gold' && wDef?.builtInNodeName && builtInGuns.has(wDef.builtInNodeName)) {
        clearExternalWeapon();
        builtInGuns.get(wDef.builtInNodeName)!.visible = true;
      } else if (chosenWeapon === 'uzi_gold') {
        void attachExternalWeapon('uzi_gold', true);
      } else {
        clearExternalWeapon();
      }
    } else {
      void attachExternalWeapon(chosenWeapon, chosenWeapon !== 'none');
    }
  };

  if (customization) {
    applyCustomization(customization);
  }

  const update = (delta: number, elapsed: number) => {
    if (mixer) {
      mixer.update(delta);
    } else if (currentState !== 'death') {
      const speed = currentState === 'run' ? 9.5 : currentState === 'walk' ? 6.0 : 2.1;
      const amp = currentState === 'run' ? 0.045 : currentState === 'walk' ? 0.025 : 0.012;
      modelWrap.position.y = Math.sin(elapsed * speed) * amp;
    }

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
      return externalWeaponPivot;
    },
    muzzleOffset: new THREE.Vector3(0.28, 1.32, 0.72),
    setAnimState,
    setWeaponVisible: (v: boolean) => {
      if (externalWeaponPivot) externalWeaponPivot.visible = v;
      if (!v) {
        for (const node of builtInGuns.values()) node.visible = false;
      }
    },
    update,
    applyCustomization,
    dispose: () => {
      weaponReqId += 1;
      clearExternalWeapon();
      if (mixer) mixer.stopAllAction();
      for (const m of matMeta) m.mat.dispose();
    },
  };
}
