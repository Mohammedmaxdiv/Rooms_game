import { ArrowLeft, ArrowRight, Loader2, Search, Server, Wifi, WifiOff } from 'lucide-react';
import { Language, NetworkInfoResponse } from '../types/lobby';

interface RoomsGatewayPageProps {
  lang: Language;
  lanState: 'checking' | 'connected' | 'offline';
  networkInfo: NetworkInfoResponse | null;
  autoStatusText: string | null;
  onCreateRoom: () => void;
  onAutoEnter?: () => void;
  onJoinBrowser: () => void;
  onBack: () => void;
}

export function RoomsGatewayPage({
  lang,
  lanState,
  networkInfo,
  autoStatusText,
  onCreateRoom,
  onJoinBrowser,
  onBack,
}: RoomsGatewayPageProps) {
  const isAr = lang === 'ar';
  const BackIcon = isAr ? ArrowRight : ArrowLeft;

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col bg-[#070916]"
      dir={isAr ? 'rtl' : 'ltr'}
    >
      {/* Compact Header */}
      <header className="px-3 sm:px-5 h-11 border-b border-white/15 bg-[#0b1024]/95 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="rg-btn-dark h-8 px-3 rounded-lg flex items-center gap-1.5 text-xs font-extrabold cursor-pointer shrink-0"
          >
            <BackIcon className="w-3.5 h-3.5 text-[#fbbf24]" />
            <span>{isAr ? 'رجوع' : 'Back'}</span>
          </button>
          <div className="min-w-0">
            <h1 className="text-sm font-black text-white truncate">
              {isAr ? 'غرف اللعب على الشبكة' : 'LAN Multiplayer Rooms'}
            </h1>
          </div>
        </div>

        <div className="rg-card rounded-lg px-2.5 py-1 flex items-center gap-2 text-[11px] shrink-0">
          {lanState === 'connected' ? (
            <Wifi className="w-3.5 h-3.5 text-[#22c55e]" />
          ) : lanState === 'offline' ? (
            <WifiOff className="w-3.5 h-3.5 text-[#fbbf24]" />
          ) : (
            <Loader2 className="w-3.5 h-3.5 text-[#fbbf24] animate-spin" />
          )}
          <span className="font-bold text-white hidden sm:inline">
            {lanState === 'connected'
              ? isAr ? 'الشبكة متصلة' : 'LAN Online'
              : lanState === 'offline'
                ? isAr ? 'استضافة الهاتف جاهزة' : 'Local Host Ready'
                : isAr ? 'جاري الفحص...' : 'Checking...'}
          </span>
          {networkInfo && (
            <span className="font-mono text-[10px] text-[#fbbf24]" dir="ltr">
              {networkInfo.primaryIp}:{networkInfo.port}
            </span>
          )}
        </div>
      </header>

      {/* Strictly 2 Side-by-Side Cards: Start Room & Join Room */}
      <main className="flex-1 overflow-y-auto px-3 sm:px-6 py-3 flex flex-col items-center justify-center">
        <div className="w-full max-w-3xl space-y-2.5">
          {autoStatusText && (
            <div className="rg-panel rounded-xl px-3.5 py-2 flex items-center gap-2.5 text-xs font-bold text-[#fbbf24]">
              <Loader2 className="w-4 h-4 text-[#fbbf24] animate-spin shrink-0" />
              <span>{autoStatusText}</span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 sm:gap-4" data-testid="gateway-two-cards">
            {/* Card 1: بدء روم (Host / Create Room on LAN + Phone) */}
            <button
              type="button"
              onClick={onCreateRoom}
              data-testid="card-start-room"
              className="rg-panel rounded-2xl p-3.5 sm:p-5 text-start flex flex-col justify-between gap-3 border border-[#fbbf24]/35 hover:border-[#fbbf24] transition cursor-pointer group"
            >
              <div className="space-y-2">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#f59e0b] to-[#fbbf24] text-[#070916] flex items-center justify-center shadow-lg">
                  <Server className="w-5 h-5" />
                </div>
                <h2 className="text-base sm:text-lg font-black text-white group-hover:text-[#fbbf24] transition">
                  {isAr ? 'بدء روم' : 'Start Room'}
                </h2>
                <p className="text-[11px] sm:text-xs text-[#cbd5e1] leading-snug">
                  {isAr
                    ? 'إنشاء غرفة جديدة على الشبكة والهاتف مع خيار قفلها بكلمة مرور.'
                    : 'Host a new LAN room on your phone & network with optional password lock.'}
                </p>
              </div>
              <span className="inline-flex items-center justify-center w-full h-9 rounded-xl rg-btn-gold text-xs font-black">
                {isAr ? 'إنشاء وبدء روم' : 'Create & Host'}
              </span>
            </button>

            {/* Card 2: دخول روم (Browse & Join LAN Rooms) */}
            <button
              type="button"
              onClick={onJoinBrowser}
              data-testid="card-join-room"
              className="rg-panel rounded-2xl p-3.5 sm:p-5 text-start flex flex-col justify-between gap-3 border border-[#3b82f6]/40 hover:border-[#3b82f6] transition cursor-pointer group"
            >
              <div className="space-y-2">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#2563eb] to-[#3b82f6] text-white flex items-center justify-center shadow-lg">
                  <Search className="w-5 h-5" />
                </div>
                <h2 className="text-base sm:text-lg font-black text-white group-hover:text-[#60a5fa] transition">
                  {isAr ? 'دخول روم' : 'Join Room'}
                </h2>
                <p className="text-[11px] sm:text-xs text-[#cbd5e1] leading-snug">
                  {isAr
                    ? 'عرض جميع الغرف المتاحة على الشبكة والدخول بكلمة المرور أو عبر IP.'
                    : 'Discover all LAN rooms on the network and join via password or IP.'}
                </p>
              </div>
              <span className="inline-flex items-center justify-center w-full h-9 rounded-xl rg-btn-blue text-xs font-black">
                {isAr ? 'عرض الغرف المتاحة' : 'Browse Rooms'}
              </span>
            </button>
          </div>

          {networkInfo && (
            <div className="rg-card rounded-xl px-3.5 py-2 flex items-center justify-between gap-2 text-[11px] text-[#cbd5e1]">
              <span>
                {networkInfo.udpDiscoveryActive
                  ? isAr
                    ? `بث اكتشاف UDP نشط على المنفذ ${networkInfo.udpPort}`
                    : `UDP Discovery active on port ${networkInfo.udpPort}`
                  : isAr
                    ? `استضافة الشبكة المحلية نشطة على ${networkInfo.primaryIp}:${networkInfo.port}`
                    : `LAN host discovery active on ${networkInfo.primaryIp}:${networkInfo.port}`}
              </span>
              <span className="font-mono font-bold text-[#fbbf24]">
                {isAr ? 'الغرف النشطة' : 'Active rooms'}: {networkInfo.activeRoomCount}
              </span>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
