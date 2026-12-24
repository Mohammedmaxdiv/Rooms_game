import { useState } from 'react';
import {
  Check,
  Coins,
  Diamond,
  Info,
  Lock,
  Shield,
  Users,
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
import {
  HairArtwork,
  OutfitArtwork,
  VaultItemArtwork,
  WeaponThumb3D,
} from '../ui/VaultArtwork';
import { GLOO_WALL_SKINS, WEAPON_CATALOG, WeaponDef } from '../weapons/weaponCatalog';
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
  common: '#94a3b8',
  rare: '#3b82f6',
  epic: '#a855f7',
  legendary: '#f59e0b',
};

const RARITY_LABEL_AR: Record<ItemRarity, string> = {
  common: 'عادي',
  rare: 'نادر',
  epic: 'ملحمي',
  legendary: 'أسطوري',
};

const RARITY_LABEL_EN: Record<ItemRarity, string> = {
  common: 'Common',
  rare: 'Rare',
  epic: 'Epic',
  legendary: 'Legendary',
};

const CATEGORY_LABEL_AR: Record<string, string> = {
  ar: 'هجوم',
  lmg: 'رشاش ثقيل',
  smg: 'خفيف',
  shotgun: 'شوتغن',
  sniper: 'قنص',
  pistol: 'مسدس',
  tactical: 'تكتيكي',
  hoodie: 'هودي',
  tshirt: 'قميص',
};

const SLOT_TO_WEAPON_ID: Record<Exclude<WeaponSlotId, 'none'>, WeaponDef['id']> = {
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
    { id: 'surfboards', label: isAr ? `ألواح الهبوط (${SURFBOARD_CATALOG.length})` : `Surfboards (${SURFBOARD_CATALOG.length})` },
    { id: 'emotes', label: isAr ? `الحركات (${EMOTE_CATALOG.length})` : `Emotes (${EMOTE_CATALOG.length})` },
    { id: 'gloo', label: isAr ? `جدران الحماية (${GLOO_WALL_SKINS.length})` : `Shields (${GLOO_WALL_SKINS.length})` },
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
        rightSlot={
          <div className="flex items-center gap-2.5 px-2.5 py-1 rounded-lg bg-[#121938] border border-[#3b82f6]/35 text-[11px] font-mono font-bold tabular-nums">
            <span className="flex items-center gap-1 text-[#fbbf24]">
              <Coins className="w-3.5 h-3.5" />
              {profile.coins}G
            </span>
            <span className="flex items-center gap-1 text-[#60a5fa]">
              <Diamond className="w-3.5 h-3.5 fill-[#3b82f6]/85" />
              {profile.gems}
            </span>
          </div>
        }
      />

      {/* Unified Tab Bar + Compact Currency Info */}
      <div className="flex items-center justify-between gap-2 px-3 sm:px-5 py-1.5 border-b border-[#3b82f6]/30 bg-[#0b1024] shrink-0">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              data-testid={`inv-tab-${item.id}`}
              onClick={() => setTab(item.id)}
              className={`h-7 px-2.5 rounded-lg text-[10px] sm:text-[11px] font-extrabold whitespace-nowrap cursor-pointer transition ${
                tab === item.id
                  ? 'bg-[#fbbf24] text-[#070916]'
                  : 'bg-[#121938] text-white border border-white/10 hover:border-[#3b82f6]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div
          className="hidden md:flex items-center gap-1.5 text-[10px] font-bold text-[#93c5fd] shrink-0"
          title={isAr ? 'مكافآت العملة الذهبية' : 'Gold Rewards'}
        >
          <Info className="w-3 h-3 text-[#fbbf24]" />
          <span>
            {isAr
              ? 'عملات G تُكتسب تلقائياً (+180G فوز · +35G إقصاء)'
              : 'Earn G automatically per match (+180G Win · +35G Elim)'}
          </span>
        </div>
      </div>

      <main className="flex-1 overflow-y-auto p-2.5 sm:p-3.5">
        <div className="max-w-5xl mx-auto">
          {/* Characters — 4-Column Grid */}
          {tab === 'characters' && (
            <div className="grid grid-cols-4 gap-2">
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
                    <div className="relative aspect-[4/3] rounded-lg overflow-hidden border border-white/10 bg-[#121938]">
                      <OperatorGlyph characterId={ch.id} />
                      {isSelected && (
                        <span className="absolute bottom-1 end-1 w-4 h-4 rounded-full bg-[#fbbf24] text-[#070916] flex items-center justify-center">
                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-[11px] font-extrabold text-white truncate flex items-center gap-1">
                        <Users className="w-3 h-3 text-[#60a5fa] shrink-0" />
                        <span className="truncate">{isAr ? ch.nameAr : ch.nameEn}</span>
                      </div>
                      <div className="text-[9px] text-[#93c5fd] font-bold truncate">
                        {isAr ? ch.roleAr : ch.roleEn} · 200 HP
                      </div>
                      <div className="text-[9px] font-black text-[#fbbf24]">
                        {isSelected ? (isAr ? 'مُجهّز' : 'Equipped') : (isAr ? 'تجهيز' : 'Equip')}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Weapons — 4-Column 3D Arsenal Grid with Real Stats */}
          {tab === 'weapons' && (
            <div className="grid grid-cols-4 gap-2">
              {SELECTABLE_WEAPONS.filter((w) => w.id !== 'none').map((w) => {
                const isEquipped = activeWeapon === w.id;
                const isOwned = !w.priceCoins && !w.priceGems ? true : ownedWeapons.includes(w.id);
                const weaponId = SLOT_TO_WEAPON_ID[w.id as Exclude<WeaponSlotId, 'none'>];
                const stats = WEAPON_CATALOG.find((item) => item.id === weaponId);
                const catText = isAr ? (CATEGORY_LABEL_AR[w.category] ?? w.category) : w.category.toUpperCase();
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
                    className={`text-start rounded-xl border p-2 transition cursor-pointer flex flex-col gap-1.5 relative overflow-hidden ${
                      isEquipped
                        ? 'bg-[#1b2450] border-[#fbbf24]'
                        : !isOwned
                          ? 'bg-[#090c1b] border-white/10 opacity-90 hover:border-[#fbbf24]/60'
                          : 'bg-[#0b1024] border-white/15 hover:border-[#3b82f6]'
                    }`}
                  >
                    <div className="relative h-14 rounded-lg bg-[#090d1e] border border-[#3b82f6]/30 overflow-hidden">
                      <WeaponThumb3D weaponId={weaponId} className="w-full h-full" />
                      <span className="absolute top-1 start-1 px-1 py-0.2 rounded bg-black/75 text-[8px] font-bold text-[#93c5fd]">
                        {catText}
                      </span>
                      {!isOwned ? (
                        <span className="absolute top-1 end-1 w-4 h-4 rounded bg-black/80 flex items-center justify-center">
                          <Lock className="w-2.5 h-2.5 text-[#fbbf24]" />
                        </span>
                      ) : isEquipped ? (
                        <span className="absolute top-1 end-1 w-4 h-4 rounded-full bg-[#fbbf24] text-[#070916] flex items-center justify-center">
                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                        </span>
                      ) : null}
                    </div>

                    <div className="text-[10px] sm:text-[11px] font-extrabold text-white truncate">
                      {isAr ? w.nameAr : w.nameEn}
                    </div>

                    {stats && (
                      <div className="grid grid-cols-3 gap-1 text-[8px] font-mono tabular-nums bg-[#070916]/80 rounded px-1.5 py-1 border border-white/5">
                        <div>
                          <div className="text-[#94a3b8]">{isAr ? 'ضرر' : 'DMG'}</div>
                          <div className="text-[#fbbf24] font-bold">{stats.damage}</div>
                        </div>
                        <div>
                          <div className="text-[#94a3b8]">{isAr ? 'مخزن' : 'MAG'}</div>
                          <div className="text-white font-bold">{stats.magSize}</div>
                        </div>
                        <div>
                          <div className="text-[#94a3b8]">{isAr ? 'مدى' : 'RNG'}</div>
                          <div className="text-[#60a5fa] font-bold">{stats.range}m</div>
                        </div>
                      </div>
                    )}

                    <div className="flex items-center justify-between text-[9px] font-black">
                      <span className={isEquipped ? 'text-[#fbbf24]' : 'text-[#60a5fa]'}>
                        {!isOwned
                          ? isAr ? `فتح · ${w.priceCoins}G` : `Unlock · ${w.priceCoins}G`
                          : isEquipped
                            ? isAr ? 'مُجهّز' : 'Equipped'
                            : isAr ? 'تجهيز' : 'Equip'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Outfits — Unified 4-Column Tactical Armor Artwork Grid */}
          {tab === 'outfits' && (
            <div className="grid grid-cols-4 gap-2">
              {OUTFIT_CATALOG.map((item) => {
                const isEquipped = activeCustom.outfitId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onEquipOutfit(item.id, item.tintHex)}
                    className={`text-start rounded-xl border p-2 transition cursor-pointer flex flex-col gap-1.5 ${
                      isEquipped
                        ? 'bg-[#1b2450] border-[#fbbf24]'
                        : 'bg-[#0b1024] border-white/15 hover:border-[#3b82f6]'
                    }`}
                  >
                    <div className="h-14 rounded-lg bg-[#121938] border border-[#3b82f6]/35 flex items-center justify-center relative">
                      <OutfitArtwork tintHex={item.tintHex} className="w-11 h-11" />
                      {isEquipped && (
                        <span className="absolute top-1 end-1 w-4 h-4 rounded-full bg-[#fbbf24] text-[#070916] flex items-center justify-center">
                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] sm:text-[11px] font-extrabold text-white truncate">
                      {isAr ? item.nameAr : item.nameEn}
                    </div>
                    <div className="text-[9px] text-[#94a3b8] font-bold truncate">
                      {isAr ? (CATEGORY_LABEL_AR[item.category] ?? item.category) : item.sourceLabel}
                    </div>
                    <div className="text-[9px] text-[#fbbf24] font-black">
                      {isEquipped ? (isAr ? 'مُجهّز' : 'Equipped') : isAr ? 'تجهيز' : 'Equip'}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Hair — Unified 4-Column Sculpted Head + Hair + Visor Preview Grid */}
          {tab === 'hair' && (
            <div className="grid grid-cols-4 gap-2">
              {HAIRSTYLE_CATALOG.map((hs) => {
                const isEquipped = activeCustom.hairStyleId === hs.id;
                return (
                  <button
                    key={hs.id}
                    type="button"
                    onClick={() => onEquipHairstyle(hs.id, hs.colorHex, hs.visorHex)}
                    className={`text-start rounded-xl border p-2 transition cursor-pointer flex flex-col gap-1.5 ${
                      isEquipped
                        ? 'bg-[#1b2450] border-[#fbbf24]'
                        : 'bg-[#0b1024] border-white/15 hover:border-[#3b82f6]'
                    }`}
                  >
                    <div className="h-14 rounded-lg bg-[#121938] border border-white/10 flex items-center justify-center relative">
                      <HairArtwork hairHex={hs.colorHex} visorHex={hs.visorHex} className="w-12 h-12" />
                      {isEquipped && (
                        <span className="absolute top-1 end-1 w-4 h-4 rounded-full bg-[#fbbf24] text-[#070916] flex items-center justify-center">
                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] sm:text-[11px] font-extrabold text-white truncate">
                      {isAr ? hs.nameAr : hs.nameEn}
                    </div>
                    <div className="text-[9px] text-[#fbbf24] font-black">
                      {isEquipped ? (isAr ? 'مُجهّز' : 'Equipped') : isAr ? 'تجهيز' : 'Equip'}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Vault Categories (Backpacks, Melee, Surfboards, Emotes) — Unified 4-Column Grid */}
          {vaultCatalog.length > 0 && (
            <div className="grid grid-cols-4 gap-2">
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
                const rarityText = isAr ? RARITY_LABEL_AR[item.rarity] : RARITY_LABEL_EN[item.rarity];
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
                    className={`relative text-start rounded-xl border p-2 transition cursor-pointer flex flex-col gap-1.5 overflow-hidden ${
                      isEquipped
                        ? 'bg-[#1b2450] border-[#fbbf24]'
                        : !isOwned
                          ? 'bg-[#090c1b] border-white/10 opacity-90 hover:border-[#fbbf24]/60'
                          : 'bg-[#0b1024] border-white/15 hover:border-[#3b82f6]'
                    }`}
                  >
                    <div className="h-14 rounded-lg bg-[#121938] border border-white/10 flex items-center justify-center relative">
                      <VaultItemArtwork id={item.id} accentHex={item.accentHex} className="w-11 h-11" />
                      <span
                        className="absolute top-1 start-1.5 text-[8px] font-black"
                        style={{ color: rarityHex }}
                      >
                        {rarityText}
                      </span>
                      {!isOwned ? (
                        <span className="absolute top-1 end-1 w-4 h-4 rounded bg-black/75 flex items-center justify-center">
                          <Lock className="w-2.5 h-2.5 text-[#fbbf24]" />
                        </span>
                      ) : isEquipped ? (
                        <span className="absolute top-1 end-1 w-4 h-4 rounded-full bg-[#fbbf24] text-[#070916] flex items-center justify-center">
                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                        </span>
                      ) : null}
                    </div>
                    <div className="text-[10px] sm:text-[11px] font-extrabold text-white truncate">
                      {isAr ? item.nameAr : item.nameEn}
                    </div>
                    <div className="text-[8px] text-[#94a3b8] font-bold truncate">
                      {isAr ? item.descAr : item.descEn}
                    </div>
                    <div className="text-[9px] font-black text-[#fbbf24]">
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

          {/* Protective Gloo Shields — Unified 4-Column Grid */}
          {tab === 'gloo' && (
            <div className="grid grid-cols-4 gap-2">
              {GLOO_WALL_SKINS.map((skin) => {
                const isEquipped = activeGloo === skin.id;
                return (
                  <button
                    key={skin.id}
                    type="button"
                    onClick={() => onEquipGlooSkin(skin.id)}
                    className={`text-start rounded-xl border p-2 transition cursor-pointer flex flex-col gap-1.5 ${
                      isEquipped
                        ? 'bg-[#1b2450] border-[#fbbf24]'
                        : 'bg-[#0b1024] border-white/15 hover:border-[#3b82f6]'
                    }`}
                  >
                    <div
                      className="h-14 rounded-lg border-2 flex items-center justify-center relative"
                      style={{ backgroundColor: skin.primaryHex, borderColor: skin.trimHex }}
                    >
                      <Shield className="w-6 h-6" style={{ color: skin.trimHex }} />
                      {isEquipped && (
                        <span className="absolute top-1 end-1 w-4 h-4 rounded-full bg-[#fbbf24] text-[#070916] flex items-center justify-center">
                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] sm:text-[11px] font-extrabold text-white truncate">
                      {isAr ? skin.nameAr : skin.nameEn}
                    </div>
                    <div className="text-[8px] text-[#94a3b8] font-bold">
                      {isAr ? 'تحمّل 190 · درع قوسي' : '190 HP · Curved Shield'}
                    </div>
                    <div className="text-[9px] text-[#fbbf24] font-black">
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
