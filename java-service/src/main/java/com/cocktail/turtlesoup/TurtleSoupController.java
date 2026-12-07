package com.cocktail.turtlesoup;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.cocktail.shared.security.SecurityUtils;
import com.cocktail.shared.web.ApiResponse;
import com.cocktail.turtlesoup.TurtleSoupDtos.AskRequest;
import com.cocktail.turtlesoup.TurtleSoupDtos.PuzzleListResponse;
import com.cocktail.turtlesoup.TurtleSoupDtos.SessionView;
import com.cocktail.turtlesoup.TurtleSoupDtos.SolveRequest;
import com.cocktail.turtlesoup.TurtleSoupDtos.StartRequest;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

@Tag(name = "海龟汤")
@RestController
@RequestMapping("/api/cocktail/games/turtle-soup")
public class TurtleSoupController {

    private final TurtleSoupService service;

    public TurtleSoupController(TurtleSoupService service) {
        this.service = service;
    }

    @Operation(summary = "谜题列表")
    @GetMapping("/puzzles")
    public ApiResponse<PuzzleListResponse> puzzles() {
        return ApiResponse.ok(service.listPuzzles());
    }

    @Operation(summary = "开始一局")
    @PostMapping("/sessions")
    public ApiResponse<SessionView> start(@Valid @RequestBody StartRequest request) {
        return ApiResponse.ok(service.start(SecurityUtils.currentUserId(), request));
    }

    @Operation(summary = "对局详情")
    @GetMapping("/sessions/{sessionId}")
    public ApiResponse<SessionView> get(@PathVariable String sessionId) {
        return ApiResponse.ok(service.get(SecurityUtils.currentUserId(), sessionId));
    }

    @Operation(summary = "向主持人提问")
    @PostMapping("/sessions/{sessionId}/ask")
    public ApiResponse<SessionView> ask(
            @PathVariable String sessionId,
            @Valid @RequestBody AskRequest request
    ) {
        return ApiResponse.ok(service.ask(SecurityUtils.currentUserId(), sessionId, request));
    }

    @Operation(summary = "使用一条提示")
    @PostMapping("/sessions/{sessionId}/hint")
    public ApiResponse<SessionView> hint(@PathVariable String sessionId) {
        return ApiResponse.ok(service.hint(SecurityUtils.currentUserId(), sessionId));
    }

    @Operation(summary = "提交完整推理")
    @PostMapping("/sessions/{sessionId}/solve")
    public ApiResponse<SessionView> solve(
            @PathVariable String sessionId,
            @Valid @RequestBody SolveRequest request
    ) {
        return ApiResponse.ok(service.solve(SecurityUtils.currentUserId(), sessionId, request));
    }

    @Operation(summary = "揭开汤底")
    @PostMapping("/sessions/{sessionId}/reveal")
    public ApiResponse<SessionView> reveal(@PathVariable String sessionId) {
        return ApiResponse.ok(service.reveal(SecurityUtils.currentUserId(), sessionId));
    }
}
