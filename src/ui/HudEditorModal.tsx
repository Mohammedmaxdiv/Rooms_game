import { useState } from 'react';
import { Plus, RotateCcw, Save, X } from 'lucide-react';
import {
  clampPlacement,
  createDefaultHudControls,
  HUD_CONTROL_LABELS,
  HudControlId,
  HudLayoutState,
} from '../storage/hudLayoutStore';
import { Language } from '../types/lobby';

interface HudEditorModalProps {
  layoutState: HudLayoutState;
  lang: Language;
  onChangeState: (next: HudLayoutState) => void;
  onClose: () => void;
}

const ALL_IDS = Object.keys(HUD_CONTROL_LABELS) as HudControlId[];

export function HudEditorModal({ layoutState, lang, onChangeState, onClose }: HudEditorModalProps) {
  const isAr = lang === 'ar';
  const activePreset =
    layoutState.presets.find((p) => p.id === layoutState.activePresetId) ?? layoutState.presets[0];

  const [selectedId, setSelectedId] = useState<HudControlId>('fire');
  const [dragging, setDragging] = useState<HudControlId | null>(null);
  const [newPresetName, setNewPresetName] = useState('');

  const updateControl = (id: HudControlId, patch: Partial<{ xPct: number; yPct: number; scale: number; opacity: number }>) => {
    const cur = activePreset.controls[id];
    const nextControl = clampPlacement({ ...cur, ...patch });
    onChangeState({
      ...layoutState,
      presets: layoutState.presets.map((p) =>
        p.id === activePreset.id ? { ...p, controls: { ...p.controls, [id]: nextControl } } : p,
      ),
    });
  };

  const handleSaveNewPreset = () => {
    const name = newPresetName.trim() || `Layout ${layoutState.presets.length + 1}`;
    const id = `preset-${Date.now()}`;
    onChangeState({
      activePresetId: id,
      presets: [
        ...layoutState.presets,
        { id, name, controls: { ...activePreset.controls } },
      ],
    });
    setNewPresetName('');
  };

  const handleResetDefault = () => {
    onChangeState({
      ...layoutState,
      presets: layoutState.presets.map((p) =>
        p.id === activePreset.id ? { ...p, controls: createDefaultHudControls() } : p,
      ),
    });
  };

  const sel = activePreset.controls[selectedId];

  return (
    <div
      className="fixed inset-0 z-50 bg-[#050506] select-none overflow-hidden"
      dir="ltr"
      onPointerMove={(e) => {
        if (!dragging) return;
        const xPct = (e.clientX / Math.max(1, window.innerWidth)) * 100;
        const yPct = (e.clientY / Math.max(1, window.innerHeight)) * 100;
        updateControl(dragging, { xPct, yPct });
      }}
      onPointerUp={() => setDragging(null)}
    >
      {/* Subtle tactical grid background */}
      <div
        className="absolute inset-0 opacity-25 pointer-events-none"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(212,175,55,0.28) 1px, transparent 1px), linear-gradient(to bottom, rgba(212,175,55,0.28) 1px, transparent 1px)',
          backgroundSize: '48px 48px',
        }}
      />

      {/* Draggable HUD Control Boxes */}
      {ALL_IDS.map((id) => {
        const c = activePreset.controls[id];
        const isSel = id === selectedId;
        const label = isAr ? HUD_CONTROL_LABELS[id].ar : HUD_CONTROL_LABELS[id].en;
        return (
          <button
            key={id}
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              setSelectedId(id);
              setDragging(id);
            }}
            style={{
              position: 'fixed',
              left: `${c.xPct}%`,
              top: `${c.yPct}%`,
              transform: `translate(-50%, -50%) scale(${c.scale})`,
              opacity: c.opacity,
            }}
            className={`px-3 py-2 rounded-xl border-2 text-xs font-extrabold whitespace-nowrap cursor-move touch-none ${
              isSel
                ? 'bg-[#d4af37] text-[#050506] border-white rg-gold-glow'
                : 'bg-[#141418] text-white border-[#d4af37]/70'
            }`}
          >
            {label}
          </button>
        );
      })}

      {/* Top Toolbar */}
      <div
        className="fixed top-3 left-1/2 -translate-x-1/2 rg-panel rounded-2xl px-4 py-3 w-[min(94vw,680px)] space-y-2.5"
        dir={isAr ? 'rtl' : 'ltr'}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="text-sm font-extrabold text-[#f2cf66]">
            {isAr ? 'محرر واجهة التحكم HUD' : 'HUD Layout Editor'} —{' '}
            <span className="text-white">
              {isAr ? HUD_CONTROL_LABELS[selectedId].ar : HUD_CONTROL_LABELS[selectedId].en}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rg-btn-gold h-8 px-3 rounded-lg text-xs font-extrabold flex items-center gap-1 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{isAr ? 'حفظ وإغلاق' : 'Save & Close'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <label className="flex items-center gap-2 text-white">
            <span className="w-16 shrink-0 text-[#d4d4d4]">{isAr ? 'الحجم' : 'Scale'}</span>
            <input
              type="range"
              min={0.65}
              max={1.45}
              step={0.05}
              value={sel.scale}
              onChange={(e) => updateControl(selectedId, { scale: Number(e.target.value) })}
              className="flex-1 accent-[#d4af37]"
            />
            <span className="w-10 font-mono text-[#d4af37]">{Math.round(sel.scale * 100)}%</span>
          </label>

          <label className="flex items-center gap-2 text-white">
            <span className="w-16 shrink-0 text-[#d4d4d4]">{isAr ? 'الشفافية' : 'Opacity'}</span>
            <input
              type="range"
              min={0.35}
              max={1}
              step={0.05}
              value={sel.opacity}
              onChange={(e) => updateControl(selectedId, { opacity: Number(e.target.value) })}
              className="flex-1 accent-[#d4af37]"
            />
            <span className="w-10 font-mono text-[#d4af37]">{Math.round(sel.opacity * 100)}%</span>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#8c6d1f]/35">
          <div className="flex items-center gap-1.5 flex-wrap">
            {layoutState.presets.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onChangeState({ ...layoutState, activePresetId: p.id })}
                className={`h-7 px-2.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
                  p.id === activePreset.id
                    ? 'bg-[#d4af37] text-[#050506] border-[#f2cf66]'
                    : 'bg-[#141418] text-white border-[#8c6d1f]/50'
                }`}
              >
                {p.name}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={newPresetName}
              onChange={(e) => setNewPresetName(e.target.value)}
              placeholder={isAr ? 'اسم تخطيط جديد' : 'New preset'}
              maxLength={18}
              className="h-7 w-28 rounded-lg bg-[#141418] border border-[#8c6d1f]/50 px-2 text-[11px] text-white"
            />
            <button
              type="button"
              onClick={handleSaveNewPreset}
              className="rg-btn-dark h-7 px-2 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3 h-3 text-[#d4af37]" />
              <span>{isAr ? 'إضافة' : 'Save'}</span>
            </button>
            <button
              type="button"
              onClick={handleResetDefault}
              className="rg-btn-dark h-7 px-2 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>{isAr ? 'افتراضي' : 'Reset'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rg-btn-dark h-7 w-7 rounded-lg flex items-center justify-center cursor-pointer"
              aria-label="Close"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
