import { preloadCoreAnimations, preloadWeaponGlb } from '../characters/rigController';
import { SELECTABLE_WEAPON_MAP } from '../data/characters';
import { WeaponSlotId } from '../types/lobby';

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
 * Lightweight idle warmup: preloads only core combat animations and the player's
 * currently equipped weapon so 3–4 GB RAM phones stay responsive on startup.
 */
export function startBackgroundAssetPreload(equippedWeaponId?: WeaponSlotId): void {
  if (preloadStarted || typeof window === 'undefined') return;
  preloadStarted = true;

  runWhenIdle(() => {
    void preloadCoreAnimations();
  }, 800);

  const equippedUrl =
    equippedWeaponId && equippedWeaponId !== 'none'
      ? SELECTABLE_WEAPON_MAP[equippedWeaponId]?.modelUrl
      : undefined;
  if (equippedUrl) {
    window.setTimeout(() => {
      runWhenIdle(() => {
        void preloadWeaponGlb(equippedUrl);
      }, 200);
    }, 1400);
  }
}
