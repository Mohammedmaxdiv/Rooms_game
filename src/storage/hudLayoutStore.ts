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
  fire: { ar: 'زر الإطلاق', en: 'Fire' },
  fire_left: { ar: 'إطلاق يسار', en: 'Left Fire' },
  aim: { ar: 'التلسكوب', en: 'Scope' },
  jump: { ar: 'القفز', en: 'Jump' },
  crouch: { ar: 'الانحناء', en: 'Crouch' },
  reload: { ar: 'التلقيم', en: 'Reload' },
  gloo: { ar: 'جدار الجلو', en: 'Gloo Wall' },
  loot: { ar: 'فتح الصندوق', en: 'Open Crate' },
  weapon_switch: { ar: 'مربع الأسلحة', en: 'Weapons' },
  minimap: { ar: 'الخريطة المصغرة', en: 'Minimap' },
  vitals: { ar: 'الصحة والدرع', en: 'HP / AR' },
};

/** HUD 1 — Classic Balanced Tactical (clean, compact, non-overlapping on 844x390 & 667x375) */
export function createDefaultHudControls(): Record<HudControlId, HudControlPlacement> {
  return {
    joystick: { xPct: 13, yPct: 76, scale: 0.9, opacity: 0.92 },
    fire: { xPct: 84, yPct: 68, scale: 0.96, opacity: 0.96 },
    fire_left: { xPct: 21, yPct: 45, scale: 0.84, opacity: 0.92 },
    aim: { xPct: 93, yPct: 49, scale: 0.9, opacity: 0.95 },
    jump: { xPct: 93, yPct: 83, scale: 0.86, opacity: 0.92 },
    crouch: { xPct: 80, yPct: 89, scale: 0.86, opacity: 0.92 },
    reload: { xPct: 70, yPct: 77, scale: 0.84, opacity: 0.92 },
    gloo: { xPct: 7.5, yPct: 54, scale: 0.88, opacity: 0.95 },
    loot: { xPct: 50, yPct: 73, scale: 0.9, opacity: 0.96 },
    weapon_switch: { xPct: 87.5, yPct: 8.5, scale: 0.88, opacity: 0.96 },
    minimap: { xPct: 9.5, yPct: 19, scale: 0.9, opacity: 0.95 },
    vitals: { xPct: 50, yPct: 91.5, scale: 0.92, opacity: 0.96 },
  };
}

/** HUD 2 — Two-Thumb Speed (closer inner action buttons for fast reaction) */
export function createPreset2Controls(): Record<HudControlId, HudControlPlacement> {
  return {
    joystick: { xPct: 12.5, yPct: 77, scale: 0.88, opacity: 0.9 },
    fire: { xPct: 83, yPct: 66, scale: 1.0, opacity: 0.96 },
    fire_left: { xPct: 17, yPct: 44, scale: 0.84, opacity: 0.88 },
    aim: { xPct: 93, yPct: 47, scale: 0.92, opacity: 0.96 },
    jump: { xPct: 93, yPct: 82, scale: 0.88, opacity: 0.94 },
    crouch: { xPct: 77, yPct: 88, scale: 0.86, opacity: 0.94 },
    reload: { xPct: 70, yPct: 72, scale: 0.84, opacity: 0.92 },
    gloo: { xPct: 73, yPct: 54, scale: 0.9, opacity: 0.96 },
    loot: { xPct: 50, yPct: 73, scale: 0.9, opacity: 0.95 },
    weapon_switch: { xPct: 87.5, yPct: 8.5, scale: 0.88, opacity: 0.96 },
    minimap: { xPct: 9.5, yPct: 19, scale: 0.88, opacity: 0.94 },
    vitals: { xPct: 50, yPct: 91.5, scale: 0.9, opacity: 0.96 },
  };
}

/** HUD 3 — 3-Finger Claw (left-top fire & gloo for simultaneous aim+shoot) */
export function createPreset3Controls(): Record<HudControlId, HudControlPlacement> {
  return {
    joystick: { xPct: 13.5, yPct: 78, scale: 0.88, opacity: 0.88 },
    fire: { xPct: 85, yPct: 71, scale: 0.94, opacity: 0.94 },
    fire_left: { xPct: 26, yPct: 25, scale: 1.0, opacity: 0.96 },
    aim: { xPct: 93, yPct: 48, scale: 0.94, opacity: 0.96 },
    jump: { xPct: 93, yPct: 85, scale: 0.9, opacity: 0.95 },
    crouch: { xPct: 76, yPct: 86, scale: 0.88, opacity: 0.95 },
    reload: { xPct: 73, yPct: 64, scale: 0.84, opacity: 0.92 },
    gloo: { xPct: 10, yPct: 51, scale: 0.94, opacity: 0.96 },
    loot: { xPct: 50, yPct: 73, scale: 0.9, opacity: 0.95 },
    weapon_switch: { xPct: 87.5, yPct: 8.5, scale: 0.88, opacity: 0.95 },
    minimap: { xPct: 9.5, yPct: 19, scale: 0.86, opacity: 0.94 },
    vitals: { xPct: 50, yPct: 91.5, scale: 0.9, opacity: 0.95 },
  };
}

/** HUD 4 — 4-Finger Pro Claw (right-top scope & jump, left-top fire & gloo) */
export function createPreset4Controls(): Record<HudControlId, HudControlPlacement> {
  return {
    joystick: { xPct: 13.5, yPct: 78, scale: 0.86, opacity: 0.85 },
    fire: { xPct: 84, yPct: 73, scale: 0.96, opacity: 0.94 },
    fire_left: { xPct: 24, yPct: 23, scale: 1.0, opacity: 0.96 },
    aim: { xPct: 73, yPct: 27, scale: 0.94, opacity: 0.96 },
    jump: { xPct: 93, yPct: 58, scale: 0.92, opacity: 0.95 },
    crouch: { xPct: 93, yPct: 85, scale: 0.9, opacity: 0.94 },
    reload: { xPct: 72, yPct: 74, scale: 0.84, opacity: 0.92 },
    gloo: { xPct: 9, yPct: 50, scale: 0.94, opacity: 0.96 },
    loot: { xPct: 50, yPct: 73, scale: 0.88, opacity: 0.95 },
    weapon_switch: { xPct: 87.5, yPct: 8.5, scale: 0.86, opacity: 0.95 },
    minimap: { xPct: 9.5, yPct: 19, scale: 0.86, opacity: 0.92 },
    vitals: { xPct: 50, yPct: 91.5, scale: 0.88, opacity: 0.95 },
  };
}

export function getFactoryControlsForPreset(presetId: string): Record<HudControlId, HudControlPlacement> {
  if (presetId === 'hud-2') return createPreset2Controls();
  if (presetId === 'hud-3') return createPreset3Controls();
  if (presetId === 'hud-4') return createPreset4Controls();
  return createDefaultHudControls();
}

export function createDefaultPresets(): HudLayoutPreset[] {
  return [
    { id: 'hud-1', name: 'HUD 1', controls: createDefaultHudControls() },
    { id: 'hud-2', name: 'HUD 2', controls: createPreset2Controls() },
    { id: 'hud-3', name: 'HUD 3', controls: createPreset3Controls() },
    { id: 'hud-4', name: 'HUD 4', controls: createPreset4Controls() },
  ];
}

const STORAGE_KEY = 'room_games_hud_layouts_v7';

export interface HudLayoutState {
  activePresetId: string;
  presets: HudLayoutPreset[];
}

export function loadHudLayoutState(): HudLayoutState {
  const defaultPresets = createDefaultPresets();
  const defaultState: HudLayoutState = {
    activePresetId: 'hud-1',
    presets: defaultPresets,
  };

  if (typeof window === 'undefined') return defaultState;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState;
    const parsed = JSON.parse(raw) as Partial<HudLayoutState>;
    if (!Array.isArray(parsed.presets) || parsed.presets.length === 0) return defaultState;
    const validPresets = parsed.presets.map((p, idx) => {
      const safeId = typeof p.id === 'string' && p.id ? p.id : `hud-${idx + 1}`;
      return {
        id: safeId,
        name: typeof p.name === 'string' && p.name ? p.name.slice(0, 24) : `HUD ${idx + 1}`,
        controls: { ...getFactoryControlsForPreset(safeId), ...(p.controls || {}) },
      };
    });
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
