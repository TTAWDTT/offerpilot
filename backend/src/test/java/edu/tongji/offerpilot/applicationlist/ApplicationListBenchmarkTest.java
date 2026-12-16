package edu.tongji.offerpilot.applicationlist;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import edu.tongji.offerpilot.shared.repository.ApplicationRepository;
import edu.tongji.offerpilot.shared.repository.InterviewNoteRepository;
import edu.tongji.offerpilot.shared.repository.InterviewPrepPackRepository;
import edu.tongji.offerpilot.shared.repository.MatchReportRepository;
import jakarta.persistence.EntityManagerFactory;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/**
 * Reproducible workload for Member D's before/after comparison.
 *
 * <p>Disabled by default so timing evidence never becomes a CI threshold. Run
 * it explicitly with
 * {@code -Dofferpilot.performance.enabled=true -Dtest=ApplicationListBenchmarkTest}.</p>
 */
@SpringBootTest(properties = "spring.jpa.properties.hibernate.generate_statistics=true")
@AutoConfigureMockMvc
@ActiveProfiles("test")
@EnabledIfSystemProperty(named = "offerpilot.performance.enabled", matches = "true")
class ApplicationListBenchmarkTest {

	private static final int WARMUPS = 2;
	private static final int SAMPLES = 10;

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
	void measuresFullListAndFilteredStageAtTenOneHundredAndOneThousandRows() throws Exception {
		Statistics statistics = entityManagerFactory.unwrap(SessionFactory.class).getStatistics();
		assertThat(statistics.isStatisticsEnabled()).isTrue();

		System.out.println("PERF_LABEL MockMvc local request timing; H2 in-memory; JDK "
				+ Runtime.version().feature() + "; warmups=" + WARMUPS + "; samples=" + SAMPLES);

		for (int size : List.of(10, 100, 1_000)) {
			ApplicationListFixture.SeedResult seed = fixture.seed(size);
			int filteredRows = (int) seed.applications().stream()
					.filter(application -> application.getStage() == ApplicationListFixture.FILTER_STAGE)
					.count();

			measure(statistics, size, "all", null, size);
			measure(statistics, size, "stage=" + ApplicationListFixture.FILTER_STAGE,
					ApplicationListFixture.FILTER_STAGE.name(), filteredRows);
		}
	}

	private void measure(Statistics statistics, int size, String filter, String stage,
						 int expectedRows) throws Exception {
		for (int i = 0; i < WARMUPS; i++) {
			mockMvc.perform(request(stage)).andExpect(status().isOk());
		}

		statistics.clear();
		MvcResult counted = mockMvc.perform(request(stage))
				.andExpect(status().isOk())
				.andReturn();
		long statements = statistics.getPrepareStatementCount();
		int returnedRows = objectMapper.readTree(counted.getResponse().getContentAsString()).size();
		assertThat(returnedRows).isEqualTo(expectedRows);

		List<Long> sampleNanos = new ArrayList<>(SAMPLES);
		for (int i = 0; i < SAMPLES; i++) {
			long start = System.nanoTime();
			mockMvc.perform(request(stage)).andExpect(status().isOk());
			sampleNanos.add(System.nanoTime() - start);
		}

		System.out.printf(Locale.ROOT,
				"PERF rows=%d filter=%s returnedRows=%d sqlStatements=%d warmups=%d samples=%d medianMs=%.3f p95Ms=%.3f%n",
				size, filter, returnedRows, statements, WARMUPS, SAMPLES,
				millis(percentile(sampleNanos, 50)), millis(percentile(sampleNanos, 95)));
	}

	private static MockHttpServletRequestBuilder request(String stage) {
		MockHttpServletRequestBuilder request = get("/api/applications");
		if (stage != null) {
			request.param("stage", stage);
		}
		return request;
	}

	private static long percentile(List<Long> samplesNanos, double percentile) {
		List<Long> sorted = new ArrayList<>(samplesNanos);
		Collections.sort(sorted);
		int index = (int) Math.ceil(percentile / 100.0 * sorted.size()) - 1;
		return sorted.get(Math.max(0, Math.min(index, sorted.size() - 1)));
	}

	private static double millis(long nanos) {
		return nanos / 1_000_000.0;
	}
}
