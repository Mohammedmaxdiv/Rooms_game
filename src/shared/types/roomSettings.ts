import { GameMode, MapId } from './lobby';

export type RoomSettingsTab = 'room' | 'game' | 'spectate' | 'special';
export type RoomTier = 'regular' | 'advance';
export type RoomTheme = 'white' | 'red';
export type TeamFormat = 'solo' | 'duo' | 'squad';
export type TimeOfDay = 'day' | 'night';
export type PrecisionSetting = 'default' | 'precise_on_scope' | 'full_control';
export type SpectateCameraMode = 'overhead' | 'top_down' | 'theater' | 'ambient' | 'free';
export type VoiceScope = 'team_only' | 'all';

export type ExtendedGameModeId =
  | 'br_classic'
  | 'br_ranked'
  | 'clash_squad'
  | 'bomb_squad'
  | 'lone_wolf_1v1'
  | 'lone_wolf_2v2'
  | 'tdm'
  | 'rush_hour'
  | 'battle_cage'
  | 'big_head'
  | 'explosive_jump'
  | 'cold_steel'
  | 'zombie_hunt'
  | 'rampage'
  | 'pet_mania'
  | 'gun_king'
  | 'color_spray'
  | 'craftland';

export type ExtendedMapId =
  | 'white_room'
  | 'abandoned_mansion'
  | 'clock_tower'
  | 'cs_mill'
  | 'bermuda'
  | 'bermuda_remastered'
  | 'purgatory'
  | 'kalahari'
  | 'alpine'
  | 'nexterra'
  | 'solara'
  | 'iron_dome'
  | 'frost_castle';

export interface ExtendedModeDef {
  id: ExtendedGameModeId;
  nameAr: string;
  nameEn: string;
  legacyMode: GameMode;
  defaultRounds: number;
  isClashSquad?: boolean;
}

export interface ExtendedMapDef {
  id: ExtendedMapId;
  nameAr: string;
  nameEn: string;
  badgeAr?: string;
  legacyMapId: MapId;
  roomTheme: RoomTheme;
}

export const EXTENDED_MODES: ExtendedModeDef[] = [
  { id: 'clash_squad', nameAr: 'كلاش سكواد', nameEn: 'Clash Squad', legacyMode: '4v4', defaultRounds: 4, isClashSquad: true },
  { id: 'br_classic', nameAr: 'باتل رويال كلاسيك', nameEn: 'Battle Royale Classic', legacyMode: '4v4', defaultRounds: 3 },
  { id: 'br_ranked', nameAr: 'باتل رويال مصنف', nameEn: 'Battle Royale Ranked', legacyMode: '4v4', defaultRounds: 5 },
  { id: 'bomb_squad', nameAr: 'فرقة القنابل 5v5', nameEn: 'Bomb Squad 5v5', legacyMode: '4v4', defaultRounds: 5 },
  { id: 'lone_wolf_1v1', nameAr: 'الذئب الوحيد 1v1', nameEn: 'Lone Wolf 1v1', legacyMode: '1v1', defaultRounds: 5 },
  { id: 'lone_wolf_2v2', nameAr: 'الذئب الوحيد 2v2', nameEn: 'Lone Wolf 2v2', legacyMode: '2v2', defaultRounds: 5 },
  { id: 'tdm', nameAr: 'مباراة الفرق TDM', nameEn: 'Team Deathmatch', legacyMode: '4v4', defaultRounds: 3 },
  { id: 'rush_hour', nameAr: 'ساعة الذروة', nameEn: 'Rush Hour', legacyMode: '4v4', defaultRounds: 3 },
  { id: 'battle_cage', nameAr: 'قفص المعركة', nameEn: 'Battle Cage', legacyMode: '2v2', defaultRounds: 4 },
  { id: 'big_head', nameAr: 'الرأس الكبير', nameEn: 'Big Head', legacyMode: '4v4', defaultRounds: 3 },
  { id: 'explosive_jump', nameAr: 'القفز المتفجر', nameEn: 'Explosive Jump', legacyMode: '4v4', defaultRounds: 3 },
  { id: 'cold_steel', nameAr: 'الفولاذ البارد', nameEn: 'Cold Steel', legacyMode: '2v2', defaultRounds: 3 },
  { id: 'zombie_hunt', nameAr: 'صيد الزومبي', nameEn: 'Zombie Hunt', legacyMode: '4v4', defaultRounds: 3 },
  { id: 'rampage', nameAr: 'رامبيج', nameEn: 'Rampage', legacyMode: '4v4', defaultRounds: 3 },
  { id: 'pet_mania', nameAr: 'جنون الحيوانات', nameEn: 'Pet Mania', legacyMode: '4v4', defaultRounds: 3 },
  { id: 'gun_king', nameAr: 'ملك الأسلحة', nameEn: 'Gun King', legacyMode: '4v4', defaultRounds: 3 },
  { id: 'color_spray', nameAr: 'رش الألوان', nameEn: 'Color Spray', legacyMode: '4v4', defaultRounds: 3 },
  { id: 'craftland', nameAr: 'كرافت لاند', nameEn: 'Craftland', legacyMode: '4v4', defaultRounds: 4 },
];

export const EXTENDED_MAPS: ExtendedMapDef[] = [
  { id: 'white_room', nameAr: 'أرض الهروب', nameEn: 'Escape Grounds', badgeAr: 'بدون مكعب', legacyMapId: 'white_room', roomTheme: 'white' },
  { id: 'abandoned_mansion', nameAr: 'المنزل المهجور', nameEn: 'Abandoned Mansion', badgeAr: 'كلاش سكواد', legacyMapId: 'abandoned_mansion', roomTheme: 'red' },
  { id: 'clock_tower', nameAr: 'برج الساعة (CS)', nameEn: 'Clock Tower (CS)', badgeAr: 'كلاش سكواد', legacyMapId: 'clock_tower', roomTheme: 'red' },
  { id: 'cs_mill', nameAr: 'طاحونة الحاويات (CS)', nameEn: 'Industrial Mill (CS)', badgeAr: 'كلاش سكواد', legacyMapId: 'cs_mill', roomTheme: 'red' },
  { id: 'bermuda', nameAr: 'جزيرة الموت', nameEn: 'Death Island', badgeAr: 'روم أحمر', legacyMapId: 'battle_island', roomTheme: 'red' },
  { id: 'bermuda_remastered', nameAr: 'جزيرة الموت (مطور)', nameEn: 'Death Island Remastered', badgeAr: 'روم أحمر', legacyMapId: 'battle_island', roomTheme: 'red' },
  { id: 'purgatory', nameAr: 'ميناء العاصفة', nameEn: 'Storm Harbor', badgeAr: 'روم أحمر', legacyMapId: 'small_island', roomTheme: 'red' },
  { id: 'kalahari', nameAr: 'جزيرة الموت - الصحراء', nameEn: 'Death Island Desert', badgeAr: 'روم أحمر', legacyMapId: 'battle_island', roomTheme: 'red' },
  { id: 'alpine', nameAr: 'قلعة القناصة', nameEn: 'Sniper Citadel', badgeAr: 'روم أحمر', legacyMapId: 'tower_room', roomTheme: 'red' },
  { id: 'nexterra', nameAr: 'طاحونة الحاويات', nameEn: 'Industrial Mill', badgeAr: 'روم أحمر', legacyMapId: 'cs_mill', roomTheme: 'red' },
  { id: 'solara', nameAr: 'ميناء العاصفة (ساحلي)', nameEn: 'Storm Harbor Coast', badgeAr: 'روم أحمر', legacyMapId: 'small_island', roomTheme: 'red' },
  { id: 'iron_dome', nameAr: 'قلعة القناصة (1v1)', nameEn: 'Sniper Citadel (1v1)', badgeAr: 'روم أحمر', legacyMapId: 'tower_room', roomTheme: 'red' },
  { id: 'frost_castle', nameAr: 'معبد الأدغال (CS)', nameEn: 'Temple Ruins (CS)', badgeAr: 'روم أحمر', legacyMapId: 'jungle_ruins', roomTheme: 'red' },
];

export interface RoomCustomSettings {
  // Room Tab
  roomTier: RoomTier;
  roomTheme: RoomTheme;
  isPrivate: boolean;
  highlightEnabled: boolean;
  visualEffectEnabled: boolean;
  autoRecordResults: boolean;
  crossTeamChat: boolean;
  voiceScope: VoiceScope;

  // Game Tab
  extendedMode: ExtendedGameModeId;
  extendedMap: ExtendedMapId;
  teamFormat: TeamFormat;
  playerCount: number; // 50 - 100
  spectatorSeats: number;
  minLevel: number;
  blockEmulators: boolean;
  characterRestrictions: boolean;

  // Match Rules
  maxHp: number; // 200 - 500
  movementSpeedPct: number; // 50 - 200
  jumpHeightPct: number; // 50 - 200
  damageInflictedPct: number; // 50 - 200
  damageTakenPct: number; // 50 - 200
  maxEp: number;
  initialEp: number;
  quickEpConversion: boolean;
  startingCoins: number;
  coinsPerKill: number;
  coinsPerWin: number;
  unlimitedAmmo: boolean;
  fallDamage: boolean;
  characterSkills: boolean;
  loadoutEnabled: boolean;
  airdropEnabled: boolean;
  zoneSpeedPct: number;
  zoneDamagePct: number;
  zoneShrinkSec: number;
  lootAvailability: boolean; // False by default (no floor loot, Round Shop replaces it)
  friendlyFire: boolean;
  precision: PrecisionSetting;
  timeOfDay: TimeOfDay;
  weaponRestrictions: string[];
  reviveEnabled: boolean;
  advancedRevivalPoint: boolean;
  vendingRevival: boolean;

  // CS Extras
  csStartingCash: number;
  csPerkPoints: number;
  cyberAirdrop50: boolean;
  randomEvents7: boolean;
  banAndPick: boolean;
  esports11Rounds: boolean;

  // Spectate Tab
  broadcastDelaySec: number; // 90 - 180
  defaultSpectateCam: SpectateCameraMode;
  deathCamera: boolean;
  killcam: boolean;
  replayEnabled: boolean;
  scoreboardEnabled: boolean;

  // Special / Damage Tab
  headshotMultiplier: number; // 2.0 - 3.0
  thickenerEnabled: boolean;
  rangeDropOffEnabled: boolean;
  hitmarkerEnabled: boolean;
  killSoundEnabled: boolean;
  killFeedEnabled: boolean;
}

export interface RoomSettingsPreset {
  id: string;
  name: string;
  settings: RoomCustomSettings;
  createdAt: number;
}

export const DEFAULT_ROOM_SETTINGS: RoomCustomSettings = {
  roomTier: 'regular',
  roomTheme: 'white',
  isPrivate: false,
  highlightEnabled: true,
  visualEffectEnabled: true,
  autoRecordResults: true,
  crossTeamChat: true,
  voiceScope: 'team_only',

  extendedMode: 'clash_squad',
  extendedMap: 'white_room',
  teamFormat: 'squad',
  playerCount: 50,
  spectatorSeats: 16,
  minLevel: 1,
  blockEmulators: false,
  characterRestrictions: false,

  maxHp: 200,
  movementSpeedPct: 100,
  jumpHeightPct: 100,
  damageInflictedPct: 100,
  damageTakenPct: 100,
  maxEp: 200,
  initialEp: 0,
  quickEpConversion: true,
  startingCoins: 1500,
  coinsPerKill: 300,
  coinsPerWin: 500,
  unlimitedAmmo: false,
  fallDamage: true,
  characterSkills: true,
  loadoutEnabled: true,
  airdropEnabled: true,
  zoneSpeedPct: 100,
  zoneDamagePct: 100,
  zoneShrinkSec: 60,
  lootAvailability: false,
  friendlyFire: false,
  precision: 'default',
  timeOfDay: 'day',
  weaponRestrictions: [],
  reviveEnabled: true,
  advancedRevivalPoint: true,
  vendingRevival: true,

  csStartingCash: 1500,
  csPerkPoints: 2,
  cyberAirdrop50: true,
  randomEvents7: true,
  banAndPick: false,
  esports11Rounds: false,

  broadcastDelaySec: 90,
  defaultSpectateCam: 'overhead',
  deathCamera: true,
  killcam: true,
  replayEnabled: true,
  scoreboardEnabled: true,

  headshotMultiplier: 2.5,
  thickenerEnabled: false,
  rangeDropOffEnabled: true,
  hitmarkerEnabled: true,
  killSoundEnabled: true,
  killFeedEnabled: true,
};

const PRESETS_KEY = 'rg_room_presets_v1';

export function loadRoomPresets(): RoomSettingsPreset[] {
  try {
    const raw = localStorage.getItem(PRESETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveRoomPreset(name: string, settings: RoomCustomSettings): RoomSettingsPreset[] {
  const list = loadRoomPresets();
  const next: RoomSettingsPreset[] = [
    {
      id: `preset_${Date.now()}`,
      name: name.trim() || `Preset ${list.length + 1}`,
      settings: { ...settings },
      createdAt: Date.now(),
    },
    ...list.slice(0, 14),
  ];
  try {
    localStorage.setItem(PRESETS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

export function deleteRoomPreset(id: string): RoomSettingsPreset[] {
  const next = loadRoomPresets().filter((p) => p.id !== id);
  try {
    localStorage.setItem(PRESETS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

export const CS_RANDOM_EVENTS_7 = [
  { id: 'cyber_airdrop', nameAr: 'إنزال سايبر (50%)', nameEn: 'Cyber Airdrop (50%)' },
  { id: 'double_coins', nameAr: 'مضاعفة العملات', nameEn: 'Double Coins' },
  { id: 'low_gravity', nameAr: 'جاذبية منخفضة', nameEn: 'Low Gravity' },
  { id: 'headshot_boost', nameAr: 'تعزيز الهيدشوت', nameEn: 'Headshot Boost' },
  { id: 'fast_zone', nameAr: 'منطقة سريعة', nameEn: 'Fast Safe Zone' },
  { id: 'unlimited_gloo', nameAr: 'جيلي ثلجي مضاعف', nameEn: 'Bonus Gloo Walls' },
  { id: 'mega_ep', nameAr: 'طاقة EP كاملة', nameEn: 'Max EP Surge' },
];
