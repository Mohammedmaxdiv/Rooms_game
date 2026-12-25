package com.roomgames.app;

import android.content.Context;
import android.net.wifi.WifiManager;
import android.util.Base64;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.EOFException;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Enumeration;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.JSONArray;
import org.json.JSONObject;

@CapacitorPlugin(name = "LanHost")
public class LanHostPlugin extends Plugin {
    private static final int HOST_PORT = 8787;
    private static final int UDP_PORT = 45454;
    private static final String WS_PATH = "/ws/rooms";

    private final Map<String, RoomData> localRooms = new ConcurrentHashMap<>();
    private final Map<String, PeerBeacon> discoveredPeers = new ConcurrentHashMap<>();
    private final ExecutorService clientPool = Executors.newCachedThreadPool();
    private final ScheduledExecutorService beaconScheduler = Executors.newSingleThreadScheduledExecutor();
    private final AtomicBoolean discoveryInFlight = new AtomicBoolean(false);
    private volatile List<JSONObject> lastDiscoveredSnapshot = Collections.emptyList();

    private ServerSocket httpServer;
    private DatagramSocket udpSocket;
    private WifiManager.MulticastLock multicastLock;
    private volatile boolean serverRunning = false;
    private volatile boolean udpRunning = false;

    private static class PeerBeacon {
        JSONObject room;
        long expiresAt;
    }

    private static class Participant {
        String playerId;
        String playerName;
        String characterId;
        String team;
        int slotIndex;
        boolean isHost;
        boolean isReady;
        long joinedAt;
        WsClient client;
    }

    private static class RoomData {
        String id;
        String code;
        String name;
        String hostPlayerId;
        String hostName;
        String hostToken;
        String mapId;
        String mode;
        int maxPlayers;
        boolean hasPassword;
        String password;
        boolean fillBots;
        String botDifficulty;
        boolean allowSpectators;
        int roundsToWin;
        String status;
        String hostIp;
        int port;
        long createdAt;
        final Map<String, Participant> participants = new ConcurrentHashMap<>();
    }

    private static class WsClient {
        final Socket socket;
        final OutputStream out;
        String roomId;
        String playerId;

        WsClient(Socket socket, OutputStream out) {
            this.socket = socket;
            this.out = out;
        }

        synchronized void sendJson(JSONObject obj) {
            if (socket.isClosed()) return;
            try {
                byte[] payload = obj.toString().getBytes(StandardCharsets.UTF_8);
                int len = payload.length;
                ByteArrayOutputStream frame = new ByteArrayOutputStream(len + 10);
                frame.write(0x81);
                if (len <= 125) {
                    frame.write(len);
                } else if (len <= 65535) {
                    frame.write(126);
                    frame.write((len >> 8) & 0xFF);
                    frame.write(len & 0xFF);
                } else {
                    frame.write(127);
                    for (int i = 7; i >= 0; i--) {
                        frame.write((int) ((len >> (8 * i)) & 0xFF));
                    }
                }
                frame.write(payload);
                out.write(frame.toByteArray());
                out.flush();
            } catch (IOException ignored) {
                closeQuietly();
            }
        }

        void closeQuietly() {
            try {
                socket.close();
            } catch (IOException ignored) {
            }
        }
    }

    @Override
    public void load() {
        clientPool.execute(this::startUdpDiscovery);
    }

    @Override
    protected void handleOnDestroy() {
        super.handleOnDestroy();
        stopServers();
    }

    private synchronized void ensureServersStarted() {
        startUdpDiscovery();
        if (serverRunning) return;
        try {
            httpServer = new ServerSocket();
            httpServer.setReuseAddress(true);
            httpServer.bind(new InetSocketAddress("0.0.0.0", HOST_PORT));
            serverRunning = true;
            clientPool.execute(() -> {
                while (serverRunning && httpServer != null && !httpServer.isClosed()) {
                    try {
                        Socket sock = httpServer.accept();
                        sock.setTcpNoDelay(true);
                        clientPool.execute(() -> handleTcpClient(sock));
                    } catch (IOException e) {
                        if (!serverRunning) break;
                    }
                }
            });
        } catch (IOException ignored) {
            serverRunning = false;
        }
    }

    private synchronized void startUdpDiscovery() {
        if (udpRunning) return;
        try {
            WifiManager wifi = (WifiManager) getContext().getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            if (wifi != null && multicastLock == null) {
                multicastLock = wifi.createMulticastLock("RoomGamesLanLock");
                multicastLock.setReferenceCounted(false);
                multicastLock.acquire();
            }
        } catch (Exception ignored) {
        }

        try {
            udpSocket = new DatagramSocket(null);
            udpSocket.setReuseAddress(true);
            udpSocket.setBroadcast(true);
            udpSocket.bind(new InetSocketAddress("0.0.0.0", UDP_PORT));
            udpRunning = true;

            clientPool.execute(() -> {
                byte[] buf = new byte[4096];
                while (udpRunning && udpSocket != null && !udpSocket.isClosed()) {
                    try {
                        DatagramPacket pkt = new DatagramPacket(buf, buf.length);
                        udpSocket.receive(pkt);
                        String raw = new String(pkt.getData(), 0, pkt.getLength(), StandardCharsets.UTF_8);
                        JSONObject json = new JSONObject(raw);
                        if (!"ROOM_GAMES_LAN_V1".equals(json.optString("protocol"))) continue;
                        JSONObject room = json.optJSONObject("room");
                        if (room == null) continue;
                        String id = room.optString("id", "");
                        if (id.isEmpty() || localRooms.containsKey(id)) continue;
                        String hostIp = room.optString("hostIp", "");
                        if (hostIp.isEmpty() || "127.0.0.1".equals(hostIp)) {
                            room.put("hostIp", pkt.getAddress().getHostAddress());
                        }
                        room.put("isLanPeer", true);
                        PeerBeacon beacon = new PeerBeacon();
                        beacon.room = room;
                        beacon.expiresAt = System.currentTimeMillis() + 7000L;
                        discoveredPeers.put(id, beacon);
                    } catch (Exception ignored) {
                    }
                }
            });

            beaconScheduler.scheduleAtFixedRate(() -> {
                long now = System.currentTimeMillis();
                for (Map.Entry<String, PeerBeacon> e : discoveredPeers.entrySet()) {
                    if (e.getValue().expiresAt < now || localRooms.containsKey(e.getKey())) {
                        discoveredPeers.remove(e.getKey());
                    }
                }
                if (!udpRunning || udpSocket == null || localRooms.isEmpty()) return;
                List<String> broadcasts = getBroadcastAddresses();
                for (RoomData room : localRooms.values()) {
                    try {
                        JSONObject payload = new JSONObject();
                        payload.put("protocol", "ROOM_GAMES_LAN_V1");
                        payload.put("room", serializeRoomSummary(room));
                        byte[] bytes = payload.toString().getBytes(StandardCharsets.UTF_8);
                        for (String bIp : broadcasts) {
                            try {
                                InetAddress addr = InetAddress.getByName(bIp);
                                udpSocket.send(new DatagramPacket(bytes, bytes.length, addr, UDP_PORT));
                            } catch (Exception ignored) {
                            }
                        }
                    } catch (Exception ignored) {
                    }
                }
            }, 500, 1600, TimeUnit.MILLISECONDS);
        } catch (Exception ignored) {
            udpRunning = false;
        }
    }

    private void stopServers() {
        serverRunning = false;
        udpRunning = false;
        try {
            if (httpServer != null) httpServer.close();
        } catch (IOException ignored) {
        }
        try {
            if (udpSocket != null) udpSocket.close();
        } catch (Exception ignored) {
        }
        try {
            if (multicastLock != null && multicastLock.isHeld()) multicastLock.release();
        } catch (Exception ignored) {
        }
        beaconScheduler.shutdownNow();
        clientPool.shutdownNow();
    }

    @PluginMethod
    public void getNetworkInfo(PluginCall call) {
        ensureServersStarted();
        List<String> ips = getLanIps();
        JSObject ret = new JSObject();
        ret.put("port", HOST_PORT);
        JSArray arr = new JSArray();
        for (String ip : ips) arr.put(ip);
        ret.put("lanIps", arr);
        ret.put("primaryIp", ips.isEmpty() ? "127.0.0.1" : ips.get(0));
        ret.put("udpDiscoveryActive", udpRunning);
        ret.put("udpPort", UDP_PORT);
        ret.put("udpMessage", udpRunning ? "Android LAN UDP + WebSocket Active" : "Android TCP Host Active");
        ret.put("activeRoomCount", localRooms.size() + discoveredPeers.size());
        ret.put("serverTime", System.currentTimeMillis());
        call.resolve(ret);
    }

    @PluginMethod
    public void createRoom(PluginCall call) {
        ensureServersStarted();
        String name = call.getString("name", "Room").trim();
        String hostPlayerId = call.getString("hostPlayerId", "");
        String hostName = call.getString("hostName", "Host").trim();
        String mapId = call.getString("mapId", "white_room");
        String mode = call.getString("mode", "2v2");
        String password = call.getString("password", "").trim();
        int roundsToWin = Math.max(1, Math.min(999, call.getInt("roundsToWin", 3)));
        boolean fillBots = call.getBoolean("fillBots", true);
        String botDifficulty = call.getString("botDifficulty", "medium");
        boolean allowSpectators = call.getBoolean("allowSpectators", true);

        if (hostPlayerId.isEmpty() || name.isEmpty()) {
            call.reject("Invalid room data");
            return;
        }

        // Clean any old room by the same host
        for (RoomData old : localRooms.values()) {
            if (hostPlayerId.equals(old.hostPlayerId)) {
                closeRoomInternal(old.id, "host_recreated");
            }
        }

        int maxPlayers = "1v1".equals(mode) ? 2 : "3v3".equals(mode) ? 6 : "4v4".equals(mode) ? 8 : 4;
        List<String> ips = getLanIps();
        String primaryIp = ips.isEmpty() ? "127.0.0.1" : ips.get(0);

        RoomData room = new RoomData();
        room.id = UUID.randomUUID().toString();
        room.code = generateCode();
        room.name = name;
        room.hostPlayerId = hostPlayerId;
        room.hostName = hostName;
        room.hostToken = UUID.randomUUID().toString().replace("-", "");
        room.mapId = mapId;
        room.mode = mode;
        room.maxPlayers = maxPlayers;
        room.hasPassword = !password.isEmpty();
        room.password = password;
        room.fillBots = fillBots;
        room.botDifficulty = botDifficulty;
        room.allowSpectators = allowSpectators;
        room.roundsToWin = roundsToWin;
        room.status = "lobby";
        room.hostIp = primaryIp;
        room.port = HOST_PORT;
        room.createdAt = System.currentTimeMillis();
        localRooms.put(room.id, room);

        try {
            JSObject res = new JSObject();
            res.put("room", JSObject.fromJSONObject(serializeRoomSummary(room)));
            res.put("hostToken", room.hostToken);
            call.resolve(res);
        } catch (Exception e) {
            call.reject("Failed to serialize room", e);
        }
    }

    @PluginMethod
    public void closeRoom(PluginCall call) {
        String roomId = call.getString("roomId", "");
        String hostToken = call.getString("hostToken", "");
        RoomData r = localRooms.get(roomId);
        if (r != null && r.hostToken.equals(hostToken)) {
            closeRoomInternal(roomId, "host_closed");
        }
        call.resolve();
    }

    @PluginMethod
    public void discoverRooms(PluginCall call) {
        if (!discoveryInFlight.compareAndSet(false, true)) {
            try {
                JSObject cachedOut = new JSObject();
                JSArray cachedArr = new JSArray();
                for (JSONObject item : lastDiscoveredSnapshot) {
                    cachedArr.put(JSObject.fromJSONObject(item));
                }
                cachedOut.put("rooms", cachedArr);
                call.resolve(cachedOut);
            } catch (Throwable ignored) {
                JSObject fallback = new JSObject();
                fallback.put("rooms", new JSArray());
                call.resolve(fallback);
            }
            return;
        }

        clientPool.execute(() -> {
            ExecutorService probePool = null;
            try {
                ensureServersStarted();
                List<JSONObject> merged = new CopyOnWriteArrayList<>();
                java.util.Set<String> seen = Collections.newSetFromMap(new ConcurrentHashMap<>());

                for (RoomData r : localRooms.values()) {
                    try {
                        JSONObject s = serializeRoomSummary(r);
                        if (seen.add(r.id)) {
                            merged.add(s);
                        }
                    } catch (Throwable ignored) {
                    }
                }

                long now = System.currentTimeMillis();
                for (PeerBeacon b : discoveredPeers.values()) {
                    if (b.expiresAt >= now && b.room != null) {
                        String id = b.room.optString("id", "");
                        if (!id.isEmpty() && seen.add(id)) {
                            merged.add(b.room);
                        }
                    }
                }

                // Quick bounded subnet /24 probe on up to 2 active private LAN/Hotspot subnets
                List<String> myIps = getLanIps();
                List<String> prefixes = new ArrayList<>();
                for (String ip : myIps) {
                    int lastDot = ip.lastIndexOf('.');
                    if (lastDot > 0) {
                        String pref = ip.substring(0, lastDot + 1);
                        if (!prefixes.contains(pref)) {
                            prefixes.add(pref);
                            if (prefixes.size() >= 2) break;
                        }
                    }
                }

                if (!prefixes.isEmpty()) {
                    probePool = Executors.newFixedThreadPool(32);
                    for (String prefix : prefixes) {
                        for (int host = 1; host <= 254; host++) {
                            final String candidate = prefix + host;
                            if (myIps.contains(candidate)) continue;
                            probePool.execute(() -> {
                                probeHostPort(candidate, HOST_PORT, merged, seen);
                                probeHostPort(candidate, 3000, merged, seen);
                            });
                        }
                    }
                    probePool.shutdown();
                    try {
                        probePool.awaitTermination(950, TimeUnit.MILLISECONDS);
                    } catch (InterruptedException ignored) {
                        Thread.currentThread().interrupt();
                    }
                    probePool.shutdownNow();
                }

                List<JSONObject> snapshot = new ArrayList<>(merged);
                lastDiscoveredSnapshot = snapshot;

                JSObject out = new JSObject();
                JSArray arr = new JSArray();
                for (JSONObject item : snapshot) {
                    arr.put(JSObject.fromJSONObject(item));
                }
                out.put("rooms", arr);
                call.resolve(out);
            } catch (Throwable t) {
                try {
                    JSObject safeOut = new JSObject();
                    safeOut.put("rooms", new JSArray());
                    call.resolve(safeOut);
                } catch (Throwable ignored) {
                    call.reject("Discovery failed");
                }
            } finally {
                if (probePool != null && !probePool.isShutdown()) {
                    probePool.shutdownNow();
                }
                discoveryInFlight.set(false);
            }
        });
    }

    private void probeHostPort(String ip, int port, List<JSONObject> merged, java.util.Set<String> seen) {
        try (Socket s = new Socket()) {
            s.connect(new InetSocketAddress(ip, port), 110);
            s.setSoTimeout(260);
            OutputStream out = s.getOutputStream();
            String req = "GET /api/rooms HTTP/1.1\r\nHost: " + ip + ":" + port + "\r\nConnection: close\r\n\r\n";
            out.write(req.getBytes(StandardCharsets.US_ASCII));
            out.flush();
            String raw = readAllText(s.getInputStream());
            int idx = raw.indexOf("\r\n\r\n");
            if (idx < 0) return;
            String body = raw.substring(idx + 4).trim();
            JSONObject obj = new JSONObject(body);
            JSONArray roomsArr = obj.optJSONArray("rooms");
            if (roomsArr == null) return;
            for (int i = 0; i < roomsArr.length(); i++) {
                JSONObject r = roomsArr.getJSONObject(i);
                String id = r.optString("id", "");
                if (id.isEmpty()) continue;
                r.put("hostIp", ip);
                r.put("port", port);
                r.put("isLanPeer", true);
                if (seen.add(id)) {
                    merged.add(r);
                }
            }
        } catch (Throwable ignored) {
        }
    }

    private void handleTcpClient(Socket socket) {
        WsClient wsClient = null;
        try {
            BufferedInputStream in = new BufferedInputStream(socket.getInputStream());
            OutputStream out = socket.getOutputStream();

            StringBuilder headerBuf = new StringBuilder();
            while (headerBuf.length() < 16384) {
                int b = in.read();
                if (b == -1) {
                    socket.close();
                    return;
                }
                headerBuf.append((char) b);
                int len = headerBuf.length();
                if (len >= 4
                        && headerBuf.charAt(len - 4) == '\r'
                        && headerBuf.charAt(len - 3) == '\n'
                        && headerBuf.charAt(len - 2) == '\r'
                        && headerBuf.charAt(len - 1) == '\n') {
                    break;
                }
            }

            String headerStr = headerBuf.toString();
            String[] lines = headerStr.split("\r\n");
            if (lines.length == 0) {
                socket.close();
                return;
            }
            String[] reqLine = lines[0].split(" ");
            if (reqLine.length < 2) {
                socket.close();
                return;
            }
            String method = reqLine[0].toUpperCase();
            String reqPath = reqLine[1].split("\\?")[0];

            String wsKey = null;
            int contentLength = 0;
            for (int i = 1; i < lines.length; i++) {
                int colon = lines[i].indexOf(':');
                if (colon <= 0) continue;
                String k = lines[i].substring(0, colon).trim().toLowerCase();
                String v = lines[i].substring(colon + 1).trim();
                if ("sec-websocket-key".equals(k)) wsKey = v;
                else if ("content-length".equals(k)) {
                    try {
                        contentLength = Integer.parseInt(v);
                    } catch (NumberFormatException ignored) {
                    }
                }
            }

            if (wsKey != null && WS_PATH.equals(reqPath)) {
                String accept = Base64.encodeToString(
                        MessageDigest.getInstance("SHA-1")
                                .digest((wsKey + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").getBytes(StandardCharsets.UTF_8)),
                        Base64.NO_WRAP);
                String handshake = "HTTP/1.1 101 Switching Protocols\r\n"
                        + "Upgrade: websocket\r\n"
                        + "Connection: Upgrade\r\n"
                        + "Sec-WebSocket-Accept: " + accept + "\r\n\r\n";
                out.write(handshake.getBytes(StandardCharsets.US_ASCII));
                out.flush();

                wsClient = new WsClient(socket, out);
                runWebSocketLoop(wsClient, in);
                return;
            }

            byte[] bodyBytes = new byte[Math.max(0, Math.min(65536, contentLength))];
            int readTotal = 0;
            while (readTotal < bodyBytes.length) {
                int r = in.read(bodyBytes, readTotal, bodyBytes.length - readTotal);
                if (r == -1) break;
                readTotal += r;
            }
            String bodyStr = new String(bodyBytes, 0, readTotal, StandardCharsets.UTF_8);

            if ("OPTIONS".equals(method)) {
                sendHttpJson(out, 204, "{}");
                socket.close();
                return;
            }

            if ("GET".equals(method) && "/api/rooms".equals(reqPath)) {
                JSONObject res = new JSONObject();
                JSONArray arr = new JSONArray();
                for (RoomData r : localRooms.values()) {
                    arr.put(serializeRoomSummary(r));
                }
                res.put("rooms", arr);
                res.put("serverTime", System.currentTimeMillis());
                sendHttpJson(out, 200, res.toString());
            } else if ("GET".equals(method) && "/api/network-info".equals(reqPath)) {
                List<String> ips = getLanIps();
                JSONObject res = new JSONObject();
                res.put("port", HOST_PORT);
                res.put("lanIps", new JSONArray(ips));
                res.put("primaryIp", ips.isEmpty() ? "127.0.0.1" : ips.get(0));
                res.put("udpDiscoveryActive", udpRunning);
                res.put("udpPort", UDP_PORT);
                res.put("udpMessage", "Android Host Active");
                res.put("activeRoomCount", localRooms.size());
                res.put("serverTime", System.currentTimeMillis());
                sendHttpJson(out, 200, res.toString());
            } else if ("POST".equals(method) && reqPath.startsWith("/api/rooms/") && reqPath.endsWith("/verify-password")) {
                String roomId = reqPath.substring("/api/rooms/".length(), reqPath.length() - "/verify-password".length());
                RoomData r = localRooms.get(roomId);
                if (r == null) {
                    sendHttpJson(out, 404, "{\"error\":\"الغرفة غير موجودة.\"}");
                } else {
                    JSONObject reqJson = new JSONObject(bodyStr.isEmpty() ? "{}" : bodyStr);
                    String candidate = reqJson.optString("password", "").trim();
                    if (!r.hasPassword || r.password.equals(candidate)) {
                        sendHttpJson(out, 200, "{\"ok\":true}");
                    } else {
                        sendHttpJson(out, 403, "{\"error\":\"كلمة المرور غير صحيحة.\"}");
                    }
                }
            } else {
                sendHttpJson(out, 404, "{\"error\":\"Not found\"}");
            }
            socket.close();
        } catch (Exception ignored) {
            if (wsClient != null) handleWsDisconnect(wsClient);
            try {
                socket.close();
            } catch (IOException ignored2) {
            }
        }
    }

    private void runWebSocketLoop(WsClient client, InputStream in) throws IOException {
        try {
            while (true) {
                int b1 = in.read();
                if (b1 == -1) break;
                int opcode = b1 & 0x0F;
                if (opcode == 0x8) break; // Close

                int b2 = in.read();
                if (b2 == -1) break;
                boolean masked = (b2 & 0x80) != 0;
                long len = b2 & 0x7F;
                if (len == 126) {
                    len = ((in.read() & 0xFF) << 8) | (in.read() & 0xFF);
                } else if (len == 127) {
                    len = 0;
                    for (int i = 0; i < 8; i++) len = (len << 8) | (in.read() & 0xFF);
                }
                byte[] mask = new byte[4];
                if (masked) readFully(in, mask);
                byte[] data = new byte[(int) Math.min(len, 131072)];
                readFully(in, data);
                if (masked) {
                    for (int i = 0; i < data.length; i++) data[i] = (byte) (data[i] ^ mask[i % 4]);
                }

                if (opcode == 0x9) {
                    // Ping -> Pong
                    continue;
                }
                if (opcode == 0x1 || opcode == 0x0) {
                    handleWsTextMessage(client, new String(data, StandardCharsets.UTF_8));
                }
            }
        } finally {
            handleWsDisconnect(client);
            client.closeQuietly();
        }
    }

    private void handleWsTextMessage(WsClient client, String raw) {
        try {
            JSONObject msg = new JSONObject(raw);
            String type = msg.optString("type", "");
            if ("ping".equals(type)) {
                JSONObject pong = new JSONObject();
                pong.put("type", "pong");
                pong.put("ts", System.currentTimeMillis());
                client.sendJson(pong);
                return;
            }
            if ("join_room".equals(type)) {
                String roomId = msg.optString("roomId", "");
                String playerId = msg.optString("playerId", "");
                String playerName = msg.optString("playerName", "Player");
                String characterId = msg.optString("characterId", "swat_guy");
                String role = "spectator".equals(msg.optString("role")) ? "spectator" : "player";
                String password = msg.optString("password", "").trim();
                String hostToken = msg.optString("hostToken", "");

                RoomData room = localRooms.get(roomId);
                if (room == null) {
                    client.sendJson(new JSONObject().put("type", "room_error").put("error", "الغرفة غير موجودة أو تم إغلاقها."));
                    return;
                }
                boolean isHostVerified = playerId.equals(room.hostPlayerId) && room.hostToken.equals(hostToken);
                if (!isHostVerified && room.hasPassword && !room.password.equals(password)) {
                    client.sendJson(new JSONObject().put("type", "room_error").put("error", "كلمة مرور الغرفة غير صحيحة."));
                    return;
                }

                Participant existing = room.participants.get(playerId);
                if (existing != null) {
                    existing.client = client;
                    existing.playerName = playerName;
                    existing.characterId = characterId;
                } else {
                    if ("in_match".equals(room.status) && !"spectator".equals(role)) {
                        client.sendJson(new JSONObject().put("type", "room_error").put("error", "المباراة جارية حالياً."));
                        return;
                    }
                    int alpha = 0, bravo = 0;
                    for (Participant p : room.participants.values()) {
                        if ("alpha".equals(p.team)) alpha++;
                        else if ("bravo".equals(p.team)) bravo++;
                    }
                    if (!"spectator".equals(role) && (alpha + bravo) >= room.maxPlayers) {
                        client.sendJson(new JSONObject().put("type", "room_error").put("error", "الغرفة ممتلئة بالكامل."));
                        return;
                    }
                    Participant p = new Participant();
                    p.playerId = playerId;
                    p.playerName = playerName;
                    p.characterId = characterId;
                    p.team = "spectator".equals(role) ? "spectator" : (alpha <= bravo ? "alpha" : "bravo");
                    p.slotIndex = "alpha".equals(p.team) ? alpha : bravo;
                    p.isHost = isHostVerified;
                    p.isReady = isHostVerified;
                    p.joinedAt = System.currentTimeMillis();
                    p.client = client;
                    room.participants.put(playerId, p);
                }
                client.roomId = roomId;
                client.playerId = playerId;
                broadcastRoomState(room);
                return;
            }

            if (client.roomId == null || client.playerId == null) return;
            RoomData room = localRooms.get(client.roomId);
            if (room == null) return;
            Participant member = room.participants.get(client.playerId);
            if (member == null) return;

            if ("toggle_ready".equals(type)) {
                if (!"spectator".equals(member.team)) {
                    member.isReady = !member.isReady;
                    broadcastRoomState(room);
                }
            } else if ("switch_team".equals(type)) {
                String targetTeam = msg.optString("team", "");
                if ("alpha".equals(targetTeam) || "bravo".equals(targetTeam) || "spectator".equals(targetTeam)) {
                    if (!targetTeam.equals(member.team)) {
                        if ("spectator".equals(targetTeam)) {
                            member.team = "spectator";
                            member.slotIndex = 0;
                            member.isReady = false;
                        } else {
                            java.util.Set<Integer> used = new java.util.HashSet<>();
                            for (Participant other : room.participants.values()) {
                                if (!other.playerId.equals(member.playerId) && targetTeam.equals(other.team)) {
                                    used.add(other.slotIndex);
                                }
                            }
                            int nextSlot = 0;
                            while (used.contains(nextSlot)) nextSlot++;
                            member.team = targetTeam;
                            member.slotIndex = nextSlot;
                        }
                    }
                    broadcastRoomState(room);
                }
            } else if ("leave_room".equals(type)) {
                room.participants.remove(client.playerId);
                if (member.isHost) {
                    closeRoomInternal(room.id, "host_left");
                } else {
                    broadcastRoomState(room);
                }
                client.roomId = null;
            } else if ("close_room".equals(type) && member.isHost && room.hostToken.equals(msg.optString("hostToken"))) {
                closeRoomInternal(room.id, "host_closed");
                client.roomId = null;
            } else if ("kick_player".equals(type) && member.isHost && room.hostToken.equals(msg.optString("hostToken"))) {
                String targetId = msg.optString("targetPlayerId", "");
                Participant kicked = room.participants.remove(targetId);
                if (kicked != null && kicked.client != null) {
                    kicked.client.sendJson(new JSONObject().put("type", "player_kicked").put("roomId", room.id));
                }
                broadcastRoomState(room);
            } else if ("start_match".equals(type) && member.isHost && room.hostToken.equals(msg.optString("hostToken"))) {
                room.status = "in_match";
                broadcastRoomState(room);
            } else if (("return_to_lobby".equals(type) || "match_end".equals(type)) && member.isHost && room.hostToken.equals(msg.optString("hostToken"))) {
                room.status = "lobby";
                broadcastRoomState(room);
            } else if ("player_transform".equals(type) || "match_event".equals(type)) {
                if ("player_transform".equals(type)) msg.put("playerId", member.playerId);
                else msg.put("senderId", member.playerId);
                for (Participant p : room.participants.values()) {
                    if (!p.playerId.equals(member.playerId) && p.client != null) {
                        p.client.sendJson(msg);
                    }
                }
            }
        } catch (Exception ignored) {
        }
    }

    private void handleWsDisconnect(WsClient client) {
        if (client.roomId == null || client.playerId == null) return;
        RoomData room = localRooms.get(client.roomId);
        if (room == null) return;
        Participant member = room.participants.get(client.playerId);
        if (member != null && member.client == client) {
            room.participants.remove(client.playerId);
            if (room.participants.isEmpty()) {
                localRooms.remove(room.id);
            } else {
                broadcastRoomState(room);
            }
        }
    }

    private void closeRoomInternal(String roomId, String reason) {
        RoomData room = localRooms.remove(roomId);
        if (room == null) return;
        try {
            JSONObject notice = new JSONObject().put("type", "room_closed").put("roomId", roomId).put("reason", reason);
            for (Participant p : room.participants.values()) {
                if (p.client != null) p.client.sendJson(notice);
            }
        } catch (Exception ignored) {
        }
    }

    private void broadcastRoomState(RoomData room) {
        try {
            JSONObject full = serializeRoomSummary(room);
            JSONArray parts = new JSONArray();
            for (Participant p : room.participants.values()) {
                JSONObject item = new JSONObject();
                item.put("playerId", p.playerId);
                item.put("playerName", p.playerName);
                item.put("characterId", p.characterId);
                item.put("team", p.team);
                item.put("slotIndex", p.slotIndex);
                item.put("isHost", p.isHost);
                item.put("isReady", p.isReady);
                item.put("joinedAt", p.joinedAt);
                parts.put(item);
            }
            full.put("participants", parts);
            JSONObject payload = new JSONObject().put("type", "room_state").put("room", full);
            for (Participant p : room.participants.values()) {
                if (p.client != null) p.client.sendJson(payload);
            }
        } catch (Exception ignored) {
        }
    }

    private JSONObject serializeRoomSummary(RoomData r) throws Exception {
        int players = 0, spectators = 0;
        for (Participant p : r.participants.values()) {
            if ("spectator".equals(p.team)) spectators++;
            else players++;
        }
        JSONObject obj = new JSONObject();
        obj.put("id", r.id);
        obj.put("code", r.code);
        obj.put("name", r.name);
        obj.put("hostPlayerId", r.hostPlayerId);
        obj.put("hostName", r.hostName);
        obj.put("mapId", r.mapId);
        obj.put("mode", r.mode);
        obj.put("maxPlayers", r.maxPlayers);
        obj.put("playerCount", players);
        obj.put("spectatorCount", spectators);
        obj.put("availableSlots", Math.max(0, r.maxPlayers - players));
        obj.put("hasPassword", r.hasPassword);
        obj.put("fillBots", r.fillBots);
        obj.put("botDifficulty", r.botDifficulty);
        obj.put("allowSpectators", r.allowSpectators);
        obj.put("roundsToWin", r.roundsToWin);
        obj.put("status", r.status);
        obj.put("hostIp", r.hostIp);
        obj.put("port", r.port);
        obj.put("wsPath", WS_PATH);
        obj.put("createdAt", r.createdAt);
        return obj;
    }

    private static void sendHttpJson(OutputStream out, int status, String json) throws IOException {
        byte[] body = json.getBytes(StandardCharsets.UTF_8);
        String msg = status == 200 ? "OK" : status == 204 ? "No Content" : status == 403 ? "Forbidden" : "Not Found";
        String hdr = "HTTP/1.1 " + status + " " + msg + "\r\n"
                + "Content-Type: application/json; charset=utf-8\r\n"
                + "Access-Control-Allow-Origin: *\r\n"
                + "Access-Control-Allow-Methods: GET,POST,OPTIONS\r\n"
                + "Access-Control-Allow-Headers: Content-Type,Authorization\r\n"
                + "Content-Length: " + body.length + "\r\n"
                + "Connection: close\r\n\r\n";
        out.write(hdr.getBytes(StandardCharsets.US_ASCII));
        out.write(body);
        out.flush();
    }

    private static void readFully(InputStream in, byte[] dst) throws IOException {
        int off = 0;
        while (off < dst.length) {
            int n = in.read(dst, off, dst.length - off);
            if (n < 0) throw new EOFException();
            off += n;
        }
    }

    private static String readAllText(InputStream in) throws IOException {
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        byte[] buf = new byte[2048];
        int n;
        while ((n = in.read(buf)) != -1) {
            baos.write(buf, 0, n);
            if (baos.size() > 65536) break;
        }
        return baos.toString(StandardCharsets.UTF_8);
    }

    private static String generateCode() {
        String chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        StringBuilder sb = new StringBuilder(6);
        for (int i = 0; i < 6; i++) {
            sb.append(chars.charAt((int) (Math.random() * chars.length())));
        }
        return sb.toString();
    }

    private static List<String> getLanIps() {
        List<String> preferred = new ArrayList<>();
        List<String> fallback = new ArrayList<>();
        try {
            Enumeration<NetworkInterface> ifaces = NetworkInterface.getNetworkInterfaces();
            while (ifaces != null && ifaces.hasMoreElements()) {
                NetworkInterface iface = ifaces.nextElement();
                if (!iface.isUp() || iface.isLoopback() || iface.isPointToPoint()) continue;
                String name = iface.getName() != null ? iface.getName().toLowerCase() : "";
                // Skip mobile cellular / VPN / tunnel / dummy interfaces
                if (name.startsWith("rmnet") || name.startsWith("ccmni") || name.startsWith("tun")
                        || name.startsWith("ppp") || name.startsWith("dummy") || name.startsWith("v4-")) {
                    continue;
                }
                boolean isWifiOrAp = name.startsWith("wlan") || name.startsWith("ap") || name.startsWith("swlan") || name.startsWith("eth");
                Enumeration<InetAddress> addrs = iface.getInetAddresses();
                while (addrs.hasMoreElements()) {
                    InetAddress addr = addrs.nextElement();
                    if (addr instanceof Inet4Address && !addr.isLoopbackAddress() && !addr.isLinkLocalAddress()) {
                        String ip = addr.getHostAddress();
                        if (ip == null) continue;
                        if (ip.startsWith("192.168.") || ip.startsWith("10.") || ip.startsWith("172.")) {
                            if (isWifiOrAp) preferred.add(ip);
                            else fallback.add(ip);
                        }
                    }
                }
            }
        } catch (Throwable ignored) {
        }
        if (!preferred.isEmpty()) return preferred;
        return fallback;
    }

    private static List<String> getBroadcastAddresses() {
        List<String> list = new ArrayList<>();
        list.add("255.255.255.255");
        try {
            Enumeration<NetworkInterface> ifaces = NetworkInterface.getNetworkInterfaces();
            while (ifaces != null && ifaces.hasMoreElements()) {
                NetworkInterface iface = ifaces.nextElement();
                if (!iface.isUp() || iface.isLoopback()) continue;
                for (InterfaceAddress ia : iface.getInterfaceAddresses()) {
                    InetAddress bc = ia.getBroadcast();
                    if (bc != null) {
                        String host = bc.getHostAddress();
                        if (!list.contains(host)) list.add(host);
                    }
                }
            }
        } catch (Exception ignored) {
        }
        return list;
    }
}
