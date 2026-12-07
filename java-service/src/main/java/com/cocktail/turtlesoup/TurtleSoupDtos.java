package com.cocktail.turtlesoup;

import java.util.List;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;

public final class TurtleSoupDtos {

    private TurtleSoupDtos() {
    }

    public record PuzzleCard(
            @Schema(description = "谜题 id") String id,
            @Schema(description = "标题") String title,
            @Schema(description = "难度") String difficulty,
            @Schema(description = "汤面摘要") String surfacePreview
    ) {
    }

    public record PuzzleListResponse(List<PuzzleCard> items) {
    }

    public record StartRequest(
            @NotBlank String puzzleId
    ) {
    }

    public record AskRequest(
            @NotBlank String question
    ) {
    }

    public record SolveRequest(
            @NotBlank String answer
    ) {
    }

    public record ChatTurn(
            String role,
            String text,
            String answer
    ) {
    }

    public record SessionView(
            String sessionId,
            String puzzleId,
            String title,
            String difficulty,
            String caseNo,
            String surface,
            String phase,
            List<ChatTurn> messages,
            List<String> facts,
            List<String> rejected,
            List<String> doubts,
            int hintsLeft,
            Integer hintTotal,
            Boolean solved,
            String bottom,
            String judgeFeedback
    ) {
    }
}
