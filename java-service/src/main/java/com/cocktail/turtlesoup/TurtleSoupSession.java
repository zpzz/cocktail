package com.cocktail.turtlesoup;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

final class TurtleSoupSession {

    enum Phase {
        PLAYING,
        REVEALED
    }

    private final String sessionId = UUID.randomUUID().toString().replace("-", "");
    private final Long userId;
    private final TurtleSoupPuzzle puzzle;
    private final List<TurtleSoupDtos.ChatTurn> messages = new ArrayList<>();
    private final List<String> facts = new ArrayList<>();
    private final List<String> rejected = new ArrayList<>();
    private final List<String> doubts = new ArrayList<>();
    private int hintIndex = 0;
    private Phase phase = Phase.PLAYING;
    private Boolean solved;
    private String judgeFeedback;

    TurtleSoupSession(Long userId, TurtleSoupPuzzle puzzle) {
        this.userId = userId;
        this.puzzle = puzzle;
        messages.add(new TurtleSoupDtos.ChatTurn(
                "host",
                "汤面已录于卷首。请就汤面提问，或直接呈供作答。",
                null
        ));
    }

    String sessionId() {
        return sessionId;
    }

    Long userId() {
        return userId;
    }

    TurtleSoupPuzzle puzzle() {
        return puzzle;
    }

    List<TurtleSoupDtos.ChatTurn> messages() {
        return messages;
    }

    List<String> facts() {
        return facts;
    }

    List<String> rejected() {
        return rejected;
    }

    List<String> doubts() {
        return doubts;
    }

    int hintIndex() {
        return hintIndex;
    }

    void setHintIndex(int hintIndex) {
        this.hintIndex = hintIndex;
    }

    Phase phase() {
        return phase;
    }

    void setPhase(Phase phase) {
        this.phase = phase;
    }

    Boolean solved() {
        return solved;
    }

    void setSolved(Boolean solved) {
        this.solved = solved;
    }

    String judgeFeedback() {
        return judgeFeedback;
    }

    void setJudgeFeedback(String judgeFeedback) {
        this.judgeFeedback = judgeFeedback;
    }

    int hintsLeft() {
        return Math.max(0, puzzle.hints().size() - hintIndex);
    }
}
