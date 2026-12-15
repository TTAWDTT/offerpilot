package edu.tongji.offerpilot.experience;

import edu.tongji.offerpilot.shared.model.ExperienceCategory;
import io.swagger.v3.oas.annotations.media.Schema;
import java.util.List;

@Schema(name = "ExperienceCardRequest")
public record ExperienceCardRequest(
		ExperienceCategory category,
		String title,
		String organization,
		String timeframe,
		String summary,
		List<String> highlights,
		List<String> skills
) {
}
