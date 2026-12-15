package edu.tongji.offerpilot.analytics;

import edu.tongji.offerpilot.shared.model.ApplicationStage;

public record FunnelStageMetric(
		ApplicationStage stage,
		int reachedCount,
		int currentCount,
		double stageConversionRate
) {
}
