import { useState } from 'react';
import { Check, Shirt, Sparkles, Users, X } from 'lucide-react';
import { CHARACTERS, HAIRSTYLE_CATALOG, OUTFIT_CATALOG } from '../data/characters';
import { Translations } from '../data/i18n';
import { CharacterId, Language, PlayerProfile } from '../types/lobby';
import { OperatorGlyph } from './OperatorGlyph';

interface InventoryModalProps {
  profile: PlayerProfile;
  lang: Language;
  t: Translations;
  onSelectCharacter: (id: CharacterId) => void;
  onEquipOutfit: (outfitId: string, tintHex: string) => void;
  onEquipHairstyle: (hairId: string, colorHex: string, visorHex: string) => void;
  onClose: () => void;
}

export function InventoryModal({
  profile,
  lang,
  t,
  onSelectCharacter,
  onEquipOutfit,
  onEquipHairstyle,
  onClose,
}: InventoryModalProps) {
  const [tab, setTab] = useState<'characters' | 'outfits' | 'hair'>('characters');
  const activeCustom = profile.customizations[profile.selectedCharacterId];
  const ownedOutfits = OUTFIT_CATALOG.filter((o) => profile.ownedOutfits.includes(o.id));
  const ownedHair = HAIRSTYLE_CATALOG.filter((h) => profile.ownedHairstyles.includes(h.id));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div
        className="w-full max-w-3xl max-h-[86vh] flex flex-col rounded-2xl bg-[#130d2f]/96 border border-violet-400/45 shadow-2xl overflow-hidden"
        dir={t.dir}
      >
        <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-white">{t.inventoryTitle}</h2>
            <p className="text-[11px] text-slate-300">{t.inventorySub}</p>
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

        <div className="grid grid-cols-3 gap-1.5 p-2.5 border-b border-white/10 bg-black/20">
          <button
            type="button"
            onClick={() => setTab('characters')}
            className={`h-9 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
              tab === 'characters' ? 'bg-violet-600 text-white' : 'text-slate-300 hover:bg-white/10'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>{t.invTabCharacters}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('outfits')}
            className={`h-9 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
              tab === 'outfits' ? 'bg-violet-600 text-white' : 'text-slate-300 hover:bg-white/10'
            }`}
          >
            <Shirt className="w-4 h-4" />
            <span>
              {t.invTabOutfits} ({ownedOutfits.length})
            </span>
          </button>
          <button
            type="button"
            onClick={() => setTab('hair')}
            className={`h-9 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
              tab === 'hair' ? 'bg-violet-600 text-white' : 'text-slate-300 hover:bg-white/10'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            <span>
              {t.invTabHair} ({ownedHair.length})
            </span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {tab === 'characters' && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {CHARACTERS.map((ch) => {
                const isSelected = ch.id === profile.selectedCharacterId;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => onSelectCharacter(ch.id)}
                    className={`text-start rounded-2xl border p-2.5 flex flex-col gap-2 transition cursor-pointer ${
                      isSelected
                        ? 'bg-violet-700/40 border-amber-400 shadow-[0_0_16px_rgba(251,191,36,0.28)]'
                        : 'bg-white/5 border-white/12 hover:border-violet-300/60'
                    }`}
                  >
                    <div className="relative aspect-square rounded-xl overflow-hidden">
                      <OperatorGlyph characterId={ch.id} showFormatBadge />
                      {isSelected && (
                        <span className="absolute bottom-1 end-1 w-5 h-5 rounded-full bg-amber-400 text-[#120b2e] flex items-center justify-center">
                          <Check className="w-3 h-3 stroke-[3]" />
                        </span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-white truncate">
                        {lang === 'ar' ? ch.nameAr : ch.nameEn}
                      </div>
                      <div className="text-[10px] text-amber-300 font-semibold truncate">
                        {lang === 'ar' ? ch.roleAr : ch.roleEn}
                      </div>
                      <div className="text-[9px] text-slate-400 truncate mt-0.5">{ch.licenseLabel}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {tab === 'outfits' && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {ownedOutfits.map((item) => {
                const isEquipped = activeCustom.outfitId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onEquipOutfit(item.id, item.tintHex)}
                    className={`text-start rounded-2xl border p-2.5 transition cursor-pointer ${
                      isEquipped
                        ? 'bg-violet-700/40 border-amber-400'
                        : 'bg-white/5 border-white/12 hover:border-violet-300/60'
                    }`}
                  >
                    <div className="h-24 rounded-xl overflow-hidden bg-slate-900/80 mb-2 flex items-center justify-center">
                      {item.previewImageUrl ? (
                        <img
                          src={item.previewImageUrl}
                          alt={lang === 'ar' ? item.nameAr : item.nameEn}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Shirt className="w-9 h-9" style={{ color: item.tintHex }} />
                      )}
                    </div>
                    <div className="text-xs font-extrabold text-white truncate">
                      {lang === 'ar' ? item.nameAr : item.nameEn}
                    </div>
                    <div className="text-[10px] text-amber-300 mt-0.5 font-bold">
                      {isEquipped ? t.equipped : t.equip}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {tab === 'hair' && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {ownedHair.map((hs) => {
                const isEquipped = activeCustom.hairStyleId === hs.id;
                return (
                  <button
                    key={hs.id}
                    type="button"
                    onClick={() => onEquipHairstyle(hs.id, hs.colorHex, hs.visorHex)}
                    className={`flex items-center gap-2.5 rounded-2xl border p-3 transition cursor-pointer ${
                      isEquipped
                        ? 'bg-violet-700/40 border-amber-400'
                        : 'bg-white/5 border-white/12 hover:border-violet-300/60'
                    }`}
                  >
                    <span
                      className="w-9 h-9 rounded-full border-2 border-white/40 shrink-0"
                      style={{ backgroundColor: hs.colorHex }}
                    />
                    <div className="text-start min-w-0">
                      <div className="text-xs font-extrabold text-white truncate">
                        {lang === 'ar' ? hs.nameAr : hs.nameEn}
                      </div>
                      <div className="text-[10px] text-amber-300 font-bold">
                        {isEquipped ? t.equipped : t.equip}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
