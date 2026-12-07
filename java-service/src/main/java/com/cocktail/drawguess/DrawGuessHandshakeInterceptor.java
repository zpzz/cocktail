package com.cocktail.drawguess;

import java.util.Map;

import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.http.server.ServletServerHttpRequest;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.WebSocketHandler;
import org.springframework.web.socket.server.HandshakeInterceptor;

import com.cocktail.shared.security.JwtService;

import io.jsonwebtoken.Claims;

@Component
public class DrawGuessHandshakeInterceptor implements HandshakeInterceptor {

    public static final String ATTR_PLAYER_ID = "playerId";
    public static final String ATTR_USERNAME = "username";

    private final JwtService jwtService;

    public DrawGuessHandshakeInterceptor(JwtService jwtService) {
        this.jwtService = jwtService;
    }

    @Override
    public boolean beforeHandshake(
            ServerHttpRequest request,
            ServerHttpResponse response,
            WebSocketHandler wsHandler,
            Map<String, Object> attributes
    ) {
        if (!(request instanceof ServletServerHttpRequest servletRequest)) {
            return false;
        }
        String token = servletRequest.getServletRequest().getParameter("token");
        if (token == null || token.isBlank()) {
            return false;
        }
        try {
            Claims claims = jwtService.parse(token.trim());
            String playerId = claims.getSubject();
            String username = claims.get("username", String.class);
            if (playerId == null || playerId.isBlank()) {
                return false;
            }
            attributes.put(ATTR_PLAYER_ID, playerId);
            attributes.put(ATTR_USERNAME, username != null ? username : ("玩家" + playerId));
            return true;
        } catch (Exception ex) {
            return false;
        }
    }

    @Override
    public void afterHandshake(
            ServerHttpRequest request,
            ServerHttpResponse response,
            WebSocketHandler wsHandler,
            Exception exception
    ) {
        // no-op
    }
}
