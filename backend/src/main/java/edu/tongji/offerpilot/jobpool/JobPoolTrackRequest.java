package edu.tongji.offerpilot.jobpool;

import edu.tongji.offerpilot.shared.model.ApplicationStage;

public record JobPoolTrackRequest(ApplicationStage initialStage, Integer topN) {
}
