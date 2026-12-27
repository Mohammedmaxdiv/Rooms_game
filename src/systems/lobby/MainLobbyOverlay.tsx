import {
  Backpack,
  Box,
  Coins,
  Crosshair,
  Crown,
  Diamond,
  Gift,
  LogOut,
  Mail,
  RotateCcw,
  Settings,
  ShoppingCart,
  Sliders,
  Target,
  Trophy,
  User,
  UserPlus,
  Users,
  Wifi,
} from 'lucide-react';
import { calculateLevelFromXp } from '../../data/progression';
import { CharacterDef, Language, LobbyScreen, NetworkInfoResponse, PlayerProfile } from '../../shared/types/lobby';
import { OperatorGlyph } from '../player/OperatorGlyph';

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
      id: 'missions' as const,
      label: isAr ? 'المهام اليومية' : 'MISSIONS',
      icon: <Target className="w-4 h-4 text-[#34d399]" />,
      accent: false,
      action: () => onNavigate('missions'),
    },
    {
      id: 'rewards' as const,
      label: isAr ? 'المكافآت' : 'REWARDS',
      icon: <Gift className="w-4 h-4 text-[#38bdf8]" />,
      accent: false,
      action: () => onNavigate('rewards'),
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
      {/* 1. TOP BAR */}
      <header className="h-9 sm:h-10 px-2.5 sm:px-4 bg-[#070916]/85 border-b border-[#3b82f6]/30 flex items-center justify-between gap-2 pointer-events-auto shrink-0">
        {/* Left: Player Card + Real Coin & Gem Counters */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={() => onNavigate('profile')}
            className="flex items-center gap-1.5 bg-[#0b1024]/92 border border-[#3b82f6]/40 hover:border-[#fbbf24] pe-2 ps-0.5 py-0.5 cursor-pointer min-w-0 rounded"
          >
            <div className="w-6 h-6 sm:w-7 sm:h-7 border border-[#fbbf24] bg-[#070916] overflow-hidden relative shrink-0 rounded-sm">
              <OperatorGlyph characterId={profile.avatarCharacterId} />
              <span className="absolute bottom-0 right-0 bg-[#070916]/95 px-0.5 text-[7px] font-mono font-black text-[#fbbf24] leading-tight">
                {levelInfo.level}
              </span>
            </div>
            <div className="text-left min-w-0">
              <div className="text-[10px] sm:text-[11px] font-extrabold text-white truncate max-w-[92px] sm:max-w-[124px] leading-tight">
                {profile.playerName}
              </div>
              <div className="mt-0.5 w-12 sm:w-16 h-[2.5px] bg-white/15 overflow-hidden rounded-full">
                <div
                  className="h-full bg-[#fbbf24]"
                  style={{ width: `${Math.max(8, levelInfo.progressPercent)}%` }}
                />
              </div>
            </div>
          </button>

          {/* Real Stored Coins */}
          <button
            type="button"
            onClick={() => onNavigate('store')}
            className="flex items-center gap-1 text-[11px] font-mono font-extrabold text-white hover:text-[#fbbf24] cursor-pointer"
            title={isAr ? 'العملات' : 'Coins'}
          >
            <span className="w-3.5 h-3.5 rounded-full bg-[#f59e0b] flex items-center justify-center">
              <Coins className="w-2 h-2 text-[#070916]" />
            </span>
            <span>{profile.coins}</span>
          </button>

          {/* Real Stored Gems */}
          <button
            type="button"
            onClick={() => onNavigate('store')}
            className="flex items-center gap-1 text-[11px] font-mono font-extrabold text-white hover:text-[#60a5fa] cursor-pointer"
            title={isAr ? 'الجواهر' : 'Gems'}
          >
            <Diamond className="w-3.5 h-3.5 text-[#60a5fa] fill-[#3b82f6]/85" />
            <span>{profile.gems}</span>
          </button>
        </div>

        {/* Right: Horizontal ROOM GAMES Wordmark + Utility Icons */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          <div className="flex items-center gap-1 select-none">
            <Crown className="w-3.5 h-3.5 text-[#fbbf24] fill-[#fbbf24]" />
            <span className="font-display text-xs sm:text-sm font-black italic tracking-wider text-white leading-none">
              ROOM
            </span>
            <span className="font-display text-xs sm:text-sm font-black italic tracking-wider text-[#fbbf24] leading-none">
              GAMES
            </span>
          </div>

          <div className="h-3.5 w-[1px] bg-white/20 hidden sm:block" />

          <div className="flex items-center gap-0.5 sm:gap-1">
            <button
              type="button"
              onClick={() => onNavigate('stats')}
              className="w-6 h-6 sm:w-7 sm:h-7 flex items-center justify-center text-white/85 hover:text-[#fbbf24] cursor-pointer"
              title={isAr ? 'الإحصائيات' : 'Stats'}
            >
              <Trophy className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('join_rooms')}
              className="w-6 h-6 sm:w-7 sm:h-7 flex items-center justify-center text-white/85 hover:text-[#60a5fa] cursor-pointer"
              title={isAr ? 'الغرف المتاحة' : 'Join Rooms'}
            >
              <Users className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onResetView}
              className="w-6 h-6 sm:w-7 sm:h-7 flex items-center justify-center text-white/85 hover:text-[#fbbf24] cursor-pointer"
              title={isAr ? 'إعادة ضبط الكاميرا' : 'Reset View'}
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="w-6 h-6 sm:w-7 sm:h-7 flex items-center justify-center text-white/85 hover:text-[#fbbf24] cursor-pointer"
              title={isAr ? 'الإعدادات' : 'Settings'}
            >
              <Settings className="w-3.5 h-3.5" />
            </button>
            <div
              className="w-6 h-6 sm:w-7 sm:h-7 flex items-center justify-center text-[#38bdf8]"
              title={
                lanState === 'connected'
                  ? networkInfo?.primaryIp ?? 'LAN Ready'
                  : 'Auto-Host Ready'
              }
            >
              <Wifi className="w-3.5 h-3.5" />
            </div>
            <button
              type="button"
              onClick={() => onNavigate('modes')}
              className="w-6 h-6 sm:w-7 sm:h-7 flex items-center justify-center text-white/75 hover:text-[#f87171] cursor-pointer"
              title={isAr ? 'خروج / تبديل الطور' : 'Exit / Switch Mode'}
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* 2. MIDDLE STAGE: Center stays open for the 3D Mixamo Hero */}
      <div className="flex-1 min-h-0 flex items-center justify-between px-2.5 sm:px-4 py-1 relative">
        {/* Left Vertical Menu Rail */}
        <nav
          aria-label={isAr ? 'القائمة الرئيسية' : 'Main Menu'}
          className="flex flex-col gap-1 pointer-events-auto"
        >
          {leftRailItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={item.action}
              className={`h-7 sm:h-8 w-[108px] sm:w-[132px] px-2 flex items-center gap-1.5 border cursor-pointer transition-colors rounded ${
                item.accent
                  ? 'bg-[#1b2450]/90 border-[#fbbf24]/80 hover:border-[#fbbf24] text-[#fbbf24]'
                  : 'bg-[#0b1024]/84 border-[#3b82f6]/35 hover:border-[#60a5fa] text-white'
              }`}
            >
              {item.icon}
              <span className="text-[10px] sm:text-[11px] font-extrabold tracking-wide truncate">
                {item.label}
              </span>
            </button>
          ))}
        </nav>

        {/* Mid-Right + ADD Shortcut */}
        <div className="flex flex-col items-end gap-1.5 pointer-events-auto">
          <button
            type="button"
            onClick={() => onNavigate('join_rooms')}
            className="px-2.5 py-1.5 bg-[#0b1024]/85 border border-[#3b82f6]/45 hover:border-[#fbbf24] flex flex-col items-center gap-0.5 cursor-pointer rounded"
            title={isAr ? 'انضمام إلى غرفة' : 'Join Room'}
          >
            <UserPlus className="w-3.5 h-3.5 text-[#60a5fa]" />
            <span className="text-[9px] font-black tracking-wider text-white">
              {isAr ? 'انضمام' : 'ADD'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('characters')}
            className="hidden sm:flex px-2 py-1 bg-[#0b1024]/80 border border-[#8b5cf6]/40 hover:border-[#fbbf24] items-center gap-1 text-[10px] font-bold text-[#fbbf24] cursor-pointer rounded"
          >
            <span>{isAr ? activeCharacter.nameAr : activeCharacter.nameEn}</span>
          </button>
        </div>
      </div>

      {/* 3. BOTTOM AREA */}
      <div className="flex flex-col gap-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] shrink-0">
        {/* Row above bottom dock */}
        <div className="px-2.5 sm:px-4 flex items-end justify-between gap-2">
          <div className="flex items-center gap-1.5 pointer-events-auto">
            <button
              type="button"
              onClick={() => onNavigate('rooms_gateway')}
              className="w-7 h-7 bg-[#0b1024]/88 border border-[#3b82f6]/40 hover:border-[#fbbf24] flex items-center justify-center cursor-pointer rounded"
              title={isAr ? 'الغرف' : 'Rooms'}
            >
              <Mail className="w-3.5 h-3.5 text-white" />
            </button>
            <div className="h-7 px-2 bg-[#0b1024]/82 border border-[#3b82f6]/30 flex items-center gap-1 rounded">
              <Crown className="w-3 h-3 text-[#fbbf24] fill-[#fbbf24] shrink-0" />
              <span className="text-[10px] font-bold text-white/90 whitespace-nowrap">
                {isAr ? 'تطوير محمد عاصم' : 'Mohammed Asim'}
              </span>
            </div>
          </div>

          {/* Bottom-Right Mode Selector Card right above START button */}
          <button
            type="button"
            data-testid="btn-open-modes"
            onClick={() => onNavigate('modes')}
            className="pointer-events-auto w-[176px] sm:w-[214px] bg-[#0b1024]/90 border border-[#3b82f6]/45 border-t-2 border-t-[#fbbf24] hover:border-[#fbbf24] px-2.5 py-1 flex items-center justify-between gap-2 cursor-pointer rounded"
          >
            <div className={isAr ? 'text-right' : 'text-left'} dir={isAr ? 'rtl' : 'ltr'}>
              <div className="text-[10px] sm:text-[11px] font-black tracking-wide text-[#fbbf24] uppercase leading-tight">
                {isAr ? 'الأطوار والخرائط' : 'MODES & MAPS'}
              </div>
              <div className="text-[9px] font-semibold text-[#cbd5e1] leading-tight">
                {isAr ? 'فردي • ثنائي • سكواد • تدريب' : 'Solo • Duo • Squad • Train'}
              </div>
            </div>
            <div className="w-6 h-6 bg-[#121938] border border-[#3b82f6]/40 flex items-center justify-center shrink-0 rounded-sm">
              <Crosshair className="w-3.5 h-3.5 text-[#60a5fa]" />
            </div>
          </button>
        </div>

        {/* Compact Bottom Horizontal Dock + Square Tile + Bold Amber START */}
        <div className="px-2.5 sm:px-4 flex items-stretch justify-between gap-2 pointer-events-auto">
          <div className="flex-1 min-w-0 h-9 sm:h-10 bg-[#0b1024]/92 border border-[#3b82f6]/35 flex items-stretch overflow-hidden rounded">
            {/* Brand Monogram Tile */}
            <div className="w-9 sm:w-11 bg-[#121938] border-r border-[#fbbf24]/60 flex items-center justify-center shrink-0">
              <span className="font-display text-xs sm:text-sm font-black italic text-[#fbbf24] leading-none">
                RG
              </span>
            </div>

            <div className="flex-1 grid grid-cols-4 divide-x divide-[#3b82f6]/20">
              {bottomTabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={tab.action}
                  className="px-0.5 sm:px-2 flex items-center justify-center gap-1 text-[10px] sm:text-[11px] font-extrabold tracking-tight sm:tracking-wide text-white hover:bg-[#1b2450]/70 hover:text-[#fbbf24] cursor-pointer min-w-0 whitespace-nowrap"
                >
                  <span className="shrink-0">{tab.icon}</span>
                  <span>{tab.label}</span>
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('create_room')}
            className="hidden sm:flex w-10 h-10 bg-[#121938]/92 border border-[#3b82f6]/55 hover:border-[#fbbf24] items-center justify-center cursor-pointer shrink-0 rounded"
            title={isAr ? 'إنشاء غرفة جديدة' : 'Create Room'}
          >
            <Box className="w-4 h-4 text-[#fbbf24]" />
          </button>

          <button
            type="button"
            data-testid="btn-lobby-start"
            onClick={() => onNavigate('rooms_gateway')}
            className="h-9 sm:h-10 w-[132px] sm:w-[172px] bg-gradient-to-b from-[#fcd34d] via-[#f59e0b] to-[#d97706] hover:brightness-110 border-2 border-[#fde68a]/85 text-[#070916] font-display text-sm sm:text-lg font-black tracking-wider flex items-center justify-center cursor-pointer shrink-0 rounded shadow-[0_0_18px_rgba(245,158,11,0.35)]"
          >
            <span>{isAr ? 'لعب LAN' : 'START LAN'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
