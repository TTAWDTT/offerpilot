package edu.tongji.offerpilot.profile;

import io.swagger.v3.oas.annotations.media.Schema;
import java.util.List;

@Schema(name = "StudentProfileRequest")
public record StudentProfileRequest(
		String fullName,
		String university,
		String major,
		Integer graduationYear,
		List<String> targetCities,
		List<String> targetRoles,
		String selfIntroduction,
		List<String> coreSkills,
		List<String> links
) {
}
