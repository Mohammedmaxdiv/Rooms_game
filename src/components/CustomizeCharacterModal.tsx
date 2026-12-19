import { useState } from 'react';
import { Check, Crosshair, RotateCcw, Shirt, Sparkles, User, X } from 'lucide-react';
import { CHARACTERS, CHARACTER_MAP, HAIRSTYLE_CATALOG, OUTFIT_CATALOG } from '../data/characters';
import { Translations } from '../data/i18n';
import { CharacterCustomization, CharacterId, Language, PlayerProfile } from '../types/lobby';
import { OperatorGlyph } from './OperatorGlyph';

interface CustomizeCharacterModalProps {
  profile: PlayerProfile;
  lang: Language;
  t: Translations;
  onClose: () => void;
  onChangeName: (name: string) => void;
  onChangeAvatar: (id: CharacterId) => void;
  onUpdateCustomization: (id: CharacterId, patch: Partial<CharacterCustomization>) => void;
  onResetCustomization: (id: CharacterId) => void;
  onOpenStore: (tab: 'outfits' | 'hair') => void;
}

const VISOR_SWATCHES = ['#38bdf8', '#a855f7', '#fbbf24', '#f472b6', '#34d399', '#ef4444'];

export function CustomizeCharacterModal({
  profile,
  lang,
  t,
  onClose,
  onChangeName,
  onChangeAvatar,
  onUpdateCustomization,
  onResetCustomization,
  onOpenStore,
}: CustomizeCharacterModalProps) {
  const [tab, setTab] = useState<'identity' | 'outfits' | 'hair'>('outfits');
  const [draftName, setDraftName] = useState(profile.playerName);
  const [savedNotice, setSavedNotice] = useState(false);

  const charId = profile.selectedCharacterId;
  const charDef = CHARACTER_MAP[charId];
  const custom = profile.customizations[charId];

  const handleSaveName = () => {
    if (!draftName.trim()) return;
    onChangeName(draftName);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1600);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-end sm:items-center justify-end p-3 sm:p-5 pointer-events-none">
      <div
        className="w-full max-w-[390px] max-h-[84vh] flex flex-col rounded-2xl bg-[#120d2c]/92 border border-violet-400/45 backdrop-blur-xl shadow-[0_20px_60px_rgba(0,0,0,0.65)] pointer-events-auto overflow-hidden"
        dir={t.dir}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-white/10">
          <div>
            <h2 className="text-sm sm:text-base font-extrabold text-white">{t.customizeTitle}</h2>
            <p className="text-[11px] text-amber-300 font-semibold">
              {lang === 'ar' ? charDef.nameAr : charDef.nameEn} · {charDef.format}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
            aria-label={t.close}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="grid grid-cols-3 gap-1 p-2 border-b border-white/10 bg-black/20">
          <button
            type="button"
            onClick={() => setTab('identity')}
            className={`h-8 rounded-lg flex items-center justify-center gap-1.5 text-xs font-bold transition cursor-pointer ${
              tab === 'identity' ? 'bg-violet-600 text-white' : 'text-slate-300 hover:bg-white/10'
            }`}
          >
            <User className="w-3.5 h-3.5" />
            <span>{t.tabIdentity}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('outfits')}
            className={`h-8 rounded-lg flex items-center justify-center gap-1.5 text-xs font-bold transition cursor-pointer ${
              tab === 'outfits' ? 'bg-violet-600 text-white' : 'text-slate-300 hover:bg-white/10'
            }`}
          >
            <Shirt className="w-3.5 h-3.5" />
            <span>{t.tabOutfits}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('hair')}
            className={`h-8 rounded-lg flex items-center justify-center gap-1.5 text-xs font-bold transition cursor-pointer ${
              tab === 'hair' ? 'bg-violet-600 text-white' : 'text-slate-300 hover:bg-white/10'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{t.tabHair}</span>
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5">
          {tab === 'identity' && (
            <>
              <div>
                <label className="block text-xs font-bold text-slate-200 mb-1.5">
                  {t.playerNameLabel}
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={draftName}
                    maxLength={18}
                    onChange={(e) => setDraftName(e.target.value)}
                    placeholder={t.playerNamePlaceholder}
                    className="flex-1 h-9 rounded-lg bg-white/10 border border-white/15 px-3 text-xs sm:text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-amber-400"
                  />
                  <button
                    type="button"
                    onClick={handleSaveName}
                    className="h-9 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#120b2e] text-xs font-extrabold cursor-pointer"
                  >
                    {savedNotice ? t.saved : t.save}
                  </button>
                </div>
              </div>

              <div>
                <div className="text-xs font-bold text-slate-200 mb-2">{t.avatarLabel}</div>
                <div className="grid grid-cols-4 gap-2">
                  {CHARACTERS.map((ch) => {
                    const active = profile.avatarCharacterId === ch.id;
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => onChangeAvatar(ch.id)}
                        className={`relative aspect-square rounded-lg overflow-hidden cursor-pointer ${
                          active ? 'ring-2 ring-amber-400' : 'ring-1 ring-white/20 opacity-80 hover:opacity-100'
                        }`}
                        title={lang === 'ar' ? ch.nameAr : ch.nameEn}
                      >
                        <OperatorGlyph characterId={ch.id} />
                        {active && (
                          <span className="absolute bottom-1 end-1 w-4 h-4 rounded-full bg-amber-400 text-[#120b2e] flex items-center justify-center">
                            <Check className="w-2.5 h-2.5 stroke-[3]" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {tab === 'outfits' && (
            <>
              {/* Real Weapon Prop Toggle */}
              <div className="flex items-center justify-between gap-2 rounded-xl bg-white/5 border border-white/10 p-2.5">
                <div className="flex items-center gap-2 min-w-0">
                  <Crosshair className="w-4 h-4 text-sky-300 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">{t.rifleToggleLabel}</div>
                    <div className="text-[10px] text-slate-300 truncate">{t.rifleToggleDesc}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onUpdateCustomization(charId, { equipRifle: !custom.equipRifle })}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 cursor-pointer ${
                    custom.equipRifle ? 'bg-sky-500 text-[#082032]' : 'bg-white/10 text-slate-300'
                  }`}
                >
                  {custom.equipRifle ? t.on : t.off}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {OUTFIT_CATALOG.map((item) => {
                  const isOwned = profile.ownedOutfits.includes(item.id);
                  const isEquipped = custom.outfitId === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        if (isOwned) {
                          onUpdateCustomization(charId, {
                            outfitId: item.id,
                            outfitTintHex: item.tintHex,
                          });
                        } else {
                          onOpenStore('outfits');
                        }
                      }}
                      className={`text-start rounded-xl border p-2 transition cursor-pointer ${
                        isEquipped
                          ? 'bg-violet-700/45 border-amber-400'
                          : isOwned
                            ? 'bg-white/5 border-white/15 hover:border-violet-300/60'
                            : 'bg-black/25 border-white/10 opacity-75 hover:opacity-100'
                      }`}
                    >
                      <div className="relative h-16 rounded-lg overflow-hidden bg-slate-900/80 mb-1.5 flex items-center justify-center">
                        {item.previewImageUrl ? (
                          <img
                            src={item.previewImageUrl}
                            alt={lang === 'ar' ? item.nameAr : item.nameEn}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Shirt className="w-7 h-7" style={{ color: item.tintHex }} />
                        )}
                        {isEquipped && (
                          <span className="absolute top-1 end-1 rounded bg-amber-400 text-[#120b2e] px-1 py-0.5 text-[9px] font-extrabold">
                            {t.equipped}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-bold text-white truncate">
                        {lang === 'ar' ? item.nameAr : item.nameEn}
                      </div>
                      <div className="text-[10px] text-slate-300 mt-0.5">
                        {isOwned
                          ? t.owned
                          : item.priceCoins > 0
                            ? `${item.priceCoins} ${t.coins}`
                            : `${item.priceGems} ${t.gems}`}
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {tab === 'hair' && (
            <>
              <div className="rounded-xl bg-sky-500/10 border border-sky-400/30 p-2.5 text-[11px] text-sky-100 leading-relaxed">
                {charDef.hasSeparateHairMesh
                  ? t.hairSupportNoteFull
                  : charDef.hasVisorMesh
                    ? t.hairSupportNoteVisor
                    : t.hairSupportNoteLimited}
              </div>

              <div>
                <div className="text-xs font-bold text-slate-200 mb-2">{t.hairColorLabel}</div>
                <div className="grid grid-cols-2 gap-2">
                  {HAIRSTYLE_CATALOG.map((hs) => {
                    const isOwned = profile.ownedHairstyles.includes(hs.id);
                    const isEquipped = custom.hairStyleId === hs.id;
                    return (
                      <button
                        key={hs.id}
                        type="button"
                        onClick={() => {
                          if (isOwned) {
                            onUpdateCustomization(charId, {
                              hairStyleId: hs.id,
                              hairColorHex: hs.colorHex,
                              visorHex: hs.visorHex,
                            });
                          } else {
                            onOpenStore('hair');
                          }
                        }}
                        className={`flex items-center gap-2 rounded-xl border p-2 transition cursor-pointer ${
                          isEquipped
                            ? 'bg-violet-700/45 border-amber-400'
                            : isOwned
                              ? 'bg-white/5 border-white/15 hover:border-violet-300/60'
                              : 'bg-black/25 border-white/10 opacity-75'
                        }`}
                      >
                        <span
                          className="w-6 h-6 rounded-full border border-white/40 shrink-0"
                          style={{ backgroundColor: hs.colorHex }}
                        />
                        <div className="text-start min-w-0">
                          <div className="text-[11px] font-bold text-white truncate">
                            {lang === 'ar' ? hs.nameAr : hs.nameEn}
                          </div>
                          <div className="text-[10px] text-slate-300">
                            {isOwned ? t.owned : `${hs.priceCoins} ${t.coins}`}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="text-xs font-bold text-slate-200 mb-2">{t.visorColorLabel}</div>
                <div className="flex items-center gap-2 flex-wrap">
                  {VISOR_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => onUpdateCustomization(charId, { visorHex: hex })}
                      className={`w-8 h-8 rounded-full transition cursor-pointer ${
                        custom.visorHex.toLowerCase() === hex.toLowerCase()
                          ? 'ring-2 ring-white scale-110'
                          : 'ring-1 ring-white/25 opacity-85'
                      }`}
                      style={{ backgroundColor: hex }}
                      aria-label={hex}
                    />
                  ))}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-t border-white/10 bg-black/20">
          <button
            type="button"
            onClick={() => onResetCustomization(charId)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {t.reset}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-4 rounded-lg bg-violet-600 hover:bg-violet-500 text-xs font-bold text-white cursor-pointer"
          >
            {t.close}
          </button>
        </div>
      </div>
    </div>
  );
}
