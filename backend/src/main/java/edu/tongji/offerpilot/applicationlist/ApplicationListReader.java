package edu.tongji.offerpilot.applicationlist;

import edu.tongji.offerpilot.application.ApplicationMapper;
import edu.tongji.offerpilot.application.ApplicationSummaryResponse;
import edu.tongji.offerpilot.shared.entity.ApplicationRecord;
import edu.tongji.offerpilot.shared.entity.MatchReport;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Member D read-path optimization for {@code GET /api/applications}.
 *
 * <p>The application rows are already ordered by the caller. More than one
 * application is summarized with three bounded batch queries (latest report,
 * prep-pack counts, note counts). A single row keeps the existing
 * single-record mapper, which is faster than the batch path and still uses
 * four statements including the list query. Ordering, filtering, workspace
 * scope, and the mapper used by writes and detail responses are unchanged.</p>
 */
@Service
public class ApplicationListReader {

	private final ApplicationListQueryRepository queryRepository;
	private final ApplicationMapper applicationMapper;

	public ApplicationListReader(
			ApplicationListQueryRepository queryRepository,
			ApplicationMapper applicationMapper) {
		this.queryRepository = queryRepository;
		this.applicationMapper = applicationMapper;
	}

	@Transactional(readOnly = true)
	public List<ApplicationSummaryResponse> summarize(List<ApplicationRecord> applications) {
		if (applications.isEmpty()) {
			return List.of();
		}
		if (applications.size() == 1) {
			return List.of(applicationMapper.toSummary(applications.get(0)));
		}

		List<Long> applicationIds = applications.stream()
				.map(ApplicationRecord::getId)
				.toList();

		Map<Long, MatchReport> latestReports = queryRepository.findLatestReports(applicationIds).stream()
				.collect(Collectors.toMap(MatchReport::getApplicationId, Function.identity()));
		Map<Long, Long> prepPackCounts = queryRepository.countPrepPacks(applicationIds).stream()
				.collect(Collectors.toMap(
						ApplicationListQueryRepository.ApplicationCount::getApplicationId,
						ApplicationListQueryRepository.ApplicationCount::getTotal));
		Map<Long, Long> noteCounts = queryRepository.countNotes(applicationIds).stream()
				.collect(Collectors.toMap(
						ApplicationListQueryRepository.ApplicationCount::getApplicationId,
						ApplicationListQueryRepository.ApplicationCount::getTotal));

		return applications.stream()
				.map(application -> toSummary(application,
						latestReports.get(application.getId()),
						prepPackCounts.getOrDefault(application.getId(), 0L),
						noteCounts.getOrDefault(application.getId(), 0L)))
				.toList();
	}

	private static ApplicationSummaryResponse toSummary(
			ApplicationRecord application,
			MatchReport latestReport,
			long prepPackCount,
			long noteCount) {
		return new ApplicationSummaryResponse(
				application.getId(),
				application.getApplicationType(),
				application.getTargetTitle(),
				application.getOrganization(),
				application.getStage(),
				application.getTopN(),
				application.getVersion(),
				latestReport == null ? null : latestReport.getMatchScore(),
				latestReport == null ? null : latestReport.getAiMode(),
				Math.toIntExact(prepPackCount),
				Math.toIntExact(noteCount),
				application.getCreatedAt(),
				application.getUpdatedAt());
	}
}
