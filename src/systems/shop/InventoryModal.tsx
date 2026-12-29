import { useState } from 'react';
import {
  Check,
  Coins,
  Diamond,
  Info,
  Lock,
  RotateCw,
  Shield,
  Users,
} from 'lucide-react';
import { CharacterStage3D } from '../player/CharacterStage3D';
import { OperatorGlyph } from '../player/OperatorGlyph';
import { PageHeader } from '../lobby/PageHeader';
import {
  BACKPACK_CATALOG,
  CHARACTERS,
  CHARACTER_MAP,
  EMOTE_CATALOG,
  HAIRSTYLE_CATALOG,
  MELEE_CATALOG,
  OUTFIT_CATALOG,
  SELECTABLE_WEAPONS,
  SURFBOARD_CATALOG,
} from '../../data/characters/characters';
import { CameraPreset } from '../lobby/LobbyScene';
import {
  CharacterCustomization,
  EmoteId,
  GlooWallSkinId,
  GraphicsTier,
  ItemRarity,
  Language,
  PlayerProfile,
  VaultCategory,
  VaultItemDef,
  WeaponSlotId,
} from '../../shared/types/lobby';
import {
  HeadgearArtwork,
  OutfitArtwork,
  VaultItemArtwork,
  WeaponThumb3D,
} from './VaultArtwork';
import { GLOO_WALL_SKINS, WEAPON_CATALOG, WeaponDef } from '../weapons/weaponCatalog';
import { playUiTone } from '../audio/uiAudio';

interface InventoryModalProps {
  profile: PlayerProfile;
  customization: CharacterCustomization;
  lang: Language;
  graphicsTier?: GraphicsTier;
  shadowsEnabled?: boolean;
  onSelectCharacter: (id: PlayerProfile['selectedCharacterId']) => void;
  onEquipOutfit: (outfitId: string, tintHex: string) => void;
  onEquipHairstyle: (hairId: string, colorHex: string, visorHex: string) => void;
  onEquipWeapon?: (weaponId: WeaponSlotId) => void;
  onPurchaseWeapon?: (weaponId: WeaponSlotId) => { ok: boolean; error?: string };
  onEquipGlooSkin: (skinId: GlooWallSkinId) => void;
  onEquipVaultItem?: (category: VaultCategory, itemId: string) => void;
  onPurchaseVaultItem?: (itemId: string) => { ok: boolean; error?: string };
  sfxEnabled?: boolean;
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
  ak_dragon_gold: 'ak_dragon_gold',
  scar_titanium_royal: 'scar_titanium_royal',
  mp5_cyber_ruby: 'mp5_cyber_ruby',
  awm_obsidian_crown: 'awm_obsidian_crown',
  shotgun_inferno_damascus: 'shotgun_inferno_damascus',
  deagle_imperial_gold: 'deagle_imperial_gold',
};

export function InventoryModal({
  profile,
  customization,
  lang,
  graphicsTier = 'medium',
  shadowsEnabled = true,
  onSelectCharacter,
  onEquipOutfit,
  onEquipHairstyle,
  onEquipWeapon,
  onPurchaseWeapon,
  onEquipGlooSkin,
  onEquipVaultItem,
  onPurchaseVaultItem,
  sfxEnabled = true,
  onClose,
}: InventoryModalProps) {
  const isAr = lang === 'ar';
  const [tab, setTab] = useState<InvTab>('characters');
  const [camPreset, setCamPreset] = useState<CameraPreset>('front');
  const [emoteSignal, setEmoteSignal] = useState<{ id: EmoteId; seq: number } | null>(null);

  const activeCustom = customization;
  const activeChar = CHARACTER_MAP[profile.selectedCharacterId];
  const activeGloo: GlooWallSkinId = activeCustom.glooSkinId ?? 'gloo_obsidian';
  const activeWeapon: WeaponSlotId = activeCustom.equipRifle ? (activeCustom.weaponId ?? 'ak') : 'none';
  const ownedWeapons = profile.ownedWeapons ?? [];

  const tabs: { id: InvTab; label: string }[] = [
    { id: 'characters', label: isAr ? `الشخصيات (${CHARACTERS.length})` : `Heroes (${CHARACTERS.length})` },
    { id: 'weapons', label: isAr ? `الأسلحة (${SELECTABLE_WEAPONS.length - 1})` : `Weapons (${SELECTABLE_WEAPONS.length - 1})` },
    { id: 'outfits', label: isAr ? `الملابس (${OUTFIT_CATALOG.length})` : `Outfits (${OUTFIT_CATALOG.length})` },
    { id: 'hair', label: isAr ? `القبعات والنظارات (${HAIRSTYLE_CATALOG.length})` : `Headgear (${HAIRSTYLE_CATALOG.length})` },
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

  const handleTabSelect = (nextTab: InvTab) => {
    playUiTone('select', sfxEnabled);
    setTab(nextTab);
    if (nextTab === 'backpacks' || nextTab === 'melee') {
      setCamPreset('back');
    } else if (nextTab === 'hair') {
      setCamPreset('closeup');
    } else {
      setCamPreset('front');
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col bg-[#070916]"
      dir={isAr ? 'rtl' : 'ltr'}
    >
      <PageHeader
        lang={lang}
        title={isAr ? 'المخزون والعتاد 3D' : 'Vault & Inventory'}
        subtitle={
          isAr
            ? `${activeChar.nameAr} · التجهيزات والحقائب والحركات الحية`
            : `${activeChar.nameEn} · Live 3D Loadout, Gear & Emotes`
        }
        onBack={() => {
          playUiTone('close', sfxEnabled);
          onClose();
        }}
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

      {/* Unified Tab Bar */}
      <div className="flex items-center justify-between gap-2 px-3 sm:px-5 py-1.5 border-b border-[#3b82f6]/30 bg-[#0b1024] shrink-0">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              data-testid={`inv-tab-${item.id}`}
              onClick={() => handleTabSelect(item.id)}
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
          className="hidden lg:flex items-center gap-1.5 text-[10px] font-bold text-[#93c5fd] shrink-0"
          title={isAr ? 'مكافآت العملة الذهبية' : 'Gold Rewards'}
        >
          <Info className="w-3 h-3 text-[#fbbf24]" />
          <span>
            {isAr
              ? '+180G فوز · +35G إقصاء'
              : '+180G Win · +35G Elim'}
          </span>
        </div>
      </div>

      {/* Landscape Split: Standing 3D Hero Stage + Item Grid */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Live Standing 3D Hero Showcase Stage */}
        <aside
          data-testid="inv-stage-3d"
          className="w-[215px] sm:w-[255px] md:w-[285px] shrink-0 relative border-e border-[#3b82f6]/30 flex flex-col justify-between overflow-hidden"
          style={{
            background:
              'radial-gradient(ellipse at 50% 45%, #1d2654 0%, #0d132e 58%, #070916 100%)',
          }}
        >
          <div className="absolute top-1.5 inset-x-2 z-10 flex items-center justify-between gap-1 pointer-events-auto">
            <div className="flex items-center gap-1">
              {(['front', 'back', 'closeup'] as CameraPreset[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    playUiTone('select', sfxEnabled);
                    setCamPreset(p);
                  }}
                  className={`h-7 px-2.5 rounded text-[10px] font-extrabold cursor-pointer ${
                    camPreset === p
                      ? 'bg-[#fbbf24] text-[#070916]'
                      : 'bg-[#070916]/85 text-white border border-white/15'
                  }`}
                >
                  {p === 'front'
                    ? isAr ? 'أمام' : 'Front'
                    : p === 'back'
                      ? isAr ? 'خلف' : 'Back'
                      : isAr ? 'رأس' : 'Head'}
                </button>
              ))}
            </div>
            <span className="flex items-center gap-0.5 text-[8px] font-bold text-[#93c5fd] pointer-events-none">
              <RotateCw className="w-2.5 h-2.5 text-[#fbbf24]" />
              360°
            </span>
          </div>

          <div className="flex-1 min-h-0">
            <CharacterStage3D
              character={activeChar}
              customization={activeCustom}
              graphicsTier={graphicsTier}
              shadowsEnabled={shadowsEnabled}
              cameraPreset={camPreset}
              zoom={camPreset === 'closeup' ? 1.15 : 1.02}
              emoteSignal={emoteSignal}
              isAr={isAr}
            />
          </div>

          <div className="px-2.5 py-1.5 bg-[#070916]/90 border-t border-white/10 text-center shrink-0">
            <div className="text-[11px] font-black text-white truncate">
              {isAr ? activeChar.nameAr : activeChar.nameEn}
            </div>
            <div className="text-[9px] font-bold text-[#93c5fd] truncate">
              {isAr ? activeChar.roleAr : activeChar.roleEn} · 100 HP
            </div>
          </div>
        </aside>

        {/* Right Scrollable Inventory Grid */}
        <main className="flex-1 min-w-0 overflow-y-auto p-2.5 sm:p-3">
          <div className="max-w-4xl mx-auto">
            {/* Characters */}
            {tab === 'characters' && (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                {CHARACTERS.map((ch) => {
                  const isSelected = ch.id === profile.selectedCharacterId;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => onSelectCharacter(ch.id)}
                      className={`text-start rounded-xl border p-1.5 sm:p-2 flex flex-col gap-1 transition cursor-pointer ${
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
                        <div className="text-[10px] sm:text-[11px] font-extrabold text-white truncate flex items-center gap-1">
                          <Users className="w-3 h-3 text-[#60a5fa] shrink-0" />
                          <span className="truncate">{isAr ? ch.nameAr : ch.nameEn}</span>
                        </div>
                        <div className="text-[8px] text-[#93c5fd] font-bold truncate">
                          {isAr ? ch.roleAr : ch.roleEn}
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

            {/* Weapons */}
            {tab === 'weapons' && (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                {SELECTABLE_WEAPONS.filter((w) => w.id !== 'none').map((w) => {
                  const isEquipped = activeWeapon === w.id;
                  const isOwned = !w.priceCoins && !w.priceGems ? true : ownedWeapons.includes(w.id);
                  const weaponId = SLOT_TO_WEAPON_ID[w.id as Exclude<WeaponSlotId, 'none'>];
                  const stats = WEAPON_CATALOG.find((item) => item.id === weaponId);
                  const catText = isAr ? (CATEGORY_LABEL_AR[w.category] ?? w.category) : w.category.toUpperCase();
                  const rarity = w.rarity ?? 'common';
                  const rarityHex = RARITY_COLOR[rarity];
                  const isLuxury = rarity !== 'common';
                  const coinsCost = w.priceCoins ?? 0;
                  const gemsCost = w.priceGems ?? 0;
                  const unlockPrice =
                    coinsCost > 0 && gemsCost > 0
                      ? `${coinsCost}G + ${gemsCost}💎`
                      : gemsCost > 0
                        ? `${gemsCost}💎`
                        : `${coinsCost}G`;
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
                      className={`text-start rounded-xl border p-1.5 sm:p-2 transition cursor-pointer flex flex-col gap-1 relative overflow-hidden ${
                        isEquipped
                          ? 'bg-[#1b2450] border-[#fbbf24]'
                          : !isOwned
                            ? 'bg-[#090c1b] border-white/15 opacity-95 hover:border-[#fbbf24]/70'
                            : isLuxury
                              ? 'bg-[#141129] border-white/25 hover:border-[#fbbf24]'
                              : 'bg-[#0b1024] border-white/15 hover:border-[#3b82f6]'
                      }`}
                    >
                      <div className="relative h-12 rounded-lg bg-[#090d1e] border border-[#3b82f6]/30 overflow-hidden">
                        <WeaponThumb3D weaponId={weaponId} className="w-full h-full" />
                        <span
                          className="absolute top-1 start-1 px-1 py-0.2 rounded bg-black/80 text-[8px] font-black"
                          style={{ color: isLuxury ? rarityHex : '#93c5fd' }}
                        >
                          {isLuxury ? (isAr ? RARITY_LABEL_AR[rarity] : RARITY_LABEL_EN[rarity]) : catText}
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

                      <div className="text-[10px] font-extrabold text-white truncate">
                        {isAr ? w.nameAr : w.nameEn}
                      </div>

                      {stats && (
                        <div className="grid grid-cols-3 gap-1 bg-[#070916]/80 rounded px-1.5 py-0.5 border border-white/5 text-[8px] font-mono tabular-nums">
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
                            <div className="text-[#60a5fa] font-bold">{stats.optimalRangeM}m</div>
                          </div>
                        </div>
                      )}

                      <div className="text-[9px] font-black text-[#fbbf24] truncate">
                        {!isOwned
                          ? isAr ? `فتح · ${unlockPrice}` : `Unlock · ${unlockPrice}`
                          : isEquipped
                            ? isAr ? 'مُجهّز' : 'Equipped'
                            : isAr ? 'تجهيز' : 'Equip'}
                      </div>
                      {isLuxury && (
                        <div className="absolute inset-x-0 bottom-0 h-[2px]" style={{ backgroundColor: rarityHex }} />
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Outfits */}
            {tab === 'outfits' && (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                {OUTFIT_CATALOG.map((item) => {
                  const isEquipped = activeCustom.outfitId === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onEquipOutfit(item.id, item.tintHex)}
                      className={`text-start rounded-xl border p-2 transition cursor-pointer flex flex-col gap-1 ${
                        isEquipped
                          ? 'bg-[#1b2450] border-[#fbbf24]'
                          : 'bg-[#0b1024] border-white/15 hover:border-[#3b82f6]'
                      }`}
                    >
                      <div className="h-12 rounded-lg bg-[#121938] border border-[#3b82f6]/35 flex items-center justify-center relative">
                        <OutfitArtwork tintHex={item.tintHex} className="w-10 h-10" />
                        {isEquipped && (
                          <span className="absolute top-1 end-1 w-4 h-4 rounded-full bg-[#fbbf24] text-[#070916] flex items-center justify-center">
                            <Check className="w-2.5 h-2.5 stroke-[3]" />
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] font-extrabold text-white truncate">
                        {isAr ? item.nameAr : item.nameEn}
                      </div>
                      <div className="text-[9px] text-[#fbbf24] font-black">
                        {isEquipped ? (isAr ? 'مُجهّز' : 'Equipped') : isAr ? 'تجهيز' : 'Equip'}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Headgear & Glasses */}
            {tab === 'hair' && (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                {HAIRSTYLE_CATALOG.map((hs) => {
                  const isEquipped = activeCustom.hairStyleId === hs.id;
                  return (
                    <button
                      key={hs.id}
                      type="button"
                      data-testid={`inv-head-${hs.id}`}
                      onClick={() => onEquipHairstyle(hs.id, hs.colorHex, hs.visorHex)}
                      className={`text-start rounded-xl border p-2 transition cursor-pointer flex flex-col gap-1 ${
                        isEquipped
                          ? 'bg-[#1b2450] border-[#fbbf24]'
                          : 'bg-[#0b1024] border-white/15 hover:border-[#3b82f6]'
                      }`}
                    >
                      <div className="h-12 rounded-lg bg-[#121938] border border-white/10 flex items-center justify-center relative">
                        <HeadgearArtwork
                          kind={hs.headgearKind}
                          colorHex={hs.colorHex}
                          visorHex={hs.visorHex}
                          className="w-11 h-11"
                        />
                        {isEquipped && (
                          <span className="absolute top-1 end-1 w-4 h-4 rounded-full bg-[#fbbf24] text-[#070916] flex items-center justify-center">
                            <Check className="w-2.5 h-2.5 stroke-[3]" />
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] font-extrabold text-white truncate">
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

            {/* Backpacks, Melee, Surfboards, Emotes */}
            {vaultCatalog.length > 0 && (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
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
                      data-testid={`inv-vault-${item.id}`}
                      onClick={() => {
                        if (item.category === 'emotes') {
                          setEmoteSignal((prev) => ({
                            id: item.id as EmoteId,
                            seq: (prev?.seq ?? 0) + 1,
                          }));
                        }
                        if (!isOwned) {
                          onPurchaseVaultItem?.(item.id);
                        } else {
                          onEquipVaultItem?.(item.category, item.id);
                        }
                      }}
                      className={`relative text-start rounded-xl border p-2 transition cursor-pointer flex flex-col gap-1 overflow-hidden ${
                        isEquipped
                          ? 'bg-[#1b2450] border-[#fbbf24]'
                          : !isOwned
                            ? 'bg-[#090c1b] border-white/10 opacity-90 hover:border-[#fbbf24]/60'
                            : 'bg-[#0b1024] border-white/15 hover:border-[#3b82f6]'
                      }`}
                    >
                      <div className="h-12 rounded-lg bg-[#121938] border border-white/10 flex items-center justify-center relative">
                        <VaultItemArtwork id={item.id} accentHex={item.accentHex} className="w-10 h-10" />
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
                      <div className="text-[10px] font-extrabold text-white truncate">
                        {isAr ? item.nameAr : item.nameEn}
                      </div>
                      <div className="text-[8px] text-[#94a3b8] font-bold truncate">
                        {isAr ? item.descAr : item.descEn}
                      </div>
                      <div className="text-[9px] font-black text-[#fbbf24]">
                        {!isOwned
                          ? `${isAr ? 'فتح' : 'Unlock'} · ${item.priceCoins}G`
                          : item.category === 'emotes'
                            ? isEquipped
                              ? isAr ? 'تشغيل / مُجهّز' : 'Play / Equipped'
                              : isAr ? 'تشغيل وتجهيز' : 'Play & Equip'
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

            {/* Gloo Shields */}
            {tab === 'gloo' && (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                {GLOO_WALL_SKINS.map((skin) => {
                  const isEquipped = activeGloo === skin.id;
                  return (
                    <button
                      key={skin.id}
                      type="button"
                      onClick={() => onEquipGlooSkin(skin.id)}
                      className={`text-start rounded-xl border p-2 transition cursor-pointer flex flex-col gap-1 ${
                        isEquipped
                          ? 'bg-[#1b2450] border-[#fbbf24]'
                          : 'bg-[#0b1024] border-white/15 hover:border-[#3b82f6]'
                      }`}
                    >
                      <div
                        className="h-12 rounded-lg border-2 flex items-center justify-center relative"
                        style={{ backgroundColor: skin.primaryHex, borderColor: skin.trimHex }}
                      >
                        <Shield className="w-5 h-5" style={{ color: skin.trimHex }} />
                        {isEquipped && (
                          <span className="absolute top-1 end-1 w-4 h-4 rounded-full bg-[#fbbf24] text-[#070916] flex items-center justify-center">
                            <Check className="w-2.5 h-2.5 stroke-[3]" />
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] font-extrabold text-white truncate">
                        {isAr ? skin.nameAr : skin.nameEn}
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
    </div>
  );
}
