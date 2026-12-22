import {
  BotDifficulty,
  CharacterId,
  GameMode,
  MapId,
  NetworkInfoResponse,
  RoomFullState,
  RoomSummary,
} from '../types/lobby';
import {
  closeEmbeddedRoom,
  createEmbeddedRoom,
  EmbeddedRoomSession,
  getEmbeddedNetworkInfo,
  isEmbeddedRoomId,
  listEmbeddedRooms,
  verifyEmbeddedPassword,
} from './localHostServer';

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

function isStaticNativeOrigin(): boolean {
  const proto = window.location.protocol;
  return proto === 'capacitor:' || proto === 'file:' || proto === 'ionic:';
}

function buildApiBase(manualHost?: string, manualPort?: number): string {
  if (manualHost && manualHost.trim()) {
    const cleaned = manualHost.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    const port = manualPort && Number.isFinite(manualPort) ? manualPort : Number(window.location.port || 80);
    const protocol = window.location.protocol === 'https:' ? 'https:' : 'http:';
    return `${protocol}//${cleaned}:${port}`;
  }
  return '';
}

export function buildWsUrl(wsPath = '/ws/rooms', manualHost?: string, manualPort?: number): string {
  if (wsPath.startsWith('local://')) return wsPath;
  if (manualHost && manualHost.trim()) {
    const cleaned = manualHost.trim().replace(/^wss?:\/\//i, '').replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    const port = manualPort && Number.isFinite(manualPort) ? manualPort : Number(window.location.port || 3000);
    const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${wsProto}//${cleaned}:${port}${wsPath}`;
  }
  const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${wsProto}//${window.location.host}${wsPath}`;
}

async function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 2400): Promise<Response> {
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
  if (isStaticNativeOrigin()) {
    return getEmbeddedNetworkInfo();
  }
  const res = await fetchWithTimeout('/api/network-info', { cache: 'no-store' }, 2200);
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
    const res = await fetchWithTimeout(`${base}/api/rooms`, { cache: 'no-store' }, 3000);
    if (!res.ok) throw new Error('تعذر جلب قائمة الغرف من العنوان المحدد.');
    const data = await tryParseJson<{ rooms?: RoomSummary[] }>(res);
    if (!data) throw new Error('استجابة غير صالحة من العنوان المحدد.');
    return Array.isArray(data.rooms) ? data.rooms : [];
  }

  const embedded = listEmbeddedRooms();
  if (isStaticNativeOrigin()) {
    return embedded;
  }

  try {
    const res = await fetchWithTimeout('/api/rooms', { cache: 'no-store' }, 2400);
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
 * Attempts to create the room on the local Node/Express LAN server.
 * If no server is reachable (e.g. offline mode, static preview, or Android APK),
 * automatically spins up an embedded local host room server so room creation ALWAYS succeeds.
 */
export async function createLocalRoom(payload: CreateRoomPayload): Promise<CreateRoomResult> {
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
      2600,
    );
    const data = await tryParseJson<Partial<CreateRoomResult> & { error?: string }>(res);

    // If the server responded with a real structured error (e.g., invalid password/input), surface it
    if (res.ok && data?.room && data?.hostToken) {
      return { room: data.room, hostToken: data.hostToken, autoHosted: false };
    }
    if (res.status >= 400 && res.status < 500 && data?.error) {
      // Only fall back on 404 (no backend mounted); keep validation errors readable
      if (res.status !== 404) {
        throw new Error(data.error);
      }
    }
  } catch (err) {
    // Re-throw real 4xx validation errors returned by an active server
    if (
      err instanceof Error &&
      err.name !== 'AbortError' &&
      !err.message.toLowerCase().includes('fetch') &&
      !err.message.toLowerCase().includes('network') &&
      !err.message.includes('تعذر')
    ) {
      // Validation error from active server — still allow seamless auto-host? No, bubble clear message.
      throw err;
    }
  }

  // Automatic local host server spin-up when no backend server is available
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
  const base = buildApiBase(manualHost, manualPort);
  const res = await fetchWithTimeout(
    `${base}/api/rooms/${encodeURIComponent(roomId)}/verify-password`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    },
    2500,
  );
  return res.ok;
}

export async function closeLocalRoom(roomId: string, hostToken: string): Promise<void> {
  if (isEmbeddedRoomId(roomId)) {
    closeEmbeddedRoom(roomId, hostToken);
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
      2500,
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
  private pingTimer: number | null = null;
  private lastPingAt = 0;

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
          if (msg.type === 'room_state' && msg.room) {
            if (!settled) {
              settled = true;
              window.clearTimeout(failTimeout);
              resolve();
            }
            params.callbacks.onState(msg.room as RoomFullState);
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
            if (playerId) {
              params.callbacks.onRemoteTransform({
                playerId,
                x: Number(msg.x) || 0,
                y: Number(msg.y) || 0,
                z: Number(msg.z) || 0,
                yaw: Number(msg.yaw) || 0,
                hp: Number(msg.hp) || 0,
                alive: Boolean(msg.alive),
              });
            }
            return;
          }
          if (msg.type === 'match_event' && params.callbacks.onMatchEvent && msg.event && typeof msg.event === 'object') {
            params.callbacks.onMatchEvent(msg.event as Record<string, unknown>);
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
