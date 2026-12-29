import weaponsJson from '../../data/weapons/weaponsData.json';
import { GlooWallShape, GlooWallSkinId, ItemRarity } from '../../shared/types/lobby';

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
    | 'm1911'
    | 'ak_dragon_gold'
    | 'scar_titanium_royal'
    | 'mp5_cyber_ruby'
    | 'awm_obsidian_crown'
    | 'shotgun_inferno_damascus'
    | 'deagle_imperial_gold';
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

export interface GlooSkinDef {
  id: GlooWallSkinId;
  nameAr: string;
  nameEn: string;
  shape?: GlooWallShape;
  rarity?: ItemRarity;
  hpBonus?: number;
  priceCoins?: number;
  priceGems?: number;
  primaryHex: string;
  trimHex: string;
  emissiveHex: string;
}

/** Loaded from src/data/weapons/weaponsData.json (edit balance/damage/range there, not in code). */
export const WEAPON_CATALOG: WeaponDef[] = weaponsJson.weapons as WeaponDef[];

/** Strict Black / Gold / White Gloo Wall skin customization loaded from JSON data. */
export const GLOO_WALL_SKINS: GlooSkinDef[] = weaponsJson.glooSkins as GlooSkinDef[];

export const GLOO_WALL_MAX_HP: number = weaponsJson.glooConstants.maxHp;
export const GLOO_WALL_WIDTH: number = weaponsJson.glooConstants.width;
export const GLOO_WALL_HEIGHT: number = weaponsJson.glooConstants.height;
export const GLOO_WALL_DEPTH: number = weaponsJson.glooConstants.depth;
