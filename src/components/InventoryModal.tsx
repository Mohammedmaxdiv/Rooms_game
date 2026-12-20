import { useState } from 'react';
import { Check, Crosshair, Shield, Shirt, Sparkles, Users, X } from 'lucide-react';
import {
  CHARACTERS,
  HAIRSTYLE_CATALOG,
  OUTFIT_CATALOG,
  SELECTABLE_WEAPONS,
} from '../data/characters';
import { GlooWallSkinId, Language, PlayerProfile, WeaponSlotId } from '../types/lobby';
import { GLOO_WALL_SKINS } from '../weapons/weaponCatalog';
import { OperatorGlyph } from './OperatorGlyph';

interface InventoryModalProps {
  profile: PlayerProfile;
  lang: Language;
  onSelectCharacter: (id: PlayerProfile['selectedCharacterId']) => void;
  onEquipOutfit: (outfitId: string, tintHex: string) => void;
  onEquipHairstyle: (hairId: string, colorHex: string, visorHex: string) => void;
  onEquipWeapon?: (weaponId: WeaponSlotId) => void;
  onEquipGlooSkin: (skinId: GlooWallSkinId) => void;
  onClose: () => void;
}

type InvTab = 'characters' | 'weapons' | 'outfits' | 'hair' | 'gloo';

export function InventoryModal({
  profile,
  lang,
  onSelectCharacter,
  onEquipOutfit,
  onEquipHairstyle,
  onEquipWeapon,
  onEquipGlooSkin,
  onClose,
}: InventoryModalProps) {
  const isAr = lang === 'ar';
  const [tab, setTab] = useState<InvTab>('characters');
  const activeCustom = profile.customizations[profile.selectedCharacterId];
  const activeGloo: GlooWallSkinId = activeCustom.glooSkinId ?? 'gloo_obsidian';
  const activeWeapon: WeaponSlotId = activeCustom.equipRifle ? (activeCustom.weaponId ?? 'ak') : 'none';

  const tabs: { id: InvTab; label: string }[] = [
    { id: 'characters', label: isAr ? `الشخصيات (${CHARACTERS.length})` : `Heroes (${CHARACTERS.length})` },
    { id: 'weapons', label: isAr ? `الأسلحة (${SELECTABLE_WEAPONS.length - 1})` : `Weapons (${SELECTABLE_WEAPONS.length - 1})` },
    { id: 'outfits', label: isAr ? `الملابس (${OUTFIT_CATALOG.length})` : `Outfits (${OUTFIT_CATALOG.length})` },
    { id: 'hair', label: isAr ? `الشعر (${HAIRSTYLE_CATALOG.length})` : `Hair (${HAIRSTYLE_CATALOG.length})` },
    { id: 'gloo', label: isAr ? `جدار Gloo (${GLOO_WALL_SKINS.length})` : `Gloo (${GLOO_WALL_SKINS.length})` },
  ];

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
              {isAr ? 'الشخصيات والأسلحة والملابس الجاهزة للتجهيز' : 'Characters, weapons, and outfits ready to equip'}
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
                      <OperatorGlyph characterId={ch.id} />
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
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {tab === 'weapons' && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {SELECTABLE_WEAPONS.filter((w) => w.id !== 'none').map((w) => {
                const isEquipped = activeWeapon === w.id;
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => onEquipWeapon?.(w.id)}
                    className={`text-start rounded-2xl border p-3.5 transition cursor-pointer space-y-2 ${
                      isEquipped
                        ? 'bg-[#1c1c21] border-[#d4af37]'
                        : 'bg-[#0b0b0d] border-white/15 hover:border-[#8c6d1f]'
                    }`}
                  >
                    <div className="h-14 rounded-xl bg-[#141418] border border-[#8c6d1f]/35 flex items-center justify-center">
                      <Crosshair className="w-7 h-7 text-[#d4af37]" />
                    </div>
                    <div className="text-xs font-extrabold text-white truncate">
                      {isAr ? w.nameAr : w.nameEn}
                    </div>
                    <div className="text-[10px] text-[#d4af37] font-bold">
                      {isEquipped ? (isAr ? 'مُجهّز الآن' : 'Equipped') : isAr ? 'تجهيز' : 'Equip'}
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
                    <div
                      className="h-20 rounded-xl mb-2 flex items-center justify-center border border-[#8c6d1f]/40"
                      style={{ backgroundColor: item.tintHex }}
                    >
                      <Shirt
                        className="w-8 h-8"
                        style={{
                          color:
                            item.tintHex.toLowerCase() === '#ffffff' ||
                            item.tintHex.toLowerCase() === '#f4f4f5' ||
                            item.tintHex.toLowerCase() === '#d4af37'
                              ? '#050506'
                              : '#ffffff',
                        }}
                      />
                    </div>
                    <div className="text-xs font-extrabold text-white truncate">
                      {isAr ? item.nameAr : item.nameEn}
                    </div>
                    <div className="text-[10px] text-[#d4af37] mt-0.5 font-bold">
                      {isEquipped ? (isAr ? 'مُجهّز' : 'Equipped') : isAr ? 'ارتداء' : 'Equip'}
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
        </div>
      </div>
    </div>
  );
}
