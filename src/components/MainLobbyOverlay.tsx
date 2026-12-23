import {
  Backpack,
  Box,
  Coins,
  Crosshair,
  Crown,
  Diamond,
  Mail,
  RotateCcw,
  Settings,
  ShoppingCart,
  Sliders,
  Trophy,
  User,
  UserPlus,
  Users,
  Wifi,
} from 'lucide-react';
import { calculateLevelFromXp } from '../data/progression';
import { CharacterDef, Language, LobbyScreen, NetworkInfoResponse, PlayerProfile } from '../types/lobby';
import { OperatorGlyph } from './OperatorGlyph';

interface MainLobbyOverlayProps {
  profile: PlayerProfile;
  activeCharacter: CharacterDef;
  lang: Language;
  lanState: 'checking' | 'connected' | 'offline';
  networkInfo: NetworkInfoResponse | null;
  onNavigate: (target: LobbyScreen) => void;
  onOpenCustomize: () => void;
  onResetView: () => void;
}

/**
 * Landscape-only tactical lobby matching the user's attached reference layout
 * (slim top bar with profile + currencies on left and logo + utility icons on right,
 * left vertical menu rail, mid-right +ADD button, bottom hairline-divided nav dock,
 * bottom-right mode card + iconic bold Gold START button) — strictly Black / Gold / White.
 */
export function MainLobbyOverlay({
  profile,
  activeCharacter,
  lang,
  lanState,
  networkInfo,
  onNavigate,
  onOpenCustomize,
  onResetView,
}: MainLobbyOverlayProps) {
  const isAr = lang === 'ar';
  const levelInfo = calculateLevelFromXp(profile.totalXp);

  const leftRailItems = [
    {
      id: 'store' as const,
      label: isAr ? 'المتجر' : 'STORE',
      icon: <ShoppingCart className="w-4 h-4 text-[#f2cf66]" />,
      accent: true,
      action: () => onNavigate('store'),
    },
    {
      id: 'customize' as const,
      label: isAr ? 'تخصيص' : 'CUSTOMIZE',
      icon: <Sliders className="w-4 h-4 text-[#f2cf66]" />,
      accent: false,
      action: onOpenCustomize,
    },
    {
      id: 'inventory' as const,
      label: isAr ? 'المخزون' : 'VAULT',
      icon: <Backpack className="w-4 h-4 text-white" />,
      accent: false,
      action: () => onNavigate('inventory'),
    },
    {
      id: 'stats' as const,
      label: isAr ? 'الإحصائيات' : 'STATS',
      icon: <Trophy className="w-4 h-4 text-white" />,
      accent: false,
      action: () => onNavigate('stats'),
    },
    {
      id: 'profile' as const,
      label: isAr ? 'الملف' : 'PROFILE',
      icon: <User className="w-4 h-4 text-white" />,
      accent: false,
      action: () => onNavigate('profile'),
    },
  ];

  const bottomTabs = [
    {
      id: 'inventory',
      label: isAr ? 'المخزون' : 'VAULT',
      icon: <Backpack className="w-4 h-4 text-white" />,
      action: () => onNavigate('inventory'),
    },
    {
      id: 'customize',
      label: isAr ? 'الأسلحة' : 'WEAPON',
      icon: <Crosshair className="w-4 h-4 text-[#f2cf66]" />,
      action: onOpenCustomize,
    },
    {
      id: 'characters',
      label: isAr ? 'الشخصيات' : 'CHARACTER',
      icon: <Users className="w-4 h-4 text-white" />,
      action: () => onNavigate('characters'),
    },
    {
      id: 'settings',
      label: isAr ? 'الإعدادات' : 'SETTINGS',
      icon: <Settings className="w-4 h-4 text-white" />,
      action: () => onNavigate('settings'),
    },
  ];

  return (
    <div
      className="fixed inset-0 z-10 flex flex-col justify-between pointer-events-none select-none"
      dir="ltr"
    >
      {/* 1. TOP BAR — exact silhouette of both reference lobby screenshots */}
      <header className="h-10 sm:h-11 px-2.5 sm:px-4 bg-[#070709]/82 border-b border-white/15 flex items-center justify-between gap-2 pointer-events-auto shrink-0">
        {/* Left: Player Card + Real Coin & Gem Counters */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={() => onNavigate('profile')}
            className="flex items-center gap-2 bg-[#121216]/90 border border-white/25 hover:border-[#f2cf66] pe-2.5 ps-0.5 py-0.5 cursor-pointer min-w-0"
          >
            <div className="w-7 h-7 sm:w-8 sm:h-8 border border-[#f2cf66] bg-[#09090b] overflow-hidden relative shrink-0">
              <OperatorGlyph characterId={profile.avatarCharacterId} />
              <span className="absolute bottom-0 right-0 bg-[#050506]/90 px-0.5 text-[8px] font-mono font-black text-[#f2cf66] leading-tight">
                {levelInfo.level}
              </span>
            </div>
            <div className="text-left min-w-0">
              <div className="text-[11px] sm:text-xs font-extrabold text-white truncate max-w-[100px] sm:max-w-[130px] leading-tight">
                {profile.playerName}
              </div>
              <div className="mt-0.5 w-14 sm:w-20 h-[3px] bg-white/15 overflow-hidden">
                <div
                  className="h-full bg-[#f2cf66]"
                  style={{ width: `${Math.max(8, levelInfo.progressPercent)}%` }}
                />
              </div>
            </div>
          </button>

          {/* Real Stored Coins */}
          <button
            type="button"
            onClick={() => onNavigate('store')}
            className="hidden sm:flex items-center gap-1.5 text-xs font-mono font-extrabold text-white hover:text-[#f2cf66] cursor-pointer"
            title={isAr ? 'العملات' : 'Coins'}
          >
            <span className="w-4 h-4 rounded-full bg-[#d4af37] flex items-center justify-center">
              <Coins className="w-2.5 h-2.5 text-[#050506]" />
            </span>
            <span>{profile.coins}</span>
          </button>

          {/* Real Stored Gems */}
          <button
            type="button"
            onClick={() => onNavigate('store')}
            className="hidden sm:flex items-center gap-1.5 text-xs font-mono font-extrabold text-white hover:text-[#f2cf66] cursor-pointer"
            title={isAr ? 'الجواهر' : 'Gems'}
          >
            <Diamond className="w-4 h-4 text-white fill-white/85" />
            <span>{profile.gems}</span>
          </button>
        </div>

        {/* Right: Horizontal ROOM GAMES Wordmark + Utility Icons */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <div className="flex items-center gap-1 select-none">
            <Crown className="w-4 h-4 text-[#f2cf66] fill-[#f2cf66]" />
            <span className="font-display text-sm sm:text-base font-black italic tracking-wider text-white leading-none">
              ROOM
            </span>
            <span className="font-display text-sm sm:text-base font-black italic tracking-wider text-[#f2cf66] leading-none">
              GAMES
            </span>
          </div>

          <div className="h-4 w-[1px] bg-white/20 hidden sm:block" />

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onNavigate('stats')}
              className="w-7 h-7 flex items-center justify-center text-white/85 hover:text-[#f2cf66] cursor-pointer"
              title={isAr ? 'الإحصائيات' : 'Stats'}
            >
              <Trophy className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('join_rooms')}
              className="w-7 h-7 flex items-center justify-center text-white/85 hover:text-[#f2cf66] cursor-pointer"
              title={isAr ? 'الغرف المتاحة' : 'Join Rooms'}
            >
              <Users className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onResetView}
              className="w-7 h-7 flex items-center justify-center text-white/85 hover:text-[#f2cf66] cursor-pointer"
              title={isAr ? 'إعادة ضبط الكاميرا' : 'Reset View'}
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="w-7 h-7 flex items-center justify-center text-white/85 hover:text-[#f2cf66] cursor-pointer"
              title={isAr ? 'الإعدادات' : 'Settings'}
            >
              <Settings className="w-4 h-4" />
            </button>
            <div
              className="w-7 h-7 flex items-center justify-center text-[#f2cf66]"
              title={
                lanState === 'connected'
                  ? networkInfo?.primaryIp ?? 'LAN Ready'
                  : 'Auto-Host Ready'
              }
            >
              <Wifi className="w-3.5 h-3.5" />
            </div>
          </div>
        </div>
      </header>

      {/* 2. MIDDLE STAGE: Center stays 100% open for the 3D Mixamo Hero */}
      <div className="flex-1 min-h-0 flex items-center justify-between px-2.5 sm:px-4 py-1.5 relative">
        {/* Left Vertical Menu Rail matching STORE / LUCK ROYALE / PASS / MISSIONS / EVENTS */}
        <nav
          aria-label={isAr ? 'القائمة الرئيسية' : 'Main Menu'}
          className="flex flex-col gap-1.5 pointer-events-auto"
        >
          {leftRailItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={item.action}
              className={`h-8 sm:h-9 w-[120px] sm:w-[148px] px-2.5 flex items-center gap-2 border cursor-pointer transition-colors ${
                item.accent
                  ? 'bg-[#1a160a]/90 border-[#d4af37]/85 hover:border-[#f2cf66] text-[#f2cf66]'
                  : 'bg-[#0b0b0e]/82 border-white/20 hover:border-[#d4af37] text-white'
              }`}
            >
              {item.icon}
              <span className="text-[11px] sm:text-xs font-extrabold tracking-wide truncate">
                {item.label}
              </span>
            </button>
          ))}
        </nav>

        {/* Mid-Right + ADD Shortcut Pill (matching both reference screenshots!) */}
        <div className="flex flex-col items-end gap-2 pointer-events-auto">
          <button
            type="button"
            onClick={() => onNavigate('join_rooms')}
            className="px-3 py-2 bg-[#0b0b0e]/82 border border-white/25 hover:border-[#f2cf66] flex flex-col items-center gap-0.5 cursor-pointer"
            title={isAr ? 'انضمام إلى غرفة' : 'Join Room'}
          >
            <UserPlus className="w-4 h-4 text-white" />
            <span className="text-[9px] font-black tracking-wider text-white">
              {isAr ? 'انضمام' : 'ADD'}
            </span>
          </button>

          {/* Subtle Mode Quick Badge showing active hero */}
          <button
            type="button"
            onClick={() => onNavigate('characters')}
            className="hidden sm:flex px-2.5 py-1 bg-[#0b0b0e]/78 border border-white/15 hover:border-[#d4af37] items-center gap-1.5 text-[10px] font-bold text-[#f2cf66] cursor-pointer"
          >
            <span>{isAr ? activeCharacter.nameAr : activeCharacter.nameEn}</span>
          </button>
        </div>
      </div>

      {/* 3. BOTTOM AREA: Utility Strip + Mode Card + Horizontal Nav Bar + Bold Gold START */}
      <div className="flex flex-col gap-1.5 pb-[max(0.25rem,env(safe-area-inset-bottom))] shrink-0">
        {/* Row above bottom dock: Developer credit / utility icons on left, Mode Card on right */}
        <div className="px-2.5 sm:px-4 flex items-end justify-between gap-2">
          {/* Bottom-Left mini icons + subtle developer credit */}
          <div className="flex items-center gap-1.5 pointer-events-auto">
            <button
              type="button"
              onClick={() => onNavigate('rooms_gateway')}
              className="w-8 h-8 bg-[#0b0b0e]/85 border border-white/20 hover:border-[#d4af37] flex items-center justify-center cursor-pointer"
              title={isAr ? 'الغرف' : 'Rooms'}
            >
              <Mail className="w-3.5 h-3.5 text-white" />
            </button>
            <div className="h-8 px-2.5 bg-[#0b0b0e]/78 border border-white/15 flex items-center gap-1.5">
              <Crown className="w-3 h-3 text-[#d4af37] fill-[#d4af37] shrink-0" />
              <span className="text-[10px] font-bold text-white/90 whitespace-nowrap">
                {isAr ? 'تطوير محمد عاصم' : 'Mohammed Asim'}
              </span>
            </div>
          </div>

          {/* Bottom-Right Mode Selector Card right above START button */}
          <button
            type="button"
            onClick={() => onNavigate('rooms_gateway')}
            className="pointer-events-auto w-[196px] sm:w-[238px] bg-[#0b0b0e]/88 border border-white/25 border-t-2 border-t-[#d4af37] hover:border-[#f2cf66] px-2.5 py-1.5 flex items-center justify-between gap-2 cursor-pointer"
          >
            <div className={isAr ? 'text-right' : 'text-left'} dir={isAr ? 'rtl' : 'ltr'}>
              <div className="text-[11px] sm:text-xs font-black tracking-wide text-[#f2cf66] uppercase leading-tight">
                {isAr ? 'الغرف المخصصة' : 'CUSTOM ROOMS'}
              </div>
              <div className="text-[10px] font-semibold text-white/80 leading-tight mt-0.5">
                {isAr ? 'الغرفة البيضاء • 2v2' : 'White Room • 2v2'}
              </div>
            </div>
            <div className="w-7 h-7 bg-[#18181d] border border-white/20 flex items-center justify-center shrink-0">
              <Crosshair className="w-4 h-4 text-white" />
            </div>
          </button>
        </div>

        {/* Iconic Bottom Horizontal Dock + Square Tile + Large Gold START CTA */}
        <div className="px-2.5 sm:px-4 flex items-stretch justify-between gap-2 pointer-events-auto">
          {/* Bottom Navigation Bar (RG | VAULT | WEAPON | CHARACTER | SETTINGS) */}
          <div className="flex-1 min-w-0 h-10 sm:h-11 bg-[#0b0b0e]/88 border border-white/20 flex items-stretch overflow-hidden">
            {/* Brand Monogram Tile matching bottom-left F crest */}
            <div className="w-10 sm:w-12 bg-[#16130a] border-r border-[#d4af37]/60 flex items-center justify-center shrink-0">
              <span className="font-display text-sm sm:text-base font-black italic text-[#f2cf66] leading-none">
                RG
              </span>
            </div>

            <div className="flex-1 grid grid-cols-4 divide-x divide-white/15">
              {bottomTabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={tab.action}
                  className="px-1.5 sm:px-3 flex items-center justify-center gap-1.5 text-[10px] sm:text-xs font-extrabold tracking-wide text-white hover:bg-white/10 hover:text-[#f2cf66] cursor-pointer min-w-0"
                >
                  {tab.icon}
                  <span className="truncate">{tab.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Square Quick-Create Icon Tile matching [1] box next to START */}
          <button
            type="button"
            onClick={() => onNavigate('create_room')}
            className="hidden sm:flex w-11 h-11 bg-[#141418]/92 border border-[#d4af37]/75 hover:border-[#f2cf66] items-center justify-center cursor-pointer shrink-0"
            title={isAr ? 'إنشاء غرفة جديدة' : 'Create Room'}
          >
            <Box className="w-5 h-5 text-[#f2cf66]" />
          </button>

          {/* Iconic Large Bold Gold Rectangular START Button */}
          <button
            type="button"
            onClick={() => onNavigate('rooms_gateway')}
            className="h-10 sm:h-11 w-[144px] sm:w-[190px] bg-gradient-to-b from-[#f6d970] via-[#e2b93b] to-[#c99b1e] hover:brightness-110 border-2 border-[#fff2b2]/80 text-[#050506] font-display text-base sm:text-xl font-black tracking-wider flex items-center justify-center cursor-pointer shrink-0 shadow-[0_0_20px_rgba(212,175,55,0.35)]"
          >
            <span>{isAr ? 'بدء روم' : 'START'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
