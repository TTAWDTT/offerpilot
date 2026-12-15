package edu.tongji.offerpilot.application;

import edu.tongji.offerpilot.shared.model.AiMode;
import edu.tongji.offerpilot.shared.model.ApplicationStage;
import edu.tongji.offerpilot.shared.model.ApplicationType;
import java.time.OffsetDateTime;

public record ApplicationSummaryResponse(
		Long id,
		ApplicationType applicationType,
		String targetTitle,
		String organization,
		ApplicationStage stage,
		int topN,
		Long version,
		Integer latestMatchScore,
		AiMode latestMatchAiMode,
		int prepPackCount,
		int noteCount,
		OffsetDateTime createdAt,
		OffsetDateTime updatedAt
) {
}
