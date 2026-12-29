import * as THREE from 'three';
import { ensureMaterialColorMapsSrgb } from '../../shared/utils/webglUtils';
import { WeaponSlotId } from '../../shared/types/lobby';

let cachedWoodTex: THREE.CanvasTexture | null = null;
let cachedDarkWoodTex: THREE.CanvasTexture | null = null;
let cachedBrushedMetalTex: THREE.CanvasTexture | null = null;

function makeWoodTexture(baseHex: string, grainHex: string, streakHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 128, 128);

  for (let y = 0; y < 128; y += 2) {
    const wave = Math.sin(y * 0.28) * 6 + Math.cos(y * 0.11) * 4;
    ctx.strokeStyle = y % 6 === 0 ? streakHex : grainHex;
    ctx.globalAlpha = y % 6 === 0 ? 0.34 : 0.22;
    ctx.lineWidth = y % 8 === 0 ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(0, y + wave * 0.25);
    ctx.bezierCurveTo(42, y - wave * 0.4, 86, y + wave * 0.5, 128, y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function getWoodTexture(dark = false): THREE.CanvasTexture {
  if (dark) {
    if (!cachedDarkWoodTex) {
      cachedDarkWoodTex = makeWoodTexture('#6b3316', '#3d1908', '#8f4822');
    }
    return cachedDarkWoodTex;
  }
  if (!cachedWoodTex) {
    cachedWoodTex = makeWoodTexture('#944b20', '#5a280b', '#b86730');
  }
  return cachedWoodTex;
}

function getBrushedMetalTexture(): THREE.CanvasTexture {
  if (cachedBrushedMetalTex) return cachedBrushedMetalTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#cfd5de';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 128; i += 2) {
    ctx.fillStyle = i % 4 === 0 ? 'rgba(255,255,255,0.18)' : 'rgba(18,22,30,0.16)';
    ctx.fillRect(0, i, 128, 1);
  }
  for (let i = 0; i < 42; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(10,14,20,0.10)';
    ctx.fillRect((i * 19) % 128, (i * 37) % 128, 22, 1);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedBrushedMetalTex = tex;
  return tex;
}

export interface WeaponTheme {
  chassisColor: string;
  secondaryColor: string;
  accentColor: string;
  woodStyle?: 'walnut' | 'mahogany' | null;
  metalness: number;
  roughness: number;
}

export function getWeaponTheme(weaponId: WeaponSlotId | string): WeaponTheme {
  switch (weaponId) {
    case 'ar_heavy': // AK-47 Classic
      return {
        chassisColor: '#3a424f',
        secondaryColor: '#6f7b8d',
        accentColor: '#b56731',
        woodStyle: 'walnut',
        metalness: 0.82,
        roughness: 0.28,
      };
    case 'm249': // M249 Heavy LMG
      return {
        chassisColor: '#3e5440',
        secondaryColor: '#4e5864',
        accentColor: '#d4af4f',
        woodStyle: null,
        metalness: 0.74,
        roughness: 0.31,
      };
    case 'm4a1':
      return {
        chassisColor: '#303845',
        secondaryColor: '#a88c66',
        accentColor: '#687382',
        woodStyle: null,
        metalness: 0.78,
        roughness: 0.29,
      };
    case 'scarl':
      return {
        chassisColor: '#c9a970',
        secondaryColor: '#303742',
        accentColor: '#7a8494',
        woodStyle: null,
        metalness: 0.68,
        roughness: 0.32,
      };
    case 'ak': // AKS-74U
      return {
        chassisColor: '#353e4c',
        secondaryColor: '#7e332c',
        accentColor: '#9e5629',
        woodStyle: 'walnut',
        metalness: 0.8,
        roughness: 0.28,
      };
    case 'mp5a5':
      return {
        chassisColor: '#2a3240',
        secondaryColor: '#606d80',
        accentColor: '#a8b4c4',
        woodStyle: null,
        metalness: 0.78,
        roughness: 0.27,
      };
    case 'smg':
      return {
        chassisColor: '#434d5e',
        secondaryColor: '#262c38',
        accentColor: '#f5b82e',
        woodStyle: null,
        metalness: 0.78,
        roughness: 0.28,
      };
    case 'shotgun':
      return {
        chassisColor: '#505a68',
        secondaryColor: '#323946',
        accentColor: '#9c5226',
        woodStyle: 'mahogany',
        metalness: 0.82,
        roughness: 0.26,
      };
    case 'awm':
      return {
        chassisColor: '#4d6a45',
        secondaryColor: '#2b323e',
        accentColor: '#e0bc45',
        woodStyle: null,
        metalness: 0.72,
        roughness: 0.3,
      };
    case 'm24':
      return {
        chassisColor: '#ac9066',
        secondaryColor: '#2d3440',
        accentColor: '#6d788a',
        woodStyle: null,
        metalness: 0.72,
        roughness: 0.3,
      };
    case 'sniper':
      return {
        chassisColor: '#3a4456',
        secondaryColor: '#7c899e',
        accentColor: '#38bdf8',
        woodStyle: null,
        metalness: 0.82,
        roughness: 0.26,
      };
    case 'm1911':
      return {
        chassisColor: '#818d9f',
        secondaryColor: '#303744',
        accentColor: '#8f471e',
        woodStyle: 'mahogany',
        metalness: 0.86,
        roughness: 0.24,
      };
    case 'ak_dragon_gold':
      return {
        chassisColor: '#1b1d24',
        secondaryColor: '#f5d26b',
        accentColor: '#ff4d2e',
        woodStyle: null,
        metalness: 0.92,
        roughness: 0.16,
      };
    case 'scar_titanium_royal':
      return {
        chassisColor: '#cad6e8',
        secondaryColor: '#25344f',
        accentColor: '#38bdf8',
        woodStyle: null,
        metalness: 0.9,
        roughness: 0.18,
      };
    case 'mp5_cyber_ruby':
      return {
        chassisColor: '#1c1824',
        secondaryColor: '#52142b',
        accentColor: '#f43f5e',
        woodStyle: null,
        metalness: 0.88,
        roughness: 0.2,
      };
    case 'awm_obsidian_crown':
      return {
        chassisColor: '#161722',
        secondaryColor: '#f5cf63',
        accentColor: '#a855f7',
        woodStyle: null,
        metalness: 0.94,
        roughness: 0.16,
      };
    case 'shotgun_inferno_damascus':
      return {
        chassisColor: '#535f73',
        secondaryColor: '#291a16',
        accentColor: '#fb923c',
        woodStyle: null,
        metalness: 0.9,
        roughness: 0.2,
      };
    case 'deagle_imperial_gold':
      return {
        chassisColor: '#ffdf78',
        secondaryColor: '#1c2029',
        accentColor: '#fef08a',
        woodStyle: null,
        metalness: 0.95,
        roughness: 0.14,
      };
    case 'pistol':
    default:
      return {
        chassisColor: '#8a96a8',
        secondaryColor: '#29303b',
        accentColor: '#e0bc45',
        woodStyle: null,
        metalness: 0.84,
        roughness: 0.25,
      };
  }
}

export type WeaponHoldStyle = 'pistol' | 'compact' | 'rifle' | 'shotgun' | 'lmg' | 'sniper';

export function getWeaponHoldStyle(weaponId: WeaponSlotId | string): WeaponHoldStyle {
  switch (weaponId) {
    case 'pistol':
    case 'm1911':
    case 'deagle_imperial_gold':
      return 'pistol';
    case 'smg':
    case 'mp5a5':
    case 'ak':
    case 'mp5_cyber_ruby':
      return 'compact';
    case 'shotgun':
    case 'shotgun_inferno_damascus':
      return 'shotgun';
    case 'm249':
      return 'lmg';
    case 'awm':
    case 'm24':
    case 'sniper':
    case 'awm_obsidian_crown':
      return 'sniper';
    default:
      return 'rifle';
  }
}

export interface PreparedWeaponInfo {
  /** Normalized weapon container where trigger/pistol grip is at (0,0,0), barrel points +X, top faces +Y */
  root: THREE.Group;
  /** Local muzzle position inside normalized root (along +X barrel tip) */
  muzzleLocal: THREE.Vector3;
  /** Local support-hand (left hand) underside forend position inside normalized root */
  forendLocal: THREE.Vector3;
  /** Weapon posture classification for two-hand carry, forehand extension, and shoulder-aim */
  holdStyle: WeaponHoldStyle;
  /** Materials created/cloned during styling for clean disposal */
  materials: THREE.Material[];
  /** Extra geometries created (e.g. M249 drum + bipod) for clean disposal */
  extraGeometries: THREE.BufferGeometry[];
  /** Overall normalized bounding size along X/Y/Z */
  normalizedSize: THREE.Vector3;
}

/**
 * Normalizes any weapon GLB:
 * 1. Strips detached floating SpareMagazine nodes found in several Quaternius/SteelTide GLBs.
 * 2. Rotates -Z barrels cleanly to +X.
 * 3. Translates the true Trigger / Pistol Grip (NEVER magazine sockets!) to (0, 0, 0).
 * 4. Computes the exact underside barrel/forend support socket (forendLocal) for left-hand IK.
 * 5. Replaces flat dark plastic materials with rich wood grain, brushed gunmetal, and per-weapon finishes.
 * 6. Adds distinctive 3D feed drum, brass belt, and bipod attachments to M249 LMG.
 */
export function prepareWeaponHierarchy(
  rawScene: THREE.Object3D,
  weaponId: WeaponSlotId | string,
  targetLengthMeters: number,
): PreparedWeaponInfo {
  const gun = rawScene.clone(true);
  const theme = getWeaponTheme(weaponId);
  const holdStyle = getWeaponHoldStyle(weaponId);
  const createdMaterials: THREE.Material[] = [];
  const createdGeometries: THREE.BufferGeometry[] = [];

  // 1. Remove floating spare magazines and find authentic socket nodes before mutating transform
  let gripSocketObj: THREE.Object3D | null = null;
  let foregripSocketObj: THREE.Object3D | null = null;
  let muzzleSocketObj: THREE.Object3D | null = null;
  const toRemove: THREE.Object3D[] = [];

  gun.traverse((obj) => {
    const n = obj.name || '';
    if (/sparemagazine|spare_mag/i.test(n)) {
      obj.visible = false;
      toRemove.push(obj);
      return;
    }
    // Strictly exclude MagazineGripSocket so the right hand ALWAYS holds the trigger/pistol grip, never the magazine
    if (!gripSocketObj && !/mag/i.test(n) && /^(primarygrip(socket)?|pistol.?grip|trigger.?grip|grip_socket)$/i.test(n)) {
      gripSocketObj = obj;
    }
    if (!foregripSocketObj && !/spare/i.test(n) && /^(foregrip(contact)?|supportgripsocket)$/i.test(n)) {
      foregripSocketObj = obj;
    }
    if (!muzzleSocketObj && /muzzle(device|devicetip|socket)?/i.test(n)) {
      muzzleSocketObj = obj;
    }
  });
  for (const r of toRemove) {
    r.parent?.remove(r);
  }

  // 2. Apply realistic PBR wood grain / brushed steel / anodized tactical finishes
  gun.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    obj.castShadow = true;
    obj.receiveShadow = false;
    const rawMats = Array.isArray(obj.material) ? obj.material : [obj.material];
    const styled = rawMats.map((m) => {
      if (!(m instanceof THREE.MeshStandardMaterial)) {
        const cm = m.clone();
        createdMaterials.push(cm);
        return cm;
      }
      const mat = m.clone();
      ensureMaterialColorMapsSrgb(mat);
      const matName = (mat.name || '').toLowerCase();
      const meshName = (obj.name || '').toLowerCase();

      if (matName.includes('wood') || meshName.includes('wood')) {
        mat.map = getWoodTexture(matName.includes('dark') || theme.woodStyle === 'mahogany');
        mat.color.setHex(0xffffff);
        mat.roughness = 0.48;
        mat.metalness = 0.06;
      } else if (matName.includes('gold') || weaponId === 'uzi_gold') {
        mat.color.set('#e8be52');
        mat.metalness = 0.88;
        mat.roughness = 0.22;
      } else if (matName.includes('lens') || matName.includes('glass') || matName.includes('optic')) {
        mat.color.set(theme.accentColor);
        mat.metalness = 0.9;
        mat.roughness = 0.1;
        mat.emissive.set(theme.accentColor);
        mat.emissiveIntensity = 0.42;
      } else if (
        matName.includes('actionsteel') ||
        matName.includes('lightmetal') ||
        matName.includes('chrome') ||
        matName.includes('bolt') ||
        meshName.includes('barrel')
      ) {
        if (!mat.map) mat.map = getBrushedMetalTexture();
        mat.color.set(theme.secondaryColor);
        mat.metalness = Math.min(0.88, theme.metalness + 0.08);
        mat.roughness = Math.max(0.22, theme.roughness - 0.05);
      } else if (
        matName.includes('plastic') ||
        matName.includes('grip') ||
        matName.includes('magazine') ||
        matName.includes('mag') ||
        matName.includes('polymer')
      ) {
        if (theme.woodStyle && (matName.includes('stock') || matName.includes('grip') || meshName.includes('stock'))) {
          mat.map = getWoodTexture(theme.woodStyle === 'mahogany');
          mat.color.setHex(0xffffff);
          mat.metalness = 0.06;
          mat.roughness = 0.48;
        } else {
          if (!mat.map) {
            mat.color.set(weaponId === 'ak' && matName.includes('mag') ? theme.secondaryColor : '#2a303c');
          } else {
            mat.color.lerp(new THREE.Color('#384050'), 0.22);
          }
          mat.metalness = 0.24;
          mat.roughness = 0.5;
        }
      } else if (matName.includes('body_metal') || matName.includes('darkmetal') || matName.includes('body') || !mat.map) {
        if (!mat.map) {
          mat.map = getBrushedMetalTexture();
        }
        mat.color.set(theme.chassisColor);
        mat.metalness = theme.metalness;
        mat.roughness = theme.roughness;
      } else {
        // Textured GLB - enhance metallic steel sheen while keeping texture crisp
        mat.metalness = Math.min(Math.max(mat.metalness || 0.58, 0.58), 0.82);
        mat.roughness = Math.min(Math.max(mat.roughness || 0.3, 0.24), 0.4);
        if (mat.color.r < 0.28 && mat.color.g < 0.28 && mat.color.b < 0.28) {
          mat.color.setHex(0xffffff);
        }
        if (weaponId === 'm249') {
          mat.color.lerp(new THREE.Color('#4d7350'), 0.4);
        }
      }
      mat.needsUpdate = true;
      createdMaterials.push(mat);
      return mat;
    });
    obj.material = Array.isArray(obj.material) ? styled : styled[0];
  });

  // 3. Measure raw gun bounds & set exact calibrated trigger/pistol grip + underside forend anchors
  gun.updateMatrixWorld(true);
  const gBox = new THREE.Box3().setFromObject(gun);
  const gSize = gBox.getSize(new THREE.Vector3());
  const gCenter = gBox.getCenter(new THREE.Vector3());
  const barrelAlongNegZ = gSize.z > gSize.x * 1.25;
  const gMax = Math.max(gSize.x, gSize.y, gSize.z, 0.001);
  const s = targetLengthMeters / gMax;

  // True upper pistol-grip / trigger-neck coordinates in raw GLB space
  const gripRaw = new THREE.Vector3();
  const forendRaw = new THREE.Vector3();
  const muzzleRaw = new THREE.Vector3();

  if (weaponId === 'm4a1') {
    gripRaw.set(0, -0.125, 0.14);
    forendRaw.set(0, -0.115, -0.58);
  } else if (weaponId === 'scarl') {
    gripRaw.set(-0.008, -0.11, -0.24);
    forendRaw.set(-0.008, 0.015, -0.72);
  } else if (weaponId === 'mp5a5') {
    gripRaw.set(0, -0.078, -0.20);
    forendRaw.set(-0.015, 0.06, -0.60);
  } else if (weaponId === 'awm') {
    gripRaw.set(0, -0.04, -0.18);
    forendRaw.set(0, 0.03, -0.74);
  } else if (weaponId === 'm24') {
    gripRaw.set(0, -0.04, -0.18);
    forendRaw.set(0, 0.01, -0.68);
  } else if (weaponId === 'm1911') {
    gripRaw.set(0, -0.04, 0.22);
    forendRaw.set(0, -0.01, 0.08);
  } else if (weaponId === 'ar_heavy') {
    gripRaw.set(-0.18, 0.04, 0);
    forendRaw.set(2.05, 0.40, 0);
  } else if (weaponId === 'm249') {
    gripRaw.set(-0.18, 0.04, 0);
    forendRaw.set(2.05, 0.40, 0);
  } else if (weaponId === 'ak') {
    gripRaw.set(-0.08, 0.02, 0);
    forendRaw.set(1.42, 0.34, 0);
  } else if (weaponId === 'shotgun') {
    gripRaw.set(0.15, -0.10, 0);
    forendRaw.set(1.85, -0.10, 0);
  } else if (weaponId === 'smg') {
    gripRaw.set(-0.08, -0.06, 0);
    forendRaw.set(1.30, 0.48, 0);
  } else if (weaponId === 'pistol') {
    gripRaw.set(-0.06, 0.02, 0);
    forendRaw.set(0.45, 0.08, 0);
  } else if (weaponId === 'sniper') {
    gripRaw.set(-0.18, -0.08, 0);
    forendRaw.set(1.90, -0.02, 0);
  } else if (gripSocketObj) {
    (gripSocketObj as THREE.Object3D).getWorldPosition(gripRaw);
    if (foregripSocketObj) {
      (foregripSocketObj as THREE.Object3D).getWorldPosition(forendRaw);
    } else if (barrelAlongNegZ) {
      forendRaw.set(gripRaw.x, gripRaw.y + gSize.y * 0.14, gripRaw.z - gSize.z * 0.32);
    } else {
      forendRaw.set(gripRaw.x + gSize.x * 0.32, gripRaw.y + gSize.y * 0.14, gripRaw.z);
    }
  } else if (barrelAlongNegZ) {
    gripRaw.set(gCenter.x, gBox.min.y + gSize.y * 0.32, gBox.max.z - gSize.z * 0.32);
    forendRaw.set(gCenter.x, gBox.min.y + gSize.y * 0.46, gripRaw.z - gSize.z * 0.32);
  } else {
    gripRaw.set(gBox.min.x + gSize.x * 0.24, gBox.min.y + gSize.y * 0.36, gCenter.z);
    forendRaw.set(gripRaw.x + gSize.x * 0.32, gripRaw.y + gSize.y * 0.16, gCenter.z);
  }

  // Estimate muzzle anchor in raw gun coordinates
  if (muzzleSocketObj) {
    (muzzleSocketObj as THREE.Object3D).getWorldPosition(muzzleRaw);
  } else if (barrelAlongNegZ) {
    muzzleRaw.set(gCenter.x, gCenter.y + gSize.y * 0.14, gBox.min.z);
  } else {
    muzzleRaw.set(gBox.max.x, gCenter.y + gSize.y * 0.12, gCenter.z);
  }

  gun.scale.setScalar(s);
  gun.position.set(-gripRaw.x * s, -gripRaw.y * s, -gripRaw.z * s);

  const root = new THREE.Group();
  if (barrelAlongNegZ) {
    const rotWrap = new THREE.Group();
    rotWrap.rotation.y = -Math.PI * 0.5;
    rotWrap.add(gun);
    root.add(rotWrap);
  } else {
    root.add(gun);
  }

  // M249 distinct heavy LMG attachments: green feed box drum + brass cartridge belt + bipod legs
  if (weaponId === 'm249') {
    const drumBoxGeo = new THREE.BoxGeometry(0.14, 0.13, 0.08);
    const drumBoxMat = new THREE.MeshStandardMaterial({
      color: '#2f4c34',
      roughness: 0.45,
      metalness: 0.48,
    });
    createdGeometries.push(drumBoxGeo);
    createdMaterials.push(drumBoxMat);
    const drumBox = new THREE.Mesh(drumBoxGeo, drumBoxMat);
    drumBox.position.set(0.17, -0.07, 0.045);
    drumBox.userData.isExtraWeaponGeo = true;
    root.add(drumBox);

    const beltGeo = new THREE.BoxGeometry(0.08, 0.025, 0.06);
    const beltMat = new THREE.MeshStandardMaterial({
      color: '#d4af37',
      roughness: 0.25,
      metalness: 0.85,
    });
    createdGeometries.push(beltGeo);
    createdMaterials.push(beltMat);
    const belt = new THREE.Mesh(beltGeo, beltMat);
    belt.position.set(0.17, 0.015, 0.04);
    belt.rotation.x = 0.35;
    belt.userData.isExtraWeaponGeo = true;
    root.add(belt);

    const legGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.22, 6);
    const legMat = new THREE.MeshStandardMaterial({ color: '#1b2028', metalness: 0.72, roughness: 0.35 });
    createdGeometries.push(legGeo);
    createdMaterials.push(legMat);
    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(legGeo, legMat);
      leg.rotation.z = Math.PI * 0.48;
      leg.position.set(0.45, -0.03, side * 0.026);
      leg.userData.isExtraWeaponGeo = true;
      root.add(leg);
    }
  }

  root.updateMatrixWorld(true);
  const muzzleLocal = muzzleRaw
    .clone()
    .sub(gripRaw)
    .multiplyScalar(s);
  const forendLocal = forendRaw
    .clone()
    .sub(gripRaw)
    .multiplyScalar(s);
  if (barrelAlongNegZ) {
    // Applying -90deg Y rotation: (x, y, z) -> (-z, y, x)
    muzzleLocal.set(-muzzleLocal.z, muzzleLocal.y, muzzleLocal.x);
    forendLocal.set(-forendLocal.z, forendLocal.y, forendLocal.x);
  }

  const finalBox = new THREE.Box3().setFromObject(root);
  const normalizedSize = finalBox.getSize(new THREE.Vector3());

  return {
    root,
    muzzleLocal,
    forendLocal,
    holdStyle,
    materials: createdMaterials,
    extraGeometries: createdGeometries,
    normalizedSize,
  };
}
