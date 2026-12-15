package edu.tongji.offerpilot.jms;

import edu.tongji.offerpilot.jobpool.JobPoolSyncProcessor;
import edu.tongji.offerpilot.shared.jms.JobFeedSyncMessage;
import edu.tongji.offerpilot.shared.jms.JmsQueues;
import edu.tongji.offerpilot.shared.util.JsonCodec;
import org.springframework.jms.annotation.JmsListener;
import org.springframework.stereotype.Component;

@Component
public class JobFeedSyncListener {

	private final JsonCodec jsonCodec;

	private final JobExecutionSupport jobExecutionSupport;

	private final JobPoolSyncProcessor jobPoolSyncProcessor;

	public JobFeedSyncListener(
			JsonCodec jsonCodec,
			JobExecutionSupport jobExecutionSupport,
			JobPoolSyncProcessor jobPoolSyncProcessor
	) {
		this.jsonCodec = jsonCodec;
		this.jobExecutionSupport = jobExecutionSupport;
		this.jobPoolSyncProcessor = jobPoolSyncProcessor;
	}

	@JmsListener(destination = JmsQueues.JOB_FEED_SYNC)
	public void onMessage(String payload) {
		JobFeedSyncMessage message = jsonCodec.fromJson(payload, JobFeedSyncMessage.class);
		if (message.jobId() == null || message.jobId().isBlank()) {
			throw new IllegalArgumentException("JMS message is missing jobId");
		}
		jobExecutionSupport.execute(message.jobId(), () -> {
			jobPoolSyncProcessor.process(message.workspaceId(), message.includeLiveFeeds());
			return new JobResult(null, null);
		});
	}
}
