import {
  BotDifficulty,
  CharacterId,
  GameMode,
  MapId,
  NetworkInfoResponse,
  RoomFullState,
  RoomSummary,
} from '../../shared/types/lobby';
import {
  closeEmbeddedRoom,
  createEmbeddedRoom,
  EmbeddedRoomSession,
  getEmbeddedNetworkInfo,
  isEmbeddedRoomId,
  listEmbeddedRooms,
  verifyEmbeddedPassword,
} from './localHostServer';
import { PeerMesh } from './peerMesh';

export interface CreateRoomPayload {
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
}

export interface CreateRoomResult {
  room: RoomSummary;
  hostToken: string;
  autoHosted?: boolean;
}

interface CapacitorLanHostPlugin {
  getNetworkInfo(): Promise<NetworkInfoResponse>;
  createRoom(payload: CreateRoomPayload): Promise<{ room: RoomSummary; hostToken: string }>;
  closeRoom(payload: { roomId: string; hostToken: string }): Promise<void>;
  discoverRooms(): Promise<{ rooms: RoomSummary[] }>;
}

interface CapacitorGlobal {
  isNativePlatform?: () => boolean;
  Plugins?: {
    LanHost?: CapacitorLanHostPlugin;
  };
}

function getNativeLanHost(): CapacitorLanHostPlugin | null {
  if (typeof window === 'undefined') return null;
  const cap = (window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor;
  if (cap?.isNativePlatform?.() && cap.Plugins?.LanHost) {
    return cap.Plugins.LanHost;
  }
  return null;
}

function isStaticNativeOrigin(): boolean {
  const proto = window.location.protocol;
  return proto === 'capacitor:' || proto === 'file:' || proto === 'ionic:';
}

export function isPrivateLanHost(host: string): boolean {
  const h = host.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!h) return false;
  if (h === 'localhost' || h === '::1' || h.endsWith('.local')) return true;
  if (h.startsWith('127.') || h.startsWith('10.') || h.startsWith('192.168.')) return true;
  if (h.startsWith('172.')) {
    const second = Number(h.split('.')[1]);
    if (Number.isFinite(second) && second >= 16 && second <= 31) return true;
  }
  return false;
}

function buildApiBase(manualHost?: string, manualPort?: number): string {
  if (manualHost && manualHost.trim()) {
    const cleaned = manualHost.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    const port = manualPort && Number.isFinite(manualPort) ? manualPort : Number(window.location.port || 80);
    // Private LAN HTTP/WebSocket servers serve plain HTTP/WS (fixes Mixed Content from Capacitor https://localhost)
    const protocol = isPrivateLanHost(cleaned)
      ? 'http:'
      : window.location.protocol === 'https:'
        ? 'https:'
        : 'http:';
    return `${protocol}//${cleaned}:${port}`;
  }
  return '';
}

export function resolveRoomEndpoint(
  room: Pick<RoomSummary, 'hostIp' | 'port' | 'wsPath' | 'isLanPeer'>,
  manualHost?: string,
  manualPort?: number,
): { host?: string; port?: number } {
  if (manualHost && manualHost.trim()) {
    return {
      host: manualHost.trim(),
      port: manualPort && Number.isFinite(manualPort) ? manualPort : room.port || 3000,
    };
  }
  if (room.wsPath.startsWith('local://')) {
    return {};
  }
  const hasReachableHostIp =
    Boolean(room.hostIp) &&
    room.hostIp !== '127.0.0.1' &&
    !room.hostIp.startsWith('169.254.');
  const nativeLan = getNativeLanHost();
  if (nativeLan) {
    if (room.isLanPeer && hasReachableHostIp) {
      return { host: room.hostIp, port: room.port || 8787 };
    }
    return { host: '127.0.0.1', port: room.port || 8787 };
  }
  if (room.isLanPeer && hasReachableHostIp) {
    return { host: room.hostIp, port: room.port || 3000 };
  }
  // Keep same-origin WebSocket connection whenever connected to the hosting server
  return {};
}

export function buildWsUrl(wsPath = '/ws/rooms', manualHost?: string, manualPort?: number): string {
  if (wsPath.startsWith('local://')) return wsPath;
  if (manualHost && manualHost.trim()) {
    const cleaned = manualHost.trim().replace(/^wss?:\/\//i, '').replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    const port = manualPort && Number.isFinite(manualPort) ? manualPort : Number(window.location.port || 3000);
    const wsProto = isPrivateLanHost(cleaned)
      ? 'ws:'
      : window.location.protocol === 'https:'
        ? 'wss:'
        : 'ws:';
    return `${wsProto}//${cleaned}:${port}${wsPath}`;
  }
  const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${wsProto}//${window.location.host}${wsPath}`;
}

async function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 4200): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

async function tryParseJson<T>(res: Response): Promise<T | null> {
  const ct = res.headers.get('content-type') || '';
  if (!ct.toLowerCase().includes('application/json')) return null;
  const raw = await res.text();
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export async function fetchNetworkInfo(): Promise<NetworkInfoResponse> {
  const nativeLan = getNativeLanHost();
  if (nativeLan) {
    return nativeLan.getNetworkInfo();
  }
  if (isStaticNativeOrigin()) {
    return getEmbeddedNetworkInfo();
  }
  const res = await fetchWithTimeout('/api/network-info', { cache: 'no-store' }, 3000);
  if (!res.ok) {
    throw new Error('تعذر الاتصال بخدمة الشبكة المحلية.');
  }
  const data = await tryParseJson<NetworkInfoResponse>(res);
  if (!data) {
    throw new Error('استجابة غير صالحة من الخادم.');
  }
  return data;
}

export async function discoverRooms(manualHost?: string, manualPort?: number): Promise<RoomSummary[]> {
  if (manualHost && manualHost.trim()) {
    const base = buildApiBase(manualHost, manualPort);
    const res = await fetchWithTimeout(`${base}/api/rooms`, { cache: 'no-store' }, 4200);
    if (!res.ok) throw new Error('تعذر جلب قائمة الغرف من العنوان المحدد.');
    const data = await tryParseJson<{ rooms?: RoomSummary[] }>(res);
    if (!data) throw new Error('استجابة غير صالحة من العنوان المحدد.');
    const cleaned = manualHost.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    const portNum = manualPort && Number.isFinite(manualPort) ? manualPort : Number(window.location.port || 3000);
    return (Array.isArray(data.rooms) ? data.rooms : []).map((r) => ({
      ...r,
      hostIp: r.hostIp && r.hostIp !== '127.0.0.1' ? r.hostIp : cleaned,
      port: r.port || portNum,
      isLanPeer: true,
    }));
  }

  const embedded = listEmbeddedRooms();
  const nativeLan = getNativeLanHost();
  if (nativeLan) {
    try {
      const res = await nativeLan.discoverRooms();
      const nativeRooms = Array.isArray(res?.rooms) ? res.rooms : [];
      const seen = new Set(nativeRooms.map((r) => r.id));
      return [...nativeRooms, ...embedded.filter((r) => !seen.has(r.id))];
    } catch {
      return embedded;
    }
  }

  if (isStaticNativeOrigin()) {
    return embedded;
  }

  try {
    const res = await fetchWithTimeout('/api/rooms', { cache: 'no-store' }, 4200);
    if (!res.ok) return embedded;
    const data = await tryParseJson<{ rooms?: RoomSummary[] }>(res);
    if (!data) return embedded;
    const remote = Array.isArray(data.rooms) ? data.rooms : [];
    const seen = new Set(remote.map((r) => r.id));
    return [...remote, ...embedded.filter((r) => !seen.has(r.id))];
  } catch {
    return embedded;
  }
}

/**
 * Attempts to create the room on the local Node/Express LAN server or Android LanHost socket server.
 * Only falls back to browser localStorage embedded rooms when no network host backend exists.
 */
export async function createLocalRoom(payload: CreateRoomPayload): Promise<CreateRoomResult> {
  const nativeLan = getNativeLanHost();
  if (nativeLan) {
    const res = await nativeLan.createRoom(payload);
    return { room: res.room, hostToken: res.hostToken, autoHosted: false };
  }

  if (isStaticNativeOrigin()) {
    const local = createEmbeddedRoom(payload);
    return { ...local, autoHosted: true };
  }

  try {
    const res = await fetchWithTimeout(
      '/api/rooms',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      4500,
    );
    const data = await tryParseJson<Partial<CreateRoomResult> & { error?: string }>(res);

    if (res.ok && data?.room && data?.hostToken) {
      return { room: data.room, hostToken: data.hostToken, autoHosted: false };
    }
    if (res.status >= 400 && res.status < 500 && data?.error) {
      if (res.status !== 404) {
        throw new Error(data.error);
      }
    }
  } catch (err) {
    if (
      err instanceof Error &&
      err.name !== 'AbortError' &&
      !err.message.toLowerCase().includes('fetch') &&
      !err.message.toLowerCase().includes('network') &&
      !err.message.includes('تعذر')
    ) {
      throw err;
    }
  }

  const local = createEmbeddedRoom(payload);
  return { ...local, autoHosted: true };
}

export async function verifyRoomPassword(
  roomId: string,
  password: string,
  manualHost?: string,
  manualPort?: number,
): Promise<boolean> {
  if (isEmbeddedRoomId(roomId)) {
    return verifyEmbeddedPassword(roomId, password);
  }
  const nativeLan = getNativeLanHost();
  const effectiveHost = manualHost || (nativeLan ? '127.0.0.1' : undefined);
  const effectivePort = manualPort || (nativeLan ? 8787 : undefined);
  const base = buildApiBase(effectiveHost, effectivePort);
  const res = await fetchWithTimeout(
    `${base}/api/rooms/${encodeURIComponent(roomId)}/verify-password`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    },
    3500,
  );
  return res.ok;
}

export async function closeLocalRoom(roomId: string, hostToken: string): Promise<void> {
  if (isEmbeddedRoomId(roomId)) {
    closeEmbeddedRoom(roomId, hostToken);
    return;
  }
  const nativeLan = getNativeLanHost();
  if (nativeLan) {
    await nativeLan.closeRoom({ roomId, hostToken }).catch(() => {});
    return;
  }
  try {
    await fetchWithTimeout(
      `/api/rooms/${encodeURIComponent(roomId)}/close`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${hostToken}`,
        },
        body: JSON.stringify({ hostToken }),
      },
      3000,
    );
  } catch {
    // Safe cleanup ignore when closing offline
  }
}

export interface RemoteTransformPacket {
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
  prone?: boolean;
  weaponIndex?: number;
  unarmed?: boolean;
  isAiming?: boolean;
  isFiring?: boolean;
  healActive?: boolean;
  moveState?: 'idle' | 'walk' | 'run' | 'sprint' | 'jump' | 'crouch' | 'prone';
  reviveState?: 'alive' | 'downed' | 'reviving' | 'dead';
  reviveProgress01?: number;
  emoteId?: string | null;
  ts?: number;
}

export interface RoomSocketCallbacks {
  onState: (room: RoomFullState) => void;
  onError: (message: string) => void;
  onClosed: (reason: string) => void;
  onKicked: () => void;
  onDisconnect: () => void;
  onLatency?: (ms: number) => void;
  onRemoteTransform?: (packet: RemoteTransformPacket) => void;
  onMatchEvent?: (event: Record<string, unknown>) => void;
}

export class RoomSocketClient {
  private ws: WebSocket | null = null;
  private embedded: EmbeddedRoomSession | null = null;
  private peerMesh: PeerMesh | null = null;
  private localPlayerId = '';
  private remoteHumanIds: string[] = [];
  private lastWsTransformMirrorMs = 0;
  private lastPeerTransformRxMs = new Map<string, number>();
  private seenEventIds = new Set<string>();
  private seenEventQueue: string[] = [];
  private txEventCounter = 0;
  private pingTimer: number | null = null;
  private lastPingAt = 0;

  private isDuplicateEvent(raw: Record<string, unknown>): boolean {
    const evId = typeof raw._evId === 'string' ? raw._evId : '';
    if (!evId) return false;
    if (this.seenEventIds.has(evId)) return true;
    this.seenEventIds.add(evId);
    this.seenEventQueue.push(evId);
    if (this.seenEventQueue.length > 240) {
      const oldest = this.seenEventQueue.shift();
      if (oldest) this.seenEventIds.delete(oldest);
    }
    return false;
  }

  public connect(params: {
    wsUrl: string;
    roomId: string;
    playerId: string;
    playerName: string;
    characterId: CharacterId;
    role: 'player' | 'spectator';
    password?: string;
    hostToken?: string;
    callbacks: RoomSocketCallbacks;
  }): Promise<void> {
    this.disconnect();
    this.localPlayerId = params.playerId;

    if (params.wsUrl.startsWith('local://') || isEmbeddedRoomId(params.roomId)) {
      const session = new EmbeddedRoomSession();
      this.embedded = session;
      return session.connect({
        roomId: params.roomId,
        playerId: params.playerId,
        playerName: params.playerName,
        characterId: params.characterId,
        role: params.role,
        password: params.password,
        hostToken: params.hostToken,
        onState: params.callbacks.onState,
        onError: params.callbacks.onError,
        onClosed: params.callbacks.onClosed,
        onKicked: params.callbacks.onKicked,
        onLatency: params.callbacks.onLatency,
        onRemoteTransform: params.callbacks.onRemoteTransform,
        onMatchEvent: params.callbacks.onMatchEvent,
      });
    }

    const mesh = new PeerMesh();
    this.peerMesh = mesh;

    return new Promise((resolve, reject) => {
      let settled = false;
      const ws = new WebSocket(params.wsUrl);
      this.ws = ws;

      const failTimeout = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          ws.close();
          reject(new Error('انتهت مهلة الاتصال بسيرفر الغرفة.'));
        }
      }, 6000);

      mesh.start(params.roomId, params.playerId, {
        onPeerIdReady: (peerId) => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'peer_announce', peerId }));
          }
        },
        onRemoteTransform: (packet) => {
          this.lastPeerTransformRxMs.set(packet.playerId, performance.now());
          params.callbacks.onRemoteTransform?.(packet);
        },
        onMatchEvent: (ev) => {
          if (this.isDuplicateEvent(ev)) return;
          params.callbacks.onMatchEvent?.(ev);
        },
      });

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            type: 'join_room',
            roomId: params.roomId,
            playerId: params.playerId,
            playerName: params.playerName,
            characterId: params.characterId,
            role: params.role,
            password: params.password ?? '',
            hostToken: params.hostToken ?? '',
          }),
        );

        const localPeerId = mesh.getLocalPeerId();
        if (localPeerId) {
          ws.send(JSON.stringify({ type: 'peer_announce', peerId: localPeerId }));
        }

        this.pingTimer = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            this.lastPingAt = performance.now();
            ws.send(JSON.stringify({ type: 'ping' }));
          }
        }, 4000);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as Record<string, unknown>;
          if (msg.type === 'pong') {
            if (this.lastPingAt > 0 && params.callbacks.onLatency) {
              params.callbacks.onLatency(Math.max(1, Math.round(performance.now() - this.lastPingAt)));
            }
            return;
          }
          if (msg.type === 'peer_directory' && Array.isArray(msg.peers)) {
            for (const entry of msg.peers) {
              if (entry && typeof entry === 'object') {
                const rec = entry as { playerId?: unknown; peerId?: unknown };
                if (typeof rec.playerId === 'string' && typeof rec.peerId === 'string') {
                  mesh.registerRemotePeer(rec.playerId, rec.peerId);
                }
              }
            }
            return;
          }
          if (msg.type === 'peer_announce') {
            const rPlayerId = typeof msg.playerId === 'string' ? msg.playerId : '';
            const rPeerId = typeof msg.peerId === 'string' ? msg.peerId : '';
            if (rPlayerId && rPeerId) {
              mesh.registerRemotePeer(rPlayerId, rPeerId);
            }
            return;
          }
          if (msg.type === 'room_state' && msg.room) {
            const fullRoom = msg.room as RoomFullState;
            const activeHumanIds: string[] = [];
            for (const p of fullRoom.participants) {
              if (!p.isBot && p.playerId !== this.localPlayerId) {
                activeHumanIds.push(p.playerId);
                if (p.peerId) {
                  mesh.registerRemotePeer(p.playerId, p.peerId);
                }
              }
            }
            // Remove departed peers cleanly
            const activeSet = new Set(activeHumanIds);
            for (const prevId of this.remoteHumanIds) {
              if (!activeSet.has(prevId)) {
                mesh.removeRemotePeer(prevId);
                this.lastPeerTransformRxMs.delete(prevId);
              }
            }
            this.remoteHumanIds = activeHumanIds;

            if (!settled) {
              settled = true;
              window.clearTimeout(failTimeout);
              resolve();
            }
            params.callbacks.onState(fullRoom);
            return;
          }
          if (msg.type === 'room_error') {
            const errText = typeof msg.error === 'string' ? msg.error : 'خطأ من سيرفر الغرفة.';
            if (!settled) {
              settled = true;
              window.clearTimeout(failTimeout);
              reject(new Error(errText));
            } else {
              params.callbacks.onError(errText);
            }
            return;
          }
          if (msg.type === 'room_closed') {
            params.callbacks.onClosed(typeof msg.reason === 'string' ? msg.reason : 'closed');
            return;
          }
          if (msg.type === 'player_kicked') {
            params.callbacks.onKicked();
            return;
          }
          if (msg.type === 'player_transform' && params.callbacks.onRemoteTransform) {
            const playerId = typeof msg.playerId === 'string' ? msg.playerId : '';
            // Prefer ultra-low-latency PeerJS stream whenever P2P frames arrived recently for this peer
            const lastP2pAt = this.lastPeerTransformRxMs.get(playerId) ?? 0;
            if (lastP2pAt > 0 && performance.now() - lastP2pAt < 550) {
              return;
            }
            const x = Number(msg.x);
            const y = Number(msg.y);
            const z = Number(msg.z);
            const yaw = Number(msg.yaw);
            const hp = Number(msg.hp);
            if (playerId && [x, y, z, yaw, hp].every(Number.isFinite)) {
              const packet: RemoteTransformPacket = {
                playerId,
                x,
                y,
                z,
                yaw,
                hp,
                alive: Boolean(msg.alive),
              };
              if (Number.isFinite(Number(msg.vx))) packet.vx = Number(msg.vx);
              if (Number.isFinite(Number(msg.vy))) packet.vy = Number(msg.vy);
              if (Number.isFinite(Number(msg.vz))) packet.vz = Number(msg.vz);
              if (Number.isFinite(Number(msg.visualYaw))) packet.visualYaw = Number(msg.visualYaw);
              if (Number.isFinite(Number(msg.pitch))) packet.pitch = Number(msg.pitch);
              if (typeof msg.grounded === 'boolean') packet.grounded = msg.grounded;
              if (typeof msg.crouching === 'boolean') packet.crouching = msg.crouching;
              if (typeof msg.prone === 'boolean') packet.prone = msg.prone;
              if (Number.isFinite(Number(msg.weaponIndex))) packet.weaponIndex = Number(msg.weaponIndex);
              if (typeof msg.unarmed === 'boolean') packet.unarmed = msg.unarmed;
              if (typeof msg.isAiming === 'boolean') packet.isAiming = msg.isAiming;
              if (typeof msg.isFiring === 'boolean') packet.isFiring = msg.isFiring;
              if (typeof msg.healActive === 'boolean') packet.healActive = msg.healActive;
              if (
                msg.moveState === 'idle' ||
                msg.moveState === 'walk' ||
                msg.moveState === 'run' ||
                msg.moveState === 'sprint' ||
                msg.moveState === 'jump' ||
                msg.moveState === 'crouch' ||
                msg.moveState === 'prone'
              ) {
                packet.moveState = msg.moveState;
              }
              if (
                msg.reviveState === 'alive' ||
                msg.reviveState === 'downed' ||
                msg.reviveState === 'reviving' ||
                msg.reviveState === 'dead'
              ) {
                packet.reviveState = msg.reviveState;
              }
              if (Number.isFinite(Number(msg.reviveProgress01))) {
                packet.reviveProgress01 = Math.max(0, Math.min(1, Number(msg.reviveProgress01)));
              }
              if (typeof msg.emoteId === 'string' || msg.emoteId === null) packet.emoteId = msg.emoteId;
              if (Number.isFinite(Number(msg.ts))) packet.ts = Number(msg.ts);
              params.callbacks.onRemoteTransform(packet);
            }
            return;
          }
          if (msg.type === 'match_event' && params.callbacks.onMatchEvent && msg.event && typeof msg.event === 'object') {
            const ev = msg.event as Record<string, unknown>;
            if (this.isDuplicateEvent(ev)) return;
            params.callbacks.onMatchEvent(ev);
          }
        } catch {
          // Ignore malformed packet
        }
      };

      ws.onerror = () => {
        if (!settled) {
          settled = true;
          window.clearTimeout(failTimeout);
          reject(new Error('تعذر فتح اتصال WebSocket بسيرفر الغرفة.'));
        }
      };

      ws.onclose = () => {
        this.clearPing();
        if (settled) {
          params.callbacks.onDisconnect();
        }
      };
    });
  }

  public send(payload: Record<string, unknown>): void {
    if (this.embedded) {
      this.embedded.send(payload);
      return;
    }

    const msgType = payload.type;
    if (msgType === 'player_transform' && this.peerMesh) {
      const { type: _omit, ...txFields } = payload;
      this.peerMesh.broadcastTransform(txFields as Omit<RemoteTransformPacket, 'playerId'>);

      const fullP2p = this.peerMesh.hasFullCoverage(this.remoteHumanIds);
      const now = performance.now();
      if (fullP2p && now - this.lastWsTransformMirrorMs < 240) {
        return;
      }
      this.lastWsTransformMirrorMs = now;
    } else if (msgType === 'match_event' && payload.event && typeof payload.event === 'object' && this.peerMesh) {
      this.txEventCounter += 1;
      const taggedEvent: Record<string, unknown> = {
        ...(payload.event as Record<string, unknown>),
        _evId: `${this.localPlayerId}:${this.txEventCounter}`,
      };
      this.peerMesh.broadcastMatchEvent(taggedEvent);
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ ...payload, event: taggedEvent }));
      }
      return;
    }

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  private clearPing(): void {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  public disconnect(): void {
    this.clearPing();
    if (this.peerMesh) {
      this.peerMesh.dispose();
      this.peerMesh = null;
    }
    this.remoteHumanIds = [];
    this.lastPeerTransformRxMs.clear();
    this.seenEventIds.clear();
    this.seenEventQueue = [];
    if (this.embedded) {
      this.embedded.disconnect();
      this.embedded = null;
    }
    if (this.ws) {
      const target = this.ws;
      this.ws = null;
      target.onclose = null;
      target.onmessage = null;
      target.onerror = null;
      target.close();
    }
  }
}
