package edu.tongji.offerpilot.e2e;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import edu.tongji.offerpilot.ai.MatchReportResponse;
import edu.tongji.offerpilot.application.CreateApplicationResponse;
import edu.tongji.offerpilot.experience.ExperienceCardResponse;
import edu.tongji.offerpilot.jms.AsyncJobAcceptedResponse;
import java.io.IOException;
import java.time.Duration;
import java.util.Arrays;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

@SpringBootTest(properties = {
		"spring.datasource.url=jdbc:h2:mem:resume_rematch;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH",
		"offerpilot.radar.directory=target/test-data/empty-radar",
		"offerpilot.radar.sync-script=", "offerpilot.radar.boards-script="
})
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DirtiesContext
class ResumeRematchIntegrationTest {

	@Autowired
	MockMvc mvc;

	@Autowired
	ObjectMapper mapper;

	@Test
	void rematchesTheSameApplicationAfterImportingTwoProjectsIntoAnEmptyLibrary() throws Exception {
		mvc.perform(get("/api/experiences")).andExpect(status().isOk()).andExpect(jsonPath("$", hasSize(0)));
		var created = body(mvc.perform(post("/api/applications").contentType(MediaType.APPLICATION_JSON).content("""
				{"applicationType":"INTERNSHIP","targetTitle":"Backend Intern","organization":"Example Lab",
				 "description":"Build Java services using Spring Boot, Redis and SQL.","topN":2}
				""")).andExpect(status().isCreated()), CreateApplicationResponse.class);
		long id = created.application().id();
		awaitJob(created.matchJobId(), "JD_MATCH");
		var initial = report(id);
		assertThat(initial.selectedCardIds()).isEmpty();
		assertThat(initial.matchScore()).isZero();

		String resume = """
				Library Reservations
				- Built a Java booking service using Spring Boot and Redis for 12 rooms.

				Reading Trends
				- Created a Python and SQL dashboard for 6 reading groups.
				""";
		var parsed = body(mvc.perform(post("/api/resumes/parse-text").contentType(MediaType.APPLICATION_JSON)
						.content(mapper.writeValueAsBytes(Map.of("rawText", resume))))
				.andExpect(status().isAccepted()), AsyncJobAcceptedResponse.class);
		awaitJob(parsed.jobId(), "RESUME_PARSE");
		var cards = body(mvc.perform(get("/api/experiences")).andExpect(status().isOk()), ExperienceCardResponse[].class);
		assertThat(cards).extracting(ExperienceCardResponse::title)
				.containsExactlyInAnyOrder("Library Reservations", "Reading Trends");
		long bookingId = Arrays.stream(cards).filter(card -> card.title().equals("Library Reservations"))
				.findFirst().orElseThrow().id();

		var best = rematch(id, 1);
		assertThat(best.id()).isNotEqualTo(initial.id());
		assertThat(best.selectedCardIds()).containsExactly(bookingId);
		assertThat(best.tailoredResumeMarkdown())
				.contains("Backend Intern", "Example Lab", "Library Reservations", "12 rooms")
				.doesNotContain("Guidance", "Reading Trends", "6 reading groups");

		var both = rematch(id, 2);
		assertThat(both.id()).isNotEqualTo(best.id());
		assertThat(both.selectedCardIds()).containsExactlyInAnyOrder(cards[0].id(), cards[1].id());
		assertThat(both.tailoredResumeMarkdown())
				.contains("Backend Intern", "Example Lab", "12 rooms", "6 reading groups")
				.doesNotContain("Guidance");
		mvc.perform(get("/api/applications")).andExpect(status().isOk())
				.andExpect(jsonPath("$", hasSize(1))).andExpect(jsonPath("$[0].id").value(id));
	}

	private MatchReportResponse rematch(long id, int topN) throws Exception {
		var job = body(mvc.perform(post("/api/applications/{id}/match", id).contentType(MediaType.APPLICATION_JSON)
						.content(mapper.writeValueAsBytes(Map.of("topN", topN))))
				.andExpect(status().isAccepted()), AsyncJobAcceptedResponse.class);
		awaitJob(job.jobId(), "JD_MATCH");
		return report(id);
	}

	private void awaitJob(String jobId, String jobType) {
		await().atMost(Duration.ofSeconds(10)).untilAsserted(() ->
				mvc.perform(get("/api/jobs/{id}", jobId)).andExpect(status().isOk())
						.andExpect(jsonPath("$.jobType").value(jobType))
						.andExpect(jsonPath("$.status").value("COMPLETED")));
	}

	private MatchReportResponse report(long id) throws Exception {
		return body(mvc.perform(get("/api/applications/{id}/match", id)).andExpect(status().isOk())
				.andExpect(jsonPath("$.applicationId").value(id)), MatchReportResponse.class);
	}

	private <T> T body(ResultActions response, Class<T> type) throws IOException {
		return mapper.readValue(response.andReturn().getResponse().getContentAsByteArray(), type);
	}
}
