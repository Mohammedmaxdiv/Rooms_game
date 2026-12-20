import { GlooWallSkinId } from '../types/lobby';

export interface WeaponDef {
  id: 'assault_rifle' | 'tactical_smg';
  nameAr: string;
  nameEn: string;
  modelUrl: string | null; // null => composite procedural secondary mesh used honestly
  magSize: number;
  reserveAmmo: number;
  fireRateSec: number;
  damage: number;
  reloadSec: number;
  range: number;
  spreadRad: number;
  adsSpreadRad: number;
  /** Uncalibrated real-world ballistics stay explicitly null */
  muzzleVelocityMps: number | null;
}

export const WEAPON_CATALOG: WeaponDef[] = [
  {
    id: 'assault_rifle',
    nameAr: 'بندقية اقتحام تكتيكية',
    nameEn: 'Tactical Assault Rifle',
    modelUrl: '/models/weapons/ar_tactical.glb',
    magSize: 30,
    reserveAmmo: 120,
    fireRateSec: 0.12,
    damage: 24,
    reloadSec: 1.45,
    range: 95,
    spreadRad: 0.022,
    adsSpreadRad: 0.005,
    muzzleVelocityMps: null,
  },
  {
    id: 'tactical_smg',
    nameAr: 'رشاش قريب المدى',
    nameEn: 'Close-Quarters SMG',
    modelUrl: '/models/weapons/smg_rapid.glb',
    magSize: 35,
    reserveAmmo: 140,
    fireRateSec: 0.085,
    damage: 16,
    reloadSec: 1.15,
    range: 55,
    spreadRad: 0.036,
    adsSpreadRad: 0.014,
    muzzleVelocityMps: null,
  },
];

export interface GlooSkinDef {
  id: GlooWallSkinId;
  nameAr: string;
  nameEn: string;
  primaryHex: string;
  trimHex: string;
  emissiveHex: string;
}

/** Strict Black / Gold / White Gloo Wall skin customization (fixed shield geometry) */
export const GLOO_WALL_SKINS: GlooSkinDef[] = [
  {
    id: 'gloo_obsidian',
    nameAr: 'درع أوبسيديان',
    nameEn: 'Obsidian Shield',
    primaryHex: '#18181d',
    trimHex: '#d4af37',
    emissiveHex: '#8c6d1f',
  },
  {
    id: 'gloo_gold',
    nameAr: 'درع الذهب الملكي',
    nameEn: 'Royal Gold Shield',
    primaryHex: '#b89122',
    trimHex: '#f2cf66',
    emissiveHex: '#d4af37',
  },
  {
    id: 'gloo_ivory',
    nameAr: 'درع العاج الأبيض',
    nameEn: 'Ivory Tactical Shield',
    primaryHex: '#e8e8e8',
    trimHex: '#d4af37',
    emissiveHex: '#ffffff',
  },
];

export const GLOO_WALL_MAX_HP = 180;
export const GLOO_WALL_WIDTH = 3.4;
export const GLOO_WALL_HEIGHT = 2.25;
export const GLOO_WALL_DEPTH = 0.42;
