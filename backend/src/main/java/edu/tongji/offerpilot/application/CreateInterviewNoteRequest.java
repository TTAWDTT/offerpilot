package edu.tongji.offerpilot.application;

import java.util.List;

public record CreateInterviewNoteRequest(
		String roundName,
		String notes,
		List<String> weakTopics,
		Integer selfRating
) {
}
