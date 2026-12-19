import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  Eye,
  Loader2,
  Lock,
  MapPin,
  Plug,
  RefreshCw,
  Search,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import { MAPS_CATALOG } from '../data/characters';
import { discoverRooms, verifyRoomPassword } from '../network/roomClient';
import { Language, RoomSummary } from '../types/lobby';

interface JoinRoomsScreenProps {
  lang: Language;
  onJoinRoom: (
    room: RoomSummary,
    role: 'player' | 'spectator',
    password?: string,
    manualHost?: string,
    manualPort?: number,
  ) => Promise<void>;
  onCreateShortcut: () => void;
  onBack: () => void;
}

type ConnStatusKey =
  | 'searching'
  | 'found'
  | 'empty'
  | 'connecting'
  | 'connected'
  | 'failed'
  | 'host_unavailable';

export function JoinRoomsScreen({
  lang,
  onJoinRoom,
  onCreateShortcut,
  onBack,
}: JoinRoomsScreenProps) {
  const isAr = lang === 'ar';
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [statusKey, setStatusKey] = useState<ConnStatusKey>('searching');
  const [error, setError] = useState('');
  const [joiningId, setJoiningId] = useState<string | null>(null);

  const [manualHost, setManualHost] = useState('');
  const [manualPort, setManualPort] = useState('3000');
  const [activeManual, setActiveManual] = useState<{ host: string; port: number } | null>(null);

  const [passwordTarget, setPasswordTarget] = useState<{
    room: RoomSummary;
    role: 'player' | 'spectator';
  } | null>(null);
  const [passwordInput, setPasswordInput] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [checkingPass, setCheckingPass] = useState(false);

  const statusText: Record<ConnStatusKey, string> = {
    searching: isAr ? 'جاري البحث عن الغرف...' : 'Searching LAN rooms...',
    found: isAr ? 'تم العثور على غرف متاحة' : 'Rooms found on LAN',
    empty: isAr ? 'لا توجد غرف نشطة حالياً' : 'No active rooms found',
    connecting: isAr ? 'جاري الاتصال بالمضيف...' : 'Connecting to host...',
    connected: isAr ? 'تم الاتصال بنجاح' : 'Connected',
    failed: isAr ? 'فشل الاتصال' : 'Connection failed',
    host_unavailable: isAr ? 'المضيف غير متاح على هذا العنوان' : 'Host unavailable at address',
  };

  const loadRooms = useCallback(async (hostOverride?: string, portOverride?: number) => {
    setStatusKey('searching');
    setError('');
    try {
      const list = await discoverRooms(hostOverride, portOverride);
      setRooms(list);
      setStatusKey(list.length > 0 ? 'found' : 'empty');
      if (hostOverride) {
        setActiveManual({ host: hostOverride, port: portOverride || 3000 });
      } else {
        setActiveManual(null);
      }
    } catch (err) {
      setRooms([]);
      setStatusKey('host_unavailable');
      setError(
        err instanceof Error
          ? err.message
          : isAr
            ? 'تعذر الوصول إلى المضيف المحلي.'
            : 'Unable to reach local host.',
      );
    }
  }, [isAr]);

  useEffect(() => {
    void loadRooms();
  }, [loadRooms]);

  const handleManualConnect = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = manualHost.trim();
    if (!cleaned) {
      void loadRooms();
      return;
    }
    const portNum = Number.parseInt(manualPort, 10);
    void loadRooms(cleaned, Number.isFinite(portNum) ? portNum : 3000);
  };

  const handleAttemptJoin = async (room: RoomSummary, role: 'player' | 'spectator') => {
    if (room.hasPassword) {
      setPasswordTarget({ room, role });
      setPasswordInput('');
      setPasswordError('');
      return;
    }
    setJoiningId(room.id);
    setStatusKey('connecting');
    setError('');
    try {
      await onJoinRoom(room, role, '', activeManual?.host, activeManual?.port);
      setStatusKey('connected');
    } catch (err) {
      setStatusKey('failed');
      setError(
        err instanceof Error
          ? err.message
          : isAr
            ? 'فشل الاتصال بالغرفة.'
            : 'Failed to join room.',
      );
    } finally {
      setJoiningId(null);
    }
  };

  const handleSubmitPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordTarget || checkingPass) return;
    setCheckingPass(true);
    setPasswordError('');
    try {
      const valid = await verifyRoomPassword(
        passwordTarget.room.id,
        passwordInput,
        activeManual?.host,
        activeManual?.port,
      );
      if (!valid) {
        setPasswordError(isAr ? 'كلمة المرور غير صحيحة.' : 'Incorrect password.');
        setCheckingPass(false);
        return;
      }
      setStatusKey('connecting');
      await onJoinRoom(
        passwordTarget.room,
        passwordTarget.role,
        passwordInput,
        activeManual?.host,
        activeManual?.port,
      );
      setStatusKey('connected');
      setPasswordTarget(null);
    } catch (err) {
      setStatusKey('failed');
      setPasswordError(
        err instanceof Error
          ? err.message
          : isAr
            ? 'تعذر التحقق من كلمة المرور.'
            : 'Failed to verify password.',
      );
    } finally {
      setCheckingPass(false);
    }
  };

  const BackIcon = isAr ? ArrowRight : ArrowLeft;
  const loading = statusKey === 'searching';

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col bg-[#050506]"
      dir={isAr ? 'rtl' : 'ltr'}
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-[#8c6d1f]/40 bg-[#0b0b0d]">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="rg-btn-dark h-9 px-3 rounded-xl flex items-center gap-1.5 text-xs font-bold cursor-pointer shrink-0"
          >
            <BackIcon className="w-4 h-4 text-[#d4af37]" />
            <span>{isAr ? 'رجوع' : 'Back'}</span>
          </button>
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-extrabold text-white truncate">
              {isAr ? 'متصفح الغرف المحلية' : 'LAN Room Browser'}
            </h1>
            <p className="text-[11px] text-[#d4af37] font-semibold truncate">
              {statusText[statusKey]}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadRooms(activeManual?.host, activeManual?.port)}
          disabled={loading}
          className="rg-btn-gold h-9 px-3.5 rounded-xl flex items-center gap-1.5 text-xs font-extrabold cursor-pointer shrink-0 disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{isAr ? 'تحديث' : 'Refresh'}</span>
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 max-w-5xl w-full mx-auto space-y-5">
        {/* Manual IP / Port */}
        <form
          onSubmit={handleManualConnect}
          className="rg-card rounded-2xl p-3.5 flex flex-col sm:flex-row items-stretch sm:items-end gap-2.5"
        >
          <div className="flex-1">
            <label className="flex items-center gap-1.5 text-[11px] font-bold text-white mb-1">
              <Plug className="w-3.5 h-3.5 text-[#d4af37]" />
              {isAr ? 'الاتصال المباشر بعنوان المضيف (IP)' : 'Direct Host IP Connect'}
            </label>
            <input
              type="text"
              value={manualHost}
              onChange={(e) => setManualHost(e.target.value)}
              placeholder="192.168.1.10"
              className="w-full h-9 rounded-lg bg-[#050506] border border-[#8c6d1f]/50 px-3 text-xs text-white placeholder:text-[#949494] focus:outline-none focus:border-[#d4af37]"
              dir="ltr"
            />
          </div>
          <div className="w-full sm:w-28">
            <label className="block text-[11px] font-bold text-white mb-1">
              {isAr ? 'المنفذ' : 'Port'}
            </label>
            <input
              type="number"
              min={1}
              max={65535}
              value={manualPort}
              onChange={(e) => setManualPort(e.target.value)}
              className="w-full h-9 rounded-lg bg-[#050506] border border-[#8c6d1f]/50 px-3 text-xs text-white font-mono focus:outline-none focus:border-[#d4af37]"
              dir="ltr"
            />
          </div>
          <button
            type="submit"
            className="rg-btn-gold h-9 px-4 rounded-lg text-xs font-extrabold cursor-pointer shrink-0"
          >
            {isAr ? 'اتصال' : 'Connect'}
          </button>
        </form>

        {error && (
          <div className="rounded-xl bg-[#1c1c21] border border-[#d4af37] px-4 py-2.5 text-xs font-bold text-[#f2cf66]">
            {error}
          </div>
        )}

        {loading ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <Loader2 className="w-8 h-8 text-[#d4af37] animate-spin" />
            <span className="text-xs font-semibold text-[#d4d4d4]">{statusText.searching}</span>
          </div>
        ) : rooms.length === 0 ? (
          <div className="rg-card rounded-2xl p-10 text-center space-y-3">
            <Search className="w-10 h-10 text-[#949494] mx-auto" />
            <h2 className="text-base font-extrabold text-white">
              {isAr ? 'لا توجد غرف متاحة حالياً' : 'No Available Rooms'}
            </h2>
            <p className="text-xs text-[#949494] max-w-md mx-auto">
              {isAr
                ? 'تأكد أن جميع الهواتف متصلة بنفس شبكة Wi-Fi أو قم بإنشاء غرفة جديدة الآن.'
                : 'Ensure all devices are on the same Wi-Fi network, or host a new room now.'}
            </p>
            <div className="pt-2 flex items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => void loadRooms(activeManual?.host, activeManual?.port)}
                className="rg-btn-dark h-9 px-4 rounded-xl text-xs font-bold cursor-pointer"
              >
                {isAr ? 'إعادة البحث' : 'Rescan'}
              </button>
              <button
                type="button"
                onClick={onCreateShortcut}
                className="rg-btn-gold h-9 px-4 rounded-xl text-xs font-extrabold cursor-pointer"
              >
                {isAr ? 'إنشاء غرفة' : 'Create Room'}
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {rooms.map((room) => {
              const mapDef = MAPS_CATALOG.find((m) => m.id === room.mapId);
              const isFull = room.availableSlots <= 0;
              const isBusy = joiningId === room.id;

              return (
                <article
                  key={room.id}
                  className="rg-card rounded-2xl p-4 flex flex-col justify-between gap-3 hover:border-[#d4af37] transition"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-sm sm:text-base font-extrabold text-white truncate">
                          {room.name}
                        </h3>
                        <p className="text-[11px] text-[#949494] mt-0.5 truncate">
                          {isAr ? 'المضيف' : 'Host'}:{' '}
                          <span className="text-[#d4af37] font-bold">{room.hostName}</span> ·{' '}
                          <span className="font-mono text-white">{room.code}</span>
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-extrabold bg-[#050506] border border-[#8c6d1f]/60 text-[#f2cf66] shrink-0">
                        {room.hasPassword ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                        {room.hasPassword ? (isAr ? 'مقفلة' : 'Locked') : isAr ? 'مفتوحة' : 'Open'}
                      </span>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-white">
                      <span className="inline-flex items-center gap-1 rounded-lg bg-[#050506] border border-white/10 px-2 py-1 font-bold">
                        <MapPin className="w-3 h-3 text-[#d4af37]" />
                        {mapDef ? (isAr ? mapDef.nameAr : mapDef.nameEn) : room.mapId}
                      </span>
                      <span className="rounded-lg bg-[#1c1c21] border border-[#8c6d1f]/50 px-2 py-1 font-extrabold font-mono text-[#d4af37]">
                        {room.mode}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-lg bg-[#050506] border border-white/10 px-2 py-1 font-mono font-bold">
                        <Users className="w-3 h-3 text-[#d4af37]" />
                        {room.playerCount}/{room.maxPlayers}
                      </span>
                      {room.fillBots && (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-[#050506] border border-[#8c6d1f]/40 px-2 py-1 text-[#d4d4d4]">
                          <Bot className="w-3 h-3 text-[#d4af37]" />
                          {isAr ? 'بوتات' : 'Bots'}
                        </span>
                      )}
                      {room.status === 'in_match' && (
                        <span className="rounded-lg bg-[#d4af37] text-[#050506] px-2 py-1 font-extrabold">
                          {isAr ? 'جارية الآن' : 'In Match'}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={isFull || isBusy || room.status === 'in_match'}
                      onClick={() => void handleAttemptJoin(room, 'player')}
                      className="rg-btn-gold flex-1 h-9 rounded-xl disabled:opacity-40 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {isBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : isFull ? (
                        <span>{isAr ? 'الغرفة ممتلئة' : 'Room Full'}</span>
                      ) : (
                        <span>{isAr ? 'انضمام' : 'Join'}</span>
                      )}
                    </button>
                    {room.allowSpectators && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleAttemptJoin(room, 'spectator')}
                        className="rg-btn-dark h-9 px-3 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5 text-[#d4af37]" />
                        <span>{isAr ? 'مشاهدة' : 'Watch'}</span>
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Password Prompt */}
      {passwordTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85">
          <form
            onSubmit={handleSubmitPassword}
            className="rg-panel w-full max-w-sm rounded-2xl p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-white">
                {isAr ? 'كلمة مرور الغرفة' : 'Room Password'}
              </h3>
              <button
                type="button"
                onClick={() => setPasswordTarget(null)}
                className="rg-btn-dark w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#949494]">
              {isAr ? 'أدخل كلمة المرور للغرفة:' : 'Enter password for:'}{' '}
              <span className="text-[#d4af37] font-bold">{passwordTarget.room.name}</span>
            </p>
            <input
              type="password"
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
              autoFocus
              className="w-full h-10 rounded-xl bg-[#141418] border border-[#8c6d1f]/60 px-3 text-sm text-white focus:outline-none focus:border-[#d4af37]"
            />
            {passwordError && (
              <p className="text-xs font-bold text-[#f2cf66]">{passwordError}</p>
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPasswordTarget(null)}
                className="rg-btn-dark h-9 px-3 rounded-xl text-xs font-bold cursor-pointer"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={checkingPass}
                className="rg-btn-gold flex-1 h-9 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {checkingPass && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{isAr ? 'تأكيد' : 'Confirm'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
