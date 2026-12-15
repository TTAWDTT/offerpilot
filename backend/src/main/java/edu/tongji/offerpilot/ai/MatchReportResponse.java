package edu.tongji.offerpilot.ai;

import edu.tongji.offerpilot.shared.model.AiMode;
import java.time.OffsetDateTime;
import java.util.List;

public record MatchReportResponse(
		long id,
		long applicationId,
		int matchScore,
		List<String> matchedSkills,
		List<String> missingSkills,
		List<Long> selectedCardIds,
		String tailoredResumeMarkdown,
		AiMode aiMode,
		OffsetDateTime generatedAt
) {
}
