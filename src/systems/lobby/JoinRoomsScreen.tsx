import { useCallback, useEffect, useRef, useState } from 'react';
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
import { MAPS_CATALOG } from '../../data/characters/characters';
import { discoverRooms, resolveRoomEndpoint, verifyRoomPassword } from '../network/roomClient';
import { Language, RoomSummary } from '../../shared/types/lobby';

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
  const loadInFlightRef = useRef(false);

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

  const loadRooms = useCallback(async (hostOverride?: string, portOverride?: number, silent = false) => {
    if (silent && loadInFlightRef.current) return;
    loadInFlightRef.current = true;
    if (!silent) {
      setStatusKey('searching');
      setError('');
    }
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
      if (!silent) {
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
    } finally {
      loadInFlightRef.current = false;
    }
  }, [isAr]);

  useEffect(() => {
    void loadRooms();
  }, [loadRooms]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      if (joiningId || passwordTarget) return;
      void loadRooms(activeManual?.host, activeManual?.port, true);
    }, 4200);
    return () => window.clearInterval(interval);
  }, [loadRooms, activeManual, joiningId, passwordTarget]);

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
      const ep = resolveRoomEndpoint(room, activeManual?.host, activeManual?.port);
      await onJoinRoom(room, role, '', ep.host, ep.port);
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
      const ep = resolveRoomEndpoint(passwordTarget.room, activeManual?.host, activeManual?.port);
      const valid = await verifyRoomPassword(
        passwordTarget.room.id,
        passwordInput,
        ep.host,
        ep.port,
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
        ep.host,
        ep.port,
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
      className="fixed inset-0 z-40 flex flex-col bg-[#070916]"
      dir={isAr ? 'rtl' : 'ltr'}
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2.5 px-3 sm:px-5 py-2 border-b border-[#3b82f6]/35 bg-[#0b1024]">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="rg-btn-dark h-8 px-3 rounded-lg flex items-center gap-1.5 text-xs font-bold cursor-pointer shrink-0"
          >
            <BackIcon className="w-3.5 h-3.5 text-[#fbbf24]" />
            <span>{isAr ? 'رجوع' : 'Back'}</span>
          </button>
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-extrabold text-white truncate leading-tight">
              {isAr ? 'متصفح الغرف المحلية' : 'LAN Room Browser'}
            </h1>
            <p className="text-[10px] text-[#60a5fa] font-semibold truncate leading-tight">
              {statusText[statusKey]}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadRooms(activeManual?.host, activeManual?.port)}
          disabled={loading}
          className="rg-btn-gold h-8 px-3 rounded-lg flex items-center gap-1.5 text-xs font-extrabold cursor-pointer shrink-0 disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{isAr ? 'تحديث' : 'Refresh'}</span>
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-3 sm:p-4 max-w-5xl w-full mx-auto space-y-3">
        {/* Manual IP / Port */}
        <form
          onSubmit={handleManualConnect}
          className="rg-card rounded-xl p-2.5 flex flex-row items-end gap-2"
        >
          <div className="flex-1 min-w-0">
            <label className="flex items-center gap-1 text-[10px] font-bold text-white mb-1">
              <Plug className="w-3 h-3 text-[#3b82f6]" />
              {isAr ? 'الاتصال المباشر بعنوان المضيف (IP)' : 'Direct Host IP Connect'}
            </label>
            <input
              type="text"
              value={manualHost}
              onChange={(e) => setManualHost(e.target.value)}
              placeholder="192.168.1.10"
              className="w-full h-8 rounded-lg bg-[#070916] border border-[#3b82f6]/45 px-2.5 text-xs text-white placeholder:text-[#94a3b8] focus:outline-none focus:border-[#fbbf24]"
              dir="ltr"
            />
          </div>
          <div className="w-24 shrink-0">
            <label className="block text-[10px] font-bold text-white mb-1">
              {isAr ? 'المنفذ' : 'Port'}
            </label>
            <input
              type="number"
              min={1}
              max={65535}
              value={manualPort}
              onChange={(e) => setManualPort(e.target.value)}
              className="w-full h-8 rounded-lg bg-[#070916] border border-[#3b82f6]/45 px-2.5 text-xs text-white font-mono focus:outline-none focus:border-[#fbbf24]"
              dir="ltr"
            />
          </div>
          <button
            type="submit"
            className="rg-btn-blue h-8 px-3.5 rounded-lg text-xs font-extrabold cursor-pointer shrink-0"
          >
            {isAr ? 'اتصال' : 'Connect'}
          </button>
        </form>

        {error && (
          <div className="rounded-xl bg-[#1b2450] border border-[#fbbf24] px-3 py-2 text-xs font-bold text-[#fbbf24]">
            {error}
          </div>
        )}

        {loading ? (
          <div className="flex flex-col items-center justify-center py-10 gap-2.5">
            <Loader2 className="w-7 h-7 text-[#fbbf24] animate-spin" />
            <span className="text-xs font-semibold text-[#cbd5e1]">{statusText.searching}</span>
          </div>
        ) : rooms.length === 0 ? (
          <div className="rg-card rounded-xl p-6 text-center space-y-2.5">
            <Search className="w-8 h-8 text-[#60a5fa] mx-auto" />
            <h2 className="text-sm font-extrabold text-white">
              {isAr ? 'لا توجد غرف متاحة حالياً' : 'No Available Rooms'}
            </h2>
            <p className="text-[11px] text-[#94a3b8] max-w-md mx-auto">
              {isAr
                ? 'تأكد أن جميع الهواتف متصلة بنفس شبكة Wi-Fi أو قم بإنشاء غرفة جديدة الآن.'
                : 'Ensure all devices are on the same Wi-Fi network, or host a new room now.'}
            </p>
            <div className="pt-1 flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => void loadRooms(activeManual?.host, activeManual?.port)}
                className="rg-btn-dark h-8 px-3.5 rounded-lg text-xs font-bold cursor-pointer"
              >
                {isAr ? 'إعادة البحث' : 'Rescan'}
              </button>
              <button
                type="button"
                onClick={onCreateShortcut}
                className="rg-btn-gold h-8 px-3.5 rounded-lg text-xs font-extrabold cursor-pointer"
              >
                {isAr ? 'إنشاء غرفة' : 'Create Room'}
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5">
            {rooms.map((room) => {
              const mapDef = MAPS_CATALOG.find((m) => m.id === room.mapId);
              const isFull = room.availableSlots <= 0;
              const isBusy = joiningId === room.id;

              return (
                <article
                  key={room.id}
                  data-testid={`room-card-${room.id}`}
                  className="rg-card rounded-xl p-3 flex flex-col justify-between gap-2.5 hover:border-[#fbbf24] transition"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-xs sm:text-sm font-extrabold text-white truncate">
                          {room.name}
                        </h3>
                        <p className="text-[10px] text-[#94a3b8] mt-0.5 truncate">
                          {isAr ? 'المضيف' : 'Host'}:{' '}
                          <span className="text-[#fbbf24] font-bold">{room.hostName}</span> ·{' '}
                          <span className="font-mono text-white">{room.code}</span>
                          {room.hostIp && room.hostIp !== '127.0.0.1' && (
                            <span className="font-mono text-[#93c5fd]" dir="ltr">
                              {' '}· {room.hostIp}:{room.port}
                            </span>
                          )}
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-extrabold bg-[#070916] border border-[#3b82f6]/50 text-[#fbbf24] shrink-0">
                        {room.hasPassword ? <Lock className="w-2.5 h-2.5" /> : <Unlock className="w-2.5 h-2.5" />}
                        {room.hasPassword ? (isAr ? 'مقفلة' : 'Locked') : isAr ? 'مفتوحة' : 'Open'}
                      </span>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px] text-white">
                      <span className="inline-flex items-center gap-1 rounded-md bg-[#070916] border border-white/10 px-1.5 py-0.5 font-bold">
                        <MapPin className="w-2.5 h-2.5 text-[#3b82f6]" />
                        {mapDef ? (isAr ? mapDef.nameAr : mapDef.nameEn) : room.mapId}
                      </span>
                      <span className="rounded-md bg-[#1b2450] border border-[#3b82f6]/50 px-1.5 py-0.5 font-extrabold font-mono text-[#fbbf24]">
                        {room.mode}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-md bg-[#070916] border border-white/10 px-1.5 py-0.5 font-mono font-bold">
                        <Users className="w-2.5 h-2.5 text-[#60a5fa]" />
                        {room.playerCount}/{room.maxPlayers}
                      </span>
                      {room.fillBots && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-[#070916] border border-[#3b82f6]/35 px-1.5 py-0.5 text-[#cbd5e1]">
                          <Bot className="w-2.5 h-2.5 text-[#fbbf24]" />
                          {isAr ? 'بوتات' : 'Bots'}
                        </span>
                      )}
                      {room.status === 'in_match' && (
                        <span className="rounded-md bg-[#fbbf24] text-[#070916] px-1.5 py-0.5 font-extrabold">
                          {isAr ? 'جارية الآن' : 'In Match'}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 pt-0.5">
                    <button
                      type="button"
                      disabled={isFull || isBusy || room.status === 'in_match'}
                      onClick={() => void handleAttemptJoin(room, 'player')}
                      className="rg-btn-gold flex-1 h-8 rounded-lg disabled:opacity-40 text-xs font-extrabold flex items-center justify-center gap-1 cursor-pointer"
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
                        className="rg-btn-dark h-8 px-2.5 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3 h-3 text-[#60a5fa]" />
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
            className="rg-panel w-full max-w-sm rounded-2xl p-3.5 space-y-2.5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xs sm:text-sm font-extrabold text-white">
                {isAr ? 'كلمة مرور الغرفة' : 'Room Password'}
              </h3>
              <button
                type="button"
                onClick={() => setPasswordTarget(null)}
                className="rg-btn-dark w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="text-[11px] text-[#cbd5e1]">
              {isAr ? 'أدخل كلمة المرور للغرفة:' : 'Enter password for:'}{' '}
              <span className="text-[#fbbf24] font-bold">{passwordTarget.room.name}</span>
            </p>
            <input
              type="password"
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
              autoFocus
              className="w-full h-9 rounded-lg bg-[#070916] border border-[#3b82f6]/55 px-3 text-xs text-white focus:outline-none focus:border-[#fbbf24]"
            />
            {passwordError && (
              <p className="text-[11px] font-bold text-[#fbbf24]">{passwordError}</p>
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPasswordTarget(null)}
                className="rg-btn-dark h-8 px-3 rounded-lg text-xs font-bold cursor-pointer"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={checkingPass}
                className="rg-btn-gold flex-1 h-8 rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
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
