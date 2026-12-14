package edu.tongji.offerpilot.shared.error;

public class VersionConflictException extends RuntimeException {

	public VersionConflictException(String message) {
		super(message);
	}
}
