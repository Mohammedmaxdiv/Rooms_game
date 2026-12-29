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
} from '../../data/shop/roundShopCatalog';
import { getCachedWeaponThumbnail, subscribeWeaponThumbnail } from '../weapons/weaponThumbnailRenderer';
import { WeaponDef } from '../weapons/weaponCatalog';
import { playUiTone } from '../audio/uiAudio';
import {
  Crosshair,
  Shield,
  ShoppingCart,
  X,
  Lock,
  Check,
  Wrench,
  Flame,
  Eye,
  Heart,
  Wind,
  Bomb,
  Zap,
  ShieldAlert,
  Undo2,
  Snowflake,
  Sparkles,
  Activity,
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
  roundNumber?: number;
  nextRoundWinCoins?: number;
  nextRoundLossCoins?: number;
  glooCharges?: number;
  unlimitedGloo?: boolean;
  selectedPerk?: 'bleed' | 'field_rec' | 'fast_rev';
  sfxEnabled?: boolean;
  onBuyWeapon: (weapon: RoundShopWeapon) => void;
  onBuyTool: (toolId: string, price: number) => void;
  onBuyArmor: (item: ArmorSpec) => void;
  onSelectLoadout: (ids: string[]) => void;
  onSelectPerk?: (perk: 'bleed' | 'field_rec' | 'fast_rev') => void;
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
      <div className="w-full h-full flex items-center justify-center">
        <Crosshair className="w-6 h-6 text-white/25" />
      </div>
    );
  }
  return (
    <img
      src={url}
      alt={alt}
      className="w-full h-full object-contain select-none pointer-events-none drop-shadow-[0_3px_8px_rgba(0,0,0,0.65)]"
      draggable={false}
    />
  );
};

const ToolIcon: React.FC<{ icon: string; color: string }> = ({ icon, color }) => {
  const cls = 'w-9 h-9 drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]';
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

const CS_PERKS = [
  { id: 'bleed', nameAr: 'نزيف', descAr: 'العدو الذي أسقطته سينزف بشكل أسرع', color: '#ef4444', Icon: ShieldAlert },
  { id: 'field_rec', nameAr: 'استعادة ميدانية', descAr: 'استعادة HP أثناء الجري والقتال', color: '#22c55e', Icon: Activity },
  { id: 'fast_rev', nameAr: 'إنعاش أسرع', descAr: 'سرعة مضاعفة لإنعاش الزملاء', color: '#38bdf8', Icon: Zap },
] as const;

type SelectedItem =
  | { kind: 'weapon'; item: RoundShopWeapon }
  | { kind: 'armor'; item: ArmorSpec }
  | { kind: 'tool'; id: string; nameAr: string; price: number }
  | null;

function formatShopTimer(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `00:${String(s).padStart(2, '0')}`;
}

export const RoundShopOverlay: React.FC<RoundShopOverlayProps> = React.memo(({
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
  roundNumber = 1,
  nextRoundWinCoins = 1800,
  nextRoundLossCoins = 1500,
  glooCharges = 2,
  unlimitedGloo = false,
  selectedPerk: selectedPerkProp,
  sfxEnabled = true,
  onBuyWeapon,
  onBuyTool,
  onBuyArmor,
  onSelectLoadout,
  onSelectPerk,
  onClose,
  onReopen,
}) => {
  const [weaponTab, setWeaponTab] = useState<ShopWeaponTab>('all');
  const [localPerk, setLocalPerk] = useState<'bleed' | 'field_rec' | 'fast_rev'>('bleed');
  const [selected, setSelected] = useState<SelectedItem>(null);
  const [toolCounts, setToolCounts] = useState<Record<string, number>>({});
  const [lastPurchased, setLastPurchased] = useState<string | null>(null);
  const selectedPerk = selectedPerkProp ?? localPerk;

  if (!windowActive) return null;

  if (!open) {
    return (
      <div className="fixed left-3 top-24 z-40 flex items-center gap-2">
        <button
          type="button"
          onClick={() => {
            playUiTone('open', sfxEnabled);
            onReopen();
          }}
          dir="rtl"
          className="px-4 py-2.5 rounded-md bg-[#0c1220]/92 border-2 border-[#7dd3fc]/70 text-white text-sm font-black flex items-center gap-2.5 shadow-xl active:scale-95"
        >
          <ShoppingCart className="w-5 h-5 text-[#facc15]" />
          <span>شراء ({formatShopTimer(timeLeftSec)})</span>
          <span className="text-[#facc15] font-mono">{coins}</span>
        </button>
      </div>
    );
  }

  const standardWeapons = ROUND_SHOP_WEAPONS.filter((w) => !w.isRareLobbyWeapon);
  const filteredWeapons =
    weaponTab === 'all'
      ? standardWeapons
      : standardWeapons.filter((w) => w.tab === weaponTab);

  const rareWeapons = ROUND_SHOP_WEAPONS.filter(
    (w) => w.isRareLobbyWeapon || ownedLobbyWeapons.includes(w.catalogId),
  ).slice(0, 8);

  const perkObj = CS_PERKS.find((p) => p.id === selectedPerk) ?? CS_PERKS[0];

  const handleConfirmPurchase = () => {
    if (!selected) return;
    if (selected.kind === 'weapon') {
      const w = selected.item;
      const owned = ownedShopWeaponIds.includes(w.id);
      if (!owned && coins < w.price) return;
      playUiTone('buy', sfxEnabled);
      onBuyWeapon(w);
      setLastPurchased(w.nameEn);
    } else if (selected.kind === 'armor') {
      const a = selected.item;
      if (coins < a.price) return;
      playUiTone('buy', sfxEnabled);
      onBuyArmor(a);
      setLastPurchased(a.nameAr);
    } else if (selected.kind === 'tool') {
      const isGlooMaxed = selected.id === 'gloo_wall' && !unlimitedGloo && glooCharges >= 4;
      if (coins < selected.price || isGlooMaxed) return;
      playUiTone('buy', sfxEnabled);
      onBuyTool(selected.id, selected.price);
      setToolCounts((prev) => ({ ...prev, [selected.id]: (prev[selected.id] ?? 0) + 1 }));
      setLastPurchased(selected.nameAr);
    }
  };

  const canBuySelected =
    selected !== null &&
    (selected.kind === 'weapon'
      ? ownedShopWeaponIds.includes(selected.item.id) || coins >= selected.item.price
      : selected.kind === 'armor'
        ? coins >= selected.item.price
        : coins >= selected.price &&
          !(selected.id === 'gloo_wall' && !unlimitedGloo && glooCharges >= 4));

  const toggleLoadoutId = (id: string) => {
    playUiTone('select', sfxEnabled);
    if (selectedLoadoutIds.includes(id)) {
      onSelectLoadout(selectedLoadoutIds.filter((x) => x !== id));
    } else if (selectedLoadoutIds.length < 2) {
      onSelectLoadout([...selectedLoadoutIds, id]);
    } else {
      onSelectLoadout([selectedLoadoutIds[1], id]);
    }
  };

  return (
    <>
      {/* Enlarged Full-Readability Clash Squad Shop Panel */}
      <div
        dir="rtl"
        className="fixed inset-x-2 top-2 bottom-2 sm:inset-x-4 sm:top-3 sm:bottom-3 max-w-[1180px] mx-auto z-40 flex flex-col text-white shadow-2xl border-2 border-white/35 bg-[#101520]/94 rounded-lg overflow-hidden"
      >
        {/* Icy-Blue to Indigo Gradient Header Bar */}
        <div
          className="px-5 py-2.5 flex items-center justify-between shrink-0 border-b border-white/25"
          style={{
            background:
              'linear-gradient(90deg, rgba(40,62,108,0.96) 0%, rgba(108,142,196,0.94) 50%, rgba(44,68,116,0.96) 100%)',
          }}
        >
          <div className="min-w-[5rem] flex items-center gap-2">
            <span className="text-xs font-black text-sky-100 whitespace-nowrap tabular-nums">
              الجولة {roundNumber}
            </span>
            {roomTheme === 'red' && redCubeActive && (
              <span className="px-2 py-0.5 rounded bg-red-600/85 text-xs font-black text-white whitespace-nowrap">
                {redCubeTimeLeftSec}ث
              </span>
            )}
          </div>
          <div className="text-base sm:text-lg font-black tracking-wide text-white drop-shadow">
            المتجر
          </div>
          <div className="flex items-center gap-3">
            <span className="font-mono text-sm sm:text-base font-black text-white drop-shadow">
              {formatShopTimer(timeLeftSec)}
            </span>
            <button
              type="button"
              onClick={() => {
                playUiTone('close', sfxEnabled);
                onClose();
              }}
              aria-label="إغلاق المتجر"
              className="w-9 h-9 flex items-center justify-center rounded-md bg-black/30 hover:bg-black/50 border border-white/35 text-white active:scale-95 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-4">
          {/* Perk Point Bar (نقطة ميزة) */}
          <section className="rounded-md bg-gradient-to-l from-[#3c2d5e]/75 via-[#1c2334]/80 to-[#141a26]/85 border border-white/15 p-3">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2 text-sm font-black text-[#fde68a]">
                <span className="w-1.5 h-4 bg-[#facc15] inline-block" />
                <span>حدد تقوية لهذه المباراة</span>
              </div>
              <span className="text-xs font-bold text-[#c4b5fd]">نقطة ميزة</span>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              {CS_PERKS.map((pk) => {
                const active = selectedPerk === pk.id;
                const Icon = pk.Icon;
                return (
                  <button
                    key={pk.id}
                    type="button"
                    onClick={() => {
                      playUiTone('perk', sfxEnabled);
                      setLocalPerk(pk.id);
                      onSelectPerk?.(pk.id);
                    }}
                    className={`rounded-md px-3.5 py-3 flex items-center justify-between border transition-all active:scale-95 cursor-pointer ${
                      active
                        ? 'bg-[#2a243d]/90 border-[#facc15] shadow-[0_0_12px_rgba(250,204,21,0.3)]'
                        : 'bg-[#171c28]/85 border-white/15 hover:border-white/35'
                    }`}
                  >
                    <span className="text-xs sm:text-sm font-black text-white">{pk.nameAr}</span>
                    <Icon className="w-7 h-7 shrink-0" style={{ color: pk.color }} />
                  </button>
                );
              })}
            </div>
          </section>

          {/* SECTION: سلاح (4-column wide rectangular cards matching Free Fire CS) */}
          <section>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <h3 className="text-sm sm:text-base font-black text-white flex items-center gap-2">
                <span className="w-1.5 h-4 bg-[#facc15] inline-block" />
                <span>سلاح</span>
              </h3>
              <div className="flex items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: 'الكل' },
                    { id: 'sniper', label: 'قناص' },
                    { id: 'short', label: 'قصير المدى' },
                    { id: 'long', label: 'بعيد المدى' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      playUiTone('select', sfxEnabled);
                      setWeaponTab(t.id);
                    }}
                    className={`px-3 py-1.5 rounded text-xs font-bold border transition-colors cursor-pointer ${
                      weaponTab === t.id
                        ? 'bg-[#38bdf8]/25 border-[#7dd3fc] text-white'
                        : 'bg-[#1a202c]/80 border-white/15 text-white/75 hover:text-white'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
              {filteredWeapons.map((w) => {
                const owned = ownedShopWeaponIds.includes(w.id);
                const equipped = equippedShopWeaponId === w.id;
                const isSelected = selected?.kind === 'weapon' && selected.item.id === w.id;
                const canAfford = coins >= w.price || owned;
                const isFrost = w.id === 'awm' || w.id === 'ump' || w.id === 'woodpecker';
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => {
                      playUiTone('select', sfxEnabled);
                      if (isSelected && canAfford) {
                        handleConfirmPurchase();
                      } else {
                        setSelected({ kind: 'weapon', item: w });
                      }
                    }}
                    className={`relative min-h-[108px] sm:min-h-[126px] rounded-md border px-3 py-2 text-right flex flex-col justify-between overflow-hidden transition-all active:scale-[0.97] cursor-pointer ${
                      isSelected
                        ? 'border-[#bae6fd] shadow-[inset_0_0_20px_rgba(125,211,252,0.5)]'
                        : equipped
                          ? 'border-[#facc15]'
                          : canAfford
                            ? 'border-white/25 hover:border-white/55'
                            : 'border-white/10 opacity-60'
                    }`}
                    style={{
                      background: isSelected
                        ? 'linear-gradient(135deg, rgba(165,212,245,0.88) 0%, rgba(72,126,188,0.82) 55%, rgba(30,50,90,0.92) 100%)'
                        : isFrost
                          ? 'linear-gradient(135deg, rgba(64,104,150,0.72) 0%, rgba(28,38,56,0.92) 100%)'
                          : 'linear-gradient(180deg, rgba(34,40,52,0.92) 0%, rgba(19,23,31,0.96) 100%)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-1 z-10">
                      <span className="text-xs sm:text-sm font-black text-white truncate drop-shadow">
                        {w.nameEn}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {isFrost && <Snowflake className="w-3.5 h-3.5 text-[#bae6fd]" />}
                        {w.builtinScope && (
                          <span className="px-1.5 py-0.5 rounded bg-sky-500/85 text-[10px] font-black text-white">
                            {w.builtinScope}
                          </span>
                        )}
                        {equipped && (
                          <span className="w-4 h-4 rounded-full bg-[#facc15] text-black flex items-center justify-center">
                            <Check className="w-3 h-3 stroke-[3]" />
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="absolute inset-x-3 top-6 bottom-6 flex items-center justify-center">
                      <WeaponThumb catalogId={w.catalogId} alt={w.nameEn} />
                    </div>

                    <div className="flex items-center justify-between z-10">
                      <span className="text-[11px] font-bold text-white/75">
                        {w.armorPenPct > 0 ? `AP ${w.armorPenPct}%` : `DMG ${w.damage}`}
                      </span>
                      <span
                        className={`text-xs sm:text-sm font-black font-mono flex items-center gap-1 drop-shadow ${
                          owned ? 'text-emerald-300' : canAfford ? 'text-white' : 'text-red-400'
                        }`}
                      >
                        {owned ? (
                          'مجهّز'
                        ) : (
                          <>
                            <span>{w.price}</span>
                            <span className="w-4 h-4 rounded-full bg-white text-[#101520] text-[9px] font-black inline-flex items-center justify-center">
                              $
                            </span>
                          </>
                        )}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* SECTION: الدرع (3-column wide cards matching Free Fire CS) */}
          <section>
            <h3 className="text-sm sm:text-base font-black text-white flex items-center gap-2 mb-2.5">
              <span className="w-1.5 h-4 bg-[#facc15] inline-block" />
              <span>الدرع</span>
              <span className="text-xs text-white/65 font-mono mr-auto">
                H Lv{helmetLevel} · V Lv{vestLevel} · B Lv{backpackLevel}
              </span>
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {ARMOR_AND_BACKPACK_ITEMS.slice(0, 6).map((item) => {
                const current =
                  item.kind === 'helmet'
                    ? helmetLevel
                    : item.kind === 'vest'
                      ? vestLevel
                      : backpackLevel;
                const owned = current >= item.level;
                const isSelected = selected?.kind === 'armor' && selected.item.id === item.id;
                const canAfford = coins >= item.price && !owned;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      playUiTone('select', sfxEnabled);
                      if (isSelected && canAfford) {
                        handleConfirmPurchase();
                      } else {
                        setSelected({ kind: 'armor', item });
                      }
                    }}
                    className={`relative min-h-[100px] sm:min-h-[112px] rounded-md border px-3 py-2 text-right flex flex-col justify-between transition-all active:scale-95 cursor-pointer ${
                      isSelected
                        ? 'border-[#bae6fd] bg-[#2a4a75]/80'
                        : owned
                          ? 'border-emerald-400/50 bg-emerald-950/35'
                          : 'border-white/25 bg-[#1a202c]/90 hover:border-white/50'
                    }`}
                  >
                    <div className="text-xs sm:text-sm font-black text-white truncate">{item.nameAr}</div>
                    <div className="flex items-center justify-center">
                      <Shield
                        className={`w-9 h-9 ${
                          item.kind === 'helmet' ? 'text-sky-300' : 'text-amber-300'
                        }`}
                      />
                    </div>
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="text-white/70">
                        {item.mitigationPct ? `${item.mitigationPct}%` : `+${item.capacity ?? 0}`}
                      </span>
                      <span className={`font-mono ${owned ? 'text-emerald-300' : 'text-white'}`}>
                        {owned ? '✓' : item.price}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* SECTION: قنبلة يدوية والأدوات (4-column wide cards with 0/3 quotas) */}
          <section>
            <h3 className="text-sm sm:text-base font-black text-white flex items-center gap-2 mb-2.5">
              <span className="w-1.5 h-4 bg-[#facc15] inline-block" />
              <span>قنبلة يدوية والأدوات</span>
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {SHOP_TOOLS_ITEMS.map((tool) => {
                const isGloo = tool.id === 'gloo_wall';
                const count = isGloo ? glooCharges : (toolCounts[tool.id] ?? 0);
                const quota = isGloo ? (unlimitedGloo ? 99 : 4) : tool.id === 'medkit' ? 3 : 1;
                const isGlooMaxed = isGloo && !unlimitedGloo && glooCharges >= 4;
                const isSelected = selected?.kind === 'tool' && selected.id === tool.id;
                const canAfford = coins >= tool.price && !isGlooMaxed;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => {
                      playUiTone('select', sfxEnabled);
                      if (isSelected && canAfford) {
                        handleConfirmPurchase();
                      } else {
                        setSelected({ kind: 'tool', id: tool.id, nameAr: tool.nameAr, price: tool.price });
                      }
                    }}
                    className={`relative min-h-[96px] sm:min-h-[108px] rounded-md border px-3 py-2 text-right flex flex-col justify-between transition-all active:scale-95 cursor-pointer ${
                      isSelected
                        ? 'border-[#bae6fd] bg-[#2a4a75]/80'
                        : canAfford
                          ? 'border-white/25 bg-[#1a202c]/90 hover:border-white/50'
                          : 'border-white/10 bg-[#141822]/75 opacity-55'
                    }`}
                  >
                    <div className="text-xs font-black text-white truncate">{tool.nameAr}</div>
                    <div className="flex items-center justify-center">
                      <ToolIcon icon={tool.icon} color={tool.accentHex} />
                    </div>
                    <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                      <span className="text-white/75">
                        {isGloo && unlimitedGloo ? '∞' : `${count}/${quota}`}
                      </span>
                      <span className={`font-black ${isGlooMaxed ? 'text-emerald-300' : 'text-white'}`}>
                        {isGlooMaxed ? 'مكتمل' : tool.price}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* SECTION: أسلحة نادرة (Lobby-Store gated) */}
          <section>
            <h3 className="text-sm sm:text-base font-black text-white flex items-center gap-2 mb-2.5">
              <span className="w-1.5 h-4 bg-[#facc15] inline-block" />
              <Sparkles className="w-4 h-4 text-[#facc15]" />
              <span>أسلحة نادرة</span>
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {rareWeapons.map((w) => {
                const unlockedInLobby = ownedLobbyWeapons.includes(w.catalogId);
                return (
                  <button
                    key={`rare_${w.id}`}
                    type="button"
                    disabled={!unlockedInLobby || coins < w.price}
                    onClick={() => {
                      playUiTone('buy', sfxEnabled);
                      onBuyWeapon(w);
                    }}
                    className={`relative min-h-[104px] sm:min-h-[118px] rounded-md border px-3 py-2 text-right flex flex-col justify-between ${
                      !unlockedInLobby
                        ? 'border-white/15 bg-[#121622]/85 opacity-60 cursor-not-allowed'
                        : 'border-[#facc15]/55 bg-[#2a2210]/70 hover:border-[#facc15] cursor-pointer'
                    }`}
                  >
                    <div className="text-xs font-black text-amber-100 truncate z-10">{w.nameEn}</div>
                    <div className="absolute inset-x-3 top-6 bottom-6 flex items-center justify-center">
                      <WeaponThumb catalogId={w.catalogId} alt={w.nameEn} />
                      {!unlockedInLobby && (
                        <div className="absolute inset-0 bg-black/55 flex items-center justify-center rounded">
                          <Lock className="w-5 h-5 text-white/80" />
                        </div>
                      )}
                    </div>
                    <div className="text-xs font-bold text-amber-200 z-10">
                      {unlockedInLobby ? `${w.price} $` : 'مقفل'}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Attachments, Vending & Loadout */}
          <section className="pb-2 space-y-3">
            <div>
              <h4 className="text-sm font-black text-white flex items-center gap-2 mb-2">
                <span className="w-1.5 h-3.5 bg-[#facc15] inline-block" />
                <span>إضافات وماكينة البيع</span>
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[...SHOP_ATTACHMENTS.slice(0, 4), ...SHOP_SPECIAL_MODS.slice(0, 2), ...VENDING_MACHINE_ITEMS.slice(0, 2)].map((it) => (
                  <button
                    key={it.id}
                    type="button"
                    disabled={coins < it.price}
                    onClick={() => {
                      playUiTone('buy', sfxEnabled);
                      onBuyTool(it.id, it.price);
                    }}
                    className="rounded-md border border-white/15 bg-[#1a202c]/85 px-3 py-2 text-right hover:border-[#facc15]/60 disabled:opacity-45 cursor-pointer"
                  >
                    <div className="text-xs font-bold text-white truncate">{it.nameAr}</div>
                    <div className="text-xs font-mono text-[#facc15]">{it.price}</div>
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <h4 className="text-sm font-black text-white flex items-center gap-2">
                  <span className="w-1.5 h-3.5 bg-[#facc15] inline-block" />
                  <span>العتاد (Loadout)</span>
                </h4>
                <span className="text-xs text-[#facc15] font-bold">
                  {selectedLoadoutIds.length} / 2
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {LOADOUT_8_ITEMS.map((l) => {
                  const active = selectedLoadoutIds.includes(l.id);
                  return (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => toggleLoadoutId(l.id)}
                      className={`rounded-md border px-3 py-2 text-right cursor-pointer ${
                        active
                          ? 'bg-[#facc15]/20 border-[#facc15] text-[#fef08a]'
                          : 'bg-[#1a202c]/80 border-white/15 text-white/75'
                      }`}
                    >
                      <div className="text-xs font-bold truncate">{l.nameAr}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        </div>

        {/* Bottom Clash Squad Shop Footer (Gold coins + Undo + Buy button) */}
        <div className="px-4 py-3 border-t border-white/25 bg-[#0d111a]/95 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="flex items-center gap-2 px-4 py-2 rounded-md bg-[#181f2c] border border-[#facc15]/45 text-[#facc15] text-base sm:text-lg font-black font-mono tabular-nums">
              <span className="w-5 h-5 rounded-full bg-[#facc15] text-[#101520] text-xs font-black inline-flex items-center justify-center">
                $
              </span>
              <span>{coins}</span>
            </div>
            <div className="hidden sm:flex items-center gap-2 text-xs text-white/75 font-mono tabular-nums">
              <span className="text-emerald-300">الفوز +{nextRoundWinCoins}$</span>
              <span aria-hidden="true">·</span>
              <span className="text-amber-300">الخسارة +{nextRoundLossCoins}$</span>
            </div>
            <button
              type="button"
              onClick={() => {
                playUiTone('close', sfxEnabled);
                setSelected(null);
              }}
              aria-label="تراجع"
              className="w-14 h-11 rounded-md bg-[#272f3f] hover:bg-[#333e54] border border-white/25 flex items-center justify-center text-white/90 active:scale-95 cursor-pointer"
            >
              <Undo2 className="w-5 h-5" />
            </button>
          </div>

          <button
            type="button"
            disabled={!canBuySelected}
            onClick={handleConfirmPurchase}
            className={`min-w-[180px] h-11 px-8 rounded-md text-sm sm:text-base font-black tracking-wide transition-all active:scale-95 border cursor-pointer ${
              canBuySelected
                ? 'bg-gradient-to-b from-[#fde047] to-[#eab308] text-[#090d16] border-[#fef9c3] shadow-[0_0_16px_rgba(250,204,21,0.45)]'
                : 'bg-[#2a3140] text-white/45 border-white/15 cursor-not-allowed'
            }`}
          >
            {lastPurchased && !selected ? `تم شراء ${lastPurchased}` : selected ? 'شراء' : 'اختر'}
          </button>
        </div>
      </div>

      {/* Right-Side Mini Perk Buff Toast (wide screens only so it never overlaps enlarged shop) */}
      <div
        dir="rtl"
        className="hidden xl:block fixed top-[5.8rem] right-3 z-35 w-44 rounded bg-[#0c1220]/86 border border-[#38bdf8]/45 px-2.5 py-2 pointer-events-none shadow-lg"
      >
        <div className="flex items-center justify-between text-[11px] font-black text-white">
          <span>{perkObj.nameAr}</span>
          <perkObj.Icon className="w-4 h-4" style={{ color: perkObj.color }} />
        </div>
        <div className="text-[9.5px] text-white/75 leading-tight mt-0.5">{perkObj.descAr}</div>
      </div>
    </>
  );
});
