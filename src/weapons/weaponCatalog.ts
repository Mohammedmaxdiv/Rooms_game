import { GlooWallSkinId } from '../types/lobby';

export interface WeaponDef {
  id:
    | 'assault_rifle'
    | 'ar_heavy'
    | 'tactical_smg'
    | 'uzi_gold'
    | 'shotgun'
    | 'sniper'
    | 'pistol';
  nameAr: string;
  nameEn: string;
  modelUrl: string | null;
  magSize: number;
  reserveAmmo: number;
  fireRateSec: number;
  damage: number;
  headshotDamage: number;
  reloadSec: number;
  range: number;
  spreadRad: number;
  adsSpreadRad: number;
  scopeFov: number;
  /** Uncalibrated real-world ballistics stay explicitly null */
  muzzleVelocityMps: number | null;
}

export const WEAPON_CATALOG: WeaponDef[] = [
  {
    id: 'assault_rifle',
    nameAr: 'بندقية AK تكتيكية',
    nameEn: 'AK Assault Rifle',
    modelUrl: '/models/weapons/ar_tactical.glb',
    magSize: 30,
    reserveAmmo: 120,
    fireRateSec: 0.12,
    damage: 28,
    headshotDamage: 58,
    reloadSec: 1.4,
    range: 165,
    spreadRad: 0.02,
    adsSpreadRad: 0.004,
    scopeFov: 30,
    muzzleVelocityMps: null,
  },
  {
    id: 'ar_heavy',
    nameAr: 'بندقية هجومية ثقيلة',
    nameEn: 'Heavy Assault Rifle',
    modelUrl: '/models/weapons/ar_heavy.glb',
    magSize: 25,
    reserveAmmo: 100,
    fireRateSec: 0.15,
    damage: 34,
    headshotDamage: 68,
    reloadSec: 1.65,
    range: 185,
    spreadRad: 0.022,
    adsSpreadRad: 0.0035,
    scopeFov: 28,
    muzzleVelocityMps: null,
  },
  {
    id: 'tactical_smg',
    nameAr: 'رشاش SMG سريع',
    nameEn: 'Close-Quarters SMG',
    modelUrl: '/models/weapons/smg_rapid.glb',
    magSize: 35,
    reserveAmmo: 140,
    fireRateSec: 0.085,
    damage: 18,
    headshotDamage: 36,
    reloadSec: 1.15,
    range: 125,
    spreadRad: 0.032,
    adsSpreadRad: 0.012,
    scopeFov: 40,
    muzzleVelocityMps: null,
  },
  {
    id: 'uzi_gold',
    nameAr: 'أوزي ذهبي',
    nameEn: 'Gold UZI',
    modelUrl: '/models/weapons/uzi_gold.glb',
    magSize: 40,
    reserveAmmo: 160,
    fireRateSec: 0.07,
    damage: 15,
    headshotDamage: 30,
    reloadSec: 1.05,
    range: 110,
    spreadRad: 0.036,
    adsSpreadRad: 0.016,
    scopeFov: 42,
    muzzleVelocityMps: null,
  },
  {
    id: 'shotgun',
    nameAr: 'شوتغن قتالي',
    nameEn: 'Combat Shotgun',
    modelUrl: '/models/weapons/shotgun_pump.glb',
    magSize: 6,
    reserveAmmo: 30,
    fireRateSec: 0.62,
    damage: 62,
    headshotDamage: 105,
    reloadSec: 1.8,
    range: 62,
    spreadRad: 0.052,
    adsSpreadRad: 0.032,
    scopeFov: 46,
    muzzleVelocityMps: null,
  },
  {
    id: 'sniper',
    nameAr: 'قناصة نخبوية',
    nameEn: 'Elite Sniper',
    modelUrl: '/models/weapons/sniper_elite.glb',
    magSize: 5,
    reserveAmmo: 25,
    fireRateSec: 1.05,
    damage: 85,
    headshotDamage: 165,
    reloadSec: 2.0,
    range: 240,
    spreadRad: 0.026,
    adsSpreadRad: 0.0005,
    scopeFov: 18,
    muzzleVelocityMps: null,
  },
  {
    id: 'pistol',
    nameAr: 'مسدس تكتيكي',
    nameEn: 'Tactical Pistol',
    modelUrl: '/models/weapons/pistol_ops.glb',
    magSize: 15,
    reserveAmmo: 75,
    fireRateSec: 0.22,
    damage: 22,
    headshotDamage: 48,
    reloadSec: 0.95,
    range: 120,
    spreadRad: 0.025,
    adsSpreadRad: 0.008,
    scopeFov: 44,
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

/** Strict Black / Gold / White Gloo Wall skin customization (curved smooth shield geometry) */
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

export const GLOO_WALL_MAX_HP = 190;
export const GLOO_WALL_WIDTH = 3.6;
export const GLOO_WALL_HEIGHT = 2.3;
export const GLOO_WALL_DEPTH = 0.44;
