export type HudControlId =
  | 'joystick'
  | 'fire'
  | 'fire_left'
  | 'aim'
  | 'jump'
  | 'crouch'
  | 'reload'
  | 'gloo'
  | 'loot'
  | 'weapon_switch'
  | 'minimap'
  | 'vitals';

export interface HudControlPlacement {
  xPct: number; // 0..100 horizontal anchor
  yPct: number; // 0..100 vertical anchor
  scale: number; // 0.65..1.45
  opacity: number; // 0.35..1.0
}

export interface HudLayoutPreset {
  id: string;
  name: string;
  controls: Record<HudControlId, HudControlPlacement>;
}

export const HUD_CONTROL_LABELS: Record<HudControlId, { ar: string; en: string }> = {
  joystick: { ar: 'عصا الحركة', en: 'Joystick' },
  fire: { ar: 'إطلاق النار', en: 'Fire' },
  fire_left: { ar: 'إطلاق يسار', en: 'Left Fire' },
  aim: { ar: 'التلسكوب', en: 'Scope' },
  jump: { ar: 'القفز', en: 'Jump' },
  crouch: { ar: 'الانحناء', en: 'Crouch' },
  reload: { ar: 'التلقيم', en: 'Reload' },
  gloo: { ar: 'جدار Gloo', en: 'Gloo Wall' },
  loot: { ar: 'فتح الصندوق', en: 'Open Crate' },
  weapon_switch: { ar: 'تبديل السلاح', en: 'Switch' },
  minimap: { ar: 'الخريطة المصغرة', en: 'Minimap' },
  vitals: { ar: 'الصحة والدرع', en: 'HP / Armor' },
};

export function createDefaultHudControls(): Record<HudControlId, HudControlPlacement> {
  return {
    joystick: { xPct: 14, yPct: 76, scale: 1.0, opacity: 0.92 },
    fire: { xPct: 84, yPct: 69, scale: 1.12, opacity: 0.96 },
    fire_left: { xPct: 21, yPct: 48, scale: 0.92, opacity: 0.94 },
    aim: { xPct: 92, yPct: 50, scale: 0.98, opacity: 0.95 },
    jump: { xPct: 92, yPct: 84, scale: 0.92, opacity: 0.92 },
    crouch: { xPct: 81, yPct: 89, scale: 0.9, opacity: 0.92 },
    reload: { xPct: 72, yPct: 78, scale: 0.88, opacity: 0.92 },
    gloo: { xPct: 8, yPct: 55, scale: 0.94, opacity: 0.95 },
    loot: { xPct: 50, yPct: 68, scale: 0.96, opacity: 0.96 },
    weapon_switch: { xPct: 88, yPct: 7.5, scale: 0.95, opacity: 0.96 },
    minimap: { xPct: 10, yPct: 18, scale: 0.96, opacity: 0.95 },
    vitals: { xPct: 50, yPct: 91, scale: 1.0, opacity: 0.96 },
  };
}

const STORAGE_KEY = 'room_games_hud_layouts_v5';

export interface HudLayoutState {
  activePresetId: string;
  presets: HudLayoutPreset[];
}

export function loadHudLayoutState(): HudLayoutState {
  const defaultState: HudLayoutState = {
    activePresetId: 'default',
    presets: [
      {
        id: 'default',
        name: 'Default Tactical',
        controls: createDefaultHudControls(),
      },
    ],
  };

  if (typeof window === 'undefined') return defaultState;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState;
    const parsed = JSON.parse(raw) as Partial<HudLayoutState>;
    if (!Array.isArray(parsed.presets) || parsed.presets.length === 0) return defaultState;
    const validPresets = parsed.presets.map((p) => ({
      id: typeof p.id === 'string' && p.id ? p.id : 'default',
      name: typeof p.name === 'string' && p.name ? p.name.slice(0, 24) : 'Preset',
      controls: { ...createDefaultHudControls(), ...(p.controls || {}) },
    }));
    const activePresetId =
      parsed.activePresetId && validPresets.some((p) => p.id === parsed.activePresetId)
        ? parsed.activePresetId
        : validPresets[0].id;
    return { activePresetId, presets: validPresets };
  } catch {
    return defaultState;
  }
}

export function saveHudLayoutState(state: HudLayoutState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage quota guard
  }
}

export function getActiveHudControls(state: HudLayoutState): Record<HudControlId, HudControlPlacement> {
  const preset = state.presets.find((p) => p.id === state.activePresetId) ?? state.presets[0];
  return preset ? preset.controls : createDefaultHudControls();
}

export function clampPlacement(p: HudControlPlacement): HudControlPlacement {
  return {
    xPct: Math.min(95, Math.max(5, Math.round(p.xPct * 10) / 10)),
    yPct: Math.min(95, Math.max(6, Math.round(p.yPct * 10) / 10)),
    scale: Math.min(1.45, Math.max(0.65, Math.round(p.scale * 100) / 100)),
    opacity: Math.min(1, Math.max(0.35, Math.round(p.opacity * 100) / 100)),
  };
}
