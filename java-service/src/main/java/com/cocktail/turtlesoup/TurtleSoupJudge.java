package com.cocktail.turtlesoup;

import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.springframework.stereotype.Component;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

@Component
public class TurtleSoupJudge {

    private static final Pattern JSON_BLOCK = Pattern.compile("\\{[\\s\\S]*}");

    private final TurtleSoupLlmClient llm;
    private final ObjectMapper mapper;

    public TurtleSoupJudge(TurtleSoupLlmClient llm, ObjectMapper mapper) {
        this.llm = llm;
        this.mapper = mapper;
    }

    record AskResult(String answer, String hostText, String clue) {
    }

    record SolveResult(boolean correct, String feedback) {
    }

    AskResult ask(TurtleSoupPuzzle puzzle, String question) {
        String system = """
                你是海龟汤主持人。只根据「汤底」真相回答玩家问题。
                回答必须是三选一：是 / 不是 / 与此无关。
                规则：
                - 是：问题陈述与汤底事实一致
                - 不是：问题陈述与汤底冲突
                - 与此无关：即使知道汤底也无法判断，或对破案帮助极小
                不要剧透汤底全文。可给一句简短主持评语。
                只输出 JSON：{"answer":"是|不是|与此无关","note":"一句话","clue":"可选，写入线索板的短句"}
                """;
        String user = "汤面：\n" + puzzle.surface() + "\n\n汤底（仅你可见）：\n" + puzzle.bottom()
                + "\n\n玩家问题：\n" + question;
        String raw = llm.chat(system, user);
        AskResult parsed = parseAsk(raw);
        if (parsed != null) {
            return parsed;
        }
        return heuristicAsk(puzzle, question);
    }

    SolveResult solve(TurtleSoupPuzzle puzzle, String answer) {
        String system = """
                你是海龟汤主持人，判断玩家提交的完整推理是否抓住了汤底核心因果。
                不要求逐字相同，但必须点出关键真相。
                只输出 JSON：{"correct":true|false,"feedback":"对玩家的点评，2-4句"}
                """;
        String user = "汤底：\n" + puzzle.bottom() + "\n\n玩家推理：\n" + answer;
        String raw = llm.chat(system, user);
        SolveResult parsed = parseSolve(raw);
        if (parsed != null) {
            return parsed;
        }
        String bottom = puzzle.bottom();
        String a = answer == null ? "" : answer;
        int hits = 0;
        for (String key : new String[]{"海龟", "人肉", "同伴", "味道", "侏儒", "按钮", "降落伞", "打嗝", "枪"}) {
            if (bottom.contains(key) && a.contains(key)) {
                hits++;
            }
        }
        boolean ok = hits >= 2 || (a.length() > 40 && bottom.length() > 20
                && overlapRatio(a, bottom) > 0.18);
        return new SolveResult(
                ok,
                ok ? "推理抓住了关键点，可以揭开汤底对照细节。"
                        : "还差点意思。试着解释「为什么会这样」，而不是只复述汤面。"
        );
    }

    private AskResult parseAsk(String raw) {
        JsonNode node = readJson(raw);
        if (node == null) {
            return null;
        }
        String answer = normalizeAnswer(text(node, "answer"));
        if (answer == null) {
            return null;
        }
        String note = text(node, "note");
        String clue = text(node, "clue");
        String hostText = (note == null || note.isBlank())
                ? ("主持人：" + answer)
                : ("主持人：" + answer + "。" + note);
        return new AskResult(answer, hostText, clue);
    }

    private SolveResult parseSolve(String raw) {
        JsonNode node = readJson(raw);
        if (node == null || !node.has("correct")) {
            return null;
        }
        boolean correct = node.get("correct").asBoolean(false);
        String feedback = text(node, "feedback");
        if (feedback == null || feedback.isBlank()) {
            feedback = correct ? "推理成立。" : "推理还不完整。";
        }
        return new SolveResult(correct, feedback);
    }

    private JsonNode readJson(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        try {
            String trimmed = raw.trim();
            Matcher m = JSON_BLOCK.matcher(trimmed);
            if (m.find()) {
                trimmed = m.group();
            }
            return mapper.readTree(trimmed);
        } catch (Exception ex) {
            return null;
        }
    }

    private static AskResult heuristicAsk(TurtleSoupPuzzle puzzle, String question) {
        String q = question == null ? "" : question.toLowerCase(Locale.ROOT);
        String bottom = puzzle.bottom();
        if (q.contains("自杀") || q.contains("死")) {
            return new AskResult("是", "主持人：是。死亡/自杀与真相直接相关。", "死亡与汤底核心有关");
        }
        if (containsAny(q, "外星人", "魔法", "穿越", "做梦")) {
            return new AskResult("不是", "主持人：不是。别往超自然方向想。", "非超自然原因");
        }
        if (containsAny(bottom, "侏儒", "矮") && containsAny(q, "高", "够不到", "按钮", "矮", "孩子")) {
            return new AskResult("是", "主持人：是。和他的身高/能否按到按钮有关。", "与身高或按钮有关");
        }
        if (containsAny(bottom, "打嗝") && containsAny(q, "病", "打嗝", "吓")) {
            return new AskResult("是", "主持人：是。和他当时的身体状态有关。", "身体不适是关键");
        }
        if (containsAny(bottom, "海龟", "人肉", "味道") && containsAny(q, "以前", "从前", "味道", "吃过", "同伴")) {
            return new AskResult("是", "主持人：是。过去经历和味道很关键。", "过去经历影响此刻反应");
        }
        if (q.length() < 4) {
            return new AskResult("与此无关", "主持人：与此无关。请把问题问得更具体一点。", null);
        }
        return new AskResult("与此无关", "主持人：与此无关。无法回答，与汤底无关。", null);
    }

    private static String normalizeAnswer(String raw) {
        if (raw == null) {
            return null;
        }
        String a = raw.trim();
        if (a.contains("无关") || a.equalsIgnoreCase("irrelevant")) {
            return "与此无关";
        }
        if (a.contains("不是") || a.contains("否") || a.equalsIgnoreCase("no")) {
            return "不是";
        }
        if (a.contains("是") || a.equalsIgnoreCase("yes")) {
            return "是";
        }
        return null;
    }

    private static boolean containsAny(String text, String... keys) {
        for (String key : keys) {
            if (text.contains(key)) {
                return true;
            }
        }
        return false;
    }

    private static double overlapRatio(String a, String b) {
        int hits = 0;
        int total = 0;
        for (int i = 0; i < b.length() - 1; i += 2) {
            String gram = b.substring(i, Math.min(i + 2, b.length()));
            if (gram.isBlank()) {
                continue;
            }
            total++;
            if (a.contains(gram)) {
                hits++;
            }
        }
        return total == 0 ? 0 : (double) hits / total;
    }

    private static String text(JsonNode node, String field) {
        JsonNode v = node.get(field);
        return v == null || v.isNull() ? null : v.asText();
    }
}
