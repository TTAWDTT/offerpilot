package edu.tongji.offerpilot.profile;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.OffsetDateTime;
import java.util.List;

@Schema(name = "StudentProfileResponse")
public record StudentProfileResponse(
		String fullName,
		String university,
		String major,
		Integer graduationYear,
		List<String> targetCities,
		List<String> targetRoles,
		String selfIntroduction,
		List<String> coreSkills,
		List<String> links,
		OffsetDateTime updatedAt
) {
}
