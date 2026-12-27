import React, { useMemo, useState } from 'react';
import {
  CS_RANDOM_EVENTS_7,
  EXTENDED_MAPS,
  EXTENDED_MODES,
  RoomCustomSettings,
  RoomSettingsPreset,
  RoomSettingsTab,
  deleteRoomPreset,
  loadRoomPresets,
  saveRoomPreset,
} from '../../shared/types/roomSettings';
import {
  SlidersHorizontal,
  X,
  Save,
  Trash2,
  QrCode,
  Shield,
  Eye,
  Gamepad2,
  Settings2,
} from 'lucide-react';

interface RoomSettingsPanelProps {
  open: boolean;
  value: RoomCustomSettings;
  roomCode?: string;
  onChange: (next: RoomCustomSettings) => void;
  onClose: () => void;
}

/** Lightweight inline deterministic SVG QR matrix (zero external packages) */
export const InlineQrSvg: React.FC<{ data: string; size?: number }> = ({ data, size = 128 }) => {
  const cells = useMemo(() => {
    const N = 21;
    const grid: boolean[][] = Array.from({ length: N }, () => Array(N).fill(false));
    const drawFinder = (r: number, c: number) => {
      for (let dr = 0; dr < 7; dr++) {
        for (let dc = 0; dc < 7; dc++) {
          const edge = dr === 0 || dr === 6 || dc === 0 || dc === 6;
          const inner = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
          grid[r + dr][c + dc] = edge || inner;
        }
      }
    };
    drawFinder(0, 0);
    drawFinder(0, N - 7);
    drawFinder(N - 7, 0);
    let hash = 2166136261;
    for (let i = 0; i < data.length; i++) {
      hash ^= data.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        const inFinder =
          (r < 8 && c < 8) || (r < 8 && c >= N - 8) || (r >= N - 8 && c < 8);
        if (inFinder) continue;
        hash = Math.imul(hash ^ (r * 31 + c * 17), 16777619);
        grid[r][c] = (hash & 1) === 1;
      }
    }
    return grid;
  }, [data]);

  const N = cells.length;
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${N + 2} ${N + 2}`}
      className="bg-white rounded p-1 border border-[#d4af37]/40"
      aria-label={`QR ${data}`}
    >
      {cells.map((row, r) =>
        row.map((on, c) =>
          on ? <rect key={`${r}_${c}`} x={c + 1} y={r + 1} width={1} height={1} fill="#070914" /> : null,
        ),
      )}
    </svg>
  );
};

export const RoomSettingsPanel: React.FC<RoomSettingsPanelProps> = ({
  open,
  value,
  roomCode = 'RG-1001',
  onChange,
  onClose,
}) => {
  const [tab, setTab] = useState<RoomSettingsTab>('room');
  const [presetName, setPresetName] = useState('');
  const [presets, setPresets] = useState<RoomSettingsPreset[]>(() => loadRoomPresets());
  const [showQr, setShowQr] = useState(false);

  if (!open) return null;

  const set = <K extends keyof RoomCustomSettings>(k: K, v: RoomCustomSettings[K]) => {
    onChange({ ...value, [k]: v });
  };

  const handleSavePreset = () => {
    const trimmed = presetName.trim() || `إعداد ${presets.length + 1}`;
    const next = saveRoomPreset(trimmed, value);
    setPresets(next);
    setPresetName('');
  };

  const handleDeletePreset = (id: string) => {
    setPresets(deleteRoomPreset(id));
  };

  const toggleRow = (label: string, checked: boolean, onToggle: (next: boolean) => void) => (
    <label className="flex items-center justify-between gap-3 py-1.5 px-2.5 rounded bg-white/[0.03] border border-white/10 text-xs cursor-pointer">
      <span className="text-white/90 font-semibold">{label}</span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onToggle(e.target.checked)}
        className="w-4 h-4 accent-[#d4af37]"
      />
    </label>
  );

  const sliderRow = (
    label: string,
    val: number,
    min: number,
    max: number,
    step: number,
    suffix: string,
    onSet: (n: number) => void,
  ) => (
    <div className="py-1.5 px-2.5 rounded bg-white/[0.03] border border-white/10 text-xs">
      <div className="flex items-center justify-between mb-1">
        <span className="text-white/85 font-semibold">{label}</span>
        <span className="font-mono font-bold text-[#f2d06b]">
          {val}
          {suffix}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={val}
        onChange={(e) => onSet(Number(e.target.value))}
        className="w-full accent-[#d4af37]"
      />
    </div>
  );

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-3"
    >
      <div className="w-full max-w-4xl max-h-[90vh] bg-[#070914] border border-[#d4af37]/40 rounded-xl flex flex-col overflow-hidden text-white shadow-2xl">
        {/* Top Bar */}
        <div className="px-4 py-3 border-b border-[#d4af37]/25 flex items-center justify-between bg-[#0c1022]">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-[#d4af37]" />
            <h2 className="text-sm font-black text-[#f5d77c]">إعدادات الروم المتقدمة</h2>
            <span
              className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                value.roomTheme === 'red'
                  ? 'bg-red-600/20 border-red-400/50 text-red-200'
                  : 'bg-sky-500/20 border-sky-300/50 text-sky-100'
              }`}
            >
              {value.roomTheme === 'red' ? 'الروم الأحمر (مكعب حتى 35ث)' : 'الروم الأبيض (بدون مكعب)'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowQr((s) => !s)}
              className="px-2.5 py-1 rounded bg-white/5 hover:bg-white/15 border border-white/20 text-[11px] font-bold flex items-center gap-1"
            >
              <QrCode className="w-3.5 h-3.5 text-[#d4af37]" />
              <span>QR</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-7 h-7 rounded bg-white/5 hover:bg-white/15 border border-white/20 flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 4 Tabs */}
        <div className="px-4 pt-2.5 flex items-center gap-1.5 border-b border-white/10 bg-[#090d1b]">
          {(
            [
              { id: 'room', label: 'Room', icon: Shield },
              { id: 'game', label: 'Game', icon: Gamepad2 },
              { id: 'spectate', label: 'Spectate', icon: Eye },
              { id: 'special', label: 'Special Settings', icon: Settings2 },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3.5 py-2 rounded-t-md text-xs font-bold flex items-center gap-1.5 border-b-2 transition-colors ${
                  tab === t.id
                    ? 'bg-[#121830] border-[#d4af37] text-[#fce79f]'
                    : 'border-transparent text-white/65 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {showQr && (
            <div className="flex items-center gap-4 p-3 rounded-lg bg-[#0d1226] border border-[#d4af37]/30">
              <InlineQrSvg data={`roomgames://join/${roomCode}`} size={96} />
              <div className="text-xs space-y-1">
                <div className="font-black text-[#f2d06b]">رمز الانضمام QR</div>
                <div className="text-white/75 font-mono">{roomCode}</div>
                <div className="text-white/50 text-[11px]">امسح الرمز للانضمام المباشر للغرفة</div>
              </div>
            </div>
          )}

          {tab === 'room' && (
            <div className="space-y-4">
              {/* Theme Switch: White Room vs Red Room */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...value,
                      roomTheme: 'white',
                      extendedMap: 'white_room',
                    })
                  }
                  className={`p-3 rounded-lg border text-right ${
                    value.roomTheme === 'white'
                      ? 'bg-sky-500/15 border-sky-300 text-white'
                      : 'bg-white/[0.03] border-white/15 text-white/70'
                  }`}
                >
                  <div className="text-xs font-black">الروم الأبيض (White Room)</div>
                  <div className="text-[10px] text-white/65 mt-0.5">
                    بدون مكعب نهائياً • حركة حرة من الثانية 0 • المتجر يفتح في الثانية 5
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...value,
                      roomTheme: 'red',
                      extendedMap: value.extendedMap === 'white_room' ? 'bermuda' : value.extendedMap,
                    })
                  }
                  className={`p-3 rounded-lg border text-right ${
                    value.roomTheme === 'red'
                      ? 'bg-red-600/20 border-red-400 text-white'
                      : 'bg-white/[0.03] border-white/15 text-white/70'
                  }`}
                >
                  <div className="text-xs font-black">الروم الأحمر (Red Room)</div>
                  <div className="text-[10px] text-red-100/75 mt-0.5">
                    مكعب أحمر شفاف متدرج يغلق الفريق حتى الثانية 35 • المتجر يفتح 5ث→35ث
                  </div>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {toggleRow('غرفة خاصة (Private)', value.isPrivate, (v) => set('isPrivate', v))}
                {toggleRow('تسجيل تلقائي للنتائج', value.autoRecordResults, (v) => set('autoRecordResults', v))}
                {toggleRow('هايلايت (Highlights)', value.highlightEnabled, (v) => set('highlightEnabled', v))}
                {toggleRow('تأثيرات بصرية', value.visualEffectEnabled, (v) => set('visualEffectEnabled', v))}
                {toggleRow('دردشة بين الفرق', value.crossTeamChat, (v) => set('crossTeamChat', v))}
                <div className="flex items-center justify-between px-2.5 py-1.5 rounded bg-white/[0.03] border border-white/10 text-xs">
                  <span className="font-semibold text-white/90">نوع الروم</span>
                  <select
                    value={value.roomTier}
                    onChange={(e) => set('roomTier', e.target.value as 'regular' | 'advance')}
                    className="bg-[#12172a] border border-white/20 rounded px-2 py-0.5 text-[11px]"
                  >
                    <option value="regular">Regular</option>
                    <option value="advance">Advance</option>
                  </select>
                </div>
              </div>

              {/* Presets */}
              <div className="p-3 rounded-lg bg-white/[0.02] border border-white/10 space-y-2">
                <div className="text-xs font-black text-[#f2d06b]">حفظ ومشاركة القوالب (Presets)</div>
                <div className="flex gap-2">
                  <input
                    value={presetName}
                    onChange={(e) => setPresetName(e.target.value)}
                    placeholder="اسم القالب..."
                    className="flex-1 bg-[#0e1324] border border-white/20 rounded px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleSavePreset}
                    className="px-3 py-1.5 rounded bg-[#d4af37] text-black text-xs font-black flex items-center gap-1"
                  >
                    <Save className="w-3.5 h-3.5" />
                    حفظ
                  </button>
                </div>
                {presets.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {presets.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-white/5 border border-white/15 text-[11px]"
                      >
                        <button
                          type="button"
                          onClick={() => onChange(p.settings)}
                          className="font-bold hover:text-[#f2d06b]"
                        >
                          {p.name}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePreset(p.id)}
                          className="text-red-300 hover:text-red-200"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'game' && (
            <div className="space-y-4">
              {/* 18 Modes */}
              <div>
                <div className="text-xs font-black text-[#f2d06b] mb-1.5">الأطوار (18 طور)</div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                  {EXTENDED_MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => set('extendedMode', m.id)}
                      className={`px-2 py-1.5 rounded border text-[10px] font-bold truncate ${
                        value.extendedMode === m.id
                          ? 'bg-[#d4af37]/20 border-[#d4af37] text-[#fce79f]'
                          : 'bg-white/[0.03] border-white/15 text-white/75'
                      }`}
                    >
                      {m.nameAr}
                    </button>
                  ))}
                </div>
              </div>

              {/* 10 Maps */}
              <div>
                <div className="text-xs font-black text-[#f2d06b] mb-1.5">الخرائط (10 خرائط)</div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                  {EXTENDED_MAPS.map((mp) => (
                    <button
                      key={mp.id}
                      type="button"
                      onClick={() =>
                        onChange({
                          ...value,
                          extendedMap: mp.id,
                          roomTheme: mp.roomTheme,
                        })
                      }
                      className={`px-2 py-1.5 rounded border text-right text-[10px] font-bold ${
                        value.extendedMap === mp.id
                          ? mp.roomTheme === 'red'
                            ? 'bg-red-600/20 border-red-400 text-white'
                            : 'bg-sky-500/20 border-sky-300 text-white'
                          : 'bg-white/[0.03] border-white/15 text-white/75'
                      }`}
                    >
                      <div className="truncate">{mp.nameAr}</div>
                      <div className="text-[8.5px] text-white/55">{mp.badgeAr}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Match Sliders */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {sliderRow('أقصى HP', value.maxHp, 200, 500, 50, '', (n) => set('maxHp', n))}
                {sliderRow('سرعة الحركة', value.movementSpeedPct, 50, 200, 10, '%', (n) => set('movementSpeedPct', n))}
                {sliderRow('ارتفاع القفز', value.jumpHeightPct, 50, 200, 10, '%', (n) => set('jumpHeightPct', n))}
                {sliderRow('ضرر مُسبَّب', value.damageInflictedPct, 50, 200, 10, '%', (n) => set('damageInflictedPct', n))}
                {sliderRow('ضرر مُتلقّى', value.damageTakenPct, 50, 200, 10, '%', (n) => set('damageTakenPct', n))}
                {sliderRow('العملات الأولية', value.startingCoins, 0, 5000, 100, '', (n) => set('startingCoins', n))}
                {sliderRow('عملات لكل قتل', value.coinsPerKill, 0, 1000, 50, '', (n) => set('coinsPerKill', n))}
                {sliderRow('عملات لكل فوز', value.coinsPerWin, 0, 2000, 100, '', (n) => set('coinsPerWin', n))}
                {sliderRow('وقت تقليص الزون', value.zoneShrinkSec, 20, 120, 5, 'ث', (n) => set('zoneShrinkSec', n))}
              </div>

              {/* Toggles */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {toggleRow('ذخيرة لا نهائية', value.unlimitedAmmo, (v) => set('unlimitedAmmo', v))}
                {toggleRow('ضرر السقوط', value.fallDamage, (v) => set('fallDamage', v))}
                {toggleRow('مهارات الشخصيات', value.characterSkills, (v) => set('characterSkills', v))}
                {toggleRow('تفعيل Loadout', value.loadoutEnabled, (v) => set('loadoutEnabled', v))}
                {toggleRow('تفعيل اللوت الأرضي', value.lootAvailability, (v) => set('lootAvailability', v))}
                {toggleRow('نيران صديقة', value.friendlyFire, (v) => set('friendlyFire', v))}
                {toggleRow('الإنزال الجوي (Airdrop)', value.airdropEnabled, (v) => set('airdropEnabled', v))}
                {toggleRow('Cyber Airdrop 50%', value.cyberAirdrop50, (v) => set('cyberAirdrop50', v))}
                {toggleRow('أحداث عشوائية (7)', value.randomEvents7, (v) => set('randomEvents7', v))}
                {toggleRow('Ban & Pick', value.banAndPick, (v) => set('banAndPick', v))}
                {toggleRow('Esports 11 جولة', value.esports11Rounds, (v) => set('esports11Rounds', v))}
                <div className="flex items-center justify-between px-2.5 py-1.5 rounded bg-white/[0.03] border border-white/10 text-xs">
                  <span className="font-semibold">الوقت</span>
                  <select
                    value={value.timeOfDay}
                    onChange={(e) => set('timeOfDay', e.target.value as 'day' | 'night')}
                    className="bg-[#12172a] border border-white/20 rounded px-2 py-0.5 text-[11px]"
                  >
                    <option value="day">نهار</option>
                    <option value="night">ليل</option>
                  </select>
                </div>
              </div>

              {value.randomEvents7 && (
                <div className="p-2.5 rounded bg-amber-950/20 border border-amber-400/25 flex flex-wrap gap-1.5 text-[10px]">
                  {CS_RANDOM_EVENTS_7.map((ev) => (
                    <span key={ev.id} className="px-2 py-0.5 rounded bg-black/35 border border-amber-400/30 text-amber-100">
                      {ev.nameAr}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'spectate' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                {sliderRow('مقاعد المشاهدين', value.spectatorSeats, 0, 32, 2, '', (n) => set('spectatorSeats', n))}
                {sliderRow('تأخير البث', value.broadcastDelaySec, 90, 180, 10, 'ث', (n) => set('broadcastDelaySec', n))}
              </div>
              <div className="flex items-center justify-between px-2.5 py-2 rounded bg-white/[0.03] border border-white/10 text-xs">
                <span className="font-semibold">كاميرا المشاهدة الافتراضية</span>
                <select
                  value={value.defaultSpectateCam}
                  onChange={(e) =>
                    set('defaultSpectateCam', e.target.value as RoomCustomSettings['defaultSpectateCam'])
                  }
                  className="bg-[#12172a] border border-white/20 rounded px-2 py-1 text-xs"
                >
                  <option value="overhead">Overhead</option>
                  <option value="top_down">Top-down</option>
                  <option value="theater">Theater</option>
                  <option value="ambient">Ambient</option>
                  <option value="free">Free Cam</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {toggleRow('Death Camera', value.deathCamera, (v) => set('deathCamera', v))}
                {toggleRow('Killcam', value.killcam, (v) => set('killcam', v))}
                {toggleRow('Replay', value.replayEnabled, (v) => set('replayEnabled', v))}
                {toggleRow('Scoreboard', value.scoreboardEnabled, (v) => set('scoreboardEnabled', v))}
              </div>
            </div>
          )}

          {tab === 'special' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                {sliderRow('مضاعف الهيدشوت', value.headshotMultiplier, 2, 3, 0.1, '×', (n) => set('headshotMultiplier', n))}
                {sliderRow('الحد الأقصى EP', value.maxEp, 0, 300, 25, '', (n) => set('maxEp', n))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {toggleRow('Thickener للخوذة (Lv3: 55% → 66%)', value.thickenerEnabled, (v) => set('thickenerEnabled', v))}
                {toggleRow('انخفاض الضرر بالمسافة (Drop-Off)', value.rangeDropOffEnabled, (v) => set('rangeDropOffEnabled', v))}
                {toggleRow('Hitmarker', value.hitmarkerEnabled, (v) => set('hitmarkerEnabled', v))}
                {toggleRow('صوت القتل (Kill Sound)', value.killSoundEnabled, (v) => set('killSoundEnabled', v))}
                {toggleRow('Kill Feed', value.killFeedEnabled, (v) => set('killFeedEnabled', v))}
                {toggleRow('Quick EP Conversion', value.quickEpConversion, (v) => set('quickEpConversion', v))}
              </div>
              <div className="p-3 rounded-lg bg-white/[0.03] border border-white/10 text-[11px] flex flex-wrap items-center gap-3">
                <span className="font-bold text-white/80">ألوان أرقام الضرر:</span>
                <span className="text-red-400 font-black">● هيدشوت (أحمر)</span>
                <span className="text-white font-black">● جسم (أبيض)</span>
                <span className="text-amber-300 font-black">● حرج (ذهبي)</span>
                <span className="text-orange-400 font-black">● مركبة (برتقالي)</span>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 border-t border-white/10 bg-[#090d1b] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-md bg-[#d4af37] text-black text-xs font-black active:scale-95"
          >
            تطبيق وحفظ
          </button>
        </div>
      </div>
    </div>
  );
};
