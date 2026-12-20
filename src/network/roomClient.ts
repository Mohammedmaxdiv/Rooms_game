import {
  CharacterId,
  GameMode,
  MapId,
  NetworkInfoResponse,
  RoomFullState,
  RoomSummary,
} from '../types/lobby';

export interface CreateRoomPayload {
  name: string;
  hostPlayerId: string;
  hostName: string;
  mapId: MapId;
  mode: GameMode;
  password?: string;
  roundsToWin?: number;
  fillBots?: boolean;
  allowSpectators?: boolean;
}

export interface CreateRoomResult {
  room: RoomSummary;
  hostToken: string;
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
  if (manualHost && manualHost.trim()) {
    const cleaned = manualHost.trim().replace(/^wss?:\/\//i, '').replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    const port = manualPort && Number.isFinite(manualPort) ? manualPort : Number(window.location.port || 3000);
    const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${wsProto}//${cleaned}:${port}${wsPath}`;
  }
  const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${wsProto}//${window.location.host}${wsPath}`;
}

export async function fetchNetworkInfo(): Promise<NetworkInfoResponse> {
  const res = await fetch('/api/network-info');
  if (!res.ok) {
    throw new Error('تعذر الاتصال بخدمة الشبكة المحلية.');
  }
  return (await res.json()) as NetworkInfoResponse;
}

export async function discoverRooms(manualHost?: string, manualPort?: number): Promise<RoomSummary[]> {
  const base = buildApiBase(manualHost, manualPort);
  const res = await fetch(`${base}/api/rooms`, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error('تعذر جلب قائمة الغرف من الشبكة.');
  }
  const data = (await res.json()) as { rooms?: RoomSummary[] };
  return Array.isArray(data.rooms) ? data.rooms : [];
}

export async function createLocalRoom(payload: CreateRoomPayload): Promise<CreateRoomResult> {
  const res = await fetch('/api/rooms', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const rawText = await res.text();
  let data: (Partial<CreateRoomResult> & { error?: string }) = {};
  try {
    data = rawText ? (JSON.parse(rawText) as Partial<CreateRoomResult> & { error?: string }) : {};
  } catch {
    throw new Error('تعذر التواصل مع سيرفر الغرف المحلي، تأكد من تشغيل الخادم.');
  }
  if (!res.ok || !data.room || !data.hostToken) {
    throw new Error(data.error || `تعذر إنشاء الغرفة على السيرفر المحلي (${res.status}).`);
  }
  return { room: data.room, hostToken: data.hostToken };
}

export async function verifyRoomPassword(
  roomId: string,
  password: string,
  manualHost?: string,
  manualPort?: number,
): Promise<boolean> {
  const base = buildApiBase(manualHost, manualPort);
  const res = await fetch(`${base}/api/rooms/${encodeURIComponent(roomId)}/verify-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });
  return res.ok;
}

export async function closeLocalRoom(roomId: string, hostToken: string): Promise<void> {
  const res = await fetch(`/api/rooms/${encodeURIComponent(roomId)}/close`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${hostToken}`,
    },
    body: JSON.stringify({ hostToken }),
  });
  if (!res.ok && res.status !== 404) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || 'تعذر إغلاق الغرفة.');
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
}

export class RoomSocketClient {
  private ws: WebSocket | null = null;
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
