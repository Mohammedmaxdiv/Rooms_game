import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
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
import { Translations } from '../data/i18n';
import { discoverRooms, verifyRoomPassword } from '../network/roomClient';
import { Language, RoomSummary } from '../types/lobby';

interface JoinRoomsScreenProps {
  lang: Language;
  t: Translations;
  onJoinRoom: (room: RoomSummary, role: 'player' | 'spectator', password?: string, manualHost?: string, manualPort?: number) => Promise<void>;
  onCreateShortcut: () => void;
  onBack: () => void;
}

export function JoinRoomsScreen({
  lang,
  t,
  onJoinRoom,
  onCreateShortcut,
  onBack,
}: JoinRoomsScreenProps) {
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [loading, setLoading] = useState(true);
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

  const loadRooms = useCallback(async (hostOverride?: string, portOverride?: number) => {
    setLoading(true);
    setError('');
    try {
      const list = await discoverRooms(hostOverride, portOverride);
      setRooms(list);
      if (hostOverride) {
        setActiveManual({ host: hostOverride, port: portOverride || 3000 });
      } else {
        setActiveManual(null);
      }
    } catch (err) {
      setRooms([]);
      setError(err instanceof Error ? err.message : t.autoFailed);
    } finally {
      setLoading(false);
    }
  }, [t.autoFailed]);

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
    setError('');
    try {
      await onJoinRoom(room, role, '', activeManual?.host, activeManual?.port);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.autoFailed);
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
        setPasswordError(t.wrongPasswordError);
        setCheckingPass(false);
        return;
      }
      await onJoinRoom(
        passwordTarget.room,
        passwordTarget.role,
        passwordInput,
        activeManual?.host,
        activeManual?.port,
      );
      setPasswordTarget(null);
    } catch (err) {
      setPasswordError(err instanceof Error ? err.message : t.wrongPasswordError);
    } finally {
      setCheckingPass(false);
    }
  };

  const BackIcon = lang === 'ar' ? ArrowRight : ArrowLeft;

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col bg-[#0c0822]/92 backdrop-blur-lg"
      dir={t.dir}
    >
      {/* Top bar */}
      <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-white/10 bg-[#140e35]/80">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="h-9 px-3 rounded-xl bg-white/10 hover:bg-white/20 flex items-center gap-1.5 text-xs font-bold text-white cursor-pointer shrink-0"
          >
            <BackIcon className="w-4 h-4" />
            <span>{t.back}</span>
          </button>
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-extrabold text-white truncate">{t.joinScreenTitle}</h1>
            <p className="text-[11px] text-slate-300 truncate">{t.joinScreenSub}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadRooms(activeManual?.host, activeManual?.port)}
          disabled={loading}
          className="h-9 px-3.5 rounded-xl bg-emerald-600/80 hover:bg-emerald-500 border border-emerald-300/40 flex items-center gap-1.5 text-xs font-bold text-white cursor-pointer shrink-0 disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{t.refresh}</span>
        </button>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 max-w-5xl w-full mx-auto space-y-5">
        {/* Manual IP/Port Connect */}
        <form
          onSubmit={handleManualConnect}
          className="rounded-2xl bg-[#16103b]/80 border border-violet-400/35 p-3.5 flex flex-col sm:flex-row items-stretch sm:items-end gap-2.5"
        >
          <div className="flex-1">
            <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-200 mb-1">
              <Plug className="w-3.5 h-3.5 text-sky-300" />
              {t.manualConnectTitle}
            </label>
            <input
              type="text"
              value={manualHost}
              onChange={(e) => setManualHost(e.target.value)}
              placeholder="192.168.1.10"
              className="w-full h-9 rounded-lg bg-white/10 border border-white/15 px-3 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-400"
              dir="ltr"
            />
          </div>
          <div className="w-full sm:w-28">
            <label className="block text-[11px] font-bold text-slate-200 mb-1">{t.manualPortLabel}</label>
            <input
              type="number"
              min={1}
              max={65535}
              value={manualPort}
              onChange={(e) => setManualPort(e.target.value)}
              className="w-full h-9 rounded-lg bg-white/10 border border-white/15 px-3 text-xs text-white font-mono focus:outline-none focus:border-sky-400"
              dir="ltr"
            />
          </div>
          <button
            type="submit"
            className="h-9 px-4 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-extrabold text-white cursor-pointer shrink-0"
          >
            {t.manualConnectBtn}
          </button>
        </form>

        {error && (
          <div className="rounded-xl bg-rose-500/15 border border-rose-400/45 px-4 py-2.5 text-xs font-semibold text-rose-100">
            {error}
          </div>
        )}

        {/* Active Room List */}
        {loading ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <Loader2 className="w-8 h-8 text-emerald-300 animate-spin" />
            <span className="text-xs font-semibold text-slate-300">{t.scanningRooms}</span>
          </div>
        ) : rooms.length === 0 ? (
          <div className="rounded-2xl bg-white/5 border border-white/10 p-10 text-center space-y-3">
            <Search className="w-10 h-10 text-slate-400 mx-auto" />
            <h2 className="text-base font-extrabold text-white">{t.noRoomsTitle}</h2>
            <p className="text-xs text-slate-300 max-w-md mx-auto">{t.noRoomsDesc}</p>
            <div className="pt-2 flex items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => void loadRooms(activeManual?.host, activeManual?.port)}
                className="h-9 px-4 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white cursor-pointer"
              >
                {t.refresh}
              </button>
              <button
                type="button"
                onClick={onCreateShortcut}
                className="h-9 px-4 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:brightness-110 text-xs font-extrabold text-white cursor-pointer"
              >
                {t.createRoomTitle}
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
                  className="rounded-2xl bg-gradient-to-br from-[#1f144b]/90 to-[#111538]/90 border border-violet-400/35 p-4 flex flex-col justify-between gap-3 hover:border-emerald-300/60 transition"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-sm sm:text-base font-extrabold text-white truncate">
                          {room.name}
                        </h3>
                        <p className="text-[11px] text-slate-300 mt-0.5 truncate">
                          {t.hostLabel}: <span className="text-amber-300 font-semibold">{room.hostName}</span> ·{' '}
                          <span className="font-mono text-slate-400">{room.code}</span>
                        </p>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-extrabold shrink-0 ${
                          room.hasPassword
                            ? 'bg-amber-500/20 text-amber-200 border border-amber-400/40'
                            : 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                        }`}
                      >
                        {room.hasPassword ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                        {room.hasPassword ? t.lockedBadge : t.openBadge}
                      </span>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-slate-200">
                      <span className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1 font-bold">
                        <MapPin className="w-3 h-3 text-emerald-300" />
                        {mapDef ? (lang === 'ar' ? mapDef.nameAr : mapDef.nameEn) : room.mapId}
                      </span>
                      <span className="rounded-lg bg-violet-500/25 border border-violet-400/30 px-2 py-1 font-extrabold font-mono">
                        {room.mode}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1 font-mono font-bold">
                        <Users className="w-3 h-3 text-sky-300" />
                        {room.playerCount}/{room.maxPlayers}
                      </span>
                      <span className="rounded-lg bg-white/5 px-2 py-1 text-slate-300">
                        {t.slotsLabel}: {room.availableSlots}
                      </span>
                      {room.status === 'in_match' && (
                        <span className="rounded-lg bg-amber-500/25 text-amber-200 px-2 py-1 font-bold">
                          {t.inMatchBadge}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={isFull || isBusy || room.status === 'in_match'}
                      onClick={() => void handleAttemptJoin(room, 'player')}
                      className="flex-1 h-9 rounded-xl bg-gradient-to-r from-emerald-500 to-green-600 hover:brightness-110 disabled:opacity-45 text-xs font-extrabold text-[#04210f] flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {isBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : isFull ? (
                        <span>{t.fullBadge}</span>
                      ) : (
                        <span>{t.joinBtn}</span>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleAttemptJoin(room, 'spectator')}
                      className="h-9 px-3 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>{t.spectateBtn}</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Password Prompt Modal */}
      {passwordTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm">
          <form
            onSubmit={handleSubmitPassword}
            className="w-full max-w-sm rounded-2xl bg-[#150f33] border border-amber-400/50 p-4 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-white">{t.passwordPromptTitle}</h3>
              <button
                type="button"
                onClick={() => setPasswordTarget(null)}
                className="w-7 h-7 rounded-lg bg-white/10 flex items-center justify-center text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-300">
              {t.passwordPromptDesc} <span className="text-amber-300 font-bold">{passwordTarget.room.name}</span>
            </p>
            <input
              type="password"
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
              autoFocus
              className="w-full h-10 rounded-xl bg-white/10 border border-white/15 px-3 text-sm text-white focus:outline-none focus:border-amber-400"
            />
            {passwordError && (
              <p className="text-xs font-semibold text-rose-300">{passwordError}</p>
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPasswordTarget(null)}
                className="h-9 px-3 rounded-xl bg-white/10 text-xs font-bold text-slate-200 cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                disabled={checkingPass}
                className="flex-1 h-9 rounded-xl bg-amber-400 text-[#120b2e] text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {checkingPass && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{t.confirm}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
