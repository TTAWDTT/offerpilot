package edu.tongji.offerpilot.jobpool;

import edu.tongji.offerpilot.shared.model.ApplicationType;
import edu.tongji.offerpilot.shared.model.JobPoolSource;
import java.util.List;

public record JobFeedItem(
		JobPoolSource source,
		String externalId,
		String title,
		String organization,
		String city,
		String salaryRange,
		ApplicationType applicationType,
		String description,
		List<String> skills,
		String sourceUrl
) {
}
