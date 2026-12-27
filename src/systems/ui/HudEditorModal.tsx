import { useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Cross,
  RefreshCw,
  RotateCcw,
  Save,
  Shield,
  Smile,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import {
  clampPlacement,
  getFactoryControlsForPreset,
  HUD_CONTROL_LABELS,
  HudControlId,
  HudLayoutState,
} from '../player/hudLayoutStore';
import { Language } from '../../shared/types/lobby';
import {
  CrouchPersonIcon,
  HelmetIcon,
  JumpPersonIcon,
  VestIcon,
  WeaponGlyph,
} from '../weapons/WeaponGlyph';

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
 * Compact Custom HUD Editor (no duplicate action bars, zero slider text overlap,
 * localized Arabic labels, and non-blocking collapsible top toolbar).
 */
export function HudEditorModal({ layoutState, lang, onChangeState, onClose }: HudEditorModalProps) {
  const isAr = lang === 'ar';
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
      ? 'border-2 border-[#fbbf24] shadow-[0_0_14px_rgba(251,191,36,0.6)]'
      : 'border border-white/55';

    switch (id) {
      case 'joystick':
        return (
          <div className={`w-24 h-24 rounded-full bg-[#0d1227]/75 flex items-center justify-center ${ring}`}>
            <div className="w-16 h-16 rounded-full border border-white/25 flex items-center justify-center">
              <div className="w-10 h-10 rounded-full bg-[#f59e0b] border-2 border-white" />
            </div>
          </div>
        );
      case 'run':
        return (
          <div className={`w-12 h-12 rounded-full bg-[#0d1227]/85 border-2 border-[#38bdf8] flex flex-col items-center justify-center ${isSel ? 'ring-2 ring-[#fbbf24]' : ''}`}>
            <Wind className="w-4.5 h-4.5 text-[#38bdf8]" />
            <span className="text-[7px] font-bold text-[#38bdf8] leading-none">+30%</span>
          </div>
        );
      case 'sprint':
        return (
          <div className={`w-11 h-11 rounded-full bg-[#0d1227]/85 flex flex-col items-center justify-center ${ring}`}>
            <Zap className="w-4.5 h-4.5 text-[#fbbf24]" />
            <span className="text-[7px] font-bold text-[#fbbf24] leading-none">{isAr ? 'قفل' : 'LOCK'}</span>
          </div>
        );
      case 'emote':
        return (
          <div className={`w-10 h-10 rounded-full bg-[#0d1227]/85 flex items-center justify-center ${ring}`}>
            <Smile className="w-5 h-5 text-[#f2cf66]" />
          </div>
        );
      case 'fire':
        return (
          <div className={`w-20 h-20 rounded-full bg-[#0d1227]/60 flex items-center justify-center ${ring}`}>
            <div className="w-14 h-14 rounded-full bg-[#f59e0b] border-2 border-white/90 flex items-center justify-center">
              <BulletIcon className="w-6 h-6 text-[#070916]" />
            </div>
          </div>
        );
      case 'fire_left':
        return (
          <div className={`w-14 h-14 rounded-full bg-[#0d1227]/80 flex items-center justify-center ${ring}`}>
            <BulletIcon className="w-5.5 h-5.5 text-white -rotate-45" />
          </div>
        );
      case 'aim':
        return (
          <div className={`w-12 h-12 rounded-full bg-[#0d1227]/85 flex items-center justify-center ${ring}`}>
            <ScopeIcon className="w-5.5 h-5.5 text-white" />
          </div>
        );
      case 'jump':
        return (
          <div className={`w-12 h-12 rounded-full bg-[#0d1227]/88 border-2 border-[#60a5fa] flex items-center justify-center ${isSel ? 'ring-2 ring-[#fbbf24]' : ''}`}>
            <JumpPersonIcon className="w-6 h-6 text-white" />
          </div>
        );
      case 'crouch':
        return (
          <div className={`w-12 h-12 rounded-full bg-[#0d1227]/88 border-2 border-[#60a5fa] flex items-center justify-center ${isSel ? 'ring-2 ring-[#fbbf24]' : ''}`}>
            <CrouchPersonIcon className="w-6 h-6 text-white" />
          </div>
        );
      case 'reload':
        return (
          <div className={`w-11 h-11 rounded-full bg-[#0d1227]/85 flex items-center justify-center ${ring}`}>
            <RefreshCw className="w-5 h-5 text-[#fbbf24]" />
          </div>
        );
      case 'heal':
        return (
          <div className={`w-12 h-12 rounded-full bg-[#0d1227]/85 flex flex-col items-center justify-center gap-0.5 ${ring}`}>
            <Cross className="w-4 h-4 text-[#34d399]" />
            <span className="text-[8px] font-mono font-bold text-[#34d399] leading-none">∞</span>
          </div>
        );
      case 'gloo':
        return (
          <div className={`w-12 h-12 rounded-full bg-[#0d1227]/85 flex flex-col items-center justify-center gap-0.5 ${ring}`}>
            <Shield className="w-4 h-4 text-[#60a5fa]" />
            <span className="text-[9px] font-mono font-bold text-white leading-none">∞</span>
          </div>
        );
      case 'minimap':
        return (
          <div className={`w-[74px] h-[74px] bg-[#0b1024] rounded overflow-hidden flex flex-col items-center justify-center relative ${ring}`}>
            <div className="w-full h-[1px] bg-[#3b82f6]/40 absolute top-1/2" />
            <div className="h-full w-[1px] bg-[#3b82f6]/40 absolute left-1/2" />
            <div className="w-11 h-6 border border-[#fbbf24]/50 absolute" />
            <span className="text-[9px] font-bold text-[#fbbf24] z-10 bg-[#0b1024]/80 px-1 rounded">
              {isAr ? 'الخريطة' : 'MAP'}
            </span>
          </div>
        );
      case 'vitals':
        return (
          <div className={`flex items-center gap-1.5 bg-[#0b1024]/90 rounded px-2 py-1 ${ring}`}>
            <HelmetIcon className="w-4 h-4 text-[#fbbf24]" />
            <VestIcon className="w-4 h-4 text-[#3b82f6]" />
            <div className="flex flex-col gap-1">
              <div className="w-24 h-[4px] bg-[#1b2242] overflow-hidden">
                <div className="w-2/3 h-full bg-[#fbbf24]" />
              </div>
              <div className="w-32 h-[8px] bg-white rounded-xs" />
            </div>
          </div>
        );
      case 'weapon_switch':
        return (
          <div className={`w-[144px] bg-[#0b1024]/92 text-white rounded overflow-hidden ${ring}`}>
            <div className="px-2 py-1 flex items-center justify-between gap-1">
              <span className="text-xs font-mono font-black leading-none shrink-0">
                30<span className="text-[8px] text-[#93c5fd]">/120</span>
              </span>
              <WeaponGlyph weaponId="assault_rifle" className="w-12 h-4 text-white" />
            </div>
            <div className="h-[2.5px] bg-white mx-2 mb-1" />
            <div className="grid grid-cols-3 border-t border-white/20">
              <div className="h-5 border-r border-white/15 flex items-center justify-center">
                <WeaponGlyph weaponId="assault_rifle" className="w-7 h-2.5 text-white" />
              </div>
              <div className="h-5 border-r border-white/15 flex items-center justify-center">
                <WeaponGlyph weaponId="tactical_smg" className="w-7 h-2.5 text-white" />
              </div>
              <div className="h-5 flex items-center justify-center">
                <WeaponGlyph weaponId="pistol" className="w-5 h-2.5 text-white" />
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
      className="fixed inset-0 z-50 bg-[#0d1227] select-none overflow-hidden touch-none"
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
            'linear-gradient(to right, rgba(139,92,246,0.28) 1px, transparent 1px), linear-gradient(to bottom, rgba(139,92,246,0.28) 1px, transparent 1px)',
          backgroundSize: '48px 48px',
        }}
      />

      {/* Exact Center Alignment Crosshairs */}
      <div className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-[1px] bg-[#fbbf24]/50 pointer-events-none" />
      <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-[1px] bg-[#fbbf24]/50 pointer-events-none" />

      {/* Top HUD preview reference strip */}
      <div className="absolute top-1.5 right-2.5 pointer-events-none flex items-center rounded overflow-hidden text-[9px] font-bold text-white border border-white/20">
        <span className="px-1.5 py-0.5 bg-[#128987] border-r border-white/15">
          {isAr ? 'أحياء' : 'ALIVE'} 4
        </span>
        <span className="px-1.5 py-0.5 bg-[#d1362a] text-white">
          {isAr ? 'إقصاء' : 'KILL'} 0
        </span>
      </div>

      {/* Draggable Real-Icon HUD Controls */}
      {ALL_IDS.map((id) => {
        const c = activePreset.controls[id];
        const isSel = id === selectedId;
        const topStyle = id === 'weapon_switch' ? `max(40px, ${c.yPct}%)` : `${c.yPct}%`;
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

      {/* Single Compact Collapsible Top Inspector (Zero center-screen blocking or duplicate buttons) */}
      <div
        className="fixed top-1.5 left-1/2 -translate-x-1/2 z-40 w-[min(78vw,430px)] bg-[#0b1024]/95 border border-[#3b82f6]/45 rounded-lg overflow-hidden text-white shadow-2xl"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-1 px-1.5 h-8 bg-[#070916] border-b border-white/15" dir={isAr ? 'rtl' : 'ltr'}>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="h-6 px-2 rounded bg-[#1e293b] hover:bg-[#334155] text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3 h-3" />
              <span>{isAr ? 'إلغاء' : 'Cancel'}</span>
            </button>
            <button
              type="button"
              onClick={handleResetPreset}
              className="h-6 px-2 rounded bg-[#1e293b] hover:bg-[#334155] text-[#fbbf24] text-[10px] font-bold flex items-center gap-1 cursor-pointer"
              title={isAr ? 'إعادة ضبط' : 'Reset'}
            >
              <RotateCcw className="w-3 h-3" />
              <span className="hidden sm:inline">{isAr ? 'إعادة' : 'Reset'}</span>
            </button>
          </div>

          <div className="flex items-center gap-1 shrink-0" dir="ltr">
            <button
              type="button"
              onClick={() => cyclePreset(-1)}
              className="w-6 h-6 rounded bg-[#121938] hover:bg-[#1b2450] flex items-center justify-center cursor-pointer"
              aria-label="Prev HUD"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="px-1.5 text-[11px] font-black text-[#fbbf24] tracking-wider">
              {activePreset.name}
            </span>
            <button
              type="button"
              onClick={() => cyclePreset(1)}
              className="w-6 h-6 rounded bg-[#121938] hover:bg-[#1b2450] flex items-center justify-center cursor-pointer"
              aria-label="Next HUD"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleSaveAndClose}
            className="h-6 px-2.5 rounded bg-[#fbbf24] hover:bg-[#fcd34d] text-[#070916] text-[10px] font-black flex items-center gap-1 cursor-pointer shrink-0"
          >
            <Save className="w-3 h-3" />
            <span>{isAr ? 'حفظ' : 'Save'}</span>
          </button>
        </div>

        {inspectorOpen && (
          <div className="px-2.5 py-1.5 flex items-center justify-between gap-2.5" dir={isAr ? 'rtl' : 'ltr'}>
            <div className="flex-1 min-w-0 space-y-1">
              <div className="flex items-center justify-between text-[10px] font-extrabold">
                <span className="text-[#fbbf24] truncate">
                  {isAr ? HUD_CONTROL_LABELS[selectedId].ar : HUD_CONTROL_LABELS[selectedId].en}
                </span>
                <span className="text-[9px] text-[#94a3b8]">
                  {isAr ? 'اسحب الزر للتحريك' : 'Drag control'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="block space-y-0.5">
                  <div className="flex items-center justify-between text-[9px] font-bold">
                    <span className="text-white/85">{isAr ? 'الشفافية' : 'Opacity'}</span>
                    <span className="font-mono text-[#fbbf24] tabular-nums">{Math.round(sel.opacity * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.35}
                    max={1}
                    step={0.05}
                    value={sel.opacity}
                    onChange={(e) => updateControl(selectedId, { opacity: Number(e.target.value) })}
                    className="w-full h-1 accent-[#fbbf24] cursor-pointer"
                  />
                </label>

                <label className="block space-y-0.5">
                  <div className="flex items-center justify-between text-[9px] font-bold">
                    <span className="text-white/85">{isAr ? 'الحجم' : 'Size'}</span>
                    <span className="font-mono text-[#fbbf24] tabular-nums">{Math.round(sel.scale * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.65}
                    max={1.45}
                    step={0.05}
                    value={sel.scale}
                    onChange={(e) => updateControl(selectedId, { scale: Number(e.target.value) })}
                    className="w-full h-1 accent-[#fbbf24] cursor-pointer"
                  />
                </label>
              </div>
            </div>

            {/* Compact 4-way nudge D-Pad */}
            <div className="grid grid-cols-3 grid-rows-2 gap-0.5 w-[76px] h-[44px] shrink-0" dir="ltr">
              <button
                type="button"
                onClick={() => nudgeSelected(-0.5, 0)}
                className="row-span-2 bg-[#141b38] hover:bg-[#232e5c] border border-white/20 rounded-l flex items-center justify-center cursor-pointer"
                aria-label="Move Left"
              >
                <ChevronLeft className="w-3.5 h-3.5 text-white" />
              </button>
              <button
                type="button"
                onClick={() => nudgeSelected(0, -0.5)}
                className="bg-[#141b38] hover:bg-[#232e5c] border border-white/20 flex items-center justify-center cursor-pointer"
                aria-label="Move Up"
              >
                <ChevronUp className="w-3.5 h-3.5 text-white" />
              </button>
              <button
                type="button"
                onClick={() => nudgeSelected(0.5, 0)}
                className="row-span-2 bg-[#141b38] hover:bg-[#232e5c] border border-white/20 rounded-r flex items-center justify-center cursor-pointer"
                aria-label="Move Right"
              >
                <ChevronRight className="w-3.5 h-3.5 text-white" />
              </button>
              <button
                type="button"
                onClick={() => nudgeSelected(0, 0.5)}
                className="bg-[#141b38] hover:bg-[#232e5c] border border-white/20 flex items-center justify-center cursor-pointer"
                aria-label="Move Down"
              >
                <ChevronDown className="w-3.5 h-3.5 text-white" />
              </button>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={() => setInspectorOpen((o) => !o)}
          className="w-full h-4 bg-[#0e142c] border-t border-white/10 flex items-center justify-center hover:bg-[#1a2249] cursor-pointer"
          aria-label="Toggle Inspector"
        >
          {inspectorOpen ? (
            <ChevronUp className="w-3 h-3 text-[#fbbf24]" />
          ) : (
            <ChevronDown className="w-3 h-3 text-[#fbbf24]" />
          )}
        </button>
      </div>
    </div>
  );
}
