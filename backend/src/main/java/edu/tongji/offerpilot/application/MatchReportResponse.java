package edu.tongji.offerpilot.application;

import edu.tongji.offerpilot.shared.model.AiMode;
import java.time.OffsetDateTime;
import java.util.List;

public record MatchReportResponse(
		Long id,
		Long applicationId,
		int matchScore,
		List<String> matchedSkills,
		List<String> missingSkills,
		List<Long> selectedCardIds,
		String tailoredResumeMarkdown,
		AiMode aiMode,
		OffsetDateTime generatedAt
) {
}
