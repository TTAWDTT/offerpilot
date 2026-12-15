package edu.tongji.offerpilot.application;

public record CreateApplicationResponse(
		ApplicationSummaryResponse application,
		String matchJobId
) {
}
