package edu.tongji.offerpilot.shared.jms;

public record JobFeedSyncMessage(
		String jobId,
		String workspaceId,
		boolean includeLiveFeeds
) {
}
