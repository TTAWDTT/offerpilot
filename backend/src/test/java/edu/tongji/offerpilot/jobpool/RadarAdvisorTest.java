package edu.tongji.offerpilot.jobpool;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.nullValue;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import edu.tongji.offerpilot.ai.AiGateway;
import edu.tongji.offerpilot.ai.AiProperties;
import edu.tongji.offerpilot.ai.DeterministicFallbackEngine;
import edu.tongji.offerpilot.ai.LlmClient;
import edu.tongji.offerpilot.shared.entity.ExperienceCard;
import edu.tongji.offerpilot.shared.entity.StudentProfile;
import edu.tongji.offerpilot.shared.error.GlobalExceptionHandler;
import edu.tongji.offerpilot.shared.repository.ExperienceCardRepository;
import edu.tongji.offerpilot.shared.repository.StudentProfileRepository;
import edu.tongji.offerpilot.shared.util.JsonCodec;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Optional;
import java.util.stream.LongStream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class RadarAdvisorTest {
	private final ObjectMapper mapper = new ObjectMapper().findAndRegisterModules();
	private final JsonCodec json = new JsonCodec(mapper);
	private final LlmClient client = mock(LlmClient.class);
	private final AiProperties properties = new AiProperties();
	private final StudentProfileRepository profiles = mock(StudentProfileRepository.class);
	private final ExperienceCardRepository cards = mock(ExperienceCardRepository.class);
	private MockMvc mvc;
	private long campus;
	private long direct;

	@BeforeEach
	void prepare(@TempDir Path directory) throws Exception {
		String header = """
				{"generation":"sample","asOf":"2026-12-14T10:00:00Z"}
				""";
		Files.writeString(directory.resolve("jobs.jsonl"), header + """
				{"id":"a:1","sourceId":"a","title":"算法实习","organization":"Lab","cities":["北京"],
				"applicationType":"INTERNSHIP","graduateYear":2028,"category":"算法","description":"用 Python 训练视觉模型。"}
				""".replace("\n", ""));
		Files.writeString(directory.resolve("boards.jsonl"), header + """
				{"id":"b:2","sourceId":"b","title":"后端开发","organization":"Tech","cities":["上海"],
				"applicationType":"JOB","category":"后端","sourceUrl":"https://example.test/posting",
				"description":"联系方式 hr@example.test；负责 Java 和 Redis 服务开发。仅在本地保存的完整描述。"}
				""".replace("\n", ""));
		var refresh = new RadarRefresh(mapper, directory.toString(), "", "", "python3");
		campus = refresh.feed(false).snapshot().jobs().keySet().iterator().next();
		direct = refresh.feed(true).snapshot().jobs().keySet().iterator().next();
		StudentProfile student = new StudentProfile();
		student.setFullName("Candidate Name");
		student.setTargetCitiesJson(json.toJson(List.of("上海")));
		student.setTargetRolesJson(json.toJson(List.of("后端", "Candidate Name", "13900001111")));
		student.setCoreSkillsJson(json.toJson(List.of("Java")));
		student.setLinksJson(json.toJson(List.of("https://example.test/private")));
		when(profiles.findById("default")).thenReturn(Optional.of(student));
		ExperienceCard experience = new ExperienceCard();
		experience.setTitle("Private project");
		experience.setSummary("Built a service in Spring Boot. Candidate Name student@example.test");
		when(cards.findByWorkspaceIdOrderByUpdatedAtDescIdDesc("default")).thenReturn(List.of(experience));
		properties.setApiKey("offline-test");
		properties.setModel("test-model");
		var ai = new AiGateway(properties, client, new DeterministicFallbackEngine(json), new SimpleMeterRegistry(), mapper);
		var radar = new RadarRecommendations(refresh, profiles, cards, null, null, json);
		mvc = MockMvcBuilders.standaloneSetup(new RadarController(radar, refresh, new RadarAdvisor(radar, ai, json)))
				.setControllerAdvice(new GlobalExceptionHandler()).build();
	}

	@Test
	void mapsRankedIndexesToTheSuppliedJobsAndLimitsWhatLeavesTheWorkspace() throws Exception {
		when(client.completeJson(anyString(), anyString())).thenAnswer(call -> {
			assertThat(call.<String>getArgument(1)).contains("后端", "Spring Boot", "负责 Java 和 Redis 服务开发")
					.doesNotContainIgnoringCase("Candidate Name", "13900001111", "Private project", "@", "https://",
							"仅在本地保存", Long.toString(campus), Long.toString(direct));
			return """
					{"recommendations":[{"index":2,"reason":"具备 Java 经验","gap":"核实缓存实践"}]}
					""";
		});
		recommend(List.of(campus, direct)).andExpect(status().isOk())
				.andExpect(jsonPath("$.aiMode").value("LLM"))
				.andExpect(jsonPath("$.model").value("test-model"))
				.andExpect(jsonPath("$.recommendations.length()").value(1))
				.andExpect(jsonPath("$.recommendations[0].id").value(direct))
				.andExpect(jsonPath("$.recommendations[0].gap").value("核实缓存实践"));
	}

	@Test
	void keepsOriginalIdsAfterRemovingIncompatibleGraduationYears() throws Exception {
		var student = new StudentProfile();
		student.setFullName("Example");
		student.setGraduationYear(2027);
		student.setTargetRolesJson("[\"后端\"]");
		when(profiles.findById("default")).thenReturn(Optional.of(student));
		when(client.completeJson(anyString(), anyString())).thenAnswer(call -> {
			assertThat(call.<String>getArgument(1)).contains("2027", "后端开发").doesNotContain("算法实习");
			return """
					{"recommendations":[{"index":1,"reason":"方向匹配","gap":"核实实习时间"}]}
					""";
		});
		recommend(List.of(campus, direct)).andExpect(status().isOk())
				.andExpect(jsonPath("$.recommendations[0].id").value(direct));
	}

	@Test
	void fallsBackOnInvalidOrRepeatedIndicesUsingRealLocalScores() throws Exception {
		String pick = """
				{"index":1,"reason":"具备经验","gap":"核实条件"}
				""";
		when(client.completeJson(anyString(), anyString())).thenReturn(
				"{\"recommendations\":[" + pick.replace("1", "3") + "]}",
				"{\"recommendations\":[" + pick + "," + pick + "]}");
		for (int i = 0; i < 2; i++) {
			recommend(List.of(campus, direct)).andExpect(status().isOk())
					.andExpect(jsonPath("$.aiMode").value("FALLBACK"))
					.andExpect(jsonPath("$.model").value(nullValue()))
					.andExpect(jsonPath("$.recommendations[0].id").value(direct))
					.andExpect(jsonPath("$.recommendations[0].reason", containsString("Java")))
					.andExpect(jsonPath("$.recommendations[0].gap", containsString("Redis")));
		}
	}

	@Test
	void rejectsInvalidCandidatesOrMissingEvidenceBeforeCallingTheModel() throws Exception {
		recommend(List.of()).andExpect(status().isBadRequest());
		recommend(LongStream.rangeClosed(1, 21).boxed().toList()).andExpect(status().isBadRequest());
		recommend(List.of(campus, campus)).andExpect(status().isBadRequest());
		recommend(List.of(campus, -1L)).andExpect(status().isNotFound());
		when(profiles.findById("default")).thenReturn(Optional.empty());
		when(cards.findByWorkspaceIdOrderByUpdatedAtDescIdDesc("default")).thenReturn(List.of());
		recommend(List.of(campus)).andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.message", containsString("Add target roles")));
		verifyNoInteractions(client);
	}

	private ResultActions recommend(List<Long> ids) throws Exception {
		return mvc.perform(post("/api/radar/recommend").contentType(MediaType.APPLICATION_JSON)
				.content(json.toJson(new RadarController.Selection(ids))));
	}
}
