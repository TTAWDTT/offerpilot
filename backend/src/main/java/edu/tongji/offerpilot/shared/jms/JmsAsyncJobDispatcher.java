package edu.tongji.offerpilot.shared.jms;

import edu.tongji.offerpilot.shared.entity.AsyncJob;
import edu.tongji.offerpilot.shared.model.ApplicationStage;
import edu.tongji.offerpilot.shared.model.AsyncJobStatus;
import edu.tongji.offerpilot.shared.model.AsyncJobType;
import edu.tongji.offerpilot.shared.repository.AsyncJobRepository;
import edu.tongji.offerpilot.shared.util.JsonCodec;
import io.micrometer.core.instrument.MeterRegistry;
import java.util.UUID;
import org.springframework.jms.core.JmsTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

@Service
public class JmsAsyncJobDispatcher implements AsyncJobDispatcher {

	private final AsyncJobRepository asyncJobRepository;
	private final JmsTemplate jmsTemplate;
	private final JsonCodec jsonCodec;
	private final MeterRegistry meterRegistry;

	public JmsAsyncJobDispatcher(
			AsyncJobRepository asyncJobRepository,
			JmsTemplate jmsTemplate,
			JsonCodec jsonCodec,
			MeterRegistry meterRegistry
	) {
		this.asyncJobRepository = asyncJobRepository;
		this.jmsTemplate = jmsTemplate;
		this.jsonCodec = jsonCodec;
		this.meterRegistry = meterRegistry;
	}

	@Override
	public AsyncJob enqueueResumeParse(String workspaceId, String rawText, String sourceLabel) {
		AsyncJob job = saveQueuedJob(workspaceId, AsyncJobType.RESUME_PARSE, null);
		String payload = jsonCodec.toJson(new ResumeParseMessage(job.getId(), workspaceId, rawText, sourceLabel));
		dispatchAfterCommit(JmsQueues.RESUME_PARSE, AsyncJobType.RESUME_PARSE, payload);
		return job;
	}

	@Override
	public AsyncJob enqueueJdMatch(String workspaceId, Long applicationId, int topN) {
		AsyncJob job = saveQueuedJob(workspaceId, AsyncJobType.JD_MATCH, applicationId);
		String payload = jsonCodec.toJson(new JdMatchMessage(job.getId(), workspaceId, applicationId, topN));
		dispatchAfterCommit(JmsQueues.JD_MATCH, AsyncJobType.JD_MATCH, payload);
		return job;
	}

	@Override
	public AsyncJob enqueueInterviewPrep(String workspaceId, Long applicationId, ApplicationStage triggerStage) {
		AsyncJob job = saveQueuedJob(workspaceId, AsyncJobType.INTERVIEW_PREP, applicationId);
		String payload = jsonCodec.toJson(new InterviewPrepMessage(job.getId(), workspaceId, applicationId, triggerStage));
		dispatchAfterCommit(JmsQueues.INTERVIEW_PREP, AsyncJobType.INTERVIEW_PREP, payload);
		return job;
	}

	@Override
	public AsyncJob enqueueJobFeedSync(String workspaceId, boolean includeLiveFeeds) {
		AsyncJob job = saveQueuedJob(workspaceId, AsyncJobType.JOB_FEED_SYNC, null);
		String payload = jsonCodec.toJson(new JobFeedSyncMessage(job.getId(), workspaceId, includeLiveFeeds));
		dispatchAfterCommit(JmsQueues.JOB_FEED_SYNC, AsyncJobType.JOB_FEED_SYNC, payload);
		return job;
	}

	private AsyncJob saveQueuedJob(String workspaceId, AsyncJobType type, Long applicationId) {
		AsyncJob job = new AsyncJob();
		job.setId(UUID.randomUUID().toString());
		job.setWorkspaceId(workspaceId);
		job.setJobType(type);
		job.setStatus(AsyncJobStatus.QUEUED);
		job.setApplicationId(applicationId);
		job.setAttemptCount(0);
		return asyncJobRepository.save(job);
	}

	private void dispatchAfterCommit(String destination, AsyncJobType type, String payload) {
		Runnable send = () -> {
			jmsTemplate.convertAndSend(destination, payload);
			meterRegistry.counter("offerpilot.jms.jobs.enqueued", "type", type.name()).increment();
		};
		if (TransactionSynchronizationManager.isActualTransactionActive()) {
			TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
				@Override
				public void afterCommit() {
					send.run();
				}
			});
			return;
		}
		send.run();
	}
}
