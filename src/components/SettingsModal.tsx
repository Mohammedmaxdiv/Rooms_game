import { useState } from 'react';
import {
  Crosshair,
  Globe,
  LayoutTemplate,
  Mic,
  Monitor,
  RefreshCw,
  RotateCcw,
  Trash2,
  Volume2,
  VolumeX,
  Wifi,
  X,
} from 'lucide-react';
import { AppSettings, GraphicsTier, Language, NetworkInfoResponse, VoiceMode } from '../types/lobby';

interface SettingsModalProps {
  settings: AppSettings;
  networkInfo: NetworkInfoResponse | null;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onResetSettings: () => void;
  onOpenHudEditor: () => void;
  onResetAllData: () => void;
  onClose: () => void;
}

type SettingsTab = 'graphics' | 'audio' | 'controls' | 'network' | 'language';

export function SettingsModal({
  settings,
  networkInfo,
  onUpdateSettings,
  onResetSettings,
  onOpenHudEditor,
  onResetAllData,
  onClose,
}: SettingsModalProps) {
  const isAr = settings.language === 'ar';
  const [tab, setTab] = useState<SettingsTab>('graphics');
  const [confirmReset, setConfirmReset] = useState(false);

  const tiers: { id: GraphicsTier; label: string }[] = [
    { id: 'low', label: isAr ? 'منخفض' : 'Low' },
    { id: 'medium', label: isAr ? 'متوسط' : 'Medium' },
    { id: 'high', label: isAr ? 'عالي' : 'High' },
  ];

  const langs: { id: Language; label: string }[] = [
    { id: 'ar', label: 'العربية (RTL)' },
    { id: 'en', label: 'English (LTR)' },
  ];

  const tabs: { id: SettingsTab; label: string; icon: React.ReactNode }[] = [
    { id: 'graphics', label: isAr ? 'الجرافيكس' : 'Graphics', icon: <Monitor className="w-3.5 h-3.5" /> },
    { id: 'audio', label: isAr ? 'الصوت' : 'Audio', icon: <Volume2 className="w-3.5 h-3.5" /> },
    { id: 'controls', label: isAr ? 'التحكم' : 'Controls', icon: <Crosshair className="w-3.5 h-3.5" /> },
    { id: 'network', label: isAr ? 'الشبكة' : 'Network', icon: <Wifi className="w-3.5 h-3.5" /> },
    { id: 'language', label: isAr ? 'اللغة' : 'Language', icon: <Globe className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85">
      <div
        className="rg-panel w-full max-w-lg max-h-[88vh] flex flex-col rounded-2xl overflow-hidden"
        dir={isAr ? 'rtl' : 'ltr'}
      >
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-[#8c6d1f]/40 bg-[#0b0b0d]">
          <h2 className="text-base font-extrabold text-white">
            {isAr ? 'الإعدادات' : 'Settings'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rg-btn-dark w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer"
            aria-label={isAr ? 'إغلاق' : 'Close'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Category Tabs */}
        <div className="flex items-center gap-1.5 p-2 border-b border-[#8c6d1f]/30 bg-[#050506] overflow-x-auto">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`h-8 px-2.5 rounded-lg flex items-center gap-1.5 text-[11px] font-extrabold whitespace-nowrap cursor-pointer ${
                tab === item.id
                  ? 'bg-[#d4af37] text-[#050506]'
                  : 'bg-[#141418] text-white border border-white/10 hover:border-[#8c6d1f]'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {tab === 'graphics' && (
            <>
              <div>
                <div className="text-xs font-bold text-white mb-2">
                  {isAr ? 'جودة الرسومات ثلاثية الأبعاد' : '3D Graphics Quality'}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {tiers.map((tier) => (
                    <button
                      key={tier.id}
                      type="button"
                      onClick={() => onUpdateSettings({ graphicsTier: tier.id })}
                      className={`h-9 rounded-xl border text-xs font-extrabold cursor-pointer ${
                        settings.graphicsTier === tier.id
                          ? 'bg-[#d4af37] border-[#f2cf66] text-[#050506]'
                          : 'bg-[#141418] border-white/15 text-white hover:border-[#8c6d1f]'
                      }`}
                    >
                      {tier.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rg-card rounded-xl px-3 py-2.5 flex items-center justify-between">
                <span className="text-xs font-bold text-white">
                  {isAr ? 'تفعيل الظلال الواقعية' : 'Enable 3D Shadows'}
                </span>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ shadowsEnabled: !settings.shadowsEnabled })}
                  className={`px-3 py-1 rounded-lg text-xs font-extrabold cursor-pointer ${
                    settings.shadowsEnabled
                      ? 'bg-[#d4af37] text-[#050506]'
                      : 'bg-[#050506] text-[#949494] border border-white/15'
                  }`}
                >
                  {settings.shadowsEnabled ? (isAr ? 'مفعّل' : 'ON') : isAr ? 'مغلق' : 'OFF'}
                </button>
              </div>

              <div className="rg-card rounded-xl px-3 py-2.5 flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-bold text-white">
                  <RefreshCw className="w-4 h-4 text-[#d4af37]" />
                  <span>{isAr ? 'تدوير تلقائي للشخصية باللوبي' : 'Auto-Rotate Lobby Character'}</span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({ autoRotateCharacter: !settings.autoRotateCharacter })
                  }
                  className={`px-3 py-1 rounded-lg text-xs font-extrabold cursor-pointer ${
                    settings.autoRotateCharacter
                      ? 'bg-[#d4af37] text-[#050506]'
                      : 'bg-[#050506] text-[#949494] border border-white/15'
                  }`}
                >
                  {settings.autoRotateCharacter ? (isAr ? 'مفعّل' : 'ON') : isAr ? 'مغلق' : 'OFF'}
                </button>
              </div>
            </>
          )}

          {tab === 'audio' && (
            <>
              <div className="rg-card rounded-xl px-3 py-2.5 flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-bold text-white">
                  {settings.sfxEnabled ? (
                    <Volume2 className="w-4 h-4 text-[#d4af37]" />
                  ) : (
                    <VolumeX className="w-4 h-4 text-[#949494]" />
                  )}
                  <span>{isAr ? 'تفعيل المؤثرات الصوتية' : 'Sound Effects'}</span>
                </div>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ sfxEnabled: !settings.sfxEnabled })}
                  className={`px-3 py-1 rounded-lg text-xs font-extrabold cursor-pointer ${
                    settings.sfxEnabled
                      ? 'bg-[#d4af37] text-[#050506]'
                      : 'bg-[#050506] text-[#949494] border border-white/15'
                  }`}
                >
                  {settings.sfxEnabled ? (isAr ? 'مفعّل' : 'ON') : isAr ? 'مغلق' : 'OFF'}
                </button>
              </div>

              <div className="space-y-3 rg-card rounded-xl p-3">
                <label className="block space-y-1">
                  <div className="flex justify-between text-xs font-bold text-white">
                    <span>{isAr ? 'مستوى المؤثرات (SFX)' : 'SFX Volume'}</span>
                    <span className="font-mono text-[#d4af37]">{Math.round(settings.sfxVolume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.sfxVolume}
                    onChange={(e) => onUpdateSettings({ sfxVolume: Number(e.target.value) })}
                    className="w-full accent-[#d4af37]"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between text-xs font-bold text-white">
                    <span>{isAr ? 'مستوى الموسيقى' : 'Music Volume'}</span>
                    <span className="font-mono text-[#d4af37]">{Math.round(settings.musicVolume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.musicVolume}
                    onChange={(e) => onUpdateSettings({ musicVolume: Number(e.target.value) })}
                    className="w-full accent-[#d4af37]"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between text-xs font-bold text-white">
                    <span>{isAr ? 'مستوى الدردشة الصوتية' : 'Voice Volume'}</span>
                    <span className="font-mono text-[#d4af37]">{Math.round(settings.voiceVolume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.voiceVolume}
                    onChange={(e) => onUpdateSettings({ voiceVolume: Number(e.target.value) })}
                    className="w-full accent-[#d4af37]"
                  />
                </label>
              </div>

              <div className="rg-card rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-white">
                    <Mic className="w-4 h-4 text-[#d4af37]" />
                    {isAr ? 'وضع الصوت' : 'Voice Mode'}
                  </span>
                  <select
                    value={settings.voiceMode}
                    onChange={(e) => onUpdateSettings({ voiceMode: e.target.value as VoiceMode })}
                    className="h-8 rounded-lg bg-[#050506] border border-[#8c6d1f]/50 px-2 text-xs font-bold text-white"
                  >
                    <option value="off">{isAr ? 'مغلق' : 'Off'}</option>
                    <option value="listen">{isAr ? 'استماع فقط' : 'Listen'}</option>
                    <option value="talk">{isAr ? 'تحدث' : 'Talk'}</option>
                    <option value="both">{isAr ? 'استماع وتحدث' : 'Both'}</option>
                  </select>
                </div>
                <p className="text-[10px] text-[#949494]">
                  {isAr
                    ? 'ملاحظة: بث الصوت الحقيقي بين الهواتف عبر LAN غير مكتمل بعد.'
                    : 'Note: Real peer-to-peer LAN voice audio streaming is not yet implemented.'}
                </p>
              </div>
            </>
          )}

          {tab === 'controls' && (
            <>
              <div className="space-y-3 rg-card rounded-xl p-3">
                <label className="block space-y-1">
                  <div className="flex justify-between text-xs font-bold text-white">
                    <span>{isAr ? 'حساسية الكاميرا' : 'Look Sensitivity'}</span>
                    <span className="font-mono text-[#d4af37]">{settings.sensitivity.toFixed(1)}</span>
                  </div>
                  <input
                    type="range"
                    min={0.4}
                    max={2.4}
                    step={0.1}
                    value={settings.sensitivity}
                    onChange={(e) => onUpdateSettings({ sensitivity: Number(e.target.value) })}
                    className="w-full accent-[#d4af37]"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between text-xs font-bold text-white">
                    <span>{isAr ? 'حساسية التصويب (ADS)' : 'ADS Aim Sensitivity'}</span>
                    <span className="font-mono text-[#d4af37]">{settings.aimSensitivity.toFixed(1)}</span>
                  </div>
                  <input
                    type="range"
                    min={0.3}
                    max={1.8}
                    step={0.1}
                    value={settings.aimSensitivity}
                    onChange={(e) => onUpdateSettings({ aimSensitivity: Number(e.target.value) })}
                    className="w-full accent-[#d4af37]"
                  />
                </label>
              </div>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenHudEditor();
                }}
                className="rg-btn-gold w-full h-11 rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer"
              >
                <LayoutTemplate className="w-4 h-4" />
                <span>{isAr ? 'فتح محرر أماكن الأزرار (HUD Editor)' : 'Open HUD Layout Editor'}</span>
              </button>
            </>
          )}

          {tab === 'network' && (
            <div className="space-y-3">
              <div className="rg-card rounded-xl p-3 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#949494]">{isAr ? 'عنوان المضيف المحلي' : 'Primary LAN IP'}</span>
                  <span className="font-mono font-bold text-[#d4af37]" dir="ltr">
                    {networkInfo ? `${networkInfo.primaryIp}:${networkInfo.port}` : '—'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#949494]">{isAr ? 'بث UDP' : 'UDP Broadcast'}</span>
                  <span className="font-bold text-white">
                    {networkInfo?.udpDiscoveryActive
                      ? `${isAr ? 'نشط' : 'Active'} (${networkInfo.udpPort})`
                      : isAr
                        ? 'مقيّد / HTTP نشط'
                        : 'Restricted / HTTP Active'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#949494]">{isAr ? 'الغرف النشطة' : 'Active Rooms'}</span>
                  <span className="font-mono font-bold text-white">{networkInfo?.activeRoomCount ?? 0}</span>
                </div>
              </div>

              <div className="rg-card rounded-xl p-3 text-[11px] text-[#949494] leading-relaxed">
                {isAr
                  ? 'ملاحظة Android: استضافة سيرفر Node/Express محلي تعمل في المتصفح/الكمبيوتر مباشرة. لتحويل الهاتف نفسه إلى سيرفر خلفي كامل دون إنترنت يتطلب خدمة أصلية Kotlin Foreground Service.'
                  : 'Android Note: Hosting the Node/Express LAN server runs directly on desktop/web environments. Background phone-to-phone hosting inside APK requires a native Kotlin Foreground Service bridge.'}
              </div>
            </div>
          )}

          {tab === 'language' && (
            <div className="grid grid-cols-2 gap-2">
              {langs.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => onUpdateSettings({ language: l.id })}
                  className={`h-11 rounded-xl border text-xs font-extrabold cursor-pointer ${
                    settings.language === l.id
                      ? 'bg-[#d4af37] border-[#f2cf66] text-[#050506]'
                      : 'bg-[#141418] border-white/15 text-white hover:border-[#8c6d1f]'
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>
          )}

          {/* Reset Actions */}
          <div className="pt-2 border-t border-white/10 space-y-2.5">
            <button
              type="button"
              onClick={onResetSettings}
              className="rg-btn-dark w-full h-9 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#d4af37]" />
              <span>{isAr ? 'إعادة ضبط الإعدادات الافتراضية' : 'Reset Settings to Default'}</span>
            </button>

            <div className="rg-card rounded-xl p-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-white">
                    {isAr ? 'حذف جميع البيانات المحلية' : 'Reset Local Profile'}
                  </div>
                  <div className="text-[10px] text-[#949494]">
                    {isAr ? 'يعيد المستوى إلى Lv.1 والبيانات إلى الصفر' : 'Resets level to Lv.1 and clears stats'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="rg-btn-dark h-8 px-3 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer border-[#d4af37]/60"
                >
                  <Trash2 className="w-3.5 h-3.5 text-[#d4af37]" />
                  <span>{isAr ? 'حذف' : 'Reset'}</span>
                </button>
              </div>
              {confirmReset && (
                <div className="mt-2.5 pt-2.5 border-t border-white/10 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-[#f2cf66]">
                    {isAr ? 'هل أنت متأكد تماماً؟' : 'Confirm full wipe?'}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onResetAllData();
                        setConfirmReset(false);
                        onClose();
                      }}
                      className="rg-btn-gold h-7 px-3 rounded-lg text-[11px] font-extrabold cursor-pointer"
                    >
                      {isAr ? 'تأكيد' : 'Confirm'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="rg-btn-dark h-7 px-3 rounded-lg text-[11px] font-bold cursor-pointer"
                    >
                      {isAr ? 'إلغاء' : 'Cancel'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
