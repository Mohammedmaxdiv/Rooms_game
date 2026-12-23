import { useState } from 'react';
import {
  Backpack,
  Check,
  Lock,
  Shield,
  Shirt,
  Smile,
  Sparkles,
  Swords,
  Users,
  Wind,
} from 'lucide-react';
import { PageHeader } from './PageHeader';
import {
  BACKPACK_CATALOG,
  CHARACTERS,
  EMOTE_CATALOG,
  HAIRSTYLE_CATALOG,
  MELEE_CATALOG,
  OUTFIT_CATALOG,
  SELECTABLE_WEAPONS,
  SURFBOARD_CATALOG,
} from '../data/characters';
import {
  GlooWallSkinId,
  ItemRarity,
  Language,
  PlayerProfile,
  VaultCategory,
  VaultItemDef,
  WeaponSlotId,
} from '../types/lobby';
import { WeaponGlyph } from '../ui/WeaponGlyph';
import { GLOO_WALL_SKINS, WeaponDef } from '../weapons/weaponCatalog';
import { OperatorGlyph } from './OperatorGlyph';

interface InventoryModalProps {
  profile: PlayerProfile;
  lang: Language;
  onSelectCharacter: (id: PlayerProfile['selectedCharacterId']) => void;
  onEquipOutfit: (outfitId: string, tintHex: string) => void;
  onEquipHairstyle: (hairId: string, colorHex: string, visorHex: string) => void;
  onEquipWeapon?: (weaponId: WeaponSlotId) => void;
  onPurchaseWeapon?: (weaponId: WeaponSlotId) => { ok: boolean; error?: string };
  onEquipGlooSkin: (skinId: GlooWallSkinId) => void;
  onEquipVaultItem?: (category: VaultCategory, itemId: string) => void;
  onPurchaseVaultItem?: (itemId: string) => { ok: boolean; error?: string };
  onClose: () => void;
}

type InvTab =
  | 'characters'
  | 'weapons'
  | 'outfits'
  | 'hair'
  | 'backpacks'
  | 'melee'
  | 'surfboards'
  | 'emotes'
  | 'gloo';

const RARITY_COLOR: Record<ItemRarity, string> = {
  common: '#64748b',
  rare: '#3b82f6',
  epic: '#a855f7',
  legendary: '#f59e0b',
};

const SLOT_TO_GLYPH_ID: Record<Exclude<WeaponSlotId, 'none'>, WeaponDef['id']> = {
  ak: 'assault_rifle',
  ar_heavy: 'ar_heavy',
  m4a1: 'm4a1',
  scarl: 'scarl',
  m249: 'm249',
  smg: 'tactical_smg',
  mp5a5: 'mp5a5',
  shotgun: 'shotgun',
  sniper: 'sniper',
  awm: 'awm',
  m24: 'm24',
  pistol: 'pistol',
  m1911: 'm1911',
};

function renderVaultBadge(cat: VaultCategory, hex: string) {
  const cls = 'w-7 h-7';
  if (cat === 'backpacks') return <Backpack className={cls} style={{ color: hex }} />;
  if (cat === 'melee') return <Swords className={cls} style={{ color: hex }} />;
  if (cat === 'surfboards') return <Wind className={cls} style={{ color: hex }} />;
  return <Smile className={cls} style={{ color: hex }} />;
}

export function InventoryModal({
  profile,
  lang,
  onSelectCharacter,
  onEquipOutfit,
  onEquipHairstyle,
  onEquipWeapon,
  onPurchaseWeapon,
  onEquipGlooSkin,
  onEquipVaultItem,
  onPurchaseVaultItem,
  onClose,
}: InventoryModalProps) {
  const isAr = lang === 'ar';
  const [tab, setTab] = useState<InvTab>('characters');
  const activeCustom = profile.customizations[profile.selectedCharacterId];
  const activeGloo: GlooWallSkinId = activeCustom.glooSkinId ?? 'gloo_obsidian';
  const activeWeapon: WeaponSlotId = activeCustom.equipRifle ? (activeCustom.weaponId ?? 'ak') : 'none';
  const ownedWeapons = profile.ownedWeapons ?? [];

  const tabs: { id: InvTab; label: string }[] = [
    { id: 'characters', label: isAr ? `الشخصيات (${CHARACTERS.length})` : `Heroes (${CHARACTERS.length})` },
    { id: 'weapons', label: isAr ? `الأسلحة (${SELECTABLE_WEAPONS.length - 1})` : `Weapons (${SELECTABLE_WEAPONS.length - 1})` },
    { id: 'outfits', label: isAr ? `الملابس (${OUTFIT_CATALOG.length})` : `Outfits (${OUTFIT_CATALOG.length})` },
    { id: 'hair', label: isAr ? `الشعر (${HAIRSTYLE_CATALOG.length})` : `Hair (${HAIRSTYLE_CATALOG.length})` },
    { id: 'backpacks', label: isAr ? `الحقائب (${BACKPACK_CATALOG.length})` : `Backpacks (${BACKPACK_CATALOG.length})` },
    { id: 'melee', label: isAr ? `أسلحة قريبة (${MELEE_CATALOG.length})` : `Melee (${MELEE_CATALOG.length})` },
    { id: 'surfboards', label: isAr ? `ألواح (${SURFBOARD_CATALOG.length})` : `Surfboards (${SURFBOARD_CATALOG.length})` },
    { id: 'emotes', label: isAr ? `الحركات (${EMOTE_CATALOG.length})` : `Emotes (${EMOTE_CATALOG.length})` },
    { id: 'gloo', label: isAr ? `Gloo (${GLOO_WALL_SKINS.length})` : `Gloo (${GLOO_WALL_SKINS.length})` },
  ];

  const vaultCatalog: VaultItemDef[] =
    tab === 'backpacks'
      ? BACKPACK_CATALOG
      : tab === 'melee'
        ? MELEE_CATALOG
        : tab === 'surfboards'
          ? SURFBOARD_CATALOG
          : tab === 'emotes'
            ? EMOTE_CATALOG
            : [];

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col bg-[#070916]"
      dir={isAr ? 'rtl' : 'ltr'}
    >
      <PageHeader
        lang={lang}
        title={isAr ? 'المخزون' : 'Vault & Inventory'}
        subtitle={
          isAr
            ? 'الشخصيات والأسلحة والحقائب والملابس الجاهزة للتجهيز'
            : 'Characters, weapons, packs, melee, and outfits ready to equip'
        }
        onBack={onClose}
      />

      <div className="flex items-center gap-1.5 px-3 sm:px-5 py-2 border-b border-[#3b82f6]/30 bg-[#0b1024] overflow-x-auto shrink-0">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`h-8 px-3 rounded-lg text-[11px] font-extrabold whitespace-nowrap cursor-pointer transition ${
              tab === item.id
                ? 'bg-[#fbbf24] text-[#070916]'
                : 'bg-[#121938] text-white border border-white/10 hover:border-[#3b82f6]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <main className="flex-1 overflow-y-auto p-3 sm:p-4">
        <div className="max-w-5xl mx-auto">
          {tab === 'characters' && (
            <div className="grid grid-cols-4 gap-2.5">
              {CHARACTERS.map((ch) => {
                const isSelected = ch.id === profile.selectedCharacterId;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => onSelectCharacter(ch.id)}
                    className={`text-start rounded-xl border p-2 flex flex-col gap-1.5 transition cursor-pointer ${
                      isSelected
                        ? 'bg-[#1b2450] border-[#fbbf24] rg-gold-glow'
                        : 'bg-[#0b1024] border-white/15 hover:border-[#3b82f6]'
                    }`}
                  >
                    <div className="relative aspect-[4/3] rounded-lg overflow-hidden border border-white/10">
                      <OperatorGlyph characterId={ch.id} />
                      {isSelected && (
                        <span className="absolute bottom-1 end-1 w-4 h-4 rounded-full bg-[#fbbf24] text-[#070916] flex items-center justify-center">
                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                        </span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-[11px] font-extrabold text-white truncate flex items-center gap-1">
                        <Users className="w-3 h-3 text-[#60a5fa] shrink-0" />
                        <span className="truncate">{isAr ? ch.nameAr : ch.nameEn}</span>
                      </div>
                      <div className="text-[10px] text-[#fbbf24] font-semibold truncate">
                        {isAr ? ch.roleAr : ch.roleEn}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {tab === 'weapons' && (
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
              {SELECTABLE_WEAPONS.filter((w) => w.id !== 'none').map((w) => {
                const isEquipped = activeWeapon === w.id;
                const isOwned = !w.priceCoins && !w.priceGems ? true : ownedWeapons.includes(w.id);
                const glyphId = SLOT_TO_GLYPH_ID[w.id as Exclude<WeaponSlotId, 'none'>];
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => {
                      if (!isOwned) {
                        onPurchaseWeapon?.(w.id);
                      } else {
                        onEquipWeapon?.(w.id);
                      }
                    }}
                    className={`text-start rounded-xl border p-2.5 transition cursor-pointer space-y-1.5 ${
                      isEquipped
                        ? 'bg-[#1b2450] border-[#fbbf24]'
                        : 'bg-[#0b1024] border-white/15 hover:border-[#3b82f6]'
                    }`}
                  >
                    <div className="h-11 rounded-lg bg-[#121938] border border-[#3b82f6]/30 flex items-center justify-center px-2">
                      <WeaponGlyph weaponId={glyphId} className="w-full h-7 text-white" />
                    </div>
                    <div className="text-[11px] font-extrabold text-white truncate">
                      {isAr ? w.nameAr : w.nameEn}
                    </div>
                    <div className="flex items-center justify-between text-[10px] font-bold">
                      <span className={isEquipped ? 'text-[#fbbf24]' : 'text-[#60a5fa]'}>
                        {!isOwned
                          ? isAr ? `شراء (${w.priceCoins}G)` : `Unlock (${w.priceCoins}G)`
                          : isEquipped
                            ? isAr ? 'مُجهّز الآن' : 'Equipped'
                            : isAr ? 'تجهيز' : 'Equip'}
                      </span>
                      {!isOwned && <Lock className="w-3 h-3 text-[#fbbf24]" />}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {tab === 'outfits' && (
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
              {OUTFIT_CATALOG.map((item) => {
                const isEquipped = activeCustom.outfitId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onEquipOutfit(item.id, item.tintHex)}
                    className={`text-start rounded-xl border p-2 transition cursor-pointer ${
                      isEquipped
                        ? 'bg-[#1b2450] border-[#fbbf24]'
                        : 'bg-[#0b1024] border-white/15 hover:border-[#3b82f6]'
                    }`}
                  >
                    <div
                      className="h-14 rounded-lg mb-1.5 flex items-center justify-center border border-[#3b82f6]/40"
                      style={{ backgroundColor: item.tintHex }}
                    >
                      <Shirt
                        className="w-6 h-6"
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
                    <div className="text-[11px] font-extrabold text-white truncate">
                      {isAr ? item.nameAr : item.nameEn}
                    </div>
                    <div className="text-[10px] text-[#fbbf24] font-bold">
                      {isEquipped ? (isAr ? 'مُجهّز' : 'Equipped') : isAr ? 'ارتداء' : 'Equip'}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {tab === 'hair' && (
            <div className="grid grid-cols-3 gap-2.5">
              {HAIRSTYLE_CATALOG.map((hs) => {
                const isEquipped = activeCustom.hairStyleId === hs.id;
                return (
                  <button
                    key={hs.id}
                    type="button"
                    onClick={() => onEquipHairstyle(hs.id, hs.colorHex, hs.visorHex)}
                    className={`flex items-center gap-2 rounded-xl border p-2.5 transition cursor-pointer ${
                      isEquipped
                        ? 'bg-[#1b2450] border-[#fbbf24]'
                        : 'bg-[#0b1024] border-white/15 hover:border-[#3b82f6]'
                    }`}
                  >
                    <span
                      className="w-8 h-8 rounded-full border-2 border-[#fbbf24] shrink-0 flex items-center justify-center"
                      style={{ backgroundColor: hs.colorHex }}
                    >
                      <Sparkles className="w-3.5 h-3.5 text-[#070916]" />
                    </span>
                    <div className="text-start min-w-0">
                      <div className="text-[11px] font-extrabold text-white truncate">
                        {isAr ? hs.nameAr : hs.nameEn}
                      </div>
                      <div className="text-[10px] text-[#fbbf24] font-bold">
                        {isEquipped ? (isAr ? 'مُجهّز' : 'Equipped') : isAr ? 'تجهيز' : 'Equip'}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {vaultCatalog.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {vaultCatalog.map((item) => {
                const isOwned =
                  item.isStarter ||
                  (item.category === 'backpacks'
                    ? (profile.ownedBackpacks ?? []).includes(item.id as PlayerProfile['equippedBackpackId'] & string)
                    : item.category === 'melee'
                      ? (profile.ownedMelee ?? []).includes(item.id as PlayerProfile['equippedMeleeId'] & string)
                      : item.category === 'surfboards'
                        ? (profile.ownedSurfboards ?? []).includes(item.id as PlayerProfile['equippedSurfboardId'] & string)
                        : (profile.ownedEmotes ?? []).includes(item.id as PlayerProfile['equippedEmoteId'] & string));
                const isEquipped =
                  item.category === 'backpacks'
                    ? profile.equippedBackpackId === item.id
                    : item.category === 'melee'
                      ? profile.equippedMeleeId === item.id
                      : item.category === 'surfboards'
                        ? profile.equippedSurfboardId === item.id
                        : profile.equippedEmoteId === item.id;
                const rarityHex = RARITY_COLOR[item.rarity];
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (!isOwned) {
                        onPurchaseVaultItem?.(item.id);
                      } else {
                        onEquipVaultItem?.(item.category, item.id);
                      }
                    }}
                    className={`relative text-start rounded-xl border p-2.5 transition cursor-pointer space-y-1.5 overflow-hidden ${
                      isEquipped
                        ? 'bg-[#1b2450] border-[#fbbf24]'
                        : 'bg-[#0b1024] border-white/15 hover:border-[#3b82f6]'
                    }`}
                  >
                    <div className="h-14 rounded-lg bg-[#121938] border border-white/10 flex items-center justify-center relative">
                      {renderVaultBadge(item.category, item.accentHex)}
                      <span
                        className="absolute top-1 start-1.5 text-[8px] font-mono font-black uppercase"
                        style={{ color: rarityHex }}
                      >
                        {item.rarity}
                      </span>
                      {!isOwned && <Lock className="w-3 h-3 text-[#fbbf24] absolute top-1 end-1.5" />}
                    </div>
                    <div className="text-[11px] font-extrabold text-white truncate">
                      {isAr ? item.nameAr : item.nameEn}
                    </div>
                    <div className="text-[10px] font-bold text-[#fbbf24]">
                      {!isOwned
                        ? `${isAr ? 'فتح' : 'Unlock'} · ${item.priceCoins}G`
                        : isEquipped
                          ? isAr ? 'مُجهّز' : 'Equipped'
                          : isAr ? 'تجهيز' : 'Equip'}
                    </div>
                    <div className="absolute inset-x-0 bottom-0 h-[2px]" style={{ backgroundColor: rarityHex }} />
                  </button>
                );
              })}
            </div>
          )}

          {tab === 'gloo' && (
            <div className="grid grid-cols-3 gap-2.5">
              {GLOO_WALL_SKINS.map((skin) => {
                const isEquipped = activeGloo === skin.id;
                return (
                  <button
                    key={skin.id}
                    type="button"
                    onClick={() => onEquipGlooSkin(skin.id)}
                    className={`text-start rounded-xl border p-2.5 transition cursor-pointer space-y-2 ${
                      isEquipped
                        ? 'bg-[#1b2450] border-[#fbbf24]'
                        : 'bg-[#0b1024] border-white/15 hover:border-[#3b82f6]'
                    }`}
                  >
                    <div
                      className="h-14 rounded-lg border-2 flex items-center justify-center"
                      style={{ backgroundColor: skin.primaryHex, borderColor: skin.trimHex }}
                    >
                      <Shield className="w-6 h-6" style={{ color: skin.trimHex }} />
                    </div>
                    <div className="text-[11px] font-extrabold text-white truncate">
                      {isAr ? skin.nameAr : skin.nameEn}
                    </div>
                    <div className="text-[10px] text-[#fbbf24] font-bold">
                      {isEquipped ? (isAr ? 'مُجهّز' : 'Equipped') : isAr ? 'تجهيز' : 'Equip'}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
