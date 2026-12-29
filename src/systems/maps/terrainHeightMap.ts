import { MapId } from '../../shared/types/lobby';

export type TerrainZoneKind = 'city' | 'hills' | 'mountain' | 'coast' | 'water';
export type TerrainSurfaceKind = 'asphalt' | 'dirt' | 'grass' | 'rock' | 'sand';

export interface TerrainSlopeInfo {
  height: number;
  nx: number;
  ny: number;
  nz: number;
  gradX: number;
  gradZ: number;
  slopeDeg: number;
  zone: TerrainZoneKind;
  surface: TerrainSurfaceKind;
}

export interface FootprintTerrainStats {
  minH: number;
  maxH: number;
  centerH: number;
  avgSlopeDeg: number;
  maxSlopeDeg: number;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-5, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function gaussHill(x: number, z: number, cx: number, cz: number, amp: number, sx: number, sz: number): number {
  const dx = (x - cx) / sx;
  const dz = (z - cz) / sz;
  return amp * Math.exp(-0.5 * (dx * dx + dz * dz));
}

function ridgeHill(
  x: number,
  z: number,
  cx: number,
  cz: number,
  amp: number,
  sx: number,
  sz: number,
  plateauTop = 0,
): number {
  const raw = gaussHill(x, z, cx, cz, amp, sx, sz);
  if (plateauTop > 0 && raw > plateauTop) {
    return plateauTop + (raw - plateauTop) * 0.22;
  }
  return raw;
}

/**
 * Analytical deterministic 350×350m Battle Royale HeightMap (`battle_island`).
 * Coordinates span x,z in [-175, +175] (with coastal water border beyond ±172).
 * Engineered zones:
 * - Center Flat City Plateau (y = 2.0m, 0°–4° slope) + East Port Container Pad
 * - East & West Gentle Rolling Hills (5°–15° slope)
 * - North-West Medium Mountain Ridge (15°–30° slope) & North-East Steep Ridge (30°–45° slope)
 * - South Coastal Beach & Shoreline sloping down to sea level (-0.45m)
 */
export function getBattleIslandHeight(x: number, z: number): number {
  let h = 2.0;

  const wave =
    Math.sin(x * 0.028) * Math.cos(z * 0.026) * 0.62 +
    Math.sin((x + z) * 0.048) * 0.2;

  // 1. Flat City Basin Mask (x in [-56, 56], z in [-40, 56]) + East Industrial Port Pad (x in [68, 134], z in [-34, 34])
  const cityMaskX = 1 - smoothstep(48, 66, Math.abs(x));
  const cityMaskZ =
    z >= 0 ? 1 - smoothstep(46, 66, z) : 1 - smoothstep(34, 54, -z);
  const portMaskX = (1 - smoothstep(24, 38, Math.abs(x - 100))) * smoothstep(62, 74, x);
  const portMaskZ = 1 - smoothstep(24, 38, Math.abs(z));
  const flatCityFactor = Math.max(cityMaskX * cityMaskZ, portMaskX * portMaskZ);

  // 2. Gentle Hills Zone (5°–15°): West Hill, South-East Bluff, North-East Shoulder
  const hWestHill = gaussHill(x, z, -112, 6, 8.2, 26, 30);
  const hWestKnoll = gaussHill(x, z, -100, -48, 6.6, 24, 24);
  const hEastHill = gaussHill(x, z, 122, 64, 8.6, 26, 28);
  const hEastKnoll = gaussHill(x, z, 82, 78, 5.6, 24, 22);

  // 3. Medium Mountain Ridge (15°–30°): North-West & Central-North foothills
  const hMedMountain = ridgeHill(x, z, -78, -114, 17.2, 25, 23, 14.2);
  const hMidMountain = ridgeHill(x, z, 6, -120, 15.8, 26, 22, 13.0);

  // 4. Steep Mountain Peak (30°–45°): North-East rocky mountain
  const hSteepMountain = ridgeHill(x, z, 96, -112, 23.5, 20.0, 20.0, 18.6);
  const hNorthShoulder = ridgeHill(x, z, 132, -74, 13.8, 21, 22, 10.8);

  const hillsAndMountains =
    wave + hWestHill + hWestKnoll + hEastHill + hEastKnoll + hMedMountain + hMidMountain + hSteepMountain + hNorthShoulder;

  h += hillsAndMountains * (1 - flatCityFactor);

  // 5. Coastal Lowlands & Ocean Drop-off
  const southBeachT = smoothstep(92, 160, z);
  h = h * (1 - southBeachT) + -0.45 * southBeachT;

  const rimDist = Math.max(Math.abs(x), Math.abs(z));
  const outerDropT = smoothstep(156, 180, rimDist);
  h = h * (1 - outerDropT) + -0.55 * outerDropT;

  if (z > 98 && z < 156 && outerDropT < 0.7) {
    h += Math.sin(x * 0.055) * 0.25 * (1 - southBeachT * 0.7);
  }

  return h;
}

export function getTerrainHeight(mapId: MapId, x: number, z: number): number {
  if (mapId === 'battle_island') {
    return getBattleIslandHeight(x, z);
  }
  return 0;
}

const _defaultSlopeOut: TerrainSlopeInfo = {
  height: 0,
  nx: 0,
  ny: 1,
  nz: 0,
  gradX: 0,
  gradZ: 0,
  slopeDeg: 0,
  zone: 'city',
  surface: 'dirt',
};

export function classifyBattleIslandTerrain(
  x: number,
  z: number,
  height: number,
  slopeDeg: number,
): { zone: TerrainZoneKind; surface: TerrainSurfaceKind } {
  if (height <= -0.08) {
    return { zone: 'water', surface: 'sand' };
  }
  const nearBeach = height < 1.35 || z > 98 || Math.max(Math.abs(x), Math.abs(z)) > 152;
  if (nearBeach && height < 2.2) {
    return { zone: 'coast', surface: 'sand' };
  }
  if ((Math.abs(x) <= 58 && z >= -42 && z <= 58) || (x >= 68 && x <= 132 && Math.abs(z) <= 32)) {
    const onRoad = Math.abs(x) < 5.6 || Math.abs(z - 6) < 5.6 || (x >= 68 && x <= 132 && Math.abs(z) <= 28);
    return { zone: 'city', surface: onRoad ? 'asphalt' : 'dirt' };
  }
  if (z < -56 || height > 10.2 || slopeDeg >= 16) {
    return {
      zone: 'mountain',
      surface: slopeDeg >= 24 || height > 14.5 ? 'rock' : slopeDeg >= 15 ? 'dirt' : 'grass',
    };
  }
  return {
    zone: 'hills',
    surface: slopeDeg >= 13 ? 'dirt' : 'grass',
  };
}

export function getTerrainSlopeInfo(
  mapId: MapId,
  x: number,
  z: number,
  out: TerrainSlopeInfo = _defaultSlopeOut,
): TerrainSlopeInfo {
  if (mapId !== 'battle_island') {
    out.height = 0;
    out.nx = 0;
    out.ny = 1;
    out.nz = 0;
    out.gradX = 0;
    out.gradZ = 0;
    out.slopeDeg = 0;
    out.zone = 'city';
    out.surface = 'dirt';
    return out;
  }

  const eps = 0.45;
  const hc = getBattleIslandHeight(x, z);
  const hx0 = getBattleIslandHeight(x - eps, z);
  const hx1 = getBattleIslandHeight(x + eps, z);
  const hz0 = getBattleIslandHeight(x, z - eps);
  const hz1 = getBattleIslandHeight(x, z + eps);

  const gradX = (hx1 - hx0) / (2 * eps);
  const gradZ = (hz1 - hz0) / (2 * eps);
  const slopeMag = Math.hypot(gradX, gradZ);
  const slopeDeg = (Math.atan(slopeMag) * 180) / Math.PI;

  const invLen = 1 / Math.hypot(-gradX, 1, -gradZ);
  out.height = hc;
  out.nx = -gradX * invLen;
  out.ny = 1 * invLen;
  out.nz = -gradZ * invLen;
  out.gradX = gradX;
  out.gradZ = gradZ;
  out.slopeDeg = slopeDeg;

  const classified = classifyBattleIslandTerrain(x, z, hc, slopeDeg);
  out.zone = classified.zone;
  out.surface = classified.surface;
  return out;
}

export function getBuildingFootprintTerrainStats(
  mapId: MapId,
  cx: number,
  cz: number,
  halfW: number,
  halfD: number,
): FootprintTerrainStats {
  const samplePts: [number, number][] = [
    [cx, cz],
    [cx - halfW, cz - halfD],
    [cx + halfW, cz - halfD],
    [cx - halfW, cz + halfD],
    [cx + halfW, cz + halfD],
    [cx, cz - halfD],
    [cx, cz + halfD],
    [cx - halfW, cz],
    [cx + halfW, cz],
  ];
  let minH = Infinity;
  let maxH = -Infinity;
  let slopeSum = 0;
  let maxSlopeDeg = 0;
  const tmp: TerrainSlopeInfo = { ..._defaultSlopeOut };
  for (const [sx, sz] of samplePts) {
    getTerrainSlopeInfo(mapId, sx, sz, tmp);
    if (tmp.height < minH) minH = tmp.height;
    if (tmp.height > maxH) maxH = tmp.height;
    slopeSum += tmp.slopeDeg;
    if (tmp.slopeDeg > maxSlopeDeg) maxSlopeDeg = tmp.slopeDeg;
  }
  const centerH = getTerrainHeight(mapId, cx, cz);
  return {
    minH,
    maxH,
    centerH,
    avgSlopeDeg: slopeSum / samplePts.length,
    maxSlopeDeg,
  };
}
