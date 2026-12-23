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
  Radio,
  Swords,
  UserPlus,
  UserX,
  Wifi,
  X,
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

/** Crisp stylized architectural mini-banner for each real ROOM GAMES map (no fake external images) */
function MapPreviewBanner({ mapId, mapName }: { mapId: string; mapName: string }) {
  const isWhite = mapId === 'white_room';
  const isIsland = mapId === 'small_island';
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
}: RoomLobbyScreenProps) {
  const isAr = lang === 'ar';
  const [copied, setCopied] = useState(false);
  const [showSpectators, setShowSpectators] = useState(false);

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
        {/* Vertical Team Number Strip matching reference #1 */}
        <div
          className={`w-7 sm:w-8 shrink-0 flex flex-col items-center justify-center border border-white/20 ${
            teamNumber === '1'
              ? 'bg-[#19150b] text-[#f2cf66]'
              : 'bg-[#16161a] text-white'
          }`}
        >
          <span className="text-xs sm:text-sm font-mono font-black">{teamNumber}</span>
        </div>

        {/* Stacked flat dark horizontal slot bars */}
        <div className="flex-1 min-w-0 flex flex-col gap-1">
          {slots.map((player, i) => {
            if (!player) {
              return (
                <button
                  key={`${teamKey}-empty-${i}`}
                  type="button"
                  onClick={() => canSwitchHere && onSwitchTeam(teamKey)}
                  className={`h-9 sm:h-10 w-full px-2.5 flex items-center justify-center gap-1.5 border text-[11px] transition-colors ${
                    canSwitchHere
                      ? 'bg-[#111115] border-white/20 text-[#b0b0b8] hover:border-[#d4af37] hover:text-white cursor-pointer'
                      : 'bg-[#0c0c0f] border-white/10 text-[#66666e] cursor-default'
                  }`}
                >
                  {room.fillBots && (
                    <>
                      <Bot className="w-3.5 h-3.5 text-[#8c6d1f]" />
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
                className={`relative h-9 sm:h-10 w-full px-2.5 flex items-center justify-between gap-2 border ${
                  isSelf
                    ? 'bg-[#42330d] border-[#f2cf66] text-white'
                    : 'bg-[#18181d] border-white/20 text-white'
                }`}
              >
                {/* Host gold corner triangle marker matching reference #1 */}
                {player.isHost && (
                  <div
                    className="absolute bottom-0 start-0 w-0 h-0 border-b-[9px] border-b-[#f2cf66] border-e-[9px] border-e-transparent"
                    aria-hidden="true"
                  />
                )}

                <div className="flex items-center gap-2 min-w-0 flex-1 justify-center">
                  <span className="text-xs font-extrabold truncate">
                    {player.playerName}
                  </span>
                  {player.isHost && (
                    <Crown className="w-3 h-3 text-[#f2cf66] fill-[#f2cf66] shrink-0" />
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {!player.isHost && (
                    <span
                      className={`text-[9px] font-mono font-bold ${
                        player.isReady ? 'text-[#f2cf66]' : 'text-[#8e8e96]'
                      }`}
                    >
                      {player.isReady ? (isAr ? 'جاهز' : 'RDY') : '...'}
                    </span>
                  )}
                  {isHost && !player.isHost && (
                    <button
                      type="button"
                      onClick={() => onKickPlayer(player.playerId)}
                      className="w-6 h-6 bg-[#0b0b0d] border border-white/20 hover:border-[#d4af37] flex items-center justify-center cursor-pointer"
                      title={isAr ? 'طرد' : 'Kick'}
                    >
                      <UserX className="w-3 h-3 text-[#d4af37]" />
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
    <div className="fixed inset-0 z-40 flex flex-col bg-[#050506]" dir={isAr ? 'rtl' : 'ltr'}>
      {/* Top Bar matching reference #1 */}
      <header className="h-11 sm:h-12 px-3 sm:px-5 border-b border-[#8c6d1f]/50 bg-[#0b0b0d] flex items-center justify-between gap-2 shrink-0">
        {/* Left: Current Player Mini Badge */}
        <div className="flex items-center gap-2.5 min-w-0">
          {me && (
            <div className="w-7 h-7 sm:w-8 sm:h-8 border border-[#d4af37] overflow-hidden bg-[#141418] shrink-0">
              <OperatorGlyph characterId={me.characterId} />
            </div>
          )}
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-extrabold text-white truncate leading-tight">
              {me?.playerName ?? room.name}
            </div>
            <div className="flex items-center gap-2 text-[10px] font-mono text-[#d4af37] leading-tight">
              <span>{room.mode}</span>
              {latencyMs !== null && (
                <span className="inline-flex items-center gap-0.5 text-white">
                  <Wifi className="w-2.5 h-2.5 text-[#d4af37]" />
                  {latencyMs}ms
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Right: Room Name + Home & Close Icons */}
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs sm:text-sm font-bold text-white/90 truncate hidden sm:inline">
            {room.name}
          </span>
          <button
            type="button"
            onClick={onLeaveRoom}
            className="w-8 h-8 border border-white/20 bg-[#141418] hover:border-[#d4af37] flex items-center justify-center cursor-pointer shrink-0"
            title={isAr ? 'الرئيسية' : 'Home'}
          >
            <Home className="w-4 h-4 text-white" />
          </button>
          <button
            type="button"
            onClick={isHost ? onCloseRoom : onLeaveRoom}
            className="w-8 h-8 border border-white/20 bg-[#141418] hover:border-[#d4af37] flex items-center justify-center cursor-pointer shrink-0"
            title={isHost ? (isAr ? 'إغلاق الغرفة' : 'Close Room') : isAr ? 'مغادرة' : 'Leave'}
          >
            <X className="w-4 h-4 text-white" />
          </button>
        </div>
      </header>

      {/* Main 2-Column Body (landscape-first matching reference #1!) */}
      <main className="flex-1 min-h-0 overflow-y-auto p-2 lg:p-4 max-w-6xl w-full mx-auto flex flex-col sm:flex-row gap-2.5 lg:gap-3">
        {/* LEFT COLUMN: Room ID, Map Card, Rules Summary, LAN Info */}
        <aside className="w-full sm:w-[238px] lg:w-[268px] shrink-0 flex flex-col gap-2">
          <div className="bg-[#0e0e12] border border-white/15 border-t-2 border-t-[#d4af37] p-2 lg:p-2.5 space-y-1.5">
            {/* ID / Code Header Row */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-[11px] font-mono font-bold text-[#9a9aa2]">ID</span>
                <span className="text-sm font-mono font-black text-white tracking-wider truncate">
                  {room.code}
                </span>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyInvite()}
                className="w-7 h-7 bg-[#16161b] border border-white/20 hover:border-[#d4af37] flex items-center justify-center cursor-pointer shrink-0"
                title={isAr ? 'نسخ الرمز' : 'Copy Code'}
              >
                {copied ? (
                  <Check className="w-3.5 h-3.5 text-[#f2cf66]" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-white" />
                )}
              </button>
            </div>

            {/* Map Preview Banner */}
            <MapPreviewBanner mapId={room.mapId} mapName={mapName} />

            {/* Mode Title */}
            <div>
              <div className="text-xs font-black tracking-wide text-[#f2cf66] uppercase">
                {room.mode} — {isAr ? 'غرفة مخصصة' : 'CUSTOMIZED'}
              </div>
              <div className="text-[10px] font-bold text-white/75 uppercase">
                {room.fillBots ? (isAr ? 'مع بوتات' : 'BOTS FILL') : isAr ? 'لاعبين فقط' : 'PLAYERS ONLY'}
              </div>
            </div>

            {/* Compact 2-column Rules Summary Grid */}
            <div className="grid grid-cols-2 gap-x-3 gap-y-1 pt-1.5 border-t border-white/10 text-[10px] font-mono">
              <div className="flex items-center justify-between">
                <span className="text-[#94949c]">{isAr ? 'الجولات' : 'ROUNDS'}</span>
                <span className="font-bold text-white">{room.roundsToWin}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#94949c]">{isAr ? 'البوتات' : 'BOTS'}</span>
                <span className="font-bold text-[#f2cf66] uppercase">
                  {room.fillBots ? room.botDifficulty : 'OFF'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#94949c]">HP</span>
                <span className="font-bold text-white">100</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#94949c]">AR</span>
                <span className="font-bold text-white">50</span>
              </div>
            </div>
          </div>

          {/* Bottom LAN Info Box matching reference #1 lower-left panel */}
          <div className="bg-[#0e0e12] border border-white/15 px-2.5 py-1.5 flex items-center justify-between gap-2 text-[10px]">
            <div className="flex items-center gap-1.5 text-[#f2cf66] font-bold min-w-0">
              <Radio className="w-3 h-3 shrink-0" />
              <span className="truncate">
                {networkInfo?.udpDiscoveryActive
                  ? `${isAr ? 'UDP:' : 'UDP:'} ${networkInfo.udpPort}`
                  : isAr ? 'LAN WS' : 'LAN WS'}
              </span>
            </div>
            <div className="font-mono text-[#a6a6ae] truncate shrink-0" dir="ltr">
              {room.hostIp}:{room.port}
            </div>
          </div>
          {matchBanner && (
            <div className="bg-[#221b09] border border-[#d4af37] px-2.5 py-1 text-[10px] font-bold text-[#f2cf66]">
              {matchBanner}
            </div>
          )}
        </aside>

        {/* RIGHT MAIN PANEL: Numbered Team Columns 1 & 2 + Collapsible Spectator Strip */}
        <section className="flex-1 min-w-0 flex flex-col bg-[#0d0d11] border border-white/15 border-t-2 border-t-[#d4af37]">
          {/* Panel Header: Player Count */}
          <div className="px-3 py-2 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-mono font-black text-white">
              <span>{humanCount}/{room.maxPlayers}</span>
              <span className="text-[10px] font-sans font-bold text-[#d4af37]">
                {isAr ? 'اللاعبون' : 'PLAYERS'}
              </span>
            </div>
            <span className="text-[10px] font-mono text-[#94949c]">
              ALPHA (1) vs BRAVO (2)
            </span>
          </div>

          {/* Two Side-by-Side Numbered Team Slot Columns */}
          <div className="flex-1 min-h-0 overflow-y-auto p-2.5 sm:p-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {renderTeamColumn('1', 'alpha', alphaPlayers)}
              {renderTeamColumn('2', 'bravo', bravoPlayers)}
            </div>
          </div>

          {/* Expandable Spectator List Bar matching reference #1 */}
          {room.allowSpectators && (
            <div className="border-t border-white/15 shrink-0">
              <button
                type="button"
                onClick={() => setShowSpectators((v) => !v)}
                className="w-full px-3 py-1.5 bg-[#15151a] hover:bg-[#1c1c22] flex items-center justify-between text-[11px] font-extrabold text-white cursor-pointer"
              >
                <span className="flex items-center gap-1.5">
                  <Eye className="w-3.5 h-3.5 text-[#d4af37]" />
                  <span>
                    {isAr ? 'قائمة المشاهدين' : 'SPECTATOR LIST'} ({spectators.length})
                  </span>
                </span>
                {showSpectators ? (
                  <ChevronDown className="w-4 h-4 text-[#d4af37]" />
                ) : (
                  <ChevronUp className="w-4 h-4 text-[#d4af37]" />
                )}
              </button>

              {showSpectators && (
                <div className="px-3 py-2 bg-[#0a0a0d] border-t border-white/10 flex flex-wrap items-center gap-2">
                  {spectators.length === 0 ? (
                    <span className="text-[11px] text-[#8e8e96]">
                      {isAr ? 'لا يوجد مشاهدون حالياً.' : 'No spectators yet.'}
                    </span>
                  ) : (
                    spectators.map((sp) => (
                      <span
                        key={sp.playerId}
                        className="px-2.5 py-1 bg-[#141418] border border-white/15 text-[11px] font-bold text-white"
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

      {/* Bottom Action Footer matching reference #1 */}
      <footer className="px-3 sm:px-5 py-2 border-t border-white/15 bg-[#0b0b0d] flex flex-wrap items-center justify-between gap-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] shrink-0">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onSwitchTeam(me?.team === 'alpha' ? 'bravo' : 'alpha')}
            className="h-9 px-3 bg-[#16161b] border border-white/25 hover:border-[#d4af37] text-xs font-extrabold text-white flex items-center gap-1.5 cursor-pointer"
          >
            <Swords className="w-3.5 h-3.5 text-[#f2cf66]" />
            <span>{isAr ? 'تبديل الفريق' : 'SWITCH TEAM'}</span>
          </button>

          {room.allowSpectators && (
            <button
              type="button"
              onClick={() => onSwitchTeam('spectator')}
              className="h-9 px-3 bg-[#16161b] border border-white/20 hover:border-[#d4af37] text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5 text-[#d4af37]" />
              <span className="hidden sm:inline">{isAr ? 'مشاهدة' : 'SPECTATE'}</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopyInvite()}
            className="h-9 px-3 bg-white text-[#050506] hover:bg-[#f2cf66] text-xs font-black flex items-center gap-1.5 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}
            <span>{copied ? (isAr ? 'تم النسخ' : 'COPIED') : isAr ? 'دعوة الأصدقاء' : 'INVITE'}</span>
          </button>

          {isHost ? (
            <button
              type="button"
              onClick={onStartMatch}
              disabled={!canStart}
              className="h-9 px-6 sm:px-9 bg-[#d4af37] hover:bg-[#f2cf66] text-[#050506] text-xs sm:text-sm font-black tracking-wide flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>{isAr ? 'بدء المباراة' : 'START'}</span>
            </button>
          ) : (
            me &&
            me.team !== 'spectator' && (
              <button
                type="button"
                onClick={onToggleReady}
                className={`h-9 px-6 sm:px-8 text-xs sm:text-sm font-black tracking-wide cursor-pointer border ${
                  me.isReady
                    ? 'bg-[#1a1609] border-[#f2cf66] text-[#f2cf66]'
                    : 'bg-[#d4af37] border-[#d4af37] text-[#050506]'
                }`}
              >
                {me.isReady ? (isAr ? 'جاهز ✓' : 'READY ✓') : isAr ? 'استعداد' : 'READY'}
              </button>
            )
          )}
        </div>
      </footer>
    </div>
  );
}
