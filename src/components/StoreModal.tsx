import { useMemo, useState } from 'react';
import {
  Check,
  Coins,
  Crosshair,
  Diamond,
  RotateCw,
  Shield,
  Shirt,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import {
  CHARACTERS,
  HAIRSTYLE_CATALOG,
  OUTFIT_CATALOG,
} from '../data/characters';
import { calculateLevelFromXp } from '../data/progression';
import {
  GlooWallSkinId,
  Language,
  PlayerProfile,
  WeaponSlotId,
} from '../types/lobby';
import { WeaponGlyph } from '../ui/WeaponGlyph';
import {
  GLOO_WALL_SKINS,
  WEAPON_CATALOG,
  WeaponCategory,
  WeaponDef,
} from '../weapons/weaponCatalog';
import { OperatorGlyph } from './OperatorGlyph';
import { WeaponPreview3D } from './WeaponPreview3D';

interface StoreModalProps {
  profile: PlayerProfile;
  lang: Language;
  onSelectCharacter: (id: PlayerProfile['selectedCharacterId']) => void;
  onEquipWeapon: (weaponId: WeaponSlotId) => void;
  onEquipOutfit: (outfitId: string, tintHex: string) => void;
  onEquipHairstyle: (hairId: string, colorHex: string, visorHex: string) => void;
  onEquipGlooSkin: (skinId: GlooWallSkinId) => void;
  onClose: () => void;
}

type StoreCategory = 'weapons' | 'outfits' | 'hair' | 'gloo' | 'characters';
type WeaponFilter = 'all' | WeaponCategory;

const WEAPON_ID_TO_SLOT: Record<WeaponDef['id'], WeaponSlotId> = {
  assault_rifle: 'ak',
  ar_heavy: 'ar_heavy',
  m4a1: 'm4a1',
  scarl: 'scarl',
  tactical_smg: 'smg',
  mp5a5: 'mp5a5',
  shotgun: 'shotgun',
  sniper: 'sniper',
  awm: 'awm',
  m24: 'm24',
  pistol: 'pistol',
  m1911: 'm1911',
};

/**
 * Landscape Store / Vault armory screen modeled strictly on the attached Vault reference:
 * Top player & currency bar, vertical category rail with Gold active bar,
 * filterable 3-column item grid, and right live interactive 3D showcase stage.
 */
export function StoreModal({
  profile,
  lang,
  onSelectCharacter,
  onEquipWeapon,
  onEquipOutfit,
  onEquipHairstyle,
  onEquipGlooSkin,
  onClose,
}: StoreModalProps) {
  const isAr = lang === 'ar';
  const levelInfo = calculateLevelFromXp(profile.totalXp);
  const activeCustom = profile.customizations[profile.selectedCharacterId];
  const equippedWeaponSlot: WeaponSlotId = activeCustom.equipRifle
    ? activeCustom.weaponId ?? 'ar_heavy'
    : 'none';
  const equippedGloo: GlooWallSkinId = activeCustom.glooSkinId ?? 'gloo_obsidian';

  const [category, setCategory] = useState<StoreCategory>('weapons');
  const [weaponFilter, setWeaponFilter] = useState<WeaponFilter>('all');

  const [selectedWeaponId, setSelectedWeaponId] = useState<WeaponDef['id']>('ar_heavy');
  const [selectedOutfitId, setSelectedOutfitId] = useState<string>(
    activeCustom.outfitId || OUTFIT_CATALOG[0].id,
  );
  const [selectedHairId, setSelectedHairId] = useState<string>(
    activeCustom.hairStyleId || HAIRSTYLE_CATALOG[0].id,
  );
  const [selectedGlooId, setSelectedGlooId] = useState<GlooWallSkinId>(equippedGloo);
  const [selectedCharId, setSelectedCharId] = useState(profile.selectedCharacterId);

  const filteredWeapons = useMemo(
    () =>
      weaponFilter === 'all'
        ? WEAPON_CATALOG
        : WEAPON_CATALOG.filter((w) => w.category === weaponFilter),
    [weaponFilter],
  );

  const selectedWeapon =
    WEAPON_CATALOG.find((w) => w.id === selectedWeaponId) ?? WEAPON_CATALOG[0];
  const selectedOutfit =
    OUTFIT_CATALOG.find((o) => o.id === selectedOutfitId) ?? OUTFIT_CATALOG[0];
  const selectedHair =
    HAIRSTYLE_CATALOG.find((h) => h.id === selectedHairId) ?? HAIRSTYLE_CATALOG[0];
  const selectedGloo =
    GLOO_WALL_SKINS.find((g) => g.id === selectedGlooId) ?? GLOO_WALL_SKINS[0];
  const selectedChar =
    CHARACTERS.find((c) => c.id === selectedCharId) ?? CHARACTERS[0];

  const categories: { id: StoreCategory; label: string; count: number; icon: React.ReactNode }[] = [
    {
      id: 'weapons',
      label: isAr ? 'الأسلحة' : 'WEAPONS',
      count: WEAPON_CATALOG.length,
      icon: <Crosshair className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'outfits',
      label: isAr ? 'الملابس' : 'FASHION',
      count: OUTFIT_CATALOG.length,
      icon: <Shirt className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'hair',
      label: isAr ? 'الشعر' : 'HAIR',
      count: HAIRSTYLE_CATALOG.length,
      icon: <Sparkles className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'gloo',
      label: isAr ? 'جدار Gloo' : 'GLOO WALL',
      count: GLOO_WALL_SKINS.length,
      icon: <Shield className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'characters',
      label: isAr ? 'الشخصيات' : 'HEROES',
      count: CHARACTERS.length,
      icon: <Users className="w-4 h-4 shrink-0" />,
    },
  ];

  const activeCategoryMeta = categories.find((c) => c.id === category)!;

  // Resolve right showcase action & metadata
  const isSelectedEquipped =
    category === 'weapons'
      ? equippedWeaponSlot === WEAPON_ID_TO_SLOT[selectedWeapon.id]
      : category === 'outfits'
        ? activeCustom.outfitId === selectedOutfit.id
        : category === 'hair'
          ? activeCustom.hairStyleId === selectedHair.id
          : category === 'gloo'
            ? equippedGloo === selectedGloo.id
            : profile.selectedCharacterId === selectedChar.id;

  const handleEquipSelected = () => {
    if (category === 'weapons') {
      onEquipWeapon(WEAPON_ID_TO_SLOT[selectedWeapon.id]);
    } else if (category === 'outfits') {
      onEquipOutfit(selectedOutfit.id, selectedOutfit.tintHex);
    } else if (category === 'hair') {
      onEquipHairstyle(selectedHair.id, selectedHair.colorHex, selectedHair.visorHex);
    } else if (category === 'gloo') {
      onEquipGlooSkin(selectedGloo.id);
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
            : isAr ? selectedChar.nameAr : selectedChar.nameEn;

  const showcaseSubtitle =
    category === 'weapons'
      ? selectedWeapon.category.toUpperCase()
      : category === 'outfits'
        ? selectedOutfit.category.toUpperCase()
        : category === 'hair'
          ? isAr ? 'مظهر الشعر' : 'HAIR STYLE'
          : category === 'gloo'
            ? isAr ? 'درع تكتيكي منحني' : 'CURVED SHIELD'
            : isAr ? selectedChar.roleAr : selectedChar.roleEn;

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col bg-[#050506] text-white select-none overflow-hidden"
      dir={isAr ? 'rtl' : 'ltr'}
    >
      {/* Top Bar matching Vault reference */}
      <header className="h-10 sm:h-11 px-3 sm:px-5 bg-[#09090d] border-b border-white/15 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 border border-[#f2cf66] bg-[#101014] overflow-hidden relative shrink-0">
              <OperatorGlyph characterId={profile.avatarCharacterId} />
              <span className="absolute bottom-0 right-0 bg-[#050506] px-0.5 text-[8px] font-mono font-black text-[#f2cf66] leading-none">
                {levelInfo.level}
              </span>
            </div>
            <span className="text-xs font-extrabold text-white truncate max-w-[110px] sm:max-w-[150px]">
              {profile.playerName}
            </span>
          </div>

          <div className="hidden sm:flex items-center gap-3 text-xs font-mono font-bold tabular-nums">
            <span className="flex items-center gap-1 text-[#f2cf66]">
              <Coins className="w-3.5 h-3.5" />
              {profile.coins}
            </span>
            <span className="flex items-center gap-1 text-white">
              <Diamond className="w-3.5 h-3.5 fill-white/85" />
              {profile.gems}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-4 bg-[#f2cf66]" />
            <h1 className="text-sm sm:text-base font-black tracking-widest uppercase text-white">
              {isAr ? 'المتجر والمخزن' : 'STORE & VAULT'}
            </h1>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center text-white/85 hover:text-[#f2cf66] cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Main 3-Zone Landscape Body: Category Rail | Filter + 3-Col Grid | 3D Stage */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Zone 1: Vertical Category Rail */}
        <aside className="w-[116px] sm:w-[152px] bg-[#0a0a0d] border-e border-white/15 flex flex-col py-2 shrink-0 overflow-y-auto">
          {categories.map((item) => {
            const active = category === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setCategory(item.id)}
                className={`h-10 px-2.5 sm:px-3.5 flex items-center justify-between gap-1.5 text-[11px] sm:text-xs font-black tracking-wide transition-colors cursor-pointer shrink-0 ${
                  active
                    ? 'bg-[#f2cf66] text-[#050506]'
                    : 'text-white/85 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </span>
                <span
                  className={`font-mono text-[10px] tabular-nums ${
                    active ? 'text-[#050506]/80' : 'text-[#9e9ea6]'
                  }`}
                >
                  {item.count}
                </span>
              </button>
            );
          })}
        </aside>

        {/* Zone 2: Filter Dropdown + 3-Column Item Grid */}
        <section className="w-[40%] sm:w-[37%] min-w-[230px] max-w-[440px] bg-[#0d0d12] border-e border-white/15 flex flex-col min-h-0 shrink-0">
          {/* Sub-filter Header */}
          <div className="h-9 px-2.5 border-b border-white/12 flex items-center justify-between gap-2 shrink-0">
            {category === 'weapons' ? (
              <select
                value={weaponFilter}
                onChange={(e) => setWeaponFilter(e.target.value as WeaponFilter)}
                className="flex-1 h-7 bg-[#15151c] border border-white/20 px-2 text-[11px] font-bold text-white cursor-pointer"
                aria-label="Filter weapons"
              >
                <option value="all">{isAr ? 'الكل (12 سلاح)' : 'ALL WEAPONS (12)'}</option>
                <option value="ar">{isAr ? 'بنادق هجومية (AR)' : 'ASSAULT RIFLES (AR)'}</option>
                <option value="smg">{isAr ? 'رشاشات خفيفة (SMG)' : 'SMG'}</option>
                <option value="shotgun">{isAr ? 'شوتغن (SG)' : 'SHOTGUN (SG)'}</option>
                <option value="sniper">{isAr ? 'قناصات (SNIPER)' : 'SNIPER'}</option>
                <option value="pistol">{isAr ? 'مسدسات (PISTOL)' : 'PISTOL'}</option>
              </select>
            ) : (
              <div className="text-[11px] font-black text-white/80 tracking-wide">
                {activeCategoryMeta.label} · {activeCategoryMeta.count}
              </div>
            )}
          </div>

          {/* 3-Column Square Item Grid */}
          <div className="flex-1 min-h-0 overflow-y-auto p-2 grid grid-cols-3 gap-1.5 content-start">
            {category === 'weapons' &&
              filteredWeapons.map((w) => {
                const isSelected = w.id === selectedWeapon.id;
                const isEq = equippedWeaponSlot === WEAPON_ID_TO_SLOT[w.id];
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => setSelectedWeaponId(w.id)}
                    className={`relative aspect-square p-1.5 flex flex-col items-center justify-between cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-[#211d11] border-2 border-[#f2cf66]'
                        : 'bg-[#14141a] border border-white/15 hover:border-white/45'
                    }`}
                  >
                    <div className="w-full flex items-center justify-between text-[9px] font-mono font-bold text-[#9e9ea6]">
                      <span className="uppercase">{w.category}</span>
                      {isEq && (
                        <Check className="w-3 h-3 text-[#f2cf66] stroke-[3]" />
                      )}
                    </div>
                    <WeaponGlyph
                      weaponId={w.id}
                      className={`w-full h-8 ${isSelected ? 'text-[#f2cf66]' : 'text-white'}`}
                    />
                    <span className="text-[9px] font-extrabold text-white truncate w-full text-center leading-tight">
                      {w.nameEn.split(' ')[0]}
                    </span>
                    <div
                      className={`absolute inset-x-0 bottom-0 h-[2px] ${
                        isSelected ? 'bg-[#f2cf66]' : 'bg-white/25'
                      }`}
                    />
                  </button>
                );
              })}

            {category === 'outfits' &&
              OUTFIT_CATALOG.map((item) => {
                const isSelected = item.id === selectedOutfit.id;
                const isEq = activeCustom.outfitId === item.id;
                const isLight =
                  item.tintHex.toLowerCase() === '#ffffff' ||
                  item.tintHex.toLowerCase() === '#f4f4f5' ||
                  item.tintHex.toLowerCase() === '#d4af37';
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedOutfitId(item.id)}
                    className={`relative aspect-square p-1.5 flex flex-col items-center justify-between cursor-pointer ${
                      isSelected
                        ? 'bg-[#211d11] border-2 border-[#f2cf66]'
                        : 'bg-[#14141a] border border-white/15 hover:border-white/45'
                    }`}
                  >
                    <div
                      className="w-full flex-1 flex items-center justify-center border border-white/15 relative"
                      style={{ backgroundColor: item.tintHex }}
                    >
                      <Shirt className="w-6 h-6" style={{ color: isLight ? '#050506' : '#ffffff' }} />
                      {isEq && (
                        <span className="absolute top-0.5 end-0.5 w-4 h-4 bg-[#f2cf66] text-[#050506] flex items-center justify-center">
                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                        </span>
                      )}
                    </div>
                    <span className="mt-1 text-[9px] font-bold text-white truncate w-full text-center">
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
                    className={`relative aspect-square p-1.5 flex flex-col items-center justify-between cursor-pointer ${
                      isSelected
                        ? 'bg-[#211d11] border-2 border-[#f2cf66]'
                        : 'bg-[#14141a] border border-white/15 hover:border-white/45'
                    }`}
                  >
                    <div
                      className="w-10 h-10 mt-1 rounded-full border-2 border-[#d4af37] flex items-center justify-center"
                      style={{ backgroundColor: hs.colorHex }}
                    />
                    {isEq && (
                      <Check className="absolute top-1 end-1 w-3.5 h-3.5 text-[#f2cf66] stroke-[3]" />
                    )}
                    <span className="text-[9px] font-bold text-white truncate w-full text-center">
                      {isAr ? hs.nameAr : hs.nameEn}
                    </span>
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
                    className={`relative aspect-square p-1.5 flex flex-col items-center justify-between cursor-pointer ${
                      isSelected
                        ? 'bg-[#211d11] border-2 border-[#f2cf66]'
                        : 'bg-[#14141a] border border-white/15 hover:border-white/45'
                    }`}
                  >
                    <div
                      className="w-full flex-1 flex items-center justify-center border"
                      style={{ backgroundColor: skin.primaryHex, borderColor: skin.trimHex }}
                    >
                      <Shield className="w-6 h-6" style={{ color: skin.trimHex }} />
                    </div>
                    {isEq && (
                      <Check className="absolute top-1 end-1 w-3.5 h-3.5 text-[#f2cf66] stroke-[3]" />
                    )}
                    <span className="mt-1 text-[9px] font-bold text-white truncate w-full text-center">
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
                    className={`relative aspect-square p-1 flex flex-col items-center justify-between cursor-pointer ${
                      isSelected
                        ? 'bg-[#211d11] border-2 border-[#f2cf66]'
                        : 'bg-[#14141a] border border-white/15 hover:border-white/45'
                    }`}
                  >
                    <div className="w-full flex-1 overflow-hidden border border-white/10">
                      <OperatorGlyph characterId={ch.id} />
                    </div>
                    {isEq && (
                      <span className="absolute top-1 end-1 w-4 h-4 bg-[#f2cf66] text-[#050506] flex items-center justify-center">
                        <Check className="w-2.5 h-2.5 stroke-[3]" />
                      </span>
                    )}
                    <span className="mt-0.5 text-[9px] font-bold text-white truncate w-full text-center">
                      {isAr ? ch.nameAr : ch.nameEn}
                    </span>
                  </button>
                );
              })}
          </div>
        </section>

        {/* Zone 3: Dramatic 3D Spotlight Showcase Stage */}
        <section
          className="flex-1 min-w-0 relative flex flex-col justify-between overflow-hidden"
          style={{
            background:
              'radial-gradient(ellipse at 50% 42%, #242118 0%, #101015 55%, #050506 100%)',
          }}
        >
          {/* Live 3D / Visual Center Stage */}
          <div className="flex-1 min-h-0 relative">
            {category === 'weapons' && (
              <>
                <WeaponPreview3D modelUrl={selectedWeapon.modelUrl} accentHex="#f2cf66" />
                <div className="absolute top-2.5 end-2.5 flex items-center gap-1 text-[10px] font-bold text-[#9e9ea6] pointer-events-none">
                  <RotateCw className="w-3 h-3 text-[#f2cf66]" />
                  <span>{isAr ? 'اسحب للتدوير 360°' : 'Drag to rotate 360°'}</span>
                </div>
              </>
            )}

            {category === 'gloo' && (
              <WeaponPreview3D glooSkin={selectedGloo} accentHex={selectedGloo.trimHex} />
            )}

            {category === 'outfits' && (
              <div className="w-full h-full flex items-center justify-center p-4">
                <div
                  className="w-28 h-28 sm:w-36 sm:h-36 border-2 border-[#f2cf66] flex items-center justify-center shadow-2xl"
                  style={{ backgroundColor: selectedOutfit.tintHex }}
                >
                  <Shirt
                    className="w-16 h-16"
                    style={{
                      color:
                        selectedOutfit.tintHex.toLowerCase() === '#ffffff' ||
                        selectedOutfit.tintHex.toLowerCase() === '#f4f4f5' ||
                        selectedOutfit.tintHex.toLowerCase() === '#d4af37'
                          ? '#050506'
                          : '#ffffff',
                    }}
                  />
                </div>
              </div>
            )}

            {category === 'hair' && (
              <div className="w-full h-full flex items-center justify-center p-4">
                <div
                  className="w-28 h-28 sm:w-36 sm:h-36 rounded-full border-4 border-[#f2cf66] flex items-center justify-center shadow-2xl"
                  style={{ backgroundColor: selectedHair.colorHex }}
                >
                  <Sparkles className="w-10 h-10 text-[#050506]/60" />
                </div>
              </div>
            )}

            {category === 'characters' && (
              <div className="w-full h-full flex items-center justify-center p-4">
                <div className="w-32 h-32 sm:w-44 sm:h-44 border-2 border-[#f2cf66] bg-[#0a0a0d] overflow-hidden shadow-2xl">
                  <OperatorGlyph characterId={selectedChar.id} />
                </div>
              </div>
            )}
          </div>

          {/* Bottom Title Strip + Real Weapon Stats + Equip CTA */}
          <div className="px-3 sm:px-5 pb-3 pt-2 bg-[#07070a]/90 border-t border-white/15 shrink-0 space-y-2">
            <div className="flex items-end justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] font-bold text-[#f2cf66] tracking-wider uppercase">
                  {showcaseSubtitle}
                </div>
                <h2 className="text-sm sm:text-lg font-black text-white truncate leading-tight">
                  {showcaseTitle}
                </h2>
              </div>

              <button
                type="button"
                onClick={handleEquipSelected}
                disabled={isSelectedEquipped}
                className={`h-9 px-5 text-xs font-black tracking-wider uppercase flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors ${
                  isSelectedEquipped
                    ? 'bg-[#1c1c22] border border-[#f2cf66]/60 text-[#f2cf66] cursor-default'
                    : 'bg-[#f2cf66] hover:bg-[#ffe07a] text-[#050506]'
                }`}
              >
                {isSelectedEquipped ? (
                  <>
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                    <span>{isAr ? 'مُجهّز' : 'EQUIPPED'}</span>
                  </>
                ) : (
                  <span>{isAr ? 'تجهيز الآن' : 'EQUIP'}</span>
                )}
              </button>
            </div>

            {/* Real Weapon Performance Stats Strip */}
            {category === 'weapons' && (
              <div className="grid grid-cols-4 gap-2 text-[10px] font-mono tabular-nums pt-1 border-t border-white/10">
                <div>
                  <div className="text-[#9e9ea6]">{isAr ? 'الضرر' : 'DMG'}</div>
                  <div className="text-white font-bold">{selectedWeapon.damage}</div>
                </div>
                <div>
                  <div className="text-[#9e9ea6]">{isAr ? 'الرأس' : 'HEAD'}</div>
                  <div className="text-[#f2cf66] font-bold">{selectedWeapon.headshotDamage}</div>
                </div>
                <div>
                  <div className="text-[#9e9ea6]">{isAr ? 'المخزن' : 'MAG'}</div>
                  <div className="text-white font-bold">{selectedWeapon.magSize}</div>
                </div>
                <div>
                  <div className="text-[#9e9ea6]">{isAr ? 'المدى' : 'RNG'}</div>
                  <div className="text-white font-bold">{selectedWeapon.range}m</div>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
