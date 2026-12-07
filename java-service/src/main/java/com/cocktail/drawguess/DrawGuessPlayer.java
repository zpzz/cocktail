package com.cocktail.drawguess;

import org.springframework.web.socket.WebSocketSession;

record DrawGuessPlayer(
        String playerId,
        String nickname,
        WebSocketSession session,
        int score
) {
    DrawGuessPlayer withSession(WebSocketSession session) {
        return new DrawGuessPlayer(playerId, nickname, session, score);
    }

    DrawGuessPlayer withScore(int score) {
        return new DrawGuessPlayer(playerId, nickname, session, score);
    }

    DrawGuessPlayer withNickname(String nickname) {
        return new DrawGuessPlayer(playerId, nickname, session, score);
    }
}
