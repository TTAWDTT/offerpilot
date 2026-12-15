package edu.tongji.offerpilot.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import edu.tongji.offerpilot.shared.entity.ApplicationRecord;
import edu.tongji.offerpilot.shared.entity.AsyncJob;
import edu.tongji.offerpilot.shared.entity.InterviewNote;
import edu.tongji.offerpilot.shared.entity.InterviewPrepPack;
import edu.tongji.offerpilot.shared.entity.MatchReport;
import edu.tongji.offerpilot.shared.entity.StageHistory;
import edu.tongji.offerpilot.shared.model.AiMode;
import edu.tongji.offerpilot.shared.model.ApplicationStage;
import edu.tongji.offerpilot.shared.model.ApplicationType;
import edu.tongji.offerpilot.shared.model.AsyncJobType;
import edu.tongji.offerpilot.shared.repository.ApplicationRepository;
import edu.tongji.offerpilot.shared.repository.AsyncJobRepository;
import edu.tongji.offerpilot.shared.repository.ExperienceCardRepository;
import edu.tongji.offerpilot.shared.repository.InterviewNoteRepository;
import edu.tongji.offerpilot.shared.repository.InterviewPrepPackRepository;
import edu.tongji.offerpilot.shared.repository.MatchReportRepository;
import edu.tongji.offerpilot.shared.repository.StageHistoryRepository;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.actuate.observability.AutoConfigureObservability;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

@SpringBootTest
@AutoConfigureMockMvc
@AutoConfigureObservability
@ActiveProfiles("test")
class ApplicationControllerTest {

	private static final String VALID_DESCRIPTION =
			"Build Spring Boot microservices with PostgreSQL and Jakarta JMS queues.";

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

	@Autowired
	private ExperienceCardRepository experienceCardRepository;

	@BeforeEach
	void cleanUp() {
		interviewNoteRepository.deleteAll();
		prepPackRepository.deleteAll();
		matchReportRepository.deleteAll();
		stageHistoryRepository.deleteAll();
		asyncJobRepository.deleteAll();
		applicationRepository.deleteAll();
		experienceCardRepository.deleteAll();
	}

	@Test
	void createApplicationStartsWithSavedStageAndQueuesJdMatchJob() throws Exception {
		String body = """
				{
				  "applicationType": "INTERNSHIP",
				  "targetTitle": "  Java Backend Intern  ",
				  "organization": "  Example Tech  ",
				  "description": "  %s  "
				}
				""".formatted(VALID_DESCRIPTION);

		MvcResult result = mockMvc.perform(post("/api/applications")
						.contentType(MediaType.APPLICATION_JSON).content(body))
				.andExpect(status().isCreated())
				.andExpect(jsonPath("$.application.id").isNumber())
				.andExpect(jsonPath("$.application.applicationType").value("INTERNSHIP"))
				.andExpect(jsonPath("$.application.targetTitle").value("Java Backend Intern"))
				.andExpect(jsonPath("$.application.organization").value("Example Tech"))
				.andExpect(jsonPath("$.application.stage").value("SAVED"))
				.andExpect(jsonPath("$.application.topN").value(3))
				.andExpect(jsonPath("$.application.version").value(0))
				.andExpect(jsonPath("$.application.latestMatchScore").value(nullValue()))
				.andExpect(jsonPath("$.application.latestMatchAiMode").value(nullValue()))
				.andExpect(jsonPath("$.application.prepPackCount").value(0))
				.andExpect(jsonPath("$.application.noteCount").value(0))
				.andExpect(jsonPath("$.matchJobId").isNotEmpty())
				.andReturn();

		JsonNode node = objectMapper.readTree(result.getResponse().getContentAsString());
		long applicationId = node.get("application").get("id").asLong();
		String jobId = node.get("matchJobId").asText();

		AsyncJob job = asyncJobRepository.findById(jobId).orElseThrow();
		assertThat(job.getId()).isEqualTo(jobId);
		assertThat(job.getJobType()).isEqualTo(AsyncJobType.JD_MATCH);
		assertThat(job.getApplicationId()).isEqualTo(applicationId);
		assertThat(asyncJobRepository.count()).isEqualTo(1);

		mockMvc.perform(get("/api/applications/{id}", applicationId))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.stageHistory", hasSize(1)))
				.andExpect(jsonPath("$.stageHistory[0].fromStage").value(nullValue()))
				.andExpect(jsonPath("$.stageHistory[0].toStage").value("SAVED"));
	}

	@Test
	void createApplicationSupportsInitialStageAndTopNBounds() throws Exception {
		Map<String, Object> request = Map.of(
				"applicationType", "GRAD_SCHOOL",
				"targetTitle", "CS Master",
				"organization", "Tongji University",
				"description", VALID_DESCRIPTION,
				"initialStage", "APPLIED",
				"topN", 10
		);
		MvcResult appliedResult = mockMvc.perform(post("/api/applications")
						.contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(request)))
				.andExpect(status().isCreated())
				.andExpect(jsonPath("$.application.stage").value("APPLIED"))
				.andExpect(jsonPath("$.application.topN").value(10))
				.andReturn();
		long appliedApplicationId = objectMapper.readTree(appliedResult.getResponse().getContentAsString())
				.path("application").path("id").asLong();

		mockMvc.perform(get("/api/applications/{id}", appliedApplicationId))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.stageHistory", hasSize(1)))
				.andExpect(jsonPath("$.stageHistory[0].fromStage").value(nullValue()))
				.andExpect(jsonPath("$.stageHistory[0].toStage").value("APPLIED"));

		for (int invalidTopN : List.of(0, 11)) {
			Map<String, Object> invalid = Map.of(
					"applicationType", "JOB",
					"targetTitle", "Software Engineer",
					"organization", "Example Corp",
					"description", VALID_DESCRIPTION,
					"topN", invalidTopN
			);
			mockMvc.perform(post("/api/applications")
							.contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(invalid)))
					.andExpect(status().isBadRequest())
					.andExpect(jsonPath("$.code").value("BAD_REQUEST"));
		}
	}

	@Test
	void createApplicationRejectsDescriptionOutsideCodePointBounds() throws Exception {
		String tooShort = "a".repeat(19);
		String exactlyMin = "a".repeat(20);

		Map<String, Object> shortRequest = Map.of(
				"applicationType", "JOB",
				"targetTitle", "Backend Engineer",
				"organization", "Example Corp",
				"description", tooShort
		);
		mockMvc.perform(post("/api/applications")
						.contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(shortRequest)))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.details", hasSize(1)));

		Map<String, Object> boundaryRequest = Map.of(
				"applicationType", "JOB",
				"targetTitle", "Backend Engineer",
				"organization", "Example Corp",
				"description", exactlyMin,
				"topN", 1
		);
		mockMvc.perform(post("/api/applications")
						.contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(boundaryRequest)))
				.andExpect(status().isCreated())
				.andExpect(jsonPath("$.application.topN").value(1));

		String tooLong = "b".repeat(20001);
		Map<String, Object> longRequest = Map.of(
				"applicationType", "JOB",
				"targetTitle", "Backend Engineer",
				"organization", "Example Corp",
				"description", tooLong
		);
		mockMvc.perform(post("/api/applications")
						.contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(longRequest)))
				.andExpect(status().isBadRequest());

		mockMvc.perform(post("/api/applications")
						.contentType(MediaType.APPLICATION_JSON)
						.content("{\"applicationType\":\"JOB\",\"targetTitle\":\"  \",\"organization\":\"Org\",\"description\":\"" + VALID_DESCRIPTION + "\"}"))
				.andExpect(status().isBadRequest());
	}

	@Test
	void listApplicationsOrdersAndFiltersWithMatchAndCountSummaries() throws Exception {
		OffsetDateTime older = OffsetDateTime.of(2026, 2, 1, 9, 0, 0, 0, ZoneOffset.UTC);
		OffsetDateTime newer = OffsetDateTime.of(2026, 2, 2, 9, 0, 0, 0, ZoneOffset.UTC);

		ApplicationRecord first = saveApplication("Alpha", ApplicationStage.SAVED, older);
		ApplicationRecord second = saveApplication("Beta", ApplicationStage.INTERVIEW_1, older);
		ApplicationRecord third = saveApplication("Gamma", ApplicationStage.INTERVIEW_1, newer);

		saveMatchReport(second.getId(), 50, AiMode.LLM, older.minusHours(1));
		saveMatchReport(second.getId(), 82, AiMode.FALLBACK, older);
		savePrepPack(second.getId(), ApplicationStage.INTERVIEW_1, older);
		saveNote(second.getId(), "Round 1", older, "[\"System Design\"]");

		mockMvc.perform(get("/api/applications"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$", hasSize(3)))
				.andExpect(jsonPath("$[0].id").value(third.getId()))
				.andExpect(jsonPath("$[1].id").value(second.getId()))
				.andExpect(jsonPath("$[2].id").value(first.getId()))
				.andExpect(jsonPath("$[1].latestMatchScore").value(82))
				.andExpect(jsonPath("$[1].latestMatchAiMode").value("FALLBACK"))
				.andExpect(jsonPath("$[1].prepPackCount").value(1))
				.andExpect(jsonPath("$[1].noteCount").value(1))
				.andExpect(jsonPath("$[0].latestMatchScore").value(nullValue()));

		mockMvc.perform(get("/api/applications").param("stage", "INTERVIEW_1"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$", hasSize(2)))
				.andExpect(jsonPath("$[0].id").value(third.getId()))
				.andExpect(jsonPath("$[1].id").value(second.getId()));

		mockMvc.perform(get("/api/applications").param("stage", "UNKNOWN"))
				.andExpect(status().isBadRequest());
	}

	@Test
	void getApplicationDetailIncludesHistoryLatestMatchPrepPacksAndNotes() throws Exception {
		ApplicationRecord app = saveApplication("Detail Role", ApplicationStage.INTERVIEW_1,
				OffsetDateTime.of(2026, 2, 3, 9, 0, 0, 0, ZoneOffset.UTC));

		StageHistory firstHistory = saveHistory(app.getId(), null, ApplicationStage.SAVED,
				OffsetDateTime.of(2026, 2, 1, 9, 0, 0, 0, ZoneOffset.UTC));
		StageHistory secondHistory = saveHistory(app.getId(), ApplicationStage.SAVED, ApplicationStage.INTERVIEW_1,
				OffsetDateTime.of(2026, 2, 2, 9, 0, 0, 0, ZoneOffset.UTC));

		MatchReport report = saveMatchReport(app.getId(), 77, AiMode.LLM,
				OffsetDateTime.of(2026, 2, 2, 10, 0, 0, 0, ZoneOffset.UTC));

		InterviewPrepPack pack = new InterviewPrepPack();
		pack.setApplicationId(app.getId());
		pack.setTriggerStage(ApplicationStage.INTERVIEW_1);
		pack.setQuestionsJson("[{\"question\":\"Explain JMS redelivery\",\"focusTopic\":\"JMS\",\"rationale\":\"Role uses JMS\",\"suggestedApproach\":\"Describe attempts and DLQ\"}]");
		pack.setAiMode(AiMode.FALLBACK);
		pack.setGeneratedAt(OffsetDateTime.of(2026, 2, 2, 11, 0, 0, 0, ZoneOffset.UTC));
		prepPackRepository.saveAndFlush(pack);

		saveNote(app.getId(), "Technical Round", OffsetDateTime.of(2026, 2, 2, 12, 0, 0, 0, ZoneOffset.UTC), "[\"SQL\"]");

		mockMvc.perform(get("/api/applications/{id}", app.getId()))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.id").value(app.getId()))
				.andExpect(jsonPath("$.description").value(VALID_DESCRIPTION))
				.andExpect(jsonPath("$.stage").value("INTERVIEW_1"))
				.andExpect(jsonPath("$.version").value(0))
				.andExpect(jsonPath("$.stageHistory", hasSize(2)))
				.andExpect(jsonPath("$.stageHistory[0].id").value(firstHistory.getId()))
				.andExpect(jsonPath("$.stageHistory[0].fromStage").value(nullValue()))
				.andExpect(jsonPath("$.stageHistory[1].toStage").value("INTERVIEW_1"))
				.andExpect(jsonPath("$.latestMatchReport.id").value(report.getId()))
				.andExpect(jsonPath("$.latestMatchReport.matchScore").value(77))
				.andExpect(jsonPath("$.latestMatchReport.matchedSkills", contains("Java", "SQL")))
				.andExpect(jsonPath("$.latestMatchReport.missingSkills", contains("Kubernetes")))
				.andExpect(jsonPath("$.latestMatchReport.selectedCardIds", contains(1, 2)))
				.andExpect(jsonPath("$.latestMatchReport.aiMode").value("LLM"))
				.andExpect(jsonPath("$.prepPacks", hasSize(1)))
				.andExpect(jsonPath("$.prepPacks[0].triggerStage").value("INTERVIEW_1"))
				.andExpect(jsonPath("$.prepPacks[0].questions[0].question").value("Explain JMS redelivery"))
				.andExpect(jsonPath("$.prepPacks[0].questions[0].focusTopic").value("JMS"))
				.andExpect(jsonPath("$.prepPacks[0].notes").doesNotExist())
				.andExpect(jsonPath("$.notes", hasSize(1)))
				.andExpect(jsonPath("$.notes[0].roundName").value("Technical Round"))
				.andExpect(jsonPath("$.notes[0].weakTopics[0]").value("SQL"));

		mockMvc.perform(get("/api/applications/{id}", 999999L))
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.code").value("NOT_FOUND"));
	}

	@Test
	void stageUpdatesRecordHistoryTriggerInterviewPrepAndAreIdempotent() throws Exception {
		long applicationId = createApplicationViaApi();
		long historyBefore = stageHistoryRepository.count();

		patchStage(applicationId, "APPLIED", 0)
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.idempotent").value(false))
				.andExpect(jsonPath("$.prepJobId").value(nullValue()))
				.andExpect(jsonPath("$.application.stage").value("APPLIED"))
				.andExpect(jsonPath("$.application.version").value(1));
		assertThat(stageHistoryRepository.count()).isEqualTo(historyBefore + 1);
		List<StageHistory> history = stageHistoryRepository.findByApplicationIdOrderByChangedAtAscIdAsc(applicationId);
		assertThat(history).hasSize(2);
		assertThat(history.get(0).getFromStage()).isNull();
		assertThat(history.get(0).getToStage()).isEqualTo(ApplicationStage.SAVED);
		assertThat(history.get(1).getFromStage()).isEqualTo(ApplicationStage.SAVED);
		assertThat(history.get(1).getToStage()).isEqualTo(ApplicationStage.APPLIED);
		assertThat(prepJobs(applicationId)).isEmpty();

		patchStage(applicationId, "APPLIED", 0)
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.idempotent").value(true))
				.andExpect(jsonPath("$.prepJobId").value(nullValue()))
				.andExpect(jsonPath("$.application.stage").value("APPLIED"))
				.andExpect(jsonPath("$.application.version").value(1));
		assertThat(stageHistoryRepository.findByApplicationIdOrderByChangedAtAscIdAsc(applicationId)).hasSize(2);

		MvcResult assessmentResult = patchStage(applicationId, "ONLINE_ASSESSMENT", 1)
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.idempotent").value(false))
				.andExpect(jsonPath("$.application.stage").value("ONLINE_ASSESSMENT"))
				.andExpect(jsonPath("$.application.version").value(2))
				.andReturn();
		String firstPrepJobId = objectMapper.readTree(assessmentResult.getResponse().getContentAsString())
				.get("prepJobId").asText();
		AsyncJob firstPrepJob = asyncJobRepository.findById(firstPrepJobId).orElseThrow();
		assertThat(firstPrepJob.getId()).isEqualTo(firstPrepJobId);
		assertThat(firstPrepJob.getJobType()).isEqualTo(AsyncJobType.INTERVIEW_PREP);
		assertThat(firstPrepJob.getApplicationId()).isEqualTo(applicationId);
		assertThat(prepJobs(applicationId)).hasSize(1);

		patchStage(applicationId, "ONLINE_ASSESSMENT", 2)
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.idempotent").value(true))
				.andExpect(jsonPath("$.prepJobId").value(nullValue()))
				.andExpect(jsonPath("$.application.stage").value("ONLINE_ASSESSMENT"))
				.andExpect(jsonPath("$.application.version").value(2));
		assertThat(stageHistoryRepository.findByApplicationIdOrderByChangedAtAscIdAsc(applicationId)).hasSize(3);
		assertThat(prepJobs(applicationId)).hasSize(1);

		patchStage(applicationId, "INTERVIEW_1", 2)
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.idempotent").value(false))
				.andExpect(jsonPath("$.prepJobId").isNotEmpty())
				.andExpect(jsonPath("$.application.version").value(3));
		patchStage(applicationId, "INTERVIEW_2", 3)
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.idempotent").value(false))
				.andExpect(jsonPath("$.prepJobId").isNotEmpty())
				.andExpect(jsonPath("$.application.version").value(4));
		assertThat(prepJobs(applicationId)).hasSize(3);

		patchStage(applicationId, "OFFER", 4)
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.prepJobId").value(nullValue()))
				.andExpect(jsonPath("$.application.stage").value("OFFER"))
				.andExpect(jsonPath("$.application.version").value(5));
		assertThat(prepJobs(applicationId)).hasSize(3);

		patchStage(applicationId, "REJECTED", 1)
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("VERSION_CONFLICT"));
	}

	@Test
	void stageUpdateValidatesBodyAndMissingApplication() throws Exception {
		long applicationId = createApplicationViaApi();

		mockMvc.perform(patch("/api/applications/{id}/stage", applicationId)
						.contentType(MediaType.APPLICATION_JSON).content("{\"stage\":\"APPLIED\"}"))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("BAD_REQUEST"));

		mockMvc.perform(patch("/api/applications/{id}/stage", applicationId)
						.contentType(MediaType.APPLICATION_JSON).content("{\"version\":0}"))
				.andExpect(status().isBadRequest());

		mockMvc.perform(patch("/api/applications/{id}/stage", 424242L)
						.contentType(MediaType.APPLICATION_JSON).content("{\"stage\":\"APPLIED\",\"version\":0}"))
				.andExpect(status().isNotFound());

		mockMvc.perform(patch("/api/applications/{id}/stage", applicationId)
						.contentType(MediaType.APPLICATION_JSON).content("{\"stage\":\"NOPE\",\"version\":0}"))
				.andExpect(status().isBadRequest());
	}

	@Test
	void interviewNotesPersistDeduplicateFilterAndValidate() throws Exception {
		long applicationId = createApplicationViaApi();

		String body = objectMapper.writeValueAsString(Map.of(
				"roundName", "  Technical Round  ",
				"notes", "  Discussed JMS retries and SQL indexing.  ",
				"weakTopics", List.of("System Design", " system design ", "Java"),
				"selfRating", 4
		));
		MvcResult created = mockMvc.perform(post("/api/applications/{id}/notes", applicationId)
						.contentType(MediaType.APPLICATION_JSON).content(body))
				.andExpect(status().isCreated())
				.andExpect(jsonPath("$.applicationId").value(applicationId))
				.andExpect(jsonPath("$.roundName").value("Technical Round"))
				.andExpect(jsonPath("$.notes").value("Discussed JMS retries and SQL indexing."))
				.andExpect(jsonPath("$.weakTopics", contains("System Design", "Java")))
				.andExpect(jsonPath("$.selfRating").value(4))
				.andExpect(jsonPath("$.createdAt").isNotEmpty())
				.andExpect(jsonPath("$.id").isNumber())
				.andReturn();
		long noteId = objectMapper.readTree(created.getResponse().getContentAsString()).get("id").asLong();

		saveNote(applicationId, "Older Round", OffsetDateTime.of(2025, 1, 1, 0, 0, 0, 0, ZoneOffset.UTC), "[]");

		mockMvc.perform(get("/api/applications/{id}/notes", applicationId))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$", hasSize(2)))
				.andExpect(jsonPath("$[0].id").value(noteId))
				.andExpect(jsonPath("$[1].roundName").value("Older Round"));

		mockMvc.perform(get("/api/applications/{id}/notes", 555555L))
				.andExpect(status().isNotFound());

		mockMvc.perform(post("/api/applications/{id}/notes", 555555L)
						.contentType(MediaType.APPLICATION_JSON).content(body))
				.andExpect(status().isNotFound());

		mockMvc.perform(post("/api/applications/{id}/notes", applicationId)
						.contentType(MediaType.APPLICATION_JSON)
						.content("{\"roundName\":\" \",\"notes\":\"Valid notes\"}"))
				.andExpect(status().isBadRequest());

		mockMvc.perform(post("/api/applications/{id}/notes", applicationId)
						.contentType(MediaType.APPLICATION_JSON)
						.content("{\"roundName\":\"Round\",\"notes\":\"" + "n".repeat(5001) + "\"}"))
				.andExpect(status().isBadRequest());

		String tooManyTopics = String.join(",", java.util.Collections.nCopies(16, "\"topic\""));
		mockMvc.perform(post("/api/applications/{id}/notes", applicationId)
						.contentType(MediaType.APPLICATION_JSON)
						.content("{\"roundName\":\"Round\",\"notes\":\"Notes\",\"weakTopics\":[" + tooManyTopics + "]}"))
				.andExpect(status().isBadRequest());

		mockMvc.perform(post("/api/applications/{id}/notes", applicationId)
						.contentType(MediaType.APPLICATION_JSON)
						.content("{\"roundName\":\"Round\",\"notes\":\"Notes\",\"selfRating\":6}"))
				.andExpect(status().isBadRequest());
	}

	@Test
	void deleteApplicationRemovesItAndChildren() throws Exception {
		ApplicationRecord app = saveApplication("Delete Me", ApplicationStage.SAVED,
				OffsetDateTime.of(2026, 2, 3, 9, 0, 0, 0, ZoneOffset.UTC));
		saveHistory(app.getId(), null, ApplicationStage.SAVED, OffsetDateTime.now(ZoneOffset.UTC));
		saveMatchReport(app.getId(), 60, AiMode.FALLBACK, OffsetDateTime.now(ZoneOffset.UTC));
		savePrepPack(app.getId(), ApplicationStage.INTERVIEW_1, OffsetDateTime.now(ZoneOffset.UTC));
		saveNote(app.getId(), "Round", OffsetDateTime.now(ZoneOffset.UTC), "[\"SQL\"]");

		mockMvc.perform(delete("/api/applications/{id}", app.getId()))
				.andExpect(status().isNoContent());

		mockMvc.perform(get("/api/applications/{id}", app.getId()))
				.andExpect(status().isNotFound());
		mockMvc.perform(delete("/api/applications/{id}", app.getId()))
				.andExpect(status().isNotFound());
		assertThat(stageHistoryRepository.count()).isZero();
		assertThat(matchReportRepository.count()).isZero();
		assertThat(prepPackRepository.count()).isZero();
		assertThat(interviewNoteRepository.count()).isZero();
	}

	private long createApplicationViaApi() throws Exception {
		Map<String, Object> request = Map.of(
				"applicationType", "INTERNSHIP",
				"targetTitle", "Java Backend Intern",
				"organization", "Example Tech",
				"description", VALID_DESCRIPTION
		);
		MvcResult result = mockMvc.perform(post("/api/applications")
						.contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(request)))
				.andExpect(status().isCreated())
				.andReturn();
		return objectMapper.readTree(result.getResponse().getContentAsString())
				.get("application").get("id").asLong();
	}

	private org.springframework.test.web.servlet.ResultActions patchStage(long id, String stage, long version)
			throws Exception {
		return mockMvc.perform(patch("/api/applications/{id}/stage", id)
				.contentType(MediaType.APPLICATION_JSON)
				.content("{\"stage\":\"" + stage + "\",\"version\":" + version + "}"));
	}

	private List<AsyncJob> prepJobs(long applicationId) {
		return asyncJobRepository.findAll().stream()
				.filter(job -> job.getJobType() == AsyncJobType.INTERVIEW_PREP)
				.filter(job -> Long.valueOf(applicationId).equals(job.getApplicationId()))
				.toList();
	}

	private ApplicationRecord saveApplication(String title, ApplicationStage stage, OffsetDateTime timestamp) {
		ApplicationRecord app = new ApplicationRecord();
		app.setWorkspaceId("default");
		app.setApplicationType(ApplicationType.INTERNSHIP);
		app.setTargetTitle(title);
		app.setOrganization("Example Tech");
		app.setDescription(VALID_DESCRIPTION);
		app.setStage(stage);
		app.setTopN(3);
		app.setCreatedAt(timestamp);
		app.setUpdatedAt(timestamp);
		return applicationRepository.saveAndFlush(app);
	}

	private StageHistory saveHistory(
			Long applicationId,
			ApplicationStage fromStage,
			ApplicationStage toStage,
			OffsetDateTime changedAt
	) {
		StageHistory history = new StageHistory();
		history.setApplicationId(applicationId);
		history.setFromStage(fromStage);
		history.setToStage(toStage);
		history.setChangedAt(changedAt);
		return stageHistoryRepository.saveAndFlush(history);
	}

	private MatchReport saveMatchReport(Long applicationId, int score, AiMode aiMode, OffsetDateTime generatedAt) {
		MatchReport report = new MatchReport();
		report.setApplicationId(applicationId);
		report.setMatchScore(score);
		report.setMatchedSkillsJson("[\"Java\",\"SQL\"]");
		report.setMissingSkillsJson("[\"Kubernetes\"]");
		report.setSelectedCardIdsJson("[1,2]");
		report.setTailoredResumeMarkdown("# Tailored Resume");
		report.setAiMode(aiMode);
		report.setGeneratedAt(generatedAt);
		return matchReportRepository.saveAndFlush(report);
	}

	private InterviewPrepPack savePrepPack(Long applicationId, ApplicationStage triggerStage, OffsetDateTime generatedAt) {
		InterviewPrepPack pack = new InterviewPrepPack();
		pack.setApplicationId(applicationId);
		pack.setTriggerStage(triggerStage);
		pack.setQuestionsJson("[{\"question\":\"Q1\",\"focusTopic\":\"T1\",\"rationale\":\"R1\",\"suggestedApproach\":\"A1\"}]");
		pack.setAiMode(AiMode.FALLBACK);
		pack.setGeneratedAt(generatedAt);
		return prepPackRepository.saveAndFlush(pack);
	}

	private InterviewNote saveNote(Long applicationId, String roundName, OffsetDateTime createdAt, String weakTopicsJson) {
		InterviewNote note = new InterviewNote();
		note.setApplicationId(applicationId);
		note.setRoundName(roundName);
		note.setNotes("Notes for " + roundName);
		note.setWeakTopicsJson(weakTopicsJson);
		note.setSelfRating(3);
		note.setCreatedAt(createdAt);
		return interviewNoteRepository.saveAndFlush(note);
	}
}
