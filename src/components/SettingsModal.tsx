import { useState } from 'react';
import {
  Crosshair,
  Globe,
  LogOut,
  Mic,
  Monitor,
  PencilLine,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  Volume2,
  VolumeX,
  Wifi,
  X,
} from 'lucide-react';
import {
  createDefaultPresets,
  HudLayoutPreset,
  HudLayoutState,
} from '../storage/hudLayoutStore';
import { AppSettings, GraphicsTier, Language, NetworkInfoResponse, VoiceMode } from '../types/lobby';
import { WeaponGlyph } from '../ui/WeaponGlyph';

interface SettingsModalProps {
  settings: AppSettings;
  networkInfo: NetworkInfoResponse | null;
  layoutState: HudLayoutState;
  onChangeLayoutState: (next: HudLayoutState) => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onResetSettings: () => void;
  onOpenHudEditor: () => void;
  onResetAllData: () => void;
  onClose: () => void;
}

type SideCategory = 'in_match' | 'display' | 'sound' | 'network' | 'language';
type InMatchSubTab = 'hud' | 'controls' | 'sensitivity';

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
      {/* Subtle stylized arena backdrop */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(180deg, #2b2c34 0%, #3d3e46 52%, #1d1e22 52%, #121316 100%)',
        }}
      />

      {/* Top center Preset Label Tab matching reference #1, #2, #6 */}
      <div
        className={`absolute top-0 left-1/2 -translate-x-1/2 px-4 py-0.5 text-[10px] sm:text-[11px] font-black tracking-wider uppercase z-20 ${
          isActive ? 'bg-[#f2cf66] text-[#050506]' : 'bg-[#6f727b]/85 text-white'
        }`}
        style={{ clipPath: 'polygon(0 0, 100% 0, 88% 100%, 12% 100%)' }}
      >
        {preset.name}
      </div>

      {/* Tiny accurate button previews at real coordinates */}
      {/* Minimap */}
      <div
        style={{ left: `${c.minimap.xPct}%`, top: `${c.minimap.yPct}%` }}
        className="absolute -translate-x-1/2 -translate-y-1/2 w-6 h-6 bg-[#0a0a0d]/85 border border-white/50 pointer-events-none"
      />
      {/* Weapon Box */}
      <div
        style={{ left: `${c.weapon_switch.xPct}%`, top: `max(12%, ${c.weapon_switch.yPct}%)` }}
        className="absolute -translate-x-1/2 bg-[#0a0a0d]/85 border border-white/45 px-1 py-0.5 pointer-events-none flex items-center gap-1"
      >
        <span className="text-[6px] font-mono font-bold text-white leading-none">30/120</span>
        <WeaponGlyph weaponId="assault_rifle" className="w-5 h-2 text-white" />
      </div>
      {/* Vitals */}
      <div
        style={{ left: `${c.vitals.xPct}%`, top: `${c.vitals.yPct}%` }}
        className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col gap-0.5 pointer-events-none"
      >
        <div className="w-12 h-[2px] bg-[#f2cf66]" />
        <div className="w-16 h-[3.5px] bg-white" />
      </div>
      {/* Joystick */}
      <div
        style={{ left: `${c.joystick.xPct}%`, top: `${c.joystick.yPct}%` }}
        className="absolute -translate-x-1/2 -translate-y-1/2 w-6 h-6 rounded-full border border-white/55 bg-black/45 flex items-center justify-center pointer-events-none"
      >
        <div className="w-2.5 h-2.5 rounded-full bg-[#d4af37]" />
      </div>
      {/* Fire */}
      <div
        style={{ left: `${c.fire.xPct}%`, top: `${c.fire.yPct}%` }}
        className="absolute -translate-x-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-[#d4af37]/90 border border-white pointer-events-none"
      />
      {/* Left Fire */}
      <div
        style={{ left: `${c.fire_left.xPct}%`, top: `${c.fire_left.yPct}%` }}
        className="absolute -translate-x-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-white/30 border border-white/75 pointer-events-none"
      />
      {/* Scope */}
      <div
        style={{ left: `${c.aim.xPct}%`, top: `${c.aim.yPct}%` }}
        className="absolute -translate-x-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-black/60 border border-white/75 pointer-events-none"
      />
      {/* Jump & Crouch & Gloo & Reload */}
      <div
        style={{ left: `${c.jump.xPct}%`, top: `${c.jump.yPct}%` }}
        className="absolute -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-black/60 border border-white/70 pointer-events-none"
      />
      <div
        style={{ left: `${c.crouch.xPct}%`, top: `${c.crouch.yPct}%` }}
        className="absolute -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-black/60 border border-white/70 pointer-events-none"
      />
      <div
        style={{ left: `${c.gloo.xPct}%`, top: `${c.gloo.yPct}%` }}
        className="absolute -translate-x-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-black/60 border border-[#f2cf66]/80 pointer-events-none"
      />

      {/* Centered Bold Gold CUSTOM Button on active HUD card matching reference #1, #2, #6! */}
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

export function SettingsModal({
  settings,
  networkInfo,
  layoutState,
  onChangeLayoutState,
  onUpdateSettings,
  onResetSettings,
  onOpenHudEditor,
  onResetAllData,
  onClose,
}: SettingsModalProps) {
  const isAr = settings.language === 'ar';
  const [category, setCategory] = useState<SideCategory>('in_match');
  const [subTab, setSubTab] = useState<InMatchSubTab>('hud');
  const [confirmReset, setConfirmReset] = useState(false);

  const sidebarItems: { id: SideCategory; label: string; icon: React.ReactNode }[] = [
    { id: 'in_match', label: isAr ? 'التحكم واللعب' : 'IN-MATCH', icon: <Crosshair className="w-4 h-4" /> },
    { id: 'display', label: isAr ? 'الرسومات' : 'DISPLAY', icon: <Monitor className="w-4 h-4" /> },
    { id: 'sound', label: isAr ? 'الصوت' : 'SOUND', icon: <Volume2 className="w-4 h-4" /> },
    { id: 'network', label: isAr ? 'الشبكة' : 'NETWORK', icon: <Wifi className="w-4 h-4" /> },
    { id: 'language', label: isAr ? 'اللغة' : 'LANGUAGE', icon: <Globe className="w-4 h-4" /> },
  ];

  const subTabs: { id: InMatchSubTab; label: string }[] = [
    { id: 'hud', label: 'HUD' },
    { id: 'controls', label: isAr ? 'التحكم' : 'CONTROLS' },
    { id: 'sensitivity', label: isAr ? 'الحساسية' : 'SENSITIVITY' },
  ];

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
      {/* LEFT / START SIDEBAR matching reference #1, #2, #6 */}
      <aside className="w-[144px] sm:w-[178px] bg-[#0a0a0d] border-e border-white/15 flex flex-col justify-between shrink-0 py-3">
        <div className="space-y-0.5 pt-2 sm:pt-4">
          {sidebarItems.map((item) => {
            const active = category === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setCategory(item.id)}
                className={`w-full h-10 px-3 sm:px-4 flex items-center gap-2.5 text-xs font-black tracking-wide transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#f2cf66] text-[#050506]'
                    : 'text-white/85 hover:bg-white/10 hover:text-white'
                }`}
              >
                {item.icon}
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Bottom Sidebar Return to Lobby button */}
        <div className="px-2.5">
          <button
            type="button"
            onClick={onClose}
            className="w-full h-9 px-3 bg-[#15151b] hover:bg-[#22222b] border border-white/20 text-[11px] font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5 text-[#f2cf66]" />
            <span className="truncate">{isAr ? 'العودة للوبي' : 'BACK TO LOBBY'}</span>
          </button>
        </div>
      </aside>

      {/* MAIN RIGHT AREA */}
      <section className="flex-1 min-w-0 flex flex-col bg-[#08080b]">
        {/* Top Header Bar: SETTINGS + Close X */}
        <header className="h-11 px-4 sm:px-5 border-b border-white/15 flex items-center justify-between shrink-0">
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

        {/* Sub-Tabs Strip inside IN-MATCH matching reference #1, #2, #6 */}
        {category === 'in_match' && (
          <div className="px-3 sm:px-5 pt-2.5 shrink-0">
            <div className="grid grid-cols-3 bg-[#141418] border border-white/15 max-w-xl">
              {subTabs.map((t) => {
                const active = subTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSubTab(t.id)}
                    className={`h-8 sm:h-9 text-xs font-black tracking-widest uppercase cursor-pointer relative ${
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

        {/* Scrollable Content */}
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
            <div className="max-w-xl space-y-2.5">
              <div className="bg-[#121216] border border-white/15 p-3 flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-extrabold text-white">
                    {isAr ? 'محرر أماكن الأزرار (HUD)' : 'Custom HUD Editor'}
                  </div>
                  <div className="text-[10px] text-[#9e9ea6]">
                    {isAr
                      ? 'اسحب كل زر لتغيير مكانه وحجمه وشفافيته'
                      : 'Drag buttons freely to adjust position, size, and opacity'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onOpenHudEditor}
                  className="h-9 px-4 bg-[#f2cf66] text-[#050506] text-xs font-black flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <PencilLine className="w-3.5 h-3.5" />
                  <span>{isAr ? 'تخصيص' : 'CUSTOM'}</span>
                </button>
              </div>

              <div className="bg-[#121216] border border-white/15 p-3 flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-extrabold text-white">
                    {isAr ? 'إعادة ضبط جميع تخطيطات HUD' : 'Reset All HUD Layouts'}
                  </div>
                  <div className="text-[10px] text-[#9e9ea6]">
                    {isAr ? 'استعادة HUD 1 إلى HUD 4 الافتراضية' : 'Restore default HUD 1–4 templates'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleResetAllHuds}
                  className="h-8 px-3 bg-[#1c1c22] border border-white/20 text-xs font-bold text-white flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-[#f2cf66]" />
                  <span>{isAr ? 'إعادة' : 'Reset'}</span>
                </button>
              </div>
            </div>
          )}

          {category === 'in_match' && subTab === 'sensitivity' && (
            <div className="max-w-xl space-y-3">
              <div className="bg-[#121216] border border-white/15 p-3.5 space-y-3">
                <label className="block space-y-1">
                  <div className="flex justify-between text-xs font-bold text-white">
                    <span>{isAr ? 'حساسية الكاميرا (عام)' : 'Look Sensitivity (General)'}</span>
                    <span className="font-mono text-[#f2cf66]">{settings.sensitivity.toFixed(1)}</span>
                  </div>
                  <input
                    type="range"
                    min={0.4}
                    max={2.4}
                    step={0.1}
                    value={settings.sensitivity}
                    onChange={(e) => onUpdateSettings({ sensitivity: Number(e.target.value) })}
                    className="w-full accent-[#f2cf66]"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between text-xs font-bold text-white">
                    <span>{isAr ? 'حساسية التلسكوب (Scope)' : 'Scope Sensitivity (ADS)'}</span>
                    <span className="font-mono text-[#f2cf66]">{settings.aimSensitivity.toFixed(1)}</span>
                  </div>
                  <input
                    type="range"
                    min={0.3}
                    max={1.8}
                    step={0.1}
                    value={settings.aimSensitivity}
                    onChange={(e) => onUpdateSettings({ aimSensitivity: Number(e.target.value) })}
                    className="w-full accent-[#f2cf66]"
                  />
                </label>
              </div>
            </div>
          )}

          {category === 'display' && (
            <div className="max-w-xl space-y-2.5">
              <div>
                <div className="text-xs font-bold text-white mb-1.5">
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
                          ? 'bg-[#f2cf66] border-[#f2cf66] text-[#050506]'
                          : 'bg-[#121216] border-white/15 text-white hover:border-[#d4af37]'
                      }`}
                    >
                      {tier.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-[#121216] border border-white/15 px-3 py-2 flex items-center justify-between">
                <span className="text-xs font-bold text-white">
                  {isAr ? 'تفعيل الظلال' : 'Enable Shadows'}
                </span>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ shadowsEnabled: !settings.shadowsEnabled })}
                  className={`px-3 py-1 text-xs font-black cursor-pointer ${
                    settings.shadowsEnabled
                      ? 'bg-[#f2cf66] text-[#050506]'
                      : 'bg-[#050506] text-[#9e9ea6] border border-white/15'
                  }`}
                >
                  {settings.shadowsEnabled ? (isAr ? 'مفعّل' : 'ON') : isAr ? 'مغلق' : 'OFF'}
                </button>
              </div>

              <div className="bg-[#121216] border border-white/15 px-3 py-2 flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-bold text-white">
                  <RefreshCw className="w-4 h-4 text-[#f2cf66]" />
                  <span>{isAr ? 'تدوير تلقائي باللوبي' : 'Auto-Rotate Hero'}</span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({ autoRotateCharacter: !settings.autoRotateCharacter })
                  }
                  className={`px-3 py-1 text-xs font-black cursor-pointer ${
                    settings.autoRotateCharacter
                      ? 'bg-[#f2cf66] text-[#050506]'
                      : 'bg-[#050506] text-[#9e9ea6] border border-white/15'
                  }`}
                >
                  {settings.autoRotateCharacter ? (isAr ? 'مفعّل' : 'ON') : isAr ? 'مغلق' : 'OFF'}
                </button>
              </div>
            </div>
          )}

          {category === 'sound' && (
            <div className="max-w-xl space-y-2.5">
              <div className="bg-[#121216] border border-white/15 px-3 py-2 flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-bold text-white">
                  {settings.sfxEnabled ? (
                    <Volume2 className="w-4 h-4 text-[#f2cf66]" />
                  ) : (
                    <VolumeX className="w-4 h-4 text-[#949494]" />
                  )}
                  <span>{isAr ? 'المؤثرات الصوتية' : 'Sound Effects'}</span>
                </div>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ sfxEnabled: !settings.sfxEnabled })}
                  className={`px-3 py-1 text-xs font-black cursor-pointer ${
                    settings.sfxEnabled
                      ? 'bg-[#f2cf66] text-[#050506]'
                      : 'bg-[#050506] text-[#9e9ea6] border border-white/15'
                  }`}
                >
                  {settings.sfxEnabled ? (isAr ? 'مفعّل' : 'ON') : isAr ? 'مغلق' : 'OFF'}
                </button>
              </div>

              <div className="bg-[#121216] border border-white/15 p-3 space-y-2">
                <label className="block space-y-0.5">
                  <div className="flex justify-between text-xs font-bold text-white">
                    <span>{isAr ? 'مستوى SFX' : 'SFX Volume'}</span>
                    <span className="font-mono text-[#f2cf66]">{Math.round(settings.sfxVolume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.sfxVolume}
                    onChange={(e) => onUpdateSettings({ sfxVolume: Number(e.target.value) })}
                    className="w-full accent-[#f2cf66]"
                  />
                </label>

                <label className="block space-y-0.5">
                  <div className="flex justify-between text-xs font-bold text-white">
                    <span>{isAr ? 'الموسيقى' : 'Music Volume'}</span>
                    <span className="font-mono text-[#f2cf66]">{Math.round(settings.musicVolume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.musicVolume}
                    onChange={(e) => onUpdateSettings({ musicVolume: Number(e.target.value) })}
                    className="w-full accent-[#f2cf66]"
                  />
                </label>

                <div className="flex items-center justify-between pt-1">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-white">
                    <Mic className="w-4 h-4 text-[#f2cf66]" />
                    {isAr ? 'وضع الصوت' : 'Voice Mode'}
                  </span>
                  <select
                    value={settings.voiceMode}
                    onChange={(e) => onUpdateSettings({ voiceMode: e.target.value as VoiceMode })}
                    className="h-8 bg-[#050506] border border-white/20 px-2 text-xs font-bold text-white"
                  >
                    <option value="off">{isAr ? 'مغلق' : 'Off'}</option>
                    <option value="listen">{isAr ? 'استماع فقط' : 'Listen'}</option>
                    <option value="talk">{isAr ? 'تحدث' : 'Talk'}</option>
                    <option value="both">{isAr ? 'استماع وتحدث' : 'Both'}</option>
                  </select>
                </div>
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
                  <span className="text-[#9e9ea6]">{isAr ? 'بث UDP' : 'UDP Broadcast'}</span>
                  <span className="font-bold text-white">
                    {networkInfo?.udpDiscoveryActive
                      ? `${isAr ? 'نشط' : 'Active'} (${networkInfo.udpPort})`
                      : isAr
                        ? 'مقيّد / HTTP نشط'
                        : 'Restricted / HTTP Active'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#9e9ea6]">{isAr ? 'الغرف النشطة' : 'Active Rooms'}</span>
                  <span className="font-mono font-bold text-white">{networkInfo?.activeRoomCount ?? 0}</span>
                </div>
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

        {/* Bottom Footer Action Bar inside HUD Tab matching reference #1 & #6 (MORE HUD Gold CTA) */}
        {category === 'in_match' && subTab === 'hud' && (
          <footer className="h-12 px-3 sm:px-5 border-t border-white/15 bg-[#0a0a0d] flex items-center justify-between gap-2 shrink-0">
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
              onClick={handleAddHudPreset}
              className="h-9 px-5 bg-[#f2cf66] hover:bg-[#ffe07a] text-[#050506] text-xs font-black tracking-wider uppercase flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{isAr ? 'إضافة تخطيط HUD' : 'MORE HUD'}</span>
            </button>
          </footer>
        )}
      </section>
    </div>
  );
}
