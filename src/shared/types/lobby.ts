export type Language = 'ar' | 'en';

export type GraphicsTier = 'low' | 'medium' | 'high';

export type CharacterId =
  | 'swat_guy'
  | 'swat_ops'
  | 'ely_commando'
  | 'remy_pro'
  | 'alex_hunter'
  | 'david_striker'
  | 'racer_apex'
  | 'khalid_sniper'
  | 'adam_breacher'
  | 'fares_medic'
  | 'zaid_vanguard'
  | 'omar_scout'
  | 'rami_enforcer';

export type CharacterSkillId =
  | 'heal_aura'
  | 'gloo_breaker'
  | 'sprint_dash'
  | 'armor_fortify'
  | 'recon_pulse'
  | 'rapid_reload';

export interface CharacterSkillDef {
  id: CharacterSkillId;
  nameAr: string;
  nameEn: string;
  descAr: string;
  descEn: string;
  cooldownSec: number;
  durationSec: number;
  accentHex: string;
}

export type WeaponSlotId =
  | 'ak'
  | 'ar_heavy'
  | 'm4a1'
  | 'scarl'
  | 'm249'
  | 'smg'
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
  | 'deagle_imperial_gold'
  | 'none';

export type ModelFormat = 'GLB' | 'VRM';

export type GameMode = '1v1' | '2v2' | '3v3' | '4v4';

export type BotDifficulty = 'easy' | 'medium' | 'hard' | 'pro';

export type MapId =
  | 'battle_island'
  | 'white_room'
  | 'small_island'
  | 'tower_room'
  | 'jungle_ruins'
  | 'abandoned_mansion'
  | 'clock_tower'
  | 'cs_mill';

export type VoiceMode = 'off' | 'listen' | 'talk' | 'both';

export type LobbyScreen =
  | 'main'
  | 'characters'
  | 'profile'
  | 'customize'
  | 'rooms_gateway'
  | 'create_room'
  | 'join_rooms'
  | 'room_lobby'
  | 'match'
  | 'match_results'
  | 'hud_editor'
  | 'store'
  | 'inventory'
  | 'stats'
  | 'missions'
  | 'rewards'
  | 'modes'
  | 'settings';

export type CurrencyType = 'coins' | 'gems';
export type ItemRarity = 'common' | 'rare' | 'epic' | 'legendary';

export type BackpackId = 'pack_scout' | 'pack_cobalt' | 'pack_dragon' | 'pack_phantom';
export type MeleeId = 'melee_katana' | 'melee_scythe' | 'melee_knife' | 'melee_baton' | 'melee_pan';
export type SurfboardId = 'board_indigo' | 'board_flame' | 'board_cyber' | 'board_wing';
export type EmoteId = 'emote_salute' | 'emote_victory' | 'emote_taunt' | 'emote_throne';

export type VaultCategory = 'backpacks' | 'melee' | 'surfboards' | 'emotes';

export interface VaultItemDef {
  id: string;
  category: VaultCategory;
  nameAr: string;
  nameEn: string;
  descAr: string;
  descEn: string;
  rarity: ItemRarity;
  accentHex: string;
  priceCoins: number;
  priceGems: number;
  isStarter: boolean;
}

export interface OutfitItemDef {
  id: string;
  nameAr: string;
  nameEn: string;
  category: 'hoodie' | 'tshirt' | 'tactical';
  previewImageUrl?: string;
  modelUrl?: string;
  tintHex: string;
  priceCoins: number;
  priceGems: number;
  isStarter: boolean;
  sourceLabel: string;
  rarity?: ItemRarity;
}

export type HeadgearKind = 'none' | 'cap' | 'helmet' | 'beret' | 'aviator' | 'goggles';

export interface HairStyleItemDef {
  id: string;
  nameAr: string;
  nameEn: string;
  headgearKind?: HeadgearKind;
  colorHex: string;
  visorHex: string;
  priceCoins: number;
  priceGems?: number;
  rarity?: ItemRarity;
  isStarter: boolean;
}

export type HeadgearItemDef = HairStyleItemDef;

export type GlooWallShape =
  | 'curved_tactical'
  | 'hex_bunker'
  | 'bastion_wings'
  | 'crystal_spire'
  | 'dragon_crest';

export type GlooWallSkinId =
  | 'gloo_obsidian'
  | 'gloo_gold'
  | 'gloo_ivory'
  | 'gloo_crimson_dragon'
  | 'gloo_cyber_neon'
  | 'gloo_emerald_bastion'
  | 'gloo_amethyst_prism'
  | 'gloo_diamond_aegis';

export interface CharacterCustomization {
  outfitId: string;
  outfitTintHex: string;
  pantsHex?: string;
  hairStyleId: string;
  hairColorHex: string;
  visorHex: string;
  equipRifle: boolean;
  weaponId?: WeaponSlotId;
  glooSkinId?: GlooWallSkinId;
  backpackId?: BackpackId;
  meleeId?: MeleeId;
}

export interface CharacterDef {
  id: CharacterId;
  nameAr: string;
  nameEn: string;
  roleAr: string;
  roleEn: string;
  format: ModelFormat;
  modelUrl: string;
  licenseLabel: string;
  sourceLabel: string;
  idleClipNames: string[];
  facingOffsetRad: number;
  targetHeight: number;
  hasSeparateHairMesh: boolean;
  hasVisorMesh: boolean;
  preservePbrMaps?: boolean;
  badgeColor: string;
  skill: CharacterSkillDef;
  defaultCustomization: CharacterCustomization;
}

export interface BalanceTransaction {
  id: string;
  currency: CurrencyType | 'xp';
  amount: number;
  reason: string;
  timestamp: number;
}

export interface MatchHistoryRecord {
  id: string;
  roomName: string;
  mapId: MapId;
  mode: GameMode;
  playerTeam: 'alpha' | 'bravo';
  winningTeam: 'alpha' | 'bravo';
  alphaScore: number;
  bravoScore: number;
  eliminations: number;
  damageDealt: number;
  xpEarned: number;
  timestamp: number;
}

export interface PlayerStats {
  matchesPlayed: number;
  wins: number;
  losses: number;
  eliminations: number;
  roomsCreated: number;
  roomsJoined: number;
  lootOpened?: number;
  sniperBotsDefeated?: number;
  survivalMinutes?: number;
  completedMissions?: number;
  top10Finishes?: number;
  headshots?: number;
}

export interface PendingLevelUp {
  fromLevel: number;
  toLevel: number;
  rewardCoins: number;
  rewardGems: number;
  achievedAt: number;
}

export interface PlayerProfile {
  playerId: string;
  playerName: string;
  avatarCharacterId: CharacterId;
  selectedCharacterId: CharacterId;
  totalXp: number;
  celebratedLevel?: number;
  pendingLevelUp?: PendingLevelUp | null;
  coins: number;
  gems: number;
  stats: PlayerStats;
  ownedOutfits: string[];
  ownedHairstyles: string[];
  ownedGlooSkins?: GlooWallSkinId[];
  ownedWeapons?: string[];
  ownedBackpacks?: BackpackId[];
  ownedMelee?: MeleeId[];
  ownedSurfboards?: SurfboardId[];
  ownedEmotes?: EmoteId[];
  equippedBackpackId?: BackpackId;
  equippedMeleeId?: MeleeId;
  equippedSurfboardId?: SurfboardId;
  equippedEmoteId?: EmoteId;
  rewardPoints?: number;
  xpBoostUntil?: number;
  claimedMissionIds?: string[];
  claimedFreeFireRewards?: string[];
  dailyRewardLastClaimMs?: number;
  dailyRewardStreak?: number;
  weeklyRewardLastClaimMs?: number;
  ledger: BalanceTransaction[];
  matchHistory: MatchHistoryRecord[];
  customizations: Record<CharacterId, CharacterCustomization>;
  createdAt: number;
  updatedAt: number;
}

export type AimPrecisionMode = 'default' | 'precise_on_scope' | 'full_control';

export interface AppSettings {
  language: Language;
  graphicsTier: GraphicsTier;
  shadowsEnabled: boolean;
  fogEnabled?: boolean;
  reflectionsEnabled?: boolean;
  dynamicLightingEnabled?: boolean;
  autoRotateCharacter: boolean;
  sfxEnabled: boolean;
  sfxVolume: number;
  musicVolume: number;
  voiceVolume: number;
  weaponVolume?: number;
  footstepVolume?: number;
  ambientVolume?: number;
  teamVolume?: number;
  killNotifyVolume?: number;
  characterVoicesEnabled?: boolean;
  myEmoteAudioOnly?: boolean;
  pushToTalkEnabled?: boolean;
  minimapMode?: 'rotate' | 'north_up';
  hdTexturesEnabled?: boolean;
  visualEffectsEnabled?: boolean;
  notchScreenEnabled?: boolean;
  lobbyStyle?: 'dynamic' | 'classic';
  showOwnLobby?: boolean;
  showLeaderLobby?: boolean;
  sensitivity: number;
  aimSensitivity: number;
  aimPrecision: AimPrecisionMode;
  sensCamera?: number;
  sensGeneral: number;
  sensRedDot: number;
  sens2x: number;
  sens4x: number;
  sensSniper: number;
  sensFreeCam: number;
  autoPickup: boolean;
  vibration: boolean;
  voiceMode: VoiceMode;
  handedness?: 'right' | 'left';
  lanHostOverride?: string;
  perfDiagnosticsEnabled?: boolean;
}

export interface RoomSummary {
  id: string;
  code: string;
  name: string;
  hostPlayerId: string;
  hostName: string;
  mapId: MapId;
  mode: GameMode;
  maxPlayers: number;
  playerCount: number;
  spectatorCount: number;
  availableSlots: number;
  hasPassword: boolean;
  fillBots: boolean;
  botDifficulty?: BotDifficulty;
  allowSpectators: boolean;
  roundsToWin: number;
  status: 'lobby' | 'in_match';
  hostIp: string;
  port: number;
  wsPath: string;
  isLanPeer?: boolean;
  createdAt: number;
}

export interface RoomParticipant {
  playerId: string;
  playerName: string;
  characterId: CharacterId;
  team: 'alpha' | 'bravo' | 'spectator';
  slotIndex: number;
  isHost: boolean;
  isReady: boolean;
  isBot?: boolean;
  peerId?: string;
  customization?: Partial<CharacterCustomization>;
  joinedAt: number;
}

export interface RoomFullState extends RoomSummary {
  participants: RoomParticipant[];
}

export interface NetworkInfoResponse {
  port: number;
  lanIps: string[];
  primaryIp: string;
  udpDiscoveryActive: boolean;
  udpPort: number;
  udpMessage: string;
  activeRoomCount: number;
  serverTime: number;
}

export interface MatchScoreboardEntry {
  id: string;
  name: string;
  team: 'alpha' | 'bravo';
  characterId: CharacterId;
  kills: number;
  deaths: number;
  headshots: number;
  damage: number;
  revives: number;
  score: number;
  isLocal: boolean;
  isBot: boolean;
}

export interface MatchResultSummary {
  roomName: string;
  mapId: MapId;
  mode: GameMode;
  playerTeam: 'alpha' | 'bravo';
  winningTeam: 'alpha' | 'bravo';
  alphaScore: number;
  bravoScore: number;
  eliminations: number;
  deaths: number;
  damageDealt: number;
  roundsPlayed: number;
  xpEarned: number;
  isLocalPractice: boolean;
  lootOpened?: number;
  sniperBotsDefeated?: number;
  survivalMinutes?: number;
  headshots?: number;
  placementRank?: number;
  mvpPlayerId?: string;
  scoreboard?: MatchScoreboardEntry[];
}
