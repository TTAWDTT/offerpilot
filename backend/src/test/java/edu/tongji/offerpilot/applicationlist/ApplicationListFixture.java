package edu.tongji.offerpilot.applicationlist;

import edu.tongji.offerpilot.shared.entity.ApplicationRecord;
import edu.tongji.offerpilot.shared.entity.InterviewNote;
import edu.tongji.offerpilot.shared.entity.InterviewPrepPack;
import edu.tongji.offerpilot.shared.entity.MatchReport;
import edu.tongji.offerpilot.shared.model.AiMode;
import edu.tongji.offerpilot.shared.model.ApplicationStage;
import edu.tongji.offerpilot.shared.model.ApplicationType;
import edu.tongji.offerpilot.shared.repository.ApplicationRepository;
import edu.tongji.offerpilot.shared.repository.InterviewNoteRepository;
import edu.tongji.offerpilot.shared.repository.InterviewPrepPackRepository;
import edu.tongji.offerpilot.shared.repository.MatchReportRepository;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * Deterministic synthetic workload for application-list performance tests.
 *
 * <p>The fixture is intentionally outside the measured request: it seeds
 * applications with zero to three match reports, zero to two prep packs, and
 * zero to three notes. Orders use paired timestamps so the
 * {@code updatedAt DESC, id DESC} tie-break is exercised as well.</p>
 */
final class ApplicationListFixture {

	static final OffsetDateTime BASE = OffsetDateTime.of(2026, 1, 1, 0, 0, 0, 0, ZoneOffset.UTC);
	static final ApplicationStage FILTER_STAGE = ApplicationStage.INTERVIEW_1;

	private final ApplicationRepository applicationRepository;
	private final MatchReportRepository matchReportRepository;
	private final InterviewPrepPackRepository prepPackRepository;
	private final InterviewNoteRepository noteRepository;
	private final JdbcTemplate jdbcTemplate;

	ApplicationListFixture(
			ApplicationRepository applicationRepository,
			MatchReportRepository matchReportRepository,
			InterviewPrepPackRepository prepPackRepository,
			InterviewNoteRepository noteRepository,
			JdbcTemplate jdbcTemplate) {
		this.applicationRepository = applicationRepository;
		this.matchReportRepository = matchReportRepository;
		this.prepPackRepository = prepPackRepository;
		this.noteRepository = noteRepository;
		this.jdbcTemplate = jdbcTemplate;
	}

	void clean() {
		jdbcTemplate.update("delete from interview_notes");
		jdbcTemplate.update("delete from interview_prep_packs");
		jdbcTemplate.update("delete from match_reports");
		jdbcTemplate.update("delete from stage_history");
		jdbcTemplate.update("delete from async_jobs");
		jdbcTemplate.update("delete from applications");
	}

	SeedResult seed(int count) {
		if (count <= 0) {
			throw new IllegalArgumentException("count must be positive");
		}
		clean();

		List<ApplicationRecord> applications = new ArrayList<>(count);
		for (int i = 0; i < count; i++) {
			ApplicationRecord application = new ApplicationRecord();
			application.setWorkspaceId("default");
			application.setApplicationType(ApplicationType.values()[i % ApplicationType.values().length]);
			application.setTargetTitle("Synthetic Role " + i);
			application.setOrganization("Synthetic Org " + (i % 13));
			application.setDescription("Synthetic job description for application-list workload " + i + ".");
			application.setStage(ApplicationStage.values()[i % ApplicationStage.values().length]);
			application.setTopN(3);
			application.setVersion(0L);
			OffsetDateTime timestamp = BASE.plusMinutes(i / 2L);
			application.setCreatedAt(timestamp.minusDays(1));
			application.setUpdatedAt(timestamp);
			applications.add(application);
		}
		List<ApplicationRecord> saved = applicationRepository.saveAllAndFlush(applications);

		List<MatchReport> reports = new ArrayList<>();
		List<InterviewPrepPack> prepPacks = new ArrayList<>();
		List<InterviewNote> notes = new ArrayList<>();
		for (int i = 0; i < saved.size(); i++) {
			ApplicationRecord application = saved.get(i);

			for (int j = 0; j < i % 4; j++) {
				MatchReport report = new MatchReport();
				report.setApplicationId(application.getId());
				report.setMatchScore((i * 17 + j * 11) % 101);
				report.setTailoredResumeMarkdown("# Tailored resume " + i + "-" + j);
				report.setAiMode(j % 2 == 0 ? AiMode.LLM : AiMode.FALLBACK);
				report.setGeneratedAt(BASE.plusDays(j + 1L).plusMinutes(i));
				reports.add(report);
			}

			for (int j = 0; j < i % 3; j++) {
				InterviewPrepPack pack = new InterviewPrepPack();
				pack.setApplicationId(application.getId());
				pack.setTriggerStage(application.getStage());
				pack.setQuestionsJson("[]");
				pack.setAiMode(AiMode.FALLBACK);
				pack.setGeneratedAt(BASE.plusHours(j + 1L).plusMinutes(i));
				prepPacks.add(pack);
			}

			for (int j = 0; j < i % 4; j++) {
				InterviewNote note = new InterviewNote();
				note.setApplicationId(application.getId());
				note.setRoundName("Round " + (j + 1));
				note.setNotes("Synthetic retrospective " + i + "-" + j);
				note.setWeakTopicsJson("[]");
				note.setSelfRating((i + j) % 5 + 1);
				note.setCreatedAt(BASE.plusMinutes(j + 1L).plusMinutes(i));
				notes.add(note);
			}
		}

		matchReportRepository.saveAllAndFlush(reports);
		prepPackRepository.saveAllAndFlush(prepPacks);
		noteRepository.saveAllAndFlush(notes);
		return new SeedResult(saved);
	}

	record SeedResult(List<ApplicationRecord> applications) {
	}
}
