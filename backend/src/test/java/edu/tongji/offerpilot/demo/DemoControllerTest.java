package edu.tongji.offerpilot.demo;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.closeTo;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import edu.tongji.offerpilot.shared.entity.ApplicationRecord;
import edu.tongji.offerpilot.shared.entity.ExperienceCard;
import edu.tongji.offerpilot.shared.entity.InterviewNote;
import edu.tongji.offerpilot.shared.entity.InterviewPrepPack;
import edu.tongji.offerpilot.shared.entity.JobPoolItem;
import edu.tongji.offerpilot.shared.entity.MatchReport;
import edu.tongji.offerpilot.shared.entity.StudentProfile;
import edu.tongji.offerpilot.shared.model.AiMode;
import edu.tongji.offerpilot.shared.model.ApplicationStage;
import edu.tongji.offerpilot.shared.model.ApplicationType;
import edu.tongji.offerpilot.shared.model.JobPoolSource;
import edu.tongji.offerpilot.shared.repository.ApplicationRepository;
import edu.tongji.offerpilot.shared.repository.AsyncJobRepository;
import edu.tongji.offerpilot.shared.repository.ExperienceCardRepository;
import edu.tongji.offerpilot.shared.repository.InterviewNoteRepository;
import edu.tongji.offerpilot.shared.repository.InterviewPrepPackRepository;
import edu.tongji.offerpilot.shared.repository.JobPoolItemRepository;
import edu.tongji.offerpilot.shared.repository.MatchReportRepository;
import edu.tongji.offerpilot.shared.repository.StageHistoryRepository;
import edu.tongji.offerpilot.shared.repository.StudentProfileRepository;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.actuate.observability.AutoConfigureObservability;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
@AutoConfigureObservability
@ActiveProfiles("test")
class DemoControllerTest {

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private ObjectMapper objectMapper;

	@Autowired
	private ExperienceCardRepository experienceCardRepository;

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

	@Autowired
	private StudentProfileRepository studentProfileRepository;

	@Autowired
	private JobPoolItemRepository jobPoolItemRepository;

	@BeforeEach
	void cleanUp() {
		interviewNoteRepository.deleteAll();
		prepPackRepository.deleteAll();
		matchReportRepository.deleteAll();
		stageHistoryRepository.deleteAll();
		asyncJobRepository.deleteAll();
		applicationRepository.deleteAll();
		experienceCardRepository.deleteAll();
		jobPoolItemRepository.deleteAll();
		studentProfileRepository.deleteAll();
	}

	@Test
	void seedLoadsCompleteDatasetIdempotentlyAndFeedsAnalytics() throws Exception {
		expectSeedCounts();

		assertThat(experienceCardRepository.count()).isEqualTo(6);
		assertThat(applicationRepository.count()).isEqualTo(5);
		assertThat(matchReportRepository.count()).isEqualTo(5);
		assertThat(prepPackRepository.count()).isEqualTo(3);
		assertThat(interviewNoteRepository.count()).isEqualTo(3);
		assertThat(stageHistoryRepository.count()).isEqualTo(11);
		assertThat(asyncJobRepository.count()).isZero();

		List<ApplicationRecord> applications = applicationRepository.findAll();
		Set<ApplicationStage> stages = applications.stream()
				.map(ApplicationRecord::getStage)
				.collect(Collectors.toSet());
		assertThat(stages).containsExactlyInAnyOrder(
				ApplicationStage.SAVED,
				ApplicationStage.APPLIED,
				ApplicationStage.ONLINE_ASSESSMENT,
				ApplicationStage.INTERVIEW_1,
				ApplicationStage.OFFER
		);
		assertThat(applications).anyMatch(app -> app.getApplicationType() == ApplicationType.GRAD_SCHOOL);
		assertThat(applications).anyMatch(app -> app.getApplicationType() == ApplicationType.INTERNSHIP);
		assertThat(applications).allSatisfy(app -> assertThat(app.getDescription().length()).isGreaterThanOrEqualTo(20));

		List<ExperienceCard> cards = experienceCardRepository.findAll();
		Set<Long> cardIds = cards.stream().map(ExperienceCard::getId).collect(Collectors.toSet());
		Map<Long, Set<String>> skillsByCardId = new HashMap<>();
		for (ExperienceCard card : cards) {
			skillsByCardId.put(card.getId(), readSkillSet(card.getSkillsJson()));
		}
		assertThat(cards).allSatisfy(card -> assertThat(card.getTitle()).isNotBlank());

		for (ApplicationRecord app : applications) {
			List<MatchReport> reports =
					matchReportRepository.findByApplicationIdOrderByGeneratedAtDescIdDesc(app.getId());
			assertThat(reports).hasSize(1);
			MatchReport report = reports.get(0);
			assertThat(report.getMatchScore()).isBetween(0, 100);
			assertThat(report.getAiMode()).isEqualTo(AiMode.FALLBACK);
			assertThat(report.getTailoredResumeMarkdown()).isNotBlank();
			JsonNode selectedIds = objectMapper.readTree(report.getSelectedCardIdsJson());
			assertThat(selectedIds.size()).isBetween(1, app.getTopN());
			Set<String> selectedSkills = new HashSet<>();
			for (JsonNode selectedId : selectedIds) {
				assertThat(cardIds).contains(selectedId.asLong());
				selectedSkills.addAll(skillsByCardId.getOrDefault(selectedId.asLong(), Set.of()));
			}
			assertThat(selectedIds.size()).isPositive();
			assertThat(selectedSkills)
					.as("matched skills for %s must come from the selected experience cards", app.getTargetTitle())
					.containsAll(readSkillSet(report.getMatchedSkillsJson()));
			assertThat(readSkillSet(report.getMissingSkillsJson()))
					.as("missing skills for %s must not already exist in the selected cards", app.getTargetTitle())
					.doesNotContainAnyElementsOf(selectedSkills);
		}

		List<InterviewPrepPack> packs = prepPackRepository.findAll();
		assertThat(packs).hasSize(3);
		for (InterviewPrepPack pack : packs) {
			assertThat(pack.getAiMode()).isEqualTo(AiMode.FALLBACK);
			JsonNode questions = objectMapper.readTree(pack.getQuestionsJson());
			assertThat(questions.size()).isBetween(5, 8);
			for (JsonNode question : questions) {
				assertThat(question.get("question").asText()).isNotBlank();
				assertThat(question.get("focusTopic").asText()).isNotBlank();
				assertThat(question.get("rationale").asText()).isNotBlank();
				assertThat(question.get("suggestedApproach").asText()).isNotBlank();
			}
		}

		List<InterviewNote> notes = interviewNoteRepository.findAll();
		assertThat(notes).hasSize(3);
		for (InterviewNote note : notes) {
			assertThat(objectMapper.readTree(note.getWeakTopicsJson()).size()).isPositive();
			assertThat(note.getSelfRating()).isBetween(1, 5);
		}

		mockMvc.perform(get("/api/analytics/funnel"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.totalApplications").value(5))
				.andExpect(jsonPath("$.averageMatchScore").value(closeTo(82.8, 0.001)))
				.andExpect(jsonPath("$.stages[0].stage").value("SAVED"))
				.andExpect(jsonPath("$.stages[0].reachedCount").value(5))
				.andExpect(jsonPath("$.stages[0].currentCount").value(1))
				.andExpect(jsonPath("$.stages[1].reachedCount").value(4))
				.andExpect(jsonPath("$.stages[1].currentCount").value(1))
				.andExpect(jsonPath("$.stages[1].stageConversionRate").value(closeTo(80.0, 0.001)))
				.andExpect(jsonPath("$.stages[2].reachedCount").value(3))
				.andExpect(jsonPath("$.stages[2].currentCount").value(1))
				.andExpect(jsonPath("$.stages[2].stageConversionRate").value(closeTo(75.0, 0.001)))
				.andExpect(jsonPath("$.stages[3].reachedCount").value(2))
				.andExpect(jsonPath("$.stages[3].currentCount").value(1))
				.andExpect(jsonPath("$.stages[3].stageConversionRate").value(closeTo(66.7, 0.001)))
				.andExpect(jsonPath("$.stages[4].reachedCount").value(1))
				.andExpect(jsonPath("$.stages[4].currentCount").value(0))
				.andExpect(jsonPath("$.stages[4].stageConversionRate").value(closeTo(50.0, 0.001)))
				.andExpect(jsonPath("$.stages[5].reachedCount").value(1))
				.andExpect(jsonPath("$.stages[5].currentCount").value(1))
				.andExpect(jsonPath("$.stages[5].stageConversionRate").value(closeTo(100.0, 0.001)))
				.andExpect(jsonPath("$.stages[6].reachedCount").value(0))
				.andExpect(jsonPath("$.stages[6].currentCount").value(0))
				.andExpect(jsonPath("$.stages[6].stageConversionRate").value(closeTo(0.0, 0.001)))
				.andExpect(jsonPath("$.topWeakTopics[0].topic").value("System Design"))
				.andExpect(jsonPath("$.topWeakTopics[0].count").value(2));

		expectSeedCounts();
		assertThat(experienceCardRepository.count()).isEqualTo(6);
		assertThat(applicationRepository.count()).isEqualTo(5);
		assertThat(matchReportRepository.count()).isEqualTo(5);
		assertThat(prepPackRepository.count()).isEqualTo(3);
		assertThat(interviewNoteRepository.count()).isEqualTo(3);
		assertThat(stageHistoryRepository.count()).isEqualTo(11);
	}

	@Test
	void seedReplacesPriorUserRecordsAndJobs() throws Exception {
		mockMvc.perform(post("/api/experiences").contentType(MediaType.APPLICATION_JSON)
						.content("{\"category\":\"PROJECT\",\"title\":\"Temporary Card\",\"summary\":\"Temporary user card.\"}"))
				.andExpect(status().isCreated());

		Map<String, Object> appRequest = Map.of(
				"applicationType", "JOB",
				"targetTitle", "Temporary Role",
				"organization", "Temporary Org",
				"description", "Temporary application description for reset verification."
		);
		mockMvc.perform(post("/api/applications").contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(appRequest)))
				.andExpect(status().isCreated());
		assertThat(applicationRepository.count()).isEqualTo(1);
		assertThat(asyncJobRepository.count()).isEqualTo(1);
		saveProfileAndPoolItem();

		expectSeedCounts();

		assertThat(experienceCardRepository.count()).isEqualTo(6);
		assertThat(applicationRepository.count()).isEqualTo(5);
		assertThat(interviewNoteRepository.count()).isEqualTo(3);
		assertThat(asyncJobRepository.count()).isZero();
		assertThat(studentProfileRepository.count()).isZero();
		assertThat(jobPoolItemRepository.count()).isZero();
		assertThat(applicationRepository.findAll())
				.noneMatch(app -> "Temporary Role".equals(app.getTargetTitle()));
	}

	@Test
	void resetClearsWorkspaceAndIsSafeWhenAlreadyEmpty() throws Exception {
		mockMvc.perform(post("/api/demo/reset"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.experienceCount").value(0))
				.andExpect(jsonPath("$.applicationCount").value(0))
				.andExpect(jsonPath("$.noteCount").value(0));

		expectSeedCounts();
		saveProfileAndPoolItem();

		mockMvc.perform(post("/api/demo/reset"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.experienceCount").value(0))
				.andExpect(jsonPath("$.applicationCount").value(0))
				.andExpect(jsonPath("$.noteCount").value(0));

		assertThat(experienceCardRepository.count()).isZero();
		assertThat(applicationRepository.count()).isZero();
		assertThat(stageHistoryRepository.count()).isZero();
		assertThat(matchReportRepository.count()).isZero();
		assertThat(prepPackRepository.count()).isZero();
		assertThat(interviewNoteRepository.count()).isZero();
		assertThat(asyncJobRepository.count()).isZero();
		assertThat(studentProfileRepository.count()).isZero();
		assertThat(jobPoolItemRepository.count()).isZero();
	}

	private void saveProfileAndPoolItem() {
		StudentProfile profile = new StudentProfile();
		profile.setWorkspaceId("default");
		profile.setFullName("Test Student");
		studentProfileRepository.saveAndFlush(profile);

		JobPoolItem item = new JobPoolItem();
		item.setWorkspaceId("default");
		item.setSource(JobPoolSource.CURATED_CHINA_CAMPUS);
		item.setExternalId("test-job-1");
		item.setTitle("Java Backend Intern");
		item.setOrganization("Example Tech");
		item.setCity("Shanghai");
		item.setApplicationType(ApplicationType.INTERNSHIP);
		item.setDescription("Build Spring Boot backend services with PostgreSQL and JMS.");
		item.setSkillsJson("[\"Java\"]");
		jobPoolItemRepository.saveAndFlush(item);
	}

	private void expectSeedCounts() throws Exception {
		mockMvc.perform(post("/api/demo/seed"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.experienceCount").value(6))
				.andExpect(jsonPath("$.applicationCount").value(5))
				.andExpect(jsonPath("$.noteCount").value(3));
	}

	private Set<String> readSkillSet(String json) throws Exception {
		Set<String> skills = new HashSet<>();
		for (JsonNode node : objectMapper.readTree(json)) {
			skills.add(node.asText().toLowerCase(Locale.ROOT));
		}
		return skills;
	}
}
