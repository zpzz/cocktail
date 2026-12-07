package com.cocktail.drawguess;

import java.io.IOException;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.TextWebSocketHandler;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;

@Component
public class DrawGuessWebSocketHandler extends TextWebSocketHandler {

    private static final Logger log = LoggerFactory.getLogger(DrawGuessWebSocketHandler.class);

    private final ObjectMapper mapper;
    private final DrawGuessRoomRegistry registry;

    public DrawGuessWebSocketHandler(ObjectMapper mapper, DrawGuessRoomRegistry registry) {
        this.mapper = mapper;
        this.registry = registry;
    }

    @Override
    public void afterConnectionEstablished(WebSocketSession session) {
        log.debug("drawguess connected {}", session.getId());
    }

    @Override
    protected void handleTextMessage(WebSocketSession session, TextMessage message) {
        try {
            JsonNode root;
            try {
                root = mapper.readTree(message.getPayload());
            } catch (Exception ex) {
                sendError(session, "消息格式错误");
                return;
            }
            String type = text(root, "type");
            if (type == null) {
                sendError(session, "缺少 type");
                return;
            }
            String userId = (String) session.getAttributes().get(DrawGuessHandshakeInterceptor.ATTR_PLAYER_ID);
            String username = (String) session.getAttributes().get(DrawGuessHandshakeInterceptor.ATTR_USERNAME);
            if (userId == null) {
                sendError(session, "未鉴权");
                return;
            }
            // 用连接 sessionId 作为房间内玩家 id，同账号多端可同时在房
            String playerId = session.getId();
            String nickname = text(root, "nickname");
            if (nickname == null || nickname.isBlank()) {
                nickname = username;
            }
            nickname = nickname.trim();
            if (nickname.length() > 16) {
                nickname = nickname.substring(0, 16);
            }

            switch (type) {
                case "ping" -> {
                    ObjectNode pong = mapper.createObjectNode();
                    pong.put("type", "pong");
                    synchronized (session) {
                        if (session.isOpen()) {
                            session.sendMessage(new TextMessage(mapper.writeValueAsString(pong)));
                        }
                    }
                }
                case "create" -> handleCreate(session, playerId, nickname);
                case "join" -> handleJoin(session, playerId, nickname, text(root, "roomCode"));
                case "start" -> withRoom(session, room -> room.start(playerId), false);
                case "next" -> withRoom(session, room -> room.nextRound(playerId), false);
                case "stroke" -> {
                    if (!(root instanceof ObjectNode objectNode)) {
                        return;
                    }
                    withRoom(session, room -> room.handleStroke(playerId, objectNode), true);
                }
                case "clear" -> withRoom(session, room -> room.clearCanvas(playerId), true);
                case "chat" -> withRoom(session, room -> room.chat(playerId, text(root, "text")), false);
                case "leave" -> handleLeave(session, playerId);
                default -> sendError(session, "未知消息类型: " + type);
            }
        } catch (Exception ex) {
            log.warn("drawguess handle failed: {}", ex.toString());
            try {
                sendError(session, "处理失败，请重试");
            } catch (Exception ignored) {
                // ignore
            }
        }
    }

    @Override
    public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
        try {
            handleLeave(session, session.getId());
        } catch (Exception ex) {
            log.debug("leave on close failed: {}", ex.getMessage());
        }
    }

    private void handleCreate(WebSocketSession session, String playerId, String nickname) throws IOException {
        leaveCurrentIfAny(session, playerId);
        DrawGuessRoom room = registry.createRoom();
        boolean ok = room.join(new DrawGuessPlayer(playerId, nickname, session, 0));
        if (ok) {
            registry.bindSession(session.getId(), room.roomCode());
        } else {
            registry.removeIfEmpty(room.roomCode());
        }
    }

    private void handleJoin(WebSocketSession session, String playerId, String nickname, String roomCode)
            throws IOException {
        if (roomCode == null || !roomCode.matches("\\d{4}")) {
            sendError(session, "请输入 4 位房间号");
            return;
        }
        DrawGuessRoom room = registry.get(roomCode);
        if (room == null) {
            sendError(session, "房间不存在或已解散");
            return;
        }
        leaveCurrentIfAny(session, playerId);
        boolean ok = room.join(new DrawGuessPlayer(playerId, nickname, session, 0));
        if (ok) {
            registry.bindSession(session.getId(), room.roomCode());
        }
    }

    private void handleLeave(WebSocketSession session, String playerId) throws IOException {
        String code = registry.roomOfSession(session.getId());
        if (code == null) {
            return;
        }
        DrawGuessRoom room = registry.get(code);
        registry.unbindSession(session.getId());
        if (room != null) {
            room.leave(playerId);
            registry.removeIfEmpty(code);
        }
    }

    private void leaveCurrentIfAny(WebSocketSession session, String playerId) throws IOException {
        String code = registry.roomOfSession(session.getId());
        if (code == null) {
            return;
        }
        DrawGuessRoom room = registry.get(code);
        registry.unbindSession(session.getId());
        if (room != null) {
            room.leave(playerId);
            registry.removeIfEmpty(code);
        }
    }

    @FunctionalInterface
    private interface RoomAction {
        void run(DrawGuessRoom room) throws IOException;
    }

    private void withRoom(WebSocketSession session, RoomAction action, boolean silentIfMissing)
            throws IOException {
        String code = registry.roomOfSession(session.getId());
        DrawGuessRoom room = code == null ? null : registry.get(code);
        if (room == null) {
            if (!silentIfMissing) {
                sendError(session, "你还不在房间内");
            }
            return;
        }
        action.run(room);
    }

    private void sendError(WebSocketSession session, String message) throws IOException {
        ObjectNode node = mapper.createObjectNode();
        node.put("type", "error");
        node.put("message", message);
        synchronized (session) {
            if (session.isOpen()) {
                session.sendMessage(new TextMessage(mapper.writeValueAsString(node)));
            }
        }
    }

    private static String text(JsonNode node, String field) {
        JsonNode value = node.get(field);
        return value == null || value.isNull() ? null : value.asText();
    }
}
