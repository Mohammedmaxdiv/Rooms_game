import { MapId } from '../types/lobby';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface AabbCollider {
  id: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  isWalkableTop?: boolean;
  stepClimbable?: boolean;
  blocksBullets?: boolean;
}

export interface WindowOpening {
  id: string;
  /** World center X and Z of the wall opening */
  x: number;
  z: number;
  /** Wall plane normal axis: 'z' means wall runs along X (you cross along Z); 'x' means wall runs along Z (you cross along X) */
  crossAxis: 'x' | 'z';
  width: number;
  wallHalfThickness: number;
  /** Floor Y on the lower/ground side of this window (both sides share floorY on houses) */
  floorY: number;
  sillY: number;
  topY: number;
}

export interface MapDefinition {
  id: MapId;
  nameAr: string;
  nameEn: string;
  subtitleAr: string;
  subtitleEn: string;
  arenaHalfSize: number;
  arenaHalfX?: number;
  arenaHalfZ?: number;
  skyTopHex: string;
  skyHorizonHex: string;
  fogHex: string;
  fogDensity: number;
  alphaSpawns: Vec3[];
  bravoSpawns: Vec3[];
  lootSpawns: Vec3[];
}

export const MAP_DEFS: Record<MapId, MapDefinition> = {
  white_room: {
    id: 'white_room',
    nameAr: 'الغرفة البيضاء',
    nameEn: 'WHITE ROOM',
    subtitleAr: 'أرض مفتوحة بالكامل (129×46م) بدون عوائق داخلية وبسماء مفتوحة',
    subtitleEn: 'Completely open 129m×46m white ground arena with zero interior obstacles',
    arenaHalfSize: 66,
    arenaHalfX: 64.5,
    arenaHalfZ: 23.0,
    skyTopHex: '#4b89c8',
    skyHorizonHex: '#cbe2f7',
    fogHex: '#dbe9f6',
    fogDensity: 0.0012,
    alphaSpawns: [
      { x: -54.0, y: 0, z: -4.0 },
      { x: -54.0, y: 0, z: 4.0 },
      { x: -57.5, y: 0, z: -8.0 },
      { x: -57.5, y: 0, z: 8.0 },
    ],
    bravoSpawns: [
      { x: 54.0, y: 0, z: 4.0 },
      { x: 54.0, y: 0, z: -4.0 },
      { x: 57.5, y: 0, z: 8.0 },
      { x: 57.5, y: 0, z: -8.0 },
    ],
    lootSpawns: [
      { x: -42.0, y: 0, z: -12.0 },
      { x: -42.0, y: 0, z: 12.0 },
      { x: 42.0, y: 0, z: -12.0 },
      { x: 42.0, y: 0, z: 12.0 },
      { x: -16.0, y: 0, z: -14.0 },
      { x: 16.0, y: 0, z: 14.0 },
      { x: -16.0, y: 0, z: 14.0 },
      { x: 16.0, y: 0, z: -14.0 },
      { x: 0, y: 0, z: -6.5 },
      { x: 0, y: 0, z: 6.5 },
    ],
  },
  small_island: {
    id: 'small_island',
    nameAr: 'الجزيرة الصغيرة',
    nameEn: 'SMALL ISLAND',
    subtitleAr: 'جزيرة ساحلية موسعة 3× مع منازل بطابقين وسلالم ونوافذ واسعة ولوت أرضي',
    subtitleEn: '3× expanded island with 2-story enterable houses, walkable stairs, wide windows & floor loot',
    arenaHalfSize: 90,
    skyTopHex: '#1f5a8a',
    skyHorizonHex: '#bddaf0',
    fogHex: '#a7cce3',
    fogDensity: 0.0028,
    alphaSpawns: [
      { x: -64, y: 0, z: -8 },
      { x: -64, y: 0, z: 8 },
      { x: -58, y: 0, z: -18 },
      { x: -58, y: 0, z: 18 },
    ],
    bravoSpawns: [
      { x: 64, y: 0, z: 8 },
      { x: 64, y: 0, z: -8 },
      { x: 58, y: 0, z: 18 },
      { x: 58, y: 0, z: -18 },
    ],
    lootSpawns: [
      // Inside West 2-Story House (1st & 2nd floor)
      { x: -24, y: 0.25, z: -20 },
      { x: -22, y: 3.35, z: -17 },
      // Inside East 2-Story House (1st & 2nd floor)
      { x: 24, y: 0.25, z: 20 },
      { x: 22, y: 3.35, z: 17 },
      // Inside North-Central 2-Story House (1st & 2nd floor)
      { x: 0, y: 0.25, z: -38 },
      { x: 2, y: 3.35, z: -35 },
      // Inside South 1-Story House
      { x: 0, y: 0.25, z: 36 },
      // Coastal containers & outdoor compounds (clear of container colliders)
      { x: -15.0, y: 0, z: 4 },
      { x: 15.0, y: 0, z: -4 },
      { x: -42, y: 0, z: 24 },
      { x: 42, y: 0, z: -24 },
      { x: 0, y: 0, z: 3.0 },
    ],
  },
  tower_room: {
    id: 'tower_room',
    nameAr: 'غرفة الأبراج',
    nameEn: 'TOWER ROOM',
    subtitleAr: 'أبراج ومنصات وجسور متعددة المستويات',
    subtitleEn: 'Towers, platforms, bridges, and multi-level sightlines',
    arenaHalfSize: 30,
    skyTopHex: '#1a2030',
    skyHorizonHex: '#4f586b',
    fogHex: '#3f4756',
    fogDensity: 0.012,
    alphaSpawns: [
      { x: -20, y: 0, z: -6 },
      { x: -20, y: 0, z: 6 },
      { x: -14, y: 0, z: -13 },
      { x: -14, y: 0, z: 13 },
    ],
    bravoSpawns: [
      { x: 20, y: 0, z: 6 },
      { x: 20, y: 0, z: -6 },
      { x: 14, y: 0, z: 13 },
      { x: 14, y: 0, z: -13 },
    ],
    lootSpawns: [
      { x: 0, y: 0, z: 6.5 },
      { x: 0, y: 3.6, z: 0 },
      { x: -12, y: 3.6, z: 0 },
      { x: 12, y: 3.6, z: 0 },
      { x: 0, y: 0, z: -14 },
      { x: 0, y: 0, z: 14 },
    ],
  },
  jungle_ruins: {
    id: 'jungle_ruins',
    nameAr: 'أطلال الغابة',
    nameEn: 'JUNGLE RUINS',
    subtitleAr: 'أطلال حجرية وأشجار وصخور وتغطية طبيعية',
    subtitleEn: 'Forest ruins, pillars, boulders, and natural lanes',
    arenaHalfSize: 31,
    skyTopHex: '#2f5d50',
    skyHorizonHex: '#b4c9b2',
    fogHex: '#8ea88f',
    fogDensity: 0.014,
    alphaSpawns: [
      { x: -21, y: 0, z: -5 },
      { x: -21, y: 0, z: 5 },
      { x: -17, y: 0, z: -12 },
      { x: -17, y: 0, z: 12 },
    ],
    bravoSpawns: [
      { x: 21, y: 0, z: 5 },
      { x: 21, y: 0, z: -5 },
      { x: 17, y: 0, z: 12 },
      { x: 17, y: 0, z: -12 },
    ],
    lootSpawns: [
      { x: 0, y: 0, z: 0 },
      { x: -7, y: 0, z: -7 },
      { x: 7, y: 0, z: 7 },
      { x: -7, y: 0, z: 7 },
      { x: 7, y: 0, z: -7 },
      { x: 0, y: 0, z: -15 },
      { x: 0, y: 0, z: 15 },
    ],
  },
};

export const MAP_LIST: MapDefinition[] = [
  MAP_DEFS.white_room,
  MAP_DEFS.small_island,
  MAP_DEFS.tower_room,
  MAP_DEFS.jungle_ruins,
];
