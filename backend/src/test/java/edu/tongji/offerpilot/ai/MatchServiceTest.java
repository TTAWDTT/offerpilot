package edu.tongji.offerpilot.ai;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import edu.tongji.offerpilot.shared.entity.ApplicationRecord;
import edu.tongji.offerpilot.shared.entity.ExperienceCard;
import edu.tongji.offerpilot.shared.entity.MatchReport;
import edu.tongji.offerpilot.shared.error.BadRequestException;
import edu.tongji.offerpilot.shared.model.AiMode;
import edu.tongji.offerpilot.shared.model.ApplicationStage;
import edu.tongji.offerpilot.shared.model.ExperienceCategory;
import edu.tongji.offerpilot.shared.repository.ApplicationRepository;
import edu.tongji.offerpilot.shared.repository.ExperienceCardRepository;
import edu.tongji.offerpilot.shared.repository.MatchReportRepository;
import edu.tongji.offerpilot.shared.repository.StudentProfileRepository;
import edu.tongji.offerpilot.shared.util.JsonCodec;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class MatchServiceTest {

	private final ObjectMapper objectMapper = new ObjectMapper();

	private final JsonCodec jsonCodec = new JsonCodec(objectMapper);

	private final ApplicationRepository applicationRepository = mock(ApplicationRepository.class);

	private final ExperienceCardRepository experienceCardRepository = mock(ExperienceCardRepository.class);

	private final StudentProfileRepository studentProfileRepository = mock(StudentProfileRepository.class);

	private final MatchReportRepository matchReportRepository = mock(MatchReportRepository.class);

	private final AiGateway aiGateway = mock(AiGateway.class);

	private MatchService matchService;

	@BeforeEach
	void setUp() {
		when(matchReportRepository.save(any(MatchReport.class))).thenAnswer(invocation -> invocation.getArgument(0));
		when(studentProfileRepository.findById(anyString())).thenReturn(Optional.empty());
		matchService = new MatchService(
				applicationRepository,
				experienceCardRepository,
				studentProfileRepository,
				matchReportRepository,
				aiGateway,
				new TailoredResumeBuilder(jsonCodec),
				jsonCodec);
	}

	@Test
	void roundsHalfUpToCoveragePercentageAndSelectsTopCards() {
		ApplicationRecord application = application(1L);
		when(applicationRepository.findById(1L)).thenReturn(Optional.of(application));
		ExperienceCard card = card(10L, List.of("Skill1"), OffsetDateTime.now(ZoneOffset.UTC));
		when(experienceCardRepository.findByWorkspaceIdOrderByUpdatedAtDescIdDesc("default"))
				.thenReturn(List.of(card));
		List<String> requiredSkills = List.of("Skill1", "Skill2", "Skill3", "Skill4",
				"Skill5", "Skill6", "Skill7", "Skill8");
		when(aiGateway.extractRequirements(application.getDescription()))
				.thenReturn(new AiOutcome<>(new RequirementExtraction(requiredSkills, List.of()), AiMode.FALLBACK));

		MatchReport report = matchService.generateForApplication(1L, 3);

		assertThat(report.getMatchScore()).isEqualTo(13);
		assertThat(jsonCodec.readStringList(report.getMatchedSkillsJson())).containsExactly("Skill1");
		assertThat(jsonCodec.readStringList(report.getMissingSkillsJson())).hasSize(7);
		assertThat(jsonCodec.readLongList(report.getSelectedCardIdsJson())).containsExactly(10L);
		assertThat(report.getTailoredResumeMarkdown()).contains(card.getTitle(), card.getSummary());
		assertThat(report.getAiMode()).isEqualTo(AiMode.FALLBACK);
	}

	@Test
	void emptyLibraryReturnsZeroScoreGuidanceAndAllMissingSkills() {
		ApplicationRecord application = application(2L);
		when(applicationRepository.findById(2L)).thenReturn(Optional.of(application));
		when(experienceCardRepository.findByWorkspaceIdOrderByUpdatedAtDescIdDesc("default"))
				.thenReturn(List.of());
		when(aiGateway.extractRequirements(application.getDescription()))
				.thenReturn(new AiOutcome<>(new RequirementExtraction(List.of("Java", "SQL"), List.of()), AiMode.FALLBACK));

		MatchReport report = matchService.generateForApplication(2L, 3);

		assertThat(report.getMatchScore()).isZero();
		assertThat(jsonCodec.readLongList(report.getSelectedCardIdsJson())).isEmpty();
		assertThat(jsonCodec.readStringList(report.getMissingSkillsJson())).containsExactly("Java", "SQL");
		assertThat(report.getTailoredResumeMarkdown()).contains("No experience cards are available yet");
	}

	@Test
	void limitsSelectedCardsByTopN() {
		ApplicationRecord application = application(3L);
		when(applicationRepository.findById(3L)).thenReturn(Optional.of(application));
		OffsetDateTime now = OffsetDateTime.now(ZoneOffset.UTC);
		List<ExperienceCard> cards = List.of(
				card(20L, List.of("Java"), now.minusMinutes(1)),
				card(21L, List.of("Java"), now),
				card(22L, List.of("SQL"), now.minusMinutes(2)));
		when(experienceCardRepository.findByWorkspaceIdOrderByUpdatedAtDescIdDesc("default")).thenReturn(cards);
		when(aiGateway.extractRequirements(application.getDescription()))
				.thenReturn(new AiOutcome<>(new RequirementExtraction(List.of("Java"), List.of()), AiMode.FALLBACK));

		MatchReport report = matchService.generateForApplication(3L, 2);

		assertThat(jsonCodec.readLongList(report.getSelectedCardIdsJson())).hasSize(2).contains(21L);
	}

	@Test
	void rejectsOutOfRangeTopNBeforeLoadingApplication() {
		assertThatThrownBy(() -> matchService.generateForApplication(1L, 0))
				.isInstanceOf(BadRequestException.class);
		verifyNoInteractions(applicationRepository, matchReportRepository);
	}

	private ApplicationRecord application(long id) {
		ApplicationRecord application = new ApplicationRecord();
		application.setId(id);
		application.setWorkspaceId("default");
		application.setApplicationType(edu.tongji.offerpilot.shared.model.ApplicationType.INTERNSHIP);
		application.setTargetTitle("Java Backend Intern");
		application.setOrganization("Example Tech");
		application.setDescription("Build Java and SQL services for a campus platform.");
		application.setStage(ApplicationStage.SAVED);
		application.setTopN(3);
		return application;
	}

	private ExperienceCard card(long id, List<String> skills, OffsetDateTime updatedAt) {
		ExperienceCard card = new ExperienceCard();
		card.setId(id);
		card.setWorkspaceId("default");
		card.setCategory(ExperienceCategory.PROJECT);
		card.setTitle("Project " + id);
		card.setSummary("Summary for project " + id);
		card.setHighlightsJson("[]");
		card.setSkillsJson(jsonCodec.toJson(skills));
		card.setUpdatedAt(updatedAt);
		return card;
	}
}
