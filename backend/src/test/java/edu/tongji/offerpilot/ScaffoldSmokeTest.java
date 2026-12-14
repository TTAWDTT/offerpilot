package edu.tongji.offerpilot;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import edu.tongji.offerpilot.shared.entity.ApplicationRecord;
import edu.tongji.offerpilot.shared.entity.AsyncJob;
import edu.tongji.offerpilot.shared.entity.JobPoolItem;
import edu.tongji.offerpilot.shared.entity.StudentProfile;
import edu.tongji.offerpilot.shared.jms.AsyncJobDispatcher;
import edu.tongji.offerpilot.shared.jms.JdMatchMessage;
import edu.tongji.offerpilot.shared.model.ApplicationStage;
import edu.tongji.offerpilot.shared.model.ApplicationType;
import edu.tongji.offerpilot.shared.model.JobPoolSource;
import edu.tongji.offerpilot.shared.repository.ApplicationRepository;
import edu.tongji.offerpilot.shared.repository.AsyncJobRepository;
import edu.tongji.offerpilot.shared.repository.JobPoolItemRepository;
import edu.tongji.offerpilot.shared.repository.StudentProfileRepository;
import edu.tongji.offerpilot.shared.util.JsonCodec;
import io.micrometer.core.instrument.MeterRegistry;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.actuate.observability.AutoConfigureObservability;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jms.core.JmsTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
@AutoConfigureObservability
@ActiveProfiles("test")
class ScaffoldSmokeTest {

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private ApplicationRepository applicationRepository;

	@Autowired
	private AsyncJobRepository asyncJobRepository;

	@Autowired
	private StudentProfileRepository studentProfileRepository;

	@Autowired
	private JobPoolItemRepository jobPoolItemRepository;

	@Autowired
	private AsyncJobDispatcher asyncJobDispatcher;

	@Autowired
	private JmsTemplate jmsTemplate;

	@Autowired
	private JsonCodec jsonCodec;

	@Autowired
	private MeterRegistry meterRegistry;

	@Test
	void actuatorHealthPrometheusAndOpenApiAreUp() throws Exception {
		mockMvc.perform(get("/actuator/health"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.status").value("UP"));

		String prometheusBody = mockMvc.perform(get("/actuator/prometheus"))
				.andExpect(status().isOk())
				.andReturn()
				.getResponse()
				.getContentAsString();
		assertThat(prometheusBody).contains("jvm_");

		mockMvc.perform(get("/v3/api-docs"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.info.title").value("OfferPilot API"));
	}

	@Test
	void embeddedArtemisDeliversMessagesOnDedicatedProbeQueue() {
		String probeQueue = "offerpilot.scaffold.probe";
		JdMatchMessage outgoing = new JdMatchMessage("probe-1", "default", 99L, 3);
		jmsTemplate.convertAndSend(probeQueue, jsonCodec.toJson(outgoing));

		jmsTemplate.setReceiveTimeout(2000L);
		Object rawMessage = jmsTemplate.receiveAndConvert(probeQueue);
		assertThat(rawMessage).isInstanceOf(String.class);
		JdMatchMessage incoming = jsonCodec.fromJson((String) rawMessage, JdMatchMessage.class);
		assertThat(incoming).isEqualTo(outgoing);
	}

	@Test
	void asyncJobDispatcherPersistsJobAndRecordsMetric() {
		ApplicationRecord app = new ApplicationRecord();
		app.setApplicationType(ApplicationType.INTERNSHIP);
		app.setTargetTitle("Java Backend Intern");
		app.setOrganization("Example Tech");
		app.setDescription("Build Spring Boot microservices with PostgreSQL and Jakarta JMS queues.");
		app.setStage(ApplicationStage.SAVED);
		app.setTopN(3);
		ApplicationRecord saved = applicationRepository.save(app);

		double beforeCount = meterRegistry.counter("offerpilot.jms.jobs.enqueued", "type", "JD_MATCH").count();
		AsyncJob job = asyncJobDispatcher.enqueueJdMatch("default", saved.getId(), 3);

		AsyncJob persisted = asyncJobRepository.findById(job.getId()).orElseThrow();
		assertThat(persisted.getApplicationId()).isEqualTo(saved.getId());
		double afterCount = meterRegistry.counter("offerpilot.jms.jobs.enqueued", "type", "JD_MATCH").count();
		assertThat(afterCount).isEqualTo(beforeCount + 1.0);
	}

	@Test
	void v2ProfileAndDomesticJobPoolTablesPersistAndSyncDispatches() {
		StudentProfile profile = new StudentProfile();
		profile.setWorkspaceId("default");
		profile.setFullName("Zhen Luo");
		profile.setUniversity("Tongji University");
		profile.setMajor("Computer Science");
		profile.setGraduationYear(2027);
		profile.setTargetCitiesJson("[\"Shanghai\",\"Hangzhou\"]");
		profile.setTargetRolesJson("[\"Java Backend\"]");
		profile.setSelfIntroduction("CS undergraduate focusing on Java backend and JMS.");
		profile.setCoreSkillsJson("[\"Java\",\"Spring Boot\"]");
		studentProfileRepository.save(profile);

		JobPoolItem item = new JobPoolItem();
		item.setWorkspaceId("default");
		item.setSource(JobPoolSource.CURATED_CHINA_CAMPUS);
		item.setExternalId("campus-java-sh-1");
		item.setTitle("Java Backend Intern");
		item.setOrganization("ByteDance");
		item.setCity("Shanghai");
		item.setSalaryRange("400-500 RMB/day");
		item.setApplicationType(ApplicationType.INTERNSHIP);
		item.setDescription("Build high-throughput Java services with Spring Boot and message queues.");
		item.setSkillsJson("[\"Java\",\"Spring Boot\",\"JMS\"]");
		JobPoolItem savedItem = jobPoolItemRepository.save(item);

		assertThat(studentProfileRepository.findById("default")).isPresent();
		assertThat(jobPoolItemRepository.findById(savedItem.getId())).isPresent();

		AsyncJob syncJob = asyncJobDispatcher.enqueueJobFeedSync("default", false);
		assertThat(asyncJobRepository.findById(syncJob.getId())).isPresent();
	}
}
