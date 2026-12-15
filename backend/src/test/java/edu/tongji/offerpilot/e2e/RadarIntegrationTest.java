package edu.tongji.offerpilot.e2e;

import static org.awaitility.Awaitility.await;
import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.hamcrest.Matchers.greaterThan;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest(properties = {
		"spring.datasource.url=jdbc:h2:mem:radar_integration;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH",
		"offerpilot.radar.sync-script=", "offerpilot.radar.boards-script="
})
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DirtiesContext
class RadarIntegrationTest {

	@TempDir
	static Path catalog;

	@Autowired
	MockMvc mvc;

	@Autowired
	ObjectMapper mapper;

	@DynamicPropertySource
	static void loadCatalog(DynamicPropertyRegistry registry) throws IOException {
		Instant now = Instant.now();
		LocalDate today = LocalDate.ofInstant(now, ZoneId.of("Asia/Shanghai"));
		List<String> lines = new ArrayList<>();
		lines.add("""
				{"generation":"test-snapshot","asOf":"%s","calendar":[
				{"company":"Campus Lab","type":"校招","end":"%s","cities":["上海"],"url":"https://example.org/1"},
				{"company":"Expired","type":"实习","end":"%s","cities":[],"url":"https://example.org/2"}]}
				""".replace("\n", "").formatted(now, today, today.minusDays(1)));
		lines.add(posting("intern", now, today.plusDays(3), true));
		lines.add(posting("stale", now.minus(Duration.ofDays(4)), today.plusDays(5), true)
				.replace("Developer stale", "Developer intern").replace("深圳", "广州"));
		lines.add(posting("expired", now, today.minusDays(2), true));
		for (int i = 1; i <= 20; i++) {
			lines.add(posting("campus-" + i, now, today.plusDays(i + 3), true));
		}
		Files.write(catalog.resolve("jobs.jsonl"), lines);
		Files.write(catalog.resolve("boards.jsonl"), List.of(
				"{\"generation\":\"board-test\",\"asOf\":\"" + now + "\"}",
				posting("direct", now, today.plusDays(3), true)
						.replace("example:direct", "greenhouse-demo:direct")
						.replace("\"sourceId\":\"example\"", "\"sourceId\":\"greenhouse-demo\"")));
		registry.add("offerpilot.radar.directory", catalog::toString);
	}

	private static String posting(String id, Instant seen, LocalDate deadline, boolean recent) {
		boolean campus = id.startsWith("campus-");
		return """
				{"id":"example:%s","sourceId":"example","title":"Developer %s","organization":"%s",
				"cities":%s,"applicationType":"%s","degree":"本科","graduateYear":2027,"category":"后端开发",
				"description":"使用Java开发微服务，要求熟悉数据结构和操作系统，具备实际项目经验。",
				"sourceUrl":"https://example.org/jobs/%s","publishedAt":"%s","firstSeenAt":"%s",
				"lastSeenAt":"%s","deadline":"%s","recent":%s}
				""".replace("\n", "").formatted(id, id, campus ? "Campus Lab" : "Radar Lab",
				campus ? "[\"杭州\"]" : "[\"深圳\",\"上海\"]", campus ? "JOB" : "INTERNSHIP",
				id, deadline.minusDays(30), seen.minus(Duration.ofDays(7)), seen, deadline, recent);
	}

	@Test
	void isolatesTheEmployerFeedAndTracksItsStableIdentifier() throws Exception {
		var list = mvc.perform(get("/api/radar/jobs").param("direct", "true").param("query", "Radar 微服务"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.generation").value("board-test"))
				.andExpect(jsonPath("$.total").value(1))
				.andExpect(jsonPath("$.items[0].externalId").value("greenhouse-demo:direct"))
				.andReturn();
		long id = mapper.readTree(list.getResponse().getContentAsByteArray()).at("/items/0/id").asLong();
		mvc.perform(post("/api/radar/jobs/{id}/track", id)).andExpect(status().isCreated());
		mvc.perform(get("/api/radar/jobs").param("direct", "true"))
				.andExpect(jsonPath("$.items[0].alreadyTrackedApplicationId").isNumber());
		mvc.perform(get("/api/radar/jobs").param("query", "Developer direct"))
				.andExpect(jsonPath("$.total").value(0));
	}

	@Test
	void filtersBeforePagingAndKeepsExpiredJobsHiddenEvenWhenIncludingStaleJobs() throws Exception {
		mvc.perform(get("/api/radar/calendar"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$", hasSize(1)))
				.andExpect(jsonPath("$[0].company").value("Campus Lab"));

		mvc.perform(get("/api/radar/jobs").param("sort", "deadline").param("page", "2"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.generation").value("test-snapshot"))
				.andExpect(jsonPath("$.total").value(21))
				.andExpect(jsonPath("$.size").value(20))
				.andExpect(jsonPath("$.items", hasSize(1)))
				.andExpect(jsonPath("$.items[0].externalId").value("example:campus-20"));

		mvc.perform(get("/api/radar/jobs").param("includeStale", "true")
						.param("followedOnly", "true").param("companies", "Radar Lab"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.items[*].externalId", containsInAnyOrder("example:intern", "example:stale")));
	}

	@Test
	void tracksAMultiCityInternshipAndMatchesChineseRequirementsAgainstStoredExperience() throws Exception {
		mvc.perform(post("/api/experiences").contentType(MediaType.APPLICATION_JSON).content("""
						{"category":"PROJECT","title":"Campus Planner","summary":"Built a Java course planner.",
						"skills":["Java","Data Structures"]}
						"""))
				.andExpect(status().isCreated());

		var list = mvc.perform(get("/api/radar/jobs").param("city", "北京", "上海")
						.param("applicationType", "INTERNSHIP").param("query", "微服务"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.total").value(1))
				.andExpect(jsonPath("$.items[0].externalId").value("example:intern"))
				.andExpect(jsonPath("$.items[0].skills", hasItem("Data Structures")))
				.andExpect(jsonPath("$.items[0].matchScore", greaterThan(0)))
				.andExpect(jsonPath("$.items[0].alreadyTrackedApplicationId").doesNotExist())
				.andReturn();
		long postingId = mapper.readTree(list.getResponse().getContentAsByteArray()).at("/items/0/id").asLong();
		var response = mvc.perform(post("/api/radar/jobs/{id}/track", postingId))
				.andExpect(status().isCreated())
				.andExpect(jsonPath("$.application.stage").value("SAVED"))
				.andExpect(jsonPath("$.application.applicationType").value("INTERNSHIP"))
				.andExpect(jsonPath("$.matchJobId").isNotEmpty())
				.andReturn();
		var created = mapper.readTree(response.getResponse().getContentAsByteArray());
		long applicationId = created.at("/application/id").asLong();
		await().atMost(Duration.ofSeconds(10)).untilAsserted(() ->
				mvc.perform(get("/api/jobs/{id}", created.path("matchJobId").asText()))
						.andExpect(status().isOk())
						.andExpect(jsonPath("$.status").value("COMPLETED"))
						.andExpect(jsonPath("$.applicationId").value(applicationId)));

		mvc.perform(get("/api/applications/{id}/match", applicationId))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.aiMode").value("FALLBACK"))
				.andExpect(jsonPath("$.matchedSkills", hasItem("Data Structures")))
				.andExpect(jsonPath("$.missingSkills", hasItem("Operating Systems")))
				.andExpect(jsonPath("$.tailoredResumeMarkdown").isNotEmpty());
		mvc.perform(get("/api/radar/jobs").param("city", "深圳"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.items[0].alreadyTrackedApplicationId").value(applicationId));
		mvc.perform(post("/api/radar/jobs/{id}/track", postingId)).andExpect(status().isConflict());
		var other = mvc.perform(get("/api/radar/jobs").param("city", "广州").param("includeStale", "true"))
				.andExpect(jsonPath("$.items[0].alreadyTrackedApplicationId").doesNotExist())
				.andExpect(jsonPath("$.items[0].recent").value(false))
				.andReturn();
		long otherId = mapper.readTree(other.getResponse().getContentAsByteArray()).at("/items/0/id").asLong();
		mvc.perform(post("/api/radar/jobs/{id}/track", otherId)).andExpect(status().isCreated());
	}
}
