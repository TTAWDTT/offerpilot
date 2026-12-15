package edu.tongji.offerpilot.application;

import java.time.OffsetDateTime;
import java.util.List;

public record InterviewNoteResponse(
		Long id,
		Long applicationId,
		String roundName,
		String notes,
		List<String> weakTopics,
		Integer selfRating,
		OffsetDateTime createdAt
) {
}
