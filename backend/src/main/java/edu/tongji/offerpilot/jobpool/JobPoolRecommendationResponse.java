package edu.tongji.offerpilot.jobpool;

import edu.tongji.offerpilot.shared.model.ApplicationType;
import edu.tongji.offerpilot.shared.model.JobPoolSource;
import java.time.OffsetDateTime;
import java.util.List;

public record JobPoolRecommendationResponse(
		long id,
		JobPoolSource source,
		String title,
		String organization,
		String city,
		String salaryRange,
		ApplicationType applicationType,
		String description,
		List<String> skills,
		String sourceUrl,
		int matchScore,
		List<String> matchedSkills,
		List<String> missingSkills,
		boolean cityMatched,
		Long alreadyTrackedApplicationId,
		OffsetDateTime fetchedAt
) {
}
