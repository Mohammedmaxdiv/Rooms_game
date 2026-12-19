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
  X,
  ZoomIn,
} from 'lucide-react';
import { CHARACTERS, CHARACTER_MAP, HAIRSTYLE_CATALOG, OUTFIT_CATALOG } from '../data/characters';
import { CameraPreset } from '../three/LobbyScene';
import { CharacterCustomization, CharacterId, GlooWallSkinId, Language, PlayerProfile } from '../types/lobby';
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

type CustTab = 'characters' | 'outfits' | 'hair' | 'gloo' | 'accessories' | 'identity';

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
    { id: 'hair', label: isAr ? 'التسريحات' : 'Hair', icon: <Sparkles className="w-3.5 h-3.5" /> },
    { id: 'gloo', label: isAr ? 'جدار Gloo' : 'Gloo', icon: <Shield className="w-3.5 h-3.5" /> },
    { id: 'accessories', label: isAr ? 'إضافات' : 'Extras', icon: <Crosshair className="w-3.5 h-3.5" /> },
    { id: 'identity', label: isAr ? 'الهوية' : 'ID', icon: <User className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="fixed inset-0 z-40 flex items-end sm:items-center justify-end p-3 sm:p-5 pointer-events-none">
      {/* Camera controls floating on the opposite side over the 3D viewport */}
      <div
        className="fixed bottom-4 start-4 rg-panel rounded-2xl p-2.5 pointer-events-auto flex flex-col gap-2 w-60 max-w-[46vw]"
        dir={isAr ? 'rtl' : 'ltr'}
      >
        <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#d4af37]">
          <Camera className="w-3.5 h-3.5" />
          <span>{isAr ? 'زاوية الكاميرا' : 'Camera View'}</span>
        </div>
        <div className="grid grid-cols-4 gap-1">
          {presets.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onChangeCameraPreset(p.id)}
              className={`h-7 rounded-lg text-[10px] font-extrabold cursor-pointer transition ${
                cameraPreset === p.id
                  ? 'bg-[#d4af37] text-[#050506]'
                  : 'bg-[#141418] text-white border border-[#8c6d1f]/40 hover:border-[#d4af37]'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <ZoomIn className="w-3.5 h-3.5 text-[#949494] shrink-0" />
          <input
            type="range"
            min={0.65}
            max={1.65}
            step={0.05}
            value={zoom}
            onChange={(e) => onChangeZoom(Number(e.target.value))}
            className="w-full accent-[#d4af37] cursor-pointer"
          />
          <span className="text-[10px] font-mono text-white w-8 text-end">{zoom.toFixed(1)}x</span>
        </div>
      </div>

      {/* Main Customization Panel */}
      <div
        className="rg-panel w-full max-w-[400px] max-h-[85vh] flex flex-col rounded-2xl pointer-events-auto overflow-hidden"
        dir={isAr ? 'rtl' : 'ltr'}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[#8c6d1f]/40 bg-[#0b0b0d]">
          <div>
            <h2 className="text-sm sm:text-base font-extrabold text-white">
              {isAr ? 'تخصيص الشخصية' : 'Customize Operator'}
            </h2>
            <p className="text-[11px] text-[#d4af37] font-semibold">
              {isAr ? charDef.nameAr : charDef.nameEn} · {charDef.format}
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

        {/* Category Tabs */}
        <div className="grid grid-cols-3 gap-1 p-2 border-b border-[#8c6d1f]/30 bg-[#050506]">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`h-8 rounded-lg flex items-center justify-center gap-1 text-[11px] font-extrabold transition cursor-pointer ${
                tab === item.id
                  ? 'bg-[#d4af37] text-[#050506]'
                  : 'bg-[#141418] text-[#d4d4d4] border border-white/10 hover:border-[#d4af37]/60'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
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
                      <div className="text-[10px] text-[#d4af37] font-mono">{ch.format}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {tab === 'outfits' && (
            <>
              <div className="rg-card rounded-xl p-2.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Crosshair className="w-4 h-4 text-[#d4af37] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">
                      {isAr ? 'إظهار البندقية باليد' : 'Equip Assault Rifle'}
                    </div>
                    <div className="text-[10px] text-[#949494] truncate">
                      {isAr ? 'تركيب حقيقي على عظم اليد اليمنى' : 'Real RightHand bone socket'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onUpdateCustomization(charId, { equipRifle: !custom.equipRifle })}
                  className={`px-3 py-1 rounded-lg text-[11px] font-extrabold shrink-0 cursor-pointer ${
                    custom.equipRifle
                      ? 'bg-[#d4af37] text-[#050506]'
                      : 'bg-[#141418] text-[#949494] border border-white/15'
                  }`}
                >
                  {custom.equipRifle ? (isAr ? 'مفعّل' : 'ON') : isAr ? 'مخفي' : 'OFF'}
                </button>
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
                      className={`text-start rounded-xl border p-2 transition cursor-pointer ${
                        isEquipped
                          ? 'bg-[#1c1c21] border-[#d4af37]'
                          : 'bg-[#0b0b0d] border-white/15 hover:border-[#8c6d1f]'
                      }`}
                    >
                      <div className="relative h-16 rounded-lg overflow-hidden bg-[#141418] mb-1.5 flex items-center justify-center">
                        {item.previewImageUrl ? (
                          <img
                            src={item.previewImageUrl}
                            alt={isAr ? item.nameAr : item.nameEn}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Shirt className="w-7 h-7 text-[#d4af37]" />
                        )}
                        {isEquipped && (
                          <span className="absolute top-1 end-1 rounded bg-[#d4af37] text-[#050506] px-1.5 py-0.5 text-[9px] font-extrabold">
                            {isAr ? 'مُجهّز' : 'Active'}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-bold text-white truncate">
                        {isAr ? item.nameAr : item.nameEn}
                      </div>
                      <div className="text-[10px] text-[#949494] mt-0.5 truncate">
                        {item.sourceLabel}
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {tab === 'hair' && (
            <>
              <div className="rg-card rounded-xl p-2.5 text-[11px] text-[#d4d4d4] leading-relaxed">
                {isAr
                  ? 'ملاحظة صادقة: الأصول المحلية الحالية تدعم تلوين القناع/العدسة والشعر المدمج في النماذج التي تحتوي على خامة منفصلة (مثل Nova). ملفات تسريحات شعر 3D مستقلة (GLB) غير مرفقة في الحزمة الحالية.'
                  : 'Honest note: local rigs support visor/accent tinting and built-in hair tinting on models with separate hair meshes (e.g. Nova). Standalone 3D hairstyle GLB files are not bundled yet.'}
              </div>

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
                          {isEquipped ? (isAr ? 'مُفعّل' : 'Active') : isAr ? 'متاح' : 'Ready'}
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
              <p className="text-[11px] text-[#949494]">
                {isAr
                  ? 'اختر مظهر جدار Gloo الذي يظهر داخل المباريات بأبعاد تصادم ثابتة ومتوازنة.'
                  : 'Select the Gloo Wall finish used in matches with fixed competitive dimensions.'}
              </p>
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
                          {isAr ? 'متاح محلياً' : 'Locally Available'}
                        </div>
                      </div>
                    </div>
                    {selected && <Check className="w-4 h-4 text-[#d4af37] shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}

          {tab === 'accessories' && (
            <div className="space-y-2.5">
              <div className="rg-card rounded-xl p-4 text-center space-y-2">
                <div className="text-xs font-extrabold text-[#d4af37]">
                  {isAr ? 'الأقنعة والحقائب والإكسسوارات (GLB)' : 'Masks, Backpacks & Accessories'}
                </div>
                <p className="text-[11px] text-[#949494] leading-relaxed">
                  {isAr
                    ? 'غير مرفقة بأصول ثلاثية الأبعاد منفصلة في الحزمة المحلية الحالية. نعرض هذه الحالة بصدق دون عناصر وهمية.'
                    : 'No standalone 3D GLB assets for masks, backpacks, or accessories are bundled in this offline package yet.'}
                </p>
              </div>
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
                    {savedNotice ? (isAr ? 'تم الحفظ' : 'Saved') : isAr ? 'حفظ' : 'Save'}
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
        <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-t border-[#8c6d1f]/30 bg-[#0b0b0d]">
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
            className="rg-btn-gold h-8 px-4 rounded-lg text-xs font-extrabold cursor-pointer"
          >
            {isAr ? 'إغلاق' : 'Done'}
          </button>
        </div>
      </div>
    </div>
  );
}
