package edu.tongji.offerpilot.experience;

import edu.tongji.offerpilot.shared.model.ExperienceCategory;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.OffsetDateTime;
import java.util.List;

@Schema(name = "ExperienceCardResponse")
public record ExperienceCardResponse(
		Long id,
		ExperienceCategory category,
		String title,
		String organization,
		String timeframe,
		String summary,
		List<String> highlights,
		List<String> skills,
		OffsetDateTime createdAt,
		OffsetDateTime updatedAt
) {
}
