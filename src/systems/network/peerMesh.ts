import Peer, { DataConnection } from 'peerjs';
import type { RemoteTransformPacket } from './roomClient';

export interface PeerMeshCallbacks {
  onRemoteTransform?: (packet: RemoteTransformPacket) => void;
  onMatchEvent?: (event: Record<string, unknown>) => void;
  onPeerIdReady?: (peerId: string) => void;
  onPeerCountChange?: (connectedCount: number) => void;
}

type PeerWireMessage =
  | { kind: 't'; p: RemoteTransformPacket; seq: number }
  | { kind: 'e'; ev: Record<string, unknown>; seq: number };

const RTC_ICE_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
};

const ALLOWED_MOVE_STATES = new Set([
  'idle',
  'walk',
  'run',
  'sprint',
  'jump',
  'crouch',
  'prone',
]);
const ALLOWED_REVIVE_STATES = new Set(['alive', 'downed', 'reviving', 'dead']);
const ALLOWED_EVENT_KINDS = new Set([
  'weapon_fire',
  'damage',
  'gloo_place',
  'gloo_break',
  'loot_open',
  'round_end',
  'emote',
  'death',
  'weapon_switch',
  'door_toggle',
  'revive_start',
  'revive_complete',
  'team_ping',
  'explosion',
]);
const SAFE_PEER_ID_RE = /^[a-zA-Z0-9_-]{6,80}$/;

function clampNum(v: unknown, min: number, max: number): number | undefined {
  const n = Number(v);
  if (!Number.isFinite(n)) return undefined;
  return Math.max(min, Math.min(max, n));
}

function sanitizeTransformPacket(
  raw: unknown,
  remotePlayerId: string,
): RemoteTransformPacket | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const x = clampNum(r.x, -400, 400);
  const y = clampNum(r.y, -40, 120);
  const z = clampNum(r.z, -400, 400);
  const yaw = clampNum(r.yaw, -Math.PI * 16, Math.PI * 16);
  const hp = clampNum(r.hp, 0, 500);
  if (x === undefined || y === undefined || z === undefined || yaw === undefined || hp === undefined) {
    return null;
  }
  const packet: RemoteTransformPacket = {
    playerId: remotePlayerId,
    x,
    y,
    z,
    yaw,
    hp,
    alive: Boolean(r.alive),
  };
  const vx = clampNum(r.vx, -45, 45);
  const vy = clampNum(r.vy, -65, 45);
  const vz = clampNum(r.vz, -45, 45);
  const visualYaw = clampNum(r.visualYaw, -Math.PI * 16, Math.PI * 16);
  const pitch = clampNum(r.pitch, -1.5, 1.5);
  const weaponIndex = clampNum(r.weaponIndex, 0, 40);
  const reviveProgress01 = clampNum(r.reviveProgress01, 0, 1);
  const ts = clampNum(r.ts, 0, Number.MAX_SAFE_INTEGER);
  if (vx !== undefined) packet.vx = vx;
  if (vy !== undefined) packet.vy = vy;
  if (vz !== undefined) packet.vz = vz;
  if (visualYaw !== undefined) packet.visualYaw = visualYaw;
  if (pitch !== undefined) packet.pitch = pitch;
  if (typeof r.grounded === 'boolean') packet.grounded = r.grounded;
  if (typeof r.crouching === 'boolean') packet.crouching = r.crouching;
  if (typeof r.prone === 'boolean') packet.prone = r.prone;
  if (weaponIndex !== undefined) packet.weaponIndex = Math.round(weaponIndex);
  if (typeof r.unarmed === 'boolean') packet.unarmed = r.unarmed;
  if (typeof r.isAiming === 'boolean') packet.isAiming = r.isAiming;
  if (typeof r.isFiring === 'boolean') packet.isFiring = r.isFiring;
  if (typeof r.healActive === 'boolean') packet.healActive = r.healActive;
  if (typeof r.moveState === 'string' && ALLOWED_MOVE_STATES.has(r.moveState)) {
    packet.moveState = r.moveState as RemoteTransformPacket['moveState'];
  }
  if (typeof r.reviveState === 'string' && ALLOWED_REVIVE_STATES.has(r.reviveState)) {
    packet.reviveState = r.reviveState as RemoteTransformPacket['reviveState'];
  }
  if (reviveProgress01 !== undefined) packet.reviveProgress01 = reviveProgress01;
  if (typeof r.emoteId === 'string' && r.emoteId.length <= 32) {
    packet.emoteId = r.emoteId.replace(/[\u0000-\u001f\u007f]/g, '');
  } else if (r.emoteId === null) {
    packet.emoteId = null;
  }
  if (ts !== undefined) packet.ts = ts;
  return packet;
}

function sanitizeMatchEvent(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const src = raw as Record<string, unknown>;
  const kind = typeof src.kind === 'string' ? src.kind : '';
  if (!ALLOWED_EVENT_KINDS.has(kind)) return null;
  const out: Record<string, unknown> = { ...src, kind };
  if (kind === 'damage') {
    const dmg = clampNum(src.amount ?? src.damage, 1, 260);
    if (dmg === undefined) return null;
    out.amount = Math.round(dmg);
  }
  if (kind === 'team_ping' && typeof src.msg === 'string') {
    out.msg = src.msg.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 48);
  }
  if (typeof src._evId === 'string') {
    out._evId = src._evId.slice(0, 64);
  }
  return out;
}

/**
 * Low-latency WebRTC P2P mesh powered by PeerJS.
 * Opens an unordered, unreliable DataChannel (`rt_fast`) per remote human peer for instantaneous
 * sub-frame movement & combat sync, plus a reliable channel (`rt_rel`) for discrete match events.
 */
export class PeerMesh {
  private peer: Peer | null = null;
  private localPeerId: string | null = null;
  private localPlayerId = '';
  private fastConns = new Map<string, DataConnection>(); // key: remotePlayerId
  private relConns = new Map<string, DataConnection>(); // key: remotePlayerId
  private remotePeerByPlayer = new Map<string, string>(); // remotePlayerId -> remotePeerId
  private lastSeqByPlayer = new Map<string, number>();
  private rateWindowByPlayer = new Map<string, { start: number; count: number }>();
  private txSeq = 0;
  private evSeq = 0;
  private callbacks: PeerMeshCallbacks = {};
  private disposed = false;

  public start(
    roomId: string,
    localPlayerId: string,
    callbacks: PeerMeshCallbacks,
  ): void {
    this.dispose();
    this.disposed = false;
    this.localPlayerId = localPlayerId;
    this.callbacks = callbacks;

    const cleanRoom = roomId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 14) || 'room';
    const cleanPlayer = localPlayerId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16) || 'plr';
    const randSuffix = Math.random().toString(36).slice(2, 7);
    const peerId = `rg-${cleanRoom}-${cleanPlayer}-${randSuffix}`;

    try {
      const peer = new Peer(peerId, {
        debug: 0,
        config: RTC_ICE_CONFIG,
      });
      this.peer = peer;

      peer.on('open', (openedId) => {
        if (this.disposed) return;
        this.localPeerId = openedId;
        this.callbacks.onPeerIdReady?.(openedId);
        // Initiate outbound connections to any known peers waiting for us
        for (const [remotePlayerId, remotePeerId] of this.remotePeerByPlayer.entries()) {
          this.maybeInitiateConnection(remotePlayerId, remotePeerId);
        }
      });

      peer.on('connection', (conn) => {
        if (this.disposed) {
          conn.close();
          return;
        }
        const meta = (conn.metadata ?? {}) as { playerId?: string; channel?: 'fast' | 'rel' };
        const remotePlayerId = typeof meta.playerId === 'string' ? meta.playerId : '';
        if (!remotePlayerId || remotePlayerId === this.localPlayerId) {
          conn.close();
          return;
        }
        const ch = meta.channel === 'rel' ? 'rel' : 'fast';
        this.bindConnection(remotePlayerId, conn, ch);
      });

      peer.on('error', () => {
        // Non-fatal: RoomSocketClient keeps WebSocket active as seamless fallback
      });
    } catch {
      // Headless/restricted environments fall back automatically to WebSocket
    }
  }

  public getLocalPeerId(): string | null {
    return this.localPeerId;
  }

  public registerRemotePeer(remotePlayerId: string, remotePeerId: string): void {
    if (
      this.disposed ||
      !remotePlayerId ||
      !remotePeerId ||
      !SAFE_PEER_ID_RE.test(remotePeerId) ||
      remotePlayerId === this.localPlayerId
    ) {
      return;
    }
    const prev = this.remotePeerByPlayer.get(remotePlayerId);
    if (prev === remotePeerId && this.isPeerConnected(remotePlayerId)) {
      return;
    }
    this.remotePeerByPlayer.set(remotePlayerId, remotePeerId);
    this.maybeInitiateConnection(remotePlayerId, remotePeerId);
  }

  public removeRemotePeer(remotePlayerId: string): void {
    this.remotePeerByPlayer.delete(remotePlayerId);
    const f = this.fastConns.get(remotePlayerId);
    if (f) {
      try {
        f.close();
      } catch {
        // noop
      }
      this.fastConns.delete(remotePlayerId);
    }
    const r = this.relConns.get(remotePlayerId);
    if (r) {
      try {
        r.close();
      } catch {
        // noop
      }
      this.relConns.delete(remotePlayerId);
    }
    this.emitConnectedCount();
  }

  private maybeInitiateConnection(remotePlayerId: string, remotePeerId: string): void {
    if (!this.peer || !this.localPeerId || this.disposed) return;
    // Deterministic initiator prevents dual-connect race conditions
    if (this.localPlayerId >= remotePlayerId) return;

    if (!this.fastConns.has(remotePlayerId) || !this.fastConns.get(remotePlayerId)?.open) {
      try {
        const fastConn = this.peer.connect(remotePeerId, {
          label: 'rt_fast',
          reliable: false,
          serialization: 'json',
          metadata: { playerId: this.localPlayerId, channel: 'fast' },
        });
        this.bindConnection(remotePlayerId, fastConn, 'fast');
      } catch {
        // ignore WebRTC connect errors
      }
    }

    if (!this.relConns.has(remotePlayerId) || !this.relConns.get(remotePlayerId)?.open) {
      try {
        const relConn = this.peer.connect(remotePeerId, {
          label: 'rt_rel',
          reliable: true,
          serialization: 'json',
          metadata: { playerId: this.localPlayerId, channel: 'rel' },
        });
        this.bindConnection(remotePlayerId, relConn, 'rel');
      } catch {
        // ignore WebRTC connect errors
      }
    }
  }

  private bindConnection(
    remotePlayerId: string,
    conn: DataConnection,
    channel: 'fast' | 'rel',
  ): void {
    const map = channel === 'fast' ? this.fastConns : this.relConns;
    const prev = map.get(remotePlayerId);
    if (prev && prev !== conn) {
      try {
        prev.close();
      } catch {
        // noop
      }
    }
    map.set(remotePlayerId, conn);

    conn.on('open', () => {
      if (this.disposed) {
        conn.close();
        return;
      }
      this.emitConnectedCount();
    });

    conn.on('data', (raw) => {
      if (this.disposed || !raw || typeof raw !== 'object' || Array.isArray(raw)) return;
      const now = Date.now();
      let win = this.rateWindowByPlayer.get(remotePlayerId);
      if (!win || now - win.start > 1000) {
        win = { start: now, count: 0 };
        this.rateWindowByPlayer.set(remotePlayerId, win);
      }
      win.count += 1;
      if (win.count > 160) return;

      const msg = raw as PeerWireMessage;
      if (msg.kind === 't' && msg.p) {
        const lastSeq = this.lastSeqByPlayer.get(remotePlayerId) ?? -1;
        if (typeof msg.seq === 'number' && Number.isFinite(msg.seq) && msg.seq <= lastSeq && lastSeq - msg.seq < 500) {
          return;
        }
        const safePacket = sanitizeTransformPacket(msg.p, remotePlayerId);
        if (!safePacket) return;
        if (typeof msg.seq === 'number' && Number.isFinite(msg.seq)) {
          this.lastSeqByPlayer.set(remotePlayerId, msg.seq);
        }
        this.callbacks.onRemoteTransform?.(safePacket);
        return;
      }
      if (msg.kind === 'e' && msg.ev && typeof msg.ev === 'object') {
        const safeEv = sanitizeMatchEvent(msg.ev);
        if (safeEv) {
          this.callbacks.onMatchEvent?.(safeEv);
        }
      }
    });

    const onCloseOrErr = () => {
      if (map.get(remotePlayerId) === conn) {
        map.delete(remotePlayerId);
        this.emitConnectedCount();
      }
    };
    conn.on('close', onCloseOrErr);
    conn.on('error', onCloseOrErr);
  }

  public isPeerConnected(remotePlayerId: string): boolean {
    const c = this.fastConns.get(remotePlayerId);
    return Boolean(c && c.open);
  }

  public hasFullCoverage(remoteHumanPlayerIds: string[]): boolean {
    if (remoteHumanPlayerIds.length === 0) return false;
    for (let i = 0; i < remoteHumanPlayerIds.length; i++) {
      if (!this.isPeerConnected(remoteHumanPlayerIds[i])) return false;
    }
    return true;
  }

  public getConnectedCount(): number {
    let n = 0;
    for (const c of this.fastConns.values()) {
      if (c.open) n += 1;
    }
    return n;
  }

  private emitConnectedCount(): void {
    this.callbacks.onPeerCountChange?.(this.getConnectedCount());
  }

  public broadcastTransform(packet: Omit<RemoteTransformPacket, 'playerId'>): number {
    if (this.disposed) return 0;
    this.txSeq += 1;
    const wire: PeerWireMessage = {
      kind: 't',
      seq: this.txSeq,
      p: {
        ...packet,
        playerId: this.localPlayerId,
        ts: Date.now(),
      },
    };
    let sent = 0;
    for (const conn of this.fastConns.values()) {
      if (conn.open) {
        try {
          conn.send(wire);
          sent += 1;
        } catch {
          // ignore transient datachannel congestion
        }
      }
    }
    return sent;
  }

  public broadcastMatchEvent(event: Record<string, unknown>): number {
    if (this.disposed) return 0;
    this.evSeq += 1;
    const wire: PeerWireMessage = {
      kind: 'e',
      seq: this.evSeq,
      ev: event,
    };
    let sent = 0;
    for (const [playerId, relConn] of this.relConns.entries()) {
      const target = relConn.open ? relConn : this.fastConns.get(playerId);
      if (target && target.open) {
        try {
          target.send(wire);
          sent += 1;
        } catch {
          // fallback handled by WebSocket
        }
      }
    }
    return sent;
  }

  public dispose(): void {
    this.disposed = true;
    for (const c of this.fastConns.values()) {
      try {
        c.close();
      } catch {
        // noop
      }
    }
    for (const c of this.relConns.values()) {
      try {
        c.close();
      } catch {
        // noop
      }
    }
    this.fastConns.clear();
    this.relConns.clear();
    this.remotePeerByPlayer.clear();
    this.lastSeqByPlayer.clear();
    this.rateWindowByPlayer.clear();
    this.localPeerId = null;
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // noop
      }
      this.peer = null;
    }
  }
}
