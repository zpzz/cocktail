package com.cocktail.turtlesoup;

import java.util.List;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.reactive.function.client.WebClient;

/**
 * 调用 OpenAI 兼容接口（DeepSeek / 百炼 compatible-mode）担任海龟汤主持人。
 * Key 来自仓库根 .env：DEEPSEEK_API_KEY / DEEPSEEK_BASE_URL / DEEPSEEK_MODEL。
 */
@Component
public class TurtleSoupLlmClient {

    private static final Logger log = LoggerFactory.getLogger(TurtleSoupLlmClient.class);

    private final WebClient.Builder webClientBuilder;

    public TurtleSoupLlmClient(WebClient.Builder webClientBuilder) {
        this.webClientBuilder = webClientBuilder;
    }

    boolean enabled() {
        String key = prop("DEEPSEEK_API_KEY");
        return key != null && !key.isBlank();
    }

    String chat(String system, String user) {
        if (!enabled()) {
            return null;
        }
        String base = trimSlash(prop("DEEPSEEK_BASE_URL", "https://api.deepseek.com"));
        String model = prop("DEEPSEEK_MODEL", "deepseek-chat");
        String key = prop("DEEPSEEK_API_KEY");
        try {
            Map<String, Object> body = Map.of(
                    "model", model,
                    "temperature", 0.2,
                    "messages", List.of(
                            Map.of("role", "system", "content", system),
                            Map.of("role", "user", "content", user)
                    )
            );
            Map<String, Object> resp = webClientBuilder.build()
                    .post()
                    .uri(base + "/chat/completions")
                    .contentType(MediaType.APPLICATION_JSON)
                    .header("Authorization", "Bearer " + key)
                    .bodyValue(body)
                    .retrieve()
                    .bodyToMono(new ParameterizedTypeReference<Map<String, Object>>() {
                    })
                    .block();
            if (resp == null) {
                return null;
            }
            Object choices = resp.get("choices");
            if (!(choices instanceof List<?> list) || list.isEmpty()) {
                return null;
            }
            Object first = list.get(0);
            if (!(first instanceof Map<?, ?> choice)) {
                return null;
            }
            Object message = choice.get("message");
            if (!(message instanceof Map<?, ?> msg)) {
                return null;
            }
            Object content = msg.get("content");
            return content == null ? null : String.valueOf(content);
        } catch (Exception ex) {
            log.warn("turtle-soup llm failed: {}", ex.toString());
            return null;
        }
    }

    private static String prop(String key) {
        String env = System.getenv(key);
        if (env != null && !env.isBlank()) {
            return env.trim();
        }
        String sys = System.getProperty(key);
        return sys == null || sys.isBlank() ? null : sys.trim();
    }

    private static String prop(String key, String defaultValue) {
        String v = prop(key);
        return v == null ? defaultValue : v;
    }

    private static String trimSlash(String url) {
        if (url == null) {
            return "";
        }
        return url.endsWith("/") ? url.substring(0, url.length() - 1) : url;
    }
}
