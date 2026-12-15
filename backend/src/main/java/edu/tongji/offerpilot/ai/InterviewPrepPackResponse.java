package edu.tongji.offerpilot.ai;

import edu.tongji.offerpilot.shared.model.AiMode;
import edu.tongji.offerpilot.shared.model.ApplicationStage;
import java.time.OffsetDateTime;
import java.util.List;

public record InterviewPrepPackResponse(
		long id,
		long applicationId,
		ApplicationStage triggerStage,
		List<InterviewQuestion> questions,
		AiMode aiMode,
		OffsetDateTime generatedAt
) {
}
