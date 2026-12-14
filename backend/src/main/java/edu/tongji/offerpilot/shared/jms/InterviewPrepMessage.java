package edu.tongji.offerpilot.shared.jms;

import edu.tongji.offerpilot.shared.model.ApplicationStage;

public record InterviewPrepMessage(
		String jobId,
		String workspaceId,
		Long applicationId,
		ApplicationStage triggerStage
) {
}
