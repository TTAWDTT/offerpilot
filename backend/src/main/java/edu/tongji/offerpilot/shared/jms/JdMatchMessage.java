package edu.tongji.offerpilot.shared.jms;

public record JdMatchMessage(
		String jobId,
		String workspaceId,
		Long applicationId,
		int topN
) {
}
