import React, { useEffect, useState } from 'react';
import {
  ARMOR_AND_BACKPACK_ITEMS,
  ArmorSpec,
  LOADOUT_8_ITEMS,
  ROUND_SHOP_WEAPONS,
  RoundShopWeapon,
  SHOP_ATTACHMENTS,
  SHOP_SPECIAL_MODS,
  SHOP_TOOLS_ITEMS,
  ShopWeaponTab,
  VENDING_MACHINE_ITEMS,
} from '../data/roundShopCatalog';
import { getCachedWeaponThumbnail, subscribeWeaponThumbnail } from '../weapons/weaponThumbnailRenderer';
import { WeaponDef } from '../weapons/weaponCatalog';
import {
  Crosshair,
  Shield,
  Package,
  X,
  Coins,
  Clock,
  Lock,
  Check,
  Sparkles,
  Wrench,
  Flame,
  Eye,
  Heart,
  Wind,
  Bomb,
  Zap,
  ShieldAlert,
} from 'lucide-react';

interface RoundShopOverlayProps {
  open: boolean;
  windowActive: boolean;
  timeLeftSec: number;
  coins: number;
  roomTheme: 'white' | 'red';
  redCubeActive: boolean;
  redCubeTimeLeftSec: number;
  ownedShopWeaponIds: string[];
  equippedShopWeaponId: string | null;
  ownedLobbyWeapons: string[];
  helmetLevel: number;
  vestLevel: number;
  backpackLevel: number;
  selectedLoadoutIds: string[];
  onBuyWeapon: (weapon: RoundShopWeapon) => void;
  onBuyTool: (toolId: string, price: number) => void;
  onBuyArmor: (item: ArmorSpec) => void;
  onSelectLoadout: (ids: string[]) => void;
  onClose: () => void;
  onReopen: () => void;
}

const WeaponThumb: React.FC<{ catalogId: WeaponDef['id']; alt: string }> = ({ catalogId, alt }) => {
  const [url, setUrl] = useState<string | null>(() => getCachedWeaponThumbnail(catalogId));

  useEffect(() => {
    setUrl(getCachedWeaponThumbnail(catalogId));
    return subscribeWeaponThumbnail(catalogId, (nextUrl) => setUrl(nextUrl));
  }, [catalogId]);

  if (!url) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-[#0d111d]">
        <Crosshair className="w-6 h-6 text-white/25" />
      </div>
    );
  }
  return <img src={url} alt={alt} className="w-full h-full object-contain select-none pointer-events-none" draggable={false} />;
};

const ToolIcon: React.FC<{ icon: string; color: string }> = ({ icon, color }) => {
  const cls = 'w-5 h-5';
  const style = { color };
  switch (icon) {
    case 'gloo': return <Shield className={cls} style={style} />;
    case 'medkit': return <Heart className={cls} style={style} />;
    case 'inhaler': return <Wind className={cls} style={style} />;
    case 'repair': return <Wrench className={cls} style={style} />;
    case 'flame': return <Flame className={cls} style={style} />;
    case 'sensor': return <Eye className={cls} style={style} />;
    case 'flash': return <Zap className={cls} style={style} />;
    case 'landmine': return <ShieldAlert className={cls} style={style} />;
    case 'frag':
    case 'smoke':
    case 'decoy':
    default:
      return <Bomb className={cls} style={style} />;
  }
};

export const RoundShopOverlay: React.FC<RoundShopOverlayProps> = ({
  open,
  windowActive,
  timeLeftSec,
  coins,
  roomTheme,
  redCubeActive,
  redCubeTimeLeftSec,
  ownedShopWeaponIds,
  equippedShopWeaponId,
  ownedLobbyWeapons,
  helmetLevel,
  vestLevel,
  backpackLevel,
  selectedLoadoutIds,
  onBuyWeapon,
  onBuyTool,
  onBuyArmor,
  onSelectLoadout,
  onClose,
  onReopen,
}) => {
  const [weaponTab, setWeaponTab] = useState<ShopWeaponTab>('all');

  if (!windowActive) return null;

  if (!open) {
    return (
      <div className="fixed left-3 top-20 z-40 flex items-center gap-2">
        <button
          type="button"
          onClick={onReopen}
          dir="rtl"
          className="px-3.5 py-2 rounded-lg bg-[#070914]/92 border border-[#d4af37]/50 text-[#f5d77c] text-xs font-bold flex items-center gap-2 shadow-lg active:scale-95"
        >
          <Package className="w-4 h-4" />
          <span>المتجر ({timeLeftSec}ث)</span>
          <span className="text-amber-300 font-mono">{coins}</span>
        </button>
      </div>
    );
  }

  const standardWeapons = ROUND_SHOP_WEAPONS.filter((w) => !w.isRareLobbyWeapon);
  const filteredWeapons =
    weaponTab === 'all'
      ? standardWeapons
      : standardWeapons.filter((w) => w.tab === weaponTab);

  // Rare weapons strictly gated to items owned in the main lobby store
  const rareWeapons = ROUND_SHOP_WEAPONS.filter((w) => w.isRareLobbyWeapon || ownedLobbyWeapons.includes(w.catalogId)).slice(0, 8);

  const toggleLoadoutId = (id: string) => {
    if (selectedLoadoutIds.includes(id)) {
      onSelectLoadout(selectedLoadoutIds.filter((x) => x !== id));
    } else if (selectedLoadoutIds.length < 2) {
      onSelectLoadout([...selectedLoadoutIds, id]);
    } else {
      onSelectLoadout([selectedLoadoutIds[1], id]);
    }
  };

  return (
    <div
      dir="rtl"
      className="fixed top-0 left-0 bottom-0 w-1/2 min-w-[340px] max-w-[680px] z-40 bg-[#070914]/92 border-r border-[#d4af37]/30 flex flex-col text-white shadow-2xl"
    >
      {/* Header */}
      <div className="px-4 py-2.5 border-b border-[#d4af37]/25 flex items-center justify-between shrink-0 bg-[#0a0d1c]/95">
        <div className="flex items-center gap-2.5">
          <Package className="w-4 h-4 text-[#d4af37]" />
          <span className="text-sm font-black tracking-wide text-[#f4d67c]">متجر الجولة</span>
          <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-400/35 text-[11px] font-bold text-amber-300 flex items-center gap-1">
            <Clock className="w-3 h-3" />
            {timeLeftSec}ث
          </span>
          {roomTheme === 'red' && redCubeActive && (
            <span className="px-2 py-0.5 rounded bg-red-600/25 border border-red-400/45 text-[11px] font-bold text-red-200">
              المكعب الأحمر: {redCubeTimeLeftSec}ث
            </span>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#141826] border border-[#d4af37]/35 text-amber-300 text-xs font-extrabold font-mono">
            <Coins className="w-3.5 h-3.5 text-[#d4af37]" />
            <span>{coins}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق المتجر"
            className="w-7 h-7 rounded bg-white/5 hover:bg-white/15 border border-white/20 flex items-center justify-center text-white/80 active:scale-95"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Scrollable Stacked Vertical Sections */}
      <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-5 scrollbar-thin">
        {/* SECTION 1: أسلحة (with inline weapon type tabs) */}
        <section>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5 pb-1.5 border-b border-white/15">
            <h3 className="text-sm font-black text-white flex items-center gap-1.5">
              <Crosshair className="w-4 h-4 text-[#d4af37]" />
              <span>أسلحة</span>
            </h3>
            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'all', label: 'الكل' },
                  { id: 'sniper', label: 'قناص' },
                  { id: 'short', label: 'أسلحة قصيرة المدى' },
                  { id: 'long', label: 'أسلحة بعيدة المدى' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setWeaponTab(t.id)}
                  className={`px-2 py-0.5 rounded text-[10px] font-bold border transition-colors ${
                    weaponTab === t.id
                      ? 'bg-[#d4af37]/25 border-[#d4af37] text-[#fce79f]'
                      : 'bg-white/5 border-white/20 text-white/70 hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2">
            {filteredWeapons.map((w) => {
              const owned = ownedShopWeaponIds.includes(w.id);
              const equipped = equippedShopWeaponId === w.id;
              const canAfford = coins >= w.price || owned;
              return (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => onBuyWeapon(w)}
                  disabled={!canAfford}
                  className={`group relative rounded-md border p-2 text-right flex flex-col justify-between transition-all active:scale-95 ${
                    equipped
                      ? 'bg-[#d4af37]/20 border-[#d4af37]'
                      : owned
                        ? 'bg-emerald-950/35 border-emerald-400/50'
                        : canAfford
                          ? 'bg-white/[0.04] border-white/25 hover:border-[#d4af37]/60 hover:bg-white/[0.08]'
                          : 'bg-white/[0.02] border-white/15 opacity-55 cursor-not-allowed'
                  }`}
                >
                  <div className="aspect-square w-full rounded bg-[#0c1020] overflow-hidden mb-1.5 relative border border-white/10">
                    <WeaponThumb catalogId={w.catalogId} alt={w.nameEn} />
                    {w.builtinScope && (
                      <span className="absolute top-1 left-1 px-1 py-0.2 rounded bg-sky-500/80 text-[8px] font-black text-white">
                        {w.builtinScope}
                      </span>
                    )}
                    {equipped && (
                      <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-[#d4af37] text-black flex items-center justify-center">
                        <Check className="w-2.5 h-2.5 stroke-[3]" />
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] font-extrabold text-white truncate leading-tight">
                    {w.nameEn}
                  </div>
                  <div className="flex items-center justify-between text-[9px] text-white/60 mt-0.5">
                    <span>DMG {w.damage}</span>
                    <span className={w.armorPenPct >= 50 ? 'text-amber-300 font-bold' : ''}>
                      AP {w.armorPenPct}%
                    </span>
                  </div>
                  <div className="flex items-center justify-between mt-1 pt-1 border-t border-white/10">
                    <span className="text-[9px] text-white/55 truncate">{w.classLabelAr}</span>
                    <span className={`text-[10px] font-black font-mono ${owned ? 'text-emerald-300' : 'text-[#f2d06b]'}`}>
                      {owned ? 'مجهّز' : w.price}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* SECTION 2: أسلحة نادرة (Unlocked from Main Lobby Store ONLY) */}
        <section>
          <div className="flex items-center justify-between mb-2.5 pb-1.5 border-b border-white/15">
            <h3 className="text-sm font-black text-white flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-amber-400" />
              <span>أسلحة نادرة</span>
            </h3>
            <span className="text-[10px] text-white/55">تُفتح فقط عند شرائها من المتجر الرئيسي</span>
          </div>

          <div className="grid grid-cols-4 gap-2">
            {rareWeapons.map((w) => {
              const unlockedInLobby = ownedLobbyWeapons.includes(w.catalogId);
              const equipped = equippedShopWeaponId === w.id;
              return (
                <button
                  key={`rare_${w.id}`}
                  type="button"
                  disabled={!unlockedInLobby || (coins < w.price && !ownedShopWeaponIds.includes(w.id))}
                  onClick={() => onBuyWeapon(w)}
                  className={`relative rounded-md border p-2 text-right flex flex-col justify-between ${
                    !unlockedInLobby
                      ? 'bg-[#0c0e18]/80 border-white/15 opacity-60 cursor-not-allowed'
                      : equipped
                        ? 'bg-amber-500/20 border-amber-400'
                        : 'bg-amber-950/20 border-amber-400/35 hover:border-amber-300'
                  }`}
                >
                  <div className="aspect-square w-full rounded bg-[#0d101e] overflow-hidden mb-1.5 relative border border-white/10">
                    <WeaponThumb catalogId={w.catalogId} alt={w.nameEn} />
                    {!unlockedInLobby && (
                      <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
                        <Lock className="w-5 h-5 text-white/70" />
                      </div>
                    )}
                  </div>
                  <div className="text-[10px] font-extrabold text-amber-100 truncate">{w.nameEn}</div>
                  <div className="text-[9px] mt-0.5 font-bold text-white/60">
                    {unlockedInLobby ? `${w.price} عملة` : 'مقفل (المتجر الرئيسي)'}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* SECTION 3: الأدوات */}
        <section>
          <div className="flex items-center justify-between mb-2.5 pb-1.5 border-b border-white/15">
            <h3 className="text-sm font-black text-white flex items-center gap-1.5">
              <Shield className="w-4 h-4 text-sky-400" />
              <span>الأدوات</span>
            </h3>
            <span className="text-[10px] text-white/55">11 أداة تكتيكية</span>
          </div>

          <div className="grid grid-cols-4 gap-2">
            {SHOP_TOOLS_ITEMS.map((tool) => {
              const canAfford = coins >= tool.price;
              return (
                <button
                  key={tool.id}
                  type="button"
                  disabled={!canAfford}
                  onClick={() => onBuyTool(tool.id, tool.price)}
                  className={`rounded-md border p-2 text-right flex flex-col justify-between transition-all active:scale-95 ${
                    canAfford
                      ? 'bg-white/[0.04] border-white/25 hover:border-[#d4af37]/60'
                      : 'bg-white/[0.02] border-white/15 opacity-50 cursor-not-allowed'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <div className="w-8 h-8 rounded bg-black/35 border border-white/10 flex items-center justify-center">
                      <ToolIcon icon={tool.icon} color={tool.accentHex} />
                    </div>
                    <span className="text-[10px] font-black font-mono text-[#f2d06b]">{tool.price}</span>
                  </div>
                  <div className="text-[10px] font-bold text-white leading-tight truncate">{tool.nameAr}</div>
                  <div className="text-[8.5px] text-white/55 leading-tight mt-0.5 line-clamp-2">{tool.descAr}</div>
                </button>
              );
            })}
          </div>
        </section>

        {/* SECTION 4: الخوذ والسترات والحقائب */}
        <section>
          <div className="flex items-center justify-between mb-2 pb-1 border-b border-white/15">
            <h3 className="text-xs font-black text-white">الخوذ والسترات والحقائب</h3>
            <span className="text-[9.5px] text-white/55 font-mono">
              H Lv{helmetLevel} • V Lv{vestLevel} • B Lv{backpackLevel}
            </span>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {ARMOR_AND_BACKPACK_ITEMS.map((item) => {
              const current =
                item.kind === 'helmet' ? helmetLevel : item.kind === 'vest' ? vestLevel : backpackLevel;
              const owned = current >= item.level;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={owned || coins < item.price}
                  onClick={() => onBuyArmor(item)}
                  className={`rounded border px-2 py-1.5 text-right text-[9.5px] transition-all ${
                    owned
                      ? 'bg-emerald-950/35 border-emerald-400/40 text-emerald-200'
                      : coins >= item.price
                        ? 'bg-white/[0.04] border-white/25 hover:border-[#d4af37]/60 text-white'
                        : 'bg-white/[0.02] border-white/10 opacity-45'
                  }`}
                >
                  <div className="font-bold truncate">{item.nameAr}</div>
                  <div className="flex items-center justify-between mt-0.5 text-[8.5px] text-white/60">
                    <span>{item.mitigationPct ? `حماية ${item.mitigationPct}%` : `+${item.capacity ?? 0}`}</span>
                    <span className="text-[#f2d06b] font-mono">{owned ? '✓' : item.price}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* SECTION 5: Attachments & Special Mods (compact) */}
        <section>
          <h3 className="text-xs font-black text-white mb-2 pb-1 border-b border-white/15">
            إضافات الأسلحة والمودات الخاصة
          </h3>
          <div className="grid grid-cols-4 gap-1.5">
            {SHOP_ATTACHMENTS.map((a) => (
              <button
                key={a.id}
                type="button"
                disabled={coins < a.price}
                onClick={() => onBuyTool(a.id, a.price)}
                className="rounded border border-white/20 bg-white/[0.03] hover:border-[#d4af37]/50 px-2 py-1.5 text-right disabled:opacity-45"
              >
                <div className="text-[9.5px] font-bold text-white truncate">{a.nameAr}</div>
                <div className="text-[8.5px] text-[#f2d06b] font-mono mt-0.5">{a.price}</div>
              </button>
            ))}
            {SHOP_SPECIAL_MODS.map((m) => (
              <button
                key={m.id}
                type="button"
                disabled={coins < m.price}
                onClick={() => onBuyTool(m.id, m.price)}
                className="rounded border border-amber-400/25 bg-amber-950/15 hover:border-amber-300 px-2 py-1.5 text-right disabled:opacity-45"
              >
                <div className="text-[9.5px] font-bold text-amber-100 truncate">{m.nameAr}</div>
                <div className="text-[8.5px] text-[#f2d06b] font-mono mt-0.5">{m.price}</div>
              </button>
            ))}
          </div>
        </section>

        {/* SECTION 6: Vending Machine */}
        <section>
          <h3 className="text-xs font-black text-white mb-2 pb-1 border-b border-white/15">
            ماكينة البيع (Vending Machine)
          </h3>
          <div className="grid grid-cols-4 gap-1.5">
            {VENDING_MACHINE_ITEMS.map((v) => (
              <button
                key={v.id}
                type="button"
                disabled={coins < v.price}
                onClick={() => onBuyTool(v.id, v.price)}
                className="rounded border border-white/20 bg-white/[0.03] hover:border-[#d4af37]/50 px-2 py-1.5 text-right disabled:opacity-45"
              >
                <div className="text-[9.5px] font-bold text-white truncate">{v.nameAr}</div>
                <div className="text-[8.5px] text-amber-300 font-mono mt-0.5">{v.coinLabel}</div>
              </button>
            ))}
          </div>
        </section>

        {/* SECTION 7: Loadout (Pick 2 of 8) */}
        <section className="pb-4">
          <div className="flex items-center justify-between mb-2 pb-1 border-b border-white/15">
            <h3 className="text-xs font-black text-white">العتاد (Loadout)</h3>
            <span className="text-[9.5px] text-[#f2d06b] font-bold">
              مختار {selectedLoadoutIds.length} / 2
            </span>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {LOADOUT_8_ITEMS.map((l) => {
              const active = selectedLoadoutIds.includes(l.id);
              return (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => toggleLoadoutId(l.id)}
                  className={`rounded border px-2 py-1.5 text-right transition-colors ${
                    active
                      ? 'bg-[#d4af37]/20 border-[#d4af37] text-[#fce79f]'
                      : 'bg-white/[0.03] border-white/20 text-white/80 hover:border-white/40'
                  }`}
                >
                  <div className="text-[9.5px] font-bold truncate">{l.nameAr}</div>
                  <div className="text-[8px] text-white/55 truncate mt-0.5">{l.descAr}</div>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
