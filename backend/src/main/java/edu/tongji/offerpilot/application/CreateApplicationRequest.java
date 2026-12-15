package edu.tongji.offerpilot.application;

import edu.tongji.offerpilot.shared.model.ApplicationStage;
import edu.tongji.offerpilot.shared.model.ApplicationType;

public record CreateApplicationRequest(
		ApplicationType applicationType,
		String targetTitle,
		String organization,
		String description,
		ApplicationStage initialStage,
		Integer topN
) {
}
