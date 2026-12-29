import { useMemo, useState } from 'react';
import {
  Check,
  Coins,
  Crosshair,
  Diamond,
  Info,
  Lock,
  RotateCw,
  Shield,
  Shirt,
  Smile,
  Sparkles,
  Swords,
  Users,
  Wind,
  X,
  Backpack,
} from 'lucide-react';
import {
  BACKPACK_CATALOG,
  CHARACTERS,
  EMOTE_CATALOG,
  HAIRSTYLE_CATALOG,
  MELEE_CATALOG,
  OUTFIT_CATALOG,
  SELECTABLE_WEAPON_MAP,
  SURFBOARD_CATALOG,
} from '../../data/characters/characters';
import { DailyDealDef, getRotatedDailyDeals } from '../../data/missions';
import { calculateLevelFromXp } from '../../data/progression';
import {
  BackpackId,
  CharacterCustomization,
  EmoteId,
  GlooWallSkinId,
  GraphicsTier,
  ItemRarity,
  Language,
  MeleeId,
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
import {
  GLOO_WALL_SKINS,
  WEAPON_CATALOG,
  WeaponCategory,
  WeaponDef,
} from '../weapons/weaponCatalog';
import { CameraPreset } from '../lobby/LobbyScene';
import { CharacterStage3D } from '../player/CharacterStage3D';
import { OperatorGlyph } from '../player/OperatorGlyph';
import { WeaponPreview3D } from '../weapons/WeaponPreview3D';
import { playUiTone } from '../audio/uiAudio';

interface StoreModalProps {
  profile: PlayerProfile;
  customization: CharacterCustomization;
  lang: Language;
  graphicsTier?: GraphicsTier;
  shadowsEnabled?: boolean;
  onSelectCharacter: (id: PlayerProfile['selectedCharacterId']) => void;
  onEquipWeapon: (weaponId: WeaponSlotId) => void;
  onPurchaseWeapon?: (weaponId: WeaponSlotId) => { ok: boolean; error?: string };
  onEquipOutfit: (outfitId: string, tintHex: string) => void;
  onEquipHairstyle: (hairId: string, colorHex: string, visorHex: string) => void;
  onEquipGlooSkin: (skinId: GlooWallSkinId) => void;
  onPurchaseVaultItem?: (itemId: string) => { ok: boolean; error?: string };
  onEquipVaultItem?: (category: VaultCategory, itemId: string) => void;
  onPurchaseDailyDeal?: (deal: DailyDealDef) => { ok: boolean; error?: string };
  sfxEnabled?: boolean;
  onClose: () => void;
}

type StoreCategory =
  | 'daily_deals'
  | 'weapons'
  | 'outfits'
  | 'hair'
  | 'backpacks'
  | 'melee'
  | 'surfboards'
  | 'emotes'
  | 'gloo'
  | 'characters';

type WeaponFilter = 'all' | WeaponCategory;

const WEAPON_ID_TO_SLOT: Record<WeaponDef['id'], WeaponSlotId> = {
  assault_rifle: 'ak',
  ar_heavy: 'ar_heavy',
  m4a1: 'm4a1',
  scarl: 'scarl',
  m249: 'm249',
  tactical_smg: 'smg',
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

const CATEGORY_LABEL_AR: Record<string, string> = {
  ar: 'بندقية هجومية',
  lmg: 'رشاش ثقيل',
  smg: 'رشاش خفيف',
  shotgun: 'شوتغن',
  sniper: 'قناصة',
  pistol: 'مسدس',
  tactical: 'تكتيكي',
  hoodie: 'سترة قتالية',
  tshirt: 'قميص قتالي',
};

export function StoreModal({
  profile,
  customization,
  lang,
  graphicsTier = 'medium',
  shadowsEnabled = true,
  onSelectCharacter,
  onEquipWeapon,
  onPurchaseWeapon,
  onEquipOutfit,
  onEquipHairstyle,
  onEquipGlooSkin,
  onPurchaseVaultItem,
  onEquipVaultItem,
  onPurchaseDailyDeal,
  sfxEnabled = true,
  onClose,
}: StoreModalProps) {
  const isAr = lang === 'ar';
  const dailyRotation = useMemo(() => getRotatedDailyDeals(), []);
  const levelInfo = calculateLevelFromXp(profile.totalXp);
  const activeCustom = customization;
  const equippedWeaponSlot: WeaponSlotId = activeCustom.equipRifle
    ? activeCustom.weaponId ?? 'ar_heavy'
    : 'none';
  const equippedGloo: GlooWallSkinId = activeCustom.glooSkinId ?? 'gloo_obsidian';

  const [category, setCategory] = useState<StoreCategory>('weapons');
  const [weaponFilter, setWeaponFilter] = useState<WeaponFilter>('ar');
  const [heroCamPreset, setHeroCamPreset] = useState<CameraPreset>('front');
  const [storeEmoteSignal, setStoreEmoteSignal] = useState<{ id: EmoteId; seq: number } | null>(null);

  const [selectedWeaponId, setSelectedWeaponId] = useState<WeaponDef['id']>('ar_heavy');
  const [selectedOutfitId, setSelectedOutfitId] = useState<string>(
    activeCustom.outfitId || OUTFIT_CATALOG[0].id,
  );
  const [selectedHairId, setSelectedHairId] = useState<string>(
    activeCustom.hairStyleId || HAIRSTYLE_CATALOG[0].id,
  );
  const [selectedGlooId, setSelectedGlooId] = useState<GlooWallSkinId>(equippedGloo);
  const [selectedCharId, setSelectedCharId] = useState(profile.selectedCharacterId);
  const [selectedVaultId, setSelectedVaultId] = useState<string>(BACKPACK_CATALOG[0].id);

  const filteredWeapons = useMemo(
    () =>
      weaponFilter === 'all'
        ? WEAPON_CATALOG
        : WEAPON_CATALOG.filter((w) => w.category === weaponFilter),
    [weaponFilter],
  );

  const activeVaultCatalog: VaultItemDef[] = useMemo(() => {
    if (category === 'backpacks') return BACKPACK_CATALOG;
    if (category === 'melee') return MELEE_CATALOG;
    if (category === 'surfboards') return SURFBOARD_CATALOG;
    if (category === 'emotes') return EMOTE_CATALOG;
    return [];
  }, [category]);

  const selectedWeapon =
    WEAPON_CATALOG.find((w) => w.id === selectedWeaponId) ?? WEAPON_CATALOG[0];
  const selectedWeaponSlot = WEAPON_ID_TO_SLOT[selectedWeapon.id];
  const selectedWeaponMeta = SELECTABLE_WEAPON_MAP[selectedWeaponSlot];
  const ownedWeapons = profile.ownedWeapons ?? [];
  const isWeaponOwned =
    !selectedWeaponMeta?.priceCoins && !selectedWeaponMeta?.priceGems
      ? true
      : ownedWeapons.includes(selectedWeaponSlot);

  const selectedOutfit =
    OUTFIT_CATALOG.find((o) => o.id === selectedOutfitId) ?? OUTFIT_CATALOG[0];
  const selectedHair =
    HAIRSTYLE_CATALOG.find((h) => h.id === selectedHairId) ?? HAIRSTYLE_CATALOG[0];
  const selectedGloo =
    GLOO_WALL_SKINS.find((g) => g.id === selectedGlooId) ?? GLOO_WALL_SKINS[0];
  const selectedChar =
    CHARACTERS.find((c) => c.id === selectedCharId) ?? CHARACTERS[0];
  const selectedVaultItem =
    activeVaultCatalog.find((v) => v.id === selectedVaultId) ?? activeVaultCatalog[0];

  const isVaultCategory =
    category === 'backpacks' ||
    category === 'melee' ||
    category === 'surfboards' ||
    category === 'emotes';

  const getVaultOwnership = (item: VaultItemDef): { owned: boolean; equipped: boolean } => {
    if (item.category === 'backpacks') {
      return {
        owned: item.isStarter || (profile.ownedBackpacks ?? []).includes(item.id as PlayerProfile['equippedBackpackId'] & string),
        equipped: profile.equippedBackpackId === item.id,
      };
    }
    if (item.category === 'melee') {
      return {
        owned: item.isStarter || (profile.ownedMelee ?? []).includes(item.id as PlayerProfile['equippedMeleeId'] & string),
        equipped: profile.equippedMeleeId === item.id,
      };
    }
    if (item.category === 'surfboards') {
      return {
        owned: item.isStarter || (profile.ownedSurfboards ?? []).includes(item.id as PlayerProfile['equippedSurfboardId'] & string),
        equipped: profile.equippedSurfboardId === item.id,
      };
    }
    return {
      owned: item.isStarter || (profile.ownedEmotes ?? []).includes(item.id as PlayerProfile['equippedEmoteId'] & string),
      equipped: profile.equippedEmoteId === item.id,
    };
  };

  const categories: { id: StoreCategory; label: string; count: number; icon: React.ReactNode }[] = [
    {
      id: 'daily_deals',
      label: isAr ? 'عروض اليوم' : 'DAILY DEALS',
      count: dailyRotation.deals.length,
      icon: <Sparkles className="w-3.5 h-3.5 shrink-0 text-[#fbbf24]" />,
    },
    {
      id: 'weapons',
      label: isAr ? 'الأسلحة' : 'WEAPONS',
      count: WEAPON_CATALOG.length,
      icon: <Crosshair className="w-3.5 h-3.5 shrink-0" />,
    },
    {
      id: 'outfits',
      label: isAr ? 'الملابس' : 'FASHION',
      count: OUTFIT_CATALOG.length,
      icon: <Shirt className="w-3.5 h-3.5 shrink-0" />,
    },
    {
      id: 'hair',
      label: isAr ? 'القبعات والنظارات' : 'HEADGEAR',
      count: HAIRSTYLE_CATALOG.length,
      icon: <Sparkles className="w-3.5 h-3.5 shrink-0" />,
    },
    {
      id: 'backpacks',
      label: isAr ? 'الحقائب' : 'BACKPACK',
      count: BACKPACK_CATALOG.length,
      icon: <Backpack className="w-3.5 h-3.5 shrink-0" />,
    },
    {
      id: 'melee',
      label: isAr ? 'أسلحة قريبة' : 'MELEE',
      count: MELEE_CATALOG.length,
      icon: <Swords className="w-3.5 h-3.5 shrink-0" />,
    },
    {
      id: 'surfboards',
      label: isAr ? 'ألواح هبوط' : 'SURFBOARD',
      count: SURFBOARD_CATALOG.length,
      icon: <Wind className="w-3.5 h-3.5 shrink-0" />,
    },
    {
      id: 'emotes',
      label: isAr ? 'الحركات' : 'EMOTES',
      count: EMOTE_CATALOG.length,
      icon: <Smile className="w-3.5 h-3.5 shrink-0" />,
    },
    {
      id: 'gloo',
      label: isAr ? 'جدران الحماية' : 'SHIELDS',
      count: GLOO_WALL_SKINS.length,
      icon: <Shield className="w-3.5 h-3.5 shrink-0" />,
    },
    {
      id: 'characters',
      label: isAr ? 'الشخصيات' : 'HEROES',
      count: CHARACTERS.length,
      icon: <Users className="w-3.5 h-3.5 shrink-0" />,
    },
  ];

  const activeCategoryMeta = categories.find((c) => c.id === category)!;

  const vaultStatus =
    isVaultCategory && selectedVaultItem ? getVaultOwnership(selectedVaultItem) : null;

  const isSelectedEquipped =
    category === 'weapons'
      ? isWeaponOwned && equippedWeaponSlot === selectedWeaponSlot
      : category === 'outfits'
        ? activeCustom.outfitId === selectedOutfit.id
        : category === 'hair'
          ? activeCustom.hairStyleId === selectedHair.id
          : category === 'gloo'
            ? equippedGloo === selectedGloo.id
            : isVaultCategory && vaultStatus
              ? vaultStatus.equipped
              : profile.selectedCharacterId === selectedChar.id;

  const needsPurchase =
    (category === 'weapons' && !isWeaponOwned) ||
    (isVaultCategory && Boolean(vaultStatus && !vaultStatus.owned));

  const purchasePriceCoins =
    category === 'weapons'
      ? selectedWeaponMeta?.priceCoins ?? 0
      : isVaultCategory && selectedVaultItem
        ? selectedVaultItem.priceCoins
        : 0;

  const purchasePriceGems =
    category === 'weapons'
      ? selectedWeaponMeta?.priceGems ?? 0
      : isVaultCategory && selectedVaultItem
        ? selectedVaultItem.priceGems
        : 0;

  const handleActionSelected = () => {
    if (category === 'weapons') {
      if (!isWeaponOwned) {
        onPurchaseWeapon?.(selectedWeaponSlot);
        return;
      }
      onEquipWeapon(selectedWeaponSlot);
    } else if (category === 'outfits') {
      onEquipOutfit(selectedOutfit.id, selectedOutfit.tintHex);
    } else if (category === 'hair') {
      onEquipHairstyle(selectedHair.id, selectedHair.colorHex, selectedHair.visorHex);
    } else if (category === 'gloo') {
      onEquipGlooSkin(selectedGloo.id);
    } else if (isVaultCategory && selectedVaultItem) {
      if (vaultStatus && !vaultStatus.owned) {
        onPurchaseVaultItem?.(selectedVaultItem.id);
      } else {
        onEquipVaultItem?.(selectedVaultItem.category, selectedVaultItem.id);
      }
    } else {
      onSelectCharacter(selectedChar.id);
    }
  };

  const showcaseTitle =
    category === 'weapons'
      ? isAr ? selectedWeapon.nameAr : selectedWeapon.nameEn
      : category === 'outfits'
        ? isAr ? selectedOutfit.nameAr : selectedOutfit.nameEn
        : category === 'hair'
          ? isAr ? selectedHair.nameAr : selectedHair.nameEn
          : category === 'gloo'
            ? isAr ? selectedGloo.nameAr : selectedGloo.nameEn
            : isVaultCategory && selectedVaultItem
              ? isAr ? selectedVaultItem.nameAr : selectedVaultItem.nameEn
              : isAr ? selectedChar.nameAr : selectedChar.nameEn;

  const showcaseSubtitle =
    category === 'weapons'
      ? `${isAr ? (CATEGORY_LABEL_AR[selectedWeapon.category] ?? selectedWeapon.category) : selectedWeapon.category.toUpperCase()} · ${selectedWeapon.scopeLabel}${selectedWeaponMeta?.rarity ? ` · ${isAr ? RARITY_LABEL_AR[selectedWeaponMeta.rarity] : selectedWeaponMeta.rarity.toUpperCase()}` : ''}`
      : category === 'outfits'
        ? isAr ? (CATEGORY_LABEL_AR[selectedOutfit.category] ?? selectedOutfit.category) : selectedOutfit.category.toUpperCase()
        : category === 'hair'
          ? isAr ? 'قبعات وخوذات ونظارات 3D' : '3D HEADGEAR & EYEWEAR'
          : category === 'gloo'
            ? isAr ? 'درع تكتيكي منحني (190 HP)' : 'CURVED SHIELD (190 HP)'
            : isVaultCategory && selectedVaultItem
              ? `${isAr ? RARITY_LABEL_AR[selectedVaultItem.rarity] : selectedVaultItem.rarity.toUpperCase()} · ${isAr ? selectedVaultItem.descAr : selectedVaultItem.descEn}`
              : `${isAr ? selectedChar.roleAr : selectedChar.roleEn} · 100 HP`;

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col bg-[#070916] text-white select-none overflow-hidden"
      dir={isAr ? 'rtl' : 'ltr'}
    >
      {/* Top Bar */}
      <header className="h-9 sm:h-10 px-3 sm:px-5 bg-[#0b1024] border-b border-[#3b82f6]/35 flex items-center justify-between gap-2.5 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <div className="w-6 h-6 sm:w-7 sm:h-7 border border-[#fbbf24] bg-[#121938] overflow-hidden relative shrink-0 rounded-sm">
              <OperatorGlyph characterId={profile.avatarCharacterId} />
              <span className="absolute bottom-0 right-0 bg-[#070916] px-0.5 text-[7px] font-mono font-black text-[#fbbf24] leading-none">
                {levelInfo.level}
              </span>
            </div>
            <span className="text-xs font-extrabold text-white truncate max-w-[100px] sm:max-w-[140px]">
              {profile.playerName}
            </span>
          </div>

          <div className="flex items-center gap-2.5 text-[11px] font-mono font-bold tabular-nums">
            <span className="flex items-center gap-1 text-[#fbbf24]">
              <Coins className="w-3 h-3" />
              {profile.coins}G
            </span>
            <span className="flex items-center gap-1 text-[#60a5fa]">
              <Diamond className="w-3 h-3 fill-[#3b82f6]/85" />
              {profile.gems}
            </span>
            <span className="hidden lg:flex items-center gap-1 text-[9px] font-sans text-[#93c5fd]">
              <Info className="w-3 h-3 text-[#fbbf24]" />
              {isAr ? '+180G فوز · +35G إقصاء' : '+180G Win · +35G Elim'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <div className="flex items-center gap-1.5">
            <span className="w-1.5 h-3.5 bg-[#fbbf24]" />
            <h1 className="text-xs sm:text-sm font-black tracking-widest uppercase text-white">
              {isAr ? 'المتجر والمخزن' : 'STORE & VAULT'}
            </h1>
          </div>
          <button
            type="button"
            onClick={() => {
              playUiTone('close', sfxEnabled);
              onClose();
            }}
            className="w-10 h-10 flex items-center justify-center rounded text-white/85 hover:text-[#fbbf24] hover:bg-white/10 cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Main 3-Zone Landscape Body */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Zone 1: Vertical Category Rail (Weapons Armory sub-tabs OR Store Categories) */}
        <aside className="w-[126px] sm:w-[154px] bg-[#0a0b12] border-e border-white/15 flex flex-col justify-between py-1.5 shrink-0 overflow-y-auto">
          <div className="flex flex-col">
            {category === 'weapons'
              ? (
                  [
                    { id: 'ar' as WeaponFilter, labelAr: 'بنادق', labelEn: 'RIFLES' },
                    { id: 'smg' as WeaponFilter, labelAr: 'رشاش', labelEn: 'SMG' },
                    { id: 'lmg' as WeaponFilter, labelAr: 'رشاش خفيف', labelEn: 'LMG' },
                    { id: 'shotgun' as WeaponFilter, labelAr: 'شوتجن', labelEn: 'SHOTGUN' },
                    { id: 'sniper' as WeaponFilter, labelAr: 'قناصة', labelEn: 'SNIPER' },
                    { id: 'pistol' as WeaponFilter, labelAr: 'مسدسات', labelEn: 'PISTOL' },
                    { id: 'all' as WeaponFilter, labelAr: 'الكل', labelEn: 'ALL' },
                  ] as const
                ).map((wf) => {
                  const active = weaponFilter === wf.id;
                  return (
                    <button
                      key={wf.id}
                      type="button"
                      onClick={() => {
                        playUiTone('select', sfxEnabled);
                        setWeaponFilter(wf.id);
                        const first =
                          wf.id === 'all'
                            ? WEAPON_CATALOG[0]
                            : WEAPON_CATALOG.find((w) => w.category === wf.id);
                        if (first) setSelectedWeaponId(first.id);
                      }}
                      className={`h-9 sm:h-10 px-3 flex items-center justify-between text-[11px] sm:text-xs font-black transition-colors cursor-pointer shrink-0 ${
                        active
                          ? 'bg-gradient-to-r from-[#f59e0b] to-[#fbbf24] text-[#050506]'
                          : 'text-[#e2e8f0] hover:bg-white/10'
                      }`}
                    >
                      <span className="truncate">{isAr ? wf.labelAr : wf.labelEn}</span>
                    </button>
                  );
                })
              : null}

            {/* Store Main Category Switcher */}
            <div className={category === 'weapons' ? 'mt-2 pt-2 border-t border-white/15 flex flex-col' : 'flex flex-col'}>
              {categories.map((item) => {
                const active = category === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`store-cat-${item.id}`}
                    onClick={() => {
                      playUiTone('select', sfxEnabled);
                      setCategory(item.id);
                      if (item.id === 'backpacks') {
                        setSelectedVaultId(BACKPACK_CATALOG[0].id);
                        setHeroCamPreset('back');
                      } else if (item.id === 'melee') {
                        setSelectedVaultId(MELEE_CATALOG[0].id);
                        setHeroCamPreset('back');
                      } else if (item.id === 'surfboards') {
                        setSelectedVaultId(SURFBOARD_CATALOG[0].id);
                        setHeroCamPreset('front');
                      } else if (item.id === 'emotes') {
                        setSelectedVaultId(EMOTE_CATALOG[0].id);
                        setHeroCamPreset('front');
                        setStoreEmoteSignal((prev) => ({
                          id: EMOTE_CATALOG[0].id as EmoteId,
                          seq: (prev?.seq ?? 0) + 1,
                        }));
                      } else if (item.id === 'hair') {
                        setHeroCamPreset('closeup');
                      } else {
                        setHeroCamPreset('front');
                      }
                    }}
                    className={`h-8 sm:h-9 px-2 sm:px-3 flex items-center justify-between gap-1 text-[10px] sm:text-[11px] font-black tracking-wide transition-colors cursor-pointer shrink-0 ${
                      active && category !== 'weapons'
                        ? 'bg-[#fbbf24] text-[#070916]'
                        : active
                          ? 'bg-[#fbbf24]/20 text-[#fbbf24] border-s-2 border-[#fbbf24]'
                          : 'text-[#cbd5e1] hover:bg-[#121938] hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      {item.icon}
                      <span className="truncate">{item.label}</span>
                    </span>
                    <span
                      className={`font-mono text-[9px] tabular-nums ${
                        active && category !== 'weapons' ? 'text-[#070916]/80' : 'text-[#60a5fa]'
                      }`}
                    >
                      {item.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </aside>

        {/* Zone 2: Weapon Vertical List (Armory Screenshot 164540) OR 3-Col Grid for other categories */}
        {category !== 'daily_deals' && (
        <section
          className={`${
            category === 'weapons'
              ? 'w-[138px] sm:w-[162px] bg-[#0b0a10]/95'
              : 'w-[38%] sm:w-[37%] min-w-[215px] max-w-[420px] bg-[#090d1e]'
          } border-e border-white/15 flex flex-col min-h-0 shrink-0`}
        >
          {category !== 'weapons' && (
            <div className="h-8 px-2 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
              <div className="text-[10px] font-black text-[#93c5fd] tracking-wide">
                {activeCategoryMeta.label} · {activeCategoryMeta.count}
              </div>
            </div>
          )}

          <div
            className={`flex-1 min-h-0 overflow-y-auto p-1.5 content-start ${
              category === 'weapons' ? 'flex flex-col gap-1.5' : 'grid grid-cols-3 gap-1.5'
            }`}
          >
            {category === 'weapons' &&
              filteredWeapons.map((w) => {
                const slot = WEAPON_ID_TO_SLOT[w.id];
                const meta = SELECTABLE_WEAPON_MAP[slot];
                const isSelected = w.id === selectedWeapon.id;
                const isEq = equippedWeaponSlot === slot;
                const isOwned =
                  !meta?.priceCoins && !meta?.priceGems ? true : ownedWeapons.includes(slot);
                const rarity = meta?.rarity ?? 'common';
                const rarityHex = RARITY_COLOR[rarity];
                const isLuxury = rarity !== 'common';
                return (
                  <button
                    key={w.id}
                    type="button"
                    data-testid={`store-weapon-${w.id}`}
                    onClick={() => {
                      playUiTone('select', sfxEnabled);
                      setSelectedWeaponId(w.id);
                    }}
                    className={`relative h-[76px] sm:h-[84px] p-1 flex flex-col justify-between cursor-pointer transition-colors overflow-hidden shrink-0 ${
                      isSelected
                        ? 'bg-gradient-to-b from-[#2f2718] to-[#171310] border-2 border-[#fbbf24]'
                        : isLuxury
                          ? 'bg-gradient-to-b from-[#1e1730] to-[#110e1b] border border-white/25 hover:border-[#fbbf24]/75'
                          : 'bg-[#17151f] border border-white/15 hover:border-white/45'
                    }`}
                  >
                    <div className="w-full flex items-center justify-between gap-1 text-[9px] font-black text-white leading-none z-10">
                      <span className="truncate">{isAr ? w.nameAr : w.nameEn.split(' ')[0]}</span>
                      {!isOwned ? (
                        <Lock className="w-2.5 h-2.5 text-[#fbbf24] shrink-0" />
                      ) : isEq ? (
                        <Check className="w-2.5 h-2.5 text-[#fbbf24] stroke-[3] shrink-0" />
                      ) : null}
                    </div>
                    <div className="w-full flex-1 min-h-0 flex items-center justify-center">
                      <WeaponThumb3D weaponId={w.id} className="w-full h-full object-contain" />
                    </div>
                    <div className="w-full flex items-center justify-between gap-1 text-[7.5px] font-mono font-black leading-none z-10">
                      <span style={{ color: rarityHex }}>
                        {isLuxury ? (isAr ? RARITY_LABEL_AR[rarity] : rarity.toUpperCase()) : w.category.toUpperCase()}
                      </span>
                      {!isOwned && ((meta?.priceCoins ?? 0) > 0 || (meta?.priceGems ?? 0) > 0) ? (
                        <span className="text-[#fbbf24] truncate">
                          {(meta?.priceCoins ?? 0) > 0 ? `${meta?.priceCoins ?? 0}G` : ''}
                          {(meta?.priceGems ?? 0) > 0
                            ? `${(meta?.priceCoins ?? 0) > 0 ? '+' : ''}${meta?.priceGems ?? 0}💎`
                            : ''}
                        </span>
                      ) : null}
                    </div>
                    {isLuxury && (
                      <div className="absolute inset-x-0 bottom-0 h-[2px]" style={{ backgroundColor: rarityHex }} />
                    )}
                  </button>
                );
              })}

            {category === 'outfits' &&
              OUTFIT_CATALOG.map((item) => {
                const isSelected = item.id === selectedOutfit.id;
                const isEq = activeCustom.outfitId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedOutfitId(item.id)}
                    className={`relative aspect-square p-1 flex flex-col items-center justify-between cursor-pointer rounded ${
                      isSelected
                        ? 'bg-[#1b2450] border-2 border-[#fbbf24]'
                        : 'bg-[#121938] border border-white/15 hover:border-[#60a5fa]'
                    }`}
                  >
                    <div className="w-full flex-1 flex items-center justify-center bg-[#090d1e] border border-white/10 relative rounded-sm">
                      <OutfitArtwork tintHex={item.tintHex} className="w-9 h-9" />
                      {isEq && (
                        <span className="absolute top-0.5 end-0.5 w-3.5 h-3.5 bg-[#fbbf24] text-[#070916] flex items-center justify-center">
                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                        </span>
                      )}
                    </div>
                    <span className="mt-0.5 text-[8px] font-bold text-white truncate w-full text-center">
                      {isAr ? item.nameAr : item.nameEn}
                    </span>
                  </button>
                );
              })}

            {category === 'hair' &&
              HAIRSTYLE_CATALOG.map((hs) => {
                const isSelected = hs.id === selectedHair.id;
                const isEq = activeCustom.hairStyleId === hs.id;
                return (
                  <button
                    key={hs.id}
                    type="button"
                    onClick={() => setSelectedHairId(hs.id)}
                    className={`relative aspect-square p-1 flex flex-col items-center justify-between cursor-pointer rounded ${
                      isSelected
                        ? 'bg-[#1b2450] border-2 border-[#fbbf24]'
                        : 'bg-[#121938] border border-white/15 hover:border-[#60a5fa]'
                    }`}
                  >
                    <div className="w-full flex-1 flex items-center justify-center bg-[#090d1e] rounded-sm">
                      <HeadgearArtwork
                        kind={hs.headgearKind}
                        colorHex={hs.colorHex}
                        visorHex={hs.visorHex}
                        className="w-9 h-9"
                      />
                    </div>
                    {isEq && (
                      <Check className="absolute top-1 end-1 w-3 h-3 text-[#fbbf24] stroke-[3]" />
                    )}
                    <span className="text-[8px] font-bold text-white truncate w-full text-center">
                      {isAr ? hs.nameAr : hs.nameEn}
                    </span>
                  </button>
                );
              })}

            {isVaultCategory &&
              activeVaultCatalog.map((item) => {
                const isSelected = selectedVaultItem?.id === item.id;
                const status = getVaultOwnership(item);
                const rarityHex = RARITY_COLOR[item.rarity];
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`store-vault-${item.id}`}
                    onClick={() => {
                      setSelectedVaultId(item.id);
                      if (item.category === 'emotes') {
                        setStoreEmoteSignal((prev) => ({
                          id: item.id as EmoteId,
                          seq: (prev?.seq ?? 0) + 1,
                        }));
                      }
                    }}
                    className={`relative aspect-square p-1 flex flex-col items-center justify-between cursor-pointer rounded ${
                      isSelected
                        ? 'bg-[#1b2450] border-2 border-[#fbbf24]'
                        : 'bg-[#121938] border border-white/15 hover:border-[#60a5fa]'
                    }`}
                  >
                    <div className="w-full flex items-center justify-between text-[7px] font-black">
                      <span style={{ color: rarityHex }}>{isAr ? RARITY_LABEL_AR[item.rarity] : item.rarity.toUpperCase()}</span>
                      {!status.owned ? (
                        <Lock className="w-2.5 h-2.5 text-[#fbbf24]" />
                      ) : status.equipped ? (
                        <Check className="w-2.5 h-2.5 text-[#fbbf24] stroke-[3]" />
                      ) : null}
                    </div>
                    <VaultItemArtwork id={item.id} accentHex={item.accentHex} className="w-9 h-9" />
                    <span className="text-[8px] font-bold text-white truncate w-full text-center">
                      {isAr ? item.nameAr : item.nameEn}
                    </span>
                    <div
                      className="absolute inset-x-0 bottom-0 h-[2px]"
                      style={{ backgroundColor: rarityHex }}
                    />
                  </button>
                );
              })}

            {category === 'gloo' &&
              GLOO_WALL_SKINS.map((skin) => {
                const isSelected = skin.id === selectedGloo.id;
                const isEq = equippedGloo === skin.id;
                return (
                  <button
                    key={skin.id}
                    type="button"
                    onClick={() => setSelectedGlooId(skin.id)}
                    className={`relative aspect-square p-1 flex flex-col items-center justify-between cursor-pointer rounded ${
                      isSelected
                        ? 'bg-[#1b2450] border-2 border-[#fbbf24]'
                        : 'bg-[#121938] border border-white/15 hover:border-[#60a5fa]'
                    }`}
                  >
                    <div
                      className="w-full flex-1 flex items-center justify-center border rounded-sm"
                      style={{ backgroundColor: skin.primaryHex, borderColor: skin.trimHex }}
                    >
                      <Shield className="w-5 h-5" style={{ color: skin.trimHex }} />
                    </div>
                    {isEq && (
                      <Check className="absolute top-1 end-1 w-3 h-3 text-[#fbbf24] stroke-[3]" />
                    )}
                    <span className="mt-0.5 text-[8px] font-bold text-white truncate w-full text-center">
                      {isAr ? skin.nameAr : skin.nameEn}
                    </span>
                  </button>
                );
              })}

            {category === 'characters' &&
              CHARACTERS.map((ch) => {
                const isSelected = ch.id === selectedChar.id;
                const isEq = profile.selectedCharacterId === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => setSelectedCharId(ch.id)}
                    className={`relative aspect-square p-1 flex flex-col items-center justify-between cursor-pointer rounded ${
                      isSelected
                        ? 'bg-[#1b2450] border-2 border-[#fbbf24]'
                        : 'bg-[#121938] border border-white/15 hover:border-[#60a5fa]'
                    }`}
                  >
                    <div className="w-full flex-1 overflow-hidden border border-white/10 rounded-sm">
                      <OperatorGlyph characterId={ch.id} />
                    </div>
                    {isEq && (
                      <span className="absolute top-1 end-1 w-3.5 h-3.5 bg-[#fbbf24] text-[#070916] flex items-center justify-center">
                        <Check className="w-2.5 h-2.5 stroke-[3]" />
                      </span>
                    )}
                    <span className="mt-0.5 text-[8px] font-bold text-white truncate w-full text-center">
                      {isAr ? ch.nameAr : ch.nameEn}
                    </span>
                  </button>
                );
              })}
          </div>
        </section>
        )}

        {/* Zone 3: Dramatic Studio Spotlight Showcase Stage */}
        <section
          className="flex-1 min-w-0 relative flex flex-col justify-between overflow-hidden"
          style={{
            background:
              category === 'weapons'
                ? 'radial-gradient(ellipse at 50% 42%, #3d2c59 0%, #1b152c 52%, #0a0912 100%)'
                : 'radial-gradient(ellipse at 50% 42%, #1d2654 0%, #0d132e 55%, #070916 100%)',
          }}
        >
          <div className="flex-1 min-h-0 relative">
            {category === 'daily_deals' && (
              <div className="absolute inset-0 overflow-y-auto p-3 flex flex-col gap-2.5" dir={isAr ? 'rtl' : 'ltr'}>
                <div className="flex items-center justify-between text-xs font-black">
                  <span className="text-[#fbbf24]">
                    {isAr ? `عروض يومية متجددة (${dailyRotation.dayKey})` : `24h Rotating Deals (${dailyRotation.dayKey})`}
                  </span>
                  <span className="font-mono text-[#38bdf8]">
                    {isAr ? `نقاط المكافآت: ${profile.rewardPoints ?? 0}` : `Reward Pts: ${profile.rewardPoints ?? 0}`}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  {dailyRotation.deals.map((deal) => (
                    <div
                      key={deal.id}
                      className="rounded-lg bg-[#0d1329]/95 border p-2.5 flex flex-col justify-between gap-2"
                      style={{ borderColor: RARITY_COLOR[deal.rarity] }}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-black text-white">
                            {isAr ? deal.titleAr : deal.titleEn}
                          </span>
                          <span
                            className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-black/50 shrink-0"
                            style={{ color: RARITY_COLOR[deal.rarity] }}
                          >
                            {isAr ? RARITY_LABEL_AR[deal.rarity] : deal.rarity}
                          </span>
                        </div>
                        <p className="text-[10px] text-[#cbd5e1] mt-1">
                          {isAr ? deal.descAr : deal.descEn}
                        </p>
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-white/10">
                        <div className="flex items-center gap-2 text-[11px] font-mono font-black" dir="ltr">
                          {deal.priceCoins > 0 && (
                            <span className="text-[#fbbf24] flex items-center gap-0.5">
                              <Coins className="w-3 h-3" />
                              {deal.priceCoins}
                            </span>
                          )}
                          {deal.pricePoints > 0 && (
                            <span className="text-[#38bdf8] flex items-center gap-0.5">
                              <Sparkles className="w-3 h-3" />
                              {deal.pricePoints} pt
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          data-testid={`buy-deal-${deal.id}`}
                          onClick={() => onPurchaseDailyDeal?.(deal)}
                          className="h-7 px-3 rounded bg-[#fbbf24] hover:brightness-110 text-[#070916] text-[10px] font-black cursor-pointer"
                        >
                          {isAr ? 'شراء الآن' : 'Buy Now'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {category === 'weapons' && (
              <>
                <WeaponPreview3D
                  modelUrl={selectedWeapon.modelUrl}
                  weaponId={selectedWeaponSlot}
                  accentHex={RARITY_COLOR[selectedWeaponMeta?.rarity ?? 'common']}
                />
                <div className="absolute top-2.5 start-3 pointer-events-none">
                  <div className="text-base sm:text-xl font-black text-white tracking-wide flex items-center gap-1.5 drop-shadow">
                    <span
                      className="w-2 h-2 rounded-full inline-block"
                      style={{ backgroundColor: RARITY_COLOR[selectedWeaponMeta?.rarity ?? 'common'] }}
                    />
                    <span>{isAr ? selectedWeapon.nameAr : selectedWeapon.nameEn}</span>
                    {selectedWeaponMeta?.rarity && selectedWeaponMeta.rarity !== 'common' && (
                      <span
                        className="px-1.5 py-0.5 rounded text-[9px] font-black uppercase bg-black/75 border"
                        style={{
                          color: RARITY_COLOR[selectedWeaponMeta.rarity],
                          borderColor: RARITY_COLOR[selectedWeaponMeta.rarity],
                        }}
                      >
                        {isAr ? RARITY_LABEL_AR[selectedWeaponMeta.rarity] : selectedWeaponMeta.rarity}
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 h-[1.5px] w-28 bg-white/55" />
                </div>
                <div className="absolute top-2.5 end-3 flex items-center gap-1 text-[9px] font-bold text-white/75 pointer-events-none">
                  <RotateCw className="w-3 h-3 text-[#fbbf24]" />
                  <span>{isAr ? 'اسحب للتدوير 360°' : 'Drag 360°'}</span>
                </div>
              </>
            )}

            {category === 'gloo' && (
              <WeaponPreview3D glooSkin={selectedGloo} accentHex={selectedGloo.trimHex} />
            )}

            {category === 'surfboards' && selectedVaultItem && (
              <div className="w-full h-full flex items-center justify-center p-3">
                <div
                  className="w-28 h-28 sm:w-36 sm:h-36 rounded-2xl border-2 bg-[#0b1024]/90 flex flex-col items-center justify-center gap-1.5 shadow-2xl"
                  style={{ borderColor: RARITY_COLOR[selectedVaultItem.rarity] }}
                >
                  <VaultItemArtwork id={selectedVaultItem.id} accentHex={selectedVaultItem.accentHex} className="w-20 h-20 sm:w-24 sm:h-24" />
                  <span
                    className="text-[10px] font-black px-2 py-0.5 rounded bg-[#070916]"
                    style={{ color: RARITY_COLOR[selectedVaultItem.rarity] }}
                  >
                    {isAr ? RARITY_LABEL_AR[selectedVaultItem.rarity] : selectedVaultItem.rarity.toUpperCase()}
                  </span>
                </div>
              </div>
            )}

            {(category === 'outfits' ||
              category === 'hair' ||
              category === 'backpacks' ||
              category === 'melee' ||
              category === 'emotes' ||
              category === 'characters') && (() => {
              const previewChar =
                category === 'characters'
                  ? selectedChar
                  : CHARACTERS.find((c) => c.id === profile.selectedCharacterId) ?? CHARACTERS[0];
              const previewCustom: CharacterCustomization = {
                ...(category === 'characters'
                  ? profile.customizations[selectedChar.id]
                  : activeCustom),
                ...(category === 'outfits'
                  ? { outfitId: selectedOutfit.id, outfitTintHex: selectedOutfit.tintHex }
                  : {}),
                ...(category === 'hair'
                  ? {
                      hairStyleId: selectedHair.id,
                      hairColorHex: selectedHair.colorHex,
                      visorHex: selectedHair.visorHex,
                    }
                  : {}),
                ...(category === 'backpacks' && selectedVaultItem
                  ? { backpackId: selectedVaultItem.id as BackpackId }
                  : {}),
                ...(category === 'melee' && selectedVaultItem
                  ? { meleeId: selectedVaultItem.id as MeleeId }
                  : {}),
              };

              return (
                <div className="w-full h-full relative">
                  <CharacterStage3D
                    character={previewChar}
                    customization={previewCustom}
                    graphicsTier={graphicsTier}
                    shadowsEnabled={shadowsEnabled}
                    cameraPreset={heroCamPreset}
                    zoom={heroCamPreset === 'closeup' ? 1.12 : 1.02}
                    emoteSignal={category === 'emotes' ? storeEmoteSignal : null}
                    isAr={isAr}
                  />
                  <div className="absolute top-2 inset-x-2 z-10 flex items-center justify-between gap-2 pointer-events-auto">
                    <div className="flex items-center gap-1">
                      {(['front', 'back', 'closeup'] as CameraPreset[]).map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => setHeroCamPreset(p)}
                          className={`h-5 px-1.5 rounded text-[9px] font-extrabold cursor-pointer ${
                            heroCamPreset === p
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
                    <div className="flex items-center gap-1 text-[9px] font-bold text-[#93c5fd] pointer-events-none">
                      <RotateCw className="w-3 h-3 text-[#fbbf24]" />
                      <span>{isAr ? 'اسحب للتدوير 360°' : 'Drag 360°'}</span>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Bottom Title Strip + Real Stats + Buy/Equip CTA */}
          {category !== 'daily_deals' && (
          <div className="px-3 sm:px-4 pb-2.5 pt-2 bg-[#070916]/92 border-t border-[#3b82f6]/25 shrink-0 space-y-1.5">
            <div className="flex items-end justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[9px] font-bold text-[#60a5fa] tracking-wider truncate">
                  {showcaseSubtitle}
                </div>
                <h2 className="text-xs sm:text-base font-black text-white truncate leading-tight">
                  {showcaseTitle}
                </h2>
              </div>

              <button
                type="button"
                data-testid="store-action-cta"
                onClick={handleActionSelected}
                disabled={isSelectedEquipped}
                className={`h-8 px-4 text-[11px] font-black tracking-wider uppercase flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors rounded-lg ${
                  isSelectedEquipped
                    ? 'bg-[#121938] border border-[#fbbf24]/55 text-[#fbbf24] cursor-default'
                    : needsPurchase
                      ? 'rg-btn-blue'
                      : 'rg-btn-gold'
                }`}
              >
                {isSelectedEquipped ? (
                  <>
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                    <span>{isAr ? 'مُجهّز' : 'EQUIPPED'}</span>
                  </>
                ) : needsPurchase ? (
                  <>
                    <Lock className="w-3 h-3" />
                    <span>
                      {isAr ? 'شراء' : 'BUY'}{' '}
                      {purchasePriceCoins > 0 ? `${purchasePriceCoins}G` : ''}
                      {purchasePriceGems > 0 ? ` + ${purchasePriceGems}💎` : ''}
                    </span>
                  </>
                ) : (
                  <span>{isAr ? 'تجهيز' : 'EQUIP'}</span>
                )}
              </button>
            </div>

            {category === 'weapons' && (() => {
              const statBars: { labelAr: string; labelEn: string; pct: number }[] = [
                { labelAr: 'ضرر', labelEn: 'Damage', pct: Math.min(100, Math.round((selectedWeapon.damage / 110) * 100)) },
                { labelAr: 'معدل إطلاق النار', labelEn: 'Fire Rate', pct: Math.min(100, Math.round(((1 / Math.max(0.05, selectedWeapon.fireRateSec)) / 14) * 100)) },
                { labelAr: 'المدى', labelEn: 'Range', pct: Math.min(100, Math.round((selectedWeapon.optimalRangeM / 95) * 100)) },
                { labelAr: 'الدقة', labelEn: 'Accuracy', pct: Math.min(100, Math.round((selectedWeapon.headshotDamage / Math.max(1, selectedWeapon.damage)) * 38)) },
                { labelAr: 'سرعة الحركة', labelEn: 'Movement', pct: selectedWeapon.category === 'pistol' || selectedWeapon.category === 'smg' ? 78 : selectedWeapon.category === 'sniper' || selectedWeapon.category === 'lmg' ? 46 : 62 },
                { labelAr: 'مخزن الذخيرة', labelEn: 'Magazine', pct: Math.min(100, Math.round((selectedWeapon.magSize / 100) * 100)) },
                { labelAr: 'سرعة إعادة التحميل', labelEn: 'Reload Speed', pct: Math.min(100, Math.max(25, Math.round((2.6 / Math.max(1, selectedWeapon.reloadSec)) * 55))) },
                { labelAr: 'اختراق الدروع', labelEn: 'Armor Pen.', pct: selectedWeapon.category === 'sniper' ? 80 : selectedWeapon.category === 'ar' ? 44 : 28 },
              ];
              return (
                <div className="space-y-2 pt-1 border-t border-white/15">
                  {/* 2-Column White Horizontal Stat Bars matching Screenshot 164540 */}
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                    {statBars.map((sb) => (
                      <div key={sb.labelEn} className="flex flex-col gap-[2px]">
                        <span className="text-[9px] font-bold text-white/85 leading-none">
                          {isAr ? sb.labelAr : sb.labelEn}
                        </span>
                        <div className="h-[3.5px] w-full bg-white/18 overflow-hidden">
                          <div className="h-full bg-white" style={{ width: `${sb.pct}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                  {/* Bottom Horizontal Weapon Variant Carousel matching Screenshot 164540 */}
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 pt-1">
                    {filteredWeapons.map((sw) => {
                      const active = sw.id === selectedWeapon.id;
                      const swMeta = SELECTABLE_WEAPON_MAP[WEAPON_ID_TO_SLOT[sw.id]];
                      const swRarity = swMeta?.rarity ?? 'common';
                      return (
                        <button
                          key={`car-${sw.id}`}
                          type="button"
                          onClick={() => {
                            playUiTone('select', sfxEnabled);
                            setSelectedWeaponId(sw.id);
                          }}
                          className={`relative w-[92px] h-[44px] shrink-0 overflow-hidden cursor-pointer ${
                            active
                              ? 'border-2 border-[#fbbf24] bg-[#2f2718]'
                              : 'border border-white/25 bg-[#12111a]/90 hover:border-white/55'
                          }`}
                        >
                          <WeaponThumb3D weaponId={sw.id} className="w-full h-full object-contain" />
                          {swRarity !== 'common' && (
                            <span
                              className="absolute inset-x-0 bottom-0 h-[2px]"
                              style={{ backgroundColor: RARITY_COLOR[swRarity] }}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })()}
          </div>
          )}
        </section>
      </div>
    </div>
  );
}
