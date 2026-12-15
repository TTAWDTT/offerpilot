package edu.tongji.offerpilot.resume;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import edu.tongji.offerpilot.ai.AiGateway;
import edu.tongji.offerpilot.ai.AiOutcome;
import edu.tongji.offerpilot.ai.ResumeCardDraft;
import edu.tongji.offerpilot.ai.ResumeExtraction;
import edu.tongji.offerpilot.shared.entity.ExperienceCard;
import edu.tongji.offerpilot.shared.model.AiMode;
import edu.tongji.offerpilot.shared.repository.ExperienceCardRepository;
import edu.tongji.offerpilot.shared.util.JsonCodec;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

class ResumeParseProcessorTest {

	private final JsonCodec jsonCodec = new JsonCodec(new ObjectMapper());

	@Test
	void persistsValidDraftsAndSkipsInvalidOnes() {
		AiGateway aiGateway = mock(AiGateway.class);
		ExperienceCardRepository repository = mock(ExperienceCardRepository.class);
		when(repository.save(any(ExperienceCard.class))).thenAnswer(invocation -> invocation.getArgument(0));
		ResumeCardDraft valid = new ResumeCardDraft(
				"INTERNSHIP",
				"  Backend Intern  ",
				"Example Tech",
				null,
				"Built Java services.",
				List.of(" bullet one ", ""),
				List.of("java", "JAVA", "Spring Boot"));
		ResumeCardDraft invalid = new ResumeCardDraft("PROJECT", " ", null, null, " ", null, null);
		when(aiGateway.extractResume("resume text"))
				.thenReturn(new AiOutcome<>(new ResumeExtraction(List.of(valid, invalid)), AiMode.LLM));

		ResumeParseProcessor processor = new ResumeParseProcessor(aiGateway, repository, jsonCodec);
		ResumeParseProcessor.ResumeProcessingResult result = processor.process("default", "resume text");

		assertThat(result.aiMode()).isEqualTo(AiMode.LLM);
		assertThat(result.createdCount()).isEqualTo(1);
		ArgumentCaptor<ExperienceCard> captor = ArgumentCaptor.forClass(ExperienceCard.class);
		verify(repository).save(captor.capture());
		ExperienceCard saved = captor.getValue();
		assertThat(saved.getWorkspaceId()).isEqualTo("default");
		assertThat(saved.getTitle()).isEqualTo("Backend Intern");
		assertThat(saved.getCategory().name()).isEqualTo("INTERNSHIP");
		assertThat(jsonCodec.readStringList(saved.getHighlightsJson())).containsExactly("bullet one");
		assertThat(jsonCodec.readStringList(saved.getSkillsJson())).containsExactly("Java", "Spring Boot");
	}
}
