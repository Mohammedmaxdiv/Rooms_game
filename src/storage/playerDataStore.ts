import { useEffect, useState } from 'react';
import { CHARACTERS, CHARACTER_MAP, HAIRSTYLE_MAP, OUTFIT_MAP } from '../data/characters';
import {
  AppSettings,
  BalanceTransaction,
  CharacterCustomization,
  CharacterId,
  CurrencyType,
  PlayerProfile,
} from '../types/lobby';

const PROFILE_STORAGE_KEY = 'room_games_player_profile_v3';
const SETTINGS_STORAGE_KEY = 'room_games_settings_v3';

function buildDefaultCustomizations(): Record<CharacterId, CharacterCustomization> {
  const result = {} as Record<CharacterId, CharacterCustomization>;
  for (const ch of CHARACTERS) {
    result[ch.id] = { ...ch.defaultCustomization };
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
    avatarCharacterId: 'soldier_alpha',
    selectedCharacterId: 'soldier_alpha',
    totalXp: 0, // Dynamic: starts at 0 -> calculated level is Lv.1
    coins: 0, // Honest zero starting balance (no fake 5,000!)
    gems: 0, // Honest zero starting balance (no fake 100!)
    stats: {
      matchesPlayed: 0,
      wins: 0,
      losses: 0,
      eliminations: 0,
      roomsCreated: 0,
      roomsJoined: 0,
    },
    ownedOutfits: ['outfit_default', 'hoodie_black', 'tshirt_black'],
    ownedHairstyles: ['hair_default', 'hair_silver'],
    ledger: [],
    customizations: buildDefaultCustomizations(),
    createdAt: now,
    updatedAt: now,
  };
}

export function createInitialSettings(): AppSettings {
  return {
    language: 'ar',
    graphicsTier: 'medium',
    autoRotateCharacter: false,
    sfxEnabled: true,
  };
}

function safeParseProfile(raw: string | null): PlayerProfile {
  if (!raw) return createInitialPlayerProfile();
  try {
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    const defaults = createInitialPlayerProfile();
    const selectedId: CharacterId =
      parsed.selectedCharacterId && CHARACTER_MAP[parsed.selectedCharacterId]
        ? parsed.selectedCharacterId
        : defaults.selectedCharacterId;
    const avatarId: CharacterId =
      parsed.avatarCharacterId && CHARACTER_MAP[parsed.avatarCharacterId]
        ? parsed.avatarCharacterId
        : selectedId;

    const mergedCustomizations = buildDefaultCustomizations();
    if (parsed.customizations && typeof parsed.customizations === 'object') {
      for (const ch of CHARACTERS) {
        const saved = parsed.customizations[ch.id];
        if (saved && typeof saved === 'object') {
          mergedCustomizations[ch.id] = {
            ...ch.defaultCustomization,
            ...saved,
          };
        }
      }
    }

    const num = (v: unknown) =>
      typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0;

    return {
      playerId: typeof parsed.playerId === 'string' && parsed.playerId.trim() ? parsed.playerId : defaults.playerId,
      playerName:
        typeof parsed.playerName === 'string' && parsed.playerName.trim()
          ? parsed.playerName.trim().slice(0, 18)
          : defaults.playerName,
      avatarCharacterId: avatarId,
      selectedCharacterId: selectedId,
      totalXp: num(parsed.totalXp),
      coins: num(parsed.coins),
      gems: num(parsed.gems),
      stats: {
        matchesPlayed: num(parsed.stats?.matchesPlayed),
        wins: num(parsed.stats?.wins),
        losses: num(parsed.stats?.losses),
        eliminations: num(parsed.stats?.eliminations),
        roomsCreated: num(parsed.stats?.roomsCreated),
        roomsJoined: num(parsed.stats?.roomsJoined),
      },
      ownedOutfits: Array.isArray(parsed.ownedOutfits)
        ? Array.from(new Set(['outfit_default', 'hoodie_black', 'tshirt_black', ...parsed.ownedOutfits.filter((x) => typeof x === 'string')]))
        : defaults.ownedOutfits,
      ownedHairstyles: Array.isArray(parsed.ownedHairstyles)
        ? Array.from(new Set(['hair_default', 'hair_silver', ...parsed.ownedHairstyles.filter((x) => typeof x === 'string')]))
        : defaults.ownedHairstyles,
      ledger: Array.isArray(parsed.ledger) ? parsed.ledger.slice(0, 100) : [],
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
    return {
      language: parsed.language === 'en' || parsed.language === 'ar' ? parsed.language : defaults.language,
      graphicsTier:
        parsed.graphicsTier === 'low' || parsed.graphicsTier === 'medium' || parsed.graphicsTier === 'high'
          ? parsed.graphicsTier
          : defaults.graphicsTier,
      autoRotateCharacter:
        typeof parsed.autoRotateCharacter === 'boolean'
          ? parsed.autoRotateCharacter
          : defaults.autoRotateCharacter,
      sfxEnabled: typeof parsed.sfxEnabled === 'boolean' ? parsed.sfxEnabled : defaults.sfxEnabled,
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
        [characterId]: { ...def.defaultCustomization },
      },
    }));
  }

  /** Real activity ledger mutations only (never fabricated on startup) */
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

    const tx: BalanceTransaction = {
      id: generateLocalId(),
      currency,
      amount: intAmount,
      reason,
      timestamp: Date.now(),
    };

    this.commitProfile((prev) => ({
      ...prev,
      coins: currency === 'coins' ? prev.coins + intAmount : prev.coins,
      gems: currency === 'gems' ? prev.gems + intAmount : prev.gems,
      totalXp: currency === 'xp' ? prev.totalXp + intAmount : prev.totalXp,
      ledger: [tx, ...prev.ledger].slice(0, 100),
    }));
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

    const now = Date.now();
    const txs: BalanceTransaction[] = [];
    if (item.priceCoins > 0) {
      txs.push({
        id: generateLocalId(),
        currency: 'coins',
        amount: -item.priceCoins,
        reason: `Purchase outfit: ${item.nameEn}`,
        timestamp: now,
      });
    }
    if (item.priceGems > 0) {
      txs.push({
        id: generateLocalId(),
        currency: 'gems',
        amount: -item.priceGems,
        reason: `Purchase outfit: ${item.nameEn}`,
        timestamp: now,
      });
    }

    this.commitProfile((prev) => ({
      ...prev,
      coins: prev.coins - item.priceCoins,
      gems: prev.gems - item.priceGems,
      ownedOutfits: [...prev.ownedOutfits, outfitId],
      ledger: [...txs, ...prev.ledger].slice(0, 100),
    }));
    return { ok: true };
  }

  public purchaseHairstyle(hairId: string): { ok: boolean; error?: string } {
    const item = HAIRSTYLE_MAP[hairId];
    if (!item) return { ok: false, error: 'Hairstyle not found' };
    if (this.profile.ownedHairstyles.includes(hairId)) return { ok: true };
    if (item.priceCoins > 0 && this.profile.coins < item.priceCoins) {
      return { ok: false, error: 'Insufficient coins' };
    }

    const tx: BalanceTransaction = {
      id: generateLocalId(),
      currency: 'coins',
      amount: -item.priceCoins,
      reason: `Purchase hairstyle: ${item.nameEn}`,
      timestamp: Date.now(),
    };

    this.commitProfile((prev) => ({
      ...prev,
      coins: prev.coins - item.priceCoins,
      ownedHairstyles: [...prev.ownedHairstyles, hairId],
      ledger: item.priceCoins > 0 ? [tx, ...prev.ledger].slice(0, 100) : prev.ledger,
    }));
    return { ok: true };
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
