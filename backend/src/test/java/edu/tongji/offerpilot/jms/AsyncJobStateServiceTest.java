package edu.tongji.offerpilot.jms;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import edu.tongji.offerpilot.shared.entity.AsyncJob;
import edu.tongji.offerpilot.shared.model.AiMode;
import edu.tongji.offerpilot.shared.model.AsyncJobStatus;
import edu.tongji.offerpilot.shared.model.AsyncJobType;
import edu.tongji.offerpilot.shared.repository.AsyncJobRepository;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class AsyncJobStateServiceTest {

	private final AsyncJobRepository repository = mock(AsyncJobRepository.class);

	private AsyncJob job;

	private AsyncJobStateService service;

	@BeforeEach
	void setUp() {
		job = new AsyncJob();
		job.setId("job-1");
		job.setJobType(AsyncJobType.JD_MATCH);
		job.setStatus(AsyncJobStatus.QUEUED);
		job.setAttemptCount(0);
		when(repository.findById("job-1")).thenReturn(Optional.of(job));
		when(repository.save(any(AsyncJob.class))).thenAnswer(invocation -> invocation.getArgument(0));
		service = new AsyncJobStateService(repository, 3);
	}

	@Test
	void beginAttemptIncrementsAndMarksProcessing() {
		AsyncJobStateService.Attempt attempt = service.beginAttempt("job-1");

		assertThat(attempt.shouldProcess()).isTrue();
		assertThat(attempt.finalAttempt()).isFalse();
		assertThat(attempt.jobType()).isEqualTo(AsyncJobType.JD_MATCH);
		assertThat(job.getStatus()).isEqualTo(AsyncJobStatus.PROCESSING);
		assertThat(job.getAttemptCount()).isEqualTo(1);
	}

	@Test
	void completedJobIsAcknowledgedWithoutAnotherAttempt() {
		job.setStatus(AsyncJobStatus.COMPLETED);

		AsyncJobStateService.Attempt attempt = service.beginAttempt("job-1");

		assertThat(attempt.shouldProcess()).isFalse();
		assertThat(job.getAttemptCount()).isZero();
		assertThat(job.getStatus()).isEqualTo(AsyncJobStatus.COMPLETED);
	}

	@Test
	void finalAttemptIsFlaggedAtMaxDeliveryAttempts() {
		job.setStatus(AsyncJobStatus.PROCESSING);
		job.setAttemptCount(2);

		AsyncJobStateService.Attempt attempt = service.beginAttempt("job-1");

		assertThat(attempt.shouldProcess()).isTrue();
		assertThat(attempt.finalAttempt()).isTrue();
		assertThat(job.getAttemptCount()).isEqualTo(3);
	}

	@Test
	void nonFinalFailureKeepsProcessingWhileFinalFailureSetsFailed() {
		job.setStatus(AsyncJobStatus.PROCESSING);
		service.recordFailure("job-1", false, new IllegalStateException("first\nline"));
		assertThat(job.getStatus()).isEqualTo(AsyncJobStatus.PROCESSING);
		assertThat(job.getErrorSummary()).isEqualTo("IllegalStateException: first line");

		service.recordFailure("job-1", true, new IllegalStateException("last"));
		assertThat(job.getStatus()).isEqualTo(AsyncJobStatus.FAILED);
		assertThat(job.getErrorSummary()).isEqualTo("IllegalStateException: last");
	}

	@Test
	void markCompletedStoresAiModeCreatedCountAndClearsErrorSummary() {
		job.setStatus(AsyncJobStatus.PROCESSING);
		job.setErrorSummary("old");

		service.markCompleted("job-1", AiMode.FALLBACK, 4);

		assertThat(job.getStatus()).isEqualTo(AsyncJobStatus.COMPLETED);
		assertThat(job.getAiMode()).isEqualTo(AiMode.FALLBACK);
		assertThat(job.getCreatedCount()).isEqualTo(4);
		assertThat(job.getErrorSummary()).isNull();
	}
}
