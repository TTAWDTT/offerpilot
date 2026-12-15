package edu.tongji.offerpilot.application;

import edu.tongji.offerpilot.shared.model.ApplicationStage;

public record UpdateStageRequest(
		ApplicationStage stage,
		Long version
) {
}
