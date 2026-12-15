package edu.tongji.offerpilot.jms;

import edu.tongji.offerpilot.ai.MatchService;
import edu.tongji.offerpilot.shared.entity.MatchReport;
import edu.tongji.offerpilot.shared.jms.JdMatchMessage;
import edu.tongji.offerpilot.shared.jms.JmsQueues;
import edu.tongji.offerpilot.shared.util.JsonCodec;
import org.springframework.jms.annotation.JmsListener;
import org.springframework.stereotype.Component;

@Component
public class JdMatchListener {

	private final JsonCodec jsonCodec;

	private final JobExecutionSupport jobExecutionSupport;

	private final MatchService matchService;

	public JdMatchListener(JsonCodec jsonCodec, JobExecutionSupport jobExecutionSupport, MatchService matchService) {
		this.jsonCodec = jsonCodec;
		this.jobExecutionSupport = jobExecutionSupport;
		this.matchService = matchService;
	}

	@JmsListener(destination = JmsQueues.JD_MATCH)
	public void onMessage(String payload) {
		JdMatchMessage message = jsonCodec.fromJson(payload, JdMatchMessage.class);
		if (message.jobId() == null || message.jobId().isBlank()) {
			throw new IllegalArgumentException("JMS message is missing jobId");
		}
		jobExecutionSupport.execute(message.jobId(), () -> {
			MatchReport report = matchService.generateForApplication(message.applicationId(), message.topN());
			return new JobResult(report.getAiMode(), null);
		});
	}
}
