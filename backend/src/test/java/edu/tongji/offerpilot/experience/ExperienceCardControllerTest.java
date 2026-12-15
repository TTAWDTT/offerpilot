package edu.tongji.offerpilot.experience;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import edu.tongji.offerpilot.shared.entity.ExperienceCard;
import edu.tongji.offerpilot.shared.repository.ExperienceCardRepository;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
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
class ExperienceCardControllerTest {

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private ObjectMapper objectMapper;

	@Autowired
	private ExperienceCardRepository repository;

	@BeforeEach
	void cleanUp() {
		repository.deleteAll();
	}

	@Test
	void createCardNormalizesFieldsAndSkillTags() throws Exception {
		String body = """
				{
				  "category": "PROJECT",
				  "title": "  Campus Marketplace Backend  ",
				  "organization": "  Tongji University  ",
				  "timeframe": "2025",
				  "summary": "  Built a Spring Boot service for campus trading.  ",
				  "highlights": ["  Designed REST APIs ", "Ran load tests"],
				  "skills": ["Java", " java ", "Spring  Boot", "JAVA"]
				}
				""";

		mockMvc.perform(post("/api/experiences").contentType(MediaType.APPLICATION_JSON).content(body))
				.andExpect(status().isCreated())
				.andExpect(jsonPath("$.id").isNumber())
				.andExpect(jsonPath("$.category").value("PROJECT"))
				.andExpect(jsonPath("$.title").value("Campus Marketplace Backend"))
				.andExpect(jsonPath("$.organization").value("Tongji University"))
				.andExpect(jsonPath("$.summary").value("Built a Spring Boot service for campus trading."))
				.andExpect(jsonPath("$.highlights", contains("Designed REST APIs", "Ran load tests")))
				.andExpect(jsonPath("$.skills", contains("Java", "Spring Boot")))
				.andExpect(jsonPath("$.createdAt").isNotEmpty())
				.andExpect(jsonPath("$.updatedAt").isNotEmpty());

		assertThat(repository.count()).isEqualTo(1);
	}

	@Test
	void createCardAcceptsOptionalFieldsMissing() throws Exception {
		String body = """
				{"category":"AWARD","title":"Dean List","summary":"Top 5 percent of the cohort."}
				""";

		mockMvc.perform(post("/api/experiences").contentType(MediaType.APPLICATION_JSON).content(body))
				.andExpect(status().isCreated())
				.andExpect(jsonPath("$.organization").value(nullValue()))
				.andExpect(jsonPath("$.timeframe").value(nullValue()))
				.andExpect(jsonPath("$.highlights", hasSize(0)))
				.andExpect(jsonPath("$.skills", hasSize(0)));
	}

	@Test
	void createCardValidatesCodePointBoundsAndRequiredFields() throws Exception {
		String tooLongTitle = "a".repeat(121);
		String tooLongSummary = "b".repeat(2001);
		String card = """
				{"category":"COURSE","title":"%s","summary":"%s"}
				""".formatted(tooLongTitle, tooLongSummary);

		mockMvc.perform(post("/api/experiences").contentType(MediaType.APPLICATION_JSON).content(card))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("BAD_REQUEST"))
				.andExpect(jsonPath("$.message").value("Experience card validation failed"))
				.andExpect(jsonPath("$.details", hasSize(2)));

		mockMvc.perform(post("/api/experiences").contentType(MediaType.APPLICATION_JSON)
						.content("{\"category\":\"PROJECT\",\"title\":\"   \",\"summary\":\"   \"}"))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("BAD_REQUEST"));

		mockMvc.perform(post("/api/experiences").contentType(MediaType.APPLICATION_JSON)
						.content("{\"category\":\"UNKNOWN\",\"title\":\"X\",\"summary\":\"Y\"}"))
				.andExpect(status().isBadRequest());
	}

	@Test
	void createCardCountsTitleLengthInCodePoints() throws Exception {
		String exactly120 = "a".repeat(120);
		String body = objectMapper.writeValueAsString(java.util.Map.of(
				"category", "RESEARCH",
				"title", exactly120,
				"summary", "Worked on distributed systems."
		));

		mockMvc.perform(post("/api/experiences").contentType(MediaType.APPLICATION_JSON).content(body))
				.andExpect(status().isCreated())
				.andExpect(jsonPath("$.title").value(exactly120));

		String overLimit = "🚀".repeat(121);
		String tooLongBody = objectMapper.writeValueAsString(java.util.Map.of(
				"category", "RESEARCH",
				"title", overLimit,
				"summary", "Worked on distributed systems."
		));
		mockMvc.perform(post("/api/experiences").contentType(MediaType.APPLICATION_JSON).content(tooLongBody))
				.andExpect(status().isBadRequest());
	}

	@Test
	void createCardRejectsTooManyHighlightsAndSkillsAndOversizedSkill() throws Exception {
		String highlights = String.join(",", java.util.Collections.nCopies(11, "\"bullet\""));
		String skills = String.join(",", java.util.Collections.nCopies(31, "\"Java\""));
		String body = """
				{"category":"PROJECT","title":"X","summary":"Y","highlights":[%s],"skills":[%s]}
				""".formatted(highlights, skills);

		mockMvc.perform(post("/api/experiences").contentType(MediaType.APPLICATION_JSON).content(body))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("BAD_REQUEST"))
				.andExpect(jsonPath("$.details", hasSize(2)));

		String oversizedSkill = objectMapper.writeValueAsString(java.util.Map.of(
				"category", "PROJECT",
				"title", "X",
				"summary", "Y",
				"skills", java.util.List.of("s".repeat(41))
		));
		mockMvc.perform(post("/api/experiences").contentType(MediaType.APPLICATION_JSON).content(oversizedSkill))
				.andExpect(status().isBadRequest());
	}

	@Test
	void listOrdersByUpdatedAtDescThenIdDescAndFiltersByCategoryAndSkill() throws Exception {
		OffsetDateTime older = OffsetDateTime.of(2026, 1, 1, 10, 0, 0, 0, ZoneOffset.UTC);
		OffsetDateTime newer = OffsetDateTime.of(2026, 1, 2, 10, 0, 0, 0, ZoneOffset.UTC);

		ExperienceCard first = saveCard("PROJECT", "Alpha", older, "[\"Java\"]");
		ExperienceCard second = saveCard("PROJECT", "Beta", older, "[\"Spring Boot\"]");
		ExperienceCard third = saveCard("INTERNSHIP", "Gamma", newer, "[\"java\",\"SQL\"]");

		mockMvc.perform(get("/api/experiences"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$", hasSize(3)))
				.andExpect(jsonPath("$[0].id").value(third.getId()))
				.andExpect(jsonPath("$[1].id").value(second.getId()))
				.andExpect(jsonPath("$[2].id").value(first.getId()));

		mockMvc.perform(get("/api/experiences").param("category", "PROJECT"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$", hasSize(2)))
				.andExpect(jsonPath("$[0].id").value(second.getId()))
				.andExpect(jsonPath("$[1].id").value(first.getId()));

		mockMvc.perform(get("/api/experiences").param("skill", "JAVA"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$", hasSize(2)))
				.andExpect(jsonPath("$[0].id").value(third.getId()))
				.andExpect(jsonPath("$[1].id").value(first.getId()));

		mockMvc.perform(get("/api/experiences").param("category", "PROJECT").param("skill", "spring boot"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$", hasSize(1)))
				.andExpect(jsonPath("$[0].id").value(second.getId()));
	}

	@Test
	void getUpdateAndDeleteHandleExistingAndMissingCards() throws Exception {
		String createBody = """
				{"category":"COURSE","title":"Databases","summary":"Relational design project.","skills":["SQL"]}
				""";
		MvcResult created = mockMvc.perform(post("/api/experiences")
						.contentType(MediaType.APPLICATION_JSON).content(createBody))
				.andExpect(status().isCreated())
				.andReturn();
		JsonNode node = objectMapper.readTree(created.getResponse().getContentAsString());
		long id = node.get("id").asLong();

		mockMvc.perform(get("/api/experiences/{id}", id))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.title").value("Databases"));

		String updateBody = """
				{"category":"PROJECT","title":"Distributed Databases","summary":"Built a partitioned store.","skills":["SQL","Go"]}
				""";
		mockMvc.perform(put("/api/experiences/{id}", id)
						.contentType(MediaType.APPLICATION_JSON).content(updateBody))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.category").value("PROJECT"))
				.andExpect(jsonPath("$.title").value("Distributed Databases"))
				.andExpect(jsonPath("$.skills", contains("SQL", "Go")));

		mockMvc.perform(delete("/api/experiences/{id}", id))
				.andExpect(status().isNoContent());
		mockMvc.perform(get("/api/experiences/{id}", id))
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.code").value("NOT_FOUND"));
		mockMvc.perform(delete("/api/experiences/{id}", id))
				.andExpect(status().isNotFound());
		mockMvc.perform(put("/api/experiences/{id}", id)
						.contentType(MediaType.APPLICATION_JSON).content(createBody))
				.andExpect(status().isNotFound());
	}

	private ExperienceCard saveCard(String category, String title, OffsetDateTime updatedAt, String skillsJson) {
		ExperienceCard card = new ExperienceCard();
		card.setWorkspaceId("default");
		card.setCategory(edu.tongji.offerpilot.shared.model.ExperienceCategory.valueOf(category));
		card.setTitle(title);
		card.setSummary("Summary for " + title);
		card.setHighlightsJson("[]");
		card.setSkillsJson(skillsJson);
		card.setCreatedAt(updatedAt);
		card.setUpdatedAt(updatedAt);
		return repository.saveAndFlush(card);
	}
}
