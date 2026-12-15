package edu.tongji.offerpilot.ai;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.HttpTimeoutException;
import java.time.Duration;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.stereotype.Component;

@Component
public class OpenAiCompatibleClient implements LlmClient {
	private static final Logger LOG = LoggerFactory.getLogger(OpenAiCompatibleClient.class);

	private final AiProperties properties;

	private final ObjectMapper objectMapper;

	public OpenAiCompatibleClient(AiProperties properties, ObjectMapper objectMapper) {
		this.properties = properties;
		this.objectMapper = objectMapper;
	}

	@Override
	public String completeJson(String systemPrompt, String userPrompt) {
		long timeoutMs = Math.max(100L, properties.getTimeoutMs());
		ObjectNode payload = objectMapper.createObjectNode();
		payload.put("model", properties.getModel());
		payload.put("temperature", 0);
		if (properties.getModel().startsWith("opencode-go/deepseek-")) {
			payload.put("reasoning_effort", "low");
			payload.putObject("response_format").put("type", "json_object");
		}
		ArrayNode messages = payload.putArray("messages");
		ObjectNode system = messages.addObject();
		system.put("role", "system");
		system.put("content", systemPrompt);
		ObjectNode user = messages.addObject();
		user.put("role", "user");
		user.put("content", userPrompt);

		String baseUrl = properties.getBaseUrl() == null ? "" : properties.getBaseUrl().trim();
		while (baseUrl.endsWith("/")) {
			baseUrl = baseUrl.substring(0, baseUrl.length() - 1);
		}
		URI uri = URI.create(baseUrl + "/chat/completions");

		HttpClient client = HttpClient.newBuilder()
				.connectTimeout(Duration.ofMillis(timeoutMs))
				.build();
		HttpRequest.Builder requestBuilder = HttpRequest.newBuilder(uri)
				.timeout(Duration.ofMillis(timeoutMs))
				.header("Content-Type", "application/json")
				.POST(HttpRequest.BodyPublishers.ofString(writeJson(payload)));
		if (properties.isLlmConfigured()) {
			requestBuilder.header("Authorization", "Bearer " + properties.getApiKey());
		}

		HttpResponse<String> response;
		try {
			response = client.send(requestBuilder.build(), HttpResponse.BodyHandlers.ofString());
		} catch (HttpTimeoutException ex) {
			throw new AiCallException("timeout", "LLM request timed out", ex);
		} catch (InterruptedException ex) {
			Thread.currentThread().interrupt();
			throw new AiCallException("timeout", "LLM request was interrupted", ex);
		} catch (IOException ex) {
			throw new AiCallException("http_error", "LLM request failed", ex);
		}

		if (response.statusCode() < 200 || response.statusCode() >= 300) {
			throw new AiCallException("http_error", "LLM upstream returned HTTP " + response.statusCode());
		}
		return extractContent(response.body());
	}

	private String writeJson(ObjectNode payload) {
		try {
			return objectMapper.writeValueAsString(payload);
		} catch (JsonProcessingException ex) {
			throw new AiCallException("error", "Could not serialize LLM request", ex);
		}
	}

	private String extractContent(String responseBody) {
		try {
			JsonNode root = objectMapper.readTree(responseBody);
			JsonNode choice = root.path("choices").path(0);
			JsonNode contentNode = choice.path("message").path("content");
			String content = contentNode.isTextual() ? contentNode.asText() : null;
			if (content == null || content.isBlank() || !"stop".equals(choice.path("finish_reason").asText("stop"))) {
				throw new AiCallException("invalid_response", "LLM response did not contain message content");
			}
			JsonNode usage = root.path("usage");
			LOG.info("Model response task={} model={} request={} finish={} input={} output={} billing={}",
					MDC.get("offerpilot.task"), root.path("model").asText("unknown"), root.path("id").asText("unknown"),
					choice.path("finish_reason").asText("unknown"), usage.path("prompt_tokens").asText("unknown"),
					usage.path("completion_tokens").asText("unknown"),
					usage.path("opencode").path("billing_source").asText("unknown"));
			return content;
		} catch (JsonProcessingException ex) {
			throw new AiCallException("invalid_response", "LLM response was not valid JSON", ex);
		}
	}
}
