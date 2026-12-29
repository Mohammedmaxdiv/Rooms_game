import { useState } from 'react';
import {
  Backpack,
  Camera,
  Check,
  Crosshair,
  Lock,
  RotateCcw,
  Shield,
  Shirt,
  Sparkles,
  User,
  Users,
  ZoomIn,
} from 'lucide-react';
import { PageHeader } from '../lobby/PageHeader';
import {
  BACKPACK_CATALOG,
  CHARACTERS,
  CHARACTER_MAP,
  EMOTE_CATALOG,
  HAIRSTYLE_CATALOG,
  MELEE_CATALOG,
  OUTFIT_CATALOG,
  PANTS_SWATCHES,
  SELECTABLE_WEAPONS,
  SURFBOARD_CATALOG,
} from '../../data/characters/characters';
import { CameraPreset } from '../lobby/LobbyScene';
import {
  CharacterCustomization,
  CharacterId,
  EmoteId,
  GlooWallSkinId,
  Language,
  PlayerProfile,
  VaultCategory,
  VaultItemDef,
  WeaponSlotId,
} from '../../shared/types/lobby';
import { HeadgearArtwork } from '../shop/VaultArtwork';
import { GLOO_WALL_SKINS } from '../weapons/weaponCatalog';
import { OperatorGlyph } from './OperatorGlyph';
import { runCharacterSaveOptimization } from './characterOptimizer';
import { playUiTone } from '../audio/uiAudio';

interface CustomizeCharacterModalProps {
  profile: PlayerProfile;
  lang: Language;
  cameraPreset: CameraPreset;
  zoom: number;
  onChangeCameraPreset: (preset: CameraPreset) => void;
  onChangeZoom: (z: number) => void;
  onSelectCharacter: (id: CharacterId) => void;
  onClose: () => void;
  onChangeName: (name: string) => void;
  onChangeAvatar: (id: CharacterId) => void;
  onUpdateCustomization: (id: CharacterId, patch: Partial<CharacterCustomization>) => void;
  onEquipVaultItem?: (category: VaultCategory, itemId: string) => void;
  onPurchaseVaultItem?: (itemId: string) => { ok: boolean; error?: string };
  onPurchaseWeapon?: (weaponId: WeaponSlotId) => { ok: boolean; error?: string };
  onPurchaseGlooSkin?: (skinId: GlooWallSkinId) => { ok: boolean; error?: string };
  onPlayEmote?: (id: EmoteId) => void;
  onResetCustomization: (id: CharacterId) => void;
  sfxEnabled?: boolean;
}

type CustTab = 'characters' | 'outfits' | 'weapons' | 'hair' | 'vault' | 'gloo' | 'identity';

const VISOR_SWATCHES = ['#fbbf24', '#3b82f6', '#8b5cf6', '#ffffff', '#94a3b8', '#121938'];

export function CustomizeCharacterModal({
  profile,
  lang,
  cameraPreset,
  zoom,
  onChangeCameraPreset,
  onChangeZoom,
  onSelectCharacter,
  onClose,
  onChangeName,
  onChangeAvatar,
  onUpdateCustomization,
  onEquipVaultItem,
  onPurchaseVaultItem,
  onPurchaseWeapon,
  onPurchaseGlooSkin,
  onPlayEmote,
  onResetCustomization,
  sfxEnabled = true,
}: CustomizeCharacterModalProps) {
  const isAr = lang === 'ar';
  const [tab, setTab] = useState<CustTab>('outfits');
  const [draftName, setDraftName] = useState(profile.playerName);
  const [savedNotice, setSavedNotice] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const charId = profile.selectedCharacterId;
  const charDef = CHARACTER_MAP[charId];
  const custom = profile.customizations[charId];
  const activeGloo: GlooWallSkinId = custom.glooSkinId ?? 'gloo_obsidian';
  const activeWeapon: WeaponSlotId = custom.equipRifle ? (custom.weaponId ?? 'ak') : 'none';
  const activePantsHex = (custom.pantsHex ?? '#ffffff').toLowerCase();

  const handleSaveName = () => {
    if (!draftName.trim()) return;
    playUiTone('confirm', sfxEnabled);
    onChangeName(draftName);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1600);
  };

  const handleSaveAndClose = async () => {
    if (isSaving) return;
    playUiTone('confirm', sfxEnabled);
    setIsSaving(true);
    try {
      await runCharacterSaveOptimization(charId, custom);
    } finally {
      setIsSaving(false);
      onClose();
    }
  };

  const presets: { id: CameraPreset; label: string }[] = [
    { id: 'front', label: isAr ? 'أمام' : 'Front' },
    { id: 'back', label: isAr ? 'خلف' : 'Back' },
    { id: 'side', label: isAr ? 'جانب' : 'Side' },
    { id: 'closeup', label: isAr ? 'قريب' : 'Close' },
  ];

  const tabs: { id: CustTab; label: string; icon: React.ReactNode }[] = [
    { id: 'characters', label: isAr ? 'الشخصيات' : 'Heroes', icon: <Users className="w-3 h-3" /> },
    { id: 'outfits', label: isAr ? 'الملابس' : 'Outfits', icon: <Shirt className="w-3 h-3" /> },
    { id: 'weapons', label: isAr ? 'الأسلحة' : 'Weapons', icon: <Crosshair className="w-3 h-3" /> },
    { id: 'hair', label: isAr ? 'القبعات والنظارات' : 'Headgear', icon: <Sparkles className="w-3 h-3" /> },
    { id: 'vault', label: isAr ? 'التجهيزات' : 'Gear', icon: <Backpack className="w-3 h-3" /> },
    { id: 'gloo', label: isAr ? 'جدران الحماية' : 'Shields', icon: <Shield className="w-3 h-3" /> },
    { id: 'identity', label: isAr ? 'الهوية' : 'ID', icon: <User className="w-3 h-3" /> },
  ];

  const renderVaultSection = (title: string, items: VaultItemDef[]) => (
    <div key={title} className="space-y-1">
      <div className="text-[10px] font-bold text-[#93c5fd]">{title}</div>
      <div className="grid grid-cols-2 gap-1.5">
        {items.map((item) => {
          const owned =
            item.isStarter ||
            (item.category === 'backpacks'
              ? (profile.ownedBackpacks ?? []).includes(item.id as PlayerProfile['equippedBackpackId'] & string)
              : item.category === 'melee'
                ? (profile.ownedMelee ?? []).includes(item.id as PlayerProfile['equippedMeleeId'] & string)
                : item.category === 'surfboards'
                  ? (profile.ownedSurfboards ?? []).includes(item.id as PlayerProfile['equippedSurfboardId'] & string)
                  : (profile.ownedEmotes ?? []).includes(item.id as PlayerProfile['equippedEmoteId'] & string));
          const equipped =
            item.category === 'backpacks'
              ? profile.equippedBackpackId === item.id
              : item.category === 'melee'
                ? profile.equippedMeleeId === item.id
                : item.category === 'surfboards'
                  ? profile.equippedSurfboardId === item.id
                  : profile.equippedEmoteId === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.category === 'emotes') onPlayEmote?.(item.id as EmoteId);
                if (!owned) onPurchaseVaultItem?.(item.id);
                else onEquipVaultItem?.(item.category, item.id);
              }}
              className={`rounded-lg border p-1.5 text-start flex items-center justify-between gap-1.5 cursor-pointer transition ${
                equipped
                  ? 'bg-[#1b2450] border-[#fbbf24]'
                  : 'bg-[#070916] border-white/15 hover:border-[#3b82f6]'
              }`}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: item.accentHex }}
                />
                <span className="text-[10px] font-bold text-white truncate">
                  {isAr ? item.nameAr : item.nameEn}
                </span>
              </div>
              {!owned ? (
                <Lock className="w-3 h-3 text-[#fbbf24] shrink-0" />
              ) : equipped ? (
                <Check className="w-3 h-3 text-[#fbbf24] shrink-0" />
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col pointer-events-none"
      dir={isAr ? 'rtl' : 'ltr'}
    >
      {/* Top header */}
      <div className="pointer-events-auto">
        <PageHeader
          lang={lang}
          title={isAr ? 'تخصيص الشخصية' : 'Customize Character'}
          subtitle={`${isAr ? charDef.nameAr : charDef.nameEn} · ${isAr ? charDef.roleAr : charDef.roleEn}`}
          onBack={onClose}
          rightSlot={
            <button
              type="button"
              onClick={() => onResetCustomization(charId)}
              className="rg-btn-dark h-8 px-2.5 rounded-lg text-[10px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3 text-[#fbbf24]" />
              <span>{isAr ? 'إعادة ضبط' : 'Reset'}</span>
            </button>
          }
        />
      </div>

      {/* Strictly Horizontal Split: Open 3D Stage on LEFT + Studio Panel on RIGHT */}
      <div className="flex-1 flex flex-row min-h-0" dir="ltr">
        {/* Open 3D Character Viewport on Left */}
        <div className="flex-1 min-w-[200px] pointer-events-none" />

        {/* Full-height Docked Studio Drawer strictly on Right Side */}
        <aside
          data-testid="customize-right-drawer"
          className="w-[52%] sm:w-[320px] md:w-[355px] h-full bg-[#0b1024]/96 border-l border-[#3b82f6]/40 flex flex-col pointer-events-auto overflow-hidden shrink-0"
          dir={isAr ? 'rtl' : 'ltr'}
        >
          {/* Compact Camera Controls */}
          <div className="px-2 py-1 border-b border-[#3b82f6]/25 bg-[#070916] flex items-center gap-1 shrink-0">
            <Camera className="w-3 h-3 text-[#fbbf24] shrink-0" />
            <div className="flex items-center gap-1 flex-1 min-w-0">
              {presets.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    playUiTone('select', sfxEnabled);
                    onChangeCameraPreset(p.id);
                  }}
                  className={`flex-1 h-6 rounded text-[9px] font-extrabold cursor-pointer transition whitespace-nowrap px-1 ${
                    cameraPreset === p.id
                      ? 'bg-[#fbbf24] text-[#070916]'
                      : 'bg-[#121938] text-white border border-white/10 hover:border-[#3b82f6]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1 w-16 shrink-0">
              <ZoomIn className="w-3 h-3 text-[#94a3b8] shrink-0" />
              <input
                type="range"
                min={0.65}
                max={1.6}
                step={0.05}
                value={zoom}
                onChange={(e) => onChangeZoom(Number(e.target.value))}
                className="w-full accent-[#fbbf24] cursor-pointer"
              />
            </div>
          </div>

          {/* Category Tabs */}
          <div className="flex items-center gap-1 p-1.5 border-b border-[#3b82f6]/25 bg-[#0b1024] overflow-x-auto shrink-0">
            {tabs.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  playUiTone('select', sfxEnabled);
                  setTab(item.id);
                }}
                className={`h-7 px-2 rounded-md flex items-center justify-center gap-1 text-[10px] font-extrabold transition cursor-pointer whitespace-nowrap shrink-0 ${
                  tab === item.id
                    ? 'bg-[#fbbf24] text-[#070916]'
                    : 'bg-[#121938] text-[#cbd5e1] border border-white/10 hover:border-[#3b82f6]'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </div>

          {/* Scrollable Content Body */}
          <div className="flex-1 overflow-y-auto p-2.5 space-y-2 min-h-0">
            {tab === 'characters' && (
              <div className="grid grid-cols-2 gap-1.5">
                {CHARACTERS.map((ch) => {
                  const active = ch.id === charId;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => onSelectCharacter(ch.id)}
                      className={`rounded-lg border p-1.5 text-start flex items-center gap-2 cursor-pointer transition ${
                        active
                          ? 'bg-[#1b2450] border-[#fbbf24] rg-gold-glow'
                          : 'bg-[#070916] border-white/15 hover:border-[#3b82f6]'
                      }`}
                    >
                      <div className="w-9 h-9 rounded overflow-hidden border border-[#3b82f6]/50 shrink-0">
                        <OperatorGlyph characterId={ch.id} />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[11px] font-extrabold text-white truncate">
                          {isAr ? ch.nameAr : ch.nameEn}
                        </div>
                        <div className="text-[9px] text-[#94a3b8] truncate">
                          {isAr ? ch.roleAr : ch.roleEn}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {tab === 'outfits' && (
              <>
                <div>
                  <div className="text-[11px] font-bold text-white mb-1.5">
                    {isAr ? 'السترة / القميص التكتيكي' : 'Top / Tactical Outfit'}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {OUTFIT_CATALOG.map((item) => {
                      const isEquipped = custom.outfitId === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() =>
                            onUpdateCustomization(charId, {
                              outfitId: item.id,
                              outfitTintHex: item.tintHex,
                            })
                          }
                          className={`text-start rounded-lg border p-1.5 flex items-center gap-2 transition cursor-pointer ${
                            isEquipped
                              ? 'bg-[#1b2450] border-[#fbbf24]'
                              : 'bg-[#070916] border-white/15 hover:border-[#3b82f6]'
                          }`}
                        >
                          <span
                            className="w-7 h-7 rounded border border-[#3b82f6]/60 shrink-0 flex items-center justify-center"
                            style={{ backgroundColor: item.tintHex }}
                          >
                            {isEquipped && (
                              <Check
                                className="w-3.5 h-3.5 stroke-[3]"
                                style={{
                                  color:
                                    item.tintHex.toLowerCase() === '#f4f4f5' ||
                                    item.tintHex.toLowerCase() === '#ffffff' ||
                                    item.tintHex.toLowerCase() === '#d4af37'
                                      ? '#050506'
                                      : '#ffffff',
                                }}
                              />
                            )}
                          </span>
                          <div className="min-w-0">
                            <div className="text-[10px] font-bold text-white truncate">
                              {isAr ? item.nameAr : item.nameEn}
                            </div>
                            <div className="text-[9px] text-[#fbbf24]">
                              {isEquipped ? (isAr ? 'مُجهّز' : 'Active') : isAr ? 'ارتداء' : 'Equip'}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-bold text-white mb-1.5">
                    {isAr ? 'لون البنطال' : 'Pants Color'}
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {PANTS_SWATCHES.map((sw) => {
                      const active = activePantsHex === sw.hex.toLowerCase();
                      return (
                        <button
                          key={sw.id}
                          type="button"
                          onClick={() => onUpdateCustomization(charId, { pantsHex: sw.hex })}
                          className={`h-7 rounded-md border px-1.5 flex items-center gap-1 text-[9px] font-bold cursor-pointer ${
                            active
                              ? 'bg-[#1b2450] border-[#fbbf24] text-[#fbbf24]'
                              : 'bg-[#070916] border-white/15 text-white hover:border-[#3b82f6]'
                          }`}
                        >
                          <span
                            className="w-3 h-3 rounded-full border border-white/40 shrink-0"
                            style={{ backgroundColor: sw.hex }}
                          />
                          <span className="truncate">{isAr ? sw.nameAr : sw.nameEn}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            {tab === 'weapons' && (
              <div className="grid grid-cols-2 gap-1.5">
                {SELECTABLE_WEAPONS.map((w) => {
                  const active = activeWeapon === w.id;
                  const owned =
                    w.id === 'none' || (!w.priceCoins && !w.priceGems)
                      ? true
                      : (profile.ownedWeapons ?? []).includes(w.id);
                  const rarity = w.rarity ?? 'common';
                  const rarityHex =
                    rarity === 'legendary'
                      ? '#f59e0b'
                      : rarity === 'epic'
                        ? '#a855f7'
                        : rarity === 'rare'
                          ? '#3b82f6'
                          : '#94a3b8';
                  const isLuxury = rarity !== 'common';
                  const coinsCost = w.priceCoins ?? 0;
                  const gemsCost = w.priceGems ?? 0;
                  const priceLabel =
                    coinsCost > 0 && gemsCost > 0
                      ? `${coinsCost}G+${gemsCost}💎`
                      : gemsCost > 0
                        ? `${gemsCost}💎`
                        : `${coinsCost}G`;
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => {
                        if (!owned) {
                          onPurchaseWeapon?.(w.id);
                        } else {
                          playUiTone('equip', sfxEnabled);
                          onUpdateCustomization(charId, {
                            weaponId: w.id,
                            equipRifle: w.id !== 'none',
                          });
                        }
                      }}
                      className={`relative overflow-hidden rounded-lg border p-2 text-start flex items-center justify-between gap-1.5 cursor-pointer transition ${
                        active
                          ? 'bg-[#1b2450] border-[#fbbf24]'
                          : !owned
                            ? 'bg-[#090c1b] border-white/15 opacity-95 hover:border-[#fbbf24]/70'
                            : isLuxury
                              ? 'bg-[#141129] border-white/25 hover:border-[#fbbf24]'
                              : 'bg-[#070916] border-white/15 hover:border-[#3b82f6]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-[10px] font-extrabold text-white truncate">
                          {isAr ? w.nameAr : w.nameEn}
                        </div>
                        <div
                          className="text-[8px] uppercase font-mono truncate"
                          style={{ color: isLuxury ? rarityHex : '#60a5fa' }}
                        >
                          {!owned
                            ? `${priceLabel}`
                            : `${w.category}${isLuxury ? ` · ${rarity}` : ''}`}
                        </div>
                      </div>
                      {!owned ? (
                        <Lock className="w-3 h-3 text-[#fbbf24] shrink-0" />
                      ) : active ? (
                        <Check className="w-3.5 h-3.5 text-[#fbbf24] shrink-0" />
                      ) : null}
                      {isLuxury && (
                        <span
                          className="absolute inset-x-0 bottom-0 h-[2px]"
                          style={{ backgroundColor: rarityHex }}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {tab === 'hair' && (
              <>
                <div className="grid grid-cols-2 gap-1.5">
                  {HAIRSTYLE_CATALOG.map((hs) => {
                    const isEquipped = custom.hairStyleId === hs.id;
                    return (
                      <button
                        key={hs.id}
                        type="button"
                        onClick={() =>
                          onUpdateCustomization(charId, {
                            hairStyleId: hs.id,
                            hairColorHex: hs.colorHex,
                            visorHex: hs.visorHex,
                          })
                        }
                        className={`flex items-center gap-1.5 rounded-lg border p-1.5 transition cursor-pointer ${
                          isEquipped
                            ? 'bg-[#1b2450] border-[#fbbf24]'
                            : 'bg-[#070916] border-white/15 hover:border-[#3b82f6]'
                        }`}
                      >
                        <HeadgearArtwork
                          kind={hs.headgearKind}
                          colorHex={hs.colorHex}
                          visorHex={hs.visorHex}
                          className="w-7 h-7 shrink-0"
                        />
                        <div className="text-start min-w-0">
                          <div className="text-[10px] font-bold text-white truncate">
                            {isAr ? hs.nameAr : hs.nameEn}
                          </div>
                          <div className="text-[9px] text-[#fbbf24]">
                            {isEquipped ? (isAr ? 'مُفعّل' : 'Active') : isAr ? 'اختيار' : 'Select'}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div>
                  <div className="text-[11px] font-bold text-white mb-1.5">
                    {isAr ? 'لون العدسة / التفاصيل' : 'Visor / Accent Tint'}
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    {VISOR_SWATCHES.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => onUpdateCustomization(charId, { visorHex: hex })}
                        className={`w-7 h-7 rounded-full transition cursor-pointer ${
                          custom.visorHex.toLowerCase() === hex.toLowerCase()
                            ? 'ring-2 ring-[#fbbf24] scale-110'
                            : 'ring-1 ring-white/30'
                        }`}
                        style={{ backgroundColor: hex }}
                        aria-label={hex}
                      />
                    ))}
                  </div>
                </div>
              </>
            )}

            {tab === 'vault' && (
              <div className="space-y-2.5">
                {renderVaultSection(isAr ? 'الحقائب التكتيكية' : 'Backpacks', BACKPACK_CATALOG)}
                {renderVaultSection(isAr ? 'الأسلحة القريبة' : 'Melee Weapons', MELEE_CATALOG)}
                {renderVaultSection(isAr ? 'ألواح الهبوط' : 'Surfboards', SURFBOARD_CATALOG)}
                {renderVaultSection(isAr ? 'حركات الانتصار' : 'Emotes', EMOTE_CATALOG)}
              </div>
            )}

            {tab === 'gloo' && (
              <div className="space-y-1.5">
                {GLOO_WALL_SKINS.map((skin) => {
                  const ownedList = profile.ownedGlooSkins ?? ['gloo_obsidian', 'gloo_ivory'];
                  const owned = ownedList.includes(skin.id) || ((skin.priceCoins ?? 0) === 0 && (skin.priceGems ?? 0) === 0);
                  const selected = activeGloo === skin.id;
                  const priceCoins = skin.priceCoins ?? 0;
                  const priceGems = skin.priceGems ?? 0;
                  return (
                    <button
                      key={skin.id}
                      type="button"
                      onClick={() => {
                        if (owned) {
                          playUiTone('select', sfxEnabled);
                          onUpdateCustomization(charId, { glooSkinId: skin.id });
                        } else if (onPurchaseGlooSkin) {
                          const res = onPurchaseGlooSkin(skin.id);
                          playUiTone(res.ok ? 'buy' : 'error', sfxEnabled);
                          if (res.ok) {
                            onUpdateCustomization(charId, { glooSkinId: skin.id });
                          }
                        }
                      }}
                      className={`w-full rounded-lg border p-2 flex items-center justify-between gap-2.5 cursor-pointer transition ${
                        selected
                          ? 'bg-[#1b2450] border-[#fbbf24]'
                          : owned
                            ? 'bg-[#070916] border-white/15 hover:border-[#3b82f6]'
                            : 'bg-[#100e22] border-[#a855f7]/45 hover:border-[#fbbf24]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-8 h-8 rounded-md border-2 shrink-0"
                          style={{
                            backgroundColor: skin.primaryHex,
                            borderColor: skin.trimHex,
                          }}
                        />
                        <div className="text-start min-w-0">
                          <div className="text-[11px] font-extrabold text-white truncate">
                            {isAr ? skin.nameAr : skin.nameEn}
                          </div>
                          <div className="text-[9px] text-[#94a3b8] font-mono">
                            {skin.hpBonus ? `+${skin.hpBonus} HP • ` : ''}
                            {owned
                              ? isAr ? 'مملوك' : 'Owned'
                              : `${priceCoins > 0 ? `${priceCoins}G ` : ''}${priceGems > 0 ? `${priceGems}💎` : ''}`}
                          </div>
                        </div>
                      </div>
                      {selected ? (
                        <Check className="w-3.5 h-3.5 text-[#fbbf24] shrink-0" />
                      ) : !owned ? (
                        <span className="px-1.5 py-0.5 rounded bg-[#fbbf24] text-[#070916] text-[9px] font-black shrink-0">
                          {isAr ? 'شراء' : 'BUY'}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            )}

            {tab === 'identity' && (
              <>
                <div>
                  <label className="block text-[11px] font-bold text-white mb-1">
                    {isAr ? 'اسم اللاعب' : 'Player Name'}
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={draftName}
                      maxLength={18}
                      onChange={(e) => setDraftName(e.target.value)}
                      placeholder={isAr ? 'أدخل اسمك' : 'Enter name'}
                      className="flex-1 h-8 rounded-lg bg-[#070916] border border-[#3b82f6]/50 px-2.5 text-xs text-white placeholder:text-[#94a3b8] focus:outline-none focus:border-[#fbbf24]"
                    />
                    <button
                      type="button"
                      onClick={handleSaveName}
                      className="rg-btn-gold h-8 px-3 rounded-lg text-[11px] font-extrabold cursor-pointer"
                    >
                      {savedNotice ? (isAr ? 'تم' : 'Saved') : isAr ? 'حفظ' : 'Save'}
                    </button>
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-bold text-white mb-1.5">
                    {isAr ? 'صورة الحساب' : 'Account Avatar'}
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {CHARACTERS.map((ch) => {
                      const active = profile.avatarCharacterId === ch.id;
                      return (
                        <button
                          key={ch.id}
                          type="button"
                          onClick={() => onChangeAvatar(ch.id)}
                          className={`relative aspect-square rounded-lg overflow-hidden cursor-pointer ${
                            active ? 'ring-2 ring-[#fbbf24]' : 'ring-1 ring-white/20 opacity-80 hover:opacity-100'
                          }`}
                          title={isAr ? ch.nameAr : ch.nameEn}
                        >
                          <OperatorGlyph characterId={ch.id} />
                          {active && (
                            <span className="absolute bottom-0.5 end-0.5 w-3.5 h-3.5 rounded-full bg-[#fbbf24] text-[#070916] flex items-center justify-center">
                              <Check className="w-2 h-2 stroke-[3]" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between gap-2 px-3 py-2 border-t border-[#3b82f6]/30 bg-[#0b1024] shrink-0 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
            <button
              type="button"
              onClick={() => onResetCustomization(charId)}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#94a3b8] hover:text-white cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>{isAr ? 'إعادة ضبط' : 'Reset'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleSaveAndClose()}
              disabled={isSaving}
              className="rg-btn-gold h-8 px-5 rounded-lg text-xs font-extrabold cursor-pointer disabled:opacity-70"
            >
              {isSaving
                ? isAr
                  ? 'جاري الحفظ...'
                  : 'Saving...'
                : isAr
                  ? 'اعتماد والعودة'
                  : 'Done'}
            </button>
          </div>
        </aside>
      </div>

      {isSaving && (
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/65"
        >
          <div className="rg-panel px-6 py-4 rounded-xl border border-[#d4af37]/70 flex items-center gap-3">
            <div className="w-5 h-5 rounded-full border-2 border-[#d4af37] border-t-transparent animate-spin" />
            <span className="text-sm font-extrabold text-white">
              {isAr ? 'جاري الحفظ وتحسين الشخصية...' : 'Saving & optimizing character...'}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
