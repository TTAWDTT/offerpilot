package edu.tongji.offerpilot.analytics;

import static org.hamcrest.Matchers.closeTo;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import edu.tongji.offerpilot.shared.entity.ApplicationRecord;
import edu.tongji.offerpilot.shared.entity.InterviewNote;
import edu.tongji.offerpilot.shared.entity.MatchReport;
import edu.tongji.offerpilot.shared.entity.StageHistory;
import edu.tongji.offerpilot.shared.model.AiMode;
import edu.tongji.offerpilot.shared.model.ApplicationStage;
import edu.tongji.offerpilot.shared.model.ApplicationType;
import edu.tongji.offerpilot.shared.repository.ApplicationRepository;
import edu.tongji.offerpilot.shared.repository.AsyncJobRepository;
import edu.tongji.offerpilot.shared.repository.InterviewNoteRepository;
import edu.tongji.offerpilot.shared.repository.InterviewPrepPackRepository;
import edu.tongji.offerpilot.shared.repository.MatchReportRepository;
import edu.tongji.offerpilot.shared.repository.StageHistoryRepository;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.actuate.observability.AutoConfigureObservability;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
@AutoConfigureObservability
@ActiveProfiles("test")
class AnalyticsControllerTest {

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private ObjectMapper objectMapper;

	@Autowired
	private ApplicationRepository applicationRepository;

	@Autowired
	private StageHistoryRepository stageHistoryRepository;

	@Autowired
	private MatchReportRepository matchReportRepository;

	@Autowired
	private InterviewPrepPackRepository prepPackRepository;

	@Autowired
	private InterviewNoteRepository interviewNoteRepository;

	@Autowired
	private AsyncJobRepository asyncJobRepository;

	@BeforeEach
	void cleanUp() {
		interviewNoteRepository.deleteAll();
		prepPackRepository.deleteAll();
		matchReportRepository.deleteAll();
		stageHistoryRepository.deleteAll();
		asyncJobRepository.deleteAll();
		applicationRepository.deleteAll();
	}

	@Test
	void emptyWorkspaceReturnsZeroSafeMetrics() throws Exception {
		String body = mockMvc.perform(get("/api/analytics/funnel"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.totalApplications").value(0))
				.andExpect(jsonPath("$.averageMatchScore").value(0.0))
				.andExpect(jsonPath("$.stages", hasSize(7)))
				.andExpect(jsonPath("$.topWeakTopics", hasSize(0)))
				.andReturn().getResponse().getContentAsString();

		JsonNode root = objectMapper.readTree(body);
		for (JsonNode stage : root.get("stages")) {
			org.assertj.core.api.Assertions.assertThat(stage.get("reachedCount").asInt()).isZero();
			org.assertj.core.api.Assertions.assertThat(stage.get("currentCount").asInt()).isZero();
			org.assertj.core.api.Assertions.assertThat(stage.get("stageConversionRate").asDouble()).isEqualTo(0.0);
		}
		org.assertj.core.api.Assertions.assertThat(body).doesNotContain("NaN").doesNotContain("Infinity");
	}

	@Test
	void funnelComputesCumulativeReachDistributionConversionsAverageAndWeakTopics() throws Exception {
		ApplicationRecord a = saveApplication(ApplicationStage.INTERVIEW_1, "Role A");
		ApplicationRecord b = saveApplication(ApplicationStage.INTERVIEW_1, "Role B");
		ApplicationRecord c = saveApplication(ApplicationStage.REJECTED, "Role C");
		ApplicationRecord d = saveApplication(ApplicationStage.SAVED, "Role D");

		saveHistory(a.getId(), ApplicationStage.SAVED, ApplicationStage.APPLIED);
		saveHistory(a.getId(), ApplicationStage.APPLIED, ApplicationStage.ONLINE_ASSESSMENT);
		saveHistory(a.getId(), ApplicationStage.ONLINE_ASSESSMENT, ApplicationStage.INTERVIEW_1);
		saveHistory(b.getId(), ApplicationStage.APPLIED, ApplicationStage.INTERVIEW_1);
		saveHistory(c.getId(), ApplicationStage.SAVED, ApplicationStage.APPLIED);
		saveHistory(c.getId(), ApplicationStage.APPLIED, ApplicationStage.REJECTED);

		saveMatchReport(a.getId(), 40, OffsetDateTime.of(2026, 3, 1, 9, 0, 0, 0, ZoneOffset.UTC));
		saveMatchReport(a.getId(), 90, OffsetDateTime.of(2026, 3, 2, 9, 0, 0, 0, ZoneOffset.UTC));
		saveMatchReport(b.getId(), 80, OffsetDateTime.of(2026, 3, 2, 9, 0, 0, 0, ZoneOffset.UTC));

		saveNote(a.getId(), "[\"SQL\",\"System Design\"]", OffsetDateTime.of(2026, 3, 3, 9, 0, 0, 0, ZoneOffset.UTC));
		saveNote(b.getId(), "[\"sql\",\"Java\"]", OffsetDateTime.of(2026, 3, 2, 12, 0, 0, 0, ZoneOffset.UTC));
		saveNote(c.getId(), "[\"Java\"]", OffsetDateTime.of(2026, 3, 1, 12, 0, 0, 0, ZoneOffset.UTC));

		mockMvc.perform(get("/api/analytics/funnel"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.totalApplications").value(4))
				.andExpect(jsonPath("$.averageMatchScore").value(closeTo(85.0, 0.001)))
				.andExpect(jsonPath("$.stages", hasSize(7)))
				.andExpect(jsonPath("$.stages[0].stage").value("SAVED"))
				.andExpect(jsonPath("$.stages[0].reachedCount").value(3))
				.andExpect(jsonPath("$.stages[0].currentCount").value(1))
				.andExpect(jsonPath("$.stages[0].stageConversionRate").value(closeTo(75.0, 0.001)))
				.andExpect(jsonPath("$.stages[1].stage").value("APPLIED"))
				.andExpect(jsonPath("$.stages[1].reachedCount").value(3))
				.andExpect(jsonPath("$.stages[1].currentCount").value(0))
				.andExpect(jsonPath("$.stages[1].stageConversionRate").value(closeTo(66.7, 0.001)))
				.andExpect(jsonPath("$.stages[2].stage").value("ONLINE_ASSESSMENT"))
				.andExpect(jsonPath("$.stages[2].reachedCount").value(1))
				.andExpect(jsonPath("$.stages[2].currentCount").value(0))
				.andExpect(jsonPath("$.stages[2].stageConversionRate").value(closeTo(33.3, 0.001)))
				.andExpect(jsonPath("$.stages[3].stage").value("INTERVIEW_1"))
				.andExpect(jsonPath("$.stages[3].reachedCount").value(2))
				.andExpect(jsonPath("$.stages[3].currentCount").value(2))
				.andExpect(jsonPath("$.stages[3].stageConversionRate").value(closeTo(100.0, 0.001)))
				.andExpect(jsonPath("$.stages[4].stage").value("INTERVIEW_2"))
				.andExpect(jsonPath("$.stages[4].reachedCount").value(0))
				.andExpect(jsonPath("$.stages[4].currentCount").value(0))
				.andExpect(jsonPath("$.stages[4].stageConversionRate").value(closeTo(0.0, 0.001)))
				.andExpect(jsonPath("$.stages[5].stage").value("OFFER"))
				.andExpect(jsonPath("$.stages[5].reachedCount").value(0))
				.andExpect(jsonPath("$.stages[5].stageConversionRate").value(closeTo(0.0, 0.001)))
				.andExpect(jsonPath("$.stages[6].stage").value("REJECTED"))
				.andExpect(jsonPath("$.stages[6].reachedCount").value(1))
				.andExpect(jsonPath("$.stages[6].currentCount").value(1))
				.andExpect(jsonPath("$.stages[6].stageConversionRate").value(closeTo(0.0, 0.001)))
				.andExpect(jsonPath("$.topWeakTopics", hasSize(3)))
				.andExpect(jsonPath("$.topWeakTopics[0].topic").value("Java"))
				.andExpect(jsonPath("$.topWeakTopics[0].count").value(2))
				.andExpect(jsonPath("$.topWeakTopics[1].topic").value("SQL"))
				.andExpect(jsonPath("$.topWeakTopics[1].count").value(2))
				.andExpect(jsonPath("$.topWeakTopics[2].topic").value("System Design"))
				.andExpect(jsonPath("$.topWeakTopics[2].count").value(1));

		org.assertj.core.api.Assertions.assertThat(a.getId()).isNotNull();
		org.assertj.core.api.Assertions.assertThat(d.getId()).isNotNull();
	}

	@Test
	void repeatVisitsToStageAreCountedOncePerApplication() throws Exception {
		ApplicationRecord app = saveApplication(ApplicationStage.APPLIED, "Revisit Role");
		saveHistory(app.getId(), ApplicationStage.SAVED, ApplicationStage.APPLIED);
		saveHistory(app.getId(), ApplicationStage.APPLIED, ApplicationStage.SAVED);
		saveHistory(app.getId(), ApplicationStage.SAVED, ApplicationStage.APPLIED);

		mockMvc.perform(get("/api/analytics/funnel"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.totalApplications").value(1))
				.andExpect(jsonPath("$.stages[0].reachedCount").value(1))
				.andExpect(jsonPath("$.stages[0].currentCount").value(0))
				.andExpect(jsonPath("$.stages[1].reachedCount").value(1))
				.andExpect(jsonPath("$.stages[1].currentCount").value(1))
				.andExpect(jsonPath("$.stages[1].stageConversionRate").value(closeTo(100.0, 0.001)))
				.andExpect(jsonPath("$.topWeakTopics", hasSize(0)));
	}

	private ApplicationRecord saveApplication(ApplicationStage stage, String title) {
		ApplicationRecord app = new ApplicationRecord();
		app.setWorkspaceId("default");
		app.setApplicationType(ApplicationType.INTERNSHIP);
		app.setTargetTitle(title);
		app.setOrganization("Example Tech");
		app.setDescription("Build backend services with Java, Spring Boot, SQL, and JMS queues.");
		app.setStage(stage);
		app.setTopN(3);
		app.setCreatedAt(OffsetDateTime.now(ZoneOffset.UTC));
		app.setUpdatedAt(OffsetDateTime.now(ZoneOffset.UTC));
		return applicationRepository.saveAndFlush(app);
	}

	private void saveHistory(Long applicationId, ApplicationStage from, ApplicationStage to) {
		StageHistory history = new StageHistory();
		history.setApplicationId(applicationId);
		history.setFromStage(from);
		history.setToStage(to);
		history.setChangedAt(OffsetDateTime.now(ZoneOffset.UTC));
		stageHistoryRepository.saveAndFlush(history);
	}

	private void saveMatchReport(Long applicationId, int score, OffsetDateTime generatedAt) {
		MatchReport report = new MatchReport();
		report.setApplicationId(applicationId);
		report.setMatchScore(score);
		report.setMatchedSkillsJson("[]");
		report.setMissingSkillsJson("[]");
		report.setSelectedCardIdsJson("[]");
		report.setTailoredResumeMarkdown("# Resume");
		report.setAiMode(AiMode.FALLBACK);
		report.setGeneratedAt(generatedAt);
		matchReportRepository.saveAndFlush(report);
	}

	private void saveNote(Long applicationId, String weakTopicsJson, OffsetDateTime createdAt) {
		InterviewNote note = new InterviewNote();
		note.setApplicationId(applicationId);
		note.setRoundName("Round");
		note.setNotes("Interview retrospective notes.");
		note.setWeakTopicsJson(weakTopicsJson);
		note.setSelfRating(3);
		note.setCreatedAt(createdAt);
		interviewNoteRepository.saveAndFlush(note);
	}
}
