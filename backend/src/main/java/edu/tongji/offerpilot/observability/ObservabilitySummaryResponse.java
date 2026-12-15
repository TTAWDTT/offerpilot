package edu.tongji.offerpilot.observability;

import edu.tongji.offerpilot.shared.model.AiMode;

public record ObservabilitySummaryResponse(
		String activeProfile,
		String databaseEngine,
		String jmsMode,
		AiMode configuredAiMode,
		long jobsQueued,
		long jobsProcessing,
		long jobsCompleted,
		long jobsFailed
) {
}
