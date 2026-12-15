package edu.tongji.offerpilot.ai;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import edu.tongji.offerpilot.shared.entity.ApplicationRecord;
import edu.tongji.offerpilot.shared.entity.ExperienceCard;
import edu.tongji.offerpilot.shared.model.AiMode;
import edu.tongji.offerpilot.shared.model.ExperienceCategory;
import edu.tongji.offerpilot.shared.util.JsonCodec;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import java.util.List;
import org.junit.jupiter.api.Test;

class AiGatewayTest {

	private final ObjectMapper objectMapper = new ObjectMapper();

	private final JsonCodec jsonCodec = new JsonCodec(objectMapper);

	private final DeterministicFallbackEngine fallbackEngine = new DeterministicFallbackEngine(jsonCodec);

	private AiGateway gateway(AiProperties properties, LlmClient llmClient) {
		return new AiGateway(properties, llmClient, fallbackEngine, new SimpleMeterRegistry(), objectMapper);
	}

	private AiProperties configuredProperties() {
		AiProperties properties = new AiProperties();
		properties.setApiKey("test-key");
		properties.setTimeoutMs(1000L);
		return properties;
	}

	@Test
	void usesFallbackWithoutCallingLlmWhenApiKeyIsBlank() {
		AiProperties properties = new AiProperties();
		LlmClient llmClient = mock(LlmClient.class);
		AiGateway gateway = gateway(properties, llmClient);

		AiOutcome<RequirementExtraction> outcome = gateway.extractRequirements(
				"Build Java backend services with Spring Boot, JMS and Redis.");

		assertThat(outcome.mode()).isEqualTo(AiMode.FALLBACK);
		assertThat(outcome.value().skills()).contains("Java", "Spring Boot", "JMS", "Redis");
		verifyNoInteractions(llmClient);
		assertThat(gateway.configuredMode()).isEqualTo(AiMode.FALLBACK);
	}

	@Test
	void usesLlmWhenConfiguredAndResponseIsValid() {
		LlmClient llmClient = mock(LlmClient.class);
		when(llmClient.completeJson(anyString(), anyString()))
				.thenReturn("{\"skills\":[\"Java\",\"Kotlin\"],\"keywords\":[\"backend\"]}");
		AiGateway gateway = gateway(configuredProperties(), llmClient);

		AiOutcome<RequirementExtraction> outcome = gateway.extractRequirements("Java and Kotlin role.");

		assertThat(outcome.mode()).isEqualTo(AiMode.LLM);
		assertThat(outcome.value().skills()).containsExactly("Java", "Kotlin");
		assertThat(outcome.value().keywords()).containsExactly("backend");
		verify(llmClient).completeJson(anyString(), anyString());
		assertThat(gateway.configuredMode()).isEqualTo(AiMode.LLM);
	}

	@Test
	void fallsBackWhenLlmReturnsMalformedJson() {
		LlmClient llmClient = mock(LlmClient.class);
		when(llmClient.completeJson(anyString(), anyString())).thenReturn("not-json");
		AiGateway gateway = gateway(configuredProperties(), llmClient);

		AiOutcome<RequirementExtraction> outcome = gateway.extractRequirements("We need Java and SQL.");

		assertThat(outcome.mode()).isEqualTo(AiMode.FALLBACK);
		assertThat(outcome.value().skills()).contains("Java", "SQL");
	}

	@Test
	void fallsBackWhenLlmTimesOut() {
		LlmClient llmClient = mock(LlmClient.class);
		when(llmClient.completeJson(anyString(), anyString()))
				.thenThrow(new AiCallException("timeout", "timeout"));
		AiGateway gateway = gateway(configuredProperties(), llmClient);

		AiOutcome<RequirementExtraction> outcome = gateway.extractRequirements("We need Java and SQL.");

		assertThat(outcome.mode()).isEqualTo(AiMode.FALLBACK);
		assertThat(outcome.value().skills()).contains("Java", "SQL");
	}

	@Test
	void fallsBackWhenLlmResumeOutputHasNoUsableCard() {
		LlmClient llmClient = mock(LlmClient.class);
		when(llmClient.completeJson(anyString(), anyString())).thenReturn("{\"cards\":[]}");
		AiGateway gateway = gateway(configuredProperties(), llmClient);

		AiOutcome<ResumeExtraction> outcome = gateway.extractResume(
				"Java Internship at Example Tech\n- Built Spring Boot services handling 100 requests per second.");

		assertThat(outcome.mode()).isEqualTo(AiMode.FALLBACK);
		assertThat(outcome.value().cards()).isNotEmpty();
		assertThat(outcome.value().cards().get(0).title()).isNotBlank();
		assertThat(outcome.value().cards().get(0).summary()).isNotBlank();
	}

	@Test
	void fallsBackWhenLlmInterviewQuestionsAreTooFew() {
		LlmClient llmClient = mock(LlmClient.class);
		when(llmClient.completeJson(anyString(), anyString())).thenReturn("""
				{"questions":[
				  {"question":"Q1","focusTopic":"A","rationale":"R","suggestedApproach":"S"},
				  {"question":"Q2","focusTopic":"A","rationale":"R","suggestedApproach":"S"},
				  {"question":"Q3","focusTopic":"A","rationale":"R","suggestedApproach":"S"},
				  {"question":"Q4","focusTopic":"A","rationale":"R","suggestedApproach":"S"}
				]}
				""");
		AiGateway gateway = gateway(configuredProperties(), llmClient);

		AiOutcome<List<InterviewQuestion>> outcome = gateway.generateInterviewQuestions(
				sampleApplication(), List.of(sampleCard()));

		assertThat(outcome.mode()).isEqualTo(AiMode.FALLBACK);
		assertThat(outcome.value()).hasSizeBetween(5, 8);
		assertThat(outcome.value()).allSatisfy(question -> {
			assertThat(question.question()).isNotBlank();
			assertThat(question.focusTopic()).isNotBlank();
			assertThat(question.rationale()).isNotBlank();
			assertThat(question.suggestedApproach()).isNotBlank();
		});
	}

	private ApplicationRecord sampleApplication() {
		ApplicationRecord application = new ApplicationRecord();
		application.setWorkspaceId("default");
		application.setTargetTitle("Java Backend Intern");
		application.setOrganization("Example Tech");
		application.setDescription("Build reliable Java and Spring Boot services with JMS and SQL.");
		return application;
	}

	private ExperienceCard sampleCard() {
		ExperienceCard card = new ExperienceCard();
		card.setId(1L);
		card.setWorkspaceId("default");
		card.setCategory(ExperienceCategory.PROJECT);
		card.setTitle("OfferPilot Backend");
		card.setSummary("Implemented asynchronous JMS pipelines with Spring Boot.");
		card.setSkillsJson(jsonCodec.toJson(List.of("Java", "Spring Boot", "JMS")));
		return card;
	}
}
