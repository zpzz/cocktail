package com.cocktail.drawguess;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ThreadLocalRandom;

import org.springframework.stereotype.Component;

import com.fasterxml.jackson.databind.ObjectMapper;

@Component
public class DrawGuessRoomRegistry {

    private final ObjectMapper mapper;
    private final Map<String, DrawGuessRoom> rooms = new ConcurrentHashMap<>();
    private final Map<String, String> sessionRoom = new ConcurrentHashMap<>();

    public DrawGuessRoomRegistry(ObjectMapper mapper) {
        this.mapper = mapper;
    }

    public DrawGuessRoom createRoom() {
        for (int i = 0; i < 30; i++) {
            String code = String.format("%04d", ThreadLocalRandom.current().nextInt(0, 10000));
            DrawGuessRoom room = new DrawGuessRoom(code, mapper);
            DrawGuessRoom prev = rooms.putIfAbsent(code, room);
            if (prev == null) {
                return room;
            }
        }
        throw new IllegalStateException("无法分配房间号，请稍后重试");
    }

    public DrawGuessRoom get(String roomCode) {
        if (roomCode == null) {
            return null;
        }
        return rooms.get(roomCode.trim());
    }

    public void bindSession(String sessionId, String roomCode) {
        sessionRoom.put(sessionId, roomCode);
    }

    public String roomOfSession(String sessionId) {
        return sessionRoom.get(sessionId);
    }

    public void unbindSession(String sessionId) {
        String code = sessionRoom.remove(sessionId);
        if (code == null) {
            return;
        }
        DrawGuessRoom room = rooms.get(code);
        if (room != null && room.isEmpty()) {
            rooms.remove(code, room);
        }
    }

    public void removeIfEmpty(String roomCode) {
        DrawGuessRoom room = rooms.get(roomCode);
        if (room != null && room.isEmpty()) {
            rooms.remove(roomCode, room);
        }
    }
}
