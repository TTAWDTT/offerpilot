package edu.tongji.offerpilot.profile;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import edu.tongji.offerpilot.shared.repository.StudentProfileRepository;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ProfileControllerTest {

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private ObjectMapper objectMapper;

	@Autowired
	private StudentProfileRepository repository;

	@BeforeEach
	void cleanUp() {
		repository.deleteAll();
	}

	@Test
	void getProfileBeforeSaveReturnsEmptyDefaultShell() throws Exception {
		mockMvc.perform(get("/api/profile"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.fullName").value(""))
				.andExpect(jsonPath("$.university").value(nullValue()))
				.andExpect(jsonPath("$.major").value(nullValue()))
				.andExpect(jsonPath("$.graduationYear").value(nullValue()))
				.andExpect(jsonPath("$.targetCities", hasSize(0)))
				.andExpect(jsonPath("$.targetRoles", hasSize(0)))
				.andExpect(jsonPath("$.selfIntroduction").value(""))
				.andExpect(jsonPath("$.coreSkills", hasSize(0)))
				.andExpect(jsonPath("$.links", hasSize(0)))
				.andExpect(jsonPath("$.updatedAt").isNotEmpty());

		assertThat(repository.count()).isZero();
	}

	@Test
	void putProfileAcceptsMinimalRequestAndFillsDefaults() throws Exception {
		mockMvc.perform(put("/api/profile")
						.contentType(MediaType.APPLICATION_JSON)
						.content("{\"fullName\":\"  Alex Chen  \"}"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.fullName").value("Alex Chen"))
				.andExpect(jsonPath("$.university").value(nullValue()))
				.andExpect(jsonPath("$.major").value(nullValue()))
				.andExpect(jsonPath("$.graduationYear").value(nullValue()))
				.andExpect(jsonPath("$.targetCities", hasSize(0)))
				.andExpect(jsonPath("$.targetRoles", hasSize(0)))
				.andExpect(jsonPath("$.selfIntroduction").value(""))
				.andExpect(jsonPath("$.coreSkills", hasSize(0)))
				.andExpect(jsonPath("$.links", hasSize(0)))
				.andExpect(jsonPath("$.updatedAt").isNotEmpty());

		assertThat(repository.count()).isEqualTo(1);
	}

	@Test
	void putProfileNormalizesListsAndPersistsAllFields() throws Exception {
		String body = """
				{
				  "fullName": "  Alex Chen  ",
				  "university": "  Tongji University  ",
				  "major": "  Computer Science  ",
				  "graduationYear": 2027,
				  "targetCities": [" Shanghai ", "shanghai", "Beijing"],
				  "targetRoles": ["Backend  Engineer", "backend engineer", "Java Developer"],
				  "selfIntroduction": "  Backend-focused CS student.  ",
				  "coreSkills": ["Java", " java ", "Spring  Boot", "JAVA"],
				  "links": [" https://example.com/alex ", "https://github.com/alex"]
				}
				""";

		mockMvc.perform(put("/api/profile").contentType(MediaType.APPLICATION_JSON).content(body))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.fullName").value("Alex Chen"))
				.andExpect(jsonPath("$.university").value("Tongji University"))
				.andExpect(jsonPath("$.major").value("Computer Science"))
				.andExpect(jsonPath("$.graduationYear").value(2027))
				.andExpect(jsonPath("$.targetCities", contains("Shanghai", "Beijing")))
				.andExpect(jsonPath("$.targetRoles", contains("Backend Engineer", "Java Developer")))
				.andExpect(jsonPath("$.selfIntroduction").value("Backend-focused CS student."))
				.andExpect(jsonPath("$.coreSkills", contains("Java", "Spring Boot")))
				.andExpect(jsonPath("$.links", contains("https://example.com/alex", "https://github.com/alex")))
				.andExpect(jsonPath("$.updatedAt").isNotEmpty());

		assertThat(repository.count()).isEqualTo(1);

		mockMvc.perform(get("/api/profile"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.fullName").value("Alex Chen"))
				.andExpect(jsonPath("$.targetCities", contains("Shanghai", "Beijing")))
				.andExpect(jsonPath("$.coreSkills", contains("Java", "Spring Boot")))
				.andExpect(jsonPath("$.links", contains("https://example.com/alex", "https://github.com/alex")));
	}

	@Test
	void putProfileUpdatesExistingRowInsteadOfInsertingAnother() throws Exception {
		mockMvc.perform(put("/api/profile")
						.contentType(MediaType.APPLICATION_JSON)
						.content("{\"fullName\":\"Alex Chen\"}"))
				.andExpect(status().isOk());

		mockMvc.perform(put("/api/profile")
						.contentType(MediaType.APPLICATION_JSON)
						.content("{\"fullName\":\"Alex Chen\",\"university\":\"Tongji University\",\"coreSkills\":[\"Java\"]}"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.fullName").value("Alex Chen"))
				.andExpect(jsonPath("$.university").value("Tongji University"))
				.andExpect(jsonPath("$.coreSkills", contains("Java")));

		assertThat(repository.count()).isEqualTo(1);
	}

	@Test
	void putProfileRejectsMissingBodyAndValidatesAllBounds() throws Exception {
		mockMvc.perform(put("/api/profile").contentType(MediaType.APPLICATION_JSON))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("MALFORMED_REQUEST"));

		mockMvc.perform(put("/api/profile")
						.contentType(MediaType.APPLICATION_JSON)
						.content("{\"fullName\":\"   \"}"))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.message").value("Student profile validation failed"))
				.andExpect(jsonPath("$.details", contains("fullName: must not be blank")));

		Map<String, Object> body = new LinkedHashMap<>();
		body.put("fullName", "a".repeat(81));
		body.put("university", "u".repeat(121));
		body.put("major", "m".repeat(121));
		body.put("graduationYear", 2019);
		body.put("targetCities", tagList("c".repeat(41), 11));
		body.put("targetRoles", tagList("r".repeat(61), 11));
		body.put("selfIntroduction", "s".repeat(1501));
		body.put("coreSkills", tagList("k".repeat(41), 31));
		body.put("links", tagList("h".repeat(301), 6));

		mockMvc.perform(put("/api/profile")
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(body)))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("BAD_REQUEST"))
				.andExpect(jsonPath("$.message").value("Student profile validation failed"))
				.andExpect(jsonPath("$.details", hasSize(13)));

		body.put("fullName", "Alex Chen");
		body.put("university", null);
		body.put("major", null);
		body.put("graduationYear", 2036);
		body.put("targetCities", List.of());
		body.put("targetRoles", List.of("  "));
		body.put("selfIntroduction", "");
		body.put("coreSkills", List.of());
		body.put("links", List.of("   "));

		mockMvc.perform(put("/api/profile")
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(body)))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.details", contains(
						"graduationYear: must be between 2020 and 2035",
						"targetRoles[0]: must not be blank",
						"links[0]: must not be blank")));
	}

	@Test
	void putProfileCountsFullNameLengthInCodePoints() throws Exception {
		String eightyAscii = "a".repeat(80);
		String eightyOneEmoji = "😀".repeat(81);

		mockMvc.perform(put("/api/profile")
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(Map.of("fullName", eightyAscii))))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.fullName").value(eightyAscii));

		mockMvc.perform(put("/api/profile")
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(Map.of("fullName", eightyOneEmoji))))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.details", contains("fullName: must be at most 80 code points")));
	}

	private static List<String> tagList(String firstItem, int size) {
		List<String> items = new ArrayList<>();
		items.add(firstItem);
		for (int i = 1; i < size; i++) {
			items.add("item-" + i);
		}
		return items;
	}
}
