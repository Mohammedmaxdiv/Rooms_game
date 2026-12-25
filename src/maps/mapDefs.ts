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
  blocksBullets?: boolean;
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
    subtitleAr: 'ساحة بيضاء مفتوحة مضاعفة المساحة (129×46م) بدون سقف مع غرفتين عاليتين (4.4م)',
    subtitleEn: 'Open-sky 129m×46m doubled white arena with two high (4.4m) roofless opposing bases',
    arenaHalfSize: 66,
    arenaHalfX: 64.5,
    arenaHalfZ: 23.0,
    skyTopHex: '#4b89c8',
    skyHorizonHex: '#cbe2f7',
    fogHex: '#dbe9f6',
    fogDensity: 0.0014,
    alphaSpawns: [
      { x: -58.0, y: 4.4, z: -3.8 },
      { x: -58.0, y: 4.4, z: 3.8 },
      { x: -60.5, y: 4.4, z: -6.0 },
      { x: -60.5, y: 4.4, z: 6.0 },
    ],
    bravoSpawns: [
      { x: 58.0, y: 4.4, z: 3.8 },
      { x: 58.0, y: 4.4, z: -3.8 },
      { x: 60.5, y: 4.4, z: 6.0 },
      { x: 60.5, y: 4.4, z: -6.0 },
    ],
    lootSpawns: [
      { x: -53.5, y: 4.4, z: -8.2 },
      { x: -53.5, y: 4.4, z: 8.2 },
      { x: 53.5, y: 4.4, z: -8.2 },
      { x: 53.5, y: 4.4, z: 8.2 },
      { x: -24, y: 0, z: -16.5 },
      { x: 24, y: 0, z: 16.5 },
      { x: -24, y: 0, z: 16.5 },
      { x: 24, y: 0, z: -16.5 },
      { x: 0, y: 0, z: -18.5 },
      { x: 0, y: 0, z: 18.5 },
    ],
  },
  small_island: {
    id: 'small_island',
    nameAr: 'الجزيرة الصغيرة',
    nameEn: 'SMALL ISLAND',
    subtitleAr: 'جزيرة بحاويات ومنازل ومسارات مرتفعة ومنخفضة',
    subtitleEn: 'Coastal island with containers, houses, elevated routes',
    arenaHalfSize: 30,
    skyTopHex: '#1f5a8a',
    skyHorizonHex: '#bddaf0',
    fogHex: '#a7cce3',
    fogDensity: 0.01,
    alphaSpawns: [
      { x: -20, y: 0, z: -5 },
      { x: -20, y: 0, z: 5 },
      { x: -16, y: 0, z: -11 },
      { x: -16, y: 0, z: 11 },
    ],
    bravoSpawns: [
      { x: 20, y: 0, z: 5 },
      { x: 20, y: 0, z: -5 },
      { x: 16, y: 0, z: 11 },
      { x: 16, y: 0, z: -11 },
    ],
    lootSpawns: [
      { x: -4.8, y: 0, z: 0 },
      { x: 4.8, y: 0, z: 0 },
      { x: -6, y: 0, z: -9 },
      { x: 6, y: 0, z: 9 },
      { x: 0, y: 3.0, z: -12 },
      { x: 0, y: 3.0, z: 12 },
      { x: -11, y: 0, z: -2 },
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
