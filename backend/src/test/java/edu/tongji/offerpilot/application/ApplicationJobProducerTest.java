package edu.tongji.offerpilot.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import edu.tongji.offerpilot.shared.entity.AsyncJob;
import edu.tongji.offerpilot.shared.jms.JmsQueues;
import edu.tongji.offerpilot.shared.model.ApplicationStage;
import edu.tongji.offerpilot.shared.model.AsyncJobStatus;
import edu.tongji.offerpilot.shared.model.AsyncJobType;
import edu.tongji.offerpilot.shared.repository.ApplicationRepository;
import edu.tongji.offerpilot.shared.repository.AsyncJobRepository;
import edu.tongji.offerpilot.shared.repository.ExperienceCardRepository;
import edu.tongji.offerpilot.shared.repository.InterviewNoteRepository;
import edu.tongji.offerpilot.shared.repository.InterviewPrepPackRepository;
import edu.tongji.offerpilot.shared.repository.MatchReportRepository;
import edu.tongji.offerpilot.shared.repository.StageHistoryRepository;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.actuate.observability.AutoConfigureObservability;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.jms.core.JmsTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

@SpringBootTest
@AutoConfigureMockMvc
@AutoConfigureObservability
@ActiveProfiles("test")
class ApplicationJobProducerTest {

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

	@MockBean
	private JmsTemplate jmsTemplate;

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
	void createApplicationPersistsQueuedJdMatchJobBeforeConsumersRun() throws Exception {
		Map<String, Object> request = Map.of(
				"applicationType", "INTERNSHIP",
				"targetTitle", "Java Backend Intern",
				"organization", "Example Tech",
				"description", VALID_DESCRIPTION
		);
		MvcResult result = mockMvc.perform(post("/api/applications")
						.contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(request)))
				.andExpect(status().isCreated())
				.andExpect(jsonPath("$.matchJobId").isNotEmpty())
				.andReturn();
		JsonNode node = objectMapper.readTree(result.getResponse().getContentAsString());
		long applicationId = node.path("application").path("id").asLong();
		String jobId = node.path("matchJobId").asText();

		AsyncJob job = asyncJobRepository.findById(jobId).orElseThrow();
		assertThat(job.getId()).isEqualTo(jobId);
		assertThat(job.getJobType()).isEqualTo(AsyncJobType.JD_MATCH);
		assertThat(job.getApplicationId()).isEqualTo(applicationId);
		assertThat(job.getStatus()).isEqualTo(AsyncJobStatus.QUEUED);
		assertThat(job.getAttemptCount()).isZero();
		assertThat(asyncJobRepository.count()).isEqualTo(1);

		ArgumentCaptor<Object> payload = ArgumentCaptor.forClass(Object.class);
		verify(jmsTemplate).convertAndSend(eq(JmsQueues.JD_MATCH), payload.capture());
		assertThat(String.valueOf(payload.getValue())).contains(jobId, String.valueOf(applicationId));
	}

	@Test
	void stageUpdatePersistsQueuedInterviewPrepJobBeforeConsumersRun() throws Exception {
		Map<String, Object> request = Map.of(
				"applicationType", "INTERNSHIP",
				"targetTitle", "Java Backend Intern",
				"organization", "Example Tech",
				"description", VALID_DESCRIPTION
		);
		MvcResult created = mockMvc.perform(post("/api/applications")
						.contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(request)))
				.andExpect(status().isCreated())
				.andReturn();
		long applicationId = objectMapper.readTree(created.getResponse().getContentAsString())
				.path("application").path("id").asLong();

		MvcResult updated = mockMvc.perform(patch("/api/applications/{id}/stage", applicationId)
						.contentType(MediaType.APPLICATION_JSON)
						.content("{\"stage\":\"ONLINE_ASSESSMENT\",\"version\":0}"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.prepJobId").isNotEmpty())
				.andReturn();
		String jobId = objectMapper.readTree(updated.getResponse().getContentAsString())
				.path("prepJobId").asText();

		AsyncJob job = asyncJobRepository.findById(jobId).orElseThrow();
		assertThat(job.getId()).isEqualTo(jobId);
		assertThat(job.getJobType()).isEqualTo(AsyncJobType.INTERVIEW_PREP);
		assertThat(job.getApplicationId()).isEqualTo(applicationId);
		assertThat(job.getStatus()).isEqualTo(AsyncJobStatus.QUEUED);
		assertThat(job.getAttemptCount()).isZero();
		assertThat(asyncJobRepository.count()).isEqualTo(2);

		ArgumentCaptor<Object> payload = ArgumentCaptor.forClass(Object.class);
		verify(jmsTemplate).convertAndSend(eq(JmsQueues.INTERVIEW_PREP), payload.capture());
		assertThat(String.valueOf(payload.getValue())).contains(jobId, String.valueOf(applicationId));
		assertThat(applicationRepository.findById(applicationId).orElseThrow().getStage())
				.isEqualTo(ApplicationStage.ONLINE_ASSESSMENT);
		var history = stageHistoryRepository.findByApplicationIdOrderByChangedAtAscIdAsc(applicationId);
		assertThat(history).hasSize(2);
		assertThat(history.get(0).getFromStage()).isNull();
		assertThat(history.get(0).getToStage()).isEqualTo(ApplicationStage.SAVED);
		assertThat(history.get(1).getFromStage()).isEqualTo(ApplicationStage.SAVED);
		assertThat(history.get(1).getToStage()).isEqualTo(ApplicationStage.ONLINE_ASSESSMENT);
	}
}
