import {
  BotDifficulty,
  CharacterId,
  GameMode,
  MapId,
  NetworkInfoResponse,
  RoomFullState,
  RoomParticipant,
  RoomSummary,
} from '../../shared/types/lobby';

const STORAGE_KEY = 'rg_embedded_lan_rooms_v1';
const CHANNEL_NAME = 'room_games_lan_v1';

const MODE_MAX_PLAYERS: Record<GameMode, number> = {
  '1v1': 2,
  '2v2': 4,
  '3v3': 6,
  '4v4': 8,
};

interface EmbeddedRoomRecord extends RoomFullState {
  password: string;
  hostToken: string;
}

type BroadcastPacket =
  | { kind: 'room_updated'; roomId: string }
  | { kind: 'room_closed'; roomId: string }
  | { kind: 'player_kicked'; roomId: string; targetPlayerId: string }
  | {
      kind: 'player_transform';
      roomId: string;
      playerId: string;
      x: number;
      y: number;
      z: number;
      yaw: number;
      hp: number;
      alive: boolean;
      vx?: number;
      vy?: number;
      vz?: number;
      visualYaw?: number;
      pitch?: number;
      grounded?: boolean;
      crouching?: boolean;
      weaponIndex?: number;
      unarmed?: boolean;
      isAiming?: boolean;
      isFiring?: boolean;
      healActive?: boolean;
      moveState?: 'idle' | 'walk' | 'run' | 'sprint' | 'jump' | 'crouch';
      reviveState?: 'alive' | 'downed' | 'reviving' | 'dead';
      reviveProgress01?: number;
      emoteId?: string | null;
      ts?: number;
    }
  | {
      kind: 'match_event';
      roomId: string;
      senderId: string;
      event: Record<string, unknown>;
    };

let sharedChannel: BroadcastChannel | null = null;

function getChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel === 'undefined') return null;
  if (!sharedChannel) {
    try {
      sharedChannel = new BroadcastChannel(CHANNEL_NAME);
    } catch {
      return null;
    }
  }
  return sharedChannel;
}

function readAllRooms(): Record<string, EmbeddedRoomRecord> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, EmbeddedRoomRecord>;
    if (!parsed || typeof parsed !== 'object') return {};
    // Drop stale rooms older than 6 hours so abandoned tabs never linger forever
    const cutoff = Date.now() - 6 * 60 * 60 * 1000;
    const clean: Record<string, EmbeddedRoomRecord> = {};
    for (const [id, r] of Object.entries(parsed)) {
      if (r && r.id && r.createdAt > cutoff) {
        clean[id] = r;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

function writeAllRooms(map: Record<string, EmbeddedRoomRecord>): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

function toSummary(r: EmbeddedRoomRecord): RoomSummary {
  const activePlayers = r.participants.filter((p) => p.team === 'alpha' || p.team === 'bravo').length;
  const spectators = r.participants.filter((p) => p.team === 'spectator').length;
  return {
    id: r.id,
    code: r.code,
    name: r.name,
    hostPlayerId: r.hostPlayerId,
    hostName: r.hostName,
    mapId: r.mapId,
    mode: r.mode,
    maxPlayers: r.maxPlayers,
    playerCount: activePlayers,
    spectatorCount: spectators,
    availableSlots: Math.max(0, r.maxPlayers - activePlayers),
    hasPassword: Boolean(r.password),
    fillBots: r.fillBots,
    botDifficulty: r.botDifficulty ?? 'medium',
    allowSpectators: r.allowSpectators,
    roundsToWin: r.roundsToWin,
    status: r.status,
    hostIp: r.hostIp,
    port: r.port,
    wsPath: r.wsPath,
    createdAt: r.createdAt,
  };
}

function toFullState(r: EmbeddedRoomRecord): RoomFullState {
  return {
    ...toSummary(r),
    participants: [...r.participants],
  };
}

function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
}

function generateCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function isEmbeddedRoomId(roomId: string): boolean {
  return roomId.startsWith('local-room-');
}

export function getEmbeddedNetworkInfo(): NetworkInfoResponse {
  const rooms = Object.values(readAllRooms());
  return {
    port: Number(window.location.port) || 0,
    lanIps: ['127.0.0.1'],
    primaryIp: '127.0.0.1',
    udpDiscoveryActive: false,
    udpPort: 0,
    udpMessage: 'Embedded Auto-Host Active',
    activeRoomCount: rooms.length,
    serverTime: Date.now(),
  };
}

export function listEmbeddedRooms(): RoomSummary[] {
  return Object.values(readAllRooms())
    .sort((a, b) => b.createdAt - a.createdAt)
    .map(toSummary);
}

export function createEmbeddedRoom(payload: {
  name: string;
  hostPlayerId: string;
  hostName: string;
  mapId: MapId;
  mode: GameMode;
  password?: string;
  roundsToWin?: number;
  fillBots?: boolean;
  botDifficulty?: BotDifficulty;
  allowSpectators?: boolean;
}): { room: RoomSummary; hostToken: string } {
  const map = readAllRooms();
  const id = generateId('local-room');
  const hostToken = generateId('host-tok');
  const maxPlayers = MODE_MAX_PLAYERS[payload.mode] ?? 4;
  const now = Date.now();

  const record: EmbeddedRoomRecord = {
    id,
    code: generateCode(),
    name: payload.name.trim() || `${payload.hostName}'s Room`,
    hostPlayerId: payload.hostPlayerId,
    hostName: payload.hostName,
    mapId: payload.mapId,
    mode: payload.mode,
    maxPlayers,
    playerCount: 0,
    spectatorCount: 0,
    availableSlots: maxPlayers,
    hasPassword: Boolean(payload.password?.trim()),
    password: payload.password?.trim() ?? '',
    fillBots: payload.fillBots !== false,
    botDifficulty: payload.botDifficulty ?? 'medium',
    allowSpectators: payload.allowSpectators !== false,
    roundsToWin: Math.min(999, Math.max(1, Math.round(Number(payload.roundsToWin) || 3))),
    status: 'lobby',
    hostIp: '127.0.0.1',
    port: Number(window.location.port) || 0,
    wsPath: `local://${id}`,
    hostToken,
    createdAt: now,
    participants: [],
  };

  map[id] = record;
  writeAllRooms(map);
  getChannel()?.postMessage({ kind: 'room_updated', roomId: id } satisfies BroadcastPacket);

  return { room: toSummary(record), hostToken };
}

export function verifyEmbeddedPassword(roomId: string, password: string): boolean {
  const r = readAllRooms()[roomId];
  if (!r) return false;
  return r.password === (password || '').trim();
}

export function closeEmbeddedRoom(roomId: string, hostToken: string): void {
  const map = readAllRooms();
  const r = map[roomId];
  if (!r) return;
  if (r.hostToken !== hostToken) return;
  delete map[roomId];
  writeAllRooms(map);
  getChannel()?.postMessage({ kind: 'room_closed', roomId } satisfies BroadcastPacket);
}

/**
 * Embedded in-app room session client that mirrors RoomSocketClient 1:1.
 * Synchronizes seamlessly across tabs via BroadcastChannel + localStorage,
 * ensuring "بدء روم" and "إنشاء غرفة" ALWAYS work even offline or in Android APK.
 */
export class EmbeddedRoomSession {
  private roomId = '';
  private playerId = '';
  private hostToken = '';
  private active = false;
  private onMessage: ((event: BroadcastPacket) => void) | null = null;
  private onStorage: ((e: StorageEvent) => void) | null = null;
  private pingTimer: number | null = null;

  public connect(params: {
    roomId: string;
    playerId: string;
    playerName: string;
    characterId: CharacterId;
    role: 'player' | 'spectator';
    password?: string;
    hostToken?: string;
    onState: (room: RoomFullState) => void;
    onError: (message: string) => void;
    onClosed: (reason: string) => void;
    onKicked: () => void;
    onLatency?: (ms: number) => void;
    onRemoteTransform?: (packet: {
      playerId: string;
      x: number;
      y: number;
      z: number;
      yaw: number;
      hp: number;
      alive: boolean;
      vx?: number;
      vy?: number;
      vz?: number;
      visualYaw?: number;
      pitch?: number;
      grounded?: boolean;
      crouching?: boolean;
      weaponIndex?: number;
      unarmed?: boolean;
      isAiming?: boolean;
      isFiring?: boolean;
      healActive?: boolean;
      moveState?: 'idle' | 'walk' | 'run' | 'sprint' | 'jump' | 'crouch';
      reviveState?: 'alive' | 'downed' | 'reviving' | 'dead';
      reviveProgress01?: number;
      emoteId?: string | null;
      ts?: number;
    }) => void;
    onMatchEvent?: (event: Record<string, unknown>) => void;
  }): Promise<void> {
    this.disconnect();
    this.roomId = params.roomId;
    this.playerId = params.playerId;
    this.hostToken = params.hostToken ?? '';
    this.active = true;

    const map = readAllRooms();
    const room = map[params.roomId];
    if (!room) {
      return Promise.reject(new Error('الغرفة غير موجودة أو تم إغلاقها.'));
    }

    const isHost = Boolean(params.hostToken && params.hostToken === room.hostToken);
    if (!isHost && room.password && room.password !== (params.password ?? '').trim()) {
      return Promise.reject(new Error('كلمة مرور الغرفة غير صحيحة.'));
    }

    // Add or update participant cleanly
    const existingIdx = room.participants.findIndex((p) => p.playerId === params.playerId);
    const alphaCount = room.participants.filter((p) => p.team === 'alpha').length;
    const bravoCount = room.participants.filter((p) => p.team === 'bravo').length;
    const team: RoomParticipant['team'] =
      params.role === 'spectator'
        ? 'spectator'
        : alphaCount <= bravoCount
          ? 'alpha'
          : 'bravo';

    const slotForTeam =
      team === 'spectator'
        ? 0
        : room.participants.filter((p) => p.team === team).length;
    const participant: RoomParticipant = {
      playerId: params.playerId,
      playerName: params.playerName,
      characterId: params.characterId,
      team: existingIdx >= 0 ? room.participants[existingIdx].team : team,
      slotIndex: existingIdx >= 0 ? room.participants[existingIdx].slotIndex : slotForTeam,
      isHost,
      isReady: isHost ? true : existingIdx >= 0 ? room.participants[existingIdx].isReady : false,
      joinedAt: existingIdx >= 0 ? room.participants[existingIdx].joinedAt : Date.now(),
    };

    if (existingIdx >= 0) {
      room.participants[existingIdx] = participant;
    } else {
      room.participants.push(participant);
    }

    map[params.roomId] = room;
    writeAllRooms(map);

    const channel = getChannel();
    const chHandler = (ev: MessageEvent<BroadcastPacket>) => {
      if (!this.active || !ev.data || ev.data.roomId !== this.roomId) return;
      const pkt = ev.data;
      if (pkt.kind === 'room_updated') {
        const latest = readAllRooms()[this.roomId];
        if (latest) params.onState(toFullState(latest));
      } else if (pkt.kind === 'room_closed') {
        params.onClosed('closed');
      } else if (pkt.kind === 'player_kicked' && pkt.targetPlayerId === this.playerId) {
        params.onKicked();
      } else if (pkt.kind === 'player_transform' && pkt.playerId !== this.playerId) {
        params.onRemoteTransform?.({
          playerId: pkt.playerId,
          x: pkt.x,
          y: pkt.y,
          z: pkt.z,
          yaw: pkt.yaw,
          hp: pkt.hp,
          alive: pkt.alive,
          vx: pkt.vx,
          vy: pkt.vy,
          vz: pkt.vz,
          visualYaw: pkt.visualYaw,
          pitch: pkt.pitch,
          grounded: pkt.grounded,
          crouching: pkt.crouching,
          weaponIndex: pkt.weaponIndex,
          unarmed: pkt.unarmed,
          isAiming: pkt.isAiming,
          isFiring: pkt.isFiring,
          healActive: pkt.healActive,
          moveState: pkt.moveState,
          reviveState: pkt.reviveState,
          reviveProgress01: pkt.reviveProgress01,
          emoteId: pkt.emoteId,
          ts: pkt.ts,
        });
      } else if (pkt.kind === 'match_event' && pkt.senderId !== this.playerId) {
        params.onMatchEvent?.(pkt.event);
      }
    };
    this.onMessage = (pkt) => chHandler({ data: pkt } as MessageEvent<BroadcastPacket>);
    channel?.addEventListener('message', chHandler);

    const storageHandler = (ev: StorageEvent) => {
      if (!this.active || ev.key !== STORAGE_KEY) return;
      const latest = readAllRooms()[this.roomId];
      if (!latest) {
        params.onClosed('closed');
      } else {
        params.onState(toFullState(latest));
      }
    };
    this.onStorage = storageHandler;
    window.addEventListener('storage', storageHandler);

    // Emit initial room state & broadcast
    const full = toFullState(room);
    params.onState(full);
    channel?.postMessage({ kind: 'room_updated', roomId: this.roomId } satisfies BroadcastPacket);
    params.onLatency?.(1);

    this.pingTimer = window.setInterval(() => {
      if (this.active) params.onLatency?.(1);
    }, 4000);

    // Keep reference to unsubscribe cleanly
    (this as unknown as { _chHandler?: (ev: MessageEvent<BroadcastPacket>) => void })._chHandler = chHandler;

    return Promise.resolve();
  }

  public send(payload: Record<string, unknown>): void {
    if (!this.active || !this.roomId) return;
    const type = String(payload.type || '');
    const channel = getChannel();

    if (type === 'player_transform') {
      const x = Number(payload.x);
      const y = Number(payload.y);
      const z = Number(payload.z);
      const yaw = Number(payload.yaw);
      const hp = Number(payload.hp);
      if (![x, y, z, yaw, hp].every(Number.isFinite)) return;
      channel?.postMessage({
        kind: 'player_transform',
        roomId: this.roomId,
        playerId: this.playerId,
        x,
        y,
        z,
        yaw,
        hp,
        alive: Boolean(payload.alive),
        vx: Number.isFinite(Number(payload.vx)) ? Number(payload.vx) : undefined,
        vy: Number.isFinite(Number(payload.vy)) ? Number(payload.vy) : undefined,
        vz: Number.isFinite(Number(payload.vz)) ? Number(payload.vz) : undefined,
        visualYaw: Number.isFinite(Number(payload.visualYaw)) ? Number(payload.visualYaw) : undefined,
        pitch: Number.isFinite(Number(payload.pitch)) ? Number(payload.pitch) : undefined,
        grounded: typeof payload.grounded === 'boolean' ? payload.grounded : undefined,
        crouching: typeof payload.crouching === 'boolean' ? payload.crouching : undefined,
        weaponIndex: Number.isFinite(Number(payload.weaponIndex)) ? Number(payload.weaponIndex) : undefined,
        unarmed: typeof payload.unarmed === 'boolean' ? payload.unarmed : undefined,
        isAiming: typeof payload.isAiming === 'boolean' ? payload.isAiming : undefined,
        isFiring: typeof payload.isFiring === 'boolean' ? payload.isFiring : undefined,
        healActive: typeof payload.healActive === 'boolean' ? payload.healActive : undefined,
        moveState:
          payload.moveState === 'idle' ||
          payload.moveState === 'walk' ||
          payload.moveState === 'run' ||
          payload.moveState === 'sprint' ||
          payload.moveState === 'jump' ||
          payload.moveState === 'crouch'
            ? payload.moveState
            : undefined,
        reviveState:
          payload.reviveState === 'alive' ||
          payload.reviveState === 'downed' ||
          payload.reviveState === 'reviving' ||
          payload.reviveState === 'dead'
            ? payload.reviveState
            : undefined,
        reviveProgress01: Number.isFinite(Number(payload.reviveProgress01))
          ? Math.max(0, Math.min(1, Number(payload.reviveProgress01)))
          : undefined,
        emoteId: typeof payload.emoteId === 'string' || payload.emoteId === null ? payload.emoteId : undefined,
        ts: Number.isFinite(Number(payload.ts)) ? Number(payload.ts) : undefined,
      } satisfies BroadcastPacket);
      return;
    }

    if (type === 'match_event' && payload.event && typeof payload.event === 'object') {
      channel?.postMessage({
        kind: 'match_event',
        roomId: this.roomId,
        senderId: this.playerId,
        event: payload.event as Record<string, unknown>,
      } satisfies BroadcastPacket);
      return;
    }

    const map = readAllRooms();
    const room = map[this.roomId];
    if (!room) return;

    if (type === 'toggle_ready') {
      const p = room.participants.find((x) => x.playerId === this.playerId);
      if (p) p.isReady = !p.isReady;
    } else if (type === 'switch_team') {
      const targetTeam = payload.team as RoomParticipant['team'];
      const p = room.participants.find((x) => x.playerId === this.playerId);
      if (p && (targetTeam === 'alpha' || targetTeam === 'bravo' || targetTeam === 'spectator')) {
        if (p.team !== targetTeam) {
          if (targetTeam === 'spectator') {
            p.team = 'spectator';
            p.slotIndex = 0;
            p.isReady = false;
          } else {
            const used = new Set(
              room.participants
                .filter((x) => x.team === targetTeam && x.playerId !== p.playerId)
                .map((x) => x.slotIndex),
            );
            let nextSlot = 0;
            while (used.has(nextSlot)) nextSlot += 1;
            p.team = targetTeam;
            p.slotIndex = nextSlot;
          }
        }
      }
    } else if (type === 'kick_player' && payload.hostToken === room.hostToken) {
      const targetId = String(payload.targetPlayerId || '');
      room.participants = room.participants.filter((x) => x.playerId !== targetId);
      channel?.postMessage({
        kind: 'player_kicked',
        roomId: this.roomId,
        targetPlayerId: targetId,
      } satisfies BroadcastPacket);
    } else if (type === 'start_match' && payload.hostToken === room.hostToken) {
      const activeCount = room.participants.filter((p) => p.team !== 'spectator').length;
      if (!room.fillBots && activeCount < room.maxPlayers) return;
      if (activeCount < 1) return;
      room.status = 'in_match';
    } else if (type === 'return_to_lobby' && payload.hostToken === room.hostToken) {
      room.status = 'lobby';
    } else if (type === 'match_end' && payload.hostToken === room.hostToken) {
      room.status = 'lobby';
    } else if (type === 'leave_room') {
      room.participants = room.participants.filter((x) => x.playerId !== this.playerId);
      if (room.participants.length === 0) {
        delete map[this.roomId];
        writeAllRooms(map);
        channel?.postMessage({ kind: 'room_closed', roomId: this.roomId } satisfies BroadcastPacket);
        return;
      }
    } else if (type === 'close_room' && (payload.hostToken === room.hostToken || this.hostToken === room.hostToken)) {
      delete map[this.roomId];
      writeAllRooms(map);
      channel?.postMessage({ kind: 'room_closed', roomId: this.roomId } satisfies BroadcastPacket);
      return;
    } else {
      return;
    }

    map[this.roomId] = room;
    writeAllRooms(map);

    // Notify both other tabs AND this tab via channel event mirror
    channel?.postMessage({ kind: 'room_updated', roomId: this.roomId } satisfies BroadcastPacket);
    this.onMessage?.({ kind: 'room_updated', roomId: this.roomId });
  }

  public disconnect(): void {
    this.active = false;
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    const chHandler = (this as unknown as { _chHandler?: (ev: MessageEvent<BroadcastPacket>) => void })._chHandler;
    if (chHandler) {
      getChannel()?.removeEventListener('message', chHandler);
      (this as unknown as { _chHandler?: (ev: MessageEvent<BroadcastPacket>) => void })._chHandler = undefined;
    }
    if (this.onStorage) {
      window.removeEventListener('storage', this.onStorage);
      this.onStorage = null;
    }
    this.onMessage = null;
  }
}
