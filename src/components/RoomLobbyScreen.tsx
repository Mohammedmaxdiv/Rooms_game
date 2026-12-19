import { useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  Eye,
  LogOut,
  MapPin,
  Play,
  Radio,
  Shield,
  Swords,
  UserX,
  Wifi,
} from 'lucide-react';
import { MAPS_CATALOG } from '../data/characters';
import { Translations } from '../data/i18n';
import { Language, NetworkInfoResponse, RoomFullState } from '../types/lobby';
import { OperatorGlyph } from './OperatorGlyph';

interface RoomLobbyScreenProps {
  room: RoomFullState;
  currentPlayerId: string;
  isHost: boolean;
  latencyMs: number | null;
  networkInfo: NetworkInfoResponse | null;
  matchBanner: string;
  lang: Language;
  t: Translations;
  onToggleReady: () => void;
  onSwitchTeam: (targetTeam: 'alpha' | 'bravo' | 'spectator') => void;
  onKickPlayer: (targetPlayerId: string) => void;
  onStartMatch: () => void;
  onLeaveRoom: () => void;
  onCloseRoom: () => void;
}

export function RoomLobbyScreen({
  room,
  currentPlayerId,
  isHost,
  latencyMs,
  networkInfo,
  matchBanner,
  lang,
  t,
  onToggleReady,
  onSwitchTeam,
  onKickPlayer,
  onStartMatch,
  onLeaveRoom,
  onCloseRoom,
}: RoomLobbyScreenProps) {
  const [copied, setCopied] = useState(false);

  const perTeam = Math.max(1, Math.floor(room.maxPlayers / 2));
  const alphaPlayers = room.participants.filter((p) => p.team === 'alpha');
  const bravoPlayers = room.participants.filter((p) => p.team === 'bravo');
  const spectators = room.participants.filter((p) => p.team === 'spectator');
  const me = room.participants.find((p) => p.playerId === currentPlayerId);
  const mapDef = MAPS_CATALOG.find((m) => m.id === room.mapId);
  const isRosterFull = alphaPlayers.length + bravoPlayers.length >= room.maxPlayers;

  const inviteText = `ROOM GAMES | ${room.name} | Code: ${room.code} | ${room.hostIp}:${room.port}`;

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be restricted in headless mode
    }
  };

  const renderTeamColumn = (
    teamKey: 'alpha' | 'bravo',
    title: string,
    members: typeof alphaPlayers,
    accentClass: string,
    borderClass: string,
  ) => {
    const slots = Array.from({ length: perTeam }, (_, idx) => members[idx] ?? null);
    return (
      <div className={`rounded-2xl bg-[#150f36]/88 border ${borderClass} p-3.5 space-y-2.5`}>
        <div className="flex items-center justify-between pb-2 border-b border-white/10">
          <div className="flex items-center gap-2">
            <Shield className={`w-4 h-4 ${accentClass}`} />
            <h2 className="text-sm font-extrabold text-white">{title}</h2>
          </div>
          <span className="text-xs font-mono font-bold text-slate-300">
            {members.length}/{perTeam}
          </span>
        </div>

        <div className="space-y-2">
          {slots.map((player, i) => {
            if (!player) {
              return (
                <div
                  key={`${teamKey}-empty-${i}`}
                  className="h-14 rounded-xl border border-dashed border-white/15 bg-black/20 flex items-center justify-center text-xs text-slate-400"
                >
                  {t.emptySlot}
                </div>
              );
            }
            const isSelf = player.playerId === currentPlayerId;
            return (
              <div
                key={player.playerId}
                className={`h-14 rounded-xl px-2.5 flex items-center justify-between gap-2 border ${
                  isSelf
                    ? 'bg-violet-700/35 border-amber-300/60'
                    : 'bg-white/5 border-white/10'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-10 h-10 rounded-lg overflow-hidden ring-1 ring-white/25 shrink-0">
                    <OperatorGlyph characterId={player.characterId} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs sm:text-sm font-bold text-white truncate">
                        {player.playerName}
                      </span>
                      {player.isHost && (
                        <Crown className="w-3.5 h-3.5 text-amber-400 fill-amber-400 shrink-0" />
                      )}
                    </div>
                    <span
                      className={`text-[10px] font-bold ${
                        player.isReady || player.isHost ? 'text-emerald-300' : 'text-amber-300'
                      }`}
                    >
                      {player.isHost
                        ? t.hostCrownBadge
                        : player.isReady
                          ? t.readyBadge
                          : t.notReadyBadge}
                    </span>
                  </div>
                </div>

                {isHost && !player.isHost && (
                  <button
                    type="button"
                    onClick={() => onKickPlayer(player.playerId)}
                    className="h-7 px-2 rounded-lg bg-rose-500/20 hover:bg-rose-500/40 text-rose-200 text-[10px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
                    title={t.kickBtn}
                  >
                    <UserX className="w-3 h-3" />
                    <span>{t.kickBtn}</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-[#0b0720]/94 backdrop-blur-lg" dir={t.dir}>
      {/* Top Header */}
      <div className="px-4 sm:px-6 py-3 border-b border-white/10 bg-[#150e38]/85 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="text-base sm:text-lg font-extrabold text-white truncate">{room.name}</h1>
            <span className="rounded-lg bg-violet-600/40 border border-violet-300/40 px-2 py-0.5 text-[11px] font-extrabold font-mono text-violet-100">
              {room.mode}
            </span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2.5 text-[11px] text-slate-300">
            <span className="inline-flex items-center gap-1">
              <MapPin className="w-3 h-3 text-emerald-300" />
              {mapDef ? (lang === 'ar' ? mapDef.nameAr : mapDef.nameEn) : room.mapId}
            </span>
            <span className="font-mono text-amber-300 font-bold">
              {t.roomCodeLabel}: {room.code}
            </span>
            <span className="font-mono text-sky-300" dir="ltr">
              {room.hostIp}:{room.port}
            </span>
            {latencyMs !== null && (
              <span className="inline-flex items-center gap-1 text-emerald-300 font-mono font-bold">
                <Wifi className="w-3 h-3" />
                {latencyMs} ms
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleCopyInvite()}
          className="h-9 px-3 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? t.copied : t.copyInviteBtn}</span>
        </button>
      </div>

      {/* Main Roster Grid */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 max-w-5xl w-full mx-auto space-y-4">
        {/* Honest Network / UDP Beacon Bar */}
        <div className="rounded-xl bg-sky-500/10 border border-sky-400/25 px-3.5 py-2 flex items-center justify-between gap-2 text-[11px] text-sky-100">
          <div className="flex items-center gap-2">
            <Radio className="w-3.5 h-3.5 text-sky-300 shrink-0" />
            <span>
              {networkInfo?.udpDiscoveryActive
                ? `${t.udpActiveLabel} ${networkInfo.udpPort}`
                : t.udpFallbackLabel}
            </span>
          </div>
          <span className="font-mono text-slate-300 hidden sm:inline" dir="ltr">
            {room.wsPath}
          </span>
        </div>

        {matchBanner && (
          <div className="rounded-xl bg-emerald-500/20 border border-emerald-400/45 px-4 py-2.5 text-xs font-bold text-emerald-100">
            {matchBanner}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {renderTeamColumn('alpha', t.teamAlpha, alphaPlayers, 'text-sky-300', 'border-sky-400/35')}
          {renderTeamColumn('bravo', t.teamBravo, bravoPlayers, 'text-rose-300', 'border-rose-400/35')}
        </div>

        {/* Spectators */}
        <div className="rounded-2xl bg-white/5 border border-white/10 p-3.5">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-200 mb-2">
            <Eye className="w-4 h-4 text-amber-300" />
            <span>
              {t.spectatorsTitle} ({spectators.length})
            </span>
          </div>
          {spectators.length === 0 ? (
            <p className="text-[11px] text-slate-400">{t.none}</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {spectators.map((sp) => (
                <span
                  key={sp.playerId}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-2.5 py-1 text-xs font-semibold text-white"
                >
                  {sp.playerName}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Action Bar */}
      <div className="px-4 sm:px-6 py-3 border-t border-white/10 bg-[#140e35]/90 flex flex-wrap items-center justify-between gap-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => onSwitchTeam(me?.team === 'alpha' ? 'bravo' : 'alpha')}
            className="h-10 px-3.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
          >
            <Swords className="w-4 h-4 text-sky-300" />
            <span>{t.switchTeamBtn}</span>
          </button>
          <button
            type="button"
            onClick={() => onSwitchTeam('spectator')}
            className="h-10 px-3.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
          >
            <Eye className="w-4 h-4 text-amber-300" />
            <span>{t.watchBtn}</span>
          </button>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {!isHost && me && me.team !== 'spectator' && (
            <button
              type="button"
              onClick={onToggleReady}
              className={`h-10 px-4 rounded-xl text-xs font-extrabold cursor-pointer ${
                me.isReady
                  ? 'bg-amber-400 text-[#120b2e]'
                  : 'bg-emerald-500 text-[#052e16]'
              }`}
            >
              {me.isReady ? t.unreadyBtn : t.readyBtn}
            </button>
          )}

          {isHost && (
            <button
              type="button"
              onClick={onStartMatch}
              title={!isRosterFull ? t.needFullRosterHint : undefined}
              className={`h-10 px-5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer ${
                isRosterFull
                  ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-[#120b2e] shadow-[0_0_20px_rgba(251,191,36,0.45)]'
                  : 'bg-amber-500/35 text-amber-100 border border-amber-400/40'
              }`}
            >
              <Play className="w-4 h-4 fill-current" />
              <span>{t.startMatchBtn}</span>
            </button>
          )}

          <button
            type="button"
            onClick={isHost ? onCloseRoom : onLeaveRoom}
            className="h-10 px-3.5 rounded-xl bg-rose-600/80 hover:bg-rose-500 text-xs font-extrabold text-white flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>{isHost ? t.closeRoomBtn : t.leaveRoomBtn}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
