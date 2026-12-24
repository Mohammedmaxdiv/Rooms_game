import { preloadCoreAnimations, preloadWeaponGlb } from '../characters/rigController';
import { SELECTABLE_WEAPONS } from '../data/characters';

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
 * Gently warms Mixamo combat animations and local weapon GLBs during idle time
 * after the lobby mounts so Customize, Inventory, Store, and Match open instantaneously.
 */
export function startBackgroundAssetPreload(): void {
  if (preloadStarted || typeof window === 'undefined') return;
  preloadStarted = true;

  runWhenIdle(() => {
    void preloadCoreAnimations();
  }, 600);

  const uniqueUrls = Array.from(
    new Set(
      SELECTABLE_WEAPONS.map((w) => w.modelUrl).filter((u): u is string => Boolean(u)),
    ),
  );

  uniqueUrls.forEach((url, index) => {
    window.setTimeout(() => {
      runWhenIdle(() => {
        void preloadWeaponGlb(url);
      }, 120);
    }, 1000 + index * 180);
  });
}
