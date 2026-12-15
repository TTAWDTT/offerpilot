package edu.tongji.offerpilot.jobpool;

import edu.tongji.offerpilot.ai.TextUtil;
import edu.tongji.offerpilot.shared.entity.JobPoolItem;

/**
 * Single source of truth for converting a job-pool item into the fields stored on a
 * tracked application. Both tracking and the already-tracked lookup use this conversion.
 */
record JobPoolApplicationFields(String title, String organization, String description) {

	static JobPoolApplicationFields from(JobPoolItem item) {
		String title = TextUtil.truncateTrimmed(item.getTitle(), 120);
		String organization = TextUtil.truncateTrimmed(item.getOrganization(), 120);
		String description = item.getDescription() == null ? "" : item.getDescription().trim();
		if (TextUtil.codePointLength(description) < 20) {
			description = (description + "\n\nImported from the " + item.getSource() + " job pool.").trim();
		}
		description = TextUtil.truncate(description, 20_000);
		return new JobPoolApplicationFields(title, organization, description);
	}
}
