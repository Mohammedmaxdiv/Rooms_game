import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { WeaponSlotId } from '../../shared/types/lobby';
import type { PreparedWeaponInfo, WeaponHoldStyle } from './weaponMaterials';

export const PROCEDURAL_WEAPON_PREFIX = 'procedural://luxury_';

export function isProceduralWeaponUrl(url?: string | null): boolean {
  return Boolean(url && url.startsWith(PROCEDURAL_WEAPON_PREFIX));
}

export type LuxuryWeaponId =
  | 'ak_dragon_gold'
  | 'scar_titanium_royal'
  | 'mp5_cyber_ruby'
  | 'awm_obsidian_crown'
  | 'shotgun_inferno_damascus'
  | 'deagle_imperial_gold';

export function isLuxuryWeaponId(id: string): id is LuxuryWeaponId {
  return (
    id === 'ak_dragon_gold' ||
    id === 'scar_titanium_royal' ||
    id === 'mp5_cyber_ruby' ||
    id === 'awm_obsidian_crown' ||
    id === 'shotgun_inferno_damascus' ||
    id === 'deagle_imperial_gold'
  );
}

let cachedDamascusTex: THREE.CanvasTexture | null = null;
let cachedGoldFiligreeTex: THREE.CanvasTexture | null = null;
let cachedCarbonWeaveTex: THREE.CanvasTexture | null = null;
let cachedEmissiveVeinsTex: THREE.CanvasTexture | null = null;

function getDamascusTexture(): THREE.CanvasTexture {
  if (cachedDamascusTex) return cachedDamascusTex;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#1e2430');
  grad.addColorStop(0.5, '#343d4e');
  grad.addColorStop(1, '#181d26');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  for (let band = 0; band < 48; band++) {
    const baseY = (band / 48) * size;
    ctx.strokeStyle =
      band % 3 === 0 ? 'rgba(226, 232, 240, 0.24)' : 'rgba(15, 23, 42, 0.48)';
    ctx.lineWidth = band % 4 === 0 ? 2.6 : 1.3;
    ctx.beginPath();
    for (let x = 0; x <= size; x += 8) {
      const ripple =
        Math.sin(x * 0.032 + band * 0.65) * 14 +
        Math.cos(x * 0.075 - band * 0.35) * 6;
      const y = baseY + ripple;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cachedDamascusTex = tex;
  return tex;
}

function getGoldFiligreeTexture(): THREE.CanvasTexture {
  if (cachedGoldFiligreeTex) return cachedGoldFiligreeTex;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, size, 0);
  grad.addColorStop(0, '#c89b2b');
  grad.addColorStop(0.28, '#f5d778');
  grad.addColorStop(0.55, '#dfa82c');
  grad.addColorStop(0.8, '#fae29c');
  grad.addColorStop(1, '#b9851e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle brushed sheen
  for (let y = 0; y < size; y += 3) {
    ctx.fillStyle = y % 6 === 0 ? 'rgba(255,255,255,0.1)' : 'rgba(65,42,5,0.12)';
    ctx.fillRect(0, y, size, 1);
  }

  // Luxury filigree diamond & border motifs
  ctx.strokeStyle = 'rgba(110, 68, 8, 0.35)';
  ctx.lineWidth = 2;
  for (let y = 32; y < size; y += 64) {
    for (let x = 32; x < size; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, y - 16);
      ctx.lineTo(x + 16, y);
      ctx.lineTo(x, y + 16);
      ctx.lineTo(x - 16, y);
      ctx.closePath();
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cachedGoldFiligreeTex = tex;
  return tex;
}

function getCarbonWeaveTexture(): THREE.CanvasTexture {
  if (cachedCarbonWeaveTex) return cachedCarbonWeaveTex;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#11141b';
  ctx.fillRect(0, 0, size, size);

  const cell = 16;
  for (let y = 0; y < size; y += cell) {
    for (let x = 0; x < size; x += cell) {
      const even = ((x + y) / cell) % 2 === 0;
      const g = ctx.createLinearGradient(x, y, x + cell, y + cell);
      if (even) {
        g.addColorStop(0, '#232936');
        g.addColorStop(1, '#141821');
      } else {
        g.addColorStop(0, '#141821');
        g.addColorStop(1, '#2b3242');
      }
      ctx.fillStyle = g;
      ctx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cachedCarbonWeaveTex = tex;
  return tex;
}

function getCrystalVeinsTexture(): THREE.CanvasTexture {
  if (cachedEmissiveVeinsTex) return cachedEmissiveVeinsTex;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#12151f';
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 2.2;
  for (let i = 0; i < 18; i++) {
    ctx.beginPath();
    let x = (i * 43) % size;
    let y = (i * 29) % size;
    ctx.moveTo(x, y);
    for (let step = 0; step < 4; step++) {
      x += ((step * 37 + i * 17) % 64) - 20;
      y += ((step * 53 + i * 11) % 64) - 24;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedEmissiveVeinsTex = tex;
  return tex;
}

function createExtrudedShapeGeo(
  points: [number, number][],
  depth: number,
  bevelThickness = 0.008,
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i][0], points[i][1]);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: bevelThickness,
    bevelThickness,
  });
  geo.translate(0, 0, -depth * 0.5);
  return geo;
}

function buildPicatinnyRailGeometry(length: number, startX: number, y: number): THREE.BufferGeometry {
  const teeth: THREE.BufferGeometry[] = [];
  const step = 0.022;
  const count = Math.max(3, Math.floor(length / step));
  for (let i = 0; i < count; i++) {
    const tooth = new THREE.BoxGeometry(0.013, 0.009, 0.026);
    tooth.translate(startX + i * step, y, 0);
    teeth.push(tooth);
  }
  const bar = new THREE.BoxGeometry(length, 0.007, 0.022);
  bar.translate(startX + length * 0.5 - step * 0.5, y - 0.006, 0);
  teeth.push(bar);
  const merged = mergeGeometries(teeth, false);
  for (const t of teeth) t.dispose();
  return merged ?? new THREE.BoxGeometry(length, 0.012, 0.026);
}

function buildLatheBarrelGeo(
  radiusRear: number,
  radiusTip: number,
  length: number,
  hasMuzzleBrake: boolean,
): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(radiusRear, 0),
    new THREE.Vector2(radiusRear, length * 0.32),
    new THREE.Vector2(radiusRear * 0.82, length * 0.36),
    new THREE.Vector2(radiusTip, length * 0.82),
  ];
  if (hasMuzzleBrake) {
    pts.push(
      new THREE.Vector2(radiusTip * 1.48, length * 0.84),
      new THREE.Vector2(radiusTip * 1.48, length * 0.89),
      new THREE.Vector2(radiusTip * 1.05, length * 0.90),
      new THREE.Vector2(radiusTip * 1.42, length * 0.93),
      new THREE.Vector2(radiusTip * 1.42, length * 0.98),
      new THREE.Vector2(radiusTip * 0.85, length),
    );
  } else {
    pts.push(new THREE.Vector2(radiusTip * 1.15, length));
  }
  pts.push(new THREE.Vector2(0.001, length));
  const geo = new THREE.LatheGeometry(pts, 18);
  geo.rotateZ(-Math.PI / 2);
  return geo;
}

interface PaletteSpec {
  primaryColor: string;
  secondaryColor: string;
  trimColor: string;
  energyColor: string;
  opticTint: string;
  primaryMap: THREE.Texture;
  trimMap: THREE.Texture;
  carbonMap: THREE.Texture;
  energyMap: THREE.Texture;
}

function createLuxuryPalette(
  id: LuxuryWeaponId,
  materialsOut: THREE.Material[],
): {
  primary: THREE.MeshPhysicalMaterial;
  secondary: THREE.MeshPhysicalMaterial;
  trim: THREE.MeshPhysicalMaterial;
  carbon: THREE.MeshStandardMaterial;
  energy: THREE.MeshStandardMaterial;
  lens: THREE.MeshPhysicalMaterial;
} {
  const damascus = getDamascusTexture();
  const gold = getGoldFiligreeTexture();
  const carbonTex = getCarbonWeaveTexture();
  const veins = getCrystalVeinsTexture();

  let spec: PaletteSpec;
  if (id === 'ak_dragon_gold') {
    spec = {
      primaryColor: '#1b1d24',
      secondaryColor: '#f5d26b',
      trimColor: '#ffd966',
      energyColor: '#ff4d2e',
      opticTint: '#f59e0b',
      primaryMap: damascus,
      trimMap: gold,
      carbonMap: carbonTex,
      energyMap: veins,
    };
  } else if (id === 'scar_titanium_royal') {
    spec = {
      primaryColor: '#cad6e8',
      secondaryColor: '#25344f',
      trimColor: '#38bdf8',
      energyColor: '#00e5ff',
      opticTint: '#38bdf8',
      primaryMap: damascus,
      trimMap: gold,
      carbonMap: carbonTex,
      energyMap: veins,
    };
  } else if (id === 'mp5_cyber_ruby') {
    spec = {
      primaryColor: '#1c1824',
      secondaryColor: '#52142b',
      trimColor: '#f43f5e',
      energyColor: '#ff1f5a',
      opticTint: '#fb7185',
      primaryMap: damascus,
      trimMap: gold,
      carbonMap: carbonTex,
      energyMap: veins,
    };
  } else if (id === 'awm_obsidian_crown') {
    spec = {
      primaryColor: '#161722',
      secondaryColor: '#31234d',
      trimColor: '#f5cf63',
      energyColor: '#a855f7',
      opticTint: '#818cf8',
      primaryMap: damascus,
      trimMap: gold,
      carbonMap: carbonTex,
      energyMap: veins,
    };
  } else if (id === 'shotgun_inferno_damascus') {
    spec = {
      primaryColor: '#535f73',
      secondaryColor: '#291a16',
      trimColor: '#fb923c',
      energyColor: '#ff5a1f',
      opticTint: '#f97316',
      primaryMap: damascus,
      trimMap: gold,
      carbonMap: carbonTex,
      energyMap: veins,
    };
  } else {
    // deagle_imperial_gold
    spec = {
      primaryColor: '#ffdf78',
      secondaryColor: '#1c2029',
      trimColor: '#fef08a',
      energyColor: '#fbbf24',
      opticTint: '#f59e0b',
      primaryMap: gold,
      trimMap: gold,
      carbonMap: carbonTex,
      energyMap: veins,
    };
  }

  const primary = new THREE.MeshPhysicalMaterial({
    color: spec.primaryColor,
    map: spec.primaryMap,
    metalness: 0.9,
    roughness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });

  const secondary = new THREE.MeshPhysicalMaterial({
    color: spec.secondaryColor,
    map: damascus,
    metalness: 0.86,
    roughness: 0.22,
    clearcoat: 0.8,
    clearcoatRoughness: 0.12,
  });

  const trim = new THREE.MeshPhysicalMaterial({
    color: spec.trimColor,
    map: spec.trimMap,
    metalness: 0.95,
    roughness: 0.14,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
  });

  const carbon = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: spec.carbonMap,
    metalness: 0.35,
    roughness: 0.42,
  });

  const energy = new THREE.MeshStandardMaterial({
    color: spec.energyColor,
    map: spec.energyMap,
    emissive: new THREE.Color(spec.energyColor),
    emissiveIntensity: 1.45,
    roughness: 0.15,
    metalness: 0.25,
  });

  const lens = new THREE.MeshPhysicalMaterial({
    color: spec.opticTint,
    metalness: 0.15,
    roughness: 0.05,
    transmission: 0.65,
    thickness: 0.04,
    ior: 1.52,
    emissive: new THREE.Color(spec.opticTint),
    emissiveIntensity: 0.35,
    transparent: true,
    opacity: 0.88,
  });

  materialsOut.push(primary, secondary, trim, carbon, energy, lens);
  return { primary, secondary, trim, carbon, energy, lens };
}

function addPart(
  parent: THREE.Group,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  pos: [number, number, number],
  rot: [number, number, number] | undefined,
  geometriesOut: THREE.BufferGeometry[],
): THREE.Mesh {
  geometriesOut.push(geo);
  const m = new THREE.Mesh(geo, mat);
  m.position.set(pos[0], pos[1], pos[2]);
  if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
  m.castShadow = true;
  m.receiveShadow = false;
  parent.add(m);
  return m;
}

export function buildLuxuryWeaponPrepared(
  weaponId: WeaponSlotId | string,
  targetLengthMeters: number,
): PreparedWeaponInfo {
  const safeId: LuxuryWeaponId = isLuxuryWeaponId(weaponId)
    ? weaponId
    : 'ak_dragon_gold';

  const rawGroup = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const pal = createLuxuryPalette(safeId, mats);

  // Canonical design dimensions (grip at (0,0,0), barrel +X, up +Y)
  const gripRaw = new THREE.Vector3(0, 0, 0);
  let forendRaw = new THREE.Vector3(0.32, 0.04, 0);
  let muzzleRaw = new THREE.Vector3(0.72, 0.08, 0);
  let holdStyle: WeaponHoldStyle = 'rifle';

  if (safeId === 'deagle_imperial_gold') {
    holdStyle = 'pistol';
    // Ergonomic angled carbon grip
    addPart(
      rawGroup,
      new THREE.BoxGeometry(0.056, 0.145, 0.036),
      pal.carbon,
      [-0.015, -0.055, 0],
      [0, 0, -0.24],
      geos,
    );
    // Gold grip medallion inlays
    for (const side of [-1, 1]) {
      addPart(
        rawGroup,
        new THREE.CylinderGeometry(0.012, 0.012, 0.005, 8),
        pal.trim,
        [-0.015, -0.055, side * 0.019],
        [Math.PI / 2, 0, 0],
        geos,
      );
    }
    // Lower heavy Imperial frame & trigger guard
    addPart(
      rawGroup,
      createExtrudedShapeGeo(
        [
          [-0.05, 0.015],
          [0.21, 0.015],
          [0.225, 0.045],
          [-0.06, 0.045],
        ],
        0.038,
        0.004,
      ),
      pal.trim,
      [0, 0.005, 0],
      undefined,
      geos,
    );
    // Trigger guard + curved gold trigger
    addPart(
      rawGroup,
      new THREE.BoxGeometry(0.055, 0.007, 0.014),
      pal.secondary,
      [0.042, -0.014, 0],
      undefined,
      geos,
    );
    addPart(
      rawGroup,
      new THREE.BoxGeometry(0.008, 0.025, 0.01),
      pal.trim,
      [0.032, 0.002, 0],
      [0, 0, 0.3],
      geos,
    );
    // Sculpted Desert Eagle upper slide
    addPart(
      rawGroup,
      createExtrudedShapeGeo(
        [
          [-0.065, 0.042],
          [0.24, 0.042],
          [0.25, 0.072],
          [0.22, 0.088],
          [-0.06, 0.088],
        ],
        0.036,
        0.005,
      ),
      pal.primary,
      [0, 0, 0],
      undefined,
      geos,
    );
    // Serrations along slide sides (merged)
    const serrationParts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 6; i++) {
      const sGeo = new THREE.BoxGeometry(0.005, 0.032, 0.042);
      sGeo.translate(-0.042 + i * 0.011, 0.065, 0);
      serrationParts.push(sGeo);
    }
    const serrations = mergeGeometries(serrationParts, false)!;
    serrationParts.forEach((g) => g.dispose());
    addPart(rawGroup, serrations, pal.secondary, [0, 0, 0], undefined, geos);

    // Fluted heavy barrel + muzzle crown
    addPart(
      rawGroup,
      buildLatheBarrelGeo(0.016, 0.014, 0.095, true),
      pal.secondary,
      [0.21, 0.068, 0],
      undefined,
      geos,
    );
    // Amber crystal rib + micro reflex optic
    addPart(
      rawGroup,
      new THREE.BoxGeometry(0.14, 0.009, 0.018),
      pal.energy,
      [0.1, 0.092, 0],
      undefined,
      geos,
    );
    addPart(
      rawGroup,
      new THREE.BoxGeometry(0.042, 0.016, 0.026),
      pal.secondary,
      [0.02, 0.1, 0],
      undefined,
      geos,
    );
    addPart(
      rawGroup,
      new THREE.BoxGeometry(0.006, 0.024, 0.024),
      pal.lens,
      [0.036, 0.116, 0],
      undefined,
      geos,
    );
    forendRaw = new THREE.Vector3(0.09, 0.01, 0);
    muzzleRaw = new THREE.Vector3(0.305, 0.068, 0);
  } else if (safeId === 'mp5_cyber_ruby') {
    holdStyle = 'compact';
    // Carbon grip
    addPart(
      rawGroup,
      new THREE.BoxGeometry(0.048, 0.125, 0.034),
      pal.carbon,
      [-0.01, -0.048, 0],
      [0, 0, -0.22],
      geos,
    );
    // Sculpted receiver housing
    addPart(
      rawGroup,
      createExtrudedShapeGeo(
        [
          [-0.12, 0.012],
          [0.28, 0.012],
          [0.30, 0.095],
          [-0.11, 0.095],
        ],
        0.046,
        0.006,
      ),
      pal.primary,
      [0, 0, 0],
      undefined,
      geos,
    );
    // Crimson ruby core rails along both sides
    for (const side of [-1, 1]) {
      addPart(
        rawGroup,
        new THREE.BoxGeometry(0.24, 0.014, 0.008),
        pal.energy,
        [0.1, 0.062, side * 0.025],
        undefined,
        geos,
      );
    }
    // Folding PDW skeletal stock
    addPart(
      rawGroup,
      new THREE.BoxGeometry(0.21, 0.016, 0.026),
      pal.secondary,
      [-0.22, 0.068, 0],
      [0, 0, 0.05],
      geos,
    );
    addPart(
      rawGroup,
      new THREE.BoxGeometry(0.026, 0.11, 0.032),
      pal.carbon,
      [-0.32, 0.026, 0],
      undefined,
      geos,
    );
    // Curved double-stack crimson magazine
    addPart(
      rawGroup,
      createExtrudedShapeGeo(
        [
          [0.09, 0.012],
          [0.145, 0.012],
          [0.175, -0.145],
          [0.122, -0.155],
        ],
        0.028,
        0.004,
      ),
      pal.secondary,
      [0, 0, 0],
      undefined,
      geos,
    );
    addPart(
      rawGroup,
      new THREE.BoxGeometry(0.055, 0.016, 0.034),
      pal.trim,
      [0.15, -0.152, 0],
      [0, 0, 0.22],
      geos,
    );
    // Shrouded suppressor + fluted crown barrel
    addPart(
      rawGroup,
      buildLatheBarrelGeo(0.021, 0.019, 0.22, true),
      pal.secondary,
      [0.29, 0.062, 0],
      undefined,
      geos,
    );
    // Vertical stubby foregrip
    addPart(
      rawGroup,
      new THREE.CylinderGeometry(0.014, 0.016, 0.08, 10),
      pal.carbon,
      [0.24, -0.025, 0],
      undefined,
      geos,
    );
    // Top Picatinny + Holo sight
    addPart(rawGroup, buildPicatinnyRailGeometry(0.28, -0.07, 0.104), pal.trim, [0, 0, 0], undefined, geos);
    addPart(
      rawGroup,
      new THREE.BoxGeometry(0.075, 0.036, 0.036),
      pal.secondary,
      [0.06, 0.128, 0],
      undefined,
      geos,
    );
    addPart(
      rawGroup,
      new THREE.BoxGeometry(0.008, 0.026, 0.028),
      pal.lens,
      [0.092, 0.128, 0],
      undefined,
      geos,
    );

    forendRaw = new THREE.Vector3(0.24, 0.0, 0);
    muzzleRaw = new THREE.Vector3(0.515, 0.062, 0);
  } else if (safeId === 'shotgun_inferno_damascus') {
    holdStyle = 'shotgun';
    // Walnut/carbon semi-grip & stock
    addPart(
      rawGroup,
      createExtrudedShapeGeo(
        [
          [-0.02, 0.018],
          [-0.31, -0.055],
          [-0.32, 0.04],
          [-0.02, 0.075],
        ],
        0.042,
        0.006,
      ),
      pal.carbon,
      [0, 0, 0],
      undefined,
      geos,
    );
    addPart(
      rawGroup,
      new THREE.BoxGeometry(0.022, 0.105, 0.046),
      pal.trim,
      [-0.325, -0.008, 0],
      undefined,
      geos,
    );
    // Sculpted Damascus receiver
    addPart(
      rawGroup,
      createExtrudedShapeGeo(
        [
          [-0.03, 0.015],
          [0.24, 0.015],
          [0.25, 0.095],
          [-0.02, 0.095],
        ],
        0.048,
        0.006,
      ),
      pal.primary,
      [0, 0, 0],
      undefined,
      geos,
    );
    // Ember plasma side-saddle shells
    for (let i = 0; i < 4; i++) {
      addPart(
        rawGroup,
        new THREE.CylinderGeometry(0.008, 0.008, 0.046, 10),
        pal.energy,
        [0.05 + i * 0.028, 0.058, 0.028],
        undefined,
        geos,
      );
    }
    // Over-under combat barrel + lower tube magazine
    addPart(
      rawGroup,
      buildLatheBarrelGeo(0.016, 0.015, 0.44, true),
      pal.primary,
      [0.24, 0.076, 0],
      undefined,
      geos,
    );
    addPart(
      rawGroup,
      buildLatheBarrelGeo(0.014, 0.014, 0.39, false),
      pal.trim,
      [0.24, 0.042, 0],
      undefined,
      geos,
    );
    // Checkered ribbed combat forend pump
    addPart(
      rawGroup,
      new THREE.CylinderGeometry(0.028, 0.03, 0.19, 12),
      pal.secondary,
      [0.37, 0.042, 0],
      [0, 0, Math.PI / 2],
      geos,
    );
    // Top rail + glowing Ghost Ring sight
    addPart(rawGroup, buildPicatinnyRailGeometry(0.24, 0.0, 0.104), pal.trim, [0, 0, 0], undefined, geos);
    addPart(
      rawGroup,
      new THREE.TorusGeometry(0.015, 0.004, 8, 16),
      pal.energy,
      [0.03, 0.122, 0],
      [0, Math.PI / 2, 0],
      geos,
    );

    forendRaw = new THREE.Vector3(0.36, 0.03, 0);
    muzzleRaw = new THREE.Vector3(0.685, 0.076, 0);
  } else if (safeId === 'awm_obsidian_crown') {
    holdStyle = 'sniper';
    // Ergonomic precision grip + thumbhole sniper stock with adjustable cheek riser
    addPart(
      rawGroup,
      new THREE.BoxGeometry(0.046, 0.135, 0.038),
      pal.carbon,
      [0, -0.055, 0],
      [0, 0, -0.18],
      geos,
    );
    addPart(
      rawGroup,
      createExtrudedShapeGeo(
        [
          [-0.04, 0.01],
          [-0.36, -0.035],
          [-0.37, 0.075],
          [-0.04, 0.088],
        ],
        0.044,
        0.006,
      ),
      pal.secondary,
      [0, 0, 0],
      undefined,
      geos,
    );
    // Gold crown cheek riser & buttpad
    addPart(
      rawGroup,
      new THREE.BoxGeometry(0.14, 0.024, 0.046),
      pal.trim,
      [-0.22, 0.095, 0],
      undefined,
      geos,
    );
    addPart(
      rawGroup,
      new THREE.BoxGeometry(0.022, 0.12, 0.048),
      pal.carbon,
      [-0.375, 0.02, 0],
      undefined,
      geos,
    );
    // Obsidian heavy bolt-action chassis + long fluted forend shroud
    addPart(
      rawGroup,
      createExtrudedShapeGeo(
        [
          [-0.04, 0.01],
          [0.44, 0.01],
          [0.46, 0.096],
          [-0.04, 0.096],
        ],
        0.05,
        0.006,
      ),
      pal.primary,
      [0, 0, 0],
      undefined,
      geos,
    );
    // Glowing amethyst-crystal core side window & crown spikes
    addPart(
      rawGroup,
      new THREE.BoxGeometry(0.24, 0.022, 0.054),
      pal.energy,
      [0.18, 0.055, 0],
      undefined,
      geos,
    );
    for (let i = 0; i < 4; i++) {
      addPart(
        rawGroup,
        new THREE.ConeGeometry(0.01, 0.028, 4),
        pal.trim,
        [0.1 + i * 0.055, 0.108, 0],
        undefined,
        geos,
      );
    }
    // Box sniper magazine & gold bolt handle
    addPart(
      rawGroup,
      new THREE.BoxGeometry(0.088, 0.095, 0.036),
      pal.carbon,
      [0.11, -0.045, 0],
      [0, 0, 0.08],
      geos,
    );
    addPart(
      rawGroup,
      new THREE.SphereGeometry(0.016, 12, 10),
      pal.trim,
      [0.03, 0.075, 0.048],
      undefined,
      geos,
    );
    // Long free-floating fluted barrel + massive 3-baffle muzzle brake
    addPart(
      rawGroup,
      buildLatheBarrelGeo(0.018, 0.014, 0.46, true),
      pal.primary,
      [0.45, 0.074, 0],
      undefined,
      geos,
    );
    // Folding front bipod legs
    for (const side of [-1, 1]) {
      addPart(
        rawGroup,
        new THREE.CylinderGeometry(0.008, 0.01, 0.19, 8),
        pal.trim,
        [0.42, -0.065, side * 0.048],
        [side * 0.25, 0, 0.18],
        geos,
      );
    }
    // Precision 8x Sniper Scope with sapphire front & rear crystal lenses
    addPart(rawGroup, buildPicatinnyRailGeometry(0.32, 0.02, 0.104), pal.trim, [0, 0, 0], undefined, geos);
    for (const rx of [0.06, 0.2]) {
      addPart(
        rawGroup,
        new THREE.CylinderGeometry(0.021, 0.021, 0.035, 10),
        pal.trim,
        [rx, 0.12, 0],
        undefined,
        geos,
      );
    }
    addPart(
      rawGroup,
      buildLatheBarrelGeo(0.022, 0.03, 0.28, false),
      pal.secondary,
      [0.0, 0.145, 0],
      undefined,
      geos,
    );
    addPart(
      rawGroup,
      new THREE.CylinderGeometry(0.027, 0.027, 0.008, 16),
      pal.lens,
      [0.278, 0.145, 0],
      [0, 0, Math.PI / 2],
      geos,
    );
    addPart(
      rawGroup,
      new THREE.CylinderGeometry(0.018, 0.018, 0.008, 16),
      pal.lens,
      [0.002, 0.145, 0],
      [0, 0, Math.PI / 2],
      geos,
    );

    forendRaw = new THREE.Vector3(0.38, 0.025, 0);
    muzzleRaw = new THREE.Vector3(0.915, 0.074, 0);
  } else if (safeId === 'scar_titanium_royal') {
    holdStyle = 'rifle';
    addPart(
      rawGroup,
      new THREE.BoxGeometry(0.048, 0.135, 0.036),
      pal.carbon,
      [0, -0.052, 0],
      [0, 0, -0.2],
      geos,
    );
    // Adjustable SCAR boot stock
    addPart(
      rawGroup,
      createExtrudedShapeGeo(
        [
          [-0.06, 0.015],
          [-0.31, -0.025],
          [-0.32, 0.088],
          [-0.06, 0.095],
        ],
        0.042,
        0.005,
      ),
      pal.secondary,
      [0, 0, 0],
      undefined,
      geos,
    );
    // Monolithic Royal Titanium upper receiver + handguard
    addPart(
      rawGroup,
      createExtrudedShapeGeo(
        [
          [-0.06, 0.018],
          [0.41, 0.018],
          [0.43, 0.105],
          [-0.05, 0.105],
        ],
        0.048,
        0.006,
      ),
      pal.primary,
      [0, 0, 0],
      undefined,
      geos,
    );
    // Cobalt-sapphire energy conduit strips along handguard
    for (const side of [-1, 1]) {
      addPart(
        rawGroup,
        new THREE.BoxGeometry(0.28, 0.016, 0.009),
        pal.energy,
        [0.24, 0.068, side * 0.026],
        undefined,
        geos,
      );
    }
    // Angled tactical magazine + vertical grip
    addPart(
      rawGroup,
      new THREE.BoxGeometry(0.065, 0.15, 0.032),
      pal.carbon,
      [0.125, -0.062, 0],
      [0, 0, 0.16],
      geos,
    );
    addPart(
      rawGroup,
      new THREE.CylinderGeometry(0.014, 0.017, 0.09, 10),
      pal.secondary,
      [0.31, -0.026, 0],
      undefined,
      geos,
    );
    // Fluted titanium barrel + muzzle compensator
    addPart(
      rawGroup,
      buildLatheBarrelGeo(0.016, 0.014, 0.25, true),
      pal.secondary,
      [0.42, 0.072, 0],
      undefined,
      geos,
    );
    // Top Picatinny + 4x Royal ACOG Optic
    addPart(rawGroup, buildPicatinnyRailGeometry(0.42, -0.03, 0.114), pal.trim, [0, 0, 0], undefined, geos);
    addPart(
      rawGroup,
      buildLatheBarrelGeo(0.02, 0.024, 0.16, false),
      pal.secondary,
      [0.05, 0.145, 0],
      undefined,
      geos,
    );
    addPart(
      rawGroup,
      new THREE.CylinderGeometry(0.022, 0.022, 0.008, 14),
      pal.lens,
      [0.208, 0.145, 0],
      [0, 0, Math.PI / 2],
      geos,
    );

    forendRaw = new THREE.Vector3(0.31, 0.0, 0);
    muzzleRaw = new THREE.Vector3(0.675, 0.072, 0);
  } else {
    // ak_dragon_gold — Imperial Dragon Gold AK-47 Flagship
    holdStyle = 'rifle';
    addPart(
      rawGroup,
      new THREE.BoxGeometry(0.048, 0.138, 0.036),
      pal.carbon,
      [0, -0.052, 0],
      [0, 0, -0.22],
      geos,
    );
    // Skeletonized carbon & 24K gold dragon stock
    addPart(
      rawGroup,
      createExtrudedShapeGeo(
        [
          [-0.04, 0.016],
          [-0.3, -0.042],
          [-0.31, 0.068],
          [-0.04, 0.088],
        ],
        0.04,
        0.005,
      ),
      pal.carbon,
      [0, 0, 0],
      undefined,
      geos,
    );
    addPart(
      rawGroup,
      new THREE.BoxGeometry(0.22, 0.018, 0.046),
      pal.trim,
      [-0.17, 0.078, 0],
      undefined,
      geos,
    );
    // Sculpted Damascus receiver + gold dragon crest wings
    addPart(
      rawGroup,
      createExtrudedShapeGeo(
        [
          [-0.04, 0.016],
          [0.37, 0.016],
          [0.39, 0.098],
          [-0.03, 0.098],
        ],
        0.048,
        0.006,
      ),
      pal.primary,
      [0, 0, 0],
      undefined,
      geos,
    );
    // Swept 24K Gold Dragon Spine Fins + Ember Crystal Heart
    for (let i = 0; i < 4; i++) {
      addPart(
        rawGroup,
        createExtrudedShapeGeo(
          [
            [0.02 + i * 0.06, 0.095],
            [0.06 + i * 0.06, 0.095],
            [0.01 + i * 0.06, 0.132],
          ],
          0.018,
          0.003,
        ),
        pal.trim,
        [0, 0, 0],
        undefined,
        geos,
      );
    }
    for (const side of [-1, 1]) {
      addPart(
        rawGroup,
        new THREE.OctahedronGeometry(0.02, 0),
        pal.energy,
        [0.18, 0.06, side * 0.028],
        [0, 0, 0.4],
        geos,
      );
      addPart(
        rawGroup,
        new THREE.BoxGeometry(0.24, 0.014, 0.008),
        pal.trim,
        [0.21, 0.088, side * 0.026],
        undefined,
        geos,
      );
    }
    // Iconic AK curved gold-ribbed magazine
    addPart(
      rawGroup,
      createExtrudedShapeGeo(
        [
          [0.1, 0.016],
          [0.158, 0.016],
          [0.205, -0.155],
          [0.145, -0.168],
        ],
        0.032,
        0.005,
      ),
      pal.primary,
      [0, 0, 0],
      undefined,
      geos,
    );
    addPart(
      rawGroup,
      new THREE.BoxGeometry(0.062, 0.018, 0.038),
      pal.trim,
      [0.175, -0.162, 0],
      [0, 0, 0.28],
      geos,
    );
    // Gold fluted gas tube + barrel + dragon twin muzzle compensator
    addPart(
      rawGroup,
      buildLatheBarrelGeo(0.016, 0.013, 0.28, true),
      pal.trim,
      [0.38, 0.068, 0],
      undefined,
      geos,
    );
    addPart(
      rawGroup,
      new THREE.CylinderGeometry(0.01, 0.01, 0.19, 10),
      pal.secondary,
      [0.44, 0.095, 0],
      [0, 0, Math.PI / 2],
      geos,
    );
    // Holo crest optic
    addPart(rawGroup, buildPicatinnyRailGeometry(0.22, 0.15, 0.104), pal.trim, [0, 0, 0], undefined, geos);
    addPart(
      rawGroup,
      new THREE.BoxGeometry(0.068, 0.034, 0.034),
      pal.secondary,
      [0.25, 0.128, 0],
      undefined,
      geos,
    );
    addPart(
      rawGroup,
      new THREE.BoxGeometry(0.008, 0.025, 0.026),
      pal.lens,
      [0.28, 0.128, 0],
      undefined,
      geos,
    );

    forendRaw = new THREE.Vector3(0.32, 0.02, 0);
    muzzleRaw = new THREE.Vector3(0.665, 0.068, 0);
  }

  rawGroup.updateMatrixWorld(true);
  const rawBox = new THREE.Box3().setFromObject(rawGroup);
  const rawSize = rawBox.getSize(new THREE.Vector3());
  const maxSpan = Math.max(rawSize.x, rawSize.y, rawSize.z, 0.001);
  const s = targetLengthMeters / maxSpan;

  rawGroup.scale.setScalar(s);
  rawGroup.position.set(-gripRaw.x * s, -gripRaw.y * s, -gripRaw.z * s);

  const root = new THREE.Group();
  root.add(rawGroup);
  root.updateMatrixWorld(true);

  const muzzleLocal = muzzleRaw.clone().sub(gripRaw).multiplyScalar(s);
  const forendLocal = forendRaw.clone().sub(gripRaw).multiplyScalar(s);
  const finalBox = new THREE.Box3().setFromObject(root);
  const normalizedSize = finalBox.getSize(new THREE.Vector3());

  return {
    root,
    muzzleLocal,
    forendLocal,
    holdStyle,
    materials: mats,
    extraGeometries: geos,
    normalizedSize,
  };
}
