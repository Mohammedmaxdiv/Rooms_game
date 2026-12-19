import { useState } from 'react';
import { Globe, Monitor, RefreshCw, ShieldAlert, Trash2, Volume2, VolumeX, X } from 'lucide-react';
import { Translations } from '../data/i18n';
import { AppSettings, GraphicsTier, Language } from '../types/lobby';

interface SettingsModalProps {
  settings: AppSettings;
  t: Translations;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onResetAllData: () => void;
  onClose: () => void;
}

export function SettingsModal({
  settings,
  t,
  onUpdateSettings,
  onResetAllData,
  onClose,
}: SettingsModalProps) {
  const [confirmReset, setConfirmReset] = useState(false);

  const tiers: { id: GraphicsTier; label: string }[] = [
    { id: 'low', label: t.gfxLow },
    { id: 'medium', label: t.gfxMedium },
    { id: 'high', label: t.gfxHigh },
  ];

  const langs: { id: Language; label: string }[] = [
    { id: 'ar', label: 'العربية (RTL)' },
    { id: 'en', label: 'English (LTR)' },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm">
      <div
        className="w-full max-w-md rounded-2xl bg-[#130d2f]/95 border border-violet-400/45 shadow-2xl overflow-hidden"
        dir={t.dir}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
          <h2 className="text-base font-extrabold text-white">{t.settingsTitle}</h2>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
            aria-label={t.close}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 max-h-[75vh] overflow-y-auto">
          {/* Language */}
          <div>
            <div className="flex items-center gap-2 text-xs font-bold text-slate-200 mb-2">
              <Globe className="w-4 h-4 text-sky-300" />
              <span>{t.languageLabel}</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {langs.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => onUpdateSettings({ language: l.id })}
                  className={`h-9 rounded-xl border text-xs font-bold transition cursor-pointer ${
                    settings.language === l.id
                      ? 'bg-violet-600 border-amber-300 text-white'
                      : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>
          </div>

          {/* Graphics Tier */}
          <div>
            <div className="flex items-center gap-2 text-xs font-bold text-slate-200 mb-2">
              <Monitor className="w-4 h-4 text-violet-300" />
              <span>{t.graphicsLabel}</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {tiers.map((tier) => (
                <button
                  key={tier.id}
                  type="button"
                  onClick={() => onUpdateSettings({ graphicsTier: tier.id })}
                  className={`h-9 rounded-xl border text-xs font-bold transition cursor-pointer ${
                    settings.graphicsTier === tier.id
                      ? 'bg-sky-600 border-sky-300 text-white'
                      : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {tier.label}
                </button>
              ))}
            </div>
          </div>

          {/* Toggles */}
          <div className="space-y-2">
            <div className="flex items-center justify-between rounded-xl bg-white/5 border border-white/10 px-3 py-2.5">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-200">
                <RefreshCw className="w-4 h-4 text-amber-300" />
                <span>{t.autoRotateLabel}</span>
              </div>
              <button
                type="button"
                onClick={() => onUpdateSettings({ autoRotateCharacter: !settings.autoRotateCharacter })}
                className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                  settings.autoRotateCharacter ? 'bg-amber-400 text-[#120b2e]' : 'bg-white/10 text-slate-300'
                }`}
              >
                {settings.autoRotateCharacter ? t.on : t.off}
              </button>
            </div>

            <div className="flex items-center justify-between rounded-xl bg-white/5 border border-white/10 px-3 py-2.5">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-200">
                {settings.sfxEnabled ? (
                  <Volume2 className="w-4 h-4 text-emerald-300" />
                ) : (
                  <VolumeX className="w-4 h-4 text-slate-400" />
                )}
                <span>{t.sfxLabel}</span>
              </div>
              <button
                type="button"
                onClick={() => onUpdateSettings({ sfxEnabled: !settings.sfxEnabled })}
                className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                  settings.sfxEnabled ? 'bg-emerald-500 text-[#052e16]' : 'bg-white/10 text-slate-300'
                }`}
              >
                {settings.sfxEnabled ? t.on : t.off}
              </button>
            </div>
          </div>

          {/* Honest Android Hosting Caveat */}
          <div className="rounded-xl bg-amber-500/10 border border-amber-400/30 p-3 flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
            <div>
              <div className="text-xs font-bold text-amber-200">{t.androidNoteTitle}</div>
              <p className="mt-1 text-[11px] text-amber-100/85 leading-relaxed">{t.androidNoteDesc}</p>
            </div>
          </div>

          {/* Reset Local Data */}
          <div className="rounded-xl bg-rose-500/10 border border-rose-400/30 p-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-rose-200">{t.resetDataLabel}</div>
                <div className="text-[11px] text-rose-100/75 mt-0.5">{t.resetDataDesc}</div>
              </div>
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 px-3 py-1.5 text-xs font-bold text-white shrink-0 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {t.resetDataBtn}
              </button>
            </div>
            {confirmReset && (
              <div className="mt-3 pt-2.5 border-t border-rose-400/25">
                <p className="text-xs font-bold text-white">{t.resetConfirmTitle}</p>
                <p className="text-[11px] text-rose-100/80 mt-0.5">{t.resetConfirmDesc}</p>
                <div className="mt-2 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onResetAllData();
                      setConfirmReset(false);
                      onClose();
                    }}
                    className="h-8 px-3 rounded-lg bg-rose-500 text-xs font-bold text-white cursor-pointer"
                  >
                    {t.confirm}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="h-8 px-3 rounded-lg bg-white/10 text-xs font-bold text-slate-200 cursor-pointer"
                  >
                    {t.cancel}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
