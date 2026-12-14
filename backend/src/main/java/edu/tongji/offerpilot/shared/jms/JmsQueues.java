package edu.tongji.offerpilot.shared.jms;

public final class JmsQueues {

	public static final String RESUME_PARSE = "offerpilot.resume.parse";
	public static final String JD_MATCH = "offerpilot.jd.match";
	public static final String INTERVIEW_PREP = "offerpilot.interview.prep";
	public static final String JOB_FEED_SYNC = "offerpilot.job.sync";
	public static final String DEAD_LETTER = "DLQ";

	private JmsQueues() {
	}
}
