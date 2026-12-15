package edu.tongji.offerpilot.jobpool;

import edu.tongji.offerpilot.ai.SkillExtractor;
import edu.tongji.offerpilot.ai.TextUtil;
import edu.tongji.offerpilot.shared.entity.ApplicationRecord;
import edu.tongji.offerpilot.shared.entity.ExperienceCard;
import edu.tongji.offerpilot.shared.entity.JobPoolItem;
import edu.tongji.offerpilot.shared.entity.StudentProfile;
import edu.tongji.offerpilot.shared.model.JobPoolSource;
import edu.tongji.offerpilot.shared.repository.ApplicationRepository;
import edu.tongji.offerpilot.shared.repository.ExperienceCardRepository;
import edu.tongji.offerpilot.shared.repository.JobPoolItemRepository;
import edu.tongji.offerpilot.shared.repository.StudentProfileRepository;
import edu.tongji.offerpilot.shared.util.JsonCodec;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class JobPoolRecommendationService {

	private static final int CITY_MATCH_BOOST = 10;

	private final JobPoolItemRepository jobPoolItemRepository;

	private final StudentProfileRepository studentProfileRepository;

	private final ExperienceCardRepository experienceCardRepository;

	private final ApplicationRepository applicationRepository;

	private final JsonCodec jsonCodec;

	public JobPoolRecommendationService(
			JobPoolItemRepository jobPoolItemRepository,
			StudentProfileRepository studentProfileRepository,
			ExperienceCardRepository experienceCardRepository,
			ApplicationRepository applicationRepository,
			JsonCodec jsonCodec
	) {
		this.jobPoolItemRepository = jobPoolItemRepository;
		this.studentProfileRepository = studentProfileRepository;
		this.experienceCardRepository = experienceCardRepository;
		this.applicationRepository = applicationRepository;
		this.jsonCodec = jsonCodec;
	}

	@Transactional(readOnly = true)
	public List<JobPoolRecommendationResponse> recommendations(
			String workspaceId,
			String cityFilter,
			JobPoolSource sourceFilter,
			String queryFilter
	) {
		String cityNeedle = LiveFeedSupport.canonicalCity(cityFilter);
		String queryNeedle = TextUtil.trimToNull(queryFilter);
		StudentProfile profile = studentProfileRepository.findById(workspaceId).orElse(null);
		List<ExperienceCard> cards = experienceCardRepository
				.findByWorkspaceIdOrderByUpdatedAtDescIdDesc(workspaceId);
		List<JobPoolItem> items = jobPoolItemRepository
				.findByWorkspaceIdAndActiveTrueOrderByFetchedAtDescIdDesc(workspaceId);

		LinkedHashSet<String> userSkillTerms = new LinkedHashSet<>();
		LinkedHashSet<String> userTerms = new LinkedHashSet<>();
		Set<String> targetCities = new LinkedHashSet<>();
		StringBuilder profileText = new StringBuilder();
		if (profile != null) {
			List<String> coreSkills = jsonCodec.readStringList(profile.getCoreSkillsJson());
			for (String skill : SkillExtractor.normalizeSkills(coreSkills)) {
				userSkillTerms.add(lower(skill));
				userTerms.add(lower(skill));
			}
			for (String city : jsonCodec.readStringList(profile.getTargetCitiesJson())) {
				String canonical = LiveFeedSupport.canonicalCity(city);
				if (canonical != null) {
					targetCities.add(canonical);
				}
			}
			List<String> targetRoles = jsonCodec.readStringList(profile.getTargetRolesJson());
			profileText.append(String.join(" ", targetRoles)).append(' ');
			if (profile.getSelfIntroduction() != null) {
				profileText.append(profile.getSelfIntroduction());
			}
		}
		for (ExperienceCard card : cards) {
			for (String skill : SkillExtractor.normalizeSkills(jsonCodec.readStringList(card.getSkillsJson()))) {
				userSkillTerms.add(lower(skill));
				userTerms.add(lower(skill));
			}
			profileText.append(' ').append(nullToEmpty(card.getTitle()))
					.append(' ').append(nullToEmpty(card.getOrganization()))
					.append(' ').append(nullToEmpty(card.getSummary()))
					.append(' ').append(String.join(" ", jsonCodec.readStringList(card.getHighlightsJson())));
		}
		for (String keyword : SkillExtractor.extractKeywords(profileText.toString())) {
			userTerms.add(lower(keyword));
		}

		Map<String, Long> trackedApplications = trackedApplications(workspaceId);
		List<JobPoolRecommendationResponse> responses = new ArrayList<>();
		for (JobPoolItem item : items) {
			if (sourceFilter != null && item.getSource() != sourceFilter) {
				continue;
			}
			if (cityNeedle != null && !cityNeedle.equals(LiveFeedSupport.canonicalCity(item.getCity()))) {
				continue;
			}
			List<String> jobSkills = SkillExtractor.normalizeSkills(jsonCodec.readStringList(item.getSkillsJson()));
			String text = String.join(" ",
					nullToEmpty(item.getTitle()),
					nullToEmpty(item.getOrganization()),
					nullToEmpty(item.getDescription()));
			if (queryNeedle != null && !matchesQuery(item, jobSkills, queryNeedle)) {
				continue;
			}
			List<String> matchedSkills = new ArrayList<>();
			List<String> missingSkills = new ArrayList<>();
			for (String jobSkill : jobSkills) {
				if (userSkillTerms.contains(lower(jobSkill))) {
					matchedSkills.add(jobSkill);
				} else {
					missingSkills.add(jobSkill);
				}
			}
			LinkedHashSet<String> requiredTerms = new LinkedHashSet<>();
			for (String jobSkill : jobSkills) {
				requiredTerms.add(lower(jobSkill));
			}
			for (String keyword : SkillExtractor.extractKeywords(text)) {
				requiredTerms.add(lower(keyword));
			}
			long covered = requiredTerms.stream().filter(userTerms::contains).count();
			int baseScore = requiredTerms.isEmpty()
					? 0
					: (int) Math.min(100L, Math.max(0L, Math.round(100.0 * covered / requiredTerms.size())));
			boolean cityMatched = targetCities.contains(LiveFeedSupport.canonicalCity(item.getCity()));
			int matchScore = Math.min(100, baseScore + (cityMatched ? CITY_MATCH_BOOST : 0));
			JobPoolApplicationFields applicationFields = JobPoolApplicationFields.from(item);
			responses.add(new JobPoolRecommendationResponse(
					item.getId(),
					item.getSource(),
					item.getTitle(),
					item.getOrganization(),
					item.getCity(),
					item.getSalaryRange(),
					item.getApplicationType(),
					item.getDescription(),
					jobSkills,
					item.getSourceUrl(),
					matchScore,
					List.copyOf(matchedSkills),
					List.copyOf(missingSkills),
					cityMatched,
					trackedApplications.get(trackKey(
							applicationFields.title(),
							applicationFields.organization(),
							applicationFields.description())),
					item.getFetchedAt()));
		}
		responses.sort(Comparator
				.comparingInt(JobPoolRecommendationResponse::matchScore).reversed()
				.thenComparing(JobPoolRecommendationResponse::cityMatched, Comparator.reverseOrder())
				.thenComparing(JobPoolRecommendationResponse::id, Comparator.reverseOrder()));
		return List.copyOf(responses);
	}

	private boolean matchesQuery(JobPoolItem item, List<String> skills, String queryNeedle) {
		String haystack = String.join(" ",
				nullToEmpty(item.getTitle()),
				nullToEmpty(item.getOrganization()),
				nullToEmpty(item.getDescription()),
				nullToEmpty(item.getCity()),
				String.join(" ", skills));
		return haystack.toLowerCase(Locale.ROOT).contains(queryNeedle.toLowerCase(Locale.ROOT));
	}

	private Map<String, Long> trackedApplications(String workspaceId) {
		Map<String, Long> tracked = new LinkedHashMap<>();
		for (ApplicationRecord application : applicationRepository
				.findByWorkspaceIdOrderByUpdatedAtDescIdDesc(workspaceId)) {
			tracked.putIfAbsent(
					trackKey(application.getTargetTitle(), application.getOrganization(), application.getDescription()),
					application.getId());
		}
		return tracked;
	}

	private static String trackKey(String title, String organization, String description) {
		return (nullToEmpty(title).trim() + "\u0000"
				+ nullToEmpty(organization).trim() + "\u0000"
				+ nullToEmpty(description).trim()).toLowerCase(Locale.ROOT);
	}

	private static String lower(String value) {
		return value.toLowerCase(Locale.ROOT);
	}

	private static String nullToEmpty(String value) {
		return value == null ? "" : value;
	}
}
