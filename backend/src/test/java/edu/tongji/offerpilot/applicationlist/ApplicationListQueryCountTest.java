package edu.tongji.offerpilot.applicationlist;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import edu.tongji.offerpilot.shared.repository.ApplicationRepository;
import edu.tongji.offerpilot.shared.repository.InterviewNoteRepository;
import edu.tongji.offerpilot.shared.repository.InterviewPrepPackRepository;
import edu.tongji.offerpilot.shared.repository.MatchReportRepository;
import jakarta.persistence.EntityManagerFactory;
import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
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

/**
 * Regression guard for the bounded query budget. The baseline executed
 * {@code 1 + 3N} statements (301 for 100 applications); the optimized read
 * path must stay within five statements regardless of the number of rows.
 */
@SpringBootTest(properties = "spring.jpa.properties.hibernate.generate_statistics=true")
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ApplicationListQueryCountTest {

	private static final int APPLICATIONS = 100;
	private static final int MAX_STATEMENTS = 5;

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private ObjectMapper objectMapper;

	@Autowired
	private EntityManagerFactory entityManagerFactory;

	@Autowired
	private JdbcTemplate jdbcTemplate;

	@Autowired
	private ApplicationRepository applicationRepository;

	@Autowired
	private MatchReportRepository matchReportRepository;

	@Autowired
	private InterviewPrepPackRepository prepPackRepository;

	@Autowired
	private InterviewNoteRepository noteRepository;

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
	void fullAndFilteredListsUseABoundedNumberOfSqlStatements() throws Exception {
		fixture.seed(APPLICATIONS);
		Statistics statistics = entityManagerFactory.unwrap(SessionFactory.class).getStatistics();
		assertThat(statistics.isStatisticsEnabled()).isTrue();

		statistics.clear();
		MvcResult full = mockMvc.perform(get("/api/applications"))
				.andExpect(status().isOk())
				.andReturn();
		long fullStatements = statistics.getPrepareStatementCount();
		int fullRows = objectMapper.readTree(full.getResponse().getContentAsString()).size();

		assertThat(fullRows).isEqualTo(APPLICATIONS);
		assertThat(fullStatements)
				.as("GET /api/applications must not grow with the number of rows")
				.isLessThanOrEqualTo(MAX_STATEMENTS);

		statistics.clear();
		MvcResult filtered = mockMvc.perform(request(ApplicationListFixture.FILTER_STAGE.name()))
				.andExpect(status().isOk())
				.andReturn();
		long filteredStatements = statistics.getPrepareStatementCount();
		int filteredRows = objectMapper.readTree(filtered.getResponse().getContentAsString()).size();

		assertThat(filteredRows).isEqualTo(14);
		assertThat(filteredStatements)
				.as("filtered GET /api/applications must also stay bounded")
				.isLessThanOrEqualTo(MAX_STATEMENTS);
	}

	private static MockHttpServletRequestBuilder request(String stage) {
		return get("/api/applications").param("stage", stage);
	}
}
