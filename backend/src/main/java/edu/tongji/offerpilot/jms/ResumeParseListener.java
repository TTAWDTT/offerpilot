package edu.tongji.offerpilot.jms;

import edu.tongji.offerpilot.resume.ResumeParseProcessor;
import edu.tongji.offerpilot.shared.jms.JmsQueues;
import edu.tongji.offerpilot.shared.jms.ResumeParseMessage;
import edu.tongji.offerpilot.shared.util.JsonCodec;
import org.springframework.jms.annotation.JmsListener;
import org.springframework.stereotype.Component;

@Component
public class ResumeParseListener {

	private final JsonCodec jsonCodec;

	private final JobExecutionSupport jobExecutionSupport;

	private final ResumeParseProcessor resumeParseProcessor;

	public ResumeParseListener(
			JsonCodec jsonCodec,
			JobExecutionSupport jobExecutionSupport,
			ResumeParseProcessor resumeParseProcessor
	) {
		this.jsonCodec = jsonCodec;
		this.jobExecutionSupport = jobExecutionSupport;
		this.resumeParseProcessor = resumeParseProcessor;
	}

	@JmsListener(destination = JmsQueues.RESUME_PARSE)
	public void onMessage(String payload) {
		ResumeParseMessage message = jsonCodec.fromJson(payload, ResumeParseMessage.class);
		requireJobId(message.jobId());
		jobExecutionSupport.execute(message.jobId(), () -> {
			var result = resumeParseProcessor.process(message.workspaceId(), message.rawText());
			return new JobResult(result.aiMode(), result.createdCount());
		});
	}

	private static void requireJobId(String jobId) {
		if (jobId == null || jobId.isBlank()) {
			throw new IllegalArgumentException("JMS message is missing jobId");
		}
	}
}
