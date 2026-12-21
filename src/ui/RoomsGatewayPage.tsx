import { ArrowLeft, ArrowRight, DoorOpen, Loader2, Search, Server, Wifi, WifiOff } from 'lucide-react';
import { Language, NetworkInfoResponse } from '../types/lobby';

interface RoomsGatewayPageProps {
  lang: Language;
  lanState: 'checking' | 'connected' | 'offline';
  networkInfo: NetworkInfoResponse | null;
  autoStatusText: string | null;
  onCreateRoom: () => void;
  onAutoEnter: () => void;
  onJoinBrowser: () => void;
  onBack: () => void;
}

export function RoomsGatewayPage({
  lang,
  lanState,
  networkInfo,
  autoStatusText,
  onCreateRoom,
  onAutoEnter,
  onJoinBrowser,
  onBack,
}: RoomsGatewayPageProps) {
  const isAr = lang === 'ar';
  const BackIcon = isAr ? ArrowRight : ArrowLeft;

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col bg-[#050506]"
      dir={isAr ? 'rtl' : 'ltr'}
    >
      {/* Header */}
      <div className="px-4 sm:px-6 py-3.5 border-b border-[#8c6d1f]/40 bg-[#0b0b0d] flex items-center justify-between gap-3 shrink-0 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="rg-btn-dark h-10 px-3.5 rounded-xl flex items-center gap-1.5 text-xs font-extrabold cursor-pointer shrink-0 hover:border-[#f2cf66]"
          >
            <BackIcon className="w-4 h-4 text-[#d4af37]" />
            <span>{isAr ? 'رجوع' : 'Back'}</span>
          </button>
          <div className="min-w-0">
            <h1 className="text-base sm:text-xl font-extrabold text-white truncate">
              {isAr ? 'الغرف المحلية' : 'Local Rooms'}
            </h1>
            <p className="text-[11px] text-[#949494] truncate">
              {isAr
                ? 'ينشئ سيرفراً تلقائياً فوراً عند بدء روم أو إنشاء غرفة إذا لم يوجد خادم'
                : 'Automatically spins up a local host server if none is running'}
            </p>
          </div>
        </div>

        <div className="rg-card rounded-xl px-3 py-1.5 flex items-center gap-2 text-xs shrink-0">
          {lanState === 'connected' ? (
            <Wifi className="w-4 h-4 text-[#d4af37]" />
          ) : lanState === 'offline' ? (
            <WifiOff className="w-4 h-4 text-[#d4af37]" />
          ) : (
            <Loader2 className="w-4 h-4 text-[#d4af37] animate-spin" />
          )}
          <span className="font-bold text-white hidden sm:inline">
            {lanState === 'connected'
              ? isAr ? 'خادم متصل' : 'Server Online'
              : lanState === 'offline'
                ? isAr ? 'استضافة تلقائية جاهزة' : 'Auto-Host Ready'
                : isAr ? 'جاري الفحص...' : 'Checking...'}
          </span>
          {networkInfo && (
            <span className="font-mono text-[10px] text-[#d4af37]" dir="ltr">
              {networkInfo.primaryIp}:{networkInfo.port}
            </span>
          )}
        </div>
      </div>

      {/* Main 3 Action Cards */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-8 flex flex-col items-center justify-center">
        <div className="w-full max-w-4xl space-y-5">
          {autoStatusText && (
            <div className="rg-panel rounded-2xl px-4 py-3 flex items-center gap-3 text-sm font-bold text-[#f2cf66]">
              <Loader2 className="w-5 h-5 text-[#d4af37] animate-spin shrink-0" />
              <span>{autoStatusText}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* 1. Create Room */}
            <button
              type="button"
              onClick={onCreateRoom}
              className="rg-panel rounded-2xl p-6 text-start flex flex-col justify-between gap-5 hover:border-[#f2cf66] transition cursor-pointer group"
            >
              <div className="space-y-3">
                <div className="w-12 h-12 rounded-xl bg-[#d4af37] text-[#050506] flex items-center justify-center">
                  <Server className="w-6 h-6" />
                </div>
                <h2 className="text-lg font-extrabold text-white group-hover:text-[#f2cf66] transition">
                  {isAr ? 'إنشاء غرفة' : 'Create Room'}
                </h2>
                <p className="text-xs text-[#d4d4d4] leading-relaxed">
                  {isAr
                    ? 'اختر الخريطة ونمط الفريق (1v1 حتى 4v4) والجولات والبوتات، وسيتم تشغيل السيرفر تلقائياً.'
                    : 'Choose map, mode (1v1 to 4v4), rounds, and bots — the host server starts automatically.'}
                </p>
              </div>
              <span className="inline-flex items-center justify-center w-full h-10 rounded-xl rg-btn-gold text-xs font-extrabold">
                {isAr ? 'فتح الإعدادات' : 'Open Setup'}
              </span>
            </button>

            {/* 2. Enter Room (Auto-Discover + Auto-Host) */}
            <button
              type="button"
              onClick={onAutoEnter}
              disabled={autoStatusText !== null}
              className="rg-panel rounded-2xl p-6 text-start flex flex-col justify-between gap-5 hover:border-[#f2cf66] transition cursor-pointer group disabled:opacity-65"
            >
              <div className="space-y-3">
                <div className="w-12 h-12 rounded-xl bg-[#1c1c21] border border-[#d4af37] text-[#d4af37] flex items-center justify-center">
                  <DoorOpen className="w-6 h-6" />
                </div>
                <h2 className="text-lg font-extrabold text-white group-hover:text-[#f2cf66] transition">
                  {isAr ? 'بدء سريع' : 'Quick Start'}
                </h2>
                <p className="text-xs text-[#d4d4d4] leading-relaxed">
                  {isAr
                    ? 'يدخل أول غرفة متاحة فوراً، وإذا لم توجد أي غرفة أو سيرفر ينشئ سيرفراً وغرفة تلقائياً.'
                    : 'Joins the first open room immediately, or auto-creates a server & room if none exist.'}
                </p>
              </div>
              <span className="inline-flex items-center justify-center w-full h-10 rounded-xl rg-btn-dark text-xs font-extrabold text-[#f2cf66]">
                {isAr ? 'تشغيل ودخول فوري' : 'Auto Start & Join'}
              </span>
            </button>

            {/* 3. Join Room Browser */}
            <button
              type="button"
              onClick={onJoinBrowser}
              className="rg-panel rounded-2xl p-6 text-start flex flex-col justify-between gap-5 hover:border-[#f2cf66] transition cursor-pointer group"
            >
              <div className="space-y-3">
                <div className="w-12 h-12 rounded-xl bg-[#1c1c21] border border-white/40 text-white flex items-center justify-center">
                  <Search className="w-6 h-6" />
                </div>
                <h2 className="text-lg font-extrabold text-white group-hover:text-[#f2cf66] transition">
                  {isAr ? 'الانضمام لغرفة' : 'Join Room'}
                </h2>
                <p className="text-xs text-[#d4d4d4] leading-relaxed">
                  {isAr
                    ? 'استعرض الغرف المكتشفة فعلياً مع تفاصيل المضيف والخريطة والنمط أو اتصل يدوياً عبر IP والمنفذ.'
                    : 'Browse real discovered rooms with full details, or connect manually via Host IP & Port.'}
                </p>
              </div>
              <span className="inline-flex items-center justify-center w-full h-10 rounded-xl rg-btn-dark text-xs font-extrabold">
                {isAr ? 'تصفح الغرف' : 'Browse Rooms'}
              </span>
            </button>
          </div>

          {networkInfo && (
            <div className="rg-card rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#d4d4d4]">
              <span>
                {networkInfo.udpDiscoveryActive
                  ? isAr
                    ? `بث اكتشاف UDP نشط على المنفذ ${networkInfo.udpPort}`
                    : `UDP Discovery active on port ${networkInfo.udpPort}`
                  : isAr
                    ? 'اكتشاف HTTP/WebSocket المحلي نشط على المنفذ 3000'
                    : 'Local HTTP/WebSocket discovery active on port 3000'}
              </span>
              <span className="font-mono text-[#d4af37]">
                {isAr ? 'الغرف النشطة الآن' : 'Active rooms'}: {networkInfo.activeRoomCount}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
