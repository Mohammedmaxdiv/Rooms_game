import { useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  LogOut,
  PackageOpen,
  RefreshCw,
  RotateCcw,
  Save,
  Shield,
} from 'lucide-react';
import {
  clampPlacement,
  getFactoryControlsForPreset,
  HUD_CONTROL_LABELS,
  HudControlId,
  HudLayoutState,
} from '../storage/hudLayoutStore';
import { Language } from '../types/lobby';
import {
  CrouchPersonIcon,
  HelmetIcon,
  JumpPersonIcon,
  VestIcon,
  WeaponGlyph,
} from './WeaponGlyph';

interface HudEditorModalProps {
  layoutState: HudLayoutState;
  lang: Language;
  onChangeState: (next: HudLayoutState) => void;
  onClose: () => void;
}

const ALL_IDS = Object.keys(HUD_CONTROL_LABELS) as HudControlId[];

function BulletIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
      <path d="M27 10L32 7M29 18H34M27 26L32 29" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
      <path
        d="M6 12.5H17L24.5 16.2C25.6 16.75 25.6 19.25 24.5 19.8L17 23.5H6C4.9 23.5 4 22.6 4 21.5V14.5C4 13.4 4.9 12.5 6 12.5Z"
        fill="currentColor"
      />
      <rect x="8" y="12.5" width="2.5" height="11" fill="#d4af37" />
    </svg>
  );
}

function ScopeIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <circle cx="14" cy="14" r="9.5" stroke="currentColor" strokeWidth="2.2" />
      <circle cx="14" cy="14" r="4" stroke="currentColor" strokeWidth="1.5" />
      <path d="M14 2V7M14 21V26M2 14H7M21 14H26" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="14" cy="14" r="1.4" fill="currentColor" />
    </svg>
  );
}

/**
 * Full-screen Custom HUD Editor matching the user's reference screenshots:
 * - Authentic draggable control icons with live scale & opacity
 * - Center horizontal & vertical alignment crosshairs
 * - Collapsible top floating inspector box (Preset Prev/Next, Save/Reset, Opacity & Size gold sliders, 4-way nudge D-Pad)
 * - Center CANCEL / RESET / SAVE strip
 * Strictly Black / Gold / White (zero backdrop-blur).
 */
export function HudEditorModal({ layoutState, lang, onChangeState, onClose }: HudEditorModalProps) {
  const isAr = lang === 'ar';
  // Work on a draft clone so CANCEL genuinely discards edits!
  const [draft, setDraft] = useState<HudLayoutState>(() => ({
    activePresetId: layoutState.activePresetId,
    presets: layoutState.presets.map((p) => ({
      ...p,
      controls: Object.fromEntries(
        ALL_IDS.map((id) => [id, { ...p.controls[id] }]),
      ) as typeof p.controls,
    })),
  }));

  const [selectedId, setSelectedId] = useState<HudControlId>('fire');
  const [dragging, setDragging] = useState<HudControlId | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const dragOffsetRef = useRef<{ dx: number; dy: number }>({ dx: 0, dy: 0 });

  const activeIdx = Math.max(
    0,
    draft.presets.findIndex((p) => p.id === draft.activePresetId),
  );
  const activePreset = draft.presets[activeIdx] ?? draft.presets[0];
  const sel = activePreset.controls[selectedId];

  const updateControl = (
    id: HudControlId,
    patch: Partial<{ xPct: number; yPct: number; scale: number; opacity: number }>,
  ) => {
    const cur = activePreset.controls[id];
    const nextControl = clampPlacement({ ...cur, ...patch });
    setDraft((prev) => ({
      ...prev,
      presets: prev.presets.map((p) =>
        p.id === activePreset.id ? { ...p, controls: { ...p.controls, [id]: nextControl } } : p,
      ),
    }));
  };

  const nudgeSelected = (dxPct: number, dyPct: number) => {
    updateControl(selectedId, {
      xPct: sel.xPct + dxPct,
      yPct: sel.yPct + dyPct,
    });
  };

  const cyclePreset = (dir: -1 | 1) => {
    const nextIdx = (activeIdx + dir + draft.presets.length) % draft.presets.length;
    setDraft((prev) => ({ ...prev, activePresetId: prev.presets[nextIdx].id }));
  };

  const handleResetPreset = () => {
    const factory = getFactoryControlsForPreset(activePreset.id);
    setDraft((prev) => ({
      ...prev,
      presets: prev.presets.map((p) => (p.id === activePreset.id ? { ...p, controls: factory } : p)),
    }));
  };

  const handleSaveAndClose = () => {
    onChangeState(draft);
    onClose();
  };

  const renderControlVisual = (id: HudControlId, isSel: boolean) => {
    const ring = isSel
      ? 'border-2 border-[#f2cf66] shadow-[0_0_16px_rgba(242,207,102,0.55)]'
      : 'border border-white/55';

    switch (id) {
      case 'joystick':
        return (
          <div className={`w-24 h-24 rounded-full bg-[#18181d]/75 flex items-center justify-center ${ring}`}>
            <div className="w-16 h-16 rounded-full border border-white/25 flex items-center justify-center">
              <div className="w-9 h-9 rounded-full bg-[#d4af37] border-2 border-white" />
            </div>
          </div>
        );
      case 'fire':
        return (
          <div className={`w-24 h-24 rounded-full bg-[#18181d]/60 flex items-center justify-center ${ring}`}>
            <div className="w-[72px] h-[72px] rounded-full bg-[#d4af37] border-2 border-white/90 flex items-center justify-center">
              <BulletIcon className="w-8 h-8 text-[#050506]" />
            </div>
          </div>
        );
      case 'fire_left':
        return (
          <div className={`w-16 h-16 rounded-full bg-[#18181d]/75 flex items-center justify-center ${ring}`}>
            <BulletIcon className="w-7 h-7 text-white -rotate-45" />
          </div>
        );
      case 'aim':
        return (
          <div className={`w-14 h-14 rounded-full bg-[#18181d]/80 flex items-center justify-center ${ring}`}>
            <ScopeIcon className="w-6 h-6 text-white" />
          </div>
        );
      case 'jump':
        return (
          <div className={`w-12 h-12 rounded-full bg-[#18181d]/80 flex items-center justify-center ${ring}`}>
            <JumpPersonIcon className="w-6 h-6 text-white" />
          </div>
        );
      case 'crouch':
        return (
          <div className={`w-12 h-12 rounded-full bg-[#18181d]/80 flex items-center justify-center ${ring}`}>
            <CrouchPersonIcon className="w-6 h-6 text-white" />
          </div>
        );
      case 'reload':
        return (
          <div className={`w-11 h-11 rounded-full bg-[#18181d]/80 flex items-center justify-center ${ring}`}>
            <RefreshCw className="w-5 h-5 text-[#f2cf66]" />
          </div>
        );
      case 'gloo':
        return (
          <div className={`w-13 h-13 rounded-full bg-[#18181d]/80 flex flex-col items-center justify-center gap-0.5 ${ring}`}>
            <Shield className="w-4 h-4 text-[#f2cf66]" />
            <span className="text-[9px] font-mono font-bold text-white leading-none">5</span>
          </div>
        );
      case 'loot':
        return (
          <div className={`h-9 px-3 rounded bg-[#d4af37] text-[#050506] flex items-center gap-1.5 text-[10px] font-black whitespace-nowrap ${ring}`}>
            <PackageOpen className="w-4 h-4" />
            <span>{isAr ? 'صندوق' : 'CRATE'}</span>
          </div>
        );
      case 'minimap':
        return (
          <div className={`w-[78px] h-[78px] bg-[#0e0e12] flex flex-col items-center justify-center relative ${ring}`}>
            <div className="w-full h-[1px] bg-[#d4af37]/30 absolute top-1/2" />
            <div className="h-full w-[1px] bg-[#d4af37]/30 absolute left-1/2" />
            <span className="text-[9px] font-mono font-bold text-[#f2cf66] z-10">MAP</span>
          </div>
        );
      case 'vitals':
        return (
          <div className={`flex items-center gap-1.5 bg-[#0e0e12]/80 px-2 py-1 ${ring}`}>
            <HelmetIcon className="w-4 h-4 text-[#f2cf66]" />
            <VestIcon className="w-4 h-4 text-[#f2cf66]" />
            <div className="flex flex-col gap-1">
              <div className="w-28 h-[5px] bg-[#1e1e24] overflow-hidden">
                <div className="w-1/2 h-full bg-[#f2cf66]" />
              </div>
              <div className="w-36 h-[9px] bg-white" />
            </div>
          </div>
        );
      case 'weapon_switch':
        return (
          <div className={`w-[172px] bg-[#0e0e12]/88 text-white ${ring}`}>
            <div className="px-2 py-1 flex items-center justify-between">
              <span className="text-sm font-mono font-black leading-none">
                30<span className="text-[9px] text-white/75">/120</span>
              </span>
              <WeaponGlyph weaponId="assault_rifle" className="w-16 h-5 text-white" />
            </div>
            <div className="h-[3px] bg-white mx-2 mb-1" />
            <div className="grid grid-cols-3 border-t border-white/25">
              <div className="h-6 border-r border-white/20 flex items-center justify-center">
                <WeaponGlyph weaponId="assault_rifle" className="w-8 h-3 text-white" />
              </div>
              <div className="h-6 border-r border-white/20 flex items-center justify-center">
                <WeaponGlyph weaponId="tactical_smg" className="w-8 h-3 text-white" />
              </div>
              <div className="h-6 flex items-center justify-center">
                <WeaponGlyph weaponId="pistol" className="w-6 h-3 text-white" />
              </div>
            </div>
          </div>
        );
      default:
        return null;
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#1a1a1f] select-none overflow-hidden touch-none"
      dir="ltr"
      onPointerMove={(e) => {
        if (!dragging) return;
        const xPct = ((e.clientX - dragOffsetRef.current.dx) / Math.max(1, window.innerWidth)) * 100;
        const yPct = ((e.clientY - dragOffsetRef.current.dy) / Math.max(1, window.innerHeight)) * 100;
        updateControl(dragging, { xPct, yPct });
      }}
      onPointerUp={() => setDragging(null)}
      onPointerCancel={() => setDragging(null)}
    >
      {/* Subtle tactical grid */}
      <div
        className="absolute inset-0 opacity-20 pointer-events-none"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(255,255,255,0.18) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.18) 1px, transparent 1px)',
          backgroundSize: '48px 48px',
        }}
      />

      {/* Exact Center Alignment Crosshairs matching reference screenshots #3 & #7 */}
      <div className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-[1px] bg-[#d4af37]/55 pointer-events-none" />
      <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-[1px] bg-[#d4af37]/55 pointer-events-none" />

      {/* Top HUD preview reference strip */}
      <div className="absolute top-1.5 right-3 pointer-events-none flex items-center text-[9px] font-mono font-bold text-white/45 border border-white/15">
        <span className="px-1.5 py-0.5 border-r border-white/15">ALIVE</span>
        <span className="px-1.5 py-0.5 bg-[#d4af37]/40 text-black">KILL</span>
      </div>

      {/* Draggable Real-Icon HUD Controls */}
      {ALL_IDS.map((id) => {
        const c = activePreset.controls[id];
        const isSel = id === selectedId;
        const topStyle = id === 'weapon_switch' ? `max(38px, ${c.yPct}%)` : `${c.yPct}%`;
        const transformStyle =
          id === 'weapon_switch'
            ? `translate(-50%, 0) scale(${c.scale})`
            : `translate(-50%, -50%) scale(${c.scale})`;

        return (
          <div
            key={id}
            onPointerDown={(e) => {
              e.stopPropagation();
              const rect = e.currentTarget.getBoundingClientRect();
              const cx = rect.left + rect.width / 2;
              const cy = id === 'weapon_switch' ? rect.top : rect.top + rect.height / 2;
              dragOffsetRef.current = { dx: e.clientX - cx, dy: e.clientY - cy };
              setSelectedId(id);
              setDragging(id);
            }}
            style={{
              position: 'fixed',
              left: `${c.xPct}%`,
              top: topStyle,
              transform: transformStyle,
              transformOrigin: id === 'weapon_switch' ? 'top center' : 'center center',
              opacity: c.opacity,
              zIndex: isSel ? 25 : 15,
            }}
            className="cursor-move touch-none"
          >
            {renderControlVisual(id, isSel)}
          </div>
        );
      })}

      {/* Floating Collapsible Top Inspector Card matching Reference #5 */}
      <div
        className="fixed top-1.5 left-1/2 -translate-x-1/2 z-40 w-[min(88vw,390px)] bg-[#0b0b0e]/94 border border-white/25 text-white shadow-2xl"
        onPointerDown={(e) => e.stopPropagation()}
      >
        {/* Row 1: Exit | Prev | HUD Name | Next | Save/Reset quick bar */}
        <div className="grid grid-cols-[44px_38px_1fr_38px_44px] border-b border-white/20 h-9">
          <button
            type="button"
            onClick={onClose}
            className="bg-[#e8e8ee] hover:bg-white text-[#050506] flex items-center justify-center cursor-pointer border-r border-black/20"
            title={isAr ? 'خروج' : 'Exit'}
          >
            <LogOut className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => cyclePreset(-1)}
            className="bg-[#1c1c22] hover:bg-[#2a2a32] text-white flex items-center justify-center cursor-pointer border-r border-white/15"
            title={isAr ? 'السابق' : 'Prev'}
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="flex items-center justify-center bg-[#08080a] text-xs font-black tracking-widest uppercase text-[#f2cf66]">
            {activePreset.name}
          </div>
          <button
            type="button"
            onClick={() => cyclePreset(1)}
            className="bg-[#1c1c22] hover:bg-[#2a2a32] text-white flex items-center justify-center cursor-pointer border-l border-white/15"
            title={isAr ? 'التالي' : 'Next'}
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleSaveAndClose}
            className="bg-[#d4af37] hover:bg-[#f2cf66] text-[#050506] flex items-center justify-center cursor-pointer"
            title={isAr ? 'حفظ' : 'Save'}
          >
            <Save className="w-4 h-4" />
          </button>
        </div>

        {/* Collapsible Inspector Body: Sliders + 4-Way Fine Nudge D-Pad */}
        {inspectorOpen && (
          <div className="px-3 py-2 flex items-center justify-between gap-3">
            <div className="flex-1 min-w-0 space-y-2" dir={isAr ? 'rtl' : 'ltr'}>
              <div className="flex items-center justify-between text-[11px] font-bold">
                <span className="text-[#f2cf66] truncate">
                  {isAr ? HUD_CONTROL_LABELS[selectedId].ar : HUD_CONTROL_LABELS[selectedId].en}
                </span>
                <span className="text-[10px] text-[#9e9ea6]">
                  {isAr ? 'اسحب لتحريك الزر' : 'Drag to move'}
                </span>
              </div>

              <label className="block space-y-0.5">
                <div className="flex items-center justify-between text-[10px] font-semibold">
                  <span className="text-white/85">{isAr ? 'الشفافية' : 'Opacity'}</span>
                  <span className="font-mono text-[#f2cf66]">{Math.round(sel.opacity * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.35}
                  max={1}
                  step={0.05}
                  value={sel.opacity}
                  onChange={(e) => updateControl(selectedId, { opacity: Number(e.target.value) })}
                  className="w-full h-1.5 accent-[#f2cf66] cursor-pointer"
                />
              </label>

              <label className="block space-y-0.5">
                <div className="flex items-center justify-between text-[10px] font-semibold">
                  <span className="text-white/85">{isAr ? 'الحجم' : 'Size'}</span>
                  <span className="font-mono text-[#f2cf66]">{Math.round(sel.scale * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.65}
                  max={1.45}
                  step={0.05}
                  value={sel.scale}
                  onChange={(e) => updateControl(selectedId, { scale: Number(e.target.value) })}
                  className="w-full h-1.5 accent-[#f2cf66] cursor-pointer"
                />
              </label>
            </div>

            {/* 4-Way Fine Nudge D-Pad matching Reference #5 */}
            <div className="grid grid-cols-3 grid-rows-2 gap-1 w-[108px] h-[68px] shrink-0">
              <button
                type="button"
                onClick={() => nudgeSelected(-0.5, 0)}
                className="row-span-2 bg-[#16161b] hover:bg-[#2a2a32] border border-white/25 flex items-center justify-center cursor-pointer"
                aria-label="Move Left"
              >
                <ChevronLeft className="w-4 h-4 text-white" />
              </button>
              <button
                type="button"
                onClick={() => nudgeSelected(0, -0.5)}
                className="bg-[#16161b] hover:bg-[#2a2a32] border border-white/25 flex items-center justify-center cursor-pointer"
                aria-label="Move Up"
              >
                <ChevronUp className="w-4 h-4 text-white" />
              </button>
              <button
                type="button"
                onClick={() => nudgeSelected(0.5, 0)}
                className="row-span-2 bg-[#16161b] hover:bg-[#2a2a32] border border-white/25 flex items-center justify-center cursor-pointer"
                aria-label="Move Right"
              >
                <ChevronRight className="w-4 h-4 text-white" />
              </button>
              <button
                type="button"
                onClick={() => nudgeSelected(0, 0.5)}
                className="bg-[#16161b] hover:bg-[#2a2a32] border border-white/25 flex items-center justify-center cursor-pointer"
                aria-label="Move Down"
              >
                <ChevronDown className="w-4 h-4 text-white" />
              </button>
            </div>
          </div>
        )}

        {/* Collapse / Expand Chevron Bar */}
        <button
          type="button"
          onClick={() => setInspectorOpen((o) => !o)}
          className="w-full h-5 bg-[#121216] border-t border-white/15 flex items-center justify-center hover:bg-[#1e1e26] cursor-pointer"
          aria-label="Toggle Inspector"
        >
          {inspectorOpen ? (
            <ChevronUp className="w-3.5 h-3.5 text-[#f2cf66]" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5 text-[#f2cf66]" />
          )}
        </button>
      </div>

      {/* Center Action Bar: CANCEL | RESET | SAVE matching Reference #3 & #7 */}
      <div
        className="fixed left-1/2 top-[56%] -translate-x-1/2 -translate-y-1/2 z-30 flex items-stretch gap-1.5"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="h-9 px-5 bg-white hover:bg-[#e8e8ee] text-[#050506] text-xs font-black tracking-wide cursor-pointer shadow-lg"
        >
          {isAr ? 'إلغاء' : 'CANCEL'}
        </button>
        <button
          type="button"
          onClick={handleResetPreset}
          className="h-9 px-5 bg-white hover:bg-[#e8e8ee] text-[#050506] text-xs font-black tracking-wide flex items-center gap-1 cursor-pointer shadow-lg"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>{isAr ? 'إعادة ضبط' : 'RESET'}</span>
        </button>
        <button
          type="button"
          onClick={handleSaveAndClose}
          className="h-9 px-6 bg-[#d4af37] hover:bg-[#f2cf66] text-[#050506] text-xs font-black tracking-wide flex items-center gap-1 cursor-pointer shadow-lg"
        >
          <Save className="w-3.5 h-3.5" />
          <span>{isAr ? 'حفظ' : 'SAVE'}</span>
        </button>
      </div>
    </div>
  );
}
