package edu.tongji.offerpilot.applicationlist;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import edu.tongji.offerpilot.application.ApplicationMapper;
import edu.tongji.offerpilot.shared.entity.ApplicationRecord;
import edu.tongji.offerpilot.shared.repository.ApplicationRepository;
import edu.tongji.offerpilot.shared.repository.InterviewNoteRepository;
import edu.tongji.offerpilot.shared.repository.InterviewPrepPackRepository;
import edu.tongji.offerpilot.shared.repository.MatchReportRepository;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ApplicationListResponseEquivalenceTest {

	private static final String WORKSPACE = "default";

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private ObjectMapper objectMapper;

	@Autowired
	private ApplicationMapper applicationMapper;

	@Autowired
	private ApplicationRepository applicationRepository;

	@Autowired
	private MatchReportRepository matchReportRepository;

	@Autowired
	private InterviewPrepPackRepository prepPackRepository;

	@Autowired
	private InterviewNoteRepository noteRepository;

	@Autowired
	private JdbcTemplate jdbcTemplate;

	private ApplicationListFixture fixture;

	@BeforeEach
	void setUp() {
		fixture = new ApplicationListFixture(applicationRepository, matchReportRepository,
				prepPackRepository, noteRepository, jdbcTemplate);
		fixture.clean();
	}

	@AfterEach
	void tearDown() {
		fixture.clean();
	}

	@Test
	void fullListMatchesSingleRecordMapperAndPreservesOrder() throws Exception {
		fixture.seed(20);

		List<ApplicationRecord> expectedRows =
				applicationRepository.findByWorkspaceIdOrderByUpdatedAtDescIdDesc(WORKSPACE);

		assertListResponse(null, expectedRows);
	}

	@Test
	void filteredListMatchesSingleRecordMapperAndPreservesOrder() throws Exception {
		fixture.seed(20);

		List<ApplicationRecord> expectedRows =
				applicationRepository.findByWorkspaceIdAndStageOrderByUpdatedAtDescIdDesc(
						WORKSPACE, ApplicationListFixture.FILTER_STAGE);

		assertThat(expectedRows).hasSize(3);
		assertListResponse(ApplicationListFixture.FILTER_STAGE, expectedRows);
	}

	@Test
	void singleRowFilteredListMatchesSingleRecordMapper() throws Exception {
		fixture.seed(4);

		List<ApplicationRecord> expectedRows =
				applicationRepository.findByWorkspaceIdAndStageOrderByUpdatedAtDescIdDesc(
						WORKSPACE, ApplicationListFixture.FILTER_STAGE);

		assertThat(expectedRows).hasSize(1);
		assertListResponse(ApplicationListFixture.FILTER_STAGE, expectedRows);
	}

	@Test
	void summaryUsesLatestReportAndExactChildCounts() throws Exception {
		ApplicationListFixture.SeedResult seed = fixture.seed(20);
		JsonNode body = listJson(null);

		ApplicationRecord withTwoPacksAndThreeNotes = seed.applications().get(11);
		JsonNode summary = findById(body, withTwoPacksAndThreeNotes.getId());

		assertThat(summary.path("prepPackCount").asInt()).isEqualTo(2);
		assertThat(summary.path("noteCount").asInt()).isEqualTo(3);
		assertThat(summary.path("latestMatchScore").asInt()).isEqualTo(7);
		assertThat(summary.path("latestMatchAiMode").asText()).isEqualTo("LLM");

		JsonNode withoutReports = findById(body, seed.applications().get(0).getId());
		assertThat(withoutReports.path("latestMatchScore").isNull()).isTrue();
		assertThat(withoutReports.path("latestMatchAiMode").isNull()).isTrue();
		assertThat(withoutReports.path("prepPackCount").asInt()).isZero();
		assertThat(withoutReports.path("noteCount").asInt()).isZero();
	}

	private void assertListResponse(edu.tongji.offerpilot.shared.model.ApplicationStage stage,
									List<ApplicationRecord> expectedRows) throws Exception {
		JsonNode expected = objectMapper.readTree(objectMapper.writeValueAsString(
				expectedRows.stream().map(applicationMapper::toSummary).toList()));
		JsonNode actual = listJson(stage);

		assertThat(actual).isEqualTo(expected);
		assertThat(actual.size()).isEqualTo(expectedRows.size());
	}

	private JsonNode listJson(edu.tongji.offerpilot.shared.model.ApplicationStage stage) throws Exception {
		MockHttpServletRequestBuilder request = get("/api/applications");
		if (stage != null) {
			request.param("stage", stage.name());
		}
		MvcResult result = mockMvc.perform(request)
				.andExpect(status().isOk())
				.andReturn();
		return objectMapper.readTree(result.getResponse().getContentAsString());
	}

	private static JsonNode findById(JsonNode rows, long id) {
		for (JsonNode row : rows) {
			if (row.path("id").asLong() == id) {
				return row;
			}
		}
		throw new AssertionError("Application " + id + " was not present in the list response");
	}
}
