package edu.tongji.offerpilot.jms;

import edu.tongji.offerpilot.shared.entity.AsyncJob;
import edu.tongji.offerpilot.shared.error.ResourceNotFoundException;
import edu.tongji.offerpilot.shared.model.AiMode;
import edu.tongji.offerpilot.shared.model.AsyncJobStatus;
import edu.tongji.offerpilot.shared.model.AsyncJobType;
import edu.tongji.offerpilot.shared.repository.AsyncJobRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AsyncJobStateService {

	private static final int MAX_ERROR_SUMMARY_LENGTH = 500;

	private final AsyncJobRepository asyncJobRepository;

	private final int maxDeliveryAttempts;

	public AsyncJobStateService(
			AsyncJobRepository asyncJobRepository,
			@Value("${offerpilot.jms.max-delivery-attempts:3}") int maxDeliveryAttempts
	) {
		this.asyncJobRepository = asyncJobRepository;
		this.maxDeliveryAttempts = maxDeliveryAttempts;
	}

	@Transactional(propagation = Propagation.REQUIRES_NEW)
	public Attempt beginAttempt(String jobId) {
		AsyncJob job = asyncJobRepository.findById(jobId)
				.orElseThrow(() -> new ResourceNotFoundException("Async job not found: " + jobId));
		if (job.getStatus() == AsyncJobStatus.COMPLETED || job.getStatus() == AsyncJobStatus.FAILED
				&& job.getAttemptCount() >= maxDeliveryAttempts) {
			return new Attempt(false, false, job.getJobType());
		}
		int attemptCount = job.getAttemptCount() + 1;
		job.setAttemptCount(attemptCount);
		job.setStatus(AsyncJobStatus.PROCESSING);
		asyncJobRepository.save(job);
		return new Attempt(true, attemptCount >= maxDeliveryAttempts, job.getJobType());
	}

	@Transactional(propagation = Propagation.REQUIRED)
	public void markCompleted(String jobId, AiMode aiMode, Integer createdCount) {
		AsyncJob job = asyncJobRepository.findById(jobId)
				.orElseThrow(() -> new ResourceNotFoundException("Async job not found: " + jobId));
		job.setStatus(AsyncJobStatus.COMPLETED);
		job.setAiMode(aiMode);
		job.setCreatedCount(createdCount);
		job.setErrorSummary(null);
		asyncJobRepository.save(job);
	}

	@Transactional(propagation = Propagation.REQUIRES_NEW)
	public void recordFailure(String jobId, boolean finalAttempt, RuntimeException failure) {
		AsyncJob job = asyncJobRepository.findById(jobId).orElse(null);
		if (job == null) {
			return;
		}
		job.setErrorSummary(sanitizeFailure(failure));
		if (finalAttempt) {
			job.setStatus(AsyncJobStatus.FAILED);
		}
		asyncJobRepository.save(job);
	}

	private String sanitizeFailure(RuntimeException failure) {
		String summary = failure.getClass().getSimpleName();
		if (failure.getMessage() != null && !failure.getMessage().isBlank()) {
			summary = summary + ": " + failure.getMessage();
		}
		summary = summary.replaceAll("[\\r\\n\\t]+", " ").trim();
		if (summary.length() > MAX_ERROR_SUMMARY_LENGTH) {
			summary = summary.substring(0, MAX_ERROR_SUMMARY_LENGTH);
		}
		return summary;
	}

	public record Attempt(boolean shouldProcess, boolean finalAttempt, AsyncJobType jobType) {
	}
}
