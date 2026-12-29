import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pause, RotateCw } from 'lucide-react';
import { playUiTone } from './systems/audio/uiAudio';
import { CharactersPage } from './systems/player/CharactersPage';
import { CreateRoomModal } from './systems/lobby/CreateRoomModal';
import { JoinRoomsScreen } from './systems/lobby/JoinRoomsScreen';
import { LobbyViewport } from './systems/lobby/LobbyViewport';
import { LevelUpCelebrationModal } from './systems/lobby/LevelUpCelebrationModal';
import { MainLobbyOverlay } from './systems/lobby/MainLobbyOverlay';
import { RoomLobbyScreen } from './systems/lobby/RoomLobbyScreen';
const CustomizeCharacterModal = lazy(() =>
  import('./systems/player/CustomizeCharacterModal').then((m) => ({
    default: m.CustomizeCharacterModal,
  })),
);
const InventoryModal = lazy(() =>
  import('./systems/shop/InventoryModal').then((m) => ({ default: m.InventoryModal })),
);
const SettingsModal = lazy(() =>
  import('./systems/ui/SettingsModal').then((m) => ({ default: m.SettingsModal })),
);
const StatsModal = lazy(() =>
  import('./systems/ui/StatsModal').then((m) => ({ default: m.StatsModal })),
);
const StoreModal = lazy(() =>
  import('./systems/shop/StoreModal').then((m) => ({ default: m.StoreModal })),
);
const MissionsModal = lazy(() =>
  import('./systems/ui/MissionsModal').then((m) => ({ default: m.MissionsModal })),
);
const RewardsModal = lazy(() =>
  import('./systems/ui/RewardsModal').then((m) => ({ default: m.RewardsModal })),
);
const ModesModal = lazy(() =>
  import('./systems/lobby/ModesModal').then((m) => ({ default: m.ModesModal })),
);
import { CHARACTERS, CHARACTER_MAP } from './data/characters/characters';
import { TRANSLATIONS } from './data/i18n';
import { preloadMatchAssets, startBackgroundAssetPreload } from './systems/game/assetPreloader';
import { MatchEngine, MatchHudSnapshot, MatchInputState } from './systems/game/MatchEngine';
import { clearUnusedMapCache } from './systems/maps/mapLoader';
import { DEFAULT_ROOM_SETTINGS, RoomCustomSettings } from './shared/types/roomSettings';
import { RoundShopOverlay } from './systems/shop/RoundShopOverlay';
import {
  buildWsUrl,
  closeLocalRoom,
  createLocalRoom,
  discoverRooms,
  fetchNetworkInfo,
  resolveRoomEndpoint,
  RoomSocketClient,
} from './systems/network/roomClient';
import {
  getActiveHudControls,
  HudLayoutState,
  loadHudLayoutState,
  saveHudLayoutState,
} from './systems/player/hudLayoutStore';
import { usePlayerData } from './systems/player/playerDataStore';
import { CameraPreset } from './systems/lobby/LobbyScene';
import {
  BotDifficulty,
  CharacterId,
  EmoteId,
  GameMode,
  GlooWallSkinId,
  LobbyScreen,
  MapId,
  MatchResultSummary,
  NetworkInfoResponse,
  RoomFullState,
  RoomParticipant,
  RoomSummary,
  VoiceMode,
} from './shared/types/lobby';
import { HudEditorModal } from './systems/ui/HudEditorModal';
import { MatchHud } from './systems/ui/MatchHud';
import { MatchResultsModal } from './systems/ui/MatchResultsModal';
import { ProfileModal } from './systems/ui/ProfileModal';
import { RoomsGatewayPage } from './systems/lobby/RoomsGatewayPage';

function buildMatchParticipants(room: RoomFullState): RoomParticipant[] {
  const activeHumans = room.participants.filter((p) => p.team === 'alpha' || p.team === 'bravo');
  if (!room.fillBots) return activeHumans;

  const perTeam = Math.max(1, Math.floor(room.maxPlayers / 2));
  const result: RoomParticipant[] = [...activeHumans];
  const alphaCount = activeHumans.filter((p) => p.team === 'alpha').length;
  const bravoCount = activeHumans.filter((p) => p.team === 'bravo').length;

  // Lightweight full-3D rigged characters for bots so 4v4 stays silky smooth on mobile GPUs
  // (keeps all luxury GLBs selectable by players while eliminating 700K+ tri spikes & cylinders)
  const ALPHA_BOT_CHARS: CharacterId[] = ['swat_ops', 'david_striker', 'racer_apex', 'fares_medic'];
  const BRAVO_BOT_CHARS: CharacterId[] = ['alex_hunter', 'ely_commando', 'khalid_sniper', 'adam_breacher'];
  const pickBotChar = (seed: number, team: 'alpha' | 'bravo'): CharacterId => {
    const list = team === 'alpha' ? ALPHA_BOT_CHARS : BRAVO_BOT_CHARS;
    return list[seed % list.length];
  };
  const ALPHA_BOT_OUTFITS = [
    { id: 'hoodie_navy', tint: '#1f3a5f' },
    { id: 'hoodie_black', tint: '#18181d' },
    { id: 'hoodie_forest', tint: '#2f4f38' },
    { id: 'hoodie_white', tint: '#f4f4f5' },
  ];
  const BRAVO_BOT_OUTFITS = [
    { id: 'hoodie_crimson', tint: '#8b1e24' },
    { id: 'tshirt_sand', tint: '#b89b63' },
    { id: 'hoodie_gold', tint: '#d4af37' },
    { id: 'hoodie_black', tint: '#18181d' },
  ];
  const BOT_HEADGEAR = [
    { id: 'head_cap', color: '#1c1f26' },
    { id: 'head_helmet', color: '#2f3e46' },
    { id: 'head_beret', color: '#8b1e24' },
    { id: 'head_aviator', color: '#111827' },
    { id: 'head_goggles', color: '#18181b' },
  ];
  let botIdx = 1;

  for (let i = alphaCount; i < perTeam; i++) {
    const outfit = ALPHA_BOT_OUTFITS[botIdx % ALPHA_BOT_OUTFITS.length];
    const head = BOT_HEADGEAR[botIdx % BOT_HEADGEAR.length];
    result.push({
      playerId: `bot-alpha-${botIdx}`,
      playerName: `BOT_A${botIdx}`,
      characterId: pickBotChar(botIdx, 'alpha'),
      team: 'alpha',
      slotIndex: i,
      isHost: false,
      isReady: true,
      isBot: true,
      customization: {
        outfitId: outfit.id,
        outfitTintHex: outfit.tint,
        hairStyleId: head.id,
        hairColorHex: head.color,
      },
      joinedAt: Date.now() + botIdx,
    });
    botIdx += 1;
  }

  for (let i = bravoCount; i < perTeam; i++) {
    const outfit = BRAVO_BOT_OUTFITS[botIdx % BRAVO_BOT_OUTFITS.length];
    const head = BOT_HEADGEAR[(botIdx + 2) % BOT_HEADGEAR.length];
    result.push({
      playerId: `bot-bravo-${botIdx}`,
      playerName: `BOT_B${botIdx}`,
      characterId: pickBotChar(botIdx, 'bravo'),
      team: 'bravo',
      slotIndex: i,
      isHost: false,
      isReady: true,
      isBot: true,
      customization: {
        outfitId: outfit.id,
        outfitTintHex: outfit.tint,
        hairStyleId: head.id,
        hairColorHex: head.color,
      },
      joinedAt: Date.now() + botIdx,
    });
    botIdx += 1;
  }

  return result;
}

export default function App() {
  const { profile, settings, store } = usePlayerData();
  const [screen, setScreen] = useState<LobbyScreen>('main');
  const [previousScreen, setPreviousScreen] = useState<LobbyScreen>('main');
  const [resetSignal, setResetSignal] = useState(0);
  const [levelUpSignal, setLevelUpSignal] = useState(0);
  const celebratedAchievedAtRef = useRef<number | null>(null);
  const [lobbyMapId, setLobbyMapId] = useState<MapId>(() => {
    try {
      const saved = localStorage.getItem('rg_lobby_map_id') as MapId | null;
      if (saved && ['battle_island', 'white_room', 'small_island', 'tower_room', 'jungle_ruins'].includes(saved)) {
        return saved;
      }
    } catch {
      // ignore storage errors
    }
    return 'small_island';
  });
  const [lobbyMode, setLobbyMode] = useState<GameMode>(() => {
    try {
      const saved = localStorage.getItem('rg_lobby_mode') as GameMode | null;
      if (saved && ['1v1', '2v2', '3v3', '4v4'].includes(saved)) return saved;
    } catch {
      // ignore storage errors
    }
    return '4v4';
  });
  const [emoteSignal, setEmoteSignal] = useState<{ id: EmoteId; seq: number } | null>(null);

  // Lobby 3D camera controls (used during Customize mode)
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('lobby');
  const [cameraZoom, setCameraZoom] = useState(1);

  // HUD Layout persistent state
  const [hudLayoutState, setHudLayoutState] = useState<HudLayoutState>(() => loadHudLayoutState());
  const activeHudControls = useMemo(
    () => getActiveHudControls(hudLayoutState),
    [hudLayoutState],
  );

  // Real local server network status
  const [networkInfo, setNetworkInfo] = useState<NetworkInfoResponse | null>(null);
  const [lanState, setLanState] = useState<'checking' | 'connected' | 'offline'>('checking');

  // Real active room & WebSocket session state
  const socketRef = useRef<RoomSocketClient | null>(null);
  const [activeRoom, setActiveRoom] = useState<RoomFullState | null>(null);
  const [hostToken, setHostToken] = useState<string>('');
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [matchBanner, setMatchBanner] = useState<string>('');

  // Active Match Engine state
  const matchMountRef = useRef<HTMLDivElement | null>(null);
  const matchEngineRef = useRef<MatchEngine | null>(null);
  const [matchHud, setMatchHud] = useState<MatchHudSnapshot | null>(null);
  const [matchPaused, setMatchPaused] = useState(false);
  const [inMatchHudEditor, setInMatchHudEditor] = useState(false);
  const [matchResult, setMatchResult] = useState<MatchResultSummary | null>(null);
  const [activeMatchRoom, setActiveMatchRoom] = useState<RoomFullState | null>(null);
  const [roomCustomSettings, setRoomCustomSettings] = useState<RoomCustomSettings>(DEFAULT_ROOM_SETTINGS);

  // Room creation / auto-entry UI state
  const [creatingRoom, setCreatingRoom] = useState(false);
  const [createError, setCreateError] = useState('');
  const [autoStatus, setAutoStatus] = useState<string | null>(null);
  const [toast, setToast] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);

  const t = TRANSLATIONS[settings.language];
  const lang = settings.language;
  const isAr = lang === 'ar';
  const activeCharacter = CHARACTER_MAP[profile.selectedCharacterId];
  const activeCustomization = profile.customizations[profile.selectedCharacterId];
  const effectiveCustomization = useMemo(
    () => ({
      ...activeCustomization,
      backpackId: profile.equippedBackpackId,
      meleeId: profile.equippedMeleeId,
    }),
    [activeCustomization, profile.equippedBackpackId, profile.equippedMeleeId],
  );

  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback((kind: 'info' | 'error', text: string) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ kind, text });
    toastTimerRef.current = window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
      toastTimerRef.current = null;
    }, 3200);
  }, []);
  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const handleUpdateHudLayout = useCallback((next: HudLayoutState) => {
    setHudLayoutState(next);
    saveHudLayoutState(next);
  }, []);

  // Poll real local server network status (never starts a room server automatically)
  const refreshNetwork = useCallback(async () => {
    try {
      const info = await fetchNetworkInfo();
      setNetworkInfo(info);
      setLanState('connected');
    } catch {
      setNetworkInfo(null);
      setLanState('offline');
    }
  }, []);

  useEffect(() => {
    void refreshNetwork();
    const timer = window.setInterval(() => {
      void refreshNetwork();
    }, 10000);
    return () => window.clearInterval(timer);
  }, [refreshNetwork]);

  // Sync RTL/LTR & document language + live settings into active match + gently warm animations/weapons
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = isAr ? 'rtl' : 'ltr';
  }, [lang, isAr]);

  useEffect(() => {
    matchEngineRef.current?.updateSettings(settings);
  }, [settings]);

  useEffect(() => {
    startBackgroundAssetPreload(effectiveCustomization.weaponId, profile.selectedCharacterId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Trigger the Lobby 3D level-up burst ONLY when the player is in the Main Lobby with a pending level-up
  useEffect(() => {
    const pending = profile.pendingLevelUp;
    if (screen === 'main' && pending && celebratedAchievedAtRef.current !== pending.achievedAt) {
      celebratedAchievedAtRef.current = pending.achievedAt;
      setLevelUpSignal((s) => s + 1);
    }
  }, [screen, profile.pendingLevelUp]);

  // Enforce Landscape-Only mode across Web, Mobile Browsers & Android WebView
  const [isPortraitMobile, setIsPortraitMobile] = useState(false);
  useEffect(() => {
    const checkOrientation = () => {
      const portrait = window.innerHeight > window.innerWidth && window.innerWidth < 900;
      setIsPortraitMobile(portrait);
    };
    checkOrientation();
    window.addEventListener('resize', checkOrientation);
    window.addEventListener('orientationchange', checkOrientation);

    const tryLockLandscape = () => {
      const orient = window.screen.orientation as ScreenOrientation & {
        lock?: (mode: string) => Promise<void>;
      };
      if (orient && typeof orient.lock === 'function') {
        orient.lock('landscape').catch(() => {
          // Browsers require fullscreen/gesture or ignore on desktop
        });
      }
    };
    tryLockLandscape();
    window.addEventListener('pointerdown', tryLockLandscape, { once: true });

    return () => {
      window.removeEventListener('resize', checkOrientation);
      window.removeEventListener('orientationchange', checkOrientation);
    };
  }, []);

  const disconnectSocket = useCallback(() => {
    socketRef.current?.disconnect();
    socketRef.current = null;
    setLatencyMs(null);
  }, []);

  // Dispose match engine safely
  const stopMatchEngine = useCallback(() => {
    if (matchEngineRef.current) {
      matchEngineRef.current.dispose();
      matchEngineRef.current = null;
    }
    setMatchHud(null);
    setMatchPaused(false);
    setInMatchHudEditor(false);
  }, []);

  // Mount real 3D MatchEngine when entering 'match' screen
  useEffect(() => {
    if (screen !== 'match' || !activeMatchRoom || !matchMountRef.current) return;

    const mountEl = matchMountRef.current;
    const participants = buildMatchParticipants(activeMatchRoom);
    const localCustom = effectiveCustomization;
    clearUnusedMapCache(activeMatchRoom.mapId);
    void preloadMatchAssets({
      mapId: activeMatchRoom.mapId,
      characterIds: participants.map((p) => p.characterId),
    });

    const engine = new MatchEngine(mountEl, {
      roomName: activeMatchRoom.name,
      mapId: activeMatchRoom.mapId,
      mode: activeMatchRoom.mode,
      roundsToWin: activeMatchRoom.roundsToWin || 4,
      botDifficulty: activeMatchRoom.botDifficulty ?? 'medium',
      participants,
      localPlayerId: profile.playerId,
      localCustomization: localCustom,
      settings,
      isLocalPractice: activeMatchRoom.participants.length <= 1,
      roomSettings: {
        ...roomCustomSettings,
        roomTheme: activeMatchRoom.mapId === 'white_room' ? 'white' : roomCustomSettings.roomTheme,
      },
      ownedLobbyWeapons: profile.ownedWeapons ?? [],
      onHudUpdate: (snap) => setMatchHud(snap),
      onMatchEnd: (summary) => {
        if (activeMatchRoom.code !== 'TRN0') {
          store.recordMatchResult(summary);
        }
        setMatchResult(summary);
        if (hostToken && socketRef.current) {
          socketRef.current.send({ type: 'match_end', hostToken });
        }
        stopMatchEngine();
        setScreen('match_results');
      },
      onSendTransform: (state) => {
        socketRef.current?.send({
          type: 'player_transform',
          ...state,
        });
      },
      onSendMatchEvent: (event) => {
        socketRef.current?.send({
          type: 'match_event',
          event,
        });
      },
    });
    matchEngineRef.current = engine;

    const onResize = () => {
      if (!matchMountRef.current || !matchEngineRef.current) return;
      matchEngineRef.current.updateSize(
        matchMountRef.current.clientWidth,
        matchMountRef.current.clientHeight,
      );
    };
    window.addEventListener('resize', onResize);

    // Keyboard controls for desktop testing
    const keys = new Set<string>();
    const syncKeys = () => {
      const mx = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) -
        (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      const my = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) -
        (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
      engine.setInputState({
        moveX: mx,
        moveY: my,
        isCrouching: keys.has('KeyC'),
        isRunningHold: keys.has('ShiftLeft') || keys.has('ShiftRight'),
      });
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        setMatchPaused((p) => {
          const next = !p;
          engine.setPaused(next);
          return next;
        });
        return;
      }
      keys.add(e.code);
      if (!e.repeat) {
        if (e.code === 'Space') engine.setInputState({ jumpQueued: true });
        if (e.code === 'KeyR') engine.setInputState({ reloadQueued: true });
        if (e.code === 'KeyH') engine.setInputState({ healQueued: true });
        if (e.code === 'KeyG') engine.setInputState({ glooQueued: true });
        if (e.code === 'KeyX') engine.setInputState({ glooCancelQueued: true });
        if (e.code === 'KeyE') engine.setInputState({ lootQueued: true });
        if (e.code === 'KeyF') engine.setInputState({ doorInteractQueued: true });
        if (e.code === 'KeyQ') engine.setInputState({ switchWeaponQueued: true });
        if (e.code === 'KeyV') engine.setInputState({ grenadeQueued: true });
        if (e.code === 'KeyB') engine.setInputState({ isRevivingHold: true });
        if (e.code === 'KeyT') engine.setInputState({ skillQueued: true });
      }
      syncKeys();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys.delete(e.code);
      if (e.code === 'KeyB') engine.setInputState({ isRevivingHold: false });
      syncKeys();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      stopMatchEngine();
    };
    // Intentionally tied to entering a match session
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen, activeMatchRoom]);

  // Connect WebSocket client to a real server room
  const connectToRoom = useCallback(
    async (
      room: RoomSummary,
      role: 'player' | 'spectator',
      options?: { password?: string; hostToken?: string; manualHost?: string; manualPort?: number },
    ) => {
      disconnectSocket();
      const client = new RoomSocketClient();
      socketRef.current = client;

      const ep = resolveRoomEndpoint(room, options?.manualHost, options?.manualPort);
      const wsUrl = buildWsUrl(room.wsPath, ep.host, ep.port);
      await client.connect({
        wsUrl,
        roomId: room.id,
        playerId: profile.playerId,
        playerName: profile.playerName,
        characterId: profile.selectedCharacterId,
        role,
        password: options?.password,
        hostToken: options?.hostToken,
        callbacks: {
          onState: (roomState) => {
            setActiveRoom(roomState);
            if (roomState.status === 'in_match') {
              setActiveMatchRoom((prev) => (prev && prev.id === roomState.id ? prev : roomState));
              setScreen((curr) => (curr === 'room_lobby' ? 'match' : curr));
              setMatchBanner(
                isAr ? 'بدأت المباراة الآن!' : 'Match started!',
              );
            } else {
              setMatchBanner('');
            }
          },
          onError: (message) => {
            showToast('error', message);
          },
          onClosed: () => {
            stopMatchEngine();
            setActiveRoom(null);
            setActiveMatchRoom(null);
            setHostToken('');
            disconnectSocket();
            setScreen('rooms_gateway');
            showToast('info', isAr ? 'تم إغلاق الغرفة من المضيف.' : 'Room closed by host.');
          },
          onKicked: () => {
            stopMatchEngine();
            setActiveRoom(null);
            setActiveMatchRoom(null);
            setHostToken('');
            disconnectSocket();
            setScreen('rooms_gateway');
            showToast('error', isAr ? 'تم طردك من الغرفة.' : 'You were kicked from the room.');
          },
          onDisconnect: () => {
            setLatencyMs(null);
          },
          onLatency: (ms) => setLatencyMs(ms),
          onRemoteTransform: (packet) => {
            matchEngineRef.current?.applyRemotePlayerState(packet.playerId, packet);
          },
          onMatchEvent: (event) => {
            matchEngineRef.current?.applyRemoteMatchEvent(event);
          },
        },
      });
      setScreen('room_lobby');
    },
    [disconnectSocket, profile.playerId, profile.playerName, profile.selectedCharacterId, showToast, stopMatchEngine, isAr],
  );

  // Action: Create Room (starts server ONLY on confirmation inside modal)
  const handleCreateRoom = async (payload: {
    name: string;
    password: string;
    mode: GameMode;
    mapId: MapId;
    roundsToWin: number;
    fillBots: boolean;
    botDifficulty: BotDifficulty;
    allowSpectators: boolean;
    voiceMode: VoiceMode;
    roomSettings?: RoomCustomSettings;
  }) => {
    setCreatingRoom(true);
    setCreateError('');
    try {
      if (payload.roomSettings) {
        setRoomCustomSettings(payload.roomSettings);
      } else {
        setRoomCustomSettings((prev) => ({
          ...prev,
          roomTheme: payload.mapId === 'white_room' ? 'white' : 'red',
        }));
      }
      store.updateSettings({ voiceMode: payload.voiceMode });
      const created = await createLocalRoom({
        name: payload.name,
        hostPlayerId: profile.playerId,
        hostName: profile.playerName,
        mapId: payload.mapId,
        mode: payload.mode,
        password: payload.password,
        roundsToWin: payload.roundsToWin,
        fillBots: payload.fillBots,
        botDifficulty: payload.botDifficulty,
        allowSpectators: payload.allowSpectators,
      });
      setHostToken(created.hostToken);
      store.recordRoomCreated();
      await connectToRoom(created.room, 'player', { hostToken: created.hostToken });
      playUiTone('confirm', settings.sfxEnabled);
    } catch (err) {
      setCreateError(
        err instanceof Error
          ? err.message
          : isAr ? 'تعذر إنشاء الغرفة.' : 'Failed to create room.',
      );
    } finally {
      setCreatingRoom(false);
    }
  };

  // Action: Auto Enter Room (joins open room, or automatically starts a host server & creates one)
  const handleAutoEnter = async () => {
    if (autoStatus) return;
    playUiTone('select', settings.sfxEnabled);
    setAutoStatus(isAr ? 'جاري البحث عن غرف متاحة...' : 'Scanning rooms...');
    try {
      const rooms = await discoverRooms();
      const openRoom = rooms.find(
        (r) => !r.hasPassword && r.status === 'lobby' && r.availableSlots > 0,
      );
      if (openRoom) {
        setAutoStatus(
          isAr ? `تم العثور على غرفة: ${openRoom.name}` : `Joining ${openRoom.name}...`,
        );
        await connectToRoom(openRoom, 'player');
        store.recordRoomJoined();
        setAutoStatus(null);
        return;
      }

      // No room or server found -> automatically spin up a host server & room right away!
      setAutoStatus(isAr ? 'جاري إنشاء سيرفر وغرفة تلقائياً...' : 'Auto-starting host server...');
      const created = await createLocalRoom({
        name: defaultRoomName,
        hostPlayerId: profile.playerId,
        hostName: profile.playerName,
        mapId: 'white_room',
        mode: '2v2',
        roundsToWin: 4,
        fillBots: true,
        allowSpectators: true,
      });
      setHostToken(created.hostToken);
      store.recordRoomCreated();
      await connectToRoom(created.room, 'player', { hostToken: created.hostToken });
      playUiTone('confirm', settings.sfxEnabled);
      setAutoStatus(null);
    } catch (err) {
      setAutoStatus(null);
      setCreateError(
        err instanceof Error
          ? err.message
          : isAr
            ? 'تعذر بدء الغرفة.'
            : 'Unable to start room.',
      );
      setScreen('create_room');
    }
  };

  const handleJoinRoom = async (
    room: RoomSummary,
    role: 'player' | 'spectator',
    password?: string,
    manualHost?: string,
    manualPort?: number,
  ) => {
    await connectToRoom(room, role, { password, manualHost, manualPort });
    store.recordRoomJoined();
  };

  const handleLeaveRoom = () => {
    socketRef.current?.send({ type: 'leave_room' });
    disconnectSocket();
    stopMatchEngine();
    setActiveRoom(null);
    setActiveMatchRoom(null);
    setHostToken('');
    setMatchBanner('');
    setScreen('rooms_gateway');
  };

  const handleCloseRoom = async () => {
    if (activeRoom && hostToken) {
      socketRef.current?.send({ type: 'close_room', hostToken });
      await closeLocalRoom(activeRoom.id, hostToken).catch(() => {});
    }
    disconnectSocket();
    stopMatchEngine();
    setActiveRoom(null);
    setActiveMatchRoom(null);
    setHostToken('');
    setMatchBanner('');
    setScreen('rooms_gateway');
  };

  const isHost = Boolean(activeRoom && activeRoom.hostPlayerId === profile.playerId && hostToken);
  const defaultRoomName = useMemo(
    () => (isAr ? `غرفة ${profile.playerName}` : `${profile.playerName}'s Room`),
    [isAr, profile.playerName],
  );

  const handleMatchInput = useCallback((patch: Partial<MatchInputState>) => {
    matchEngineRef.current?.setInputState(patch);
  }, []);

  const handleLookDelta = useCallback((dx: number, dy: number, isFireDrag?: boolean) => {
    matchEngineRef.current?.addLookDelta(dx, dy, Boolean(isFireDrag));
  }, []);

  const handleFirePanVelocity = useCallback((vx: number, vy: number) => {
    matchEngineRef.current?.setFirePanVelocity(vx, vy);
  }, []);

  const handleMatchPause = useCallback(() => {
    setMatchPaused(true);
    matchEngineRef.current?.setPaused(true);
  }, []);

  const handleCycleSpectator = useCallback(() => {
    matchEngineRef.current?.cycleSpectatorTarget();
  }, []);

  const handleBuyShopWeapon = useCallback((w: Parameters<NonNullable<typeof matchEngineRef.current>['buyShopWeapon']>[0]) => {
    matchEngineRef.current?.buyShopWeapon(w);
  }, []);

  const handleBuyShopTool = useCallback((id: string, price: number) => {
    matchEngineRef.current?.buyShopTool(id, price);
  }, []);

  const handleBuyShopArmor = useCallback((item: Parameters<NonNullable<typeof matchEngineRef.current>['buyShopArmor']>[0]) => {
    matchEngineRef.current?.buyShopArmor(item);
  }, []);

  const handleSelectShopLoadout = useCallback((ids: string[]) => {
    matchEngineRef.current?.selectLoadout(ids);
  }, []);

  const handleSelectShopPerk = useCallback((perk: 'bleed' | 'field_rec' | 'fast_rev') => {
    matchEngineRef.current?.setSelectedPerk(perk);
  }, []);

  const handleCloseRoundShop = useCallback(() => {
    matchEngineRef.current?.setRoundShopOpen(false);
  }, []);

  const handleReopenRoundShop = useCallback(() => {
    matchEngineRef.current?.setRoundShopOpen(true);
  }, []);

  const handleOpenCustomize = () => {
    playUiTone('open', settings.sfxEnabled);
    setCameraPreset('front');
    setCameraZoom(1);
    setScreen('customize');
  };

  const handleCloseCustomize = () => {
    setCameraPreset('lobby');
    setCameraZoom(1);
    setScreen('main');
  };

  const handleOpenHudEditor = (from: LobbyScreen) => {
    setPreviousScreen(from);
    setScreen('hud_editor');
  };

  return (
    <div
      className="relative w-screen h-[100dvh] overflow-hidden bg-[#070916] text-white select-none"
      dir={isAr ? 'rtl' : 'ltr'}
    >
      {/* 3D Lobby Showroom (mounted only on main/customize so Join Rooms & Store free WebGL GPU/RAM on weak phones) */}
      {(screen === 'main' || screen === 'customize') && (
        <LobbyViewport
          character={activeCharacter}
          customization={effectiveCustomization}
          selectedMapId={lobbyMapId}
          graphicsTier={settings.graphicsTier}
          shadowsEnabled={settings.shadowsEnabled}
          autoRotate={settings.autoRotateCharacter && screen === 'main'}
          cameraPreset={screen === 'customize' ? cameraPreset : 'lobby'}
          customizeOffset={screen === 'customize'}
          paused={false}
          zoom={screen === 'customize' ? cameraZoom : 1}
          resetSignal={resetSignal}
          levelUpSignal={levelUpSignal}
          emoteSignal={emoteSignal}
          loadingLabel={isAr ? 'جاري تحميل الشخصية...' : 'Loading character...'}
          modelErrorTitle={t.modelErrorTitle}
          retryLabel={t.retry}
          fallbackTitle={t.webglFallbackTitle}
          fallbackDesc={t.webglFallbackDesc}
        />
      )}

      {/* Subtle Bottom Vignette so the full room & 3D hero stay crisp & visible */}
      {(screen === 'main' || screen === 'customize') && (
        <div
          className="pointer-events-none fixed inset-x-0 bottom-0 h-28 z-[5]"
          style={{
            background:
              'linear-gradient(to top, rgba(7,9,22,0.72) 0%, rgba(7,9,22,0.2) 55%, rgba(7,9,22,0) 100%)',
          }}
        />
      )}

      {/* Unified Single-Page Lobby Overlay */}
      {screen === 'main' && (
        <MainLobbyOverlay
          profile={profile}
          activeCharacter={activeCharacter}
          selectedMapId={lobbyMapId}
          selectedMode={lobbyMode}
          lang={lang}
          lanState={lanState}
          networkInfo={networkInfo}
          creatingRoom={creatingRoom}
          onSelectMap={(mapId) => {
            playUiTone('select', settings.sfxEnabled);
            setLobbyMapId(mapId);
            try {
              localStorage.setItem('rg_lobby_map_id', mapId);
            } catch {
              // ignore
            }
          }}
          onSelectMode={(mode) => {
            playUiTone('select', settings.sfxEnabled);
            setLobbyMode(mode);
            try {
              localStorage.setItem('rg_lobby_mode', mode);
            } catch {
              // ignore
            }
          }}
          onStartRoom={() => {
            playUiTone('confirm', settings.sfxEnabled);
            void handleCreateRoom({
              name: defaultRoomName,
              password: '',
              mode: lobbyMode,
              mapId: lobbyMapId,
              roundsToWin: 5,
              fillBots: true,
              botDifficulty: 'medium',
              allowSpectators: true,
              voiceMode: settings.voiceMode,
            });
          }}
          onJoinRoom={() => {
            playUiTone('open', settings.sfxEnabled);
            setScreen('join_rooms');
          }}
          onOpenRoomSettings={() => {
            playUiTone('open', settings.sfxEnabled);
            setCreateError('');
            setScreen('create_room');
          }}
          onNavigate={(target) => {
            playUiTone(target === 'join_rooms' ? 'confirm' : 'open', settings.sfxEnabled);
            setScreen(target);
          }}
          onOpenCustomize={handleOpenCustomize}
          onResetView={() => {
            playUiTone('select', settings.sfxEnabled);
            setResetSignal((n) => n + 1);
          }}
          sfxEnabled={settings.sfxEnabled}
        />
      )}

      {/* Lobby-Only Level-Up Celebration Overlay */}
      {screen === 'main' && profile.pendingLevelUp && (
        <LevelUpCelebrationModal
          pending={profile.pendingLevelUp}
          lang={lang}
          sfxEnabled={settings.sfxEnabled}
          onAcknowledge={() => {
            playUiTone('confirm', settings.sfxEnabled);
            store.acknowledgePendingLevelUp();
          }}
        />
      )}

      {/* Active 3D Match Viewport */}
      {screen === 'match' && (
        <div className="fixed inset-0 z-30 bg-[#070916]">
          <div ref={matchMountRef} className="w-full h-full" />

          {matchHud && (
            <MatchHud
              hud={matchHud}
              layout={activeHudControls}
              lang={lang}
              voiceMode={settings.voiceMode}
              minimapMode={settings.minimapMode ?? 'rotate'}
              onInput={handleMatchInput}
              onLookDelta={handleLookDelta}
              onFirePanVelocity={handleFirePanVelocity}
              onPause={handleMatchPause}
              onCycleSpectator={handleCycleSpectator}
            />
          )}

          {matchHud && !matchPaused && (
            <RoundShopOverlay
              open={matchHud.roundShopOpen}
              windowActive={matchHud.roundShopWindowActive}
              timeLeftSec={matchHud.roundShopTimeLeftSec}
              coins={matchHud.roundCoins}
              roomTheme={matchHud.roomTheme}
              redCubeActive={matchHud.redCubeActive}
              redCubeTimeLeftSec={matchHud.redCubeTimeLeftSec}
              ownedShopWeaponIds={matchHud.ownedShopWeaponIds}
              equippedShopWeaponId={matchHud.equippedShopWeaponId}
              ownedLobbyWeapons={matchHud.ownedLobbyWeapons}
              helmetLevel={matchHud.helmetLevel}
              vestLevel={matchHud.vestLevel}
              backpackLevel={matchHud.backpackLevel}
              selectedLoadoutIds={matchHud.selectedLoadoutIds}
              roundNumber={matchHud.roundNumber}
              nextRoundWinCoins={matchHud.nextRoundWinCoins}
              nextRoundLossCoins={matchHud.nextRoundLossCoins}
              glooCharges={matchHud.glooCharges}
              unlimitedGloo={matchHud.unlimitedGloo}
              selectedPerk={matchHud.selectedPerk}
              onBuyWeapon={handleBuyShopWeapon}
              onBuyTool={handleBuyShopTool}
              onBuyArmor={handleBuyShopArmor}
              onSelectLoadout={handleSelectShopLoadout}
              onSelectPerk={handleSelectShopPerk}
              onClose={handleCloseRoundShop}
              onReopen={handleReopenRoundShop}
              sfxEnabled={settings.sfxEnabled}
            />
          )}

          {/* Pause Menu Overlay */}
          {matchPaused && !inMatchHudEditor && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 bg-black/80">
              <div className="rg-panel w-full max-w-xs max-h-[92vh] overflow-y-auto rounded-2xl p-3.5 space-y-2 text-center">
                <div className="w-9 h-9 rounded-xl bg-[#141418] border border-[#d4af37] mx-auto flex items-center justify-center">
                  <Pause className="w-4 h-4 text-[#d4af37]" />
                </div>
                <h2 className="text-base font-extrabold text-white">
                  {isAr ? 'إيقاف مؤقت' : 'Paused'}
                </h2>
                <div className="bg-[#121217] border border-white/15 rounded-xl p-2.5 space-y-2 text-start">
                  <div>
                    <div className="flex items-center justify-between text-[11px] font-bold text-white mb-1">
                      <span>{isAr ? 'حساسية الكاميرا' : 'Camera Speed'}</span>
                      <span className="font-mono text-[#f2cf66]">
                        {settings.sensCamera ?? 80}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={200}
                      step={1}
                      dir="ltr"
                      value={settings.sensCamera ?? 80}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        store.updateSettings({ sensCamera: val });
                        matchEngineRef.current?.updateSettings({ ...settings, sensCamera: val });
                      }}
                      className="w-full accent-[#f2cf66] cursor-pointer"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between text-[11px] font-bold text-white mb-1">
                      <span>{isAr ? 'حساسية عام' : 'General Sensitivity'}</span>
                      <span className="font-mono text-[#f2cf66]">
                        {settings.sensGeneral}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={200}
                      step={1}
                      dir="ltr"
                      value={settings.sensGeneral}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        const patch = {
                          sensGeneral: val,
                          sensitivity: Number((val / 100).toFixed(2)),
                        };
                        store.updateSettings(patch);
                        matchEngineRef.current?.updateSettings({ ...settings, ...patch });
                      }}
                      className="w-full accent-[#f2cf66] cursor-pointer"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMatchPaused(false);
                    matchEngineRef.current?.setPaused(false);
                  }}
                  className="rg-btn-gold w-full h-10 rounded-xl text-xs font-extrabold cursor-pointer"
                >
                  {isAr ? 'استئناف اللعب' : 'Resume Match'}
                </button>
                <button
                  type="button"
                  onClick={() => setInMatchHudEditor(true)}
                  className="rg-btn-dark w-full h-10 rounded-xl text-xs font-bold cursor-pointer"
                >
                  {isAr ? 'تعديل أماكن الأزرار (HUD)' : 'Edit HUD Layout'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopMatchEngine();
                    if (activeRoom) {
                      if (hostToken) {
                        socketRef.current?.send({ type: 'return_to_lobby', hostToken });
                      }
                      setActiveMatchRoom(null);
                      setScreen('room_lobby');
                    } else {
                      setActiveMatchRoom(null);
                      setScreen('main');
                    }
                  }}
                  className="rg-btn-dark w-full h-10 rounded-xl text-xs font-bold cursor-pointer"
                >
                  {isAr ? 'العودة إلى اللوبي' : 'Return to Lobby'}
                </button>
              </div>
            </div>
          )}

          {/* In-Match HUD Editor Overlay: saves live and returns straight back to the paused match */}
          {matchPaused && inMatchHudEditor && (
            <HudEditorModal
              layoutState={hudLayoutState}
              lang={lang}
              onChangeState={handleUpdateHudLayout}
              onClose={() => setInMatchHudEditor(false)}
            />
          )}
        </div>
      )}

      {/* Independent Rooms Gateway Page (opened from "بدء روم") */}
      {screen === 'rooms_gateway' && (
        <RoomsGatewayPage
          lang={lang}
          lanState={lanState}
          networkInfo={networkInfo}
          autoStatusText={autoStatus}
          onCreateRoom={() => {
            setCreateError('');
            setScreen('create_room');
          }}
          onAutoEnter={() => void handleAutoEnter()}
          onJoinBrowser={() => setScreen('join_rooms')}
          onBack={() => setScreen('main')}
        />
      )}

      {/* Dedicated Full-Screen Characters Page */}
      {screen === 'characters' && (
        <CharactersPage
          selectedId={profile.selectedCharacterId}
          lang={lang}
          onSelect={(id) => {
            playUiTone('select', settings.sfxEnabled);
            store.selectCharacter(id);
          }}
          onOpenCustomize={handleOpenCustomize}
          onBack={() => setScreen('main')}
        />
      )}

      {/* Full-Screen Pages */}
      {screen === 'profile' && (
        <ProfileModal
          profile={profile}
          lang={lang}
          onChangeName={(name) => store.setPlayerName(name)}
          onChangeAvatar={(id) => store.setAvatarCharacter(id)}
          onClose={() => setScreen('main')}
        />
      )}

      {screen === 'customize' && (
        <Suspense fallback={null}>
          <CustomizeCharacterModal
          profile={profile}
          lang={lang}
          cameraPreset={cameraPreset}
          zoom={cameraZoom}
          onChangeCameraPreset={setCameraPreset}
          onChangeZoom={setCameraZoom}
          onSelectCharacter={(id) => store.selectCharacter(id)}
          onClose={handleCloseCustomize}
          onChangeName={(name) => store.setPlayerName(name)}
          onChangeAvatar={(id) => store.setAvatarCharacter(id)}
          onUpdateCustomization={(id, patch) => store.updateCharacterCustomization(id, patch)}
          onEquipVaultItem={(category, itemId) => {
            playUiTone('equip', settings.sfxEnabled);
            store.equipVaultItem(category, itemId);
            showToast('info', isAr ? 'تم تجهيز العنصر' : 'Item equipped');
          }}
          onPurchaseVaultItem={(itemId) => {
            const res = store.purchaseVaultItem(itemId);
            playUiTone(res.ok ? 'buy' : 'error', settings.sfxEnabled);
            showToast(res.ok ? 'info' : 'error', res.ok ? (isAr ? 'تم الشراء والتجهيز' : 'Purchased & equipped') : (isAr ? 'الرصيد غير كافٍ' : res.error || 'Insufficient balance'));
            return res;
          }}
          onPurchaseWeapon={(weaponId) => {
            const res = store.purchaseWeapon(weaponId);
            playUiTone(res.ok ? 'buy' : 'error', settings.sfxEnabled);
            if (res.ok) {
              store.updateCharacterCustomization(profile.selectedCharacterId, {
                weaponId,
                equipRifle: weaponId !== 'none',
              });
            }
            showToast(res.ok ? 'info' : 'error', res.ok ? (isAr ? 'تم شراء السلاح وتجهيزه' : 'Weapon purchased & equipped') : (isAr ? 'الرصيد غير كافٍ لشراء هذا السلاح' : res.error || 'Insufficient balance'));
            return res;
          }}
          onPurchaseGlooSkin={(skinId) => {
            const res = store.purchaseGlooSkin(skinId);
            showToast(
              res.ok ? 'info' : 'error',
              res.ok
                ? isAr ? 'تم شراء درع الجلو الجديد' : 'Gloo Wall shield unlocked!'
                : isAr ? 'رصيدك غير كافٍ لشراء هذا الدرع' : res.error || 'Insufficient balance',
            );
            return res;
          }}
          onPlayEmote={(id) => setEmoteSignal((prev) => ({ id, seq: (prev?.seq ?? 0) + 1 }))}
          onResetCustomization={(id) => store.resetCharacterCustomization(id)}
          sfxEnabled={settings.sfxEnabled}
        />
        </Suspense>
      )}

      {screen === 'create_room' && (
        <CreateRoomModal
          lang={lang}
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
          onJoinRoom={handleJoinRoom}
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
          onToggleReady={() => socketRef.current?.send({ type: 'toggle_ready' })}
          onSwitchTeam={(team) => socketRef.current?.send({ type: 'switch_team', team })}
          onKickPlayer={(targetPlayerId) =>
            socketRef.current?.send({ type: 'kick_player', targetPlayerId, hostToken })
          }
          onStartMatch={() => {
            socketRef.current?.send({ type: 'start_match', hostToken });
          }}
          onLeaveRoom={handleLeaveRoom}
          onCloseRoom={() => void handleCloseRoom()}
          roomSettings={roomCustomSettings}
          onUpdateRoomSettings={setRoomCustomSettings}
          sfxEnabled={settings.sfxEnabled}
        />
      )}

      {screen === 'match_results' && matchResult && (
        <MatchResultsModal
          result={matchResult}
          lang={lang}
          sfxEnabled={settings.sfxEnabled}
          onReturnLobby={() => {
            setMatchResult(null);
            if (activeRoom) {
              setActiveMatchRoom(null);
              setScreen('room_lobby');
            } else {
              setScreen('rooms_gateway');
            }
          }}
          onReturnMain={() => {
            setMatchResult(null);
            setActiveMatchRoom(null);
            setScreen('main');
          }}
        />
      )}

      {screen === 'hud_editor' && (
        <HudEditorModal
          layoutState={hudLayoutState}
          lang={lang}
          onChangeState={handleUpdateHudLayout}
          onClose={() => setScreen(previousScreen === 'match' ? 'main' : previousScreen)}
        />
      )}

      {screen === 'inventory' && (
        <Suspense fallback={null}>
          <InventoryModal
          profile={profile}
          customization={effectiveCustomization}
          lang={lang}
          graphicsTier={settings.graphicsTier}
          shadowsEnabled={settings.shadowsEnabled}
          onSelectCharacter={(id) => store.selectCharacter(id)}
          onEquipOutfit={(outfitId, tintHex) => {
            playUiTone('equip', settings.sfxEnabled);
            store.updateCharacterCustomization(profile.selectedCharacterId, {
              outfitId,
              outfitTintHex: tintHex,
            });
          }}
          onEquipHairstyle={(hairStyleId, hairColorHex, visorHex) => {
            playUiTone('equip', settings.sfxEnabled);
            store.updateCharacterCustomization(profile.selectedCharacterId, {
              hairStyleId,
              hairColorHex,
              visorHex,
            });
          }}
          onEquipWeapon={(weaponId) => {
            playUiTone('equip', settings.sfxEnabled);
            store.updateCharacterCustomization(profile.selectedCharacterId, {
              weaponId,
              equipRifle: weaponId !== 'none',
            });
          }}
          onPurchaseWeapon={(weaponId) => {
            const res = store.purchaseWeapon(weaponId);
            playUiTone(res.ok ? 'buy' : 'error', settings.sfxEnabled);
            if (res.ok) {
              store.updateCharacterCustomization(profile.selectedCharacterId, {
                weaponId,
                equipRifle: weaponId !== 'none',
              });
            }
            showToast(res.ok ? 'info' : 'error', res.ok ? (isAr ? 'تم فتح السلاح وتجهيزه' : 'Weapon unlocked & equipped') : (isAr ? 'الرصيد غير كافٍ' : res.error || 'Insufficient balance'));
            return res;
          }}
          onEquipGlooSkin={(glooSkinId: GlooWallSkinId) => {
            const owned = profile.ownedGlooSkins ?? ['gloo_obsidian', 'gloo_ivory'];
            if (!owned.includes(glooSkinId)) {
              const res = store.purchaseGlooSkin(glooSkinId);
              playUiTone(res.ok ? 'buy' : 'error', settings.sfxEnabled);
              if (!res.ok) {
                showToast('error', isAr ? 'رصيدك غير كافٍ لفتح هذا الدرع' : res.error || 'Insufficient balance');
                return;
              }
            }
            playUiTone('equip', settings.sfxEnabled);
            store.updateCharacterCustomization(profile.selectedCharacterId, { glooSkinId });
          }}
          onEquipVaultItem={(category, itemId) => {
            playUiTone('equip', settings.sfxEnabled);
            store.equipVaultItem(category, itemId);
            showToast('info', isAr ? 'تم التجهيز' : 'Equipped');
          }}
          onPurchaseVaultItem={(itemId) => {
            const res = store.purchaseVaultItem(itemId);
            playUiTone(res.ok ? 'buy' : 'error', settings.sfxEnabled);
            showToast(res.ok ? 'info' : 'error', res.ok ? (isAr ? 'تم الشراء والتجهيز' : 'Purchased & equipped') : (isAr ? 'الرصيد غير كافٍ' : res.error || 'Insufficient balance'));
            return res;
          }}
          sfxEnabled={settings.sfxEnabled}
          onClose={() => setScreen('main')}
        />
        </Suspense>
      )}

      {screen === 'stats' && (
        <Suspense fallback={null}>
          <StatsModal
            profile={profile}
            lang={lang}
            onClose={() => setScreen('main')}
          />
        </Suspense>
      )}

      {screen === 'settings' && (
        <Suspense fallback={null}>
          <SettingsModal
          settings={settings}
          networkInfo={networkInfo}
          layoutState={hudLayoutState}
          onChangeLayoutState={handleUpdateHudLayout}
          onUpdateSettings={(patch) => store.updateSettings(patch)}
          onResetSettings={() => store.resetSettingsToDefault()}
          onOpenHudEditor={() => handleOpenHudEditor('settings')}
          onOpenTraining={() => {
            const trainingRoom: RoomFullState = {
              id: `train-${Date.now()}`,
              code: 'TRN0',
              name: isAr ? 'ميدان التدريب' : 'Training Range',
              hostPlayerId: profile.playerId,
              hostName: profile.playerName,
              mapId: 'white_room',
              mode: '1v1',
              maxPlayers: 2,
              playerCount: 1,
              spectatorCount: 0,
              availableSlots: 1,
              hasPassword: false,
              fillBots: true,
              botDifficulty: 'easy',
              allowSpectators: false,
              roundsToWin: 5,
              status: 'in_match',
              hostIp: '127.0.0.1',
              port: 3000,
              wsPath: '/ws',
              createdAt: Date.now(),
              participants: [
                {
                  playerId: profile.playerId,
                  playerName: profile.playerName,
                  characterId: profile.selectedCharacterId,
                  team: 'alpha',
                  slotIndex: 0,
                  isHost: true,
                  isReady: true,
                  joinedAt: Date.now(),
                },
              ],
            };
            setActiveMatchRoom(trainingRoom);
            setScreen('match');
          }}
          onResetAllData={() => store.resetAll()}
          onClose={() => setScreen('main')}
        />
        </Suspense>
      )}

      {screen === 'store' && (
        <Suspense fallback={null}>
          <StoreModal
          profile={profile}
          customization={effectiveCustomization}
          lang={lang}
          graphicsTier={settings.graphicsTier}
          shadowsEnabled={settings.shadowsEnabled}
          onSelectCharacter={(id) => store.selectCharacter(id)}
          onEquipWeapon={(weaponId) => {
            playUiTone('equip', settings.sfxEnabled);
            store.updateCharacterCustomization(profile.selectedCharacterId, {
              weaponId,
              equipRifle: weaponId !== 'none',
            });
            showToast('info', isAr ? 'تم تجهيز السلاح بنجاح' : 'Weapon equipped');
          }}
          onPurchaseWeapon={(weaponId) => {
            const res = store.purchaseWeapon(weaponId);
            playUiTone(res.ok ? 'buy' : 'error', settings.sfxEnabled);
            if (res.ok) {
              store.updateCharacterCustomization(profile.selectedCharacterId, {
                weaponId,
                equipRifle: true,
              });
            }
            showToast(res.ok ? 'info' : 'error', res.ok ? (isAr ? 'تم شراء السلاح وتجهيزه' : 'Weapon purchased & equipped') : (isAr ? 'الرصيد غير كافٍ لشراء هذا السلاح' : res.error || 'Insufficient balance'));
            return res;
          }}
          onEquipOutfit={(outfitId, tintHex) => {
            playUiTone('equip', settings.sfxEnabled);
            store.updateCharacterCustomization(profile.selectedCharacterId, {
              outfitId,
              outfitTintHex: tintHex,
            });
            showToast('info', isAr ? 'تم ارتداء الطقم' : 'Outfit equipped');
          }}
          onEquipHairstyle={(hairStyleId, hairColorHex, visorHex) => {
            playUiTone('equip', settings.sfxEnabled);
            store.updateCharacterCustomization(profile.selectedCharacterId, {
              hairStyleId,
              hairColorHex,
              visorHex,
            });
            showToast('info', isAr ? 'تم تحديث القبعة والنظارات' : 'Headgear updated');
          }}
          onEquipGlooSkin={(glooSkinId: GlooWallSkinId) => {
            const owned = profile.ownedGlooSkins ?? ['gloo_obsidian', 'gloo_ivory'];
            if (!owned.includes(glooSkinId)) {
              const res = store.purchaseGlooSkin(glooSkinId);
              playUiTone(res.ok ? 'buy' : 'error', settings.sfxEnabled);
              if (!res.ok) {
                showToast('error', isAr ? 'رصيدك غير كافٍ لشراء هذا الدرع' : res.error || 'Insufficient balance');
                return;
              }
              showToast('info', isAr ? 'تم شراء درع الجلو وتجهيزه' : 'Gloo Wall purchased & equipped');
            } else {
              playUiTone('equip', settings.sfxEnabled);
              showToast('info', isAr ? 'تم تجهيز جدار الحماية' : 'Gloo Wall equipped');
            }
            store.updateCharacterCustomization(profile.selectedCharacterId, { glooSkinId });
          }}
          onPurchaseVaultItem={(itemId) => {
            const res = store.purchaseVaultItem(itemId);
            playUiTone(res.ok ? 'buy' : 'error', settings.sfxEnabled);
            showToast(res.ok ? 'info' : 'error', res.ok ? (isAr ? 'تم الشراء والتجهيز' : 'Purchased & equipped') : (isAr ? 'الرصيد غير كافٍ لشراء هذا العنصر' : res.error || 'Insufficient balance'));
            return res;
          }}
          onEquipVaultItem={(category, itemId) => {
            playUiTone('equip', settings.sfxEnabled);
            store.equipVaultItem(category, itemId);
            showToast('info', isAr ? 'تم تجهيز العنصر بنجاح' : 'Item equipped');
          }}
          onPurchaseDailyDeal={(deal) => {
            const res = store.purchaseDailyDeal(deal);
            playUiTone(res.ok ? 'buy' : 'error', settings.sfxEnabled);
            showToast(
              res.ok ? 'info' : 'error',
              res.ok
                ? isAr
                  ? 'تم شراء العرض اليومي بنجاح'
                  : 'Daily deal purchased!'
                : isAr
                  ? 'الرصيد غير كافٍ لشراء هذا العرض'
                  : res.error || 'Insufficient balance',
            );
            return res;
          }}
          sfxEnabled={settings.sfxEnabled}
          onClose={() => setScreen('main')}
        />
        </Suspense>
      )}

      {screen === 'missions' && (
        <Suspense fallback={null}>
          <MissionsModal
            profile={profile}
            lang={lang}
            sfxEnabled={settings.sfxEnabled}
            onClaimMission={(missionId) => {
              const res = store.claimMission(missionId);
              playUiTone(res.ok ? 'buy' : 'error', settings.sfxEnabled);
              showToast(
                res.ok ? 'info' : 'error',
                res.ok
                  ? isAr
                    ? 'تم استلام مكافأة المهمة'
                    : 'Mission reward claimed!'
                  : isAr
                    ? 'المهمة غير مكتملة بعد'
                    : res.error || 'Not ready',
              );
              return res;
            }}
            onClose={() => setScreen('main')}
          />
        </Suspense>
      )}

      {screen === 'rewards' && (
        <Suspense fallback={null}>
          <RewardsModal
            profile={profile}
            lang={lang}
            sfxEnabled={settings.sfxEnabled}
            onClaimDaily={() => {
              const res = store.claimDailyReward();
              playUiTone(res.ok ? 'buy' : 'error', settings.sfxEnabled);
              showToast(
                res.ok ? 'info' : 'error',
                res.ok && res.reward
                  ? isAr
                    ? `اليوم ${res.reward.day}: +${res.reward.coins} عملة و +${res.reward.xp} XP`
                    : `Day ${res.reward.day}: +${res.reward.coins} coins & +${res.reward.xp} XP`
                  : isAr
                    ? 'تم استلام مكافأة اليوم بالفعل'
                    : res.error || 'Already claimed',
              );
            }}
            onClaimWeekly={() => {
              const res = store.claimWeeklyReward();
              playUiTone(res.ok ? 'buy' : 'error', settings.sfxEnabled);
              showToast(
                res.ok ? 'info' : 'error',
                res.ok
                  ? isAr
                    ? 'تم استلام المكافأة الأسبوعية الكبرى'
                    : 'Weekly bonus claimed!'
                  : isAr
                    ? 'المكافأة الأسبوعية غير جاهزة بعد'
                    : res.error || 'Cooldown active',
              );
            }}
            onClaimFreeFireReward={(rewardId) => {
              const res = store.claimFreeFireReward(rewardId);
              playUiTone(res.ok ? 'buy' : 'error', settings.sfxEnabled);
              showToast(
                res.ok ? 'info' : 'error',
                res.ok
                  ? isAr ? 'تم استلام المكافأة بنجاح!' : 'Reward claimed!'
                  : isAr ? 'تعذر استلام المكافأة' : res.error || 'Not ready',
              );
            }}
            onClaimAllFreeFireRewards={() => {
              const res = store.claimAllFreeFireRewards();
              playUiTone(res.ok ? 'buy' : 'error', settings.sfxEnabled);
              showToast(
                res.ok ? 'info' : 'error',
                res.ok
                  ? isAr
                    ? `تم استلام ${res.count} مكافأة (+${res.coins} عملة${res.gems > 0 ? ` +${res.gems} جواهر` : ''})`
                    : `Claimed ${res.count} rewards (+${res.coins}G${res.gems > 0 ? ` +${res.gems}💎` : ''})`
                  : isAr ? 'لا توجد مكافآت جاهزة' : 'No rewards ready',
              );
            }}
            onPurchaseDiamondBundle={(bundleId) => {
              const res = store.purchaseDiamondExchange(bundleId);
              playUiTone(res.ok ? 'buy' : 'error', settings.sfxEnabled);
              showToast(
                res.ok ? 'info' : 'error',
                res.ok
                  ? isAr ? 'تم الشراء بالجواهر بنجاح!' : 'Diamond bundle unlocked!'
                  : isAr ? 'جواهر غير كافية أو مملوك' : res.error || 'Unavailable',
              );
            }}
            onClose={() => setScreen('main')}
          />
        </Suspense>
      )}

      {screen === 'modes' && (
        <Suspense fallback={null}>
          <ModesModal
            lang={lang}
            onStartQuickMatch={({ mode, mapId, isTraining, label }) => {
              const maxP = mode === '1v1' ? 2 : mode === '2v2' ? 4 : mode === '3v3' ? 6 : 8;
              const quickRoom: RoomFullState = {
                id: `quick-${Date.now()}`,
                code: 'QCK0',
                name: label,
                hostPlayerId: profile.playerId,
                hostName: profile.playerName,
                mapId,
                mode,
                maxPlayers: maxP,
                playerCount: 1,
                spectatorCount: 0,
                availableSlots: maxP - 1,
                hasPassword: false,
                fillBots: true,
                botDifficulty: isTraining ? 'easy' : 'medium',
                allowSpectators: false,
                roundsToWin: 4,
                status: 'in_match',
                hostIp: '127.0.0.1',
                port: 3000,
                wsPath: '/ws',
                createdAt: Date.now(),
                participants: [
                  {
                    playerId: profile.playerId,
                    playerName: profile.playerName,
                    characterId: profile.selectedCharacterId,
                    team: 'alpha',
                    slotIndex: 0,
                    isHost: true,
                    isReady: true,
                    joinedAt: Date.now(),
                  },
                ],
              };
              setActiveMatchRoom(quickRoom);
              setScreen('match');
            }}
            onClose={() => setScreen('main')}
          />
        </Suspense>
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          className="fixed top-4 left-1/2 -translate-x-1/2 z-[60] rg-panel rounded-xl px-4 py-2 text-xs font-bold border-[#fbbf24] text-[#fbbf24] max-w-[90vw] text-center"
          dir={isAr ? 'rtl' : 'ltr'}
        >
          {toast.text}
        </div>
      )}

      {/* Landscape-Only Enforcement Overlay on Portrait Mobile Phones */}
      {isPortraitMobile && (
        <div
          className="fixed inset-0 z-[999] bg-[#070916] flex flex-col items-center justify-center p-6 text-center gap-5"
          dir={isAr ? 'rtl' : 'ltr'}
        >
          <div className="w-20 h-20 border-2 border-[#f2cf66] bg-[#12100a] flex items-center justify-center">
            <RotateCw className="w-10 h-10 text-[#f2cf66] animate-spin" style={{ animationDuration: '3.5s' }} />
          </div>
          <div className="space-y-2 max-w-xs">
            <h2 className="text-xl font-black text-white">
              {isAr ? 'أدر هاتفك للوضع الأفقي' : 'Rotate to Landscape'}
            </h2>
            <p className="text-xs font-semibold text-[#b8b8c0] leading-relaxed">
              {isAr
                ? 'لعبة ROOM GAMES تعمل بالوضع الأفقي (المقلوب) بالكامل فقط للحصول على أفضل تجربة لعب.'
                : 'ROOM GAMES is strictly landscape-only for the best tactical gameplay experience.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              const orient = window.screen.orientation as ScreenOrientation & {
                lock?: (mode: string) => Promise<void>;
              };
              if (orient && typeof orient.lock === 'function') {
                orient.lock('landscape').catch(() => {});
              }
            }}
            className="h-10 px-6 bg-[#d4af37] text-[#050506] text-xs font-black tracking-wide cursor-pointer"
          >
            {isAr ? 'تدوير تلقائي' : 'Lock Landscape'}
          </button>
        </div>
      )}
    </div>
  );
}
