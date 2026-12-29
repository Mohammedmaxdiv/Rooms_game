import { useState } from 'react';
import {
  Backpack,
  Check,
  ChevronDown,
  Coins,
  Crosshair,
  Crown,
  Diamond,
  DoorOpen,
  Gift,
  LogOut,
  Play,
  RotateCcw,
  Settings,
  ShoppingCart,
  Sliders,
  Target,
  Trophy,
  User,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import { calculateLevelFromXp } from '../../data/progression';
import {
  CharacterDef,
  GameMode,
  Language,
  LobbyScreen,
  MapId,
  NetworkInfoResponse,
  PlayerProfile,
} from '../../shared/types/lobby';
import { MAP_DEFS, MAP_LIST } from '../maps/mapDefs';
import { OperatorGlyph } from '../player/OperatorGlyph';
import { playUiTone } from '../audio/uiAudio';

interface MainLobbyOverlayProps {
  profile: PlayerProfile;
  activeCharacter: CharacterDef;
  selectedMapId: MapId;
  selectedMode: GameMode;
  lang: Language;
  lanState: 'checking' | 'connected' | 'offline';
  networkInfo: NetworkInfoResponse | null;
  creatingRoom?: boolean;
  onSelectMap: (mapId: MapId) => void;
  onSelectMode: (mode: GameMode) => void;
  onStartRoom: () => void;
  onJoinRoom: () => void;
  onOpenRoomSettings: () => void;
  onNavigate: (target: LobbyScreen) => void;
  onOpenCustomize: () => void;
  onResetView: () => void;
  sfxEnabled?: boolean;
}

const MODE_OPTIONS: GameMode[] = ['1v1', '2v2', '3v3', '4v4'];

/**
 * Unified single-page tactical Lobby:
 * - Full selected room interior visible behind the 3D hero
 * - Shop button REMOVED from left side rail and placed ONLY in the fixed bottom bar
 * - Right side vertical stack (top → bottom): Room Selector ("اختيار الروم") → Start Room ("بدء الروم") → Join Room ("دخول روم")
 * - Clicking "اختيار الروم" opens an in-lobby overlay showing all 5 rooms with real 3D interior photos
 */
export function MainLobbyOverlay({
  profile,
  activeCharacter,
  selectedMapId,
  selectedMode,
  lang,
  lanState,
  networkInfo,
  creatingRoom = false,
  onSelectMap,
  onSelectMode,
  onStartRoom,
  onJoinRoom,
  onOpenRoomSettings,
  onNavigate,
  onOpenCustomize,
  onResetView,
  sfxEnabled = true,
}: MainLobbyOverlayProps) {
  const isAr = lang === 'ar';
  const levelInfo = calculateLevelFromXp(profile.totalXp);
  const [roomPickerOpen, setRoomPickerOpen] = useState(false);

  const selectedMap = MAP_DEFS[selectedMapId] ?? MAP_LIST[0];

  // Shop ('store') intentionally REMOVED from the side rail — lives ONLY in the fixed bottom bar
  const leftRailItems = [
    {
      id: 'missions' as const,
      label: isAr ? 'المهام اليومية' : 'MISSIONS',
      icon: <Target className="w-4 h-4 text-[#34d399]" />,
      action: () => onNavigate('missions'),
    },
    {
      id: 'rewards' as const,
      label: isAr ? 'المكافآت' : 'REWARDS',
      icon: <Gift className="w-4 h-4 text-[#38bdf8]" />,
      action: () => onNavigate('rewards'),
    },
    {
      id: 'customize' as const,
      label: isAr ? 'تخصيص' : 'CUSTOMIZE',
      icon: <Sliders className="w-4 h-4 text-[#f2cf66]" />,
      action: onOpenCustomize,
    },
    {
      id: 'inventory' as const,
      label: isAr ? 'المخزون' : 'VAULT',
      icon: <Backpack className="w-4 h-4 text-white" />,
      action: () => onNavigate('inventory'),
    },
    {
      id: 'stats' as const,
      label: isAr ? 'الإحصائيات' : 'STATS',
      icon: <Trophy className="w-4 h-4 text-white" />,
      action: () => onNavigate('stats'),
    },
    {
      id: 'profile' as const,
      label: isAr ? 'الملف' : 'PROFILE',
      icon: <User className="w-4 h-4 text-white" />,
      action: () => onNavigate('profile'),
    },
  ];

  // Fixed bottom bar — Shop ("المتجر") lives EXCLUSIVELY here, always clear & visible
  const bottomTabs = [
    {
      id: 'store',
      label: isAr ? 'المتجر' : 'SHOP',
      icon: <ShoppingCart className="w-4 h-4 text-[#fbbf24]" />,
      highlight: true,
      action: () => onNavigate('store'),
    },
    {
      id: 'inventory',
      label: isAr ? 'المخزون' : 'VAULT',
      icon: <Backpack className="w-4 h-4 text-white" />,
      highlight: false,
      action: () => onNavigate('inventory'),
    },
    {
      id: 'customize',
      label: isAr ? 'الأسلحة' : 'WEAPON',
      icon: <Crosshair className="w-4 h-4 text-[#f2cf66]" />,
      highlight: false,
      action: onOpenCustomize,
    },
    {
      id: 'characters',
      label: isAr ? 'الشخصيات' : 'HEROES',
      icon: <Users className="w-4 h-4 text-white" />,
      highlight: false,
      action: () => onNavigate('characters'),
    },
    {
      id: 'settings',
      label: isAr ? 'الإعدادات' : 'SETTINGS',
      icon: <Settings className="w-4 h-4 text-white" />,
      highlight: false,
      action: () => onNavigate('settings'),
    },
  ];

  return (
    <div
      className="fixed inset-0 z-10 flex flex-col justify-between pointer-events-none select-none"
      dir="ltr"
    >
      {/* 1. TOP BAR */}
      <header className="h-9 sm:h-10 px-2.5 sm:px-4 bg-[#070916]/78 border-b border-[#3b82f6]/30 flex items-center justify-between gap-2 pointer-events-auto shrink-0">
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
              onClick={() => onNavigate('characters')}
              className="hidden sm:flex px-2 h-6 bg-[#0b1024]/82 border border-[#8b5cf6]/45 hover:border-[#fbbf24] items-center text-[10px] font-bold text-[#fbbf24] cursor-pointer rounded"
            >
              {isAr ? activeCharacter.nameAr : activeCharacter.nameEn}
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
              className="w-6 h-6 sm:w-7 sm:h-7 flex items-center justify-center text-white/75 hover:text-[#fbbf24] cursor-pointer"
              title={isAr ? 'مباراة سريعة ضد البوتات' : 'Quick Bots Match'}
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* 2. MIDDLE STAGE: Center stays wide open so the full Room & Hero shine clearly */}
      <div className="flex-1 min-h-0 flex items-center justify-between px-2.5 sm:px-4 py-1 relative">
        {/* Left Vertical Menu Rail (NO Shop here!) */}
        <nav
          aria-label={isAr ? 'القائمة الرئيسية' : 'Main Menu'}
          className="flex flex-col gap-1 pointer-events-auto"
          data-testid="lobby-left-rail"
        >
          {leftRailItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={item.action}
              className="h-7 sm:h-8 w-[104px] sm:w-[126px] px-2 flex items-center gap-1.5 border bg-[#0b1024]/78 border-[#3b82f6]/35 hover:border-[#60a5fa] text-white cursor-pointer transition-colors rounded"
            >
              {item.icon}
              <span className="text-[10px] sm:text-[11px] font-extrabold tracking-wide truncate">
                {item.label}
              </span>
            </button>
          ))}
        </nav>

        {/* Right Vertical Room Stack:
            1. Top: Room Type Selector ("اختيار الروم") with real interior preview
            2. Middle: Start Room ("بدء الروم")
            3. Bottom: Join Room ("دخول روم") */}
        <div
          className="flex flex-col items-stretch gap-1.5 w-[166px] sm:w-[196px] pointer-events-auto"
          dir={isAr ? 'rtl' : 'ltr'}
          data-testid="lobby-room-stack"
        >
          {/* 1. Room Type Selector (directly ABOVE "بدء الروم") */}
          <button
            type="button"
            data-testid="btn-lobby-room-picker"
            onClick={() => {
              playUiTone('open', sfxEnabled);
              setRoomPickerOpen(true);
            }}
            className="w-full rounded-lg overflow-hidden border border-[#fbbf24]/75 bg-[#0b1024]/88 hover:border-[#fde68a] transition-colors cursor-pointer text-start shadow-[0_6px_20px_rgba(0,0,0,0.45)]"
          >
            <div className="relative h-14 sm:h-16 w-full bg-[#070916] overflow-hidden">
              <img
                src={`/assets/maps/${selectedMap.id}.jpg`}
                alt={isAr ? selectedMap.nameAr : selectedMap.nameEn}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#070916]/90 via-transparent to-[#070916]/40" />
              <span className="absolute top-1 start-1.5 px-1.5 py-0.5 rounded bg-[#070916]/85 border border-[#fbbf24]/60 text-[8px] sm:text-[9px] font-black text-[#fbbf24] leading-none">
                {selectedMode}
              </span>
              <span className="absolute top-1 end-1.5 text-[8px] sm:text-[9px] font-black text-white/90 bg-[#070916]/75 px-1.5 py-0.5 rounded leading-none">
                {isAr ? 'اختيار الروم' : 'SELECT ROOM'}
              </span>
            </div>
            <div className="px-2 py-1 flex items-center justify-between gap-1">
              <span className="text-[11px] font-black text-white truncate">
                {isAr ? selectedMap.nameAr : selectedMap.nameEn}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-[#fbbf24] shrink-0" />
            </div>
          </button>

          {/* 2. Start Room ("بدء الروم") */}
          <div className="flex items-stretch gap-1">
            <button
              type="button"
              data-testid="btn-lobby-start"
              disabled={creatingRoom}
              onClick={onStartRoom}
              className="flex-1 h-9 sm:h-10 px-2 bg-gradient-to-b from-[#fcd34d] via-[#f59e0b] to-[#d97706] hover:brightness-110 disabled:opacity-60 border-2 border-[#fde68a]/85 text-[#070916] font-display text-xs sm:text-sm font-black tracking-wide flex items-center justify-center gap-1.5 cursor-pointer rounded-lg shadow-[0_0_18px_rgba(245,158,11,0.35)]"
            >
              <Play className="w-3.5 h-3.5 fill-current shrink-0" />
              <span>{creatingRoom ? (isAr ? 'جاري الإنشاء...' : 'CREATING...') : isAr ? 'بدء الروم' : 'START ROOM'}</span>
            </button>
            <button
              type="button"
              data-testid="btn-lobby-room-settings"
              onClick={onOpenRoomSettings}
              className="w-9 sm:w-10 h-9 sm:h-10 bg-[#0b1024]/90 border border-[#3b82f6]/55 hover:border-[#fbbf24] flex items-center justify-center text-[#fbbf24] cursor-pointer rounded-lg shrink-0"
              title={isAr ? 'إعدادات الروم المتقدمة' : 'Room Settings'}
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>

          {/* 3. Join Room ("دخول روم") — directly BELOW "بدء الروم" */}
          <button
            type="button"
            data-testid="btn-lobby-join"
            onClick={onJoinRoom}
            className="w-full h-8 sm:h-9 px-3 bg-[#0b1024]/90 border border-[#38bdf8]/65 hover:border-[#fbbf24] hover:bg-[#101a3a] text-white text-[11px] sm:text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer rounded-lg"
          >
            <DoorOpen className="w-3.5 h-3.5 text-[#38bdf8] shrink-0" />
            <span>{isAr ? 'دخول روم' : 'JOIN ROOM'}</span>
          </button>
        </div>
      </div>

      {/* 3. BOTTOM AREA: Fixed Bottom Bar containing Shop ("المتجر") ONLY here */}
      <div className="px-2.5 sm:px-4 pb-[max(0.25rem,env(safe-area-inset-bottom))] flex items-stretch gap-2 pointer-events-auto shrink-0">
        <div
          className="flex-1 min-w-0 h-10 sm:h-11 bg-[#0b1024]/92 border border-[#3b82f6]/40 flex items-stretch overflow-hidden rounded-lg shadow-[0_6px_24px_rgba(0,0,0,0.45)]"
          data-testid="lobby-bottom-bar"
        >
          {/* Brand Monogram Tile */}
          <div className="w-9 sm:w-11 bg-[#121938] border-r border-[#fbbf24]/60 flex items-center justify-center shrink-0">
            <span className="font-display text-xs sm:text-sm font-black italic text-[#fbbf24] leading-none">
              RG
            </span>
          </div>

          <div className="flex-1 grid grid-cols-5 divide-x divide-[#3b82f6]/20">
            {bottomTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                data-testid={`lobby-bottom-${tab.id}`}
                onClick={tab.action}
                className={`px-1 sm:px-2 flex items-center justify-center gap-1 text-[10px] sm:text-[11px] font-black tracking-tight sm:tracking-wide cursor-pointer min-w-0 whitespace-nowrap transition-colors ${
                  tab.highlight
                    ? 'bg-[#2a1f06]/90 text-[#fbbf24] hover:bg-[#3b2c09]'
                    : 'text-white hover:bg-[#1b2450]/70 hover:text-[#fbbf24]'
                }`}
              >
                <span className="shrink-0">{tab.icon}</span>
                <span className="truncate">{tab.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 4. IN-LOBBY ROOM PICKER MODAL — Shows ALL 5 Rooms with real full interior 3D photos */}
      {roomPickerOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/82 flex items-center justify-center p-2.5 sm:p-4 pointer-events-auto"
          dir={isAr ? 'rtl' : 'ltr'}
          data-testid="room-picker-modal"
        >
          <div className="w-full max-w-3xl max-h-[92vh] rounded-xl border border-[#fbbf24]/70 bg-[#080c1b] flex flex-col overflow-hidden shadow-2xl">
            <header className="h-11 px-3 sm:px-4 border-b border-white/15 bg-[#0b1024] flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <Crosshair className="w-4 h-4 text-[#fbbf24] shrink-0" />
                <h2 className="text-sm font-black text-white truncate">
                  {isAr ? 'اختيار نوع الروم' : 'Select Room'}
                </h2>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <div className="flex items-center gap-1 bg-[#070916] p-0.5 rounded-lg border border-white/15">
                  {MODE_OPTIONS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      data-testid={`picker-mode-${m}`}
                      onClick={() => onSelectMode(m)}
                      className={`px-2 py-1 rounded text-[10px] font-black cursor-pointer transition-colors ${
                        selectedMode === m
                          ? 'bg-[#fbbf24] text-[#070916]'
                          : 'text-white/80 hover:text-white'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    playUiTone('close', sfxEnabled);
                    setRoomPickerOpen(false);
                  }}
                  className="w-8 h-8 rounded bg-[#141a33] border border-white/20 flex items-center justify-center text-white hover:border-[#fbbf24] cursor-pointer"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </header>

            <div className="flex-1 overflow-y-auto p-2 sm:p-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {MAP_LIST.map((mp) => {
                  const active = mp.id === selectedMapId;
                  return (
                    <button
                      key={mp.id}
                      type="button"
                      data-testid={`room-pick-${mp.id}`}
                      onClick={() => {
                        onSelectMap(mp.id);
                        setRoomPickerOpen(false);
                      }}
                      className={`rounded-lg border overflow-hidden text-start cursor-pointer transition-all flex flex-col ${
                        active
                          ? 'border-[#fbbf24] bg-[#1b1a0c] ring-2 ring-[#fbbf24]/50'
                          : 'border-white/15 bg-[#0d1329] hover:border-[#38bdf8]/70'
                      }`}
                    >
                      <div className="relative h-20 sm:h-24 w-full bg-[#070916] overflow-hidden">
                        <img
                          src={`/assets/maps/${mp.id}.jpg`}
                          alt={isAr ? mp.nameAr : mp.nameEn}
                          className="w-full h-full object-cover"
                        />
                        {active && (
                          <span className="absolute top-1 end-1 w-5 h-5 rounded-full bg-[#fbbf24] text-[#070916] flex items-center justify-center shadow">
                            <Check className="w-3 h-3 stroke-[3]" />
                          </span>
                        )}
                      </div>
                      <div className="px-2 py-1.5 flex-1 flex flex-col justify-center gap-0.5">
                        <div className="text-[11px] font-black text-white truncate">
                          {isAr ? mp.nameAr : mp.nameEn}
                        </div>
                        <div className="text-[9px] text-[#94a3b8] truncate">
                          {isAr ? mp.subtitleAr : mp.subtitleEn}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
