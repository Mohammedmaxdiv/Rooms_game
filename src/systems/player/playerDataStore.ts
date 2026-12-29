import { useEffect, useState } from 'react';
import {
  CHARACTERS,
  CHARACTER_MAP,
  HAIRSTYLE_MAP,
  OUTFIT_MAP,
  SELECTABLE_WEAPON_MAP,
  VAULT_ITEM_MAP,
} from '../../data/characters/characters';
import {
  DAILY_REWARD_SCHEDULE,
  DailyDealDef,
  DIAMOND_EXCHANGE_BUNDLES,
  FREE_FIRE_REWARDS_CATALOG,
  getMissionProgress,
  isFreeFireRewardUnlocked,
  MISSIONS_CATALOG,
} from '../../data/missions';
import { calculateLevelFromXp } from '../../data/progression';
import { GLOO_WALL_SKINS } from '../weapons/weaponCatalog';
import {
  AppSettings,
  BackpackId,
  BalanceTransaction,
  CharacterCustomization,
  CharacterId,
  CurrencyType,
  EmoteId,
  GlooWallSkinId,
  MatchHistoryRecord,
  MatchResultSummary,
  MeleeId,
  PlayerProfile,
  SurfboardId,
  VaultCategory,
} from '../../shared/types/lobby';

const PROFILE_STORAGE_KEY = 'room_games_player_profile_v3';
const SETTINGS_STORAGE_KEY = 'room_games_settings_v3';

function buildDefaultCustomizations(): Record<CharacterId, CharacterCustomization> {
  const result = {} as Record<CharacterId, CharacterCustomization>;
  for (const ch of CHARACTERS) {
    result[ch.id] = { ...ch.defaultCustomization, glooSkinId: 'gloo_obsidian' };
  }
  return result;
}

function generateLocalId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `player-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
}

export function createInitialPlayerProfile(): PlayerProfile {
  const now = Date.now();
  const suffix = String(Math.floor(100 + Math.random() * 900));
  return {
    playerId: generateLocalId(),
    playerName: `Player_${suffix}`,
    avatarCharacterId: 'swat_guy',
    selectedCharacterId: 'swat_guy',
    totalXp: 0, // Dynamic: starts at 0 -> calculated level is Lv.1
    celebratedLevel: 1,
    pendingLevelUp: null,
    coins: 450,
    gems: 5,
    stats: {
      matchesPlayed: 0,
      wins: 0,
      losses: 0,
      eliminations: 0,
      roomsCreated: 0,
      roomsJoined: 0,
      lootOpened: 0,
      sniperBotsDefeated: 0,
      survivalMinutes: 0,
      completedMissions: 0,
      top10Finishes: 0,
      headshots: 0,
    },
    ownedOutfits: ['outfit_default', 'hoodie_black'],
    ownedHairstyles: [
      'head_none',
      'head_cap',
      'head_helmet',
      'head_beret',
      'head_aviator',
      'head_goggles',
    ],
    ownedWeapons: [
      'ak',
      'smg',
      'pistol',
      'm1911',
    ],
    ownedBackpacks: ['pack_scout'],
    ownedMelee: ['melee_baton'],
    ownedSurfboards: ['board_indigo'],
    ownedEmotes: ['emote_salute'],
    ownedGlooSkins: ['gloo_obsidian', 'gloo_ivory'],
    equippedBackpackId: 'pack_scout',
    equippedMeleeId: 'melee_baton',
    equippedSurfboardId: 'board_indigo',
    equippedEmoteId: 'emote_salute',
    rewardPoints: 0,
    xpBoostUntil: 0,
    claimedMissionIds: [],
    claimedFreeFireRewards: [],
    dailyRewardLastClaimMs: 0,
    dailyRewardStreak: 0,
    weeklyRewardLastClaimMs: 0,
    ledger: [],
    matchHistory: [],
    customizations: buildDefaultCustomizations(),
    createdAt: now,
    updatedAt: now,
  };
}

export function createInitialSettings(): AppSettings {
  return {
    language: 'ar',
    graphicsTier: 'medium',
    shadowsEnabled: true,
    fogEnabled: true,
    reflectionsEnabled: true,
    dynamicLightingEnabled: true,
    autoRotateCharacter: false,
    sfxEnabled: true,
    sfxVolume: 0.75,
    musicVolume: 0.35,
    voiceVolume: 0.8,
    weaponVolume: 0.85,
    footstepVolume: 0.75,
    ambientVolume: 0.55,
    teamVolume: 0.85,
    sensitivity: 1.0,
    aimSensitivity: 0.6,
    aimPrecision: 'default',
    sensCamera: 100,
    sensGeneral: 115,
    sensRedDot: 105,
    sens2x: 95,
    sens4x: 80,
    sensSniper: 75,
    sensFreeCam: 70,
    autoPickup: true,
    vibration: true,
    voiceMode: 'off',
    handedness: 'right',
    lanHostOverride: '',
    perfDiagnosticsEnabled: false,
  };
}

function safeParseProfile(raw: string | null): PlayerProfile {
  if (!raw) return createInitialPlayerProfile();
  try {
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    const defaults = createInitialPlayerProfile();
    const legacyCharMap: Record<string, CharacterId> = {
      ninja_shade: 'khalid_sniper',
      hayabusa_x: 'adam_breacher',
      iron_daimyo: 'zaid_vanguard',
      hana_samurai: 'fares_medic',
      rohan_cyber: 'rami_enforcer',
      akira_crimson: 'omar_scout',
    };
    const resolveCharId = (rawId: unknown, fallback: CharacterId): CharacterId => {
      if (typeof rawId !== 'string') return fallback;
      const mapped = legacyCharMap[rawId] ?? (rawId as CharacterId);
      return CHARACTER_MAP[mapped] ? mapped : fallback;
    };
    const selectedId: CharacterId = resolveCharId(parsed.selectedCharacterId, defaults.selectedCharacterId);
    const avatarId: CharacterId = resolveCharId(parsed.avatarCharacterId, selectedId);

    const legacyHeadMap: Record<string, string> = {
      hair_default: 'head_none',
      hair_obsidian: 'head_cap',
      hair_silver: 'head_helmet',
      hair_gold: 'head_aviator',
      hair_brown: 'head_beret',
    };

    const mergedCustomizations = buildDefaultCustomizations();
    if (parsed.customizations && typeof parsed.customizations === 'object') {
      for (const ch of CHARACTERS) {
        const legacyKey = Object.keys(legacyCharMap).find((k) => legacyCharMap[k] === ch.id);
        const saved =
          parsed.customizations[ch.id] ??
          (legacyKey ? (parsed.customizations as Record<string, typeof parsed.customizations[CharacterId]>)[legacyKey] : undefined);
        if (saved && typeof saved === 'object') {
          const legacyWeapon = (saved.weaponId as string | undefined) === 'uzi_gold' ? 'mp5a5' : saved.weaponId;
          const rawHead = typeof saved.hairStyleId === 'string' ? saved.hairStyleId : ch.defaultCustomization.hairStyleId;
          const mappedHead = legacyHeadMap[rawHead] ?? (HAIRSTYLE_MAP[rawHead] ? rawHead : ch.defaultCustomization.hairStyleId);
          mergedCustomizations[ch.id] = {
            ...ch.defaultCustomization,
            glooSkinId: 'gloo_obsidian',
            ...saved,
            hairStyleId: mappedHead,
            weaponId: legacyWeapon ?? ch.defaultCustomization.weaponId,
          };
        }
      }
    }

    const num = (v: unknown) =>
      typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0;

    const totalXpVal = num(parsed.totalXp);
    const computedLevel = calculateLevelFromXp(totalXpVal).level;
    const celebratedLevel =
      typeof parsed.celebratedLevel === 'number' &&
      Number.isFinite(parsed.celebratedLevel) &&
      parsed.celebratedLevel >= 1
        ? Math.min(computedLevel, Math.floor(parsed.celebratedLevel))
        : computedLevel;
    const rawPending = parsed.pendingLevelUp;
    const pendingLevelUp =
      rawPending &&
      typeof rawPending === 'object' &&
      typeof rawPending.fromLevel === 'number' &&
      typeof rawPending.toLevel === 'number' &&
      rawPending.toLevel > rawPending.fromLevel
        ? {
            fromLevel: Math.floor(rawPending.fromLevel),
            toLevel: Math.floor(rawPending.toLevel),
            rewardCoins: num(rawPending.rewardCoins),
            rewardGems: num(rawPending.rewardGems),
            achievedAt: num(rawPending.achievedAt) || Date.now(),
          }
        : null;

    return {
      playerId:
        typeof parsed.playerId === 'string' && parsed.playerId.trim()
          ? parsed.playerId
          : defaults.playerId,
      playerName:
        typeof parsed.playerName === 'string' && parsed.playerName.trim()
          ? parsed.playerName.trim().slice(0, 18)
          : defaults.playerName,
      avatarCharacterId: avatarId,
      selectedCharacterId: selectedId,
      totalXp: totalXpVal,
      celebratedLevel,
      pendingLevelUp,
      coins: num(parsed.coins),
      gems: num(parsed.gems),
      stats: {
        matchesPlayed: num(parsed.stats?.matchesPlayed),
        wins: num(parsed.stats?.wins),
        losses: num(parsed.stats?.losses),
        eliminations: num(parsed.stats?.eliminations),
        roomsCreated: num(parsed.stats?.roomsCreated),
        roomsJoined: num(parsed.stats?.roomsJoined),
        lootOpened: num(parsed.stats?.lootOpened),
        sniperBotsDefeated: num(parsed.stats?.sniperBotsDefeated),
        survivalMinutes: num(parsed.stats?.survivalMinutes),
        completedMissions: num(parsed.stats?.completedMissions),
        top10Finishes: num(parsed.stats?.top10Finishes),
        headshots: num(parsed.stats?.headshots),
      },
      ownedOutfits: Array.isArray(parsed.ownedOutfits)
        ? Array.from(
            new Set([
              'outfit_default',
              'hoodie_black',
              ...parsed.ownedOutfits.filter((x) => typeof x === 'string' && x !== 'tshirt_black'),
            ]),
          )
        : defaults.ownedOutfits,
      ownedHairstyles: Array.isArray(parsed.ownedHairstyles)
        ? Array.from(
            new Set([
              ...defaults.ownedHairstyles,
              ...parsed.ownedHairstyles
                .filter((x) => typeof x === 'string')
                .map((x) => legacyHeadMap[x] ?? x)
                .filter((x) => Boolean(HAIRSTYLE_MAP[x])),
            ]),
          )
        : defaults.ownedHairstyles,
      ownedWeapons: Array.isArray(parsed.ownedWeapons)
        ? Array.from(
            new Set([
              ...(defaults.ownedWeapons ?? []),
              ...parsed.ownedWeapons.filter((x) => typeof x === 'string'),
            ]),
          )
        : defaults.ownedWeapons,
      ownedBackpacks: Array.isArray(parsed.ownedBackpacks)
        ? (Array.from(
            new Set([
              ...(defaults.ownedBackpacks ?? []),
              ...parsed.ownedBackpacks.filter((x) => typeof x === 'string'),
            ]),
          ) as BackpackId[])
        : defaults.ownedBackpacks,
      ownedMelee: Array.isArray(parsed.ownedMelee)
        ? (Array.from(
            new Set([
              ...(defaults.ownedMelee ?? []),
              ...parsed.ownedMelee.filter((x) => typeof x === 'string'),
            ]),
          ) as MeleeId[])
        : defaults.ownedMelee,
      ownedSurfboards: Array.isArray(parsed.ownedSurfboards)
        ? (Array.from(
            new Set([
              ...(defaults.ownedSurfboards ?? []),
              ...parsed.ownedSurfboards.filter((x) => typeof x === 'string'),
            ]),
          ) as SurfboardId[])
        : defaults.ownedSurfboards,
      ownedEmotes: Array.isArray(parsed.ownedEmotes)
        ? (Array.from(
            new Set([
              ...(defaults.ownedEmotes ?? []),
              ...parsed.ownedEmotes.filter((x) => typeof x === 'string'),
            ]),
          ) as EmoteId[])
        : defaults.ownedEmotes,
      equippedBackpackId:
        typeof parsed.equippedBackpackId === 'string' && VAULT_ITEM_MAP[parsed.equippedBackpackId]
          ? (parsed.equippedBackpackId as BackpackId)
          : defaults.equippedBackpackId,
      equippedMeleeId:
        typeof parsed.equippedMeleeId === 'string' && VAULT_ITEM_MAP[parsed.equippedMeleeId]
          ? (parsed.equippedMeleeId as MeleeId)
          : defaults.equippedMeleeId,
      equippedSurfboardId:
        typeof parsed.equippedSurfboardId === 'string' && VAULT_ITEM_MAP[parsed.equippedSurfboardId]
          ? (parsed.equippedSurfboardId as SurfboardId)
          : defaults.equippedSurfboardId,
      equippedEmoteId:
        typeof parsed.equippedEmoteId === 'string' && VAULT_ITEM_MAP[parsed.equippedEmoteId]
          ? (parsed.equippedEmoteId as EmoteId)
          : defaults.equippedEmoteId,
      ownedGlooSkins: Array.isArray(parsed.ownedGlooSkins)
        ? (Array.from(
            new Set([
              'gloo_obsidian',
              'gloo_ivory',
              ...parsed.ownedGlooSkins.filter((x) => typeof x === 'string'),
            ]),
          ) as GlooWallSkinId[])
        : defaults.ownedGlooSkins,
      rewardPoints: num(parsed.rewardPoints),
      xpBoostUntil: num(parsed.xpBoostUntil),
      claimedMissionIds: Array.isArray(parsed.claimedMissionIds)
        ? parsed.claimedMissionIds.filter((x): x is string => typeof x === 'string')
        : [],
      claimedFreeFireRewards: Array.isArray(parsed.claimedFreeFireRewards)
        ? parsed.claimedFreeFireRewards.filter((x): x is string => typeof x === 'string')
        : [],
      dailyRewardLastClaimMs: num(parsed.dailyRewardLastClaimMs),
      dailyRewardStreak: num(parsed.dailyRewardStreak),
      weeklyRewardLastClaimMs: num(parsed.weeklyRewardLastClaimMs),
      ledger: Array.isArray(parsed.ledger) ? parsed.ledger.slice(0, 100) : [],
      matchHistory: Array.isArray(parsed.matchHistory) ? parsed.matchHistory.slice(0, 30) : [],
      customizations: mergedCustomizations,
      createdAt: num(parsed.createdAt) || defaults.createdAt,
      updatedAt: num(parsed.updatedAt) || defaults.updatedAt,
    };
  } catch {
    return createInitialPlayerProfile();
  }
}

function safeParseSettings(raw: string | null): AppSettings {
  if (!raw) return createInitialSettings();
  try {
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    const defaults = createInitialSettings();
    const clamp = (v: unknown, min: number, max: number, fallback: number) =>
      typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
    return {
      language: parsed.language === 'en' || parsed.language === 'ar' ? parsed.language : defaults.language,
      graphicsTier:
        parsed.graphicsTier === 'low' || parsed.graphicsTier === 'medium' || parsed.graphicsTier === 'high'
          ? parsed.graphicsTier
          : defaults.graphicsTier,
      shadowsEnabled:
        typeof parsed.shadowsEnabled === 'boolean' ? parsed.shadowsEnabled : defaults.shadowsEnabled,
      fogEnabled: typeof parsed.fogEnabled === 'boolean' ? parsed.fogEnabled : defaults.fogEnabled,
      reflectionsEnabled:
        typeof parsed.reflectionsEnabled === 'boolean'
          ? parsed.reflectionsEnabled
          : defaults.reflectionsEnabled,
      dynamicLightingEnabled:
        typeof parsed.dynamicLightingEnabled === 'boolean'
          ? parsed.dynamicLightingEnabled
          : defaults.dynamicLightingEnabled,
      autoRotateCharacter:
        typeof parsed.autoRotateCharacter === 'boolean'
          ? parsed.autoRotateCharacter
          : defaults.autoRotateCharacter,
      sfxEnabled: typeof parsed.sfxEnabled === 'boolean' ? parsed.sfxEnabled : defaults.sfxEnabled,
      sfxVolume: clamp(parsed.sfxVolume, 0, 1, defaults.sfxVolume),
      musicVolume: clamp(parsed.musicVolume, 0, 1, defaults.musicVolume),
      voiceVolume: clamp(parsed.voiceVolume, 0, 1, defaults.voiceVolume),
      weaponVolume: clamp(parsed.weaponVolume, 0, 1, defaults.weaponVolume ?? 0.85),
      footstepVolume: clamp(parsed.footstepVolume, 0, 1, defaults.footstepVolume ?? 0.75),
      ambientVolume: clamp(parsed.ambientVolume, 0, 1, defaults.ambientVolume ?? 0.55),
      teamVolume: clamp(parsed.teamVolume, 0, 1, defaults.teamVolume ?? 0.85),
      sensitivity: clamp(parsed.sensitivity, 0.3, 2.5, defaults.sensitivity),
      aimSensitivity: clamp(parsed.aimSensitivity, 0.2, 2.0, defaults.aimSensitivity),
      aimPrecision:
        parsed.aimPrecision === 'default' ||
        parsed.aimPrecision === 'precise_on_scope' ||
        parsed.aimPrecision === 'full_control'
          ? parsed.aimPrecision
          : defaults.aimPrecision,
      sensCamera: clamp(parsed.sensCamera, 0, 200, defaults.sensCamera ?? 80),
      sensGeneral: clamp(parsed.sensGeneral, 0, 200, defaults.sensGeneral),
      sensRedDot: clamp(parsed.sensRedDot, 0, 200, defaults.sensRedDot),
      sens2x: clamp(parsed.sens2x, 0, 200, defaults.sens2x),
      sens4x: clamp(parsed.sens4x, 0, 200, defaults.sens4x),
      sensSniper: clamp(parsed.sensSniper, 0, 200, defaults.sensSniper),
      sensFreeCam: clamp(parsed.sensFreeCam, 0, 200, defaults.sensFreeCam),
      autoPickup: typeof parsed.autoPickup === 'boolean' ? parsed.autoPickup : defaults.autoPickup,
      vibration: typeof parsed.vibration === 'boolean' ? parsed.vibration : defaults.vibration,
      voiceMode:
        parsed.voiceMode === 'off' ||
        parsed.voiceMode === 'listen' ||
        parsed.voiceMode === 'talk' ||
        parsed.voiceMode === 'both'
          ? parsed.voiceMode
          : defaults.voiceMode,
      handedness: parsed.handedness === 'left' ? 'left' : 'right',
      lanHostOverride: typeof parsed.lanHostOverride === 'string' ? parsed.lanHostOverride.slice(0, 64) : '',
      perfDiagnosticsEnabled: Boolean(parsed.perfDiagnosticsEnabled),
    };
  } catch {
    return createInitialSettings();
  }
}

type Listener = () => void;

class PlayerDataStore {
  private profile: PlayerProfile;
  private settings: AppSettings;
  private listeners = new Set<Listener>();

  constructor() {
    if (typeof window !== 'undefined') {
      const existingRaw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
      this.profile = safeParseProfile(existingRaw);
      if (!existingRaw) this.persistProfile();

      const existingSettingsRaw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
      this.settings = safeParseSettings(existingSettingsRaw);
      if (!existingSettingsRaw) this.persistSettings();

      window.addEventListener('storage', (e) => {
        if (e.key === PROFILE_STORAGE_KEY) {
          this.profile = safeParseProfile(e.newValue);
          this.emit();
        } else if (e.key === SETTINGS_STORAGE_KEY) {
          this.settings = safeParseSettings(e.newValue);
          this.emit();
        }
      });
    } else {
      this.profile = createInitialPlayerProfile();
      this.settings = createInitialSettings();
    }
  }

  private persistProfile(): void {
    try {
      window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(this.profile));
    } catch {
      // Handle storage quota / private mode safely
    }
  }

  private persistSettings(): void {
    try {
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(this.settings));
    } catch {
      // Handle storage quota / private mode safely
    }
  }

  private emit(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getProfile(): PlayerProfile {
    return this.profile;
  }

  public getSettings(): AppSettings {
    return this.settings;
  }

  private commitProfile(updater: (prev: PlayerProfile) => PlayerProfile): void {
    const next = updater(this.profile);
    this.profile = { ...next, updatedAt: Date.now() };
    this.persistProfile();
    this.emit();
  }

  public updateSettings(patch: Partial<AppSettings>): void {
    this.settings = { ...this.settings, ...patch };
    this.persistSettings();
    this.emit();
  }

  public resetSettingsToDefault(): void {
    this.settings = createInitialSettings();
    this.persistSettings();
    this.emit();
  }

  public setPlayerName(rawName: string): void {
    const cleaned = rawName.trim().slice(0, 18);
    if (!cleaned) return;
    this.commitProfile((prev) => ({ ...prev, playerName: cleaned }));
  }

  public setAvatarCharacter(characterId: CharacterId): void {
    if (!CHARACTER_MAP[characterId]) return;
    this.commitProfile((prev) => ({ ...prev, avatarCharacterId: characterId }));
  }

  public selectCharacter(characterId: CharacterId): void {
    if (!CHARACTER_MAP[characterId]) return;
    this.commitProfile((prev) => ({ ...prev, selectedCharacterId: characterId }));
  }

  public updateCharacterCustomization(
    characterId: CharacterId,
    patch: Partial<CharacterCustomization>,
  ): void {
    if (!CHARACTER_MAP[characterId]) return;
    this.commitProfile((prev) => ({
      ...prev,
      customizations: {
        ...prev.customizations,
        [characterId]: {
          ...prev.customizations[characterId],
          ...patch,
        },
      },
    }));
  }

  public resetCharacterCustomization(characterId: CharacterId): void {
    const def = CHARACTER_MAP[characterId];
    if (!def) return;
    this.commitProfile((prev) => ({
      ...prev,
      customizations: {
        ...prev.customizations,
        [characterId]: { ...def.defaultCustomization, glooSkinId: 'gloo_obsidian' },
      },
    }));
  }

  public recordRoomCreated(): void {
    this.commitProfile((prev) => ({
      ...prev,
      stats: { ...prev.stats, roomsCreated: prev.stats.roomsCreated + 1 },
    }));
  }

  public recordRoomJoined(): void {
    this.commitProfile((prev) => ({
      ...prev,
      stats: { ...prev.stats, roomsJoined: prev.stats.roomsJoined + 1 },
    }));
  }

  private buildLevelUpPatch(
    prev: PlayerProfile,
    nextTotalXp: number,
    now: number,
  ): {
    pendingLevelUp: PlayerProfile['pendingLevelUp'];
    bonusCoins: number;
    bonusGems: number;
    maxCoinsCap: number;
    extraLedger: BalanceTransaction[];
  } {
    const beforeLevel = calculateLevelFromXp(prev.totalXp).level;
    const afterInfo = calculateLevelFromXp(nextTotalXp);
    const afterLevel = afterInfo.level;
    if (afterLevel <= beforeLevel) {
      return {
        pendingLevelUp: prev.pendingLevelUp ?? null,
        bonusCoins: 0,
        bonusGems: 0,
        maxCoinsCap: afterInfo.maxCoinsCap,
        extraLedger: [],
      };
    }

    let bonusCoins = 0;
    let bonusGems = 0;
    for (let lvl = beforeLevel + 1; lvl <= afterLevel; lvl += 1) {
      bonusCoins += 250 + Math.min(450, lvl * 20);
      if (lvl % 5 === 0) {
        bonusGems += 10;
      }
    }
    const prevPending = prev.pendingLevelUp;
    const pendingLevelUp = prevPending
      ? {
          fromLevel: Math.min(prevPending.fromLevel, beforeLevel),
          toLevel: Math.max(prevPending.toLevel, afterLevel),
          rewardCoins: prevPending.rewardCoins + bonusCoins,
          rewardGems: prevPending.rewardGems + bonusGems,
          achievedAt: now,
        }
      : {
          fromLevel: beforeLevel,
          toLevel: afterLevel,
          rewardCoins: bonusCoins,
          rewardGems: bonusGems,
          achievedAt: now,
        };

    const extraLedger: BalanceTransaction[] = [
      {
        id: generateLocalId(),
        currency: 'coins',
        amount: bonusCoins,
        reason: `Level Up Bonus (Lv.${afterLevel})`,
        timestamp: now,
      },
    ];
    if (bonusGems > 0) {
      extraLedger.push({
        id: generateLocalId(),
        currency: 'gems',
        amount: bonusGems,
        reason: `Every-5-Level Diamond Milestone (Lv.${afterLevel})`,
        timestamp: now,
      });
    }

    return {
      pendingLevelUp,
      bonusCoins,
      bonusGems,
      maxCoinsCap: afterInfo.maxCoinsCap,
      extraLedger,
    };
  }

  public acknowledgePendingLevelUp(): void {
    this.commitProfile((prev) => {
      const currentLevel = calculateLevelFromXp(prev.totalXp).level;
      return {
        ...prev,
        celebratedLevel: currentLevel,
        pendingLevelUp: null,
      };
    });
  }

  /** Record a completed real 3D match result into stats, XP, Coins (G), ledger, and match history */
  public recordMatchResult(summary: MatchResultSummary): void {
    const won = summary.winningTeam === summary.playerTeam;
    const now = Date.now();
    const elims = Math.max(0, Math.floor(summary.eliminations));
    const top10Bonus = (summary.placementRank ?? (won ? 1 : 2)) <= 10 ? 10 : 0;
    const rawXp = elims * 8 + (won ? 40 : 15) + top10Bonus;
    const xpMult = (this.profile.xpBoostUntil ?? 0) > now ? 2 : 1;
    const finalXp = Math.min(summary.xpEarned > 0 ? Math.min(summary.xpEarned, rawXp + 25) : rawXp, 220) * xpMult;
    const coinsEarned = (won ? 200 : 80) + elims * 40;
    const gemsEarned = (won ? 5 : 2) + (elims >= 3 ? 2 : 0);
    const pointsEarned = (won ? 10 : 3) + elims * 2;

    const record: MatchHistoryRecord = {
      id: generateLocalId(),
      roomName: summary.roomName,
      mapId: summary.mapId,
      mode: summary.mode,
      playerTeam: summary.playerTeam,
      winningTeam: summary.winningTeam,
      alphaScore: summary.alphaScore,
      bravoScore: summary.bravoScore,
      eliminations: summary.eliminations,
      damageDealt: summary.damageDealt,
      xpEarned: finalXp,
      timestamp: now,
    };

    const ledgerEntries: BalanceTransaction[] = [];
    if (finalXp > 0) {
      ledgerEntries.push({
        id: generateLocalId(),
        currency: 'xp',
        amount: finalXp,
        reason: won
          ? `Match Victory (${summary.mode})${xpMult > 1 ? ' [2x Boost]' : ''}`
          : `Match Completed (${summary.mode})${xpMult > 1 ? ' [2x Boost]' : ''}`,
        timestamp: now,
      });
    }
    if (coinsEarned > 0) {
      ledgerEntries.push({
        id: generateLocalId(),
        currency: 'coins',
        amount: coinsEarned,
        reason: won
          ? `Victory Bonus +${elims} Elims (${summary.mode})`
          : `Match Reward +${elims} Elims (${summary.mode})`,
        timestamp: now,
      });
    }
    if (gemsEarned > 0) {
      ledgerEntries.push({
        id: generateLocalId(),
        currency: 'gems',
        amount: gemsEarned,
        reason: won ? `Match Victory Gems (${summary.mode})` : `Match Gems (${summary.mode})`,
        timestamp: now,
      });
    }

    this.commitProfile((prev) => {
      const nextTotalXp = prev.totalXp + finalXp;
      const lvlPatch = this.buildLevelUpPatch(prev, nextTotalXp, now);
      return {
        ...prev,
        totalXp: nextTotalXp,
        pendingLevelUp: lvlPatch.pendingLevelUp,
        coins: Math.min(lvlPatch.maxCoinsCap, prev.coins + coinsEarned + lvlPatch.bonusCoins),
        gems: prev.gems + gemsEarned + lvlPatch.bonusGems,
        rewardPoints: (prev.rewardPoints ?? 0) + pointsEarned,
        stats: {
          ...prev.stats,
          matchesPlayed: prev.stats.matchesPlayed + 1,
          wins: won ? prev.stats.wins + 1 : prev.stats.wins,
          losses: won ? prev.stats.losses : prev.stats.losses + 1,
          eliminations: prev.stats.eliminations + elims,
          lootOpened: (prev.stats.lootOpened ?? 0) + Math.max(0, Math.floor(summary.lootOpened ?? 0)),
          sniperBotsDefeated:
            (prev.stats.sniperBotsDefeated ?? 0) + Math.max(0, Math.floor(summary.sniperBotsDefeated ?? 0)),
          survivalMinutes:
            (prev.stats.survivalMinutes ?? 0) + Math.max(0, Math.floor(summary.survivalMinutes ?? 2)),
          top10Finishes: (prev.stats.top10Finishes ?? 0) + (top10Bonus > 0 ? 1 : 0),
          headshots: (prev.stats.headshots ?? 0) + Math.max(0, Math.floor(summary.headshots ?? 0)),
        },
        ledger: [...lvlPatch.extraLedger, ...ledgerEntries, ...prev.ledger].slice(0, 100),
        matchHistory: [record, ...prev.matchHistory].slice(0, 30),
      };
    });
  }

  public claimDailyReward(): { ok: boolean; error?: string; reward?: { coins: number; xp: number; points: number; day: number } } {
    const now = Date.now();
    const last = this.profile.dailyRewardLastClaimMs ?? 0;
    const dayMs = 86_400_000;
    if (now - last < dayMs) {
      return { ok: false, error: 'Already claimed today' };
    }
    const streak = now - last < dayMs * 2.2 ? ((this.profile.dailyRewardStreak ?? 0) % 7) + 1 : 1;
    const tier = DAILY_REWARD_SCHEDULE[streak - 1] ?? DAILY_REWARD_SCHEDULE[0];
    const xpMult = (this.profile.xpBoostUntil ?? 0) > now ? 2 : 1;
    const gainedXp = tier.xp * xpMult;
    this.commitProfile((prev) => {
      const nextTotalXp = prev.totalXp + gainedXp;
      const lvlPatch = this.buildLevelUpPatch(prev, nextTotalXp, now);
      return {
        ...prev,
        totalXp: nextTotalXp,
        pendingLevelUp: lvlPatch.pendingLevelUp,
        coins: Math.min(lvlPatch.maxCoinsCap, prev.coins + tier.coins + lvlPatch.bonusCoins),
        gems: prev.gems + lvlPatch.bonusGems,
        rewardPoints: (prev.rewardPoints ?? 0) + tier.points,
        dailyRewardLastClaimMs: now,
        dailyRewardStreak: streak,
        ledger: [
          ...lvlPatch.extraLedger,
          {
            id: generateLocalId(),
            currency: 'coins' as const,
            amount: tier.coins,
            reason: `Daily Login Reward (Day ${streak})`,
            timestamp: now,
          },
          ...prev.ledger,
        ].slice(0, 100),
      };
    });
    return { ok: true, reward: { coins: tier.coins, xp: gainedXp, points: tier.points, day: streak } };
  }

  public claimWeeklyReward(): { ok: boolean; error?: string; reward?: { coins: number; xp: number; points: number; gems: number } } {
    const now = Date.now();
    const last = this.profile.weeklyRewardLastClaimMs ?? 0;
    if (now - last < 7 * 86_400_000) {
      return { ok: false, error: 'Weekly reward not ready yet' };
    }
    const coins = 800;
    const xp = 350;
    const points = 40;
    const gems = 8;
    this.commitProfile((prev) => {
      const nextTotalXp = prev.totalXp + xp;
      const lvlPatch = this.buildLevelUpPatch(prev, nextTotalXp, now);
      return {
        ...prev,
        totalXp: nextTotalXp,
        pendingLevelUp: lvlPatch.pendingLevelUp,
        coins: Math.min(lvlPatch.maxCoinsCap, prev.coins + coins + lvlPatch.bonusCoins),
        gems: prev.gems + gems + lvlPatch.bonusGems,
        rewardPoints: (prev.rewardPoints ?? 0) + points,
        weeklyRewardLastClaimMs: now,
        ledger: [
          ...lvlPatch.extraLedger,
          {
            id: generateLocalId(),
            currency: 'coins' as const,
            amount: coins,
            reason: 'Weekly Reward Bonus',
            timestamp: now,
          },
          ...prev.ledger,
        ].slice(0, 100),
      };
    });
    return { ok: true, reward: { coins, xp, points, gems } };
  }

  public claimMission(missionId: string): { ok: boolean; error?: string } {
    const m = MISSIONS_CATALOG.find((x) => x.id === missionId);
    if (!m) return { ok: false, error: 'Mission not found' };
    const claimed = this.profile.claimedMissionIds ?? [];
    if (claimed.includes(missionId)) return { ok: false, error: 'Already claimed' };
    if (getMissionProgress(m, this.profile.stats) < m.target) {
      return { ok: false, error: 'Mission not yet complete' };
    }
    const now = Date.now();
    const xpMult = (this.profile.xpBoostUntil ?? 0) > now ? 2 : 1;
    const xpGain = m.rewardXp * xpMult;
    this.commitProfile((prev) => {
      const nextTotalXp = prev.totalXp + xpGain;
      const lvlPatch = this.buildLevelUpPatch(prev, nextTotalXp, now);
      return {
        ...prev,
        totalXp: nextTotalXp,
        pendingLevelUp: lvlPatch.pendingLevelUp,
        coins: Math.min(lvlPatch.maxCoinsCap, prev.coins + m.rewardCoins + lvlPatch.bonusCoins),
        gems: prev.gems + lvlPatch.bonusGems,
        rewardPoints: (prev.rewardPoints ?? 0) + m.rewardPoints,
        claimedMissionIds: [...(prev.claimedMissionIds ?? []), missionId],
        stats: {
          ...prev.stats,
          completedMissions: (prev.stats.completedMissions ?? 0) + 1,
        },
        ledger: [
          ...lvlPatch.extraLedger,
          {
            id: generateLocalId(),
            currency: 'xp' as const,
            amount: xpGain,
            reason: `Mission Completed: ${m.titleEn}`,
            timestamp: now,
          },
          ...prev.ledger,
        ].slice(0, 100),
      };
    });
    return { ok: true };
  }

  public purchaseDailyDeal(deal: DailyDealDef): { ok: boolean; error?: string } {
    if (deal.priceCoins > 0 && this.profile.coins < deal.priceCoins) {
      return { ok: false, error: 'Insufficient coins' };
    }
    const curPts = this.profile.rewardPoints ?? 0;
    if (deal.pricePoints > 0 && curPts < deal.pricePoints) {
      return { ok: false, error: 'Insufficient reward points' };
    }
    const now = Date.now();
    const levelInfo = calculateLevelFromXp(this.profile.totalXp);
    this.commitProfile((prev) => {
      const nextBoost = deal.durationMs
        ? Math.max(prev.xpBoostUntil ?? now, now) + deal.durationMs
        : prev.xpBoostUntil;
      return {
        ...prev,
        coins: Math.min(levelInfo.maxCoinsCap, prev.coins - deal.priceCoins + (deal.grantCoins ?? 0)),
        gems: prev.gems + (deal.grantGems ?? 0),
        rewardPoints: (prev.rewardPoints ?? 0) - deal.pricePoints + (deal.grantPoints ?? 0),
        xpBoostUntil: nextBoost,
        ledger: [
          {
            id: generateLocalId(),
            currency: (deal.pricePoints > 0 ? 'gems' : 'coins') as CurrencyType,
            amount: deal.pricePoints > 0 ? -deal.pricePoints : -deal.priceCoins,
            reason: `Daily Deal: ${deal.titleEn}`,
            timestamp: now,
          },
          ...prev.ledger,
        ].slice(0, 100),
      };
    });
    return { ok: true };
  }

  public applyBalanceTransaction(
    currency: CurrencyType | 'xp',
    amount: number,
    reason: string,
  ): { ok: boolean; error?: string } {
    if (!Number.isFinite(amount) || amount === 0) {
      return { ok: false, error: 'Invalid transaction amount' };
    }
    const intAmount = Math.trunc(amount);
    if (currency === 'coins' && this.profile.coins + intAmount < 0) {
      return { ok: false, error: 'Insufficient coins' };
    }
    if (currency === 'gems' && this.profile.gems + intAmount < 0) {
      return { ok: false, error: 'Insufficient gems' };
    }
    if (currency === 'xp' && intAmount < 0) {
      return { ok: false, error: 'XP cannot decrease' };
    }

    const now = Date.now();
    const tx: BalanceTransaction = {
      id: generateLocalId(),
      currency,
      amount: intAmount,
      reason,
      timestamp: now,
    };

    this.commitProfile((prev) => {
      const nextTotalXp = currency === 'xp' ? prev.totalXp + intAmount : prev.totalXp;
      const lvlPatch =
        currency === 'xp'
          ? this.buildLevelUpPatch(prev, nextTotalXp, now)
          : {
              pendingLevelUp: prev.pendingLevelUp ?? null,
              bonusCoins: 0,
              bonusGems: 0,
              maxCoinsCap: calculateLevelFromXp(prev.totalXp).maxCoinsCap,
              extraLedger: [],
            };
      return {
        ...prev,
        coins: (currency === 'coins' ? prev.coins + intAmount : prev.coins) + lvlPatch.bonusCoins,
        gems: (currency === 'gems' ? prev.gems + intAmount : prev.gems) + lvlPatch.bonusGems,
        totalXp: nextTotalXp,
        pendingLevelUp: lvlPatch.pendingLevelUp,
        ledger: [...lvlPatch.extraLedger, tx, ...prev.ledger].slice(0, 100),
      };
    });
    return { ok: true };
  }

  public purchaseOutfit(outfitId: string): { ok: boolean; error?: string } {
    const item = OUTFIT_MAP[outfitId];
    if (!item) return { ok: false, error: 'Outfit not found' };
    if (this.profile.ownedOutfits.includes(outfitId)) return { ok: true };
    if (item.priceCoins > 0 && this.profile.coins < item.priceCoins) {
      return { ok: false, error: 'Insufficient coins' };
    }
    if (item.priceGems > 0 && this.profile.gems < item.priceGems) {
      return { ok: false, error: 'Insufficient gems' };
    }

    this.commitProfile((prev) => ({
      ...prev,
      coins: prev.coins - item.priceCoins,
      gems: prev.gems - item.priceGems,
      ownedOutfits: [...prev.ownedOutfits, outfitId],
    }));
    return { ok: true };
  }

  public purchaseHairstyle(hairId: string): { ok: boolean; error?: string } {
    const item = HAIRSTYLE_MAP[hairId];
    if (!item) return { ok: false, error: 'Hairstyle not found' };
    if (this.profile.ownedHairstyles.includes(hairId)) return { ok: true };
    const priceCoins = Math.max(0, Math.floor(item.priceCoins ?? 0));
    const priceGems = Math.max(0, Math.floor(item.priceGems ?? 0));
    if (priceCoins > 0 && this.profile.coins < priceCoins) {
      return { ok: false, error: 'Insufficient coins' };
    }
    if (priceGems > 0 && this.profile.gems < priceGems) {
      return { ok: false, error: 'Insufficient gems' };
    }

    this.commitProfile((prev) => ({
      ...prev,
      coins: Math.max(0, prev.coins - priceCoins),
      gems: Math.max(0, prev.gems - priceGems),
      ownedHairstyles: [...prev.ownedHairstyles, hairId],
    }));
    return { ok: true };
  }

  public purchaseGlooSkin(skinId: GlooWallSkinId): { ok: boolean; error?: string } {
    const skin = GLOO_WALL_SKINS.find((s) => s.id === skinId);
    if (!skin) return { ok: false, error: 'Gloo Wall skin not found' };
    const owned = this.profile.ownedGlooSkins ?? ['gloo_obsidian', 'gloo_ivory'];
    if (owned.includes(skinId)) return { ok: true };
    const priceCoins = Math.max(0, Math.floor(skin.priceCoins ?? 0));
    const priceGems = Math.max(0, Math.floor(skin.priceGems ?? 0));
    if (priceCoins > 0 && this.profile.coins < priceCoins) {
      return { ok: false, error: 'Insufficient coins' };
    }
    if (priceGems > 0 && this.profile.gems < priceGems) {
      return { ok: false, error: 'Insufficient gems' };
    }
    const now = Date.now();
    const txList: BalanceTransaction[] = [];
    if (priceCoins > 0) {
      txList.push({
        id: generateLocalId(),
        currency: 'coins',
        amount: -priceCoins,
        reason: `Gloo Shield: ${skin.nameEn}`,
        timestamp: now,
      });
    }
    if (priceGems > 0) {
      txList.push({
        id: generateLocalId(),
        currency: 'gems',
        amount: -priceGems,
        reason: `Rare Gloo Shield: ${skin.nameEn}`,
        timestamp: now,
      });
    }
    this.commitProfile((prev) => ({
      ...prev,
      coins: Math.max(0, prev.coins - priceCoins),
      gems: Math.max(0, prev.gems - priceGems),
      ownedGlooSkins: Array.from(new Set([...(prev.ownedGlooSkins ?? ['gloo_obsidian', 'gloo_ivory']), skinId])),
      ledger: [...txList, ...prev.ledger].slice(0, 100),
    }));
    return { ok: true };
  }

  public claimFreeFireReward(rewardId: string): { ok: boolean; error?: string } {
    const def = FREE_FIRE_REWARDS_CATALOG.find((r) => r.id === rewardId);
    if (!def) return { ok: false, error: 'Reward not found' };
    const claimed = this.profile.claimedFreeFireRewards ?? [];
    if (claimed.includes(rewardId)) return { ok: false, error: 'Already claimed' };
    const levelInfo = calculateLevelFromXp(this.profile.totalXp);
    const status = isFreeFireRewardUnlocked(def, levelInfo.level, this.profile.stats);
    if (!status.unlocked) return { ok: false, error: 'Requirement not reached' };
    const now = Date.now();
    this.commitProfile((prev) => {
      const nextGloo = def.unlockGlooSkinId
        ? Array.from(new Set([...(prev.ownedGlooSkins ?? ['gloo_obsidian', 'gloo_ivory']), def.unlockGlooSkinId as GlooWallSkinId]))
        : prev.ownedGlooSkins;
      const extra: BalanceTransaction[] = [];
      if (def.coins > 0) {
        extra.push({ id: generateLocalId(), currency: 'coins', amount: def.coins, reason: def.titleEn, timestamp: now });
      }
      if (def.gems > 0) {
        extra.push({ id: generateLocalId(), currency: 'gems', amount: def.gems, reason: def.titleEn, timestamp: now });
      }
      return {
        ...prev,
        coins: Math.min(calculateLevelFromXp(prev.totalXp).maxCoinsCap, prev.coins + def.coins),
        gems: prev.gems + def.gems,
        rewardPoints: (prev.rewardPoints ?? 0) + def.points,
        ownedGlooSkins: nextGloo,
        claimedFreeFireRewards: [...(prev.claimedFreeFireRewards ?? []), rewardId],
        ledger: [...extra, ...prev.ledger].slice(0, 100),
      };
    });
    return { ok: true };
  }

  public claimAllFreeFireRewards(): { ok: boolean; count: number; coins: number; gems: number } {
    const levelInfo = calculateLevelFromXp(this.profile.totalXp);
    const claimedSet = new Set(this.profile.claimedFreeFireRewards ?? []);
    const ready = FREE_FIRE_REWARDS_CATALOG.filter(
      (r) => !claimedSet.has(r.id) && isFreeFireRewardUnlocked(r, levelInfo.level, this.profile.stats).unlocked,
    );
    if (ready.length === 0) return { ok: false, count: 0, coins: 0, gems: 0 };
    let totalCoins = 0;
    let totalGems = 0;
    let totalPoints = 0;
    const unlockGloo: GlooWallSkinId[] = [];
    for (const r of ready) {
      totalCoins += r.coins;
      totalGems += r.gems;
      totalPoints += r.points;
      if (r.unlockGlooSkinId) unlockGloo.push(r.unlockGlooSkinId as GlooWallSkinId);
    }
    const now = Date.now();
    this.commitProfile((prev) => ({
      ...prev,
      coins: Math.min(calculateLevelFromXp(prev.totalXp).maxCoinsCap, prev.coins + totalCoins),
      gems: prev.gems + totalGems,
      rewardPoints: (prev.rewardPoints ?? 0) + totalPoints,
      ownedGlooSkins: Array.from(new Set([...(prev.ownedGlooSkins ?? ['gloo_obsidian', 'gloo_ivory']), ...unlockGloo])),
      claimedFreeFireRewards: [...(prev.claimedFreeFireRewards ?? []), ...ready.map((r) => r.id)],
      ledger: [
        {
          id: generateLocalId(),
          currency: (totalGems > 0 ? 'gems' : 'coins') as CurrencyType,
          amount: totalGems > 0 ? totalGems : totalCoins,
          reason: `Claimed ${ready.length} Rewards`,
          timestamp: now,
        },
        ...prev.ledger,
      ].slice(0, 100),
    }));
    return { ok: true, count: ready.length, coins: totalCoins, gems: totalGems };
  }

  public purchaseDiamondExchange(bundleId: string): { ok: boolean; error?: string } {
    const bundle = DIAMOND_EXCHANGE_BUNDLES.find((b) => b.id === bundleId);
    if (!bundle) return { ok: false, error: 'Bundle not found' };
    if (bundle.unlockGlooSkinId) {
      const owned = this.profile.ownedGlooSkins ?? ['gloo_obsidian', 'gloo_ivory'];
      if (owned.includes(bundle.unlockGlooSkinId as GlooWallSkinId)) {
        return { ok: false, error: 'Already owned' };
      }
    }
    if (this.profile.gems < bundle.costGems) {
      return { ok: false, error: 'Insufficient gems' };
    }
    const now = Date.now();
    this.commitProfile((prev) => {
      const nextBoost = bundle.xpBoostMs
        ? Math.max(prev.xpBoostUntil ?? now, now) + bundle.xpBoostMs
        : prev.xpBoostUntil;
      return {
        ...prev,
        gems: Math.max(0, prev.gems - bundle.costGems),
        coins: Math.min(calculateLevelFromXp(prev.totalXp).maxCoinsCap, prev.coins + (bundle.grantCoins ?? 0)),
        rewardPoints: (prev.rewardPoints ?? 0) + (bundle.grantPoints ?? 0),
        xpBoostUntil: nextBoost,
        ownedGlooSkins: bundle.unlockGlooSkinId
          ? Array.from(new Set([...(prev.ownedGlooSkins ?? ['gloo_obsidian', 'gloo_ivory']), bundle.unlockGlooSkinId as GlooWallSkinId]))
          : prev.ownedGlooSkins,
        ledger: [
          {
            id: generateLocalId(),
            currency: 'gems' as CurrencyType,
            amount: -bundle.costGems,
            reason: `Diamond Exchange: ${bundle.titleEn}`,
            timestamp: now,
          },
          ...prev.ledger,
        ].slice(0, 100),
      };
    });
    return { ok: true };
  }

  public purchaseWeapon(weaponId: string): { ok: boolean; error?: string } {
    const w = SELECTABLE_WEAPON_MAP[weaponId as keyof typeof SELECTABLE_WEAPON_MAP];
    if (!w || w.id === 'none') return { ok: false, error: 'Weapon not found' };
    const owned = this.profile.ownedWeapons ?? [];
    if (owned.includes(weaponId)) return { ok: true };
    const priceCoins = w.priceCoins ?? 0;
    const priceGems = w.priceGems ?? 0;
    if (priceCoins > 0 && this.profile.coins < priceCoins) {
      return { ok: false, error: 'Insufficient coins' };
    }
    if (priceGems > 0 && this.profile.gems < priceGems) {
      return { ok: false, error: 'Insufficient gems' };
    }
    const now = Date.now();
    const txList: BalanceTransaction[] = [];
    if (priceCoins > 0) {
      txList.push({
        id: generateLocalId(),
        currency: 'coins',
        amount: -priceCoins,
        reason: `Purchased Weapon: ${w.nameEn}`,
        timestamp: now,
      });
    }
    if (priceGems > 0) {
      txList.push({
        id: generateLocalId(),
        currency: 'gems',
        amount: -priceGems,
        reason: `Purchased Rare Weapon: ${w.nameEn}`,
        timestamp: now,
      });
    }
    this.commitProfile((prev) => ({
      ...prev,
      coins: prev.coins - priceCoins,
      gems: prev.gems - priceGems,
      ownedWeapons: [...(prev.ownedWeapons ?? []), weaponId],
      ledger: [...txList, ...prev.ledger].slice(0, 100),
    }));
    return { ok: true };
  }

  public purchaseVaultItem(itemId: string): { ok: boolean; error?: string } {
    const item = VAULT_ITEM_MAP[itemId];
    if (!item) return { ok: false, error: 'Item not found' };
    const fieldMap: Record<VaultCategory, keyof PlayerProfile> = {
      backpacks: 'ownedBackpacks',
      melee: 'ownedMelee',
      surfboards: 'ownedSurfboards',
      emotes: 'ownedEmotes',
    };
    const key = fieldMap[item.category];
    const currentOwned = (this.profile[key] as string[] | undefined) ?? [];
    if (currentOwned.includes(itemId)) {
      this.equipVaultItem(item.category, itemId);
      return { ok: true };
    }
    if (item.priceCoins > 0 && this.profile.coins < item.priceCoins) {
      return { ok: false, error: 'Insufficient coins' };
    }
    if (item.priceGems > 0 && this.profile.gems < item.priceGems) {
      return { ok: false, error: 'Insufficient gems' };
    }
    this.commitProfile((prev) => {
      const nextList = Array.from(new Set([...((prev[key] as string[] | undefined) ?? []), itemId]));
      const equipPatch: Partial<PlayerProfile> =
        item.category === 'backpacks'
          ? { equippedBackpackId: itemId as BackpackId }
          : item.category === 'melee'
            ? { equippedMeleeId: itemId as MeleeId }
            : item.category === 'surfboards'
              ? { equippedSurfboardId: itemId as SurfboardId }
              : { equippedEmoteId: itemId as EmoteId };
      return {
        ...prev,
        coins: prev.coins - item.priceCoins,
        gems: prev.gems - item.priceGems,
        [key]: nextList,
        ...equipPatch,
      };
    });
    return { ok: true };
  }

  public equipVaultItem(category: VaultCategory, itemId: string): void {
    const item = VAULT_ITEM_MAP[itemId];
    if (!item || item.category !== category) return;
    this.commitProfile((prev) => {
      if (category === 'backpacks') return { ...prev, equippedBackpackId: itemId as BackpackId };
      if (category === 'melee') return { ...prev, equippedMeleeId: itemId as MeleeId };
      if (category === 'surfboards') return { ...prev, equippedSurfboardId: itemId as SurfboardId };
      return { ...prev, equippedEmoteId: itemId as EmoteId };
    });
  }

  public resetAll(): void {
    this.profile = createInitialPlayerProfile();
    this.settings = createInitialSettings();
    this.persistProfile();
    this.persistSettings();
    this.emit();
  }
}

export const playerDataStore = new PlayerDataStore();

export function usePlayerData() {
  const [profile, setProfile] = useState<PlayerProfile>(() => playerDataStore.getProfile());
  const [settings, setSettings] = useState<AppSettings>(() => playerDataStore.getSettings());

  useEffect(() => {
    return playerDataStore.subscribe(() => {
      setProfile(playerDataStore.getProfile());
      setSettings(playerDataStore.getSettings());
    });
  }, []);

  return { profile, settings, store: playerDataStore };
}
