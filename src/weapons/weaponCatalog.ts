import { GlooWallSkinId } from '../types/lobby';

export type WeaponCategory = 'ar' | 'smg' | 'lmg' | 'shotgun' | 'sniper' | 'pistol';
export type WeaponScopeType = 'iron_spread' | 'red_dot' | 'scope_2x' | 'scope_4x' | 'sniper_8x';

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
  /** Battle Royale Range Index (0 - 100): AWM=91, AR=68-79, MP5=27, M1014=10 */
  rangeScore: number;
  /** Distance (m) where full 100% damage holds before falloff starts */
  optimalRangeM: number;
  /** Maximum raycast/damage reach (meters) */
  range: number;
  /** Minimum damage multiplier preserved at max range (Snipers keep full/near-full power) */
  minFalloffRatio: number;
  /** First-shot / stationary hipfire base spread (rad) */
  spreadRad: number;
  /** Scoped / ADS base spread (Snipers = 0 when scoped!) */
  adsSpreadRad: number;
  /** Per-shot bloom increase during sustained firing (rad) */
  bloomPerShot: number;
  /** Maximum accumulated bloom cone (rad) */
  maxBloomRad: number;
  /** Extra spread penalty while moving/jumping */
  moveSpreadPenalty: number;
  scopeType: WeaponScopeType;
  scopeLabel: string;
  scopeFov: number;
  /** Uncalibrated real-world ballistics stay explicitly null */
  muzzleVelocityMps: number | null;
}

/**
 * 13 visually verified real 3D weapon GLBs inside /public/models/weapons/.
 * Calibrated with Free-Fire style Range (0-100), realistic falloff curves, bloom buildup, and dedicated scopes.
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
    rangeScore: 75,
    optimalRangeM: 68,
    range: 145,
    minFalloffRatio: 0.62,
    spreadRad: 0.008,
    adsSpreadRad: 0.0028,
    bloomPerShot: 0.011,
    maxBloomRad: 0.056,
    moveSpreadPenalty: 0.016,
    scopeType: 'scope_4x',
    scopeLabel: '4x ACOG',
    scopeFov: 28,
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
    rangeScore: 78,
    optimalRangeM: 72,
    range: 150,
    minFalloffRatio: 0.65,
    spreadRad: 0.006,
    adsSpreadRad: 0.002,
    bloomPerShot: 0.0085,
    maxBloomRad: 0.044,
    moveSpreadPenalty: 0.013,
    scopeType: 'scope_4x',
    scopeLabel: '4x ACOG',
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
    rangeScore: 73,
    optimalRangeM: 65,
    range: 140,
    minFalloffRatio: 0.6,
    spreadRad: 0.007,
    adsSpreadRad: 0.0024,
    bloomPerShot: 0.0095,
    maxBloomRad: 0.048,
    moveSpreadPenalty: 0.014,
    scopeType: 'scope_4x',
    scopeLabel: '4x ACOG',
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
    rangeScore: 68,
    optimalRangeM: 58,
    range: 130,
    minFalloffRatio: 0.55,
    spreadRad: 0.009,
    adsSpreadRad: 0.0032,
    bloomPerShot: 0.011,
    maxBloomRad: 0.055,
    moveSpreadPenalty: 0.016,
    scopeType: 'scope_2x',
    scopeLabel: '2x Tactical',
    scopeFov: 34,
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
    rangeScore: 79,
    optimalRangeM: 75,
    range: 160,
    minFalloffRatio: 0.68,
    spreadRad: 0.012,
    adsSpreadRad: 0.0045,
    bloomPerShot: 0.009,
    maxBloomRad: 0.06,
    moveSpreadPenalty: 0.022,
    scopeType: 'scope_2x',
    scopeLabel: '2x Tactical',
    scopeFov: 34,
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
    rangeScore: 27,
    optimalRangeM: 25,
    range: 72,
    minFalloffRatio: 0.28,
    spreadRad: 0.014,
    adsSpreadRad: 0.006,
    bloomPerShot: 0.014,
    maxBloomRad: 0.072,
    moveSpreadPenalty: 0.018,
    scopeType: 'scope_2x',
    scopeLabel: '2x Tactical',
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
    rangeScore: 24,
    optimalRangeM: 22,
    range: 64,
    minFalloffRatio: 0.24,
    spreadRad: 0.017,
    adsSpreadRad: 0.008,
    bloomPerShot: 0.017,
    maxBloomRad: 0.082,
    moveSpreadPenalty: 0.021,
    scopeType: 'red_dot',
    scopeLabel: 'Red Dot',
    scopeFov: 44,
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
    rangeScore: 10,
    optimalRangeM: 12,
    range: 32,
    minFalloffRatio: 0.14,
    spreadRad: 0.065,
    adsSpreadRad: 0.044,
    bloomPerShot: 0.018,
    maxBloomRad: 0.095,
    moveSpreadPenalty: 0.025,
    scopeType: 'iron_spread',
    scopeLabel: 'Choke Spread',
    scopeFov: 50,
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
    rangeScore: 91,
    optimalRangeM: 130,
    range: 260,
    minFalloffRatio: 1.0,
    spreadRad: 0.018,
    adsSpreadRad: 0,
    bloomPerShot: 0.01,
    maxBloomRad: 0.04,
    moveSpreadPenalty: 0.028,
    scopeType: 'sniper_8x',
    scopeLabel: '8x Sniper',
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
    rangeScore: 88,
    optimalRangeM: 120,
    range: 245,
    minFalloffRatio: 0.94,
    spreadRad: 0.017,
    adsSpreadRad: 0,
    bloomPerShot: 0.009,
    maxBloomRad: 0.038,
    moveSpreadPenalty: 0.026,
    scopeType: 'sniper_8x',
    scopeLabel: '8x Sniper',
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
    rangeScore: 86,
    optimalRangeM: 115,
    range: 240,
    minFalloffRatio: 0.92,
    spreadRad: 0.019,
    adsSpreadRad: 0,
    bloomPerShot: 0.01,
    maxBloomRad: 0.04,
    moveSpreadPenalty: 0.026,
    scopeType: 'sniper_8x',
    scopeLabel: '8x Sniper',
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
    rangeScore: 34,
    optimalRangeM: 32,
    range: 85,
    minFalloffRatio: 0.35,
    spreadRad: 0.012,
    adsSpreadRad: 0.005,
    bloomPerShot: 0.013,
    maxBloomRad: 0.056,
    moveSpreadPenalty: 0.014,
    scopeType: 'red_dot',
    scopeLabel: 'Red Dot',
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
    rangeScore: 32,
    optimalRangeM: 30,
    range: 80,
    minFalloffRatio: 0.34,
    spreadRad: 0.011,
    adsSpreadRad: 0.0045,
    bloomPerShot: 0.014,
    maxBloomRad: 0.058,
    moveSpreadPenalty: 0.015,
    scopeType: 'red_dot',
    scopeLabel: 'Red Dot',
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
