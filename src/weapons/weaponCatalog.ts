import { GlooWallSkinId } from '../types/lobby';

export type WeaponCategory = 'ar' | 'smg' | 'lmg' | 'shotgun' | 'sniper' | 'pistol';

export interface WeaponDef {
  id:
    | 'assault_rifle'
    | 'ar_heavy'
    | 'm4a1'
    | 'scarl'
    | 'm249'
    | 'tactical_smg'
    | 'mp5a5'
    | 'shotgun'
    | 'sniper'
    | 'awm'
    | 'm24'
    | 'pistol'
    | 'm1911';
  category: WeaponCategory;
  nameAr: string;
  nameEn: string;
  modelUrl: string;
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

/**
 * 13 visually verified real 3D weapon GLBs inside /public/models/weapons/.
 * Every model was browser-inspected for silhouette accuracy and stripped of detached spare mags.
 */
export const WEAPON_CATALOG: WeaponDef[] = [
  {
    id: 'ar_heavy',
    category: 'ar',
    nameAr: 'بندقية AK-47 كلاسيكية',
    nameEn: 'AK-47 Classic',
    modelUrl: '/models/weapons/ar_heavy.glb',
    magSize: 30,
    reserveAmmo: 120,
    fireRateSec: 0.125,
    damage: 34,
    headshotDamage: 68,
    reloadSec: 1.55,
    range: 185,
    spreadRad: 0.022,
    adsSpreadRad: 0.004,
    scopeFov: 30,
    muzzleVelocityMps: null,
  },
  {
    id: 'm4a1',
    category: 'ar',
    nameAr: 'كارباين M4A1 تكتيكي',
    nameEn: 'M4A1 Tactical',
    modelUrl: '/models/weapons/m4a1.glb',
    magSize: 30,
    reserveAmmo: 120,
    fireRateSec: 0.1,
    damage: 29,
    headshotDamage: 60,
    reloadSec: 1.35,
    range: 180,
    spreadRad: 0.017,
    adsSpreadRad: 0.003,
    scopeFov: 28,
    muzzleVelocityMps: null,
  },
  {
    id: 'scarl',
    category: 'ar',
    nameAr: 'بندقية SCAR-L',
    nameEn: 'SCAR-L Assault Rifle',
    modelUrl: '/models/weapons/scarl.glb',
    magSize: 30,
    reserveAmmo: 120,
    fireRateSec: 0.115,
    damage: 31,
    headshotDamage: 64,
    reloadSec: 1.4,
    range: 175,
    spreadRad: 0.019,
    adsSpreadRad: 0.0035,
    scopeFov: 29,
    muzzleVelocityMps: null,
  },
  {
    id: 'assault_rifle',
    category: 'ar',
    nameAr: 'بندقية AKS-74U تكتيكية',
    nameEn: 'AKS-74U Tactical',
    modelUrl: '/models/weapons/ar_tactical.glb',
    magSize: 30,
    reserveAmmo: 120,
    fireRateSec: 0.11,
    damage: 27,
    headshotDamage: 56,
    reloadSec: 1.3,
    range: 160,
    spreadRad: 0.02,
    adsSpreadRad: 0.0045,
    scopeFov: 32,
    muzzleVelocityMps: null,
  },
  {
    id: 'm249',
    category: 'lmg',
    nameAr: 'رشاش ثقيل M249',
    nameEn: 'M249 Heavy LMG',
    modelUrl: '/models/weapons/ar_heavy.glb',
    magSize: 100,
    reserveAmmo: 200,
    fireRateSec: 0.095,
    damage: 32,
    headshotDamage: 64,
    reloadSec: 2.25,
    range: 200,
    spreadRad: 0.024,
    adsSpreadRad: 0.006,
    scopeFov: 31,
    muzzleVelocityMps: null,
  },
  {
    id: 'mp5a5',
    category: 'smg',
    nameAr: 'رشاش MP5A5',
    nameEn: 'MP5A5 SMG',
    modelUrl: '/models/weapons/mp5a5.glb',
    magSize: 35,
    reserveAmmo: 140,
    fireRateSec: 0.08,
    damage: 19,
    headshotDamage: 38,
    reloadSec: 1.1,
    range: 130,
    spreadRad: 0.026,
    adsSpreadRad: 0.009,
    scopeFov: 38,
    muzzleVelocityMps: null,
  },
  {
    id: 'tactical_smg',
    category: 'smg',
    nameAr: 'رشاش SMG سريع',
    nameEn: 'Rapid SMG',
    modelUrl: '/models/weapons/smg_rapid.glb',
    magSize: 35,
    reserveAmmo: 140,
    fireRateSec: 0.085,
    damage: 18,
    headshotDamage: 36,
    reloadSec: 1.15,
    range: 125,
    spreadRad: 0.03,
    adsSpreadRad: 0.012,
    scopeFov: 40,
    muzzleVelocityMps: null,
  },
  {
    id: 'shotgun',
    category: 'shotgun',
    nameAr: 'شوتغن قتالي M1014',
    nameEn: 'M1014 Combat Shotgun',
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
    id: 'awm',
    category: 'sniper',
    nameAr: 'قناصة AWM',
    nameEn: 'AWM Sniper',
    modelUrl: '/models/weapons/awm.glb',
    magSize: 5,
    reserveAmmo: 25,
    fireRateSec: 1.15,
    damage: 98,
    headshotDamage: 195,
    reloadSec: 2.1,
    range: 260,
    spreadRad: 0.025,
    adsSpreadRad: 0.0004,
    scopeFov: 15,
    muzzleVelocityMps: null,
  },
  {
    id: 'm24',
    category: 'sniper',
    nameAr: 'قناصة M24',
    nameEn: 'M24 Sniper',
    modelUrl: '/models/weapons/m24.glb',
    magSize: 5,
    reserveAmmo: 25,
    fireRateSec: 1.0,
    damage: 88,
    headshotDamage: 175,
    reloadSec: 1.9,
    range: 245,
    spreadRad: 0.024,
    adsSpreadRad: 0.0005,
    scopeFov: 17,
    muzzleVelocityMps: null,
  },
  {
    id: 'sniper',
    category: 'sniper',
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
    category: 'pistol',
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
  {
    id: 'm1911',
    category: 'pistol',
    nameAr: 'مسدس M1911',
    nameEn: 'M1911 Pistol',
    modelUrl: '/models/weapons/m1911.glb',
    magSize: 12,
    reserveAmmo: 60,
    fireRateSec: 0.25,
    damage: 26,
    headshotDamage: 54,
    reloadSec: 1.0,
    range: 115,
    spreadRad: 0.024,
    adsSpreadRad: 0.007,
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
    nameAr: 'الدرع النيلي التكتيكي',
    nameEn: 'Cobalt Tactical Shield',
    primaryHex: '#1e293b',
    trimHex: '#fbbf24',
    emissiveHex: '#3b82f6',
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
