package edu.tongji.offerpilot.jms;

import edu.tongji.offerpilot.shared.model.AsyncJobStatus;
import edu.tongji.offerpilot.shared.model.AsyncJobType;

public record AsyncJobAcceptedResponse(String jobId, AsyncJobType jobType, AsyncJobStatus status) {
}
