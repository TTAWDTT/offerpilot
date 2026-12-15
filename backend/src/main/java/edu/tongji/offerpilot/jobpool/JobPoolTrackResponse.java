package edu.tongji.offerpilot.jobpool;

import edu.tongji.offerpilot.shared.model.AiMode;
import edu.tongji.offerpilot.shared.model.ApplicationStage;
import edu.tongji.offerpilot.shared.model.ApplicationType;
import java.time.OffsetDateTime;

public record JobPoolTrackResponse(ApplicationSummary application, String matchJobId) {

	public record ApplicationSummary(
			long id,
			ApplicationType applicationType,
			String targetTitle,
			String organization,
			ApplicationStage stage,
			int topN,
			long version,
			Integer latestMatchScore,
			AiMode latestMatchAiMode,
			long prepPackCount,
			long noteCount,
			OffsetDateTime createdAt,
			OffsetDateTime updatedAt
	) {
	}
}
