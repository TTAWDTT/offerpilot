package edu.tongji.offerpilot.profile;

import edu.tongji.offerpilot.shared.entity.StudentProfile;
import edu.tongji.offerpilot.shared.error.BadRequestException;
import edu.tongji.offerpilot.shared.repository.StudentProfileRepository;
import edu.tongji.offerpilot.shared.util.JsonCodec;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ProfileService {

	public static final String DEFAULT_WORKSPACE = "default";

	private static final int MAX_FULL_NAME_CODE_POINTS = 80;
	private static final int MAX_SCHOOL_FIELD_CODE_POINTS = 120;
	private static final int MAX_SELF_INTRODUCTION_CODE_POINTS = 1500;
	private static final int MAX_CITIES = 10;
	private static final int MAX_CITY_CODE_POINTS = 40;
	private static final int MAX_ROLES = 10;
	private static final int MAX_ROLE_CODE_POINTS = 60;
	private static final int MAX_SKILLS = 30;
	private static final int MAX_SKILL_CODE_POINTS = 40;
	private static final int MAX_LINKS = 5;
	private static final int MAX_LINK_CODE_POINTS = 300;
	private static final int MIN_GRADUATION_YEAR = 2020;
	private static final int MAX_GRADUATION_YEAR = 2035;

	private final StudentProfileRepository repository;
	private final JsonCodec jsonCodec;

	public ProfileService(StudentProfileRepository repository, JsonCodec jsonCodec) {
		this.repository = repository;
		this.jsonCodec = jsonCodec;
	}

	@Transactional(readOnly = true)
	public StudentProfileResponse get() {
		return repository.findById(DEFAULT_WORKSPACE)
				.map(this::toResponse)
				.orElseGet(ProfileService::defaultProfileShell);
	}

	@Transactional
	public StudentProfileResponse save(StudentProfileRequest request) {
		ValidatedProfile validated = validate(request);

		StudentProfile profile = repository.findById(DEFAULT_WORKSPACE).orElseGet(() -> {
			StudentProfile created = new StudentProfile();
			created.setWorkspaceId(DEFAULT_WORKSPACE);
			return created;
		});
		profile.setFullName(validated.fullName());
		profile.setUniversity(validated.university());
		profile.setMajor(validated.major());
		profile.setGraduationYear(validated.graduationYear());
		profile.setTargetCitiesJson(jsonCodec.toJson(validated.targetCities()));
		profile.setTargetRolesJson(jsonCodec.toJson(validated.targetRoles()));
		profile.setSelfIntroduction(validated.selfIntroduction());
		profile.setCoreSkillsJson(jsonCodec.toJson(validated.coreSkills()));
		profile.setLinksJson(jsonCodec.toJson(validated.links()));
		return toResponse(repository.saveAndFlush(profile));
	}

	private ValidatedProfile validate(StudentProfileRequest request) {
		if (request == null) {
			throw new BadRequestException("Request body is required", List.of("body: must not be null"));
		}
		List<String> details = new ArrayList<>();

		String fullName = trimToNull(request.fullName());
		if (fullName == null) {
			details.add("fullName: must not be blank");
		} else if (codePoints(fullName) > MAX_FULL_NAME_CODE_POINTS) {
			details.add("fullName: must be at most " + MAX_FULL_NAME_CODE_POINTS + " code points");
		}

		String university = trimToNull(request.university());
		if (university != null && codePoints(university) > MAX_SCHOOL_FIELD_CODE_POINTS) {
			details.add("university: must be at most " + MAX_SCHOOL_FIELD_CODE_POINTS + " code points");
		}

		String major = trimToNull(request.major());
		if (major != null && codePoints(major) > MAX_SCHOOL_FIELD_CODE_POINTS) {
			details.add("major: must be at most " + MAX_SCHOOL_FIELD_CODE_POINTS + " code points");
		}

		Integer graduationYear = request.graduationYear();
		if (graduationYear != null
				&& (graduationYear < MIN_GRADUATION_YEAR || graduationYear > MAX_GRADUATION_YEAR)) {
			details.add("graduationYear: must be between " + MIN_GRADUATION_YEAR + " and " + MAX_GRADUATION_YEAR);
		}

		List<String> targetCities = validateTagList(
				request.targetCities(), "targetCities", MAX_CITIES, MAX_CITY_CODE_POINTS, details);
		List<String> targetRoles = validateTagList(
				request.targetRoles(), "targetRoles", MAX_ROLES, MAX_ROLE_CODE_POINTS, details);
		List<String> coreSkills = validateTagList(
				request.coreSkills(), "coreSkills", MAX_SKILLS, MAX_SKILL_CODE_POINTS, details);

		String selfIntroduction = request.selfIntroduction() == null ? "" : request.selfIntroduction().strip();
		if (codePoints(selfIntroduction) > MAX_SELF_INTRODUCTION_CODE_POINTS) {
			details.add("selfIntroduction: must be at most " + MAX_SELF_INTRODUCTION_CODE_POINTS + " code points");
		}

		List<String> links = validateLinks(request.links(), details);

		if (!details.isEmpty()) {
			throw new BadRequestException("Student profile validation failed", details);
		}
		return new ValidatedProfile(
				fullName,
				university,
				major,
				graduationYear,
				targetCities,
				targetRoles,
				selfIntroduction,
				coreSkills,
				links
		);
	}

	private List<String> validateTagList(
			List<String> input,
			String field,
			int maxItems,
			int maxCodePoints,
			List<String> details
	) {
		if (input == null) {
			return List.of();
		}
		if (input.size() > maxItems) {
			details.add(field + ": must contain at most " + maxItems + " items");
		}
		Map<String, String> deduplicated = new LinkedHashMap<>();
		for (int i = 0; i < input.size(); i++) {
			String item = trimToNull(input.get(i));
			if (item == null) {
				details.add(field + "[" + i + "]: must not be blank");
				continue;
			}
			String collapsed = item.replaceAll("\\s+", " ");
			if (codePoints(collapsed) > maxCodePoints) {
				details.add(field + "[" + i + "]: must be at most " + maxCodePoints + " code points");
				continue;
			}
			deduplicated.putIfAbsent(collapsed.toLowerCase(Locale.ROOT), collapsed);
		}
		return List.copyOf(deduplicated.values());
	}

	private List<String> validateLinks(List<String> input, List<String> details) {
		if (input == null) {
			return List.of();
		}
		if (input.size() > MAX_LINKS) {
			details.add("links: must contain at most " + MAX_LINKS + " items");
		}
		List<String> links = new ArrayList<>();
		for (int i = 0; i < input.size(); i++) {
			String link = trimToNull(input.get(i));
			if (link == null) {
				details.add("links[" + i + "]: must not be blank");
				continue;
			}
			if (codePoints(link) > MAX_LINK_CODE_POINTS) {
				details.add("links[" + i + "]: must be at most " + MAX_LINK_CODE_POINTS + " code points");
				continue;
			}
			links.add(link);
		}
		return List.copyOf(links);
	}

	private StudentProfileResponse toResponse(StudentProfile profile) {
		return new StudentProfileResponse(
				profile.getFullName(),
				profile.getUniversity(),
				profile.getMajor(),
				profile.getGraduationYear(),
				jsonCodec.readStringList(profile.getTargetCitiesJson()),
				jsonCodec.readStringList(profile.getTargetRolesJson()),
				profile.getSelfIntroduction(),
				jsonCodec.readStringList(profile.getCoreSkillsJson()),
				jsonCodec.readStringList(profile.getLinksJson()),
				profile.getUpdatedAt()
		);
	}

	private static StudentProfileResponse defaultProfileShell() {
		return new StudentProfileResponse(
				"",
				null,
				null,
				null,
				List.of(),
				List.of(),
				"",
				List.of(),
				List.of(),
				OffsetDateTime.now(ZoneOffset.UTC)
		);
	}

	private static String trimToNull(String value) {
		if (value == null) {
			return null;
		}
		String trimmed = value.strip();
		return trimmed.isEmpty() ? null : trimmed;
	}

	private static int codePoints(String value) {
		return value.codePointCount(0, value.length());
	}

	private record ValidatedProfile(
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
}
