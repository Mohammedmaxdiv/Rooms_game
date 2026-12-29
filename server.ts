import crypto from 'node:crypto';
import dgram from 'node:dgram';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const UDP_DISCOVERY_PORT = Number(process.env.UDP_DISCOVERY_PORT || 45454);
const WS_PATH = '/ws/rooms';
const IS_PROD = process.env.NODE_ENV === 'production';

const ALLOWED_MODES = new Map<string, number>([
  ['1v1', 2],
  ['2v2', 4],
  ['3v3', 6],
  ['4v4', 8],
]);

const ALLOWED_MAPS = new Set([
  'battle_island',
  'white_room',
  'small_island',
  'tower_room',
  'jungle_ruins',
  'abandoned_mansion',
  'clock_tower',
  'cs_mill',
]);
const ALLOWED_CHARS = new Set([
  'swat_guy',
  'swat_ops',
  'ely_commando',
  'remy_pro',
  'alex_hunter',
  'david_striker',
  'racer_apex',
  'khalid_sniper',
  'adam_breacher',
  'fares_medic',
  'zaid_vanguard',
  'omar_scout',
  'rami_enforcer',
]);

type TeamId = 'alpha' | 'bravo' | 'spectator';

interface ParticipantRecord {
  playerId: string;
  playerName: string;
  characterId: string;
  team: TeamId;
  slotIndex: number;
  isHost: boolean;
  isReady: boolean;
  peerId?: string;
  joinedAt: number;
  socket: WebSocket;
}

interface RoomRecord {
  id: string;
  code: string;
  name: string;
  hostPlayerId: string;
  hostName: string;
  hostTokenHash: string;
  mapId: string;
  mode: string;
  maxPlayers: number;
  hasPassword: boolean;
  fillBots: boolean;
  botDifficulty: 'easy' | 'medium' | 'hard' | 'pro';
  allowSpectators: boolean;
  roundsToWin: number;
  passwordSalt: string | null;
  passwordHash: string | null;
  status: 'lobby' | 'in_match';
  hostIp: string;
  port: number;
  createdAt: number;
  participants: Map<string, ParticipantRecord>;
}

const rooms = new Map<string, RoomRecord>();
const hostCreationCooldown = new Map<string, number>();

interface LanInterfaceInfo {
  address: string;
  broadcast: string;
}

function computeIpv4Broadcast(ip: string, netmask: string): string {
  const ipParts = ip.split('.').map(Number);
  const maskParts = netmask.split('.').map(Number);
  if (ipParts.length !== 4 || maskParts.length !== 4) return '255.255.255.255';
  return ipParts.map((oct, idx) => ((oct & maskParts[idx]) | (~maskParts[idx] & 255)) & 255).join('.');
}

function isApipaIpv4(ip: string): boolean {
  return ip.startsWith('169.254.');
}

function getLanInterfacePriority(ip: string): number {
  if (ip.startsWith('192.168.')) return 0;
  if (ip.startsWith('10.')) return 1;
  if (ip.startsWith('172.')) {
    const second = Number(ip.split('.')[1]);
    if (Number.isFinite(second) && second >= 16 && second <= 31) return 2;
  }
  return 3;
}

function getLanInterfaceInfos(): LanInterfaceInfo[] {
  const result: LanInterfaceInfo[] = [];
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    const entries = nets[name];
    if (!entries) continue;
    for (const net of entries) {
      if (net.family === 'IPv4' && !net.internal && !isApipaIpv4(net.address)) {
        result.push({
          address: net.address,
          broadcast: net.netmask ? computeIpv4Broadcast(net.address, net.netmask) : '255.255.255.255',
        });
      }
    }
  }
  result.sort((a, b) => getLanInterfacePriority(a.address) - getLanInterfacePriority(b.address));
  return result.length > 0 ? result : [{ address: '127.0.0.1', broadcast: '255.255.255.255' }];
}

function getLanIpv4Addresses(): string[] {
  return getLanInterfaceInfos().map((i) => i.address);
}

const discoveredPeerRooms = new Map<string, { summary: ReturnType<typeof serializeRoomSummary>; expiresAt: number }>();

function hashSecret(value: string, saltHex?: string): { salt: string; hash: string } {
  const salt = saltHex ?? crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(value, salt, 32).toString('hex');
  return { salt, hash: derived };
}

function safeEqualHex(a: string, b: string): boolean {
  try {
    const bufA = Buffer.from(a, 'hex');
    const bufB = Buffer.from(b, 'hex');
    if (bufA.length !== bufB.length || bufA.length === 0) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  } catch {
    return false;
  }
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  const bytes = crypto.randomBytes(6);
  for (let i = 0; i < 6; i++) {
    code += chars[bytes[i] % chars.length];
  }
  return code;
}

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, maxLen);
}

function countActivePlayers(room: RoomRecord): { players: number; spectators: number } {
  let players = 0;
  let spectators = 0;
  for (const p of room.participants.values()) {
    if (p.team === 'spectator') spectators += 1;
    else players += 1;
  }
  return { players, spectators };
}

function serializeRoomSummary(room: RoomRecord) {
  const counts = countActivePlayers(room);
  return {
    id: room.id,
    code: room.code,
    name: room.name,
    hostPlayerId: room.hostPlayerId,
    hostName: room.hostName,
    mapId: room.mapId,
    mode: room.mode,
    maxPlayers: room.maxPlayers,
    playerCount: counts.players,
    spectatorCount: counts.spectators,
    availableSlots: Math.max(0, room.maxPlayers - counts.players),
    hasPassword: room.hasPassword,
    fillBots: room.fillBots,
    botDifficulty: room.botDifficulty,
    allowSpectators: room.allowSpectators,
    roundsToWin: room.roundsToWin,
    status: room.status,
    hostIp: room.hostIp,
    port: room.port,
    wsPath: WS_PATH,
    createdAt: room.createdAt,
  };
}

function serializeRoomFull(room: RoomRecord) {
  const summary = serializeRoomSummary(room);
  const participants = Array.from(room.participants.values())
    .map((p) => ({
      playerId: p.playerId,
      playerName: p.playerName,
      characterId: p.characterId,
      team: p.team,
      slotIndex: p.slotIndex,
      isHost: p.isHost,
      isReady: p.isReady,
      peerId: p.peerId,
      joinedAt: p.joinedAt,
    }))
    .sort((a, b) => a.joinedAt - b.joinedAt);
  return { ...summary, participants };
}

function sendJson(ws: WebSocket, payload: unknown): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastRoomState(room: RoomRecord): void {
  const payload = { type: 'room_state', room: serializeRoomFull(room) };
  for (const p of room.participants.values()) {
    sendJson(p.socket, payload);
  }
}

function closeRoomAndNotify(room: RoomRecord, reason: string): void {
  const notice = { type: 'room_closed', roomId: room.id, reason };
  for (const p of room.participants.values()) {
    sendJson(p.socket, notice);
  }
  rooms.delete(room.id);
}

function findNextOpenSlot(room: RoomRecord, preferred?: TeamId): { team: TeamId; slotIndex: number } | null {
  const teamCap = room.maxPlayers / 2;
  const usedAlpha = new Set<number>();
  const usedBravo = new Set<number>();
  for (const p of room.participants.values()) {
    if (p.team === 'alpha') usedAlpha.add(p.slotIndex);
    else if (p.team === 'bravo') usedBravo.add(p.slotIndex);
  }

  const pickTeam = (team: 'alpha' | 'bravo', used: Set<number>) => {
    for (let i = 0; i < teamCap; i++) {
      if (!used.has(i)) return { team, slotIndex: i };
    }
    return null;
  };

  if (preferred === 'alpha') return pickTeam('alpha', usedAlpha);
  if (preferred === 'bravo') return pickTeam('bravo', usedBravo);
  if (preferred === 'spectator') return { team: 'spectator', slotIndex: 0 };

  if (usedAlpha.size <= usedBravo.size) {
    return pickTeam('alpha', usedAlpha) ?? pickTeam('bravo', usedBravo);
  }
  return pickTeam('bravo', usedBravo) ?? pickTeam('alpha', usedAlpha);
}

function verifyRoomPassword(room: RoomRecord, candidate: string): boolean {
  if (!room.hasPassword) return true;
  if (!room.passwordSalt || !room.passwordHash || !candidate) return false;
  const check = hashSecret(candidate, room.passwordSalt);
  return safeEqualHex(check.hash, room.passwordHash);
}

function verifyHostToken(room: RoomRecord, token: unknown): boolean {
  if (typeof token !== 'string' || !token) return false;
  const candidateHash = crypto.createHash('sha256').update(token).digest('hex');
  return safeEqualHex(candidateHash, room.hostTokenHash);
}

// Real bidirectional UDP Discovery Broadcast + Listener Beacon on LAN
let udpSocket: dgram.Socket | null = null;
let udpDiscoveryActive = false;
let udpMessage = 'UDP beacon initializing';
let udpTimer: NodeJS.Timeout | null = null;

function initUdpDiscovery(): void {
  try {
    const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    sock.on('error', (err: NodeJS.ErrnoException) => {
      udpDiscoveryActive = false;
      udpMessage = `UDP restricted in current environment (${err.code ?? 'error'}); HTTP/WebSocket discovery active`;
    });

    sock.on('message', (msgBuf, rinfo) => {
      try {
        const parsed = JSON.parse(msgBuf.toString('utf8')) as {
          protocol?: string;
          room?: ReturnType<typeof serializeRoomSummary>;
        };
        if (parsed?.protocol !== 'ROOM_GAMES_LAN_V1' || !parsed.room || !parsed.room.id) return;
        // Ignore our own locally hosted rooms
        if (rooms.has(parsed.room.id)) return;
        const summary = {
          ...parsed.room,
          hostIp:
            !parsed.room.hostIp || parsed.room.hostIp === '127.0.0.1'
              ? rinfo.address
              : parsed.room.hostIp,
        };
        discoveredPeerRooms.set(summary.id, {
          summary,
          expiresAt: Date.now() + 7000,
        });
      } catch {
        // Ignore malformed UDP datagrams
      }
    });

    sock.bind(UDP_DISCOVERY_PORT, () => {
      try {
        sock.setBroadcast(true);
        udpSocket = sock;
        udpDiscoveryActive = true;
        udpMessage = `UDP Broadcast + Listener active on port ${UDP_DISCOVERY_PORT}`;

        udpTimer = setInterval(() => {
          const now = Date.now();
          for (const [id, entry] of discoveredPeerRooms.entries()) {
            if (entry.expiresAt < now || rooms.has(id)) {
              discoveredPeerRooms.delete(id);
            }
          }
          if (!udpSocket || rooms.size === 0) return;

          const broadcastTargets = Array.from(
            new Set(['255.255.255.255', ...getLanInterfaceInfos().map((i) => i.broadcast)]),
          );

          for (const room of rooms.values()) {
            const beacon = JSON.stringify({
              protocol: 'ROOM_GAMES_LAN_V1',
              room: serializeRoomSummary(room),
            });
            const buffer = Buffer.from(beacon, 'utf8');
            for (const targetIp of broadcastTargets) {
              udpSocket.send(buffer, 0, buffer.length, UDP_DISCOVERY_PORT, targetIp, () => {
                // Ignore per-packet broadcast failures in restricted networks
              });
            }
          }
        }, 1800);
      } catch (err) {
        udpDiscoveryActive = false;
        udpMessage = `UDP broadcast unavailable (${err instanceof Error ? err.message : 'restricted'})`;
      }
    });
  } catch (err) {
    udpDiscoveryActive = false;
    udpMessage = `UDP socket unavailable (${err instanceof Error ? err.message : 'restricted'})`;
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.use((req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });
  app.use(express.json({ limit: '64kb' }));

  initUdpDiscovery();

  app.get('/api/network-info', (_req, res) => {
    const lanIps = getLanIpv4Addresses();
    res.json({
      port: PORT,
      lanIps,
      primaryIp: lanIps[0],
      udpDiscoveryActive,
      udpPort: UDP_DISCOVERY_PORT,
      udpMessage,
      activeRoomCount: rooms.size,
      serverTime: Date.now(),
    });
  });

  app.get('/api/rooms', (_req, res) => {
    const now = Date.now();
    const localList = Array.from(rooms.values()).map(serializeRoomSummary);
    const localIds = new Set(localList.map((r) => r.id));
    const peerList: (ReturnType<typeof serializeRoomSummary> & { isLanPeer?: boolean })[] = [];
    for (const [id, entry] of discoveredPeerRooms.entries()) {
      if (entry.expiresAt < now || localIds.has(id)) continue;
      peerList.push({ ...entry.summary, isLanPeer: true });
    }
    const list = [...localList, ...peerList].sort((a, b) => b.createdAt - a.createdAt);
    res.json({ rooms: list, serverTime: now });
  });

  app.post('/api/rooms', (req, res) => {
    const body = req.body ?? {};
    const name = sanitizeText(body.name, 32);
    const hostPlayerId = sanitizeText(body.hostPlayerId, 80);
    const hostName = sanitizeText(body.hostName, 20);
    const mode = typeof body.mode === 'string' && ALLOWED_MODES.has(body.mode) ? body.mode : '';
    const mapId = typeof body.mapId === 'string' && ALLOWED_MAPS.has(body.mapId) ? body.mapId : '';
    const rawPassword = typeof body.password === 'string' ? body.password.slice(0, 32) : '';
    const fillBots = body.fillBots !== false;
    const rawDifficulty = typeof body.botDifficulty === 'string' ? body.botDifficulty : 'medium';
    const botDifficulty: 'easy' | 'medium' | 'hard' | 'pro' =
      rawDifficulty === 'easy' || rawDifficulty === 'hard' || rawDifficulty === 'pro'
        ? rawDifficulty
        : 'medium';
    const allowSpectators = body.allowSpectators !== false;
    const normalizedRounds = String(body.roundsToWin ?? '')
      .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
      .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
      .trim();
    const rawRounds = Math.round(Number(normalizedRounds || body.roundsToWin));
    const roundsToWin = Number.isFinite(rawRounds) && rawRounds >= 1 ? Math.min(999, rawRounds) : 3;

    if (!name || !hostPlayerId || !hostName || !mode || !mapId) {
      res.status(400).json({ error: 'بيانات الغرفة غير مكتملة أو غير صالحة.' });
      return;
    }

    const now = Date.now();
    const lastCreated = hostCreationCooldown.get(hostPlayerId) ?? 0;
    if (now - lastCreated < 1200) {
      res.status(429).json({ error: 'تم منع الضغط المتكرر، يرجى الانتظار لحظة.' });
      return;
    }
    hostCreationCooldown.set(hostPlayerId, now);

    // Reap any previous room owned by the same hostPlayerId (prevents permanent 409 lockouts after reload/WS failure)
    for (const existing of Array.from(rooms.values())) {
      if (existing.hostPlayerId === hostPlayerId) {
        closeRoomAndNotify(existing, 'host_recreated');
      }
    }

    const maxPlayers = ALLOWED_MODES.get(mode)!;
    const roomId = crypto.randomUUID();
    const code = generateRoomCode();
    const hostToken = crypto.randomBytes(24).toString('hex');
    const hostTokenHash = crypto.createHash('sha256').update(hostToken).digest('hex');
    const lanIps = getLanIpv4Addresses();

    let passwordSalt: string | null = null;
    let passwordHash: string | null = null;
    if (rawPassword.trim().length > 0) {
      const hashed = hashSecret(rawPassword.trim());
      passwordSalt = hashed.salt;
      passwordHash = hashed.hash;
    }

    const room: RoomRecord = {
      id: roomId,
      code,
      name,
      hostPlayerId,
      hostName,
      hostTokenHash,
      mapId,
      mode,
      maxPlayers,
      hasPassword: Boolean(passwordHash),
      fillBots,
      botDifficulty,
      allowSpectators,
      roundsToWin,
      passwordSalt,
      passwordHash,
      status: 'lobby',
      hostIp: lanIps[0],
      port: PORT,
      createdAt: now,
      participants: new Map(),
    };

    rooms.set(roomId, room);
    res.status(201).json({
      room: serializeRoomSummary(room),
      hostToken,
    });
  });

  app.post('/api/rooms/:roomId/verify-password', (req, res) => {
    const room = rooms.get(String(req.params.roomId));
    if (!room) {
      res.status(404).json({ error: 'الغرفة غير موجودة أو تم إغلاقها.' });
      return;
    }
    const candidate = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
    if (!verifyRoomPassword(room, candidate)) {
      res.status(403).json({ error: 'كلمة المرور غير صحيحة.' });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/rooms/:roomId/close', (req, res) => {
    const room = rooms.get(String(req.params.roomId));
    if (!room) {
      res.json({ ok: true, alreadyClosed: true });
      return;
    }
    const authHeader = req.headers.authorization;
    const bearer =
      typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : '';
    const token = bearer || (typeof req.body?.hostToken === 'string' ? req.body.hostToken : '');
    if (!verifyHostToken(room, token)) {
      res.status(403).json({ error: 'صلاحية المضيف مطلوبة لإغلاق الغرفة.' });
      return;
    }
    closeRoomAndNotify(room, 'host_closed');
    res.json({ ok: true });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: WS_PATH });

  wss.on('connection', (socket) => {
    let activeRoomId: string | null = null;
    let activePlayerId: string | null = null;
    let msgWindowStart = Date.now();
    let msgCountInWindow = 0;

    socket.on('message', (rawData) => {
      const byteLen = Buffer.isBuffer(rawData)
        ? rawData.length
        : Array.isArray(rawData)
          ? rawData.reduce((acc, b) => acc + b.length, 0)
          : String(rawData).length;
      if (byteLen > 8192) {
        return;
      }
      const nowWs = Date.now();
      if (nowWs - msgWindowStart > 1000) {
        msgWindowStart = nowWs;
        msgCountInWindow = 0;
      }
      msgCountInWindow += 1;
      if (msgCountInWindow > 180) {
        return;
      }
      let msg: Record<string, unknown>;
      try {
        const parsed = JSON.parse(String(rawData)) as unknown;
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;
        msg = parsed as Record<string, unknown>;
      } catch {
        sendJson(socket, { type: 'room_error', error: 'صيغة الرسالة غير صالحة.' });
        return;
      }

      const type = msg.type;
      if (type === 'ping') {
        sendJson(socket, { type: 'pong', ts: Date.now() });
        return;
      }

      if (type === 'join_room') {
        const roomId = sanitizeText(msg.roomId, 80);
        const playerId = sanitizeText(msg.playerId, 80);
        const playerName = sanitizeText(msg.playerName, 20);
        const rawChar = typeof msg.characterId === 'string' ? msg.characterId : '';
        const characterId = ALLOWED_CHARS.has(rawChar) ? rawChar : 'swat_guy';
        const role = msg.role === 'spectator' ? 'spectator' : 'player';
        const password = typeof msg.password === 'string' ? msg.password.trim() : '';
        const hostToken = msg.hostToken;

        const room = rooms.get(roomId);
        if (!room) {
          sendJson(socket, { type: 'room_error', error: 'الغرفة غير موجودة أو تم إغلاقها.' });
          return;
        }
        if (!playerId || !playerName) {
          sendJson(socket, { type: 'room_error', error: 'بيانات اللاعب غير صالحة.' });
          return;
        }

        const isHostVerified = playerId === room.hostPlayerId && verifyHostToken(room, hostToken);
        if (!isHostVerified && !verifyRoomPassword(room, password)) {
          sendJson(socket, { type: 'room_error', error: 'كلمة مرور الغرفة غير صحيحة.' });
          return;
        }

        // Idempotent reconnect if already inside
        const existing = room.participants.get(playerId);
        if (existing) {
          existing.socket = socket;
          existing.playerName = playerName;
          existing.characterId = characterId;
          activeRoomId = roomId;
          activePlayerId = playerId;
          broadcastRoomState(room);
          return;
        }

        if (room.status === 'in_match' && role !== 'spectator') {
          sendJson(socket, { type: 'room_error', error: 'المباراة جارية حالياً، يمكنك الدخول كمشاهد فقط.' });
          return;
        }

        if (role === 'spectator' && !room.allowSpectators) {
          sendJson(socket, { type: 'room_error', error: 'المشاهدة غير مفعلة في هذه الغرفة.' });
          return;
        }

        const placement =
          role === 'spectator' ? { team: 'spectator' as TeamId, slotIndex: 0 } : findNextOpenSlot(room);

        if (!placement) {
          sendJson(socket, { type: 'room_error', error: 'الغرفة ممتلئة بالكامل.' });
          return;
        }

        room.participants.set(playerId, {
          playerId,
          playerName,
          characterId,
          team: placement.team,
          slotIndex: placement.slotIndex,
          isHost: isHostVerified,
          isReady: isHostVerified,
          joinedAt: Date.now(),
          socket,
        });

        activeRoomId = roomId;
        activePlayerId = playerId;
        broadcastRoomState(room);
        return;
      }

      if (!activeRoomId || !activePlayerId) {
        sendJson(socket, { type: 'room_error', error: 'يرجى الانضمام إلى غرفة أولاً.' });
        return;
      }

      const room = rooms.get(activeRoomId);
      if (!room) {
        sendJson(socket, { type: 'room_closed', roomId: activeRoomId, reason: 'missing' });
        return;
      }

      const member = room.participants.get(activePlayerId);
      if (!member) return;

      if (type === 'toggle_ready') {
        if (member.team !== 'spectator') {
          member.isReady = !member.isReady;
          broadcastRoomState(room);
        }
        return;
      }

      if (type === 'switch_team') {
        const targetTeam = msg.team;
        if (targetTeam !== 'alpha' && targetTeam !== 'bravo' && targetTeam !== 'spectator') return;
        if (member.team === targetTeam) return;
        if (targetTeam === 'spectator') {
          member.team = 'spectator';
          member.slotIndex = 0;
          member.isReady = false;
          broadcastRoomState(room);
          return;
        }
        const open = findNextOpenSlot(room, targetTeam);
        if (!open) {
          sendJson(socket, { type: 'room_error', error: 'الفريق المختار ممتلئ.' });
          return;
        }
        member.team = open.team;
        member.slotIndex = open.slotIndex;
        broadcastRoomState(room);
        return;
      }

      if (type === 'leave_room') {
        room.participants.delete(activePlayerId);
        if (member.isHost) {
          closeRoomAndNotify(room, 'host_left');
        } else if (room.participants.size === 0) {
          rooms.delete(room.id);
        } else {
          broadcastRoomState(room);
        }
        activeRoomId = null;
        activePlayerId = null;
        return;
      }

      if (type === 'close_room') {
        if (!member.isHost || !verifyHostToken(room, msg.hostToken)) {
          sendJson(socket, { type: 'room_error', error: 'صلاحية المضيف مطلوبة.' });
          return;
        }
        closeRoomAndNotify(room, 'host_closed');
        activeRoomId = null;
        activePlayerId = null;
        return;
      }

      if (type === 'kick_player') {
        if (!member.isHost || !verifyHostToken(room, msg.hostToken)) {
          sendJson(socket, { type: 'room_error', error: 'صلاحية المضيف مطلوبة.' });
          return;
        }
        const targetId = sanitizeText(msg.targetPlayerId, 80);
        if (!targetId || targetId === member.playerId) return;
        const target = room.participants.get(targetId);
        if (target) {
          sendJson(target.socket, { type: 'player_kicked', roomId: room.id });
          room.participants.delete(targetId);
          broadcastRoomState(room);
        }
        return;
      }

      if (type === 'start_match') {
        if (!member.isHost || !verifyHostToken(room, msg.hostToken)) {
          sendJson(socket, { type: 'room_error', error: 'المضيف فقط يستطيع بدء المباراة.' });
          return;
        }
        const counts = countActivePlayers(room);
        if (!room.fillBots && counts.players < room.maxPlayers) {
          sendJson(socket, {
            type: 'room_error',
            error: `لا يمكن بدء المباراة قبل اكتمال العدد (${counts.players}/${room.maxPlayers}).`,
          });
          return;
        }
        if (counts.players < 1) {
          sendJson(socket, {
            type: 'room_error',
            error: 'يجب وجود لاعب واحد على الأقل لبدء المباراة.',
          });
          return;
        }
        room.status = 'in_match';
        broadcastRoomState(room);
        return;
      }

      if (type === 'peer_announce') {
        const peerId = sanitizeText(msg.peerId, 80);
        if (!peerId || !/^[a-zA-Z0-9_-]{6,80}$/.test(peerId)) return;
        member.peerId = peerId;
        const peersList = Array.from(room.participants.values())
          .filter((p) => p.playerId !== member.playerId && Boolean(p.peerId))
          .map((p) => ({ playerId: p.playerId, peerId: p.peerId! }));
        sendJson(socket, { type: 'peer_directory', peers: peersList });
        const notice = {
          type: 'peer_announce',
          playerId: member.playerId,
          peerId,
        };
        for (const p of room.participants.values()) {
          if (p.playerId !== member.playerId) {
            sendJson(p.socket, notice);
          }
        }
        return;
      }

      if (type === 'player_transform') {
        if (room.status !== 'in_match') return;
        const x = Number(msg.x);
        const y = Number(msg.y);
        const z = Number(msg.z);
        const yaw = Number(msg.yaw);
        const hp = Number(msg.hp);
        const alive = Boolean(msg.alive);
        if (![x, y, z, yaw, hp].every(Number.isFinite)) return;
        const clampOpt = (val: unknown, min: number, max: number): number | undefined => {
          if (val === undefined || val === null) return undefined;
          const n = Number(val);
          if (!Number.isFinite(n)) return undefined;
          return Math.max(min, Math.min(max, n));
        };
        const relayPayload: Record<string, unknown> = {
          type: 'player_transform',
          playerId: member.playerId,
          x: Math.max(-400, Math.min(400, x)),
          y: Math.max(-40, Math.min(120, y)),
          z: Math.max(-400, Math.min(400, z)),
          yaw: Math.max(-Math.PI * 16, Math.min(Math.PI * 16, yaw)),
          hp: Math.max(0, Math.min(300, hp)),
          alive,
        };
        const vx = clampOpt(msg.vx, -40, 40);
        const vy = clampOpt(msg.vy, -60, 40);
        const vz = clampOpt(msg.vz, -40, 40);
        const visualYaw = clampOpt(msg.visualYaw, -Math.PI * 8, Math.PI * 8);
        const pitch = clampOpt(msg.pitch, -1.5, 1.5);
        const weaponIndex = clampOpt(msg.weaponIndex, 0, 32);
        const ts = clampOpt(msg.ts, 0, Number.MAX_SAFE_INTEGER);
        if (vx !== undefined) relayPayload.vx = vx;
        if (vy !== undefined) relayPayload.vy = vy;
        if (vz !== undefined) relayPayload.vz = vz;
        if (visualYaw !== undefined) relayPayload.visualYaw = visualYaw;
        if (pitch !== undefined) relayPayload.pitch = pitch;
        if (typeof msg.grounded === 'boolean') relayPayload.grounded = msg.grounded;
        if (typeof msg.crouching === 'boolean') relayPayload.crouching = msg.crouching;
        if (typeof msg.prone === 'boolean') relayPayload.prone = msg.prone;
        if (weaponIndex !== undefined) relayPayload.weaponIndex = Math.round(weaponIndex);
        if (typeof msg.unarmed === 'boolean') relayPayload.unarmed = msg.unarmed;
        if (typeof msg.isAiming === 'boolean') relayPayload.isAiming = msg.isAiming;
        if (typeof msg.isFiring === 'boolean') relayPayload.isFiring = msg.isFiring;
        if (typeof msg.healActive === 'boolean') relayPayload.healActive = msg.healActive;
        if (
          msg.moveState === 'idle' ||
          msg.moveState === 'walk' ||
          msg.moveState === 'run' ||
          msg.moveState === 'sprint' ||
          msg.moveState === 'jump' ||
          msg.moveState === 'crouch' ||
          msg.moveState === 'prone'
        ) {
          relayPayload.moveState = msg.moveState;
        }
        if (
          msg.reviveState === 'alive' ||
          msg.reviveState === 'downed' ||
          msg.reviveState === 'reviving' ||
          msg.reviveState === 'dead'
        ) {
          relayPayload.reviveState = msg.reviveState;
        }
        const reviveProgress01 = clampOpt(msg.reviveProgress01, 0, 1);
        if (reviveProgress01 !== undefined) relayPayload.reviveProgress01 = reviveProgress01;
        if (typeof msg.emoteId === 'string' && msg.emoteId.length <= 32) {
          relayPayload.emoteId = msg.emoteId;
        } else if (msg.emoteId === null) {
          relayPayload.emoteId = null;
        }
        if (ts !== undefined) relayPayload.ts = ts;

        for (const p of room.participants.values()) {
          if (p.playerId !== member.playerId) {
            sendJson(p.socket, relayPayload);
          }
        }
        return;
      }

      if (type === 'match_event') {
        if (room.status !== 'in_match') return;
        const event = msg.event;
        if (!event || typeof event !== 'object' || Array.isArray(event)) return;
        const raw = event as Record<string, unknown>;
        const kind = typeof raw.kind === 'string' ? raw.kind : '';
        if (
          kind !== 'weapon_fire' &&
          kind !== 'damage' &&
          kind !== 'gloo_place' &&
          kind !== 'gloo_break' &&
          kind !== 'loot_open' &&
          kind !== 'round_end' &&
          kind !== 'emote' &&
          kind !== 'death' &&
          kind !== 'weapon_switch' &&
          kind !== 'door_toggle' &&
          kind !== 'revive_start' &&
          kind !== 'revive_complete' &&
          kind !== 'team_ping' &&
          kind !== 'explosion'
        ) {
          return;
        }
        if (kind === 'team_ping' && typeof raw.msg === 'string') {
          raw.msg = raw.msg.slice(0, 48);
        }
        if (kind === 'damage') {
          const dmg = Number(raw.amount ?? raw.damage ?? 0);
          if (!Number.isFinite(dmg) || dmg < 0 || dmg > 250) return;
          raw.amount = Math.round(dmg);
        }
        const nowEv = Date.now();
        const sockAny = socket as unknown as { __rgLastEvMs?: number; __rgEvCount?: number };
        if (!sockAny.__rgLastEvMs || nowEv - sockAny.__rgLastEvMs > 1000) {
          sockAny.__rgLastEvMs = nowEv;
          sockAny.__rgEvCount = 0;
        }
        sockAny.__rgEvCount = (sockAny.__rgEvCount ?? 0) + 1;
        if (sockAny.__rgEvCount > 60) return;
        const relayPayload = {
          type: 'match_event',
          senderId: member.playerId,
          event: raw,
        };
        for (const p of room.participants.values()) {
          if (p.playerId !== member.playerId) {
            sendJson(p.socket, relayPayload);
          }
        }
        return;
      }

      if (type === 'return_to_lobby' || type === 'match_end') {
        if (member.isHost && verifyHostToken(room, msg.hostToken)) {
          room.status = 'lobby';
          broadcastRoomState(room);
        }
      }
    });

    socket.on('close', () => {
      if (!activeRoomId || !activePlayerId) return;
      const room = rooms.get(activeRoomId);
      if (!room) return;
      const member = room.participants.get(activePlayerId);
      if (!member) return;
      if (member.socket !== socket) return;

      room.participants.delete(activePlayerId);
      if (room.participants.size === 0) {
        rooms.delete(room.id);
      } else {
        broadcastRoomState(room);
      }
    });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: process.env.DISABLE_HMR !== 'true' },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    const ips = getLanIpv4Addresses();
    console.log(`[ROOM GAMES] Server running on http://0.0.0.0:${PORT} (LAN IPs: ${ips.join(', ')})`);
    console.log(`[ROOM GAMES] WebSocket endpoint ready on ws://<host>:${PORT}${WS_PATH}`);
  });

  const cleanup = () => {
    if (udpTimer) clearInterval(udpTimer);
    if (udpSocket) {
      try {
        udpSocket.close();
      } catch {
        // Ignore close error
      }
    }
    wss.close();
    server.close();
  };
  process.on('SIGTERM', cleanup);
  process.on('SIGINT', cleanup);
}

void startServer();
