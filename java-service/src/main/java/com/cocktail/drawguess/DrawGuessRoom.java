package com.cocktail.drawguess;

import java.io.IOException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;

import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;

/**
 * 单个房间的内存状态：玩家、回合、画笔广播、猜词判定。
 */
final class DrawGuessRoom {

    enum Phase {
        LOBBY,
        DRAWING
    }

    private final String roomCode;
    private final ObjectMapper mapper;
    private final Map<String, DrawGuessPlayer> players = new LinkedHashMap<>();
    private String hostId;
    private Phase phase = Phase.LOBBY;
    private String drawerId;
    private String currentWord;
    private int roundIndex = 0;
    private final List<String> drawerOrder = new ArrayList<>();

    DrawGuessRoom(String roomCode, ObjectMapper mapper) {
        this.roomCode = roomCode;
        this.mapper = mapper;
    }

    String roomCode() {
        return roomCode;
    }

    /** @return false 表示未加入成功（如房间已满） */
    synchronized boolean join(DrawGuessPlayer player) throws IOException {
        DrawGuessPlayer existing = players.get(player.playerId());
        if (existing != null && existing.session() != null && existing.session().isOpen()
                && !Objects.equals(existing.session().getId(), player.session().getId())) {
            try {
                existing.session().close();
            } catch (Exception ignored) {
                // ignore
            }
            players.put(player.playerId(), existing.withSession(player.session()).withNickname(player.nickname()));
        } else if (existing != null) {
            players.put(player.playerId(), existing.withSession(player.session()).withNickname(player.nickname()));
        } else {
            if (players.size() >= 8) {
                send(player.session(), error("房间已满（最多 8 人）"));
                return false;
            }
            players.put(player.playerId(), player);
            if (hostId == null) {
                hostId = player.playerId();
            }
            if (!drawerOrder.contains(player.playerId())) {
                drawerOrder.add(player.playerId());
            }
        }
        broadcast(systemChat(player.nickname() + " 加入了房间"));
        broadcastRoomState();
        send(player.session(), roomStateFor(player.playerId()));
        return true;
    }

    synchronized void leave(String playerId) throws IOException {
        DrawGuessPlayer removed = players.remove(playerId);
        if (removed == null) {
            return;
        }
        if (players.isEmpty()) {
            return;
        }
        if (Objects.equals(hostId, playerId)) {
            hostId = players.keySet().iterator().next();
        }
        drawerOrder.remove(playerId);
        boolean needNewRound = phase == Phase.DRAWING && Objects.equals(drawerId, playerId);
        broadcast(systemChat(removed.nickname() + " 离开了房间"));
        broadcastRoomState();
        if (needNewRound && players.size() >= 2) {
            startNextRound();
        } else if (players.size() < 2) {
            phase = Phase.LOBBY;
            drawerId = null;
            currentWord = null;
            broadcastRoomState();
        }
    }

    synchronized boolean isEmpty() {
        return players.isEmpty();
    }

    synchronized void start(String playerId) throws IOException {
        if (!Objects.equals(hostId, playerId)) {
            sendTo(playerId, error("只有房主可以开始游戏"));
            return;
        }
        if (players.isEmpty()) {
            sendTo(playerId, error("房间里还没有人"));
            return;
        }
        startNextRound();
    }

    synchronized void nextRound(String playerId) throws IOException {
        if (!Objects.equals(hostId, playerId) && !Objects.equals(drawerId, playerId)) {
            sendTo(playerId, error("只有房主或当前画手可以进入下一题"));
            return;
        }
        if (players.isEmpty()) {
            sendTo(playerId, error("人数不足"));
            return;
        }
        startNextRound();
    }

    synchronized void handleStroke(String playerId, ObjectNode payload) throws IOException {
        // 大厅：所有人可共享涂鸦；开局后仅画手可画
        if (phase == Phase.DRAWING && !Objects.equals(drawerId, playerId)) {
            return;
        }
        if (!players.containsKey(playerId)) {
            return;
        }
        ObjectNode out = payload.deepCopy();
        out.put("type", "stroke");
        out.put("from", playerId);
        broadcastExcept(playerId, out);
    }

    synchronized void clearCanvas(String playerId) throws IOException {
        if (phase == Phase.DRAWING && !Objects.equals(drawerId, playerId)) {
            return;
        }
        if (phase == Phase.LOBBY && !Objects.equals(hostId, playerId) && !Objects.equals(drawerId, playerId)) {
            // 大厅允许任何人清空共享板，方便联调
        }
        ObjectNode out = mapper.createObjectNode();
        out.put("type", "clear");
        out.put("from", playerId);
        broadcast(out);
    }

    synchronized void chat(String playerId, String text) throws IOException {
        DrawGuessPlayer player = players.get(playerId);
        if (player == null || text == null) {
            return;
        }
        String trimmed = text.trim();
        if (trimmed.isEmpty() || trimmed.length() > 80) {
            return;
        }
        if (phase == Phase.DRAWING
                && currentWord != null
                && !Objects.equals(drawerId, playerId)
                && trimmed.equalsIgnoreCase(currentWord)) {
            int nextScore = player.score() + 1;
            players.put(playerId, player.withScore(nextScore));
            ObjectNode correct = mapper.createObjectNode();
            correct.put("type", "correct");
            correct.put("playerId", playerId);
            correct.put("nickname", player.nickname());
            correct.put("word", currentWord);
            correct.put("score", nextScore);
            broadcast(correct);
            broadcast(systemChat(player.nickname() + " 猜对了！答案是「" + currentWord + "」"));
            broadcastRoomState();
            phase = Phase.LOBBY;
            drawerId = null;
            currentWord = null;
            broadcastRoomState();
            return;
        }
        ObjectNode msg = mapper.createObjectNode();
        msg.put("type", "chat");
        msg.put("playerId", playerId);
        msg.put("nickname", player.nickname());
        msg.put("text", trimmed);
        msg.put("system", false);
        broadcast(msg);
    }

    private void startNextRound() throws IOException {
        phase = Phase.DRAWING;
        roundIndex++;
        currentWord = WordBank.randomWord();
        if (drawerOrder.isEmpty()) {
            drawerOrder.addAll(players.keySet());
        }
        drawerOrder.removeIf(id -> !players.containsKey(id));
        if (drawerOrder.isEmpty()) {
            phase = Phase.LOBBY;
            return;
        }
        int idx = (roundIndex - 1) % drawerOrder.size();
        drawerId = drawerOrder.get(idx);

        ObjectNode clear = mapper.createObjectNode();
        clear.put("type", "clear");
        broadcast(clear);

        for (DrawGuessPlayer p : players.values()) {
            ObjectNode start = mapper.createObjectNode();
            start.put("type", "round_start");
            start.put("round", roundIndex);
            start.put("drawerId", drawerId);
            start.put("drawerNickname", players.get(drawerId).nickname());
            start.put("wordLength", currentWord.length());
            start.put("hint", "□".repeat(currentWord.length()));
            if (Objects.equals(p.playerId(), drawerId)) {
                start.put("word", currentWord);
            }
            send(p.session(), start);
        }
        broadcast(systemChat("第 " + roundIndex + " 轮开始，画手：" + players.get(drawerId).nickname()));
        broadcastRoomState();
    }

    private ObjectNode roomStateFor(String viewerId) {
        ObjectNode node = mapper.createObjectNode();
        node.put("type", "room");
        node.put("roomCode", roomCode);
        node.put("hostId", hostId);
        node.put("phase", phase.name().toLowerCase());
        node.put("round", roundIndex);
        if (drawerId != null) {
            node.put("drawerId", drawerId);
        }
        ArrayNode arr = node.putArray("players");
        for (DrawGuessPlayer p : players.values()) {
            ObjectNode item = arr.addObject();
            item.put("playerId", p.playerId());
            item.put("nickname", p.nickname());
            item.put("score", p.score());
            item.put("host", Objects.equals(p.playerId(), hostId));
            item.put("drawing", Objects.equals(p.playerId(), drawerId));
            item.put("self", Objects.equals(p.playerId(), viewerId));
        }
        return node;
    }

    private void broadcastRoomState() throws IOException {
        for (DrawGuessPlayer p : players.values()) {
            send(p.session(), roomStateFor(p.playerId()));
        }
    }

    private ObjectNode systemChat(String text) {
        ObjectNode msg = mapper.createObjectNode();
        msg.put("type", "chat");
        msg.put("nickname", "系统");
        msg.put("text", text);
        msg.put("system", true);
        return msg;
    }

    private ObjectNode error(String message) {
        ObjectNode node = mapper.createObjectNode();
        node.put("type", "error");
        node.put("message", message);
        return node;
    }

    private void sendTo(String playerId, ObjectNode node) throws IOException {
        DrawGuessPlayer p = players.get(playerId);
        if (p != null) {
            send(p.session(), node);
        }
    }

    private void broadcast(ObjectNode node) throws IOException {
        TextMessage message = new TextMessage(mapper.writeValueAsString(node));
        for (DrawGuessPlayer p : players.values()) {
            if (p.session() != null && p.session().isOpen()) {
                synchronized (p.session()) {
                    p.session().sendMessage(message);
                }
            }
        }
    }

    private void broadcastExcept(String exceptPlayerId, ObjectNode node) throws IOException {
        TextMessage message = new TextMessage(mapper.writeValueAsString(node));
        for (DrawGuessPlayer p : players.values()) {
            if (Objects.equals(p.playerId(), exceptPlayerId)) {
                continue;
            }
            if (p.session() != null && p.session().isOpen()) {
                synchronized (p.session()) {
                    p.session().sendMessage(message);
                }
            }
        }
    }

    private void send(WebSocketSession session, ObjectNode node) throws IOException {
        if (session == null || !session.isOpen()) {
            return;
        }
        synchronized (session) {
            session.sendMessage(new TextMessage(mapper.writeValueAsString(node)));
        }
    }
}
