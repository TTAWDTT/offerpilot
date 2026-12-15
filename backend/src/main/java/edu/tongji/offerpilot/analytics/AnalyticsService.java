package edu.tongji.offerpilot.analytics;

import edu.tongji.offerpilot.shared.entity.ApplicationRecord;
import edu.tongji.offerpilot.shared.entity.InterviewNote;
import edu.tongji.offerpilot.shared.entity.MatchReport;
import edu.tongji.offerpilot.shared.entity.StageHistory;
import edu.tongji.offerpilot.shared.model.ApplicationStage;
import edu.tongji.offerpilot.shared.repository.ApplicationRepository;
import edu.tongji.offerpilot.shared.repository.InterviewNoteRepository;
import edu.tongji.offerpilot.shared.repository.MatchReportRepository;
import edu.tongji.offerpilot.shared.repository.StageHistoryRepository;
import edu.tongji.offerpilot.shared.util.JsonCodec;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.EnumSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AnalyticsService {

	public static final String DEFAULT_WORKSPACE = "default";

	private final ApplicationRepository applicationRepository;
	private final StageHistoryRepository stageHistoryRepository;
	private final MatchReportRepository matchReportRepository;
	private final InterviewNoteRepository interviewNoteRepository;
	private final JsonCodec jsonCodec;

	public AnalyticsService(
			ApplicationRepository applicationRepository,
			StageHistoryRepository stageHistoryRepository,
			MatchReportRepository matchReportRepository,
			InterviewNoteRepository interviewNoteRepository,
			JsonCodec jsonCodec
	) {
		this.applicationRepository = applicationRepository;
		this.stageHistoryRepository = stageHistoryRepository;
		this.matchReportRepository = matchReportRepository;
		this.interviewNoteRepository = interviewNoteRepository;
		this.jsonCodec = jsonCodec;
	}

	@Transactional(readOnly = true)
	public AnalyticsFunnelResponse funnel() {
		List<ApplicationRecord> applications =
				applicationRepository.findByWorkspaceIdOrderByUpdatedAtDescIdDesc(DEFAULT_WORKSPACE);

		Map<ApplicationStage, Integer> reached = new EnumMap<>(ApplicationStage.class);
		Map<ApplicationStage, Integer> current = new EnumMap<>(ApplicationStage.class);
		for (ApplicationStage stage : ApplicationStage.values()) {
			reached.put(stage, 0);
			current.put(stage, 0);
		}

		List<Long> applicationIds = applications.stream().map(ApplicationRecord::getId).toList();

		Map<Long, EnumSet<ApplicationStage>> reachedByApplication = new java.util.HashMap<>();
		Map<Long, List<ApplicationStage>> visitedByApplication = new java.util.HashMap<>();
		for (ApplicationRecord application : applications) {
			current.merge(application.getStage(), 1, Integer::sum);
			EnumSet<ApplicationStage> stagesReached = EnumSet.of(application.getStage());
			reachedByApplication.put(application.getId(), stagesReached);
			visitedByApplication.put(application.getId(), new ArrayList<>());
		}

		if (!applicationIds.isEmpty()) {
			List<StageHistory> historyEntries =
					stageHistoryRepository.findByApplicationIdInOrderByChangedAtAscIdAsc(applicationIds);
			for (StageHistory entry : historyEntries) {
				EnumSet<ApplicationStage> stagesReached = reachedByApplication.get(entry.getApplicationId());
				if (stagesReached == null) {
					continue;
				}
				List<ApplicationStage> visited = visitedByApplication.get(entry.getApplicationId());
				if (entry.getFromStage() != null) {
					stagesReached.add(entry.getFromStage());
					visited.add(entry.getFromStage());
				}
				if (entry.getToStage() != null) {
					stagesReached.add(entry.getToStage());
					visited.add(entry.getToStage());
				}
			}
		}

		for (ApplicationRecord application : applications) {
			List<ApplicationStage> visited = visitedByApplication.get(application.getId());
			if (visited.isEmpty() || visited.get(visited.size() - 1) != application.getStage()) {
				visited.add(application.getStage());
			}
		}

		for (EnumSet<ApplicationStage> stagesReached : reachedByApplication.values()) {
			for (ApplicationStage stage : stagesReached) {
				reached.merge(stage, 1, Integer::sum);
			}
		}

		int totalApplications = applications.size();
		List<FunnelStageMetric> stages = new ArrayList<>();
		ApplicationStage[] allStages = ApplicationStage.values();
		for (int i = 0; i < allStages.length; i++) {
			ApplicationStage stage = allStages[i];
			int reachedCount = reached.get(stage);
			int denominator = i == 0 ? totalApplications : reached.get(allStages[i - 1]);
			int numerator = i == 0
					? reachedCount
					: countApplicationsAdvancingFrom(visitedByApplication, allStages[i - 1], stage);
			double conversionRate = denominator == 0
					? 0.0
					: roundToOneDecimal(numerator * 100.0 / denominator);
			stages.add(new FunnelStageMetric(
					stage,
					reachedCount,
					current.get(stage),
					conversionRate
			));
		}

		return new AnalyticsFunnelResponse(
				totalApplications,
				averageLatestMatchScore(applicationIds),
				stages,
				topWeakTopics(applicationIds)
		);
	}

	private int countApplicationsAdvancingFrom(
			Map<Long, List<ApplicationStage>> visitedByApplication,
			ApplicationStage previousStage,
			ApplicationStage nextStage
	) {
		int count = 0;
		for (List<ApplicationStage> visited : visitedByApplication.values()) {
			int firstPrevious = visited.indexOf(previousStage);
			int lastNext = visited.lastIndexOf(nextStage);
			if (firstPrevious >= 0 && lastNext > firstPrevious) {
				count++;
			}
		}
		return count;
	}

	private double averageLatestMatchScore(List<Long> applicationIds) {
		if (applicationIds.isEmpty()) {
			return 0.0;
		}
		int sum = 0;
		int count = 0;
		for (Long applicationId : applicationIds) {
			var latest = matchReportRepository.findFirstByApplicationIdOrderByGeneratedAtDescIdDesc(applicationId);
			if (latest.isPresent()) {
				MatchReport report = latest.get();
				sum += report.getMatchScore();
				count++;
			}
		}
		if (count == 0) {
			return 0.0;
		}
		return roundToOneDecimal((double) sum / count);
	}

	private List<WeakTopicMetric> topWeakTopics(List<Long> applicationIds) {
		if (applicationIds.isEmpty()) {
			return List.of();
		}
		List<InterviewNote> notes =
				interviewNoteRepository.findByApplicationIdInOrderByCreatedAtDescIdDesc(applicationIds);

		Map<String, TopicCounter> counters = new LinkedHashMap<>();
		for (InterviewNote note : notes) {
			for (String topic : jsonCodec.readStringList(note.getWeakTopicsJson())) {
				String trimmed = topic == null ? "" : topic.strip();
				if (trimmed.isEmpty()) {
					continue;
				}
				String key = trimmed.toLowerCase(Locale.ROOT);
				TopicCounter counter = counters.computeIfAbsent(key, ignored -> new TopicCounter(trimmed));
				counter.count++;
			}
		}

		return counters.values().stream()
				.map(counter -> new WeakTopicMetric(counter.displayName, counter.count))
				.sorted(Comparator.comparingInt(WeakTopicMetric::count).reversed()
						.thenComparing(WeakTopicMetric::topic, String.CASE_INSENSITIVE_ORDER)
						.thenComparing(WeakTopicMetric::topic))
				.toList();
	}

	private static double roundToOneDecimal(double value) {
		return Math.round(value * 10.0) / 10.0;
	}

	private static final class TopicCounter {
		private final String displayName;
		private int count;

		private TopicCounter(String displayName) {
			this.displayName = displayName;
		}
	}
}
