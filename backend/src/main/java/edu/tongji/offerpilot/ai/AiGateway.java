package edu.tongji.offerpilot.ai;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import edu.tongji.offerpilot.shared.entity.ApplicationRecord;
import edu.tongji.offerpilot.shared.entity.ExperienceCard;
import edu.tongji.offerpilot.shared.model.AiMode;
import io.micrometer.core.instrument.MeterRegistry;
import java.util.List;
import java.util.concurrent.TimeUnit;
import java.util.function.Supplier;
import org.springframework.stereotype.Service;

/**
 * Single gateway for every AI-assisted task. When no API key is configured, or when the
 * upstream call fails, the result is produced by the deterministic fallback engine and is
 * explicitly tagged with its true AiMode.
 */
@Service
public class AiGateway {

	private static final String SYSTEM_PROMPT = """
			You are an assistant for a university job-application workspace. Return only a strict JSON object.
			Do not use markdown fences, comments, or extra prose. Never invent companies, degrees, dates, or metrics.
			If a field is unknown, use null or an empty array.
			""";

	private final AiProperties properties;

	private final LlmClient llmClient;

	private final DeterministicFallbackEngine fallbackEngine;

	private final MeterRegistry meterRegistry;

	private final ObjectMapper objectMapper;

	public AiGateway(
			AiProperties properties,
			LlmClient llmClient,
			DeterministicFallbackEngine fallbackEngine,
			MeterRegistry meterRegistry,
			ObjectMapper objectMapper
	) {
		this.properties = properties;
		this.llmClient = llmClient;
		this.fallbackEngine = fallbackEngine;
		this.meterRegistry = meterRegistry;
		this.objectMapper = objectMapper;
	}

	public AiOutcome<ResumeExtraction> extractResume(String rawText) {
		String prompt = """
				Extract reusable experience cards from the resume text below.
				Return only JSON with this shape:
				{"cards":[{"category":"PROJECT|INTERNSHIP|COURSE|RESEARCH|AWARD","title":"...","organization":null,"timeframe":null,"summary":"...","highlights":["..."],"skills":["..."]}]}
				Use only facts explicitly present in the text. Each card needs a non-blank title and summary.
				Resume text:
				""" + (rawText == null ? "" : rawText);
		return execute(
				"resume_parse",
				() -> fallbackEngine.extractResume(rawText),
				() -> {
					ResumeExtraction extraction = parseJson(llmClient.completeJson(SYSTEM_PROMPT, prompt), ResumeExtraction.class);
					validateResumeExtraction(extraction);
					return extraction;
				});
	}

	public AiOutcome<RequirementExtraction> extractRequirements(String description) {
		String prompt = """
				Extract the required technical skills and significant keywords from the target description below.
				Return only JSON with this shape: {"skills":["..."],"keywords":["..."]}
				Use concise skill names such as "Java" or "Spring Boot". Do not add skills that are not implied by the text.
				Target description:
				""" + (description == null ? "" : description);
		return execute(
				"jd_match",
				() -> fallbackEngine.extractRequirements(description),
				() -> {
					RequirementExtraction extraction = parseJson(llmClient.completeJson(SYSTEM_PROMPT, prompt), RequirementExtraction.class);
					validateRequirementExtraction(extraction);
					return new RequirementExtraction(
							cleanList(extraction.skills()),
							cleanList(extraction.keywords()));
				});
	}

	public AiOutcome<List<InterviewQuestion>> generateInterviewQuestions(
			ApplicationRecord application,
			List<ExperienceCard> cards
	) {
		String applicationContext = "Target title: " + safe(application.getTargetTitle()) + "\n"
				+ "Organization: " + safe(application.getOrganization()) + "\n"
				+ "Description:\n" + TextUtil.truncate(safe(application.getDescription()), 4000);
		StringBuilder cardContext = new StringBuilder();
		for (ExperienceCard card : cards) {
			cardContext.append("- id=").append(card.getId())
					.append("; title=").append(safe(card.getTitle()))
					.append("; organization=").append(safe(card.getOrganization()))
					.append("; summary=").append(TextUtil.truncate(safe(card.getSummary()), 400))
					.append("; skills=").append(safe(card.getSkillsJson()))
					.append('\n');
		}
		String prompt = """
				Generate interview preparation questions for the application and selected experience cards below.
				Return only JSON with this shape:
				{"questions":[{"question":"...","focusTopic":"...","rationale":"...","suggestedApproach":"..."}]}
				Return 5 to 8 questions. Each question must be grounded only in the provided target description and cards.
				Application:
				""" + applicationContext + "\nSelected experience cards:\n" + cardContext;
		return execute(
				"interview_prep",
				() -> fallbackEngine.buildInterviewQuestions(application, cards),
				() -> {
					InterviewQuestionBatch batch = parseJson(
							llmClient.completeJson(SYSTEM_PROMPT, prompt), InterviewQuestionBatch.class);
					validateQuestions(batch);
					return batch.questions().stream()
							.map(question -> new InterviewQuestion(
									question.question().trim(),
									question.focusTopic().trim(),
									question.rationale().trim(),
									question.suggestedApproach().trim()))
							.toList();
				});
	}

	public AiMode configuredMode() {
		return properties.isLlmConfigured() ? AiMode.LLM : AiMode.FALLBACK;
	}

	public boolean usesLlmClient() {
		return properties.isLlmConfigured();
	}

	private <T> AiOutcome<T> execute(String task, Supplier<T> fallback, LlmAttempt<T> llmAttempt) {
		long startedAt = System.nanoTime();
		AiMode mode;
		T value;
		String fallbackReason = null;
		if (!properties.isLlmConfigured()) {
			value = fallback.get();
			mode = AiMode.FALLBACK;
			fallbackReason = "not_configured";
		} else {
			try {
				value = llmAttempt.call();
				mode = AiMode.LLM;
			} catch (Exception ex) {
				fallbackReason = ex instanceof AiCallException callException ? callException.getReason() : "error";
				value = fallback.get();
				mode = AiMode.FALLBACK;
			}
		}
		meterRegistry.timer("offerpilot.ai.duration", "task", task, "mode", mode.name())
				.record(System.nanoTime() - startedAt, TimeUnit.NANOSECONDS);
		if (mode == AiMode.FALLBACK) {
			meterRegistry.counter("offerpilot.ai.fallback", "task", task, "reason", fallbackReason).increment();
		}
		return new AiOutcome<>(value, mode);
	}

	private <T> T parseJson(String content, Class<T> type) {
		if (content == null || content.isBlank()) {
			throw new AiCallException("invalid_json", "LLM output was empty");
		}
		String cleaned = content.trim();
		if (cleaned.startsWith("```")) {
			int firstNewline = cleaned.indexOf('\n');
			if (firstNewline >= 0) {
				cleaned = cleaned.substring(firstNewline + 1);
			}
			int closingFence = cleaned.lastIndexOf("```");
			if (closingFence >= 0) {
				cleaned = cleaned.substring(0, closingFence);
			}
		}
		int firstBrace = cleaned.indexOf('{');
		int lastBrace = cleaned.lastIndexOf('}');
		if (firstBrace >= 0 && lastBrace > firstBrace) {
			cleaned = cleaned.substring(firstBrace, lastBrace + 1);
		}
		try {
			return objectMapper.readValue(cleaned, type);
		} catch (JsonProcessingException ex) {
			throw new AiCallException("invalid_json", "LLM output was not valid JSON", ex);
		}
	}

	private void validateResumeExtraction(ResumeExtraction extraction) {
		if (extraction == null || extraction.cards() == null || extraction.cards().isEmpty()) {
			throw new AiCallException("invalid_payload", "LLM resume output contained no cards");
		}
		boolean hasUsableCard = extraction.cards().stream()
				.anyMatch(card -> card != null
						&& card.title() != null && !card.title().isBlank()
						&& card.summary() != null && !card.summary().isBlank());
		if (!hasUsableCard) {
			throw new AiCallException("invalid_payload", "LLM resume output contained no usable card");
		}
	}

	private void validateRequirementExtraction(RequirementExtraction extraction) {
		if (extraction == null || extraction.skills() == null || extraction.keywords() == null) {
			throw new AiCallException("invalid_payload", "LLM requirement output was incomplete");
		}
	}

	private void validateQuestions(InterviewQuestionBatch batch) {
		if (batch == null || batch.questions() == null
				|| batch.questions().size() < 5 || batch.questions().size() > 8) {
			throw new AiCallException("invalid_payload", "LLM interview output had an invalid question count");
		}
		boolean valid = batch.questions().stream().allMatch(question -> question != null
				&& hasText(question.question())
				&& hasText(question.focusTopic())
				&& hasText(question.rationale())
				&& hasText(question.suggestedApproach()));
		if (!valid) {
			throw new AiCallException("invalid_payload", "LLM interview output had an incomplete question");
		}
	}

	private static List<String> cleanList(List<String> values) {
		if (values == null) {
			return List.of();
		}
		return values.stream().filter(value -> value != null && !value.isBlank()).map(String::trim).toList();
	}

	private static boolean hasText(String value) {
		return value != null && !value.isBlank();
	}

	private static String safe(String value) {
		return value == null ? "" : value;
	}

	@FunctionalInterface
	private interface LlmAttempt<T> {

		T call() throws Exception;
	}
}
