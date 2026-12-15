package edu.tongji.offerpilot.application;

import edu.tongji.offerpilot.shared.model.ApplicationStage;
import java.time.OffsetDateTime;

public record StageHistoryEntry(
		Long id,
		ApplicationStage fromStage,
		ApplicationStage toStage,
		OffsetDateTime changedAt
) {
}
