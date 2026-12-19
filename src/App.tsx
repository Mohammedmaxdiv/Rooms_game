import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Backpack,
  ChevronLeft,
  ChevronRight,
  Crown,
  DoorOpen,
  Loader2,
  Search,
  Server,
  ShoppingBag,
  Trophy,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { playUiTone } from './audio/uiAudio';
import { CharacterSelectorPanel } from './components/CharacterSelectorPanel';
import { CreateRoomModal } from './components/CreateRoomModal';
import { CustomizeCharacterModal } from './components/CustomizeCharacterModal';
import { InventoryModal } from './components/InventoryModal';
import { JoinRoomsScreen } from './components/JoinRoomsScreen';
import { LobbyViewport } from './components/LobbyViewport';
import { RoomGamesLogo } from './components/RoomGamesLogo';
import { RoomLobbyScreen } from './components/RoomLobbyScreen';
import { SettingsModal } from './components/SettingsModal';
import { StatsModal } from './components/StatsModal';
import { StoreModal } from './components/StoreModal';
import { TopPlayerBar } from './components/TopPlayerBar';
import { CHARACTER_MAP } from './data/characters';
import { TRANSLATIONS } from './data/i18n';
import {
  buildWsUrl,
  closeLocalRoom,
  createLocalRoom,
  discoverRooms,
  fetchNetworkInfo,
  RoomSocketClient,
} from './network/roomClient';
import { usePlayerData } from './storage/playerDataStore';
import {
  CharacterId,
  GameMode,
  LobbyScreen,
  MapId,
  NetworkInfoResponse,
  RoomFullState,
  RoomSummary,
} from './types/lobby';

export default function App() {
  const { profile, settings, store } = usePlayerData();
  const [screen, setScreen] = useState<LobbyScreen>('main');
  const [storeTab, setStoreTab] = useState<'outfits' | 'hair' | 'ledger'>('outfits');
  const [resetSignal, setResetSignal] = useState(0);

  // Real local server network status
  const [networkInfo, setNetworkInfo] = useState<NetworkInfoResponse | null>(null);
  const [lanState, setLanState] = useState<'checking' | 'connected' | 'offline'>('checking');

  // Real active room & WebSocket session state
  const socketRef = useRef<RoomSocketClient | null>(null);
  const [activeRoom, setActiveRoom] = useState<RoomFullState | null>(null);
  const [hostToken, setHostToken] = useState<string>('');
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [matchBanner, setMatchBanner] = useState<string>('');

  // Room creation / auto-entry UI state
  const [creatingRoom, setCreatingRoom] = useState(false);
  const [createError, setCreateError] = useState('');
  const [autoStatus, setAutoStatus] = useState<string | null>(null);
  const [toast, setToast] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);

  const t = TRANSLATIONS[settings.language];
  const lang = settings.language;
  const activeCharacter = CHARACTER_MAP[profile.selectedCharacterId];
  const activeCustomization = profile.customizations[profile.selectedCharacterId];

  const showToast = useCallback((kind: 'info' | 'error', text: string) => {
    setToast({ kind, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3400);
  }, []);

  // Keep document lang/dir synced
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = t.dir;
  }, [lang, t.dir]);

  // Poll real /api/network-info for honest LAN status badge
  useEffect(() => {
    let mounted = true;
    const poll = async () => {
      try {
        const info = await fetchNetworkInfo();
        if (!mounted) return;
        setNetworkInfo(info);
        setLanState('connected');
      } catch {
        if (!mounted) return;
        setLanState('offline');
      }
    };
    void poll();
    const id = window.setInterval(() => {
      void poll();
    }, 10000);
    return () => {
      mounted = false;
      window.clearInterval(id);
    };
  }, []);

  // Cleanup WebSocket on unmount
  useEffect(() => {
    return () => {
      socketRef.current?.disconnect();
    };
  }, []);

  const connectToRoomSocket = useCallback(
    async (params: {
      room: RoomSummary;
      role: 'player' | 'spectator';
      password?: string;
      token?: string;
      manualHost?: string;
      manualPort?: number;
      isCreator?: boolean;
    }) => {
      if (!socketRef.current) {
        socketRef.current = new RoomSocketClient();
      }
      const wsUrl = buildWsUrl(params.room.wsPath || '/ws/rooms', params.manualHost, params.manualPort);
      setMatchBanner('');
      setLatencyMs(null);

      await socketRef.current.connect({
        wsUrl,
        roomId: params.room.id,
        playerId: profile.playerId,
        playerName: profile.playerName,
        characterId: profile.selectedCharacterId,
        role: params.role,
        password: params.password,
        hostToken: params.token,
        callbacks: {
          onState: (nextRoom) => {
            setActiveRoom(nextRoom);
            if (nextRoom.status === 'in_match') {
              setMatchBanner(t.matchReadyNotice);
            }
          },
          onError: (msg) => {
            showToast('error', msg);
          },
          onClosed: () => {
            socketRef.current?.disconnect();
            setActiveRoom(null);
            setHostToken('');
            setScreen('main');
            showToast('info', t.roomClosedNotice);
          },
          onKicked: () => {
            socketRef.current?.disconnect();
            setActiveRoom(null);
            setHostToken('');
            setScreen('main');
            showToast('error', t.kickedNotice);
          },
          onDisconnect: () => {
            setActiveRoom((prev) => {
              if (prev) {
                setScreen('main');
                showToast('info', t.disconnectedNotice);
              }
              return null;
            });
            setHostToken('');
          },
          onLatency: (ms) => setLatencyMs(ms),
        },
      });

      if (params.isCreator) {
        store.recordRoomCreated();
      } else {
        store.recordRoomJoined();
      }
      setHostToken(params.token ?? '');
      setScreen('room_lobby');
    },
    [profile.playerId, profile.playerName, profile.selectedCharacterId, showToast, store, t],
  );

  // Real Create Room handler
  const handleCreateRoom = useCallback(
    async (payload: { name: string; password: string; mode: GameMode; mapId: MapId }) => {
      if (creatingRoom) return;
      setCreatingRoom(true);
      setCreateError('');
      try {
        const { room, hostToken: newHostToken } = await createLocalRoom({
          name: payload.name,
          hostPlayerId: profile.playerId,
          hostName: profile.playerName,
          mapId: payload.mapId,
          mode: payload.mode,
          password: payload.password || undefined,
        });

        await connectToRoomSocket({
          room,
          role: 'player',
          password: payload.password || undefined,
          token: newHostToken,
          isCreator: true,
        });
        playUiTone('confirm', settings.sfxEnabled);
      } catch (err) {
        setCreateError(err instanceof Error ? err.message : t.autoFailed);
      } finally {
        setCreatingRoom(false);
      }
    },
    [connectToRoomSocket, creatingRoom, profile.playerId, profile.playerName, settings.sfxEnabled, t.autoFailed],
  );

  // Real Smart Auto-Entry ("دخول روم")
  const handleQuickEnterRoom = useCallback(async () => {
    if (autoStatus !== null) return;
    playUiTone('confirm', settings.sfxEnabled);
    setAutoStatus(t.autoScanning);
    try {
      const rooms = await discoverRooms();
      const openRoom = rooms.find(
        (r) => !r.hasPassword && r.status === 'lobby' && r.availableSlots > 0,
      );

      if (openRoom) {
        setAutoStatus(t.autoJoining);
        await connectToRoomSocket({ room: openRoom, role: 'player' });
        setAutoStatus(null);
      } else {
        setAutoStatus(t.autoCreating);
        window.setTimeout(() => {
          setAutoStatus(null);
          setCreateError('');
          setScreen('create_room');
        }, 480);
      }
    } catch {
      setAutoStatus(null);
      showToast('error', t.autoFailed);
    }
  }, [autoStatus, connectToRoomSocket, settings.sfxEnabled, showToast, t]);

  const handleJoinSelectedRoom = useCallback(
    async (
      room: RoomSummary,
      role: 'player' | 'spectator',
      password?: string,
      manualHost?: string,
      manualPort?: number,
    ) => {
      await connectToRoomSocket({
        room,
        role,
        password,
        manualHost,
        manualPort,
      });
      playUiTone('confirm', settings.sfxEnabled);
    },
    [connectToRoomSocket, settings.sfxEnabled],
  );

  const handleLeaveRoom = useCallback(() => {
    socketRef.current?.send({ type: 'leave_room' });
    socketRef.current?.disconnect();
    setActiveRoom(null);
    setHostToken('');
    setMatchBanner('');
    setScreen('main');
  }, []);

  const handleCloseRoom = useCallback(async () => {
    const roomId = activeRoom?.id;
    const token = hostToken;
    socketRef.current?.send({ type: 'close_room', hostToken: token });
    socketRef.current?.disconnect();
    setActiveRoom(null);
    setHostToken('');
    setMatchBanner('');
    setScreen('main');
    if (roomId && token) {
      await closeLocalRoom(roomId, token).catch(() => {});
    }
  }, [activeRoom?.id, hostToken]);

  const handleSelectCharacter = useCallback(
    (id: CharacterId) => {
      playUiTone('select', settings.sfxEnabled);
      store.selectCharacter(id);
    },
    [settings.sfxEnabled, store],
  );

  const openStore = useCallback(
    (tab: 'outfits' | 'hair' | 'ledger' = 'outfits') => {
      playUiTone('open', settings.sfxEnabled);
      setStoreTab(tab);
      setScreen('store');
    },
    [settings.sfxEnabled],
  );

  const isHost = Boolean(activeRoom && activeRoom.hostPlayerId === profile.playerId && hostToken);
  const ChevronIcon = lang === 'ar' ? ChevronLeft : ChevronRight;
  const defaultRoomName = useMemo(
    () => (lang === 'ar' ? `غرفة ${profile.playerName}` : `${profile.playerName}'s Room`),
    [lang, profile.playerName],
  );

  return (
    <div className="relative w-full h-screen overflow-hidden bg-[#0a0720] text-white select-none">
      {/* Persistent Live 3D GLB/VRM Viewport */}
      <LobbyViewport
        character={activeCharacter}
        customization={activeCustomization}
        graphicsTier={settings.graphicsTier}
        autoRotate={settings.autoRotateCharacter}
        customizeFocus={screen === 'customize'}
        resetSignal={resetSignal}
        loadingLabel={t.loadingModel}
        modelErrorTitle={t.modelErrorTitle}
        retryLabel={t.modelErrorRetry}
        fallbackTitle={t.webglFallbackTitle}
        fallbackDesc={t.webglFallbackDesc}
      />

      {/* Subtle cinematic vignette matching dark purple/blue reference */}
      <div
        className="fixed inset-0 z-[1] pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at 50% 48%, rgba(0,0,0,0) 38%, rgba(10,6,30,0.52) 100%)',
        }}
      />

      {/* Main Lobby HUD */}
      {screen !== 'join_rooms' && screen !== 'room_lobby' && (
        <>
          <TopPlayerBar
            profile={profile}
            t={t}
            onOpenProfile={() => {
              playUiTone('open', settings.sfxEnabled);
              setScreen('customize');
            }}
            onOpenStats={() => {
              playUiTone('open', settings.sfxEnabled);
              setScreen('stats');
            }}
            onOpenStore={openStore}
            onOpenSettings={() => {
              playUiTone('open', settings.sfxEnabled);
              setScreen('settings');
            }}
            onResetView={() => {
              playUiTone('select', settings.sfxEnabled);
              setResetSignal((n) => n + 1);
            }}
          />

          {/* Left Column: Sidebar (Store, Inventory, Stats) + Character Selector (all 8 real GLB/VRM) */}
          <div
            className="fixed start-2.5 sm:start-4 top-16 sm:top-[4.4rem] z-10 flex items-start gap-2 sm:gap-3 pointer-events-none"
            dir="ltr"
          >
            {/* Vertical Side Menu Buttons */}
            <nav className="flex flex-col gap-2 pointer-events-auto" aria-label="Main sections">
              <button
                type="button"
                onClick={() => openStore('outfits')}
                className="w-[62px] sm:w-[70px] py-2 rounded-2xl bg-gradient-to-b from-[#2f1d69]/90 to-[#181040]/90 border border-violet-400/45 hover:border-amber-300/70 backdrop-blur-md shadow-[0_8px_22px_rgba(0,0,0,0.45)] flex flex-col items-center gap-1 transition cursor-pointer"
              >
                <ShoppingBag className="w-5 h-5 text-amber-300" />
                <span className="text-[10px] font-bold text-slate-100 leading-none">{t.storeBtn}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  playUiTone('open', settings.sfxEnabled);
                  setScreen('inventory');
                }}
                className="w-[62px] sm:w-[70px] py-2 rounded-2xl bg-gradient-to-b from-[#2f1d69]/90 to-[#181040]/90 border border-violet-400/45 hover:border-sky-300/70 backdrop-blur-md shadow-[0_8px_22px_rgba(0,0,0,0.45)] flex flex-col items-center gap-1 transition cursor-pointer"
              >
                <Backpack className="w-5 h-5 text-sky-300" />
                <span className="text-[10px] font-bold text-slate-100 leading-none">
                  {t.inventoryBtn}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  playUiTone('open', settings.sfxEnabled);
                  setScreen('stats');
                }}
                className="w-[62px] sm:w-[70px] py-2 rounded-2xl bg-gradient-to-b from-[#2f1d69]/90 to-[#181040]/90 border border-violet-400/45 hover:border-emerald-300/70 backdrop-blur-md shadow-[0_8px_22px_rgba(0,0,0,0.45)] flex flex-col items-center gap-1 transition cursor-pointer"
              >
                <Trophy className="w-5 h-5 text-emerald-300" />
                <span className="text-[10px] font-bold text-slate-100 leading-none">{t.statsBtn}</span>
              </button>
            </nav>

            {/* 8-Character Selector Panel (hidden on very tiny portrait widths while customizing) */}
            <div className="hidden sm:block pointer-events-auto" dir={t.dir}>
              <CharacterSelectorPanel
                selectedId={profile.selectedCharacterId}
                lang={lang}
                t={t}
                onSelect={handleSelectCharacter}
                onOpenCustomize={() => {
                  playUiTone('open', settings.sfxEnabled);
                  setScreen('customize');
                }}
              />
            </div>
          </div>

          {/* Right Column: ROOM GAMES Billboard Emblem + 3 Real Action Buttons */}
          <div
            className="fixed end-2.5 sm:end-5 top-16 sm:top-[4.4rem] bottom-16 sm:bottom-5 z-10 flex flex-col items-end justify-between gap-3 pointer-events-none"
            dir="ltr"
          >
            {/* Billboard Logo */}
            <div className="hidden md:flex flex-col items-center rounded-2xl bg-gradient-to-br from-[#2a135d]/75 via-[#181043]/65 to-[#0c1a42]/70 border border-violet-300/35 px-5 py-3 backdrop-blur-md shadow-[0_14px_38px_rgba(0,0,0,0.45)]">
              <RoomGamesLogo />
            </div>

            {/* 3 Primary Room Buttons */}
            <div className="w-[218px] sm:w-[258px] flex flex-col gap-2.5 pointer-events-auto mt-auto" dir={t.dir}>
              {/* 1. Create Room (Purple) */}
              <button
                type="button"
                onClick={() => {
                  playUiTone('open', settings.sfxEnabled);
                  setCreateError('');
                  setScreen('create_room');
                }}
                className="group w-full min-h-[58px] sm:min-h-[64px] rounded-2xl px-3.5 py-2.5 bg-gradient-to-r from-[#6d28d9] via-[#7c3aed] to-[#4f46e5] hover:brightness-110 active:scale-[0.985] border border-violet-300/60 shadow-[0_10px_28px_rgba(124,58,237,0.48)] flex items-center justify-between gap-2.5 transition cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                    <Server className="w-5 h-5 text-white" />
                  </span>
                  <div className="text-start min-w-0">
                    <div className="text-sm sm:text-base font-extrabold text-white leading-tight truncate">
                      {t.createRoomTitle}
                    </div>
                    <div className="text-[10px] sm:text-[11px] text-violet-100/90 truncate">
                      {t.createRoomSub}
                    </div>
                  </div>
                </div>
                <ChevronIcon className="w-4 h-4 text-white/85 shrink-0" />
              </button>

              {/* 2. Enter Room / Auto Smart Flow (Blue) */}
              <button
                type="button"
                onClick={() => void handleQuickEnterRoom()}
                disabled={autoStatus !== null}
                className="group w-full min-h-[58px] sm:min-h-[64px] rounded-2xl px-3.5 py-2.5 bg-gradient-to-r from-[#0284c7] via-[#2563eb] to-[#1d4ed8] hover:brightness-110 active:scale-[0.985] border border-sky-300/60 shadow-[0_10px_28px_rgba(37,99,235,0.48)] flex items-center justify-between gap-2.5 transition cursor-pointer disabled:opacity-75"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                    {autoStatus ? (
                      <Loader2 className="w-5 h-5 text-white animate-spin" />
                    ) : (
                      <DoorOpen className="w-5 h-5 text-white" />
                    )}
                  </span>
                  <div className="text-start min-w-0">
                    <div className="text-sm sm:text-base font-extrabold text-white leading-tight truncate">
                      {t.enterRoomTitle}
                    </div>
                    <div className="text-[10px] sm:text-[11px] text-sky-100/90 truncate">
                      {t.enterRoomSub}
                    </div>
                  </div>
                </div>
                <ChevronIcon className="w-4 h-4 text-white/85 shrink-0" />
              </button>

              {/* 3. Join Room Browser (Green) */}
              <button
                type="button"
                onClick={() => {
                  playUiTone('open', settings.sfxEnabled);
                  setScreen('join_rooms');
                }}
                className="group w-full min-h-[58px] sm:min-h-[64px] rounded-2xl px-3.5 py-2.5 bg-gradient-to-r from-[#16a34a] via-[#10b981] to-[#059669] hover:brightness-110 active:scale-[0.985] border border-emerald-300/60 shadow-[0_10px_28px_rgba(16,185,129,0.44)] flex items-center justify-between gap-2.5 transition cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                    <Search className="w-5 h-5 text-white" />
                  </span>
                  <div className="text-start min-w-0">
                    <div className="text-sm sm:text-base font-extrabold text-white leading-tight truncate">
                      {t.joinRoomTitle}
                    </div>
                    <div className="text-[10px] sm:text-[11px] text-emerald-100/90 truncate">
                      {t.joinRoomSub}
                    </div>
                  </div>
                </div>
                <ChevronIcon className="w-4 h-4 text-white/85 shrink-0" />
              </button>
            </div>
          </div>

          {/* Mobile compact Character Selector trigger */}
          <div className="fixed start-2.5 bottom-20 z-10 sm:hidden" dir={t.dir}>
            <button
              type="button"
              onClick={() => setScreen('inventory')}
              className="rounded-xl bg-[#1a1244]/90 border border-violet-400/45 px-3 py-2 text-xs font-bold text-white backdrop-blur-md"
            >
              {t.chooseCharacter} (8)
            </button>
          </div>

          {/* Bottom-Left: Real LAN Status + Designer Credit with Gold Crown */}
          <div
            className="fixed start-2.5 sm:start-4 bottom-[max(0.65rem,env(safe-area-inset-bottom))] z-10 flex flex-col gap-1.5 pointer-events-none"
            dir="ltr"
          >
            <div className="inline-flex items-center gap-2 rounded-xl bg-[#140e35]/88 border border-violet-400/40 px-3 py-1.5 backdrop-blur-md w-fit">
              {lanState === 'connected' ? (
                <Wifi className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : lanState === 'offline' ? (
                <WifiOff className="w-4 h-4 text-rose-400 shrink-0" />
              ) : (
                <Loader2 className="w-4 h-4 text-amber-300 animate-spin shrink-0" />
              )}
              <span
                className={`text-[11px] font-bold ${
                  lanState === 'connected'
                    ? 'text-emerald-200'
                    : lanState === 'offline'
                      ? 'text-rose-200'
                      : 'text-amber-200'
                }`}
              >
                {lanState === 'connected'
                  ? t.lanConnected
                  : lanState === 'offline'
                    ? t.lanOffline
                    : t.lanChecking}
              </span>
              {networkInfo && lanState === 'connected' && (
                <span className="hidden sm:inline text-[10px] font-mono text-slate-300">
                  · {networkInfo.activeRoomCount}
                </span>
              )}
            </div>

            <div className="inline-flex items-center gap-2.5 rounded-xl bg-gradient-to-r from-[#231454]/92 to-[#130e31]/86 border border-amber-400/35 px-3 py-1.5 backdrop-blur-md shadow-lg w-fit">
              <Crown className="w-5 h-5 text-amber-400 fill-amber-400/90 drop-shadow-[0_0_8px_rgba(251,191,36,0.55)] shrink-0" />
              <div className="leading-tight">
                <div className="text-[9px] text-slate-300 font-semibold">{t.designedBy}</div>
                <div className="text-xs font-extrabold text-white tracking-wide">
                  {t.designerName}
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Auto-Entry Status Overlay */}
      {autoStatus && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="rounded-2xl bg-[#150f36] border border-sky-400/50 px-5 py-4 flex items-center gap-3 shadow-2xl">
            <Loader2 className="w-5 h-5 text-sky-300 animate-spin shrink-0" />
            <div>
              <div className="text-xs font-extrabold text-white">{t.autoEnteringTitle}</div>
              <div className="text-[11px] text-sky-200 mt-0.5">{autoStatus}</div>
            </div>
          </div>
        </div>
      )}

      {/* Modals & Sub-Screens */}
      {screen === 'customize' && (
        <CustomizeCharacterModal
          profile={profile}
          lang={lang}
          t={t}
          onClose={() => setScreen('main')}
          onChangeName={(name) => store.setPlayerName(name)}
          onChangeAvatar={(id) => store.setAvatarCharacter(id)}
          onUpdateCustomization={(id, patch) => store.updateCharacterCustomization(id, patch)}
          onResetCustomization={(id) => store.resetCharacterCustomization(id)}
          onOpenStore={(tab) => openStore(tab)}
        />
      )}

      {screen === 'create_room' && (
        <CreateRoomModal
          lang={lang}
          t={t}
          defaultRoomName={defaultRoomName}
          isSubmitting={creatingRoom}
          errorMessage={createError}
          onSubmit={(payload) => void handleCreateRoom(payload)}
          onClose={() => setScreen('main')}
        />
      )}

      {screen === 'join_rooms' && (
        <JoinRoomsScreen
          lang={lang}
          t={t}
          onJoinRoom={handleJoinSelectedRoom}
          onCreateShortcut={() => {
            setCreateError('');
            setScreen('create_room');
          }}
          onBack={() => setScreen('main')}
        />
      )}

      {screen === 'room_lobby' && activeRoom && (
        <RoomLobbyScreen
          room={activeRoom}
          currentPlayerId={profile.playerId}
          isHost={isHost}
          latencyMs={latencyMs}
          networkInfo={networkInfo}
          matchBanner={matchBanner}
          lang={lang}
          t={t}
          onToggleReady={() => {
            socketRef.current?.send({ type: 'toggle_ready' });
          }}
          onSwitchTeam={(team) => socketRef.current?.send({ type: 'switch_team', team })}
          onKickPlayer={(targetPlayerId) =>
            socketRef.current?.send({ type: 'kick_player', targetPlayerId, hostToken })
          }
          onStartMatch={() => socketRef.current?.send({ type: 'start_match', hostToken })}
          onLeaveRoom={handleLeaveRoom}
          onCloseRoom={() => void handleCloseRoom()}
        />
      )}

      {screen === 'store' && (
        <StoreModal
          profile={profile}
          initialTab={storeTab}
          lang={lang}
          t={t}
          onPurchaseOutfit={(id) => store.purchaseOutfit(id)}
          onPurchaseHairstyle={(id) => store.purchaseHairstyle(id)}
          onEquipOutfit={(outfitId, tintHex) =>
            store.updateCharacterCustomization(profile.selectedCharacterId, {
              outfitId,
              outfitTintHex: tintHex,
            })
          }
          onEquipHairstyle={(hairStyleId, hairColorHex, visorHex) =>
            store.updateCharacterCustomization(profile.selectedCharacterId, {
              hairStyleId,
              hairColorHex,
              visorHex,
            })
          }
          onClose={() => setScreen('main')}
        />
      )}

      {screen === 'inventory' && (
        <InventoryModal
          profile={profile}
          lang={lang}
          t={t}
          onSelectCharacter={(id) => {
            handleSelectCharacter(id);
          }}
          onEquipOutfit={(outfitId, tintHex) =>
            store.updateCharacterCustomization(profile.selectedCharacterId, {
              outfitId,
              outfitTintHex: tintHex,
            })
          }
          onEquipHairstyle={(hairStyleId, hairColorHex, visorHex) =>
            store.updateCharacterCustomization(profile.selectedCharacterId, {
              hairStyleId,
              hairColorHex,
              visorHex,
            })
          }
          onClose={() => setScreen('main')}
        />
      )}

      {screen === 'stats' && (
        <StatsModal profile={profile} lang={lang} t={t} onClose={() => setScreen('main')} />
      )}

      {screen === 'settings' && (
        <SettingsModal
          settings={settings}
          t={t}
          onUpdateSettings={(patch) => store.updateSettings(patch)}
          onResetAllData={() => store.resetAll()}
          onClose={() => setScreen('main')}
        />
      )}

      {/* Toast Notice */}
      {toast && (
        <div
          className={`fixed top-16 left-1/2 -translate-x-1/2 z-[60] rounded-xl px-4 py-2 text-xs font-bold shadow-2xl border backdrop-blur-md ${
            toast.kind === 'error'
              ? 'bg-rose-900/90 border-rose-400/50 text-rose-100'
              : 'bg-indigo-950/90 border-sky-400/50 text-sky-100'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
