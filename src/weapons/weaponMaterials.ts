import * as THREE from 'three';
import { ensureMaterialColorMapsSrgb } from '../three/webglUtils';
import { WeaponSlotId } from '../types/lobby';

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
      cachedDarkWoodTex = makeWoodTexture('#5d2e14', '#3d1b0a', '#7a3f1d');
    }
    return cachedDarkWoodTex;
  }
  if (!cachedWoodTex) {
    cachedWoodTex = makeWoodTexture('#7f411c', '#53250c', '#9c5629');
  }
  return cachedWoodTex;
}

function getBrushedMetalTexture(): THREE.CanvasTexture {
  if (cachedBrushedMetalTex) return cachedBrushedMetalTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#d4d8df';
  ctx.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 64; i += 2) {
    ctx.fillStyle = i % 4 === 0 ? 'rgba(255,255,255,0.12)' : 'rgba(20,24,32,0.14)';
    ctx.fillRect(0, i, 64, 1);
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
        chassisColor: '#2d343e',
        secondaryColor: '#56606e',
        accentColor: '#9c5a2b',
        woodStyle: 'walnut',
        metalness: 0.68,
        roughness: 0.36,
      };
    case 'm249': // M249 Heavy LMG
      return {
        chassisColor: '#374c39',
        secondaryColor: '#20282c',
        accentColor: '#c4a14a',
        woodStyle: null,
        metalness: 0.56,
        roughness: 0.42,
      };
    case 'm4a1':
      return {
        chassisColor: '#242933',
        secondaryColor: '#8d7657',
        accentColor: '#525b68',
        woodStyle: null,
        metalness: 0.58,
        roughness: 0.4,
      };
    case 'scarl':
      return {
        chassisColor: '#bfa16c',
        secondaryColor: '#262b33',
        accentColor: '#6b7280',
        woodStyle: null,
        metalness: 0.48,
        roughness: 0.44,
      };
    case 'ak': // AKS-74U
      return {
        chassisColor: '#29303b',
        secondaryColor: '#6a2d28',
        accentColor: '#8d4c24',
        woodStyle: 'walnut',
        metalness: 0.65,
        roughness: 0.38,
      };
    case 'mp5a5':
      return {
        chassisColor: '#1f2530',
        secondaryColor: '#485262',
        accentColor: '#94a3b8',
        woodStyle: null,
        metalness: 0.6,
        roughness: 0.36,
      };
    case 'smg':
      return {
        chassisColor: '#3a4250',
        secondaryColor: '#1d222b',
        accentColor: '#f59e0b',
        woodStyle: null,
        metalness: 0.62,
        roughness: 0.36,
      };
    case 'shotgun':
      return {
        chassisColor: '#424a56',
        secondaryColor: '#262b34',
        accentColor: '#8b4a22',
        woodStyle: 'mahogany',
        metalness: 0.66,
        roughness: 0.34,
      };
    case 'awm':
      return {
        chassisColor: '#465e40',
        secondaryColor: '#1d222b',
        accentColor: '#d4af37',
        woodStyle: null,
        metalness: 0.52,
        roughness: 0.42,
      };
    case 'm24':
      return {
        chassisColor: '#9a825c',
        secondaryColor: '#222730',
        accentColor: '#5c6675',
        woodStyle: null,
        metalness: 0.52,
        roughness: 0.42,
      };
    case 'sniper':
      return {
        chassisColor: '#2e3645',
        secondaryColor: '#647082',
        accentColor: '#38bdf8',
        woodStyle: null,
        metalness: 0.66,
        roughness: 0.34,
      };
    case 'm1911':
      return {
        chassisColor: '#66707f',
        secondaryColor: '#262b33',
        accentColor: '#7a3c19',
        woodStyle: 'mahogany',
        metalness: 0.74,
        roughness: 0.3,
      };
    case 'pistol':
    default:
      return {
        chassisColor: '#747f8f',
        secondaryColor: '#1e232c',
        accentColor: '#d4af37',
        woodStyle: null,
        metalness: 0.7,
        roughness: 0.32,
      };
  }
}

export interface PreparedWeaponInfo {
  /** Normalized weapon container where grip is at (0,0,0), barrel points +X, top faces +Y */
  root: THREE.Group;
  /** Local muzzle position inside normalized root (along +X barrel tip) */
  muzzleLocal: THREE.Vector3;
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
 * 3. Translates the true Pistol Grip socket (or calibrated grip anchor) to (0, 0, 0).
 * 4. Replaces flat dark plastic materials with rich wood grain, brushed gunmetal, and per-weapon finishes.
 * 5. Adds distinctive 3D feed drum, brass belt, and bipod attachments to M249 LMG.
 */
export function prepareWeaponHierarchy(
  rawScene: THREE.Object3D,
  weaponId: WeaponSlotId | string,
  targetLengthMeters: number,
): PreparedWeaponInfo {
  const gun = rawScene.clone(true);
  const theme = getWeaponTheme(weaponId);
  const createdMaterials: THREE.Material[] = [];
  const createdGeometries: THREE.BufferGeometry[] = [];

  // 1. Remove floating spare magazines and find authentic socket nodes before mutating transform
  let gripSocketObj: THREE.Object3D | null = null;
  let muzzleSocketObj: THREE.Object3D | null = null;
  const toRemove: THREE.Object3D[] = [];

  gun.traverse((obj) => {
    const n = obj.name || '';
    if (/sparemagazine|spare_mag/i.test(n)) {
      obj.visible = false;
      toRemove.push(obj);
      return;
    }
    if (!gripSocketObj && /primarygrip(socket)?|magazinegripsocket|grip_socket/i.test(n)) {
      gripSocketObj = obj;
    }
    if (!muzzleSocketObj && /muzzle(device|socket)?/i.test(n)) {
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
        mat.roughness = 0.62;
        mat.metalness = 0.04;
      } else if (matName.includes('gold') || weaponId === 'uzi_gold') {
        mat.color.set('#e5b94c');
        mat.metalness = 0.85;
        mat.roughness = 0.24;
      } else if (matName.includes('lens') || matName.includes('glass') || matName.includes('optic')) {
        mat.color.set(theme.accentColor);
        mat.metalness = 0.88;
        mat.roughness = 0.12;
        mat.emissive.set(theme.accentColor);
        mat.emissiveIntensity = 0.35;
      } else if (
        matName.includes('actionsteel') ||
        matName.includes('lightmetal') ||
        matName.includes('chrome') ||
        matName.includes('bolt') ||
        meshName.includes('barrel')
      ) {
        if (!mat.map) mat.map = getBrushedMetalTexture();
        mat.color.set(theme.secondaryColor);
        mat.metalness = Math.min(0.84, theme.metalness + 0.14);
        mat.roughness = Math.max(0.24, theme.roughness - 0.08);
      } else if (
        matName.includes('plastic') ||
        matName.includes('grip') ||
        matName.includes('magazine') ||
        matName.includes('mag') ||
        matName.includes('polymer')
      ) {
        if (!mat.map) {
          mat.color.set(weaponId === 'ak' && matName.includes('mag') ? theme.secondaryColor : '#252a34');
        } else {
          mat.color.lerp(new THREE.Color('#303642'), 0.25);
        }
        mat.metalness = 0.16;
        mat.roughness = 0.58;
      } else if (matName.includes('body_metal') || matName.includes('darkmetal') || matName.includes('body') || !mat.map) {
        if (!mat.map) {
          mat.map = getBrushedMetalTexture();
        }
        mat.color.set(theme.chassisColor);
        mat.metalness = theme.metalness;
        mat.roughness = theme.roughness;
      } else {
        // Textured GLB (e.g., scarl, m4a1, awm, m24, m1911) - preserve UV albedo while removing dark mud
        mat.metalness = Math.min(mat.metalness || 0.35, 0.56);
        mat.roughness = Math.max(mat.roughness || 0.42, 0.28);
        if (mat.color.r < 0.25 && mat.color.g < 0.25 && mat.color.b < 0.25) {
          mat.color.setHex(0xffffff);
        }
        if (weaponId === 'm249') {
          mat.color.lerp(new THREE.Color('#476b4a'), 0.45);
        }
      }
      mat.needsUpdate = true;
      createdMaterials.push(mat);
      return mat;
    });
    obj.material = Array.isArray(obj.material) ? styled : styled[0];
  });

  // 3. Measure raw gun bounds & compute orientation + grip anchor + muzzle anchor
  gun.updateMatrixWorld(true);
  const gBox = new THREE.Box3().setFromObject(gun);
  const gSize = gBox.getSize(new THREE.Vector3());
  const gCenter = gBox.getCenter(new THREE.Vector3());
  const barrelAlongNegZ = gSize.z > gSize.x * 1.25;
  const gMax = Math.max(gSize.x, gSize.y, gSize.z, 0.001);
  const s = targetLengthMeters / gMax;

  // Estimate pistol grip anchor in raw gun coordinates
  const gripRaw = new THREE.Vector3();
  if (gripSocketObj) {
    (gripSocketObj as THREE.Object3D).getWorldPosition(gripRaw);
  } else if (barrelAlongNegZ) {
    gripRaw.set(
      gCenter.x,
      gBox.min.y + gSize.y * (weaponId === 'm1911' ? 0.3 : 0.32),
      gBox.max.z - gSize.z * (weaponId === 'm1911' ? 0.24 : 0.36),
    );
  } else {
    const gripRatioX =
      weaponId === 'pistol'
        ? 0.22
        : weaponId === 'smg'
          ? 0.26
          : 0.29;
    gripRaw.set(
      gBox.min.x + gSize.x * gripRatioX,
      gBox.min.y + gSize.y * 0.28,
      gCenter.z,
    );
  }

  // Estimate muzzle anchor in raw gun coordinates
  const muzzleRaw = new THREE.Vector3();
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
  root.add(gun);
  if (barrelAlongNegZ) {
    root.rotation.y = -Math.PI * 0.5;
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
      leg.position.set(0.36, -0.04, side * 0.026);
      leg.userData.isExtraWeaponGeo = true;
      root.add(leg);
    }
  }

  root.updateMatrixWorld(true);
  const muzzleLocal = muzzleRaw
    .clone()
    .sub(gripRaw)
    .multiplyScalar(s);
  if (barrelAlongNegZ) {
    // Applying -90deg Y rotation: (x, y, z) -> (-z, y, x)
    muzzleLocal.set(-muzzleLocal.z, muzzleLocal.y, muzzleLocal.x);
  }

  const finalBox = new THREE.Box3().setFromObject(root);
  const normalizedSize = finalBox.getSize(new THREE.Vector3());

  return {
    root,
    muzzleLocal,
    materials: createdMaterials,
    extraGeometries: createdGeometries,
    normalizedSize,
  };
}
