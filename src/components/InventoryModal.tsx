import { useState } from 'react';
import { Check, Shield, Shirt, Sparkles, Users, X } from 'lucide-react';
import { CHARACTERS, HAIRSTYLE_CATALOG, OUTFIT_CATALOG } from '../data/characters';
import { GlooWallSkinId, Language, PlayerProfile } from '../types/lobby';
import { GLOO_WALL_SKINS } from '../weapons/weaponCatalog';
import { OperatorGlyph } from './OperatorGlyph';

interface InventoryModalProps {
  profile: PlayerProfile;
  lang: Language;
  onSelectCharacter: (id: PlayerProfile['selectedCharacterId']) => void;
  onEquipOutfit: (outfitId: string, tintHex: string) => void;
  onEquipHairstyle: (hairId: string, colorHex: string, visorHex: string) => void;
  onEquipGlooSkin: (skinId: GlooWallSkinId) => void;
  onClose: () => void;
}

type InvTab = 'characters' | 'outfits' | 'hair' | 'gloo' | 'masks' | 'backpacks' | 'accessories';

export function InventoryModal({
  profile,
  lang,
  onSelectCharacter,
  onEquipOutfit,
  onEquipHairstyle,
  onEquipGlooSkin,
  onClose,
}: InventoryModalProps) {
  const isAr = lang === 'ar';
  const [tab, setTab] = useState<InvTab>('characters');
  const activeCustom = profile.customizations[profile.selectedCharacterId];
  const activeGloo: GlooWallSkinId = activeCustom.glooSkinId ?? 'gloo_obsidian';

  const tabs: { id: InvTab; label: string }[] = [
    { id: 'characters', label: isAr ? `الشخصيات (${CHARACTERS.length})` : `Heroes (${CHARACTERS.length})` },
    { id: 'outfits', label: isAr ? `الملابس (${OUTFIT_CATALOG.length})` : `Outfits (${OUTFIT_CATALOG.length})` },
    { id: 'hair', label: isAr ? `التسريحات (${HAIRSTYLE_CATALOG.length})` : `Hair (${HAIRSTYLE_CATALOG.length})` },
    { id: 'gloo', label: isAr ? `جدار Gloo (${GLOO_WALL_SKINS.length})` : `Gloo (${GLOO_WALL_SKINS.length})` },
    { id: 'masks', label: isAr ? 'الأقنعة (0)' : 'Masks (0)' },
    { id: 'backpacks', label: isAr ? 'الحقائب (0)' : 'Bags (0)' },
    { id: 'accessories', label: isAr ? 'الإكسسوارات (0)' : 'Extras (0)' },
  ];

  const renderEmptyAsset = (titleAr: string, titleEn: string) => (
    <div className="rg-card rounded-2xl p-10 text-center space-y-2 max-w-md mx-auto">
      <div className="text-sm font-extrabold text-[#d4af37]">{isAr ? titleAr : titleEn}</div>
      <p className="text-xs text-[#949494] leading-relaxed">
        {isAr
          ? 'لا توجد ملفات GLB مستقلة مرفقة لهذه الفئة في النسخة المحلية الحالية.'
          : 'No standalone 3D GLB assets are bundled for this category in the current offline build.'}
      </p>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85">
      <div
        className="rg-panel w-full max-w-3xl max-h-[86vh] flex flex-col rounded-2xl overflow-hidden"
        dir={isAr ? 'rtl' : 'ltr'}
      >
        <div className="px-4 py-3.5 border-b border-[#8c6d1f]/40 bg-[#0b0b0d] flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-white">
              {isAr ? 'المخزون' : 'Inventory'}
            </h2>
            <p className="text-[11px] text-[#949494]">
              {isAr ? 'جميع الأصول المتاحة محلياً دون بيانات وهمية' : 'All locally bundled real assets'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rg-btn-dark w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer"
            aria-label={isAr ? 'إغلاق' : 'Close'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1.5 p-2.5 border-b border-[#8c6d1f]/30 bg-[#050506] overflow-x-auto">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`h-8 px-3 rounded-lg text-[11px] font-extrabold whitespace-nowrap cursor-pointer transition ${
                tab === item.id
                  ? 'bg-[#d4af37] text-[#050506]'
                  : 'bg-[#141418] text-white border border-white/10 hover:border-[#8c6d1f]'
              }`}
            >
              {item.label}
            </button>
          ))}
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
                        ? 'bg-[#1c1c21] border-[#d4af37] rg-gold-glow'
                        : 'bg-[#0b0b0d] border-white/15 hover:border-[#8c6d1f]'
                    }`}
                  >
                    <div className="relative aspect-square rounded-xl overflow-hidden border border-white/10">
                      <OperatorGlyph characterId={ch.id} showFormatBadge />
                      {isSelected && (
                        <span className="absolute bottom-1 end-1 w-5 h-5 rounded-full bg-[#d4af37] text-[#050506] flex items-center justify-center">
                          <Check className="w-3 h-3 stroke-[3]" />
                        </span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-white truncate flex items-center gap-1">
                        <Users className="w-3 h-3 text-[#d4af37] shrink-0" />
                        <span className="truncate">{isAr ? ch.nameAr : ch.nameEn}</span>
                      </div>
                      <div className="text-[10px] text-[#d4af37] font-semibold truncate">
                        {isAr ? ch.roleAr : ch.roleEn}
                      </div>
                      <div className="text-[9px] text-[#949494] truncate mt-0.5">{ch.licenseLabel}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {tab === 'outfits' && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {OUTFIT_CATALOG.map((item) => {
                const isEquipped = activeCustom.outfitId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onEquipOutfit(item.id, item.tintHex)}
                    className={`text-start rounded-2xl border p-2.5 transition cursor-pointer ${
                      isEquipped
                        ? 'bg-[#1c1c21] border-[#d4af37]'
                        : 'bg-[#0b0b0d] border-white/15 hover:border-[#8c6d1f]'
                    }`}
                  >
                    <div className="h-24 rounded-xl overflow-hidden bg-[#141418] mb-2 flex items-center justify-center">
                      {item.previewImageUrl ? (
                        <img
                          src={item.previewImageUrl}
                          alt={isAr ? item.nameAr : item.nameEn}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Shirt className="w-9 h-9 text-[#d4af37]" />
                      )}
                    </div>
                    <div className="text-xs font-extrabold text-white truncate">
                      {isAr ? item.nameAr : item.nameEn}
                    </div>
                    <div className="text-[10px] text-[#d4af37] mt-0.5 font-bold">
                      {isEquipped ? (isAr ? 'مُجهّز' : 'Equipped') : isAr ? 'تجهيز' : 'Equip'}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {tab === 'hair' && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {HAIRSTYLE_CATALOG.map((hs) => {
                const isEquipped = activeCustom.hairStyleId === hs.id;
                return (
                  <button
                    key={hs.id}
                    type="button"
                    onClick={() => onEquipHairstyle(hs.id, hs.colorHex, hs.visorHex)}
                    className={`flex items-center gap-2.5 rounded-2xl border p-3 transition cursor-pointer ${
                      isEquipped
                        ? 'bg-[#1c1c21] border-[#d4af37]'
                        : 'bg-[#0b0b0d] border-white/15 hover:border-[#8c6d1f]'
                    }`}
                  >
                    <span
                      className="w-9 h-9 rounded-full border-2 border-[#8c6d1f] shrink-0 flex items-center justify-center"
                      style={{ backgroundColor: hs.colorHex }}
                    >
                      <Sparkles className="w-3.5 h-3.5 text-[#050506]" />
                    </span>
                    <div className="text-start min-w-0">
                      <div className="text-xs font-extrabold text-white truncate">
                        {isAr ? hs.nameAr : hs.nameEn}
                      </div>
                      <div className="text-[10px] text-[#d4af37] font-bold">
                        {isEquipped ? (isAr ? 'مُجهّز' : 'Equipped') : isAr ? 'تجهيز' : 'Equip'}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {tab === 'gloo' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {GLOO_WALL_SKINS.map((skin) => {
                const isEquipped = activeGloo === skin.id;
                return (
                  <button
                    key={skin.id}
                    type="button"
                    onClick={() => onEquipGlooSkin(skin.id)}
                    className={`text-start rounded-2xl border p-3.5 transition cursor-pointer space-y-2.5 ${
                      isEquipped
                        ? 'bg-[#1c1c21] border-[#d4af37]'
                        : 'bg-[#0b0b0d] border-white/15 hover:border-[#8c6d1f]'
                    }`}
                  >
                    <div
                      className="h-20 rounded-xl border-2 flex items-center justify-center"
                      style={{ backgroundColor: skin.primaryHex, borderColor: skin.trimHex }}
                    >
                      <Shield className="w-8 h-8" style={{ color: skin.trimHex }} />
                    </div>
                    <div className="text-xs font-extrabold text-white truncate">
                      {isAr ? skin.nameAr : skin.nameEn}
                    </div>
                    <div className="text-[10px] text-[#d4af37] font-bold">
                      {isEquipped ? (isAr ? 'مُجهّز' : 'Equipped') : isAr ? 'تجهيز' : 'Equip'}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {tab === 'masks' && renderEmptyAsset('الأقنعة غير مرفقة بعد', 'No Mask Assets Yet')}
          {tab === 'backpacks' && renderEmptyAsset('الحقائب غير مرفقة بعد', 'No Backpack Assets Yet')}
          {tab === 'accessories' && renderEmptyAsset('الإكسسوارات غير مرفقة بعد', 'No Accessory Assets Yet')}
        </div>
      </div>
    </div>
  );
}
