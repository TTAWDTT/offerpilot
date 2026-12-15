package edu.tongji.offerpilot.jms;

import edu.tongji.offerpilot.shared.model.AiMode;

public record JobResult(AiMode aiMode, Integer createdCount) {
}
