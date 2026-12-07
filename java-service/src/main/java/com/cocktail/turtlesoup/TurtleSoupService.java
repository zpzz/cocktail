package com.cocktail.turtlesoup;

import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import com.cocktail.shared.exception.BusinessException;
import com.cocktail.turtlesoup.TurtleSoupDtos.AskRequest;
import com.cocktail.turtlesoup.TurtleSoupDtos.ChatTurn;
import com.cocktail.turtlesoup.TurtleSoupDtos.PuzzleCard;
import com.cocktail.turtlesoup.TurtleSoupDtos.PuzzleListResponse;
import com.cocktail.turtlesoup.TurtleSoupDtos.SessionView;
import com.cocktail.turtlesoup.TurtleSoupDtos.SolveRequest;
import com.cocktail.turtlesoup.TurtleSoupDtos.StartRequest;
import com.cocktail.turtlesoup.TurtleSoupJudge.AskResult;
import com.cocktail.turtlesoup.TurtleSoupJudge.SolveResult;
import com.cocktail.turtlesoup.TurtleSoupSession.Phase;

@Service
public class TurtleSoupService {

    private final TurtleSoupJudge judge;
    private final Map<String, TurtleSoupSession> sessions = new ConcurrentHashMap<>();

    public TurtleSoupService(TurtleSoupJudge judge) {
        this.judge = judge;
    }

    public PuzzleListResponse listPuzzles() {
        List<PuzzleCard> items = TurtleSoupCatalog.all().stream()
                .map(p -> new PuzzleCard(
                        p.id(),
                        p.title(),
                        p.difficulty(),
                        preview(p.surface())
                ))
                .toList();
        return new PuzzleListResponse(items);
    }

    public SessionView start(Long userId, StartRequest request) {
        TurtleSoupPuzzle puzzle = TurtleSoupCatalog.find(request.puzzleId())
                .orElseThrow(() -> new BusinessException("PUZZLE_NOT_FOUND", "谜题不存在", HttpStatus.NOT_FOUND));
        TurtleSoupSession session = new TurtleSoupSession(userId, puzzle);
        sessions.put(session.sessionId(), session);
        return toView(session, false);
    }

    public SessionView get(Long userId, String sessionId) {
        return toView(requireSession(userId, sessionId), false);
    }

    public SessionView ask(Long userId, String sessionId, AskRequest request) {
        TurtleSoupSession session = requireSession(userId, sessionId);
        ensurePlaying(session);
        String question = request.question().trim();
        if (question.length() > 200) {
            throw new BusinessException("QUESTION_TOO_LONG", "问题太长了", HttpStatus.BAD_REQUEST);
        }
        session.messages().add(new ChatTurn("user", question, null));
        AskResult result = judge.ask(session.puzzle(), question);
        session.messages().add(new ChatTurn("host", result.hostText(), result.answer()));
        applyClue(session, question, result);
        return toView(session, false);
    }

    public SessionView hint(Long userId, String sessionId) {
        TurtleSoupSession session = requireSession(userId, sessionId);
        ensurePlaying(session);
        List<String> hints = session.puzzle().hints();
        if (session.hintIndex() >= hints.size()) {
            throw new BusinessException("NO_HINT", "提示已经用完了", HttpStatus.BAD_REQUEST);
        }
        String hint = hints.get(session.hintIndex());
        session.setHintIndex(session.hintIndex() + 1);
        session.messages().add(new ChatTurn("host", "提示：" + hint, null));
        if (!session.doubts().contains(hint)) {
            session.doubts().add(hint);
        }
        return toView(session, false);
    }

    public SessionView solve(Long userId, String sessionId, SolveRequest request) {
        TurtleSoupSession session = requireSession(userId, sessionId);
        ensurePlaying(session);
        String answer = request.answer().trim();
        if (answer.length() < 8) {
            throw new BusinessException("ANSWER_TOO_SHORT", "请提交更完整的推理", HttpStatus.BAD_REQUEST);
        }
        session.messages().add(new ChatTurn("user", "【提交推理】" + answer, null));
        SolveResult result = judge.solve(session.puzzle(), answer);
        session.setSolved(result.correct());
        session.setJudgeFeedback(result.feedback());
        session.messages().add(new ChatTurn(
                "host",
                (result.correct() ? "判定：接近真相。" : "判定：尚未完全正确。") + result.feedback(),
                null
        ));
        if (result.correct()) {
            session.setPhase(Phase.REVEALED);
        }
        return toView(session, result.correct());
    }

    public SessionView reveal(Long userId, String sessionId) {
        TurtleSoupSession session = requireSession(userId, sessionId);
        session.setPhase(Phase.REVEALED);
        session.messages().add(new ChatTurn("host", "汤底已揭开，请对照汤面回看细节。", null));
        return toView(session, true);
    }

    private void applyClue(TurtleSoupSession session, String question, AskResult result) {
        String clue = (result.clue() == null || result.clue().isBlank())
                ? abbreviate(question, 36)
                : result.clue().trim();
        switch (result.answer()) {
            case "是" -> {
                if (!session.facts().contains(clue)) {
                    session.facts().add(clue);
                }
            }
            case "不是" -> {
                if (!session.rejected().contains(clue)) {
                    session.rejected().add(clue);
                }
            }
            case "无关", "与此无关" -> {
                if (!session.doubts().contains(clue) && session.doubts().size() < 12) {
                    session.doubts().add(clue);
                }
            }
            default -> {
                if (!session.doubts().contains(clue) && session.doubts().size() < 12) {
                    session.doubts().add(clue);
                }
            }
        }
    }

    private TurtleSoupSession requireSession(Long userId, String sessionId) {
        TurtleSoupSession session = sessions.get(sessionId);
        if (session == null || !session.userId().equals(userId)) {
            throw new BusinessException("SESSION_NOT_FOUND", "对局不存在", HttpStatus.NOT_FOUND);
        }
        return session;
    }

    private static void ensurePlaying(TurtleSoupSession session) {
        if (session.phase() == Phase.REVEALED) {
            throw new BusinessException("ALREADY_REVEALED", "汤底已揭开，请新开一局", HttpStatus.BAD_REQUEST);
        }
    }

    private SessionView toView(TurtleSoupSession session, boolean showBottom) {
        return new SessionView(
                session.sessionId(),
                session.puzzle().id(),
                session.puzzle().title(),
                session.puzzle().difficulty(),
                caseNoOf(session.puzzle().id()),
                session.puzzle().surface(),
                session.phase().name().toLowerCase(),
                List.copyOf(session.messages()),
                List.copyOf(session.facts()),
                List.copyOf(session.rejected()),
                List.copyOf(session.doubts()),
                session.hintsLeft(),
                session.puzzle().hints().size(),
                session.solved(),
                showBottom || session.phase() == Phase.REVEALED ? session.puzzle().bottom() : null,
                session.judgeFeedback()
        );
    }

    private static String caseNoOf(String puzzleId) {
        List<TurtleSoupPuzzle> all = TurtleSoupCatalog.all();
        for (int i = 0; i < all.size(); i++) {
            if (all.get(i).id().equals(puzzleId)) {
                return String.format("第%03d号", i + 1);
            }
        }
        return "第000号";
    }

    private static String preview(String surface) {
        if (surface == null) {
            return "";
        }
        return surface.length() <= 48 ? surface : surface.substring(0, 48) + "…";
    }

    private static String abbreviate(String text, int max) {
        String t = text == null ? "" : text.trim();
        return t.length() <= max ? t : t.substring(0, max) + "…";
    }
}
