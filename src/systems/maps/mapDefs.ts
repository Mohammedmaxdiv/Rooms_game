import mapsJson from '../../data/maps/mapsData.json';
import { MapId } from '../../shared/types/lobby';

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
  disabled?: boolean;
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

export interface InteractiveDoorDef {
  id: string;
  x: number;
  y: number;
  z: number;
  kind: 'hinged' | 'sliding_double';
  crossAxis: 'x' | 'z';
  width: number;
  isOpen: boolean;
  openProgress01: number;
  collider: AabbCollider;
  /** Animated Object3D (hinge pivot for hinged doors; or main sliding panel) */
  pivot: unknown;
  /** Optional second door wing for warehouse double-bay sliding doors */
  secondaryPanel?: unknown;
  closedOffsetA?: number;
  openOffsetA?: number;
  slideAxis?: 'x' | 'z';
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

/** Loaded from src/data/maps/mapsData.json (edit spawns, lighting, bounds in data, not code). */
export const MAP_DEFS: Record<MapId, MapDefinition> = mapsJson.maps as Record<MapId, MapDefinition>;

export const MAP_LIST: MapDefinition[] = [
  MAP_DEFS.white_room,
  MAP_DEFS.abandoned_mansion,
  MAP_DEFS.clock_tower,
  MAP_DEFS.cs_mill,
  MAP_DEFS.battle_island,
  MAP_DEFS.small_island,
  MAP_DEFS.tower_room,
  MAP_DEFS.jungle_ruins,
];
