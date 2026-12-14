package edu.tongji.offerpilot.shared.model;

public enum ApplicationStage {
	SAVED,
	APPLIED,
	ONLINE_ASSESSMENT,
	INTERVIEW_1,
	INTERVIEW_2,
	OFFER,
	REJECTED;

	public boolean triggersInterviewPrep() {
		return this == ONLINE_ASSESSMENT || this == INTERVIEW_1 || this == INTERVIEW_2;
	}
}
