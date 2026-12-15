package edu.tongji.offerpilot.ai;

import edu.tongji.offerpilot.shared.model.AiMode;

public record AiOutcome<T>(T value, AiMode mode) {
}
