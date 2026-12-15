package edu.tongji.offerpilot.ai;

import java.util.List;

public record ResumeCardDraft(
		String category,
		String title,
		String organization,
		String timeframe,
		String summary,
		List<String> highlights,
		List<String> skills
) {
}
