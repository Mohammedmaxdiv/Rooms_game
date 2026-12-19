import { useState } from 'react';
import {
  Bot,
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
  onToggleReady,
  onSwitchTeam,
  onKickPlayer,
  onStartMatch,
  onLeaveRoom,
  onCloseRoom,
}: RoomLobbyScreenProps) {
  const isAr = lang === 'ar';
  const [copied, setCopied] = useState(false);

  const perTeam = Math.max(1, Math.floor(room.maxPlayers / 2));
  const alphaPlayers = room.participants.filter((p) => p.team === 'alpha');
  const bravoPlayers = room.participants.filter((p) => p.team === 'bravo');
  const spectators = room.participants.filter((p) => p.team === 'spectator');
  const me = room.participants.find((p) => p.playerId === currentPlayerId);
  const mapDef = MAPS_CATALOG.find((m) => m.id === room.mapId);
  const humanCount = alphaPlayers.length + bravoPlayers.length;
  const canStart = room.fillBots ? humanCount >= 1 : humanCount >= room.maxPlayers;

  const inviteText = `ROOM GAMES | ${room.name} | Code: ${room.code} | ${room.hostIp}:${room.port}`;

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be restricted
    }
  };

  const renderTeamColumn = (
    teamKey: 'alpha' | 'bravo',
    title: string,
    members: typeof alphaPlayers,
  ) => {
    const slots = Array.from({ length: perTeam }, (_, idx) => members[idx] ?? null);
    const canSwitchHere = me?.team !== teamKey && members.length < perTeam;

    return (
      <div className="rg-card rounded-2xl p-3.5 space-y-2.5 border-[#8c6d1f]/50">
        <div className="flex items-center justify-between pb-2 border-b border-white/10">
          <div className="flex items-center gap-2">
            <Shield className={`w-4 h-4 ${teamKey === 'alpha' ? 'text-[#d4af37]' : 'text-white'}`} />
            <h2 className="text-sm font-extrabold text-white">{title}</h2>
          </div>
          <span className="text-xs font-mono font-bold text-[#d4af37]">
            {room.fillBots ? perTeam : members.length}/{perTeam}
          </span>
        </div>

        <div className="space-y-2">
          {slots.map((player, i) => {
            if (!player) {
              if (room.fillBots) {
                return (
                  <button
                    key={`${teamKey}-bot-${i}`}
                    type="button"
                    onClick={() => canSwitchHere && onSwitchTeam(teamKey)}
                    className={`w-full h-14 rounded-xl border border-dashed border-[#8c6d1f]/45 bg-[#050506] px-3 flex items-center justify-between text-xs ${
                      canSwitchHere ? 'hover:border-[#d4af37] cursor-pointer' : 'cursor-default'
                    }`}
                  >
                    <span className="flex items-center gap-2 text-[#949494] font-semibold">
                      <Bot className="w-4 h-4 text-[#d4af37]" />
                      {isAr ? 'مقعد بوت تلقائي' : 'Auto Bot Slot'}
                    </span>
                    {canSwitchHere && (
                      <span className="text-[10px] font-bold text-[#d4af37]">
                        {isAr ? 'انتقل هنا' : 'Take Slot'}
                      </span>
                    )}
                  </button>
                );
              }
              return (
                <button
                  key={`${teamKey}-empty-${i}`}
                  type="button"
                  onClick={() => canSwitchHere && onSwitchTeam(teamKey)}
                  className={`w-full h-14 rounded-xl border border-dashed border-white/15 bg-[#050506] flex items-center justify-center text-xs text-[#949494] ${
                    canSwitchHere ? 'hover:border-[#d4af37] hover:text-white cursor-pointer' : 'cursor-default'
                  }`}
                >
                  {canSwitchHere
                    ? isAr ? 'انقر للانضمام لهذا الفريق' : 'Click to Join Team'
                    : isAr ? 'مقعد فارغ' : 'Empty Slot'}
                </button>
              );
            }

            const isSelf = player.playerId === currentPlayerId;
            return (
              <div
                key={player.playerId}
                className={`h-14 rounded-xl px-2.5 flex items-center justify-between gap-2 border ${
                  isSelf
                    ? 'bg-[#1c1c21] border-[#d4af37]'
                    : 'bg-[#0b0b0d] border-white/15'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-10 h-10 rounded-lg overflow-hidden border border-[#8c6d1f]/70 shrink-0">
                    <OperatorGlyph characterId={player.characterId} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs sm:text-sm font-bold text-white truncate">
                        {player.playerName}
                      </span>
                      {player.isHost && (
                        <Crown className="w-3.5 h-3.5 text-[#d4af37] fill-[#d4af37] shrink-0" />
                      )}
                    </div>
                    <span className="text-[10px] font-bold text-[#d4af37]">
                      {player.isHost
                        ? isAr ? 'المضيف' : 'Host'
                        : player.isReady
                          ? isAr ? 'جاهز' : 'Ready'
                          : isAr ? 'بانتظار الاستعداد' : 'Not Ready'}
                    </span>
                  </div>
                </div>

                {isHost && !player.isHost && (
                  <button
                    type="button"
                    onClick={() => onKickPlayer(player.playerId)}
                    className="rg-btn-dark h-7 px-2 rounded-lg text-[10px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
                    title={isAr ? 'طرد' : 'Kick'}
                  >
                    <UserX className="w-3 h-3 text-[#d4af37]" />
                    <span>{isAr ? 'طرد' : 'Kick'}</span>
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
    <div className="fixed inset-0 z-40 flex flex-col bg-[#050506]" dir={isAr ? 'rtl' : 'ltr'}>
      {/* Header */}
      <div className="px-4 sm:px-6 py-3 border-b border-[#8c6d1f]/40 bg-[#0b0b0d] flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="text-base sm:text-lg font-extrabold text-white truncate">{room.name}</h1>
            <span className="rounded-lg bg-[#1c1c21] border border-[#d4af37]/60 px-2 py-0.5 text-[11px] font-extrabold font-mono text-[#d4af37]">
              {room.mode}
            </span>
            <span className="rounded-lg bg-[#141418] border border-white/15 px-2 py-0.5 text-[10px] font-bold text-white">
              {isAr ? `أول إلى ${room.roundsToWin}` : `First to ${room.roundsToWin}`}
            </span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-[#949494]">
            <span className="inline-flex items-center gap-1 text-white">
              <MapPin className="w-3 h-3 text-[#d4af37]" />
              {mapDef ? (isAr ? mapDef.nameAr : mapDef.nameEn) : room.mapId}
            </span>
            <span className="font-mono text-[#d4af37] font-bold">
              {isAr ? 'الرمز' : 'Code'}: {room.code}
            </span>
            <span className="font-mono text-white" dir="ltr">
              {room.hostIp}:{room.port}
            </span>
            {latencyMs !== null && (
              <span className="inline-flex items-center gap-1 text-[#d4af37] font-mono font-bold">
                <Wifi className="w-3 h-3" />
                {latencyMs} ms
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleCopyInvite()}
          className="rg-btn-dark h-9 px-3 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-[#d4af37]" /> : <Copy className="w-3.5 h-3.5 text-[#d4af37]" />}
          <span>{copied ? (isAr ? 'تم النسخ' : 'Copied') : isAr ? 'نسخ الدعوة' : 'Copy Invite'}</span>
        </button>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 max-w-5xl w-full mx-auto space-y-4">
        <div className="rg-card rounded-xl px-3.5 py-2 flex items-center justify-between gap-2 text-[11px] text-[#d4d4d4]">
          <div className="flex items-center gap-2">
            <Radio className="w-3.5 h-3.5 text-[#d4af37] shrink-0" />
            <span>
              {networkInfo?.udpDiscoveryActive
                ? `${isAr ? 'بث UDP نشط على المنفذ' : 'UDP Broadcast active on port'} ${networkInfo.udpPort}`
                : isAr
                  ? 'اكتشاف LAN عبر HTTP/WebSocket نشط (UDP مقيّد في هذه البيئة)'
                  : 'HTTP/WebSocket discovery active (UDP restricted in current env)'}
            </span>
          </div>
          <span className="font-mono text-[#949494] hidden sm:inline" dir="ltr">
            {room.wsPath}
          </span>
        </div>

        {matchBanner && (
          <div className="rounded-xl bg-[#1c1c21] border border-[#d4af37] px-4 py-2.5 text-xs font-bold text-[#f2cf66]">
            {matchBanner}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {renderTeamColumn('alpha', isAr ? 'الفريق الأول (ALPHA)' : 'TEAM ALPHA', alphaPlayers)}
          {renderTeamColumn('bravo', isAr ? 'الفريق الثاني (BRAVO)' : 'TEAM BRAVO', bravoPlayers)}
        </div>

        {/* Spectators */}
        {room.allowSpectators && (
          <div className="rg-card rounded-2xl p-3.5">
            <div className="flex items-center gap-2 text-xs font-bold text-white mb-2">
              <Eye className="w-4 h-4 text-[#d4af37]" />
              <span>
                {isAr ? 'المشاهدون' : 'Spectators'} ({spectators.length})
              </span>
            </div>
            {spectators.length === 0 ? (
              <p className="text-[11px] text-[#949494]">{isAr ? 'لا يوجد مشاهدون حالياً.' : 'No spectators yet.'}</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {spectators.map((sp) => (
                  <span
                    key={sp.playerId}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#050506] border border-white/15 px-2.5 py-1 text-xs font-semibold text-white"
                  >
                    {sp.playerName}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Action Bar */}
      <div className="px-4 sm:px-6 py-3 border-t border-[#8c6d1f]/40 bg-[#0b0b0d] flex flex-wrap items-center justify-between gap-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => onSwitchTeam(me?.team === 'alpha' ? 'bravo' : 'alpha')}
            className="rg-btn-dark h-10 px-3.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Swords className="w-4 h-4 text-[#d4af37]" />
            <span>{isAr ? 'تبديل الفريق' : 'Switch Team'}</span>
          </button>
          {room.allowSpectators && (
            <button
              type="button"
              onClick={() => onSwitchTeam('spectator')}
              className="rg-btn-dark h-10 px-3.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Eye className="w-4 h-4 text-[#d4af37]" />
              <span>{isAr ? 'مشاهدة' : 'Spectate'}</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {!isHost && me && me.team !== 'spectator' && (
            <button
              type="button"
              onClick={onToggleReady}
              className={`h-10 px-4 rounded-xl text-xs font-extrabold cursor-pointer ${
                me.isReady ? 'rg-btn-dark border-[#d4af37] text-[#d4af37]' : 'rg-btn-gold'
              }`}
            >
              {me.isReady ? (isAr ? 'إلغاء الاستعداد' : 'Unready') : isAr ? 'جاهز' : 'Ready'}
            </button>
          )}

          {isHost && (
            <button
              type="button"
              onClick={onStartMatch}
              disabled={!canStart}
              className="rg-btn-gold h-10 px-5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>{isAr ? 'بدء المباراة' : 'Start Match'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={isHost ? onCloseRoom : onLeaveRoom}
            className="rg-btn-dark h-10 px-3.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer border-white/25 hover:border-[#d4af37]"
          >
            <LogOut className="w-4 h-4 text-[#d4af37]" />
            <span>{isHost ? (isAr ? 'إغلاق الغرفة' : 'Close Room') : isAr ? 'مغادرة' : 'Leave'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
