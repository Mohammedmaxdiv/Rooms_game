import { preloadCharacterModel, preloadCoreAnimations, preloadWeaponGlb } from '../characters/rigController';
import { SELECTABLE_WEAPON_MAP } from '../data/characters';
import { CharacterId, WeaponSlotId } from '../types/lobby';

let preloadStarted = false;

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
 * Lightweight idle warmup: preloads core combat animations and character models
 * so match start is instantaneous without delay on low/mid-spec phones.
 */
export function startBackgroundAssetPreload(
  equippedWeaponId?: WeaponSlotId,
  selectedCharacterId?: CharacterId,
): void {
  if (preloadStarted || typeof window === 'undefined') return;
  preloadStarted = true;

  runWhenIdle(() => {
    void preloadCoreAnimations();
    if (selectedCharacterId) {
      void preloadCharacterModel(selectedCharacterId);
    }
    void preloadCharacterModel('swat_ops');
    void preloadCharacterModel('alex_hunter');
    void preloadCharacterModel('hayabusa_x');
    void preloadCharacterModel('hana_samurai');
    void preloadCharacterModel('iron_daimyo');
  }, 150);

  window.setTimeout(() => {
    runWhenIdle(() => {
      void preloadCharacterModel('rohan_cyber');
      void preloadCharacterModel('akira_crimson');
    }, 150);
  }, 900);

  const equippedUrl =
    equippedWeaponId && equippedWeaponId !== 'none'
      ? SELECTABLE_WEAPON_MAP[equippedWeaponId]?.modelUrl
      : undefined;
  if (equippedUrl) {
    window.setTimeout(() => {
      runWhenIdle(() => {
        void preloadWeaponGlb(equippedUrl);
      }, 100);
    }, 600);
  }
}
