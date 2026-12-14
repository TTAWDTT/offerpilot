package edu.tongji.offerpilot.shared.jms;

public record ResumeParseMessage(
		String jobId,
		String workspaceId,
		String rawText,
		String sourceLabel
) {
}
