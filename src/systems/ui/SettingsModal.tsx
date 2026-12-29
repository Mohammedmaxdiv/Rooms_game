import { useState } from 'react';
import {
  ChevronRight,
  Crosshair,
  Globe,
  LogOut,
  Minus,
  Monitor,
  PencilLine,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  Vibrate,
  Volume2,
  VolumeX,
  Wifi,
  X,
} from 'lucide-react';
import { playUiTone } from '../audio/uiAudio';
import {
  createDefaultPresets,
  HudLayoutPreset,
  HudLayoutState,
} from '../player/hudLayoutStore';
import {
  AimPrecisionMode,
  AppSettings,
  GraphicsTier,
  Language,
  NetworkInfoResponse,
  VoiceMode,
} from '../../shared/types/lobby';
import { WeaponGlyph } from '../weapons/WeaponGlyph';

interface SettingsModalProps {
  settings: AppSettings;
  networkInfo: NetworkInfoResponse | null;
  layoutState: HudLayoutState;
  onChangeLayoutState: (next: HudLayoutState) => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onResetSettings: () => void;
  onOpenHudEditor: () => void;
  onOpenTraining?: () => void;
  onResetAllData: () => void;
  onClose: () => void;
}

type SideCategory = 'in_match' | 'display' | 'sound' | 'network' | 'language';
type InMatchSubTab = 'hud' | 'controls' | 'sensitivity' | 'autopickup' | 'vibration';
type SensKey =
  | 'sensCamera'
  | 'sensGeneral'
  | 'sensRedDot'
  | 'sens2x'
  | 'sens4x'
  | 'sensSniper'
  | 'sensFreeCam';

type SensPresetId = 'default' | 'high' | 'low' | 'pro';

const SENS_PRESETS: Record<SensPresetId, Record<SensKey, number>> = {
  default: {
    sensCamera: 80,
    sensGeneral: 100,
    sensRedDot: 100,
    sens2x: 90,
    sens4x: 80,
    sensSniper: 75,
    sensFreeCam: 70,
  },
  high: {
    sensCamera: 145,
    sensGeneral: 172,
    sensRedDot: 175,
    sens2x: 156,
    sens4x: 135,
    sensSniper: 114,
    sensFreeCam: 78,
  },
  low: {
    sensCamera: 45,
    sensGeneral: 65,
    sensRedDot: 70,
    sens2x: 60,
    sens4x: 55,
    sensSniper: 50,
    sensFreeCam: 45,
  },
  pro: {
    sensCamera: 115,
    sensGeneral: 145,
    sensRedDot: 130,
    sens2x: 112,
    sens4x: 98,
    sensSniper: 82,
    sensFreeCam: 90,
  },
};

/** Mini live HUD layout thumbnail rendered straight from real saved coordinates */
function MiniHudPreviewCard({
  preset,
  isActive,
  customLabel,
  onSelect,
  onCustomize,
}: {
  preset: HudLayoutPreset;
  isActive: boolean;
  customLabel: string;
  onSelect: () => void;
  onCustomize: () => void;
}) {
  const c = preset.controls;
  return (
    <div
      onClick={onSelect}
      className={`relative h-[106px] lg:h-[156px] overflow-hidden cursor-pointer transition-colors ${
        isActive
          ? 'border-2 border-[#f2cf66] bg-[#191a1f]'
          : 'border border-white/25 hover:border-white/55 bg-[#141519]'
      }`}
    >
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(180deg, #2b2c34 0%, #3d3e46 52%, #1d1e22 52%, #121316 100%)',
        }}
      />
      <div
        className={`absolute top-0 left-1/2 -translate-x-1/2 px-4 py-0.5 text-[10px] sm:text-[11px] font-black tracking-wider uppercase z-20 ${
          isActive ? 'bg-[#f2cf66] text-[#050506]' : 'bg-[#6f727b]/85 text-white'
        }`}
        style={{ clipPath: 'polygon(0 0, 100% 0, 88% 100%, 12% 100%)' }}
      >
        {preset.name}
      </div>

      <div
        style={{ left: `${c.minimap.xPct}%`, top: `${c.minimap.yPct}%` }}
        className="absolute -translate-x-1/2 -translate-y-1/2 w-6 h-6 bg-[#0a0a0d]/85 border border-white/50 pointer-events-none"
      />
      <div
        style={{ left: `${c.weapon_switch.xPct}%`, top: `max(12%, ${c.weapon_switch.yPct}%)` }}
        className="absolute -translate-x-1/2 bg-[#0a0a0d]/85 border border-white/45 px-1 py-0.5 pointer-events-none flex items-center gap-1"
      >
        <span className="text-[6px] font-mono font-bold text-white leading-none">30/120</span>
        <WeaponGlyph weaponId="m4a1" className="w-5 h-2 text-white" />
      </div>
      <div
        style={{ left: `${c.vitals.xPct}%`, top: `${c.vitals.yPct}%` }}
        className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col gap-0.5 pointer-events-none"
      >
        <div className="w-12 h-[2px] bg-[#f2cf66]" />
        <div className="w-16 h-[3.5px] bg-white" />
      </div>
      <div
        style={{ left: `${c.joystick.xPct}%`, top: `${c.joystick.yPct}%` }}
        className="absolute -translate-x-1/2 -translate-y-1/2 w-6 h-6 rounded-full border border-white/55 bg-black/45 flex items-center justify-center pointer-events-none"
      >
        <div className="w-2.5 h-2.5 rounded-full bg-[#d4af37]" />
      </div>
      <div
        style={{ left: `${c.sprint.xPct}%`, top: `${c.sprint.yPct}%` }}
        className="absolute -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-[#f2cf66]/35 border border-[#f2cf66] pointer-events-none"
      />
      <div
        style={{ left: `${c.emote.xPct}%`, top: `${c.emote.yPct}%` }}
        className="absolute -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-black/60 border border-[#f2cf66]/80 pointer-events-none"
      />
      <div
        style={{ left: `${c.fire.xPct}%`, top: `${c.fire.yPct}%` }}
        className="absolute -translate-x-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-[#d4af37]/90 border border-white pointer-events-none"
      />
      <div
        style={{ left: `${c.fire_left.xPct}%`, top: `${c.fire_left.yPct}%` }}
        className="absolute -translate-x-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-white/30 border border-white/75 pointer-events-none"
      />
      <div
        style={{ left: `${c.aim.xPct}%`, top: `${c.aim.yPct}%` }}
        className="absolute -translate-x-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-black/60 border border-white/75 pointer-events-none"
      />
      <div
        style={{ left: `${c.jump.xPct}%`, top: `${c.jump.yPct}%` }}
        className="absolute -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-black/60 border border-white/70 pointer-events-none"
      />
      <div
        style={{ left: `${c.crouch.xPct}%`, top: `${c.crouch.yPct}%` }}
        className="absolute -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-black/60 border border-white/70 pointer-events-none"
      />
      <div
        style={{ left: `${c.heal.xPct}%`, top: `${c.heal.yPct}%` }}
        className="absolute -translate-x-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-black/60 border border-[#34d399]/80 pointer-events-none"
      />
      <div
        style={{ left: `${c.gloo.xPct}%`, top: `${c.gloo.yPct}%` }}
        className="absolute -translate-x-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-black/60 border border-[#f2cf66]/80 pointer-events-none"
      />

      {isActive && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onCustomize();
          }}
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-30 h-9 px-5 bg-[#f2cf66] hover:bg-[#ffe07a] border border-white/70 text-[#050506] text-xs font-black tracking-wider uppercase flex items-center gap-1.5 shadow-xl cursor-pointer"
        >
          <PencilLine className="w-3.5 h-3.5" />
          <span>{customLabel}</span>
        </button>
      )}
    </div>
  );
}

/** Stylized firing-range sensitivity preview graphic matching the user's attached screenshots */
function SensitivityRangePreview({
  activeKey,
  caption,
}: {
  activeKey: SensKey;
  caption: string;
}) {
  const isFreeCam = activeKey === 'sensFreeCam';
  const isScope =
    activeKey === 'sensRedDot' ||
    activeKey === 'sens2x' ||
    activeKey === 'sens4x' ||
    activeKey === 'sensSniper';

  return (
    <div className="flex flex-col gap-1.5 min-h-0">
      <div className="relative aspect-[3/2] w-full max-h-[240px] border border-white/25 bg-[#121318] overflow-hidden">
        <svg
          viewBox="0 0 360 240"
          className="w-full h-full"
          preserveAspectRatio="xMidYMid meet"
          aria-hidden="true"
        >
          {/* Ceiling + depth perspective */}
          <rect x="0" y="0" width="360" height="240" fill="#23242b" />
          <polygon points="0,0 360,0 285,82 75,82" fill="#2f3038" />
          <line x1="0" y1="0" x2="75" y2="82" stroke="#181920" strokeWidth="2" />
          <line x1="360" y1="0" x2="285" y2="82" stroke="#181920" strokeWidth="2" />
          <line x1="120" y1="0" x2="145" y2="82" stroke="#1d1e25" strokeWidth="1.5" />
          <line x1="240" y1="0" x2="215" y2="82" stroke="#1d1e25" strokeWidth="1.5" />

          {/* Range Floor */}
          <polygon points="75,82 285,82 360,180 0,180" fill="#18191f" />
          <line x1="180" y1="82" x2="180" y2="180" stroke="#30323c" strokeWidth="1.5" />
          <line x1="125" y1="82" x2="70" y2="180" stroke="#2c2e38" strokeWidth="1.2" />
          <line x1="235" y1="82" x2="290" y2="180" stroke="#2c2e38" strokeWidth="1.2" />
          <line x1="55" y1="115" x2="305" y2="115" stroke="#ffffff" strokeOpacity="0.14" strokeDasharray="6 6" />
          <line x1="25" y1="145" x2="335" y2="145" stroke="#ffffff" strokeOpacity="0.14" strokeDasharray="8 6" />

          {/* Range Distance Markers */}
          <text x="26" y="102" textAnchor="middle" fill="#f2cf66" fontSize="11" fontWeight="bold" fontFamily="monospace">10M</text>
          <text x="142" y="96" textAnchor="middle" fill="#d4af37" fontSize="9" fontWeight="bold" fontFamily="monospace">30M</text>
          <text x="228" y="96" textAnchor="middle" fill="#d4af37" fontSize="9" fontWeight="bold" fontFamily="monospace">50M</text>
          <text x="328" y="102" textAnchor="middle" fill="#f2cf66" fontSize="11" fontWeight="bold" fontFamily="monospace">40M</text>

          {/* Tactical Crates */}
          <rect x="128" y="110" width="38" height="24" fill="#3a3322" stroke="#d4af37" strokeOpacity="0.5" />
          <rect x="195" y="116" width="30" height="18" fill="#2c2820" stroke="#ffffff" strokeOpacity="0.2" />

          {/* Shooting Bench Barrier */}
          <rect x="0" y="168" width="360" height="12" fill="#141418" />
          <rect x="0" y="180" width="360" height="60" fill="#2c2519" />
          {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((x) => (
            <line key={x} x1={x} y1="180" x2={x} y2="240" stroke="#18130b" strokeWidth="2" />
          ))}

          {/* Target Silhouette inside range */}
          <circle cx="180" cy="96" r="14" fill="none" stroke="#ffffff" strokeOpacity="0.65" strokeWidth="1.4" strokeDasharray="3 3" />
          <circle cx="180" cy="96" r="2.2" fill="#f2cf66" />

          {/* Operator Silhouette */}
          <g transform="translate(88, 122)">
            <circle cx="18" cy="14" r="9" fill="#0d0d12" stroke="#ffffff" strokeOpacity="0.5" strokeWidth="1" />
            <rect x="6" y="25" width="24" height="36" rx="4" fill="#18181f" stroke="#f2cf66" strokeOpacity="0.65" strokeWidth="1.2" />
            <rect x="8" y="62" width="8" height="44" rx="2" fill="#0f1014" />
            <rect x="20" y="62" width="8" height="44" rx="2" fill="#0f1014" />
          </g>

          {/* Gesture Arrow Overlay matching reference screenshots */}
          {isFreeCam ? (
            <g>
              <circle cx="272" cy="108" r="20" fill="#f2cf66" fillOpacity="0.16" stroke="#f2cf66" strokeWidth="2" strokeDasharray="4 3" />
              <circle cx="272" cy="108" r="6" fill="#ffffff" />
              <path d="M272 108 L296 156" stroke="#ffffff" strokeWidth="12" strokeOpacity="0.28" strokeLinecap="round" />
              <path d="M272 108 L296 156" stroke="#f2cf66" strokeWidth="2.5" strokeLinecap="round" />
            </g>
          ) : isScope ? (
            <g>
              <circle cx="180" cy="96" r="46" fill="none" stroke="#f2cf66" strokeWidth="2" />
              <line x1="126" y1="96" x2="234" y2="96" stroke="#f2cf66" strokeOpacity="0.85" strokeWidth="1.2" />
              <line x1="180" y1="42" x2="180" y2="150" stroke="#f2cf66" strokeOpacity="0.85" strokeWidth="1.2" />
              <circle cx="180" cy="96" r="3.5" fill="#f2cf66" />
              <path d="M200 112 L255 96" stroke="#f2cf66" strokeWidth="3" strokeLinecap="round" />
            </g>
          ) : (
            <g>
              <path
                d="M196 108 Q228 84 268 100"
                fill="none"
                stroke="#f2cf66"
                strokeWidth="3.5"
                strokeLinecap="round"
              />
              <polygon points="274,102 260,92 262,107" fill="#f2cf66" />
              <polygon points="190,111 205,112 199,98" fill="#f2cf66" />
              <circle cx="242" cy="118" r="9" fill="#ffffff" fillOpacity="0.3" stroke="#ffffff" strokeWidth="1.6" />
              <path d="M242 118 L256 154" stroke="#ffffff" strokeWidth="9" strokeOpacity="0.24" strokeLinecap="round" />
            </g>
          )}
        </svg>

        {/* Bottom-left subtle HP bar matching reference firing-range thumbnail */}
        <div className="absolute bottom-2 left-2 right-20 pointer-events-none">
          <div className="text-[8px] font-mono font-bold text-white/85 mb-0.5">HP 100/100</div>
          <div className="h-[3px] bg-white/85 w-2/3" />
        </div>
      </div>

      <p className="text-[11px] font-semibold text-[#e6e6ec] leading-snug">
        {caption}
      </p>
    </div>
  );
}

/** Crisp Free Fire style rectangular segmented switch (تشغيل / إيقاف) */
function SegSwitch({
  label,
  activeLeft,
  leftLabel,
  rightLabel,
  onSelectLeft,
  onSelectRight,
}: {
  label: string;
  activeLeft: boolean;
  leftLabel: string;
  rightLabel: string;
  onSelectLeft: () => void;
  onSelectRight: () => void;
}) {
  return (
    <div className="bg-[#121216]/95 border border-white/12 px-3 py-1.5 flex items-center justify-between gap-2 min-h-[38px]">
      <span className="text-xs font-bold text-white">{label}</span>
      <div className="grid grid-cols-2 border border-white/25 overflow-hidden shrink-0 w-[132px] h-[28px]">
        <button
          type="button"
          onClick={onSelectLeft}
          className={`text-[11px] font-black cursor-pointer transition-colors ${
            activeLeft ? 'bg-white text-[#050506]' : 'bg-[#09090c] text-white/75 hover:text-white'
          }`}
        >
          {leftLabel}
        </button>
        <button
          type="button"
          onClick={onSelectRight}
          className={`text-[11px] font-black cursor-pointer transition-colors ${
            !activeLeft ? 'bg-white text-[#050506]' : 'bg-[#09090c] text-white/75 hover:text-white'
          }`}
        >
          {rightLabel}
        </button>
      </div>
    </div>
  );
}

/** Crisp Free Fire style gold audio slider row with square white +/- buttons */
function GoldAudioSlider({
  label,
  valuePct,
  onChangePct,
}: {
  label: string;
  valuePct: number;
  onChangePct: (nextPct: number) => void;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(valuePct)));
  return (
    <div className="bg-[#121216]/95 border border-white/12 px-3 py-1.5 flex items-center gap-2.5 min-h-[38px]">
      <span className="w-[104px] sm:w-[130px] text-xs font-bold text-white truncate shrink-0">
        {label}
      </span>
      <span className="w-8 text-center font-mono text-xs font-black tabular-nums text-white shrink-0">
        {clamped}
      </span>
      <div className="flex-1 flex items-center gap-1.5 min-w-[100px]" dir="ltr">
        <button
          type="button"
          onClick={() => onChangePct(Math.max(0, clamped - 5))}
          className="w-6 h-6 bg-white hover:bg-[#fbbf24] text-[#050506] flex items-center justify-center shrink-0 cursor-pointer"
          aria-label={`Decrease ${label}`}
        >
          <Minus className="w-3.5 h-3.5 stroke-[3]" />
        </button>
        <div className="relative flex-1 h-4 flex items-center">
          <div className="w-full h-[5px] bg-white/18 overflow-hidden pointer-events-none">
            <div className="h-full bg-[#fbbf24]" style={{ width: `${clamped}%` }} />
          </div>
          <div
            className="w-2.5 h-3.5 bg-white border border-[#050506] absolute top-1/2 -translate-y-1/2 -translate-x-1/2 pointer-events-none"
            style={{ left: `${clamped}%` }}
          />
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={clamped}
            onChange={(e) => onChangePct(Number(e.target.value))}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            aria-label={label}
          />
        </div>
        <button
          type="button"
          onClick={() => onChangePct(Math.min(100, clamped + 5))}
          className="w-6 h-6 bg-white hover:bg-[#fbbf24] text-[#050506] flex items-center justify-center shrink-0 cursor-pointer"
          aria-label={`Increase ${label}`}
        >
          <Plus className="w-3.5 h-3.5 stroke-[3]" />
        </button>
      </div>
    </div>
  );
}

export function SettingsModal({
  settings,
  networkInfo,
  layoutState,
  onChangeLayoutState,
  onUpdateSettings,
  onResetSettings,
  onOpenHudEditor,
  onOpenTraining,
  onResetAllData,
  onClose,
}: SettingsModalProps) {
  const isAr = settings.language === 'ar';
  const [category, setCategory] = useState<SideCategory>('in_match');
  const [subTab, setSubTab] = useState<InMatchSubTab>('sensitivity');
  const [activeSensKey, setActiveSensKey] = useState<SensKey>('sensGeneral');
  const [sensPreset, setSensPreset] = useState<SensPresetId>('default');
  const [confirmReset, setConfirmReset] = useState(false);
  const [pingMs, setPingMs] = useState<number | null>(null);
  const [pingTesting, setPingTesting] = useState(false);
  const handleTestPing = async () => {
    setPingTesting(true);
    try {
      const start = performance.now();
      await fetch('/api/network-info', { cache: 'no-store' });
      setPingMs(Math.max(1, Math.round(performance.now() - start)));
    } catch {
      setPingMs(-1);
    } finally {
      setPingTesting(false);
    }
  };

  const sidebarItems: { id: SideCategory; label: string; icon: React.ReactNode }[] = [
    { id: 'in_match', label: isAr ? 'داخل المباراة' : 'IN-MATCH', icon: <Crosshair className="w-4 h-4" /> },
    { id: 'display', label: isAr ? 'العرض' : 'DISPLAY', icon: <Monitor className="w-4 h-4" /> },
    { id: 'sound', label: isAr ? 'الصوت' : 'SOUND', icon: <Volume2 className="w-4 h-4" /> },
    { id: 'network', label: isAr ? 'الشبكة' : 'NETWORK', icon: <Wifi className="w-4 h-4" /> },
    { id: 'language', label: isAr ? 'اللغة' : 'LANGUAGE', icon: <Globe className="w-4 h-4" /> },
  ];

  const subTabs: { id: InMatchSubTab; label: string }[] = [
    { id: 'hud', label: 'HUD' },
    { id: 'controls', label: isAr ? 'التحكم' : 'CONTROLS' },
    { id: 'sensitivity', label: isAr ? 'الحساسية' : 'SENSITIVITY' },
    { id: 'autopickup', label: isAr ? 'التقاط تلقائي' : 'AUTO PICKUP' },
    { id: 'vibration', label: isAr ? 'الاهتزاز' : 'VIBRATION' },
  ];

  const sensRows: { key: SensKey; label: string; caption: string }[] = [
    {
      key: 'sensCamera',
      label: isAr ? 'حساسية الكاميرا' : 'Camera Speed',
      caption: isAr
        ? 'يتحكم بسرعة تحريك الكاميرا بالكامل (عام ومع المنظار)'
        : 'Master speed control for camera rotation (hipfire & scoped)',
    },
    {
      key: 'sensGeneral',
      label: isAr ? 'عام' : 'General',
      caption: isAr
        ? 'حساسية دوران الكاميرا والتوجيه العام داخل المعركة'
        : 'The sensitivity of camera rotation during general movement',
    },
    {
      key: 'sensRedDot',
      label: isAr ? 'نقطة حمراء (Red Dot)' : 'Red Dot',
      caption: isAr
        ? 'حساسية التصويب عند استخدام النقطة الحمراء أو الأسلحة القريبة'
        : 'The sensitivity while aiming through a Red Dot sight',
    },
    {
      key: 'sens2x',
      label: isAr ? 'منظار 2x' : '2x Scope',
      caption: isAr
        ? 'حساسية الحركة عند استخدام منظار 2x المتوسط'
        : 'The sensitivity while aiming through a 2x Scope',
    },
    {
      key: 'sens4x',
      label: isAr ? 'منظار 4x' : '4x Scope',
      caption: isAr
        ? 'حساسية التصويب الدقيق باستخدام منظار 4x للبنادق الهجومية'
        : 'The sensitivity while aiming through a 4x Scope',
    },
    {
      key: 'sensSniper',
      label: isAr ? 'منظار القناصة' : 'Sniper Scope',
      caption: isAr
        ? 'حساسية القناصة (AWM / M24) عند التكبير العالي'
        : 'The sensitivity while aiming with AWM or M24 Sniper Scopes',
    },
  ];

  const activeSensRow = sensRows.find((r) => r.key === activeSensKey) ?? sensRows[0];

  const handleApplySensPreset = (presetId: SensPresetId) => {
    setSensPreset(presetId);
    const p = SENS_PRESETS[presetId];
    onUpdateSettings({
      ...p,
      sensitivity: Number((p.sensGeneral / 100).toFixed(2)),
      aimSensitivity: Number((p.sensRedDot / 100).toFixed(2)),
    });
  };

  const handleSetSensValue = (key: SensKey, rawVal: number) => {
    const val = Math.max(0, Math.min(200, Math.round(rawVal)));
    const patch: Partial<AppSettings> = { [key]: val };
    if (key === 'sensGeneral') patch.sensitivity = Number((val / 100).toFixed(2));
    if (key === 'sensRedDot') patch.aimSensitivity = Number((val / 100).toFixed(2));
    onUpdateSettings(patch);
  };

  const tiers: { id: GraphicsTier; label: string }[] = [
    { id: 'low', label: isAr ? 'منخفض' : 'LOW' },
    { id: 'medium', label: isAr ? 'متوسط' : 'MEDIUM' },
    { id: 'high', label: isAr ? 'عالي' : 'HIGH' },
  ];

  const langs: { id: Language; label: string }[] = [
    { id: 'ar', label: 'العربية (RTL)' },
    { id: 'en', label: 'English (LTR)' },
  ];

  const handleAddHudPreset = () => {
    const active =
      layoutState.presets.find((p) => p.id === layoutState.activePresetId) ?? layoutState.presets[0];
    const nextNum = layoutState.presets.length + 1;
    const newId = `hud-${Date.now()}`;
    onChangeLayoutState({
      activePresetId: newId,
      presets: [
        ...layoutState.presets,
        { id: newId, name: `HUD ${nextNum}`, controls: { ...active.controls } },
      ],
    });
  };

  const handleResetAllHuds = () => {
    onChangeLayoutState({
      activePresetId: 'hud-1',
      presets: createDefaultPresets(),
    });
  };

  return (
    <div
      className="fixed inset-0 z-40 flex bg-[#050506] text-white select-none overflow-hidden"
      dir={isAr ? 'rtl' : 'ltr'}
    >
      {/* Vertical Sidebar matching reference */}
      <aside className="w-[132px] sm:w-[172px] bg-[#0a0a0d] border-e border-white/15 flex flex-col justify-between shrink-0 py-2.5">
        <div className="space-y-0.5 pt-1 sm:pt-3">
          {sidebarItems.map((item) => {
            const active = category === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  playUiTone('select', settings.sfxEnabled);
                  setCategory(item.id);
                }}
                style={
                  active
                    ? { clipPath: isAr ? 'polygon(0 0, 100% 0, 100% 100%, 10px 100%)' : 'polygon(0 0, calc(100% - 10px) 0, 100% 100%, 0 100%)' }
                    : undefined
                }
                className={`w-full h-10 sm:h-11 px-3 flex items-center gap-2 text-xs font-black tracking-wide transition-colors cursor-pointer ${
                  active
                    ? 'bg-gradient-to-r from-[#f59e0b] to-[#fbbf24] text-[#050506] shadow-md'
                    : 'text-white/85 hover:bg-white/10 hover:text-white'
                }`}
              >
                {item.icon}
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="px-2">
          <button
            type="button"
            onClick={onClose}
            className="w-full h-9 px-2.5 bg-[#15151b] hover:bg-[#22222b] border border-white/20 text-[11px] font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5 text-[#f2cf66]" />
            <span className="truncate">{isAr ? 'العودة للوبي' : 'BACK TO LOBBY'}</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <section className="flex-1 min-w-0 flex flex-col bg-[#08080b]">
        {/* Header Bar */}
        <header className="h-10 px-3 sm:px-5 border-b border-white/15 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-4 bg-[#f2cf66]" />
            <h1 className="text-sm sm:text-base font-black tracking-widest uppercase text-white">
              {isAr ? 'الإعدادات' : 'SETTINGS'}
            </h1>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center text-white/85 hover:text-[#f2cf66] cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        {/* Sub-Tabs Strip inside IN-MATCH */}
        {category === 'in_match' && (
          <div className="px-3 sm:px-5 pt-2 shrink-0">
            <div className="grid grid-cols-5 bg-[#141418] border border-white/15 overflow-x-auto">
              {subTabs.map((t) => {
                const active = subTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSubTab(t.id)}
                    className={`h-8 text-[10px] sm:text-xs font-black tracking-wide uppercase cursor-pointer relative whitespace-nowrap px-1 ${
                      active ? 'bg-white text-[#050506]' : 'text-white/80 hover:text-white'
                    }`}
                  >
                    {t.label}
                    {active && (
                      <div className="absolute inset-x-0 bottom-0 h-[3px] bg-[#f2cf66]" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Main Scroll Area */}
        <main className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-5 py-2.5">
          {category === 'in_match' && subTab === 'hud' && (
            <div className="grid grid-cols-2 gap-2.5">
              {layoutState.presets.map((preset) => (
                <MiniHudPreviewCard
                  key={preset.id}
                  preset={preset}
                  isActive={preset.id === layoutState.activePresetId}
                  customLabel={isAr ? 'تخصيص' : 'CUSTOM'}
                  onSelect={() =>
                    onChangeLayoutState({ ...layoutState, activePresetId: preset.id })
                  }
                  onCustomize={() => {
                    onChangeLayoutState({ ...layoutState, activePresetId: preset.id });
                    onOpenHudEditor();
                  }}
                />
              ))}
            </div>
          )}

          {category === 'in_match' && subTab === 'controls' && (
            <div className="max-w-2xl space-y-2">
              {/* Aim Precision Modes (Free-Fire style: Default / Precise on Scope / Full Control) */}
              <div className="bg-[#121216] border border-white/15 p-2.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Crosshair className="w-3.5 h-3.5 text-[#f2cf66]" />
                    <span className="text-xs font-extrabold text-white">
                      {isAr ? 'دقة التصويب' : 'Aim Precision Mode'}
                    </span>
                  </div>
                  <span className="text-[9px] font-bold text-[#9e9ea6]">
                    {isAr ? 'مساعد تثبيت التصويب على الصدر' : 'Chest Aim-Assist Behavior'}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      {
                        id: 'default' as AimPrecisionMode,
                        titleAr: 'افتراضي',
                        titleEn: 'Default',
                        descAr: 'مساعدة في العادي وبالمنظار',
                        descEn: 'Assist in hipfire & scope',
                      },
                      {
                        id: 'precise_on_scope' as AimPrecisionMode,
                        titleAr: 'دقيق بالمنظار',
                        titleEn: 'Precise on Scope',
                        descAr: 'مساعدة بالعادي، يدوي بالمنظار',
                        descEn: 'Manual when scoped in',
                      },
                      {
                        id: 'full_control' as AimPrecisionMode,
                        titleAr: 'تحكم كامل',
                        titleEn: 'Full Control',
                        descAr: 'تصويب يدوي 100% دائماً',
                        descEn: '100% manual always',
                      },
                    ] as const
                  ).map((opt) => {
                    const active = settings.aimPrecision === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`aim-precision-${opt.id}`}
                        onClick={() => onUpdateSettings({ aimPrecision: opt.id })}
                        className={`p-2 rounded border text-start transition cursor-pointer ${
                          active
                            ? 'bg-[#2a220c] border-[#f2cf66] text-white'
                            : 'bg-[#0b0c10] border-white/15 text-[#cbd5e1] hover:border-white/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[11px] font-black text-[#f2cf66]">
                            {isAr ? opt.titleAr : opt.titleEn}
                          </span>
                          {active && (
                            <span className="w-2 h-2 rounded-full bg-[#f2cf66] shrink-0" />
                          )}
                        </div>
                        <div className="mt-0.5 text-[9px] text-[#9e9ea6] leading-tight">
                          {isAr ? opt.descAr : opt.descEn}
                        </div>
                      </button>
                    );
                  })}
                </div>
                <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-white">
                    {isAr ? 'وضع اليد' : 'Handedness'}
                  </span>
                  <div className="flex gap-1.5">
                    {(['right', 'left'] as const).map((hand) => (
                      <button
                        key={hand}
                        type="button"
                        data-testid={`handedness-${hand}`}
                        onClick={() => onUpdateSettings({ handedness: hand })}
                        className={`px-3 h-7 text-[11px] font-black rounded cursor-pointer ${
                          (settings.handedness ?? 'right') === hand
                            ? 'bg-[#f2cf66] text-[#050506]'
                            : 'bg-[#050506] text-[#cbd5e1] border border-white/20'
                        }`}
                      >
                        {hand === 'right' ? (isAr ? 'اليد اليمنى' : 'Right Hand') : isAr ? 'اليد اليسرى' : 'Left Hand'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="bg-[#121216] border border-white/15 p-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-white truncate">
                      {isAr ? 'محرر أماكن الأزرار (HUD)' : 'Custom HUD Editor'}
                    </div>
                    <div className="text-[9px] text-[#9e9ea6] truncate">
                      {isAr
                        ? 'اسحب كل زر لتغيير مكانه وحجمه'
                        : 'Drag buttons to adjust placement & size'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenHudEditor}
                    className="h-8 px-3 bg-[#f2cf66] text-[#050506] text-[11px] font-black flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <PencilLine className="w-3.5 h-3.5" />
                    <span>{isAr ? 'تخصيص' : 'CUSTOM'}</span>
                  </button>
                </div>

                <div className="bg-[#121216] border border-white/15 p-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-white truncate">
                      {isAr ? 'إعادة ضبط تخطيطات HUD' : 'Reset HUD Layouts'}
                    </div>
                    <div className="text-[9px] text-[#9e9ea6] truncate">
                      {isAr ? 'استعادة HUD 1 إلى HUD 4' : 'Restore default HUD 1–4'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleResetAllHuds}
                    className="h-8 px-3 bg-[#1c1c22] border border-white/20 text-[11px] font-bold text-white flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-[#f2cf66]" />
                    <span>{isAr ? 'إعادة' : 'Reset'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* EXACT REFERENCE SENSITIVITY TAB */}
          {category === 'in_match' && subTab === 'sensitivity' && (
            <div className="flex flex-col sm:flex-row items-start gap-3">
              {/* Left Tactical Range Preview */}
              <div className="hidden sm:flex sm:w-[33%] md:w-[38%] max-w-[360px] flex-col shrink-0">
                <SensitivityRangePreview
                  activeKey={activeSensKey}
                  caption={activeSensRow.caption}
                />
              </div>

              {/* Right 6-Slider Panel */}
              <div className="w-full flex-1 min-w-0 flex flex-col gap-1">
                {/* Header + Preset Selector */}
                <div className="flex items-center justify-between gap-2 pb-0.5 shrink-0">
                  <div className="flex items-center gap-1.5">
                    <span className="w-1 h-3.5 bg-[#f2cf66]" />
                    <span className="text-xs font-black tracking-widest uppercase text-white">
                      {isAr ? 'الحساسية' : 'SENSITIVITY'}
                    </span>
                  </div>
                  <select
                    value={sensPreset}
                    onChange={(e) => handleApplySensPreset(e.target.value as SensPresetId)}
                    className="h-6 sm:h-7 bg-[#141418] border border-white/25 px-2.5 text-[11px] font-black text-white uppercase cursor-pointer"
                    aria-label="Sensitivity preset"
                  >
                    <option value="default">{isAr ? 'افتراضي' : 'DEFAULT'}</option>
                    <option value="high">{isAr ? 'عالي' : 'HIGH'}</option>
                    <option value="pro">{isAr ? 'احترافي' : 'PRO'}</option>
                    <option value="low">{isAr ? 'منخفض' : 'LOW'}</option>
                  </select>
                </div>

                {/* 6 Tactile Rows (0 - 200) — guaranteed single-screen fit on 844x390 */}
                <div className="flex flex-col gap-1 lg:gap-2">
                  {sensRows.map((row) => {
                    const value = settings[row.key] ?? (row.key === 'sensCamera' ? 80 : 100);
                    const active = activeSensKey === row.key;
                    const pct = (value / 200) * 100;
                    return (
                      <div
                        key={row.key}
                        onClick={() => setActiveSensKey(row.key)}
                        className={`h-[38px] lg:h-[46px] px-2 flex items-center gap-1.5 md:gap-2.5 cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#1a1810] border border-[#f2cf66]'
                            : 'bg-[#121217] border border-white/15 hover:border-white/35'
                        }`}
                      >
                        <span className="w-[88px] md:w-[126px] text-[10px] sm:text-[11px] font-extrabold text-white truncate shrink-0">
                          {row.label}
                        </span>

                        <span className="w-8 text-center text-[11px] sm:text-xs font-mono font-black tabular-nums text-white shrink-0">
                          {value}
                        </span>

                        {/* Strict LTR control cluster so - [gold fill ====|----] + never invert in Arabic RTL */}
                        <div className="flex-1 min-w-[84px] flex items-center gap-1.5" dir="ltr">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveSensKey(row.key);
                              handleSetSensValue(row.key, value - 5);
                            }}
                            className="w-7 h-7 sm:w-8 sm:h-8 rounded bg-white hover:bg-[#f2cf66] text-[#050506] flex items-center justify-center shrink-0 cursor-pointer"
                            aria-label={`Decrease ${row.label}`}
                          >
                            <Minus className="w-3.5 h-3.5 stroke-[3]" />
                          </button>

                          <div className="relative flex-1 min-w-[50px] h-5 flex items-center">
                            <div className="w-full h-1.5 bg-white/15 relative overflow-hidden pointer-events-none">
                              <div
                                className="h-full bg-[#f2cf66]"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <div
                              className="w-2.5 h-3.5 lg:h-4 bg-white border border-[#050506] absolute top-1/2 -translate-y-1/2 -translate-x-1/2 pointer-events-none"
                              style={{ left: `${pct}%` }}
                            />
                            <input
                              type="range"
                              min={0}
                              max={200}
                              step={1}
                              value={value}
                              onFocus={() => setActiveSensKey(row.key)}
                              onChange={(e) => {
                                setActiveSensKey(row.key);
                                handleSetSensValue(row.key, Number(e.target.value));
                              }}
                              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                              aria-label={row.label}
                            />
                          </div>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveSensKey(row.key);
                              handleSetSensValue(row.key, value + 5);
                            }}
                            className="w-7 h-7 sm:w-8 sm:h-8 rounded bg-white hover:bg-[#f2cf66] text-[#050506] flex items-center justify-center shrink-0 cursor-pointer"
                            aria-label={`Increase ${row.label}`}
                          >
                            <Plus className="w-3.5 h-3.5 stroke-[3]" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {category === 'in_match' && subTab === 'autopickup' && (
            <div className="max-w-xl space-y-2.5">
              <div className="bg-[#121216] border border-white/15 p-3.5 flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-extrabold text-white">
                    {isAr ? 'الالتقاط التلقائي لصناديق اللوت' : 'Auto Pickup Loot Crates'}
                  </div>
                  <div className="text-[10px] text-[#9e9ea6]">
                    {isAr
                      ? 'يلتقط الأسلحة والذخيرة والدرع تلقائياً عند الاقتراب من الصندوق'
                      : 'Automatically collects weapons, ammo, and supplies when close to a crate'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ autoPickup: !settings.autoPickup })}
                  className={`px-4 h-8 text-xs font-black cursor-pointer shrink-0 ${
                    settings.autoPickup
                      ? 'bg-[#f2cf66] text-[#050506]'
                      : 'bg-[#050506] text-[#9e9ea6] border border-white/20'
                  }`}
                >
                  {settings.autoPickup ? (isAr ? 'مفعّل' : 'ON') : isAr ? 'مغلق' : 'OFF'}
                </button>
              </div>
            </div>
          )}

          {category === 'in_match' && subTab === 'vibration' && (
            <div className="max-w-xl space-y-2.5">
              <div className="bg-[#121216] border border-white/15 p-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Vibrate className="w-4 h-4 text-[#f2cf66] shrink-0" />
                  <div>
                    <div className="text-xs font-extrabold text-white">
                      {isAr ? 'اهتزاز عند إطلاق النار' : 'Haptic Firing Vibration'}
                    </div>
                    <div className="text-[10px] text-[#9e9ea6]">
                      {isAr
                        ? 'تفعيل اهتزاز خفيف على الجوال عند كل طلقة'
                        : 'Light mobile haptic pulse when firing weapons'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ vibration: !settings.vibration })}
                  className={`px-4 h-8 text-xs font-black cursor-pointer shrink-0 ${
                    settings.vibration
                      ? 'bg-[#f2cf66] text-[#050506]'
                      : 'bg-[#050506] text-[#9e9ea6] border border-white/20'
                  }`}
                >
                  {settings.vibration ? (isAr ? 'مفعّل' : 'ON') : isAr ? 'مغلق' : 'OFF'}
                </button>
              </div>
            </div>
          )}

          {category === 'display' && (
            <div className="max-w-2xl space-y-2.5">
              {/* Minimap Rotation Mode Selector Cards matching Screenshot 164506 */}
              <div className="flex items-center justify-center gap-4 pb-1">
                {(
                  [
                    { id: 'rotate' as const, labelAr: 'تدوير', labelEn: 'Rotating' },
                    { id: 'north_up' as const, labelAr: 'انتقل شمالا', labelEn: 'North Up' },
                  ] as const
                ).map((mode) => {
                  const active = (settings.minimapMode ?? 'rotate') === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      data-testid={`settings-minimap-${mode.id}`}
                      onClick={() => {
                        playUiTone('select', settings.sfxEnabled);
                        onUpdateSettings({ minimapMode: mode.id });
                      }}
                      className={`w-[128px] p-1.5 flex flex-col items-center gap-1 cursor-pointer transition-colors ${
                        active
                          ? 'border-2 border-[#fbbf24] bg-[#2a220c]/70'
                          : 'border border-white/20 bg-[#121216] hover:border-white/50'
                      }`}
                    >
                      <div className="w-full h-14 bg-gradient-to-br from-[#2d4a3e] via-[#1c2f2d] to-[#111c24] border border-white/20 relative overflow-hidden">
                        <div className="absolute inset-2 border border-white/20" />
                        <div
                          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-0 h-0 border-l-[5px] border-l-transparent border-r-[5px] border-r-transparent border-b-[10px] border-b-white"
                          style={mode.id === 'rotate' ? { transform: 'translate(-50%, -50%) rotate(25deg)' } : undefined}
                        />
                      </div>
                      <span className={`text-[11px] font-black ${active ? 'text-[#fbbf24]' : 'text-white/85'}`}>
                        {isAr ? mode.labelAr : mode.labelEn}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Section: داخل المباراة */}
              <div className="flex items-center gap-1.5 pt-0.5">
                <span className="w-1 h-3.5 bg-[#fbbf24]" />
                <span className="text-xs font-black text-white">{isAr ? 'داخل المباراة' : 'In-Match'}</span>
              </div>
              <div className="space-y-1">
                <SegSwitch
                  label={isAr ? 'HD الملمس' : 'HD Textures'}
                  activeLeft={settings.hdTexturesEnabled !== false}
                  leftLabel={isAr ? 'تشغيل' : 'ON'}
                  rightLabel={isAr ? 'إيقاف' : 'OFF'}
                  onSelectLeft={() => {
                    playUiTone('select', settings.sfxEnabled);
                    onUpdateSettings({ hdTexturesEnabled: true });
                  }}
                  onSelectRight={() => {
                    playUiTone('select', settings.sfxEnabled);
                    onUpdateSettings({ hdTexturesEnabled: false });
                  }}
                />
                <SegSwitch
                  label={isAr ? 'تأثيرات بصرية' : 'Visual Effects'}
                  activeLeft={settings.visualEffectsEnabled !== false}
                  leftLabel={isAr ? 'تشغيل' : 'ON'}
                  rightLabel={isAr ? 'إيقاف' : 'OFF'}
                  onSelectLeft={() => {
                    playUiTone('select', settings.sfxEnabled);
                    onUpdateSettings({ visualEffectsEnabled: true });
                  }}
                  onSelectRight={() => {
                    playUiTone('select', settings.sfxEnabled);
                    onUpdateSettings({ visualEffectsEnabled: false });
                  }}
                />
              </div>

              {/* Section: إعدادات العرض الخاصة */}
              <div className="flex items-center gap-1.5 pt-1">
                <span className="w-1 h-3.5 bg-[#fbbf24]" />
                <span className="text-xs font-black text-white">{isAr ? 'إعدادات العرض الخاصة' : 'Display Preferences'}</span>
              </div>
              <div className="space-y-1">
                <SegSwitch
                  label={isAr ? 'شاشة نوتش' : 'Notch Screen'}
                  activeLeft={Boolean(settings.notchScreenEnabled)}
                  leftLabel={isAr ? 'تشغيل' : 'ON'}
                  rightLabel={isAr ? 'إيقاف' : 'OFF'}
                  onSelectLeft={() => onUpdateSettings({ notchScreenEnabled: true })}
                  onSelectRight={() => onUpdateSettings({ notchScreenEnabled: false })}
                />
                <SegSwitch
                  label={isAr ? 'أسلوب الردهة' : 'Lobby Style'}
                  activeLeft={(settings.lobbyStyle ?? 'dynamic') === 'dynamic'}
                  leftLabel={isAr ? 'ديناميكي' : 'Dynamic'}
                  rightLabel={isAr ? 'كلاسيكي' : 'Classic'}
                  onSelectLeft={() => onUpdateSettings({ lobbyStyle: 'dynamic' })}
                  onSelectRight={() => onUpdateSettings({ lobbyStyle: 'classic' })}
                />
                <SegSwitch
                  label={isAr ? 'عرض ردهة الخاصة بك' : 'Show Own Lobby'}
                  activeLeft={settings.showOwnLobby !== false}
                  leftLabel={isAr ? 'تشغيل' : 'ON'}
                  rightLabel={isAr ? 'إغلاق' : 'OFF'}
                  onSelectLeft={() => onUpdateSettings({ showOwnLobby: true })}
                  onSelectRight={() => onUpdateSettings({ showOwnLobby: false })}
                />
                <SegSwitch
                  label={isAr ? 'عرض ردهة قائد الفريق' : 'Show Leader Lobby'}
                  activeLeft={Boolean(settings.showLeaderLobby)}
                  leftLabel={isAr ? 'افتح' : 'ON'}
                  rightLabel={isAr ? 'إغلاق' : 'OFF'}
                  onSelectLeft={() => onUpdateSettings({ showLeaderLobby: true })}
                  onSelectRight={() => onUpdateSettings({ showLeaderLobby: false })}
                />
              </div>

              {/* Preserved 3D Graphics Quality & Lighting Toggles */}
              <div className="pt-1 space-y-2 border-t border-white/10">
                <div className="text-xs font-bold text-white">
                  {isAr ? 'جودة الرسومات ثلاثية الأبعاد' : '3D Graphics Quality'}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {tiers.map((tier) => (
                    <button
                      key={tier.id}
                      type="button"
                      onClick={() => onUpdateSettings({ graphicsTier: tier.id })}
                      className={`h-9 border text-xs font-black cursor-pointer ${
                        settings.graphicsTier === tier.id
                          ? 'bg-[#fbbf24] border-[#fbbf24] text-[#050506]'
                          : 'bg-[#121216] border-white/15 text-white hover:border-[#d4af37]'
                      }`}
                    >
                      {tier.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <SegSwitch
                  label={isAr ? 'تفعيل الظلال' : 'Enable Shadows'}
                  activeLeft={settings.shadowsEnabled}
                  leftLabel={isAr ? 'مفعّل' : 'ON'}
                  rightLabel={isAr ? 'مغلق' : 'OFF'}
                  onSelectLeft={() => onUpdateSettings({ shadowsEnabled: true })}
                  onSelectRight={() => onUpdateSettings({ shadowsEnabled: false })}
                />
                {(
                  [
                    { key: 'fogEnabled', ar: 'تفعيل الضباب', en: 'Enable Fog' },
                    { key: 'reflectionsEnabled', ar: 'تفعيل الانعكاسات', en: 'Enable Reflections' },
                    { key: 'dynamicLightingEnabled', ar: 'الإضاءة الديناميكية', en: 'Dynamic Lighting' },
                  ] as const
                ).map((opt) => (
                  <SegSwitch
                    key={opt.key}
                    label={isAr ? opt.ar : opt.en}
                    activeLeft={settings[opt.key] !== false}
                    leftLabel={isAr ? 'مفعّل' : 'ON'}
                    rightLabel={isAr ? 'مغلق' : 'OFF'}
                    onSelectLeft={() => onUpdateSettings({ [opt.key]: true })}
                    onSelectRight={() => onUpdateSettings({ [opt.key]: false })}
                  />
                ))}
                <SegSwitch
                  label={isAr ? 'تدوير تلقائي باللوبي' : 'Auto-Rotate Hero'}
                  activeLeft={settings.autoRotateCharacter}
                  leftLabel={isAr ? 'مفعّل' : 'ON'}
                  rightLabel={isAr ? 'مغلق' : 'OFF'}
                  onSelectLeft={() => onUpdateSettings({ autoRotateCharacter: true })}
                  onSelectRight={() => onUpdateSettings({ autoRotateCharacter: false })}
                />
              </div>
            </div>
          )}

          {category === 'sound' && (
            <div className="max-w-2xl space-y-2">
              {/* Section: صوت اللعبة matching Screenshot 164513 */}
              <div className="flex items-center gap-1.5">
                <span className="w-1 h-3.5 bg-[#fbbf24]" />
                <span className="text-xs font-black text-white">{isAr ? 'صوت اللعبة' : 'Game Audio'}</span>
              </div>
              <div className="space-y-1">
                <GoldAudioSlider
                  label={isAr ? 'موسيقى' : 'Music'}
                  valuePct={(settings.musicVolume ?? 0.8) * 100}
                  onChangePct={(p) => onUpdateSettings({ musicVolume: Number((p / 100).toFixed(2)) })}
                />
                <GoldAudioSlider
                  label={isAr ? 'مؤثرات صوتية' : 'Sound Effects'}
                  valuePct={settings.sfxVolume * 100}
                  onChangePct={(p) => onUpdateSettings({ sfxVolume: Number((p / 100).toFixed(2)) })}
                />
                <GoldAudioSlider
                  label={isAr ? 'إشعار قتل متكرر' : 'Kill Notification'}
                  valuePct={(settings.killNotifyVolume ?? 0.8) * 100}
                  onChangePct={(p) => onUpdateSettings({ killNotifyVolume: Number((p / 100).toFixed(2)) })}
                />
                <SegSwitch
                  label={isAr ? 'أصوات الشخصيات' : 'Character Voices'}
                  activeLeft={settings.characterVoicesEnabled !== false}
                  leftLabel={isAr ? 'تشغيل' : 'ON'}
                  rightLabel={isAr ? 'إيقاف' : 'OFF'}
                  onSelectLeft={() => onUpdateSettings({ characterVoicesEnabled: true })}
                  onSelectRight={() => onUpdateSettings({ characterVoicesEnabled: false })}
                />
                <SegSwitch
                  label={isAr ? 'تشغيل أصوات رقصتي فقط' : 'Only My Emote Audio'}
                  activeLeft={Boolean(settings.myEmoteAudioOnly)}
                  leftLabel={isAr ? 'تشغيل' : 'ON'}
                  rightLabel={isAr ? 'إيقاف' : 'OFF'}
                  onSelectLeft={() => onUpdateSettings({ myEmoteAudioOnly: true })}
                  onSelectRight={() => onUpdateSettings({ myEmoteAudioOnly: false })}
                />
              </div>

              {/* Section: الدردشة الصوتية */}
              <div className="flex items-center gap-1.5 pt-1">
                <span className="w-1 h-3.5 bg-[#fbbf24]" />
                <span className="text-xs font-black text-white">{isAr ? 'الدردشة الصوتية' : 'Voice Chat'}</span>
              </div>
              <div className="space-y-1">
                <SegSwitch
                  label={isAr ? 'اضغط للتحدث' : 'Push to Talk'}
                  activeLeft={Boolean(settings.pushToTalkEnabled)}
                  leftLabel={isAr ? 'تشغيل' : 'ON'}
                  rightLabel={isAr ? 'إيقاف' : 'OFF'}
                  onSelectLeft={() => onUpdateSettings({ pushToTalkEnabled: true })}
                  onSelectRight={() => onUpdateSettings({ pushToTalkEnabled: false })}
                />
                <GoldAudioSlider
                  label={isAr ? 'صوت' : 'Voice Volume'}
                  valuePct={(settings.voiceVolume ?? 0.8) * 100}
                  onChangePct={(p) => onUpdateSettings({ voiceVolume: Number((p / 100).toFixed(2)) })}
                />
              </div>

              {/* Preserved Detailed Volume Controls */}
              <div className="pt-1.5 space-y-1 border-t border-white/10">
                <div className="bg-[#121216] border border-white/12 px-3 py-1.5 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-bold text-white">
                    {settings.sfxEnabled ? (
                      <Volume2 className="w-4 h-4 text-[#fbbf24]" />
                    ) : (
                      <VolumeX className="w-4 h-4 text-[#949494]" />
                    )}
                    <span>{isAr ? 'تفعيل المؤثرات الصوتية' : 'Master SFX Enabled'}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ sfxEnabled: !settings.sfxEnabled })}
                    className={`min-h-[28px] px-4 text-xs font-black cursor-pointer ${
                      settings.sfxEnabled
                        ? 'bg-[#fbbf24] text-[#050506]'
                        : 'bg-[#050506] text-[#9e9ea6] border border-white/15'
                    }`}
                  >
                    {settings.sfxEnabled ? (isAr ? 'تشغيل' : 'ON') : isAr ? 'إيقاف' : 'OFF'}
                  </button>
                </div>
                {(
                  [
                    { key: 'weaponVolume', ar: 'صوت الأسلحة', en: 'Weapons Volume', val: settings.weaponVolume ?? 0.85 },
                    { key: 'footstepVolume', ar: 'صوت الخطوات', en: 'Footsteps Volume', val: settings.footstepVolume ?? 0.75 },
                    { key: 'ambientVolume', ar: 'صوت البيئة', en: 'Environment Volume', val: settings.ambientVolume ?? 0.55 },
                    { key: 'teamVolume', ar: 'صوت الفريق', en: 'Team Audio Volume', val: settings.teamVolume ?? 0.85 },
                  ] as const
                ).map((sRow) => (
                  <GoldAudioSlider
                    key={sRow.key}
                    label={isAr ? sRow.ar : sRow.en}
                    valuePct={sRow.val * 100}
                    onChangePct={(p) => onUpdateSettings({ [sRow.key]: Number((p / 100).toFixed(2)) })}
                  />
                ))}
              </div>
            </div>
          )}

          {category === 'network' && (
            <div className="max-w-xl space-y-2.5">
              <div className="bg-[#121216] border border-white/15 p-3 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#9e9ea6]">{isAr ? 'عنوان المضيف المحلي' : 'Primary LAN IP'}</span>
                  <span className="font-mono font-bold text-[#f2cf66]" dir="ltr">
                    {networkInfo ? `${networkInfo.primaryIp}:${networkInfo.port}` : '—'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#9e9ea6]">{isAr ? 'حالة الشبكة المحلية' : 'LAN Discovery'}</span>
                  <span className="font-bold text-white">
                    {networkInfo?.udpDiscoveryActive
                      ? isAr
                        ? 'اكتشاف تلقائي نشط'
                        : 'Auto-Discovery Active'
                      : isAr
                        ? 'وضع الشبكة النشط'
                        : 'Local HTTP Active'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#9e9ea6]">{isAr ? 'الغرف النشطة' : 'Active Rooms'}</span>
                  <span className="font-mono font-bold text-white">{networkInfo?.activeRoomCount ?? 0}</span>
                </div>
                <div className="flex justify-between items-center pt-1 border-t border-white/10">
                  <span className="text-[#9e9ea6]">{isAr ? 'الزمن (Ping)' : 'Ping'}</span>
                  <span
                    dir={pingMs !== null && pingMs >= 0 ? 'ltr' : undefined}
                    className={`font-mono font-black ${pingMs === null ? 'text-white/50' : pingMs < 0 ? 'text-[#f87171]' : pingMs < 60 ? 'text-[#34d399]' : 'text-[#fbbf24]'}`}
                  >
                    {pingMs === null ? '—' : pingMs < 0 ? (isAr ? 'غير متصل' : 'Offline') : `${pingMs} ms`}
                  </span>
                </div>
              </div>
              <div className="bg-[#121216] border border-white/15 p-3 flex items-center gap-2">
                <input
                  type="text"
                  value={settings.lanHostOverride ?? ''}
                  onChange={(e) => onUpdateSettings({ lanHostOverride: e.target.value })}
                  placeholder={isAr ? 'عنوان سيرفر LAN (مثال 192.168.1.5:3000)' : 'LAN Server IP (e.g. 192.168.1.5:3000)'}
                  className="flex-1 h-8 px-2.5 bg-[#050506] border border-white/20 text-xs text-white rounded outline-none focus:border-[#f2cf66]"
                  dir="ltr"
                />
                <button
                  type="button"
                  data-testid="btn-test-lan-ping"
                  onClick={handleTestPing}
                  disabled={pingTesting}
                  className="h-8 px-3 bg-[#f2cf66] text-[#050506] text-xs font-black rounded cursor-pointer whitespace-nowrap disabled:opacity-60"
                >
                  {pingTesting ? '...' : isAr ? 'اختبار الاتصال' : 'Test Ping'}
                </button>
              </div>
              <button
                type="button"
                onClick={onResetSettings}
                className="h-9 px-4 bg-[#1c1c22] border border-white/20 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 text-[#f2cf66]" />
                <span>{isAr ? 'إعادة ضبط الإعدادات' : 'Reset Settings'}</span>
              </button>
              <div className="bg-[#121216] border border-white/15 p-3 flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-white">
                  {isAr ? 'حذف جميع البيانات المحلية' : 'Reset Local Profile'}
                </span>
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="h-8 px-3 bg-[#1c1c22] border border-[#d4af37]/60 text-xs font-bold text-white flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5 text-[#f2cf66]" />
                  <span>{isAr ? 'حذف' : 'Reset'}</span>
                </button>
              </div>
              {confirmReset && (
                <div className="bg-[#1a1508] border border-[#f2cf66] p-2.5 flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#f2cf66]">
                    {isAr ? 'هل أنت متأكد؟' : 'Confirm wipe?'}
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onResetAllData();
                        setConfirmReset(false);
                        onClose();
                      }}
                      className="h-7 px-3 bg-[#f2cf66] text-[#050506] text-xs font-black cursor-pointer"
                    >
                      {isAr ? 'تأكيد' : 'Confirm'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="h-7 px-3 bg-[#1c1c22] border border-white/20 text-xs font-bold text-white cursor-pointer"
                    >
                      {isAr ? 'إلغاء' : 'Cancel'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {category === 'language' && (
            <div className="max-w-md grid grid-cols-2 gap-2.5">
              {langs.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => onUpdateSettings({ language: l.id })}
                  className={`h-11 border text-xs font-black cursor-pointer ${
                    settings.language === l.id
                      ? 'bg-[#f2cf66] border-[#f2cf66] text-[#050506]'
                      : 'bg-[#121216] border-white/15 text-white hover:border-[#d4af37]'
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>
          )}
        </main>

        {/* Bottom Action Footer for HUD Tab */}
        {category === 'in_match' && subTab === 'hud' && (
          <footer className="h-11 px-3 sm:px-5 border-t border-white/15 bg-[#0a0a0d] flex items-center justify-between gap-2 shrink-0">
            <button
              type="button"
              onClick={handleResetAllHuds}
              className="h-8 px-3 bg-[#16161b] hover:bg-[#22222b] border border-white/20 text-[11px] font-bold text-white flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#f2cf66]" />
              <span>{isAr ? 'استعادة الافتراضي' : 'RESET ALL'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                playUiTone('select', settings.sfxEnabled);
                handleAddHudPreset();
              }}
              className="h-8 px-4 bg-[#fbbf24] hover:bg-[#ffe07a] text-[#050506] text-xs font-black tracking-wider uppercase flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{isAr ? 'المزيد من HUD' : 'MORE HUD'}</span>
            </button>
          </footer>
        )}

        {/* Bottom Action Footer for SOUND Tab matching Screenshot 164513 */}
        {category === 'sound' && (
          <footer className="h-11 px-3 sm:px-5 border-t border-white/15 bg-[#0a0a0d] flex items-center justify-end shrink-0">
            <button
              type="button"
              onClick={() => playUiTone('confirm', settings.sfxEnabled)}
              className="h-8 px-5 bg-[#fbbf24] hover:bg-[#ffe07a] text-[#050506] text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-md"
            >
              <span>{isAr ? 'الرسائل السريعة' : 'Quick Messages'}</span>
            </button>
          </footer>
        )}

        {/* Bottom Action Footer for SENSITIVITY Tab matching reference (Reset + Gold TRAINING >>) */}
        {category === 'in_match' && subTab === 'sensitivity' && (
          <footer className="h-10 px-3 sm:px-5 border-t border-white/15 bg-[#0a0a0d] flex items-center justify-between shrink-0">
            <button
              type="button"
              onClick={() => handleApplySensPreset('default')}
              className="w-8 h-8 border border-white/20 bg-[#16161b] hover:border-[#f2cf66] flex items-center justify-center text-white cursor-pointer"
              title={isAr ? 'إعادة ضبط الحساسية' : 'Reset Sensitivity'}
            >
              <RotateCcw className="w-4 h-4 text-[#f2cf66]" />
            </button>

            {onOpenTraining && (
              <button
                type="button"
                onClick={onOpenTraining}
                className="flex items-center gap-1 text-xs font-black tracking-widest uppercase text-[#f2cf66] hover:text-white border-b-2 border-[#f2cf66] pb-0.5 cursor-pointer"
              >
                <span>{isAr ? 'التدريب' : 'TRAINING'}</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            )}
          </footer>
        )}
      </section>
    </div>
  );
}
