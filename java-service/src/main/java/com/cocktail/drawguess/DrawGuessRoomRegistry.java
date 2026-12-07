package com.cocktail.drawguess;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ThreadLocalRandom;
import java.util.concurrent.TimeUnit;

import org.springframework.stereotype.Component;

import com.fasterxml.jackson.databind.ObjectMapper;

import jakarta.annotation.PreDestroy;

@Component
public class DrawGuessRoomRegistry {

    /** 房间空了之后保留一会儿，避免断线重连瞬间找不到房号 */
    private static final long EMPTY_GRACE_MS = 45_000L;

    private final ObjectMapper mapper;
    private final Map<String, DrawGuessRoom> rooms = new ConcurrentHashMap<>();
    private final Map<String, String> sessionRoom = new ConcurrentHashMap<>();
    private final Map<String, Long> emptySince = new ConcurrentHashMap<>();
    private final ScheduledExecutorService cleaner = Executors.newSingleThreadScheduledExecutor(r -> {
        Thread t = new Thread(r, "drawguess-room-cleaner");
        t.setDaemon(true);
        return t;
    });

    public DrawGuessRoomRegistry(ObjectMapper mapper) {
        this.mapper = mapper;
        cleaner.scheduleAtFixedRate(this::purgeExpiredEmptyRooms, 15, 15, TimeUnit.SECONDS);
    }

    public DrawGuessRoom createRoom() {
        for (int i = 0; i < 30; i++) {
            String code = String.format("%04d", ThreadLocalRandom.current().nextInt(0, 10000));
            DrawGuessRoom room = new DrawGuessRoom(code, mapper);
            DrawGuessRoom prev = rooms.putIfAbsent(code, room);
            if (prev == null) {
                emptySince.remove(code);
                return room;
            }
        }
        throw new IllegalStateException("无法分配房间号，请稍后重试");
    }

    public DrawGuessRoom get(String roomCode) {
        if (roomCode == null) {
            return null;
        }
        String code = roomCode.trim();
        DrawGuessRoom room = rooms.get(code);
        if (room != null) {
            emptySince.remove(code);
        }
        return room;
    }

    public void bindSession(String sessionId, String roomCode) {
        sessionRoom.put(sessionId, roomCode);
        emptySince.remove(roomCode);
    }

    public String roomOfSession(String sessionId) {
        return sessionRoom.get(sessionId);
    }

    public void unbindSession(String sessionId) {
        String code = sessionRoom.remove(sessionId);
        if (code == null) {
            return;
        }
        markEmptyIfNeeded(code);
    }

    public void removeIfEmpty(String roomCode) {
        markEmptyIfNeeded(roomCode);
    }

    private void markEmptyIfNeeded(String roomCode) {
        DrawGuessRoom room = rooms.get(roomCode);
        if (room != null && room.isEmpty()) {
            emptySince.putIfAbsent(roomCode, System.currentTimeMillis());
        }
    }

    private void purgeExpiredEmptyRooms() {
        long now = System.currentTimeMillis();
        for (Map.Entry<String, Long> e : emptySince.entrySet()) {
            String code = e.getKey();
            Long since = e.getValue();
            if (since == null || now - since < EMPTY_GRACE_MS) {
                continue;
            }
            DrawGuessRoom room = rooms.get(code);
            if (room != null && room.isEmpty()) {
                rooms.remove(code, room);
            }
            emptySince.remove(code, since);
        }
    }

    @PreDestroy
    void shutdown() {
        cleaner.shutdownNow();
    }
}
