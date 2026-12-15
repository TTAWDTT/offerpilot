package edu.tongji.offerpilot.jms;

import io.micrometer.core.instrument.MeterRegistry;
import java.util.function.Supplier;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

@Service
public class JobExecutionSupport {

	private final AsyncJobStateService asyncJobStateService;

	private final PlatformTransactionManager transactionManager;

	private final MeterRegistry meterRegistry;

	public JobExecutionSupport(
			AsyncJobStateService asyncJobStateService,
			PlatformTransactionManager transactionManager,
			MeterRegistry meterRegistry
	) {
		this.asyncJobStateService = asyncJobStateService;
		this.transactionManager = transactionManager;
		this.meterRegistry = meterRegistry;
	}

	public void execute(String jobId, Supplier<JobResult> work) {
		AsyncJobStateService.Attempt attempt = asyncJobStateService.beginAttempt(jobId);
		if (!attempt.shouldProcess()) {
			return;
		}
		TransactionTemplate transactionTemplate = new TransactionTemplate(transactionManager);
		try {
			transactionTemplate.executeWithoutResult(status -> {
				JobResult result = work.get();
				asyncJobStateService.markCompleted(jobId, result.aiMode(), result.createdCount());
			});
			meterRegistry.counter("offerpilot.jms.jobs.completed", "type", attempt.jobType().name()).increment();
		} catch (RuntimeException ex) {
			asyncJobStateService.recordFailure(jobId, attempt.finalAttempt(), ex);
			meterRegistry.counter("offerpilot.jms.jobs.failed", "type", attempt.jobType().name()).increment();
			throw ex;
		}
	}
}
