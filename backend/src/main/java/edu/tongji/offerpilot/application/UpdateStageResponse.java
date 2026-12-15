package edu.tongji.offerpilot.application;

public record UpdateStageResponse(
		ApplicationSummaryResponse application,
		boolean idempotent,
		String prepJobId
) {
}
