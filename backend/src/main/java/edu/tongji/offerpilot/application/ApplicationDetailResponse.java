package edu.tongji.offerpilot.application;

import edu.tongji.offerpilot.shared.model.ApplicationStage;
import edu.tongji.offerpilot.shared.model.ApplicationType;
import java.time.OffsetDateTime;
import java.util.List;

public record ApplicationDetailResponse(
		Long id,
		ApplicationType applicationType,
		String targetTitle,
		String organization,
		String description,
		ApplicationStage stage,
		int topN,
		Long version,
		MatchReportResponse latestMatchReport,
		List<StageHistoryEntry> stageHistory,
		List<InterviewPrepPackResponse> prepPacks,
		List<InterviewNoteResponse> notes,
		OffsetDateTime createdAt,
		OffsetDateTime updatedAt
) {
}
