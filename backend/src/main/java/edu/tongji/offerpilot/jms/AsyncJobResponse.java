package edu.tongji.offerpilot.jms;

import edu.tongji.offerpilot.shared.entity.AsyncJob;
import edu.tongji.offerpilot.shared.model.AiMode;
import edu.tongji.offerpilot.shared.model.AsyncJobStatus;
import edu.tongji.offerpilot.shared.model.AsyncJobType;
import java.time.OffsetDateTime;

public record AsyncJobResponse(
		String jobId,
		AsyncJobType jobType,
		AsyncJobStatus status,
		Long applicationId,
		Integer createdCount,
		AiMode aiMode,
		String errorSummary,
		int attemptCount,
		OffsetDateTime createdAt,
		OffsetDateTime updatedAt
) {

	public static AsyncJobResponse from(AsyncJob job) {
		return new AsyncJobResponse(
				job.getId(),
				job.getJobType(),
				job.getStatus(),
				job.getApplicationId(),
				job.getCreatedCount(),
				job.getAiMode(),
				job.getErrorSummary(),
				job.getAttemptCount(),
				job.getCreatedAt(),
				job.getUpdatedAt());
	}
}
