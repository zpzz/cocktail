package com.cocktail.drawguess;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.socket.config.annotation.EnableWebSocket;
import org.springframework.web.socket.config.annotation.WebSocketConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistry;

@Configuration
@EnableWebSocket
public class DrawGuessWebSocketConfig implements WebSocketConfigurer {

    private final DrawGuessWebSocketHandler handler;
    private final DrawGuessHandshakeInterceptor handshakeInterceptor;

    public DrawGuessWebSocketConfig(
            DrawGuessWebSocketHandler handler,
            DrawGuessHandshakeInterceptor handshakeInterceptor
    ) {
        this.handler = handler;
        this.handshakeInterceptor = handshakeInterceptor;
    }

    @Override
    public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
        registry.addHandler(handler, "/ws/drawguess")
                .addInterceptors(handshakeInterceptor)
                .setAllowedOriginPatterns("*");
    }
}
