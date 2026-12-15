package edu.tongji.offerpilot.jms;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import edu.tongji.offerpilot.jobpool.CuratedChinaCampusCatalog;
import edu.tongji.offerpilot.shared.entity.ApplicationRecord;
import edu.tongji.offerpilot.shared.entity.AsyncJob;
import edu.tongji.offerpilot.shared.entity.ExperienceCard;
import edu.tongji.offerpilot.shared.entity.JobPoolItem;
import edu.tongji.offerpilot.shared.entity.StageHistory;
import edu.tongji.offerpilot.shared.entity.StudentProfile;
import edu.tongji.offerpilot.shared.jms.AsyncJobDispatcher;
import edu.tongji.offerpilot.shared.jms.JmsQueues;
import edu.tongji.offerpilot.shared.jms.JobFeedSyncMessage;
import edu.tongji.offerpilot.shared.model.AiMode;
import edu.tongji.offerpilot.shared.model.ApplicationStage;
import edu.tongji.offerpilot.shared.model.ApplicationType;
import edu.tongji.offerpilot.shared.model.AsyncJobStatus;
import edu.tongji.offerpilot.shared.model.AsyncJobType;
import edu.tongji.offerpilot.shared.model.ExperienceCategory;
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
import edu.tongji.offerpilot.shared.util.JsonCodec;
import jakarta.jms.TextMessage;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.actuate.observability.AutoConfigureObservability;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jms.core.JmsTemplate;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

@SpringBootTest
@AutoConfigureMockMvc
@AutoConfigureObservability
@ActiveProfiles("test")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class OfferPilotFlowIntegrationTest {

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private ObjectMapper objectMapper;

	@Autowired
	private JsonCodec jsonCodec;

	@Autowired
	private JmsTemplate jmsTemplate;

	@Autowired
	private AsyncJobDispatcher asyncJobDispatcher;

	@Autowired
	private ApplicationRepository applicationRepository;

	@Autowired
	private ExperienceCardRepository experienceCardRepository;

	@Autowired
	private StudentProfileRepository studentProfileRepository;

	@Autowired
	private MatchReportRepository matchReportRepository;

	@Autowired
	private InterviewPrepPackRepository interviewPrepPackRepository;

	@Autowired
	private InterviewNoteRepository interviewNoteRepository;

	@Autowired
	private StageHistoryRepository stageHistoryRepository;

	@Autowired
	private AsyncJobRepository asyncJobRepository;

	@Autowired
	private JobPoolItemRepository jobPoolItemRepository;

	@Autowired
	private CuratedChinaCampusCatalog curatedCatalog;

	@Autowired
	private PlatformTransactionManager transactionManager;

	@BeforeEach
	void cleanState() {
		jmsTemplate.setReceiveTimeout(50L);
		while (jmsTemplate.receive(JmsQueues.DEAD_LETTER) != null) {
			// Drain messages left by previous flows before each test.
		}
		TransactionTemplate transactionTemplate = new TransactionTemplate(transactionManager);
		transactionTemplate.executeWithoutResult(status -> {
			interviewNoteRepository.deleteAll();
			interviewPrepPackRepository.deleteAll();
			matchReportRepository.deleteAll();
			stageHistoryRepository.deleteAll();
			asyncJobRepository.deleteAll();
			applicationRepository.deleteAll();
			experienceCardRepository.deleteAll();
			jobPoolItemRepository.deleteAll();
			studentProfileRepository.deleteAll();
		});
	}

	@Test
	void resumeTextIsParsedAsynchronouslyIntoExperienceCards() throws Exception {
		String rawText = """
				Java Backend Intern at Example Tech
				- Built Spring Boot and JMS services.
				- Improved SQL query performance.

				Course Project: Campus Scheduler
				- Implemented Java REST APIs for course planning.
				""";
		MvcResult result = mockMvc.perform(post("/api/resumes/parse-text")
						.contentType(MediaType.APPLICATION_JSON)
						.content(jsonCodec.toJson(Map.of("rawText", rawText, "sourceLabel", "integration-test"))))
				.andExpect(status().isAccepted())
				.andExpect(jsonPath("$.jobType").value("RESUME_PARSE"))
				.andExpect(jsonPath("$.status").value("QUEUED"))
				.andReturn();
		String jobId = objectMapper.readTree(result.getResponse().getContentAsString()).path("jobId").asText();

		AsyncJob job = awaitJob(jobId, AsyncJobStatus.COMPLETED);

		assertThat(job.getAiMode()).isEqualTo(AiMode.FALLBACK);
		assertThat(job.getCreatedCount()).isNotNull().isGreaterThan(0);
		assertThat(job.getAttemptCount()).isEqualTo(1);
		List<ExperienceCard> cards = experienceCardRepository.findByWorkspaceIdOrderByUpdatedAtDescIdDesc("default");
		assertThat(cards).hasSize(job.getCreatedCount());
		assertThat(cards).allSatisfy(card -> {
			assertThat(card.getTitle()).isNotBlank();
			assertThat(card.getSummary()).isNotBlank();
		});
	}

	@Test
	void resumeTextInvalidLengthReturnsStructuredBadRequest() throws Exception {
		mockMvc.perform(post("/api/resumes/parse-text")
						.contentType(MediaType.APPLICATION_JSON)
						.content("{\"rawText\":\"too short\"}"))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("BAD_REQUEST"))
				.andExpect(jsonPath("$.message").isNotEmpty());
	}

	@Test
	void matchJobProducesReportAndArtifactsAreReadable() throws Exception {
		createProfile();
		ApplicationRecord application = createApplication("Java Spring Boot SQL", ApplicationStage.SAVED);
		ExperienceCard first = createCard("Java Platform", "Built Java services", List.of("Java", "Spring Boot", "SQL"),
				OffsetDateTime.now(ZoneOffset.UTC));
		createCard("SQL Reporting", "Built reporting queries", List.of("SQL"), OffsetDateTime.now(ZoneOffset.UTC).minusMinutes(1));
		createCard("Python Tooling", "Built Python tooling", List.of("Python"), OffsetDateTime.now(ZoneOffset.UTC).minusMinutes(2));

		MvcResult result = mockMvc.perform(post("/api/applications/{id}/match", application.getId())
						.contentType(MediaType.APPLICATION_JSON)
						.content("{\"topN\":2}"))
				.andExpect(status().isAccepted())
				.andExpect(jsonPath("$.jobType").value("JD_MATCH"))
				.andReturn();
		String jobId = objectMapper.readTree(result.getResponse().getContentAsString()).path("jobId").asText();
		AsyncJob job = awaitJob(jobId, AsyncJobStatus.COMPLETED);
		assertThat(job.getAiMode()).isEqualTo(AiMode.FALLBACK);

		MvcResult reportResult = mockMvc.perform(get("/api/applications/{id}/match", application.getId()))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.applicationId").value(application.getId()))
				.andExpect(jsonPath("$.matchScore").value(100))
				.andExpect(jsonPath("$.matchedSkills").isArray())
				.andExpect(jsonPath("$.missingSkills").isEmpty())
				.andExpect(jsonPath("$.aiMode").value("FALLBACK"))
				.andExpect(jsonPath("$.selectedCardIds.length()").value(2))
				.andExpect(jsonPath("$.tailoredResumeMarkdown").isNotEmpty())
				.andReturn();
		JsonNode report = objectMapper.readTree(reportResult.getResponse().getContentAsString());
		assertThat(report.path("matchedSkills").toString()).contains("Java", "Spring Boot", "SQL");
		assertThat(report.path("selectedCardIds").toString()).contains(String.valueOf(first.getId()));
		assertThat(report.path("tailoredResumeMarkdown").asText()).contains("Test Candidate", "Java Platform");

		mockMvc.perform(get("/api/applications/{id}/interview-prep", application.getId()))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$").isArray())
				.andExpect(jsonPath("$.length()").value(0));
	}

	@Test
	void matchWithEmptyLibraryReturnsZeroScoreAndGuidance() throws Exception {
		ApplicationRecord application = createApplication("Java SQL Backend Engineer Role", ApplicationStage.SAVED);

		MvcResult result = mockMvc.perform(post("/api/applications/{id}/match", application.getId())
						.contentType(MediaType.APPLICATION_JSON)
						.content("{}"))
				.andExpect(status().isAccepted())
				.andReturn();
		String jobId = objectMapper.readTree(result.getResponse().getContentAsString()).path("jobId").asText();
		awaitJob(jobId, AsyncJobStatus.COMPLETED);

		MvcResult reportResult = mockMvc.perform(get("/api/applications/{id}/match", application.getId()))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.matchScore").value(0))
				.andExpect(jsonPath("$.selectedCardIds").isEmpty())
				.andExpect(jsonPath("$.missingSkills").isArray())
				.andReturn();
		JsonNode report = objectMapper.readTree(reportResult.getResponse().getContentAsString());
		assertThat(report.path("missingSkills").toString()).contains("Java", "SQL");
		assertThat(report.path("tailoredResumeMarkdown").asText()).contains("No experience cards are available yet");
	}

	@Test
	void stageTriggeredInterviewPrepJobGeneratesFiveToEightQuestions() throws Exception {
		ApplicationRecord application = createApplication("Java Spring Boot SQL Backend Role", ApplicationStage.ONLINE_ASSESSMENT);
		createCard("Java Platform", "Built Java services", List.of("Java", "Spring Boot", "SQL"),
				OffsetDateTime.now(ZoneOffset.UTC));
		createCard("Messaging Basics", "Used JMS queues", List.of("JMS"),
				OffsetDateTime.now(ZoneOffset.UTC).minusMinutes(1));

		AsyncJob job = asyncJobDispatcher.enqueueInterviewPrep(
				"default", application.getId(), ApplicationStage.ONLINE_ASSESSMENT);
		AsyncJob completed = awaitJob(job.getId(), AsyncJobStatus.COMPLETED);
		assertThat(completed.getAiMode()).isEqualTo(AiMode.FALLBACK);

		MvcResult result = mockMvc.perform(get("/api/applications/{id}/interview-prep", application.getId()))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.length()").value(1))
				.andExpect(jsonPath("$[0].triggerStage").value("ONLINE_ASSESSMENT"))
				.andExpect(jsonPath("$[0].aiMode").value("FALLBACK"))
				.andReturn();
		JsonNode pack = objectMapper.readTree(result.getResponse().getContentAsString()).get(0);
		JsonNode questions = pack.path("questions");
		assertThat(questions.size()).isBetween(5, 8);
		for (JsonNode question : questions) {
			assertThat(question.path("question").asText()).isNotBlank();
			assertThat(question.path("focusTopic").asText()).isNotBlank();
			assertThat(question.path("rationale").asText()).isNotBlank();
			assertThat(question.path("suggestedApproach").asText()).isNotBlank();
		}
	}

	@Test
	void jobPoolSyncIsIdempotentAndRecommendationsAndTrackingWork() throws Exception {
		StudentProfile profile = createProfile();
		assertThat(profile.getWorkspaceId()).isEqualTo("default");
		createCard("Java Platform", "Built Java services", List.of("Java", "Spring Boot", "SQL"),
				OffsetDateTime.now(ZoneOffset.UTC));

		MvcResult syncResult = mockMvc.perform(post("/api/job-pool/sync")
						.contentType(MediaType.APPLICATION_JSON)
						.content("{\"includeLiveFeeds\":false}"))
				.andExpect(status().isAccepted())
				.andExpect(jsonPath("$.jobType").value("JOB_FEED_SYNC"))
				.andReturn();
		String syncJobId = objectMapper.readTree(syncResult.getResponse().getContentAsString()).path("jobId").asText();
		AsyncJob syncJob = awaitJob(syncJobId, AsyncJobStatus.COMPLETED);
		assertThat(syncJob.getAiMode()).isNull();
		int curatedCount = curatedCatalog.items().size();
		assertThat(jobPoolItemRepository.count()).isEqualTo(curatedCount);

		MvcResult secondSync = mockMvc.perform(post("/api/job-pool/sync")
						.contentType(MediaType.APPLICATION_JSON)
						.content("{\"includeLiveFeeds\":false}"))
				.andExpect(status().isAccepted())
				.andReturn();
		String secondSyncJobId = objectMapper.readTree(secondSync.getResponse().getContentAsString()).path("jobId").asText();
		awaitJob(secondSyncJobId, AsyncJobStatus.COMPLETED);
		assertThat(jobPoolItemRepository.count()).isEqualTo(curatedCount);

		MvcResult recommendations = mockMvc.perform(get("/api/job-pool/recommendations"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$").isArray())
				.andReturn();
		JsonNode recommendationArray = objectMapper.readTree(recommendations.getResponse().getContentAsString());
		assertThat(recommendationArray.size()).isEqualTo(curatedCount);
		int previousScore = Integer.MAX_VALUE;
		for (JsonNode recommendation : recommendationArray) {
			assertThat(recommendation.path("matchScore").asInt()).isBetween(0, 100).isLessThanOrEqualTo(previousScore);
			previousScore = recommendation.path("matchScore").asInt();
			assertThat(recommendation.has("cityMatched")).isTrue();
			assertThat(recommendation.has("alreadyTrackedApplicationId")).isTrue();
		}

		JobPoolItem item = jobPoolItemRepository
				.findByWorkspaceIdAndSourceAndExternalId("default", JobPoolSource.CURATED_CHINA_CAMPUS, "campus-java-shanghai-01")
				.orElseThrow();
		MvcResult trackResult = mockMvc.perform(post("/api/job-pool/{id}/track", item.getId())
						.contentType(MediaType.APPLICATION_JSON)
						.content("{\"initialStage\":\"APPLIED\",\"topN\":5}"))
				.andExpect(status().isCreated())
				.andExpect(jsonPath("$.application.stage").value("APPLIED"))
				.andExpect(jsonPath("$.application.topN").value(5))
				.andExpect(jsonPath("$.matchJobId").isNotEmpty())
				.andReturn();
		JsonNode tracked = objectMapper.readTree(trackResult.getResponse().getContentAsString());
		long applicationId = tracked.path("application").path("id").asLong();
		String matchJobId = tracked.path("matchJobId").asText();

		AsyncJob matchJob = awaitJob(matchJobId, AsyncJobStatus.COMPLETED);
		assertThat(matchJob.getJobType()).isEqualTo(AsyncJobType.JD_MATCH);
		ApplicationRecord application = applicationRepository.findById(applicationId).orElseThrow();
		assertThat(application.getStage()).isEqualTo(ApplicationStage.APPLIED);
		assertThat(application.getTopN()).isEqualTo(5);
		List<StageHistory> history = stageHistoryRepository.findByApplicationIdOrderByChangedAtAscIdAsc(applicationId);
		assertThat(history).hasSize(1);
		assertThat(history.get(0).getFromStage()).isNull();
		assertThat(history.get(0).getToStage()).isEqualTo(ApplicationStage.APPLIED);

		MvcResult afterTrack = mockMvc.perform(get("/api/job-pool/recommendations"))
				.andExpect(status().isOk())
				.andReturn();
		JsonNode afterTrackArray = objectMapper.readTree(afterTrack.getResponse().getContentAsString());
		boolean foundTrackedItem = false;
		for (JsonNode recommendation : afterTrackArray) {
			if (recommendation.path("id").asLong() == item.getId()) {
				foundTrackedItem = true;
				assertThat(recommendation.path("alreadyTrackedApplicationId").asLong()).isEqualTo(applicationId);
			}
		}
		assertThat(foundTrackedItem).isTrue();

		mockMvc.perform(get("/api/job-pool/recommendations").param("source", "NOT_A_SOURCE"))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("BAD_REQUEST"));
		mockMvc.perform(post("/api/job-pool/{id}/track", 999_999_999L)
						.contentType(MediaType.APPLICATION_JSON)
						.content("{}"))
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.code").value("NOT_FOUND"));
	}

	@Test
	void trackedJobPoolItemsWithLongTitleAndShortDescriptionRemainRecognizedAfterRefresh() throws Exception {
		JobPoolItem longTitleItem = createJobPoolItem(
				JobPoolSource.V2EX_LIVE,
				"v2ex-long-title",
				"L".repeat(128),
				"A job description that is long enough for tracking.");
		JobPoolItem shortDescriptionItem = createJobPoolItem(
				JobPoolSource.V2EX_LIVE,
				"v2ex-short-description",
				"Short Description Role",
				"abcd");

		long longTitleApplicationId = trackJobPoolItem(longTitleItem.getId());
		long shortDescriptionApplicationId = trackJobPoolItem(shortDescriptionItem.getId());

		ApplicationRecord longTitleApplication = applicationRepository.findById(longTitleApplicationId).orElseThrow();
		assertThat(longTitleApplication.getTargetTitle()).hasSize(120);
		ApplicationRecord shortDescriptionApplication = applicationRepository
				.findById(shortDescriptionApplicationId)
				.orElseThrow();
		assertThat(shortDescriptionApplication.getDescription())
				.isEqualTo("abcd\n\nImported from the V2EX_LIVE job pool.");
		assertThat(shortDescriptionApplication.getDescription()).hasSize(43);

		MvcResult recommendations = mockMvc.perform(get("/api/job-pool/recommendations"))
				.andExpect(status().isOk())
				.andReturn();
		JsonNode recommendationArray = objectMapper.readTree(recommendations.getResponse().getContentAsString());
		Map<Long, Long> trackedByItemId = new LinkedHashMap<>();
		for (JsonNode recommendation : recommendationArray) {
			trackedByItemId.put(
					recommendation.path("id").asLong(),
					recommendation.path("alreadyTrackedApplicationId").asLong());
		}
		assertThat(trackedByItemId.get(longTitleItem.getId())).isEqualTo(longTitleApplicationId);
		assertThat(trackedByItemId.get(shortDescriptionItem.getId())).isEqualTo(shortDescriptionApplicationId);
	}

	@Test
	void completedJobRedeliveryIsAcknowledgedWithoutReprocessing() throws Exception {
		MvcResult syncResult = mockMvc.perform(post("/api/job-pool/sync")
						.contentType(MediaType.APPLICATION_JSON)
						.content("{\"includeLiveFeeds\":false}"))
				.andExpect(status().isAccepted())
				.andReturn();
		String jobId = objectMapper.readTree(syncResult.getResponse().getContentAsString()).path("jobId").asText();
		AsyncJob completed = awaitJob(jobId, AsyncJobStatus.COMPLETED);
		int itemCount = Math.toIntExact(jobPoolItemRepository.count());
		assertThat(completed.getAttemptCount()).isEqualTo(1);

		jmsTemplate.convertAndSend(JmsQueues.JOB_FEED_SYNC,
				jsonCodec.toJson(new JobFeedSyncMessage(jobId, "default", false)));
		Thread.sleep(800L);

		AsyncJob reloaded = asyncJobRepository.findById(jobId).orElseThrow();
		assertThat(reloaded.getStatus()).isEqualTo(AsyncJobStatus.COMPLETED);
		assertThat(reloaded.getAttemptCount()).isEqualTo(1);
		assertThat(jobPoolItemRepository.count()).isEqualTo(itemCount);
	}

	@Test
	void failedConsumerIsRetriedThreeTimesAndRoutedToDlq() throws Exception {
		ApplicationRecord application = createApplication("Java Spring Boot SQL", ApplicationStage.SAVED);
		AsyncJob job = asyncJobDispatcher.enqueueJdMatch("default", application.getId(), 0);
		AsyncJob failed = awaitJob(job.getId(), AsyncJobStatus.FAILED);

		assertThat(failed.getAttemptCount()).isEqualTo(3);
		assertThat(failed.getErrorSummary()).isNotBlank().hasSizeLessThanOrEqualTo(500);
		assertThat(failed.getErrorSummary()).contains("BadRequestException");

		jmsTemplate.setReceiveTimeout(5000L);
		jakarta.jms.Message dlqMessage = jmsTemplate.receive(JmsQueues.DEAD_LETTER);
		assertThat(dlqMessage).isNotNull().isInstanceOf(TextMessage.class);
		assertThat(((TextMessage) dlqMessage).getText()).contains(job.getId());
	}

	@Test
	void jobApiValidatesLimitAndUnknownJob() throws Exception {
		mockMvc.perform(get("/api/jobs").param("limit", "0"))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("BAD_REQUEST"));
		mockMvc.perform(get("/api/jobs").param("limit", "not-a-number"))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("BAD_REQUEST"));
		mockMvc.perform(get("/api/jobs/{jobId}", "missing-job-id"))
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.code").value("NOT_FOUND"));
	}

	@Test
	void artifactEndpointsReturnNotFoundBeforeGeneration() throws Exception {
		ApplicationRecord application = createApplication("Java Spring Boot SQL", ApplicationStage.SAVED);
		mockMvc.perform(get("/api/applications/{id}/match", application.getId()))
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.code").value("NOT_FOUND"));
		mockMvc.perform(get("/api/applications/{id}/interview-prep", 999_999_999L))
				.andExpect(status().isNotFound());
	}

	@Test
	void observabilitySummaryAndPrometheusExposeRuntimeInformationAndMetrics() throws Exception {
		MvcResult result = mockMvc.perform(post("/api/resumes/parse-text")
						.contentType(MediaType.APPLICATION_JSON)
						.content(jsonCodec.toJson(Map.of("rawText",
								"Java Backend Intern at Example Tech. Built Spring Boot services with JMS."))))
				.andExpect(status().isAccepted())
				.andReturn();
		String jobId = objectMapper.readTree(result.getResponse().getContentAsString()).path("jobId").asText();
		awaitJob(jobId, AsyncJobStatus.COMPLETED);

		MvcResult summaryResult = mockMvc.perform(get("/api/observability/summary"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.activeProfile").value("test"))
				.andExpect(jsonPath("$.databaseEngine").value("H2"))
				.andExpect(jsonPath("$.jmsMode").value("embedded"))
				.andExpect(jsonPath("$.configuredAiMode").value("FALLBACK"))
				.andReturn();
		JsonNode summary = objectMapper.readTree(summaryResult.getResponse().getContentAsString());
		assertThat(summary.path("jobsCompleted").asLong()).isGreaterThanOrEqualTo(1);
		assertThat(summary.path("jobsQueued").asLong()).isGreaterThanOrEqualTo(0);
		assertThat(summary.path("jobsFailed").asLong()).isGreaterThanOrEqualTo(0);

		String prometheus = mockMvc.perform(get("/actuator/prometheus"))
				.andExpect(status().isOk())
				.andReturn()
				.getResponse()
				.getContentAsString();
		assertThat(prometheus).contains("offerpilot_ai_duration_seconds");
		assertThat(prometheus).contains("offerpilot_jms_jobs_completed");
		assertThat(prometheus).contains("offerpilot_jms_jobs_enqueued");
	}

	private AsyncJob awaitJob(String jobId, AsyncJobStatus status) {
		await().atMost(20, TimeUnit.SECONDS).pollInterval(100, TimeUnit.MILLISECONDS).untilAsserted(() ->
				assertThat(asyncJobRepository.findById(jobId).orElseThrow().getStatus()).isEqualTo(status));
		return asyncJobRepository.findById(jobId).orElseThrow();
	}

	private ApplicationRecord createApplication(String description, ApplicationStage stage) {
		ApplicationRecord application = new ApplicationRecord();
		application.setWorkspaceId("default");
		application.setApplicationType(ApplicationType.INTERNSHIP);
		application.setTargetTitle("Java Backend Intern");
		application.setOrganization("Example Tech");
		application.setDescription(description);
		application.setStage(stage);
		application.setTopN(3);
		return applicationRepository.save(application);
	}

	private ExperienceCard createCard(
			String title,
			String summary,
			List<String> skills,
			OffsetDateTime updatedAt
	) {
		ExperienceCard card = new ExperienceCard();
		card.setWorkspaceId("default");
		card.setCategory(ExperienceCategory.PROJECT);
		card.setTitle(title);
		card.setSummary(summary);
		card.setHighlightsJson("[]");
		card.setSkillsJson(jsonCodec.toJson(skills));
		card.setUpdatedAt(updatedAt);
		return experienceCardRepository.save(card);
	}

	private JobPoolItem createJobPoolItem(
			JobPoolSource source,
			String externalId,
			String title,
			String description
	) {
		JobPoolItem item = new JobPoolItem();
		item.setWorkspaceId("default");
		item.setSource(source);
		item.setExternalId(externalId);
		item.setTitle(title);
		item.setOrganization("Example Org");
		item.setCity("Shanghai");
		item.setApplicationType(ApplicationType.JOB);
		item.setDescription(description);
		item.setSkillsJson("[\"Java\"]");
		item.setActive(true);
		item.setFetchedAt(OffsetDateTime.now(ZoneOffset.UTC));
		return jobPoolItemRepository.save(item);
	}

	private long trackJobPoolItem(long itemId) throws Exception {
		MvcResult trackResult = mockMvc.perform(post("/api/job-pool/{id}/track", itemId)
						.contentType(MediaType.APPLICATION_JSON)
						.content("{}"))
				.andExpect(status().isCreated())
				.andReturn();
		JsonNode tracked = objectMapper.readTree(trackResult.getResponse().getContentAsString());
		awaitJob(tracked.path("matchJobId").asText(), AsyncJobStatus.COMPLETED);
		return tracked.path("application").path("id").asLong();
	}

	private StudentProfile createProfile() {
		StudentProfile profile = new StudentProfile();
		profile.setWorkspaceId("default");
		profile.setFullName("Test Candidate");
		profile.setUniversity("Tongji University");
		profile.setMajor("Computer Science");
		profile.setGraduationYear(2027);
		profile.setTargetCitiesJson(jsonCodec.toJson(List.of("Shanghai")));
		profile.setTargetRolesJson(jsonCodec.toJson(List.of("Java Backend")));
		profile.setSelfIntroduction("Backend engineering student focused on Java and messaging.");
		profile.setCoreSkillsJson(jsonCodec.toJson(List.of("Java", "Spring Boot", "SQL")));
		profile.setLinksJson("[]");
		return studentProfileRepository.save(profile);
	}
}
