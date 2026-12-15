package edu.tongji.offerpilot.jms;

import edu.tongji.offerpilot.ai.InterviewPrepService;
import edu.tongji.offerpilot.shared.entity.InterviewPrepPack;
import edu.tongji.offerpilot.shared.jms.InterviewPrepMessage;
import edu.tongji.offerpilot.shared.jms.JmsQueues;
import edu.tongji.offerpilot.shared.util.JsonCodec;
import org.springframework.jms.annotation.JmsListener;
import org.springframework.stereotype.Component;

@Component
public class InterviewPrepListener {

	private final JsonCodec jsonCodec;

	private final JobExecutionSupport jobExecutionSupport;

	private final InterviewPrepService interviewPrepService;

	public InterviewPrepListener(
			JsonCodec jsonCodec,
			JobExecutionSupport jobExecutionSupport,
			InterviewPrepService interviewPrepService
	) {
		this.jsonCodec = jsonCodec;
		this.jobExecutionSupport = jobExecutionSupport;
		this.interviewPrepService = interviewPrepService;
	}

	@JmsListener(destination = JmsQueues.INTERVIEW_PREP)
	public void onMessage(String payload) {
		InterviewPrepMessage message = jsonCodec.fromJson(payload, InterviewPrepMessage.class);
		if (message.jobId() == null || message.jobId().isBlank()) {
			throw new IllegalArgumentException("JMS message is missing jobId");
		}
		jobExecutionSupport.execute(message.jobId(), () -> {
			InterviewPrepPack pack = interviewPrepService.generate(message.applicationId(), message.triggerStage());
			return new JobResult(pack.getAiMode(), null);
		});
	}
}
