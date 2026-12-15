package edu.tongji.offerpilot.ai;

public class AiCallException extends RuntimeException {

	private final String reason;

	public AiCallException(String reason, String message) {
		super(message);
		this.reason = reason;
	}

	public AiCallException(String reason, String message, Throwable cause) {
		super(message, cause);
		this.reason = reason;
	}

	public String getReason() {
		return reason;
	}
}
