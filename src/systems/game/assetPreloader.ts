import { SELECTABLE_WEAPON_MAP } from '../../data/characters/characters';
import { CharacterId, MapId, WeaponSlotId } from '../../shared/types/lobby';
import { preloadCharacterModel, preloadCoreAnimations, preloadWeaponGlb } from '../player/rigController';
import { isProceduralWeaponUrl } from '../weapons/luxuryWeaponBuilder';

let lobbyPreloadStarted = false;
const preloadedCharacters = new Set<CharacterId>();
const preloadedWeapons = new Set<string>();

function runWhenIdle(fn: () => void, fallbackMs: number): void {
  const win = window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout?: number }) => number;
  };
  if (typeof win.requestIdleCallback === 'function') {
    win.requestIdleCallback(fn, { timeout: fallbackMs + 600 });
  } else {
    window.setTimeout(fn, fallbackMs);
  }
}

/**
 * Lobby boot preload (Addressables-style):
 * Loads ONLY core animations, the player's selected character, and their equipped weapon.
 * Other characters and weapons are loaded strictly on demand when entering a room/match.
 */
export function startBackgroundAssetPreload(
  equippedWeaponId?: WeaponSlotId,
  selectedCharacterId?: CharacterId,
): void {
  if (lobbyPreloadStarted || typeof window === 'undefined') return;
  lobbyPreloadStarted = true;

  runWhenIdle(() => {
    void preloadCoreAnimations();
    if (selectedCharacterId && !preloadedCharacters.has(selectedCharacterId)) {
      preloadedCharacters.add(selectedCharacterId);
      void preloadCharacterModel(selectedCharacterId);
    }
  }, 150);

  const equippedUrl =
    equippedWeaponId && equippedWeaponId !== 'none'
      ? SELECTABLE_WEAPON_MAP[equippedWeaponId]?.modelUrl
      : undefined;
  if (equippedUrl && !isProceduralWeaponUrl(equippedUrl) && !preloadedWeapons.has(equippedUrl)) {
    window.setTimeout(() => {
      runWhenIdle(() => {
        preloadedWeapons.add(equippedUrl);
        void preloadWeaponGlb(equippedUrl);
      }, 100);
    }, 500);
  }
}

/**
 * Scoped match/room preload:
 * Downloads ONLY the unique characters and weapons required by the active room/map.
 */
export async function preloadMatchAssets(opts: {
  mapId?: MapId;
  characterIds: CharacterId[];
  weaponUrls?: string[];
}): Promise<void> {
  if (typeof window === 'undefined') return;
  const tasks: Promise<unknown>[] = [preloadCoreAnimations()];

  const uniqueChars = Array.from(new Set(opts.characterIds));
  for (const id of uniqueChars) {
    if (!preloadedCharacters.has(id)) {
      preloadedCharacters.add(id);
      tasks.push(preloadCharacterModel(id));
    }
  }

  for (const url of new Set(opts.weaponUrls ?? [])) {
    if (url && !isProceduralWeaponUrl(url) && !preloadedWeapons.has(url)) {
      preloadedWeapons.add(url);
      tasks.push(preloadWeaponGlb(url));
    }
  }

  await Promise.allSettled(tasks);
}
