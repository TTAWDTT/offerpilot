package edu.tongji.offerpilot.application;

import edu.tongji.offerpilot.shared.model.AiMode;
import edu.tongji.offerpilot.shared.model.ApplicationStage;
import java.time.OffsetDateTime;
import java.util.List;

public record InterviewPrepPackResponse(
		Long id,
		Long applicationId,
		ApplicationStage triggerStage,
		List<InterviewQuestionItem> questions,
		AiMode aiMode,
		OffsetDateTime generatedAt
) {
}
