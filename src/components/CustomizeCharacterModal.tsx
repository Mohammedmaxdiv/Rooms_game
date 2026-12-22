import { useState } from 'react';
import {
  Camera,
  Check,
  Crosshair,
  RotateCcw,
  Shield,
  Shirt,
  Sparkles,
  User,
  Users,
  ZoomIn,
} from 'lucide-react';
import { PageHeader } from './PageHeader';
import {
  CHARACTERS,
  CHARACTER_MAP,
  HAIRSTYLE_CATALOG,
  OUTFIT_CATALOG,
  PANTS_SWATCHES,
  SELECTABLE_WEAPONS,
} from '../data/characters';
import { CameraPreset } from '../three/LobbyScene';
import {
  CharacterCustomization,
  CharacterId,
  GlooWallSkinId,
  Language,
  PlayerProfile,
  WeaponSlotId,
} from '../types/lobby';
import { GLOO_WALL_SKINS } from '../weapons/weaponCatalog';
import { OperatorGlyph } from './OperatorGlyph';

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
  onResetCustomization: (id: CharacterId) => void;
}

type CustTab = 'characters' | 'outfits' | 'weapons' | 'hair' | 'gloo' | 'identity';

const VISOR_SWATCHES = ['#d4af37', '#f2cf66', '#ffffff', '#d4d4d4', '#949494', '#1c1c21'];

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
  onResetCustomization,
}: CustomizeCharacterModalProps) {
  const isAr = lang === 'ar';
  const [tab, setTab] = useState<CustTab>('outfits');
  const [draftName, setDraftName] = useState(profile.playerName);
  const [savedNotice, setSavedNotice] = useState(false);

  const charId = profile.selectedCharacterId;
  const charDef = CHARACTER_MAP[charId];
  const custom = profile.customizations[charId];
  const activeGloo: GlooWallSkinId = custom.glooSkinId ?? 'gloo_obsidian';
  const activeWeapon: WeaponSlotId = custom.equipRifle ? (custom.weaponId ?? 'ak') : 'none';
  const activePantsHex = (custom.pantsHex ?? '#ffffff').toLowerCase();

  const handleSaveName = () => {
    if (!draftName.trim()) return;
    onChangeName(draftName);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1600);
  };

  const presets: { id: CameraPreset; label: string }[] = [
    { id: 'front', label: isAr ? 'أمام' : 'Front' },
    { id: 'back', label: isAr ? 'خلف' : 'Back' },
    { id: 'side', label: isAr ? 'جانب' : 'Side' },
    { id: 'closeup', label: isAr ? 'قريب' : 'Close' },
  ];

  const tabs: { id: CustTab; label: string; icon: React.ReactNode }[] = [
    { id: 'characters', label: isAr ? 'الشخصيات' : 'Heroes', icon: <Users className="w-3.5 h-3.5" /> },
    { id: 'outfits', label: isAr ? 'الملابس' : 'Outfits', icon: <Shirt className="w-3.5 h-3.5" /> },
    { id: 'weapons', label: isAr ? 'الأسلحة' : 'Weapons', icon: <Crosshair className="w-3.5 h-3.5" /> },
    { id: 'hair', label: isAr ? 'الشعر' : 'Hair', icon: <Sparkles className="w-3.5 h-3.5" /> },
    { id: 'gloo', label: isAr ? 'جدار Gloo' : 'Gloo', icon: <Shield className="w-3.5 h-3.5" /> },
    { id: 'identity', label: isAr ? 'الهوية' : 'ID', icon: <User className="w-3.5 h-3.5" /> },
  ];

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col pointer-events-none"
      dir={isAr ? 'rtl' : 'ltr'}
    >
      {/* Full-width top header bar with Back button */}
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
              className="rg-btn-dark h-9 px-3 rounded-xl text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#d4af37]" />
              <span className="hidden sm:inline">{isAr ? 'إعادة ضبط' : 'Reset'}</span>
            </button>
          }
        />
      </div>

      {/* Main split: unobstructed 3D showcase on LEFT + full-height studio panel strictly on RIGHT */}
      <div className="flex-1 flex flex-col sm:flex-row landscape:flex-row min-h-0" dir="ltr">
        {/* Open 3D Character Viewport on Left */}
        <div className="flex-1 pointer-events-none min-h-[34vh] sm:min-h-0" />

        {/* Full-height Docked Studio Drawer on Right Side */}
        <aside
          className="w-full sm:w-[340px] md:w-[370px] lg:w-[410px] h-[54vh] sm:h-full landscape:h-full bg-[#0b0b0d] border-t sm:border-t-0 sm:border-l border-[#8c6d1f]/45 flex flex-col pointer-events-auto overflow-hidden shrink-0"
          dir={isAr ? 'rtl' : 'ltr'}
        >
        {/* Inline compact camera controls inside right panel */}
        <div className="px-2.5 py-1.5 border-b border-[#8c6d1f]/25 bg-[#050506] flex items-center gap-1.5 shrink-0">
          <Camera className="w-3.5 h-3.5 text-[#d4af37] shrink-0" />
          <div className="flex items-center gap-1 flex-1 min-w-0">
            {presets.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onChangeCameraPreset(p.id)}
                className={`flex-1 h-7 rounded-md text-[10px] font-extrabold cursor-pointer transition whitespace-nowrap px-1 ${
                  cameraPreset === p.id
                    ? 'bg-[#d4af37] text-[#050506]'
                    : 'bg-[#141418] text-white border border-white/10 hover:border-[#8c6d1f]'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1 w-20 shrink-0">
            <ZoomIn className="w-3 h-3 text-[#949494] shrink-0" />
            <input
              type="range"
              min={0.65}
              max={1.6}
              step={0.05}
              value={zoom}
              onChange={(e) => onChangeZoom(Number(e.target.value))}
              className="w-full accent-[#d4af37] cursor-pointer"
            />
          </div>
        </div>

        {/* Category Tabs */}
        <div className="grid grid-cols-3 gap-1 p-1.5 border-b border-[#8c6d1f]/30 bg-[#0b0b0d] shrink-0">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`h-8 rounded-lg flex items-center justify-center gap-1 text-[10px] sm:text-[11px] font-extrabold transition cursor-pointer ${
                tab === item.id
                  ? 'bg-[#d4af37] text-[#050506]'
                  : 'bg-[#141418] text-[#d4d4d4] border border-white/10 hover:border-[#d4af37]/60'
              }`}
            >
              {item.icon}
              <span className="truncate">{item.label}</span>
            </button>
          ))}
        </div>

        {/* Scrollable Content Body */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2.5 min-h-0">
          {tab === 'characters' && (
            <div className="grid grid-cols-2 gap-2">
              {CHARACTERS.map((ch) => {
                const active = ch.id === charId;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => onSelectCharacter(ch.id)}
                    className={`rounded-xl border p-2 text-start flex items-center gap-2.5 cursor-pointer transition ${
                      active
                        ? 'bg-[#1c1c21] border-[#d4af37] rg-gold-glow'
                        : 'bg-[#0b0b0d] border-white/15 hover:border-[#8c6d1f]'
                    }`}
                  >
                    <div className="w-11 h-11 rounded-lg overflow-hidden border border-[#8c6d1f]/60 shrink-0">
                      <OperatorGlyph characterId={ch.id} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-white truncate">
                        {isAr ? ch.nameAr : ch.nameEn}
                      </div>
                      <div className="text-[10px] text-[#949494] truncate">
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
                <div className="text-xs font-bold text-white mb-2">
                  {isAr ? 'السترة / القميص التكتيكي' : 'Top / Tactical Outfit'}
                </div>
                <div className="grid grid-cols-2 gap-2">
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
                        className={`text-start rounded-xl border p-2 flex items-center gap-2.5 transition cursor-pointer ${
                          isEquipped
                            ? 'bg-[#1c1c21] border-[#d4af37]'
                            : 'bg-[#0b0b0d] border-white/15 hover:border-[#8c6d1f]'
                        }`}
                      >
                        <span
                          className="w-9 h-9 rounded-lg border border-[#8c6d1f]/70 shrink-0 flex items-center justify-center"
                          style={{ backgroundColor: item.tintHex }}
                        >
                          {isEquipped && (
                            <Check
                              className="w-4 h-4 stroke-[3]"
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
                          <div className="text-[11px] font-bold text-white truncate">
                            {isAr ? item.nameAr : item.nameEn}
                          </div>
                          <div className="text-[9px] text-[#d4af37]">
                            {isEquipped ? (isAr ? 'مُجهّز' : 'Active') : isAr ? 'ارتداء' : 'Equip'}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="text-xs font-bold text-white mb-2">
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
                        className={`h-8 rounded-lg border px-2 flex items-center gap-1.5 text-[10px] font-bold cursor-pointer ${
                          active
                            ? 'bg-[#1c1c21] border-[#d4af37] text-[#f2cf66]'
                            : 'bg-[#0b0b0d] border-white/15 text-white hover:border-[#8c6d1f]'
                        }`}
                      >
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-white/40 shrink-0"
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
            <div className="space-y-2">
              <p className="text-[11px] text-[#949494]">
                {isAr
                  ? 'اختر السلاح ليظهر مباشرة في يد الشخصية ثلاثية الأبعاد.'
                  : 'Select a firearm to equip directly inside the character right hand.'}
              </p>
              <div className="grid grid-cols-2 gap-2">
                {SELECTABLE_WEAPONS.map((w) => {
                  const active = activeWeapon === w.id;
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() =>
                        onUpdateCustomization(charId, {
                          weaponId: w.id,
                          equipRifle: w.id !== 'none',
                        })
                      }
                      className={`rounded-xl border p-2.5 text-start flex items-center justify-between gap-2 cursor-pointer transition ${
                        active
                          ? 'bg-[#1c1c21] border-[#d4af37]'
                          : 'bg-[#0b0b0d] border-white/15 hover:border-[#8c6d1f]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-[11px] font-extrabold text-white truncate">
                          {isAr ? w.nameAr : w.nameEn}
                        </div>
                        <div className="text-[9px] text-[#d4af37] uppercase font-mono">
                          {w.category}
                        </div>
                      </div>
                      {active && <Check className="w-4 h-4 text-[#d4af37] shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'hair' && (
            <>
              <div className="grid grid-cols-2 gap-2">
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
                      className={`flex items-center gap-2 rounded-xl border p-2.5 transition cursor-pointer ${
                        isEquipped
                          ? 'bg-[#1c1c21] border-[#d4af37]'
                          : 'bg-[#0b0b0d] border-white/15 hover:border-[#8c6d1f]'
                      }`}
                    >
                      <span
                        className="w-6 h-6 rounded-full border border-[#8c6d1f] shrink-0"
                        style={{ backgroundColor: hs.colorHex }}
                      />
                      <div className="text-start min-w-0">
                        <div className="text-[11px] font-bold text-white truncate">
                          {isAr ? hs.nameAr : hs.nameEn}
                        </div>
                        <div className="text-[10px] text-[#d4af37]">
                          {isEquipped ? (isAr ? 'مُفعّل' : 'Active') : isAr ? 'اختيار' : 'Select'}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div>
                <div className="text-xs font-bold text-white mb-2">
                  {isAr ? 'لون العدسة / التفاصيل' : 'Visor / Accent Tint'}
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {VISOR_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => onUpdateCustomization(charId, { visorHex: hex })}
                      className={`w-8 h-8 rounded-full transition cursor-pointer ${
                        custom.visorHex.toLowerCase() === hex.toLowerCase()
                          ? 'ring-2 ring-[#d4af37] scale-110'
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

          {tab === 'gloo' && (
            <div className="space-y-2.5">
              {GLOO_WALL_SKINS.map((skin) => {
                const selected = activeGloo === skin.id;
                return (
                  <button
                    key={skin.id}
                    type="button"
                    onClick={() => onUpdateCustomization(charId, { glooSkinId: skin.id })}
                    className={`w-full rounded-xl border p-3 flex items-center justify-between gap-3 cursor-pointer transition ${
                      selected
                        ? 'bg-[#1c1c21] border-[#d4af37]'
                        : 'bg-[#0b0b0d] border-white/15 hover:border-[#8c6d1f]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="w-10 h-10 rounded-lg border-2 shrink-0"
                        style={{
                          backgroundColor: skin.primaryHex,
                          borderColor: skin.trimHex,
                        }}
                      />
                      <div className="text-start min-w-0">
                        <div className="text-xs font-extrabold text-white truncate">
                          {isAr ? skin.nameAr : skin.nameEn}
                        </div>
                        <div className="text-[10px] text-[#949494]">
                          {isAr ? 'متاح محلياً' : 'Available'}
                        </div>
                      </div>
                    </div>
                    {selected && <Check className="w-4 h-4 text-[#d4af37] shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}

          {tab === 'identity' && (
            <>
              <div>
                <label className="block text-xs font-bold text-white mb-1.5">
                  {isAr ? 'اسم اللاعب' : 'Player Name'}
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={draftName}
                    maxLength={18}
                    onChange={(e) => setDraftName(e.target.value)}
                    placeholder={isAr ? 'أدخل اسمك' : 'Enter name'}
                    className="flex-1 h-9 rounded-lg bg-[#141418] border border-[#8c6d1f]/50 px-3 text-xs sm:text-sm text-white placeholder:text-[#949494] focus:outline-none focus:border-[#d4af37]"
                  />
                  <button
                    type="button"
                    onClick={handleSaveName}
                    className="rg-btn-gold h-9 px-3 rounded-lg text-xs font-extrabold cursor-pointer"
                  >
                    {savedNotice ? (isAr ? 'تم' : 'Saved') : isAr ? 'حفظ' : 'Save'}
                  </button>
                </div>
              </div>

              <div>
                <div className="text-xs font-bold text-white mb-2">
                  {isAr ? 'صورة الحساب' : 'Account Avatar'}
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {CHARACTERS.map((ch) => {
                    const active = profile.avatarCharacterId === ch.id;
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => onChangeAvatar(ch.id)}
                        className={`relative aspect-square rounded-lg overflow-hidden cursor-pointer ${
                          active ? 'ring-2 ring-[#d4af37]' : 'ring-1 ring-white/20 opacity-80 hover:opacity-100'
                        }`}
                        title={isAr ? ch.nameAr : ch.nameEn}
                      >
                        <OperatorGlyph characterId={ch.id} />
                        {active && (
                          <span className="absolute bottom-1 end-1 w-4 h-4 rounded-full bg-[#d4af37] text-[#050506] flex items-center justify-center">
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
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-t border-[#8c6d1f]/30 bg-[#0b0b0d] shrink-0 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={() => onResetCustomization(charId)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#949494] hover:text-white cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{isAr ? 'إعادة ضبط' : 'Reset'}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rg-btn-gold h-9 px-6 rounded-xl text-xs font-extrabold cursor-pointer"
          >
            {isAr ? 'اعتماد والعودة' : 'Done'}
          </button>
        </div>
        </aside>
      </div>
    </div>
  );
}
