import { useState } from 'react';
import {
  Bot,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Crown,
  Eye,
  Home,
  Play,
  QrCode,
  Radio,
  SlidersHorizontal,
  Swords,
  UserPlus,
  UserX,
  Volume2,
  Wifi,
  X,
} from 'lucide-react';
import { MAPS_CATALOG } from '../../data/characters/characters';
import { Language, NetworkInfoResponse, RoomFullState } from '../../shared/types/lobby';
import { RoomCustomSettings } from '../../shared/types/roomSettings';
import { InlineQrSvg, RoomSettingsPanel } from './RoomSettingsPanel';
import { OperatorGlyph } from '../player/OperatorGlyph';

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
  roomSettings?: RoomCustomSettings;
  onUpdateRoomSettings?: (next: RoomCustomSettings) => void;
}

/** Crisp stylized architectural mini-banner for each real ROOM GAMES map (no fake external images) */
function MapPreviewBanner({ mapId, mapName }: { mapId: string; mapName: string }) {
  const isWhite = mapId === 'white_room';
  const isIsland = mapId === 'small_island' || mapId === 'battle_island';
  const isTower = mapId === 'tower_room';

  return (
    <div className="relative h-16 lg:h-22 w-full overflow-hidden border border-white/25 bg-[#0e0e12]">
      {isWhite ? (
        <svg viewBox="0 0 260 96" className="w-full h-full block" preserveAspectRatio="none">
          <defs>
            <linearGradient id="wrSky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#26262d" />
              <stop offset="55%" stopColor="#d8d8de" />
              <stop offset="100%" stopColor="#f4f4f6" />
            </linearGradient>
          </defs>
          <rect width="260" height="96" fill="url(#wrSky)" />
          <polygon points="0,78 260,78 260,96 0,96" fill="#18181d" />
          {/* Raised open opposing rooms */}
          <rect x="18" y="34" width="52" height="44" fill="#ffffff" stroke="#d4af37" strokeWidth="1.5" />
          <rect x="24" y="42" width="16" height="36" fill="#2b2b33" />
          <rect x="190" y="34" width="52" height="44" fill="#ffffff" stroke="#d4af37" strokeWidth="1.5" />
          <rect x="220" y="42" width="16" height="36" fill="#2b2b33" />
          {/* Open arena span line */}
          <line x1="70" y1="74" x2="190" y2="74" stroke="#d4af37" strokeWidth="1" strokeDasharray="4 4" />
        </svg>
      ) : isIsland ? (
        <svg viewBox="0 0 260 96" className="w-full h-full block" preserveAspectRatio="none">
          <rect width="260" height="96" fill="#17171c" />
          <rect y="58" width="260" height="38" fill="#0d0d10" />
          <polygon points="28,62 90,38 175,38 232,62" fill="#2f2c22" stroke="#d4af37" strokeWidth="1.2" />
          <rect x="108" y="24" width="44" height="22" fill="#1c1c21" stroke="#f2cf66" strokeWidth="1" />
        </svg>
      ) : isTower ? (
        <svg viewBox="0 0 260 96" className="w-full h-full block" preserveAspectRatio="none">
          <rect width="260" height="96" fill="#141418" />
          <rect x="38" y="20" width="38" height="62" fill="#222228" stroke="#d4af37" strokeWidth="1.2" />
          <rect x="184" y="20" width="38" height="62" fill="#222228" stroke="#d4af37" strokeWidth="1.2" />
          <rect x="76" y="48" width="108" height="8" fill="#2d2614" stroke="#f2cf66" strokeWidth="1" />
          <line x1="0" y1="82" x2="260" y2="82" stroke="#8c6d1f" strokeWidth="1.5" />
        </svg>
      ) : (
        <svg viewBox="0 0 260 96" className="w-full h-full block" preserveAspectRatio="none">
          <rect width="260" height="96" fill="#121216" />
          <polygon points="0,84 48,36 96,84" fill="#1e1e24" stroke="#8c6d1f" strokeWidth="1" />
          <polygon points="84,84 140,28 196,84" fill="#26241b" stroke="#d4af37" strokeWidth="1.2" />
          <polygon points="168,84 218,40 260,84" fill="#1e1e24" stroke="#8c6d1f" strokeWidth="1" />
        </svg>
      )}

      {/* Gold top-right corner diamond marker */}
      <div className="absolute top-1.5 right-1.5 w-2.5 h-2.5 rotate-45 bg-[#f2cf66] border border-[#050506]" />

      {/* Bottom dark label strip matching reference #1 */}
      <div className="absolute inset-x-0 bottom-0 bg-[#050506]/85 border-t border-white/15 px-2.5 py-1 text-center">
        <span className="text-[11px] font-black tracking-wider uppercase text-white">
          {mapName}
        </span>
      </div>
    </div>
  );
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
  roomSettings,
  onUpdateRoomSettings,
}: RoomLobbyScreenProps) {
  const isAr = lang === 'ar';
  const [copied, setCopied] = useState(false);
  const [showSpectators, setShowSpectators] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [voiceScope, setVoiceScope] = useState<'team_only' | 'all'>(
    roomSettings?.voiceScope ?? 'team_only',
  );

  const perTeam = Math.max(1, Math.floor(room.maxPlayers / 2));
  const alphaPlayers = room.participants.filter((p) => p.team === 'alpha');
  const bravoPlayers = room.participants.filter((p) => p.team === 'bravo');
  const spectators = room.participants.filter((p) => p.team === 'spectator');
  const me = room.participants.find((p) => p.playerId === currentPlayerId);
  const mapDef = MAPS_CATALOG.find((m) => m.id === room.mapId);
  const mapName = mapDef ? (isAr ? mapDef.nameAr : mapDef.nameEn) : room.mapId;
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
    teamNumber: '1' | '2',
    teamKey: 'alpha' | 'bravo',
    members: typeof alphaPlayers,
  ) => {
    const slots = Array.from({ length: perTeam }, (_, idx) => members[idx] ?? null);
    const canSwitchHere = me?.team !== teamKey && members.length < perTeam;

    return (
      <div className="flex items-stretch gap-0 min-w-0">
        {/* Vertical Team Number Strip: Team 1 Blue vs Team 2 Crimson */}
        <div
          className={`w-7 shrink-0 flex flex-col items-center justify-center border ${
            teamNumber === '1'
              ? 'bg-[#172554] border-[#3b82f6]/60 text-[#93c5fd]'
              : 'bg-[#3b1116] border-[#ef4444]/60 text-[#fca5a5]'
          }`}
        >
          <span className="text-xs font-mono font-black">{teamNumber}</span>
        </div>

        {/* Stacked compact slot bars */}
        <div className="flex-1 min-w-0 flex flex-col gap-1">
          {slots.map((player, i) => {
            if (!player) {
              return (
                <button
                  key={`${teamKey}-empty-${i}`}
                  type="button"
                  onClick={() => canSwitchHere && onSwitchTeam(teamKey)}
                  className={`h-8 w-full px-2 flex items-center justify-center gap-1 border text-[10px] transition-colors ${
                    canSwitchHere
                      ? 'bg-[#0b1024] border-[#3b82f6]/35 text-[#cbd5e1] hover:border-[#fbbf24] hover:text-white cursor-pointer'
                      : 'bg-[#070916] border-white/10 text-[#64748b] cursor-default'
                  }`}
                >
                  {room.fillBots && (
                    <>
                      <Bot className="w-3 h-3 text-[#60a5fa]" />
                      <span className="truncate font-semibold">
                        {canSwitchHere
                          ? isAr ? 'انقر للانضمام' : 'Join Slot'
                          : isAr ? 'بوت تلقائي' : 'Auto Bot'}
                      </span>
                    </>
                  )}
                  {!room.fillBots && canSwitchHere && (
                    <span className="font-semibold">{isAr ? 'انقر للانضمام' : 'Join'}</span>
                  )}
                </button>
              );
            }

            const isSelf = player.playerId === currentPlayerId;
            return (
              <div
                key={player.playerId}
                className={`relative h-8 w-full px-2 flex items-center justify-between gap-1.5 border ${
                  isSelf
                    ? 'bg-[#2a210c] border-[#fbbf24] text-white'
                    : 'bg-[#121938] border-[#3b82f6]/30 text-white'
                }`}
              >
                {player.isHost && (
                  <div
                    className="absolute bottom-0 start-0 w-0 h-0 border-b-[8px] border-b-[#fbbf24] border-e-[8px] border-e-transparent"
                    aria-hidden="true"
                  />
                )}

                <div className="flex items-center gap-1.5 min-w-0 flex-1 justify-center">
                  <span className="text-[11px] font-extrabold truncate">
                    {player.playerName}
                  </span>
                  {player.isHost && (
                    <Crown className="w-3 h-3 text-[#fbbf24] fill-[#fbbf24] shrink-0" />
                  )}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {!player.isHost && (
                    <span
                      className={`text-[9px] font-mono font-bold ${
                        player.isReady ? 'text-[#fbbf24]' : 'text-[#94a3b8]'
                      }`}
                    >
                      {player.isReady ? (isAr ? 'جاهز' : 'RDY') : '...'}
                    </span>
                  )}
                  {isHost && !player.isHost && (
                    <button
                      type="button"
                      onClick={() => onKickPlayer(player.playerId)}
                      className="w-5 h-5 bg-[#070916] border border-white/20 hover:border-[#fbbf24] flex items-center justify-center cursor-pointer"
                      title={isAr ? 'طرد' : 'Kick'}
                    >
                      <UserX className="w-3 h-3 text-[#fbbf24]" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-[#070916]" dir={isAr ? 'rtl' : 'ltr'}>
      {/* Compact Top Bar */}
      <header className="h-10 px-3 sm:px-5 border-b border-[#3b82f6]/35 bg-[#0b1024] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          {me && (
            <div className="w-7 h-7 border border-[#fbbf24] overflow-hidden bg-[#121938] shrink-0 rounded-sm">
              <OperatorGlyph characterId={me.characterId} />
            </div>
          )}
          <div className="min-w-0">
            <div className="text-xs font-extrabold text-white truncate leading-tight">
              {me?.playerName ?? room.name}
            </div>
            <div className="flex items-center gap-2 text-[10px] font-mono text-[#fbbf24] leading-tight">
              <span>{room.mode}</span>
              {latencyMs !== null && (
                <span className="inline-flex items-center gap-0.5 text-[#93c5fd]">
                  <Wifi className="w-2.5 h-2.5 text-[#38bdf8]" />
                  {latencyMs}ms
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-xs font-bold text-white/90 truncate hidden sm:inline">
            {room.name}
          </span>
          <button
            type="button"
            onClick={onLeaveRoom}
            className="w-7 h-7 border border-[#3b82f6]/35 bg-[#121938] hover:border-[#fbbf24] flex items-center justify-center cursor-pointer shrink-0 rounded"
            title={isAr ? 'الرئيسية' : 'Home'}
          >
            <Home className="w-3.5 h-3.5 text-white" />
          </button>
          <button
            type="button"
            onClick={isHost ? onCloseRoom : onLeaveRoom}
            className="w-7 h-7 border border-[#3b82f6]/35 bg-[#121938] hover:border-[#fbbf24] flex items-center justify-center cursor-pointer shrink-0 rounded"
            title={isHost ? (isAr ? 'إغلاق الغرفة' : 'Close Room') : isAr ? 'مغادرة' : 'Leave'}
          >
            <X className="w-3.5 h-3.5 text-white" />
          </button>
        </div>
      </header>

      {/* Main 2-Column Body (always horizontal on landscape phones) */}
      <main className="flex-1 min-h-0 overflow-y-auto p-2 sm:p-3 max-w-6xl w-full mx-auto flex flex-row gap-2.5">
        {/* LEFT COLUMN: Room ID, Map Card, Rules Summary, LAN Info */}
        <aside className="w-[215px] sm:w-[244px] shrink-0 flex flex-col gap-1.5">
          <div className="bg-[#0b1024] border border-[#3b82f6]/30 border-t-2 border-t-[#fbbf24] p-2 space-y-1.5 rounded-b">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-[10px] font-mono font-bold text-[#94a3b8]">ID</span>
                <span className="text-xs font-mono font-black text-white tracking-wider truncate">
                  {room.code}
                </span>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyInvite()}
                className="w-6 h-6 bg-[#121938] border border-[#3b82f6]/40 hover:border-[#fbbf24] flex items-center justify-center cursor-pointer shrink-0 rounded"
                title={isAr ? 'نسخ الرمز' : 'Copy Code'}
              >
                {copied ? (
                  <Check className="w-3 h-3 text-[#fbbf24]" />
                ) : (
                  <Copy className="w-3 h-3 text-white" />
                )}
              </button>
            </div>

            <MapPreviewBanner mapId={room.mapId} mapName={mapName} />

            <div>
              <div className="text-[11px] font-black tracking-wide text-[#fbbf24] uppercase">
                {room.mode} — {isAr ? 'غرفة مخصصة' : 'CUSTOMIZED'}
              </div>
              <div className="text-[9px] font-bold text-[#cbd5e1] uppercase">
                {room.fillBots ? (isAr ? 'مع بوتات' : 'BOTS FILL') : isAr ? 'لاعبين فقط' : 'PLAYERS ONLY'}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 pt-1 border-t border-white/10 text-[10px] font-mono">
              <div className="flex items-center justify-between">
                <span className="text-[#94a3b8]">{isAr ? 'الجولات' : 'ROUNDS'}</span>
                <span className="font-bold text-white" data-testid="room-rounds-value">{room.roundsToWin}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#94a3b8]">{isAr ? 'البوتات' : 'BOTS'}</span>
                <span className="font-bold text-[#fbbf24] uppercase">
                  {room.fillBots ? room.botDifficulty : 'OFF'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#94a3b8]">HP</span>
                <span className="font-bold text-white">100</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#94a3b8]">AR</span>
                <span className="font-bold text-white">50</span>
              </div>
            </div>
          </div>

          <div className="bg-[#0b1024] border border-[#3b82f6]/30 px-2 py-1 flex items-center justify-between gap-1.5 text-[10px] rounded">
            <div className="flex items-center gap-1 text-[#fbbf24] font-bold min-w-0">
              <Radio className="w-3 h-3 shrink-0" />
              <span className="truncate">
                {networkInfo?.udpDiscoveryActive
                  ? `UDP: ${networkInfo.udpPort}`
                  : 'LAN WS'}
              </span>
            </div>
            <div className="font-mono text-[#93c5fd] truncate shrink-0" dir="ltr">
              {room.hostIp}:{room.port}
            </div>
          </div>
          {matchBanner && (
            <div className="bg-[#1b2450] border border-[#fbbf24] px-2 py-1 text-[10px] font-bold text-[#fbbf24] rounded">
              {matchBanner}
            </div>
          )}
        </aside>

        {/* RIGHT MAIN PANEL */}
        <section className="flex-1 min-w-0 flex flex-col bg-[#0b1024] border border-[#3b82f6]/30 border-t-2 border-t-[#3b82f6] rounded-b">
          <div className="px-2.5 py-1.5 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-1.5 text-xs font-mono font-black text-white">
              <span>{humanCount}/{room.maxPlayers}</span>
              <span className="text-[10px] font-sans font-bold text-[#60a5fa]">
                {isAr ? 'اللاعبون' : 'PLAYERS'}
              </span>
            </div>
            <span className="text-[10px] font-mono text-[#cbd5e1]">
              <span className="text-[#60a5fa]">ALPHA (1)</span> vs <span className="text-[#f87171]">BRAVO (2)</span>
            </span>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-2">
            <div className="grid grid-cols-2 gap-2.5">
              {renderTeamColumn('1', 'alpha', alphaPlayers)}
              {renderTeamColumn('2', 'bravo', bravoPlayers)}
            </div>
          </div>

          {room.allowSpectators && (
            <div className="border-t border-white/10 shrink-0">
              <button
                type="button"
                onClick={() => setShowSpectators((v) => !v)}
                className="w-full px-2.5 py-1 bg-[#121938] hover:bg-[#1b2450] flex items-center justify-between text-[10px] font-extrabold text-white cursor-pointer"
              >
                <span className="flex items-center gap-1">
                  <Eye className="w-3 h-3 text-[#60a5fa]" />
                  <span>
                    {isAr ? 'قائمة المشاهدين' : 'SPECTATOR LIST'} ({spectators.length})
                  </span>
                </span>
                {showSpectators ? (
                  <ChevronDown className="w-3.5 h-3.5 text-[#fbbf24]" />
                ) : (
                  <ChevronUp className="w-3.5 h-3.5 text-[#fbbf24]" />
                )}
              </button>

              {showSpectators && (
                <div className="px-2.5 py-1.5 bg-[#070916] border-t border-white/10 flex flex-wrap items-center gap-1.5">
                  {spectators.length === 0 ? (
                    <span className="text-[10px] text-[#94a3b8]">
                      {isAr ? 'لا يوجد مشاهدون حالياً.' : 'No spectators yet.'}
                    </span>
                  ) : (
                    spectators.map((sp) => (
                      <span
                        key={sp.playerId}
                        className="px-2 py-0.5 bg-[#121938] border border-[#3b82f6]/35 text-[10px] font-bold text-white"
                      >
                        {sp.playerName}
                      </span>
                    ))
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      </main>

      {/* Bottom Action Footer */}
      <footer className="px-3 sm:px-5 py-1.5 border-t border-[#3b82f6]/30 bg-[#0b1024] flex items-center justify-between gap-2 pb-[max(0.4rem,env(safe-area-inset-bottom))] shrink-0">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onSwitchTeam(me?.team === 'alpha' ? 'bravo' : 'alpha')}
            className="h-8 px-2.5 bg-[#121938] border border-[#3b82f6]/40 hover:border-[#fbbf24] text-[11px] font-extrabold text-white flex items-center gap-1 cursor-pointer rounded"
          >
            <Swords className="w-3.5 h-3.5 text-[#fbbf24]" />
            <span>{isAr ? 'تبديل الفريق' : 'SWITCH TEAM'}</span>
          </button>

          {room.allowSpectators && (
            <button
              type="button"
              onClick={() => onSwitchTeam('spectator')}
              className="h-8 px-2.5 bg-[#121938] border border-white/20 hover:border-[#60a5fa] text-[11px] font-bold text-white flex items-center gap-1 cursor-pointer rounded"
            >
              <Eye className="w-3.5 h-3.5 text-[#60a5fa]" />
              <span className="hidden sm:inline">{isAr ? 'مشاهدة' : 'SPECTATE'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setVoiceScope((v) => (v === 'team_only' ? 'all' : 'team_only'))}
            className="h-8 px-2.5 bg-[#121938] border border-white/20 hover:border-[#d4af37] text-[10px] font-bold text-white flex items-center gap-1 cursor-pointer rounded"
          >
            <Volume2 className="w-3.5 h-3.5 text-[#34d399]" />
            <span>{voiceScope === 'team_only' ? (isAr ? 'فريق فقط' : 'TEAM') : isAr ? 'الكل' : 'ALL'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowQrModal((v) => !v)}
            className="h-8 px-2.5 bg-[#121938] border border-white/20 hover:border-[#d4af37] text-[10px] font-bold text-white flex items-center gap-1 cursor-pointer rounded"
          >
            <QrCode className="w-3.5 h-3.5 text-[#d4af37]" />
            <span className="hidden sm:inline">QR</span>
          </button>

          {isHost && roomSettings && onUpdateRoomSettings && (
            <button
              type="button"
              onClick={() => setShowSettingsModal(true)}
              className="h-8 px-2.5 bg-[#121938] border border-[#d4af37]/45 hover:border-[#d4af37] text-[10px] font-bold text-[#f5d77c] flex items-center gap-1 cursor-pointer rounded"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isAr ? 'الإعدادات' : 'RULES'}</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void handleCopyInvite()}
            className="h-8 px-3 bg-white text-[#070916] hover:bg-[#dbeafe] text-[11px] font-black flex items-center gap-1 cursor-pointer rounded"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}
            <span>{copied ? (isAr ? 'تم النسخ' : 'COPIED') : isAr ? 'دعوة الأصدقاء' : 'INVITE'}</span>
          </button>

          {isHost ? (
            <button
              type="button"
              data-testid="btn-room-start-match"
              onClick={onStartMatch}
              disabled={!canStart}
              className="h-8 px-5 sm:px-7 bg-gradient-to-b from-[#fcd34d] to-[#f59e0b] hover:brightness-110 text-[#070916] text-xs font-black tracking-wide flex items-center gap-1.5 cursor-pointer disabled:opacity-40 rounded"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>{isAr ? 'بدء المباراة' : 'START'}</span>
            </button>
          ) : (
            me &&
            me.team !== 'spectator' && (
              <button
                type="button"
                onClick={onToggleReady}
                className={`h-8 px-5 text-xs font-black tracking-wide cursor-pointer border rounded ${
                  me.isReady
                    ? 'bg-[#1b2450] border-[#fbbf24] text-[#fbbf24]'
                    : 'bg-[#fbbf24] border-[#fde68a] text-[#070916]'
                }`}
              >
                {me.isReady ? (isAr ? 'جاهز ✓' : 'READY ✓') : isAr ? 'استعداد' : 'READY'}
              </button>
            )
          )}
        </div>
      </footer>

      {showQrModal && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
          onClick={() => setShowQrModal(false)}
        >
          <div
            className="bg-[#070914] border border-[#d4af37]/45 rounded-xl p-5 flex flex-col items-center gap-3 text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <InlineQrSvg data={`roomgames://join/${room.code}`} size={160} />
            <div className="text-sm font-black font-mono text-[#f5d77c]">{room.code}</div>
            <button
              type="button"
              onClick={() => setShowQrModal(false)}
              className="px-4 py-1.5 rounded bg-white/10 hover:bg-white/20 text-xs font-bold"
            >
              {isAr ? 'إغلاق' : 'Close'}
            </button>
          </div>
        </div>
      )}

      {roomSettings && onUpdateRoomSettings && (
        <RoomSettingsPanel
          open={showSettingsModal}
          value={roomSettings}
          roomCode={room.code}
          onChange={onUpdateRoomSettings}
          onClose={() => setShowSettingsModal(false)}
        />
      )}
    </div>
  );
}
