package edu.tongji.offerpilot.analytics;

import java.util.List;

public record AnalyticsFunnelResponse(
		int totalApplications,
		double averageMatchScore,
		List<FunnelStageMetric> stages,
		List<WeakTopicMetric> topWeakTopics
) {
}
