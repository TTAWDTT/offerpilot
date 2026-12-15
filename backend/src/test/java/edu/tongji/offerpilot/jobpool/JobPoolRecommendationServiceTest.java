package edu.tongji.offerpilot.jobpool;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import edu.tongji.offerpilot.shared.entity.ApplicationRecord;
import edu.tongji.offerpilot.shared.entity.JobPoolItem;
import edu.tongji.offerpilot.shared.entity.StudentProfile;
import edu.tongji.offerpilot.shared.model.ApplicationStage;
import edu.tongji.offerpilot.shared.model.ApplicationType;
import edu.tongji.offerpilot.shared.model.JobPoolSource;
import edu.tongji.offerpilot.shared.repository.ApplicationRepository;
import edu.tongji.offerpilot.shared.repository.ExperienceCardRepository;
import edu.tongji.offerpilot.shared.repository.JobPoolItemRepository;
import edu.tongji.offerpilot.shared.repository.StudentProfileRepository;
import edu.tongji.offerpilot.shared.util.JsonCodec;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class JobPoolRecommendationServiceTest {

	private final JsonCodec jsonCodec = new JsonCodec(new ObjectMapper());

	private final JobPoolItemRepository itemRepository = mock(JobPoolItemRepository.class);

	private final StudentProfileRepository profileRepository = mock(StudentProfileRepository.class);

	private final ExperienceCardRepository experienceCardRepository = mock(ExperienceCardRepository.class);

	private final ApplicationRepository applicationRepository = mock(ApplicationRepository.class);

	private JobPoolRecommendationService service;

	@BeforeEach
	void setUp() {
		service = new JobPoolRecommendationService(
				itemRepository, profileRepository, experienceCardRepository, applicationRepository, jsonCodec);
		when(experienceCardRepository.findByWorkspaceIdOrderByUpdatedAtDescIdDesc(anyString()))
				.thenReturn(List.of());
		when(applicationRepository.findByWorkspaceIdOrderByUpdatedAtDescIdDesc(anyString()))
				.thenReturn(List.of());
	}

	@Test
	void appliesCityBoostAndClampsScoreAtOneHundred() {
		when(profileRepository.findById("default")).thenReturn(Optional.of(profile(
				List.of("Java"), List.of("Shanghai"), List.of(), "")));
		when(itemRepository.findByWorkspaceIdAndActiveTrueOrderByFetchedAtDescIdDesc("default"))
				.thenReturn(List.of(item(1L, "Java", "Java", "Shanghai", "Java", List.of("Java"))));

		List<JobPoolRecommendationResponse> results = service.recommendations("default", null, null, null);

		assertThat(results).hasSize(1);
		assertThat(results.get(0).matchScore()).isEqualTo(100);
		assertThat(results.get(0).cityMatched()).isTrue();
		assertThat(results.get(0).matchedSkills()).containsExactly("Java");
		assertThat(results.get(0).missingSkills()).isEmpty();
	}

	@Test
	void computesSkillCoverageWithoutCityBoost() {
		when(profileRepository.findById("default")).thenReturn(Optional.of(profile(
				List.of("Java"), List.of("Shanghai"), List.of(), "")));
		when(itemRepository.findByWorkspaceIdAndActiveTrueOrderByFetchedAtDescIdDesc("default"))
				.thenReturn(List.of(item(1L, "Java", "Java", "Beijing", "Java", List.of("Java", "SQL"))));

		JobPoolRecommendationResponse result = service.recommendations("default", null, null, null).get(0);

		assertThat(result.matchScore()).isEqualTo(50);
		assertThat(result.cityMatched()).isFalse();
		assertThat(result.matchedSkills()).containsExactly("Java");
		assertThat(result.missingSkills()).containsExactly("SQL");
	}

	@Test
	void ranksByScoreThenCityThenIdAndSupportsFilters() {
		when(profileRepository.findById("default")).thenReturn(Optional.of(profile(
				List.of("Java"), List.of("Shanghai"), List.of(), "")));
		JobPoolItem lower = item(1L, "Java", "Java", "Beijing", "Java", List.of("Java", "SQL"));
		JobPoolItem higher = item(2L, "Java", "Java", "Shanghai", "Java", List.of("Java"));
		when(itemRepository.findByWorkspaceIdAndActiveTrueOrderByFetchedAtDescIdDesc("default"))
				.thenReturn(List.of(lower, higher));

		List<JobPoolRecommendationResponse> results = service.recommendations("default", null, null, null);

		assertThat(results).extracting(JobPoolRecommendationResponse::id).containsExactly(2L, 1L);
		List<JobPoolRecommendationResponse> filtered = service.recommendations(
				"default", "Shanghai", JobPoolSource.CURATED_CHINA_CAMPUS, "Java");
		assertThat(filtered).extracting(JobPoolRecommendationResponse::id).containsExactly(2L);
		assertThat(service.recommendations("default", null, JobPoolSource.V2EX_LIVE, null)).isEmpty();
	}

	@Test
	void normalizesChineseAndEnglishCityAliasesForBoostAndFilter() {
		JobPoolItem shanghaiJob = item(1L, "Java", "Java", "Shanghai", "Java", List.of("Java", "SQL"));
		when(itemRepository.findByWorkspaceIdAndActiveTrueOrderByFetchedAtDescIdDesc("default"))
				.thenReturn(List.of(shanghaiJob));
		when(profileRepository.findById("default")).thenReturn(Optional.of(profile(
				List.of("Java"), List.of("\u4e0a\u6d77"), List.of(), "")));

		List<JobPoolRecommendationResponse> chineseProfile = service.recommendations("default", null, null, null);

		assertThat(chineseProfile).singleElement().satisfies(result -> {
			assertThat(result.cityMatched()).isTrue();
			assertThat(result.matchScore()).isEqualTo(60);
		});
		assertThat(service.recommendations("default", "\u4e0a\u6d77", null, null))
				.extracting(JobPoolRecommendationResponse::id)
				.containsExactly(1L);
		assertThat(service.recommendations("default", "Shanghai", null, null))
				.extracting(JobPoolRecommendationResponse::id)
				.containsExactly(1L);

		when(profileRepository.findById("default")).thenReturn(Optional.of(profile(
				List.of("Java"), List.of("Shanghai"), List.of(), "")));
		List<JobPoolRecommendationResponse> englishProfile = service.recommendations("default", null, null, null);
		assertThat(englishProfile.get(0).cityMatched()).isTrue();
		assertThat(englishProfile.get(0).matchScore()).isEqualTo(chineseProfile.get(0).matchScore());

		when(profileRepository.findById("default")).thenReturn(Optional.of(profile(
				List.of("Java"), List.of("\u5317\u4eac"), List.of(), "")));
		JobPoolRecommendationResponse otherCity = service.recommendations("default", null, null, null).get(0);
		assertThat(otherCity.cityMatched()).isFalse();
		assertThat(otherCity.matchScore()).isEqualTo(50);
	}

	@Test
	void reportsAlreadyTrackedApplicationIdThroughNormalizedFields() {
		JobPoolItem trackedItem = item(1L, "Java", "Java", "Shanghai", "Java", List.of("Java"));
		JobPoolApplicationFields fields = JobPoolApplicationFields.from(trackedItem);
		ApplicationRecord application = new ApplicationRecord();
		application.setId(99L);
		application.setWorkspaceId("default");
		application.setApplicationType(ApplicationType.JOB);
		application.setTargetTitle(fields.title());
		application.setOrganization(fields.organization());
		application.setDescription(fields.description());
		application.setStage(ApplicationStage.SAVED);
		when(profileRepository.findById("default")).thenReturn(Optional.empty());
		when(itemRepository.findByWorkspaceIdAndActiveTrueOrderByFetchedAtDescIdDesc("default"))
				.thenReturn(List.of(trackedItem));
		when(applicationRepository.findByWorkspaceIdOrderByUpdatedAtDescIdDesc("default"))
				.thenReturn(List.of(application));

		JobPoolRecommendationResponse result = service.recommendations("default", null, null, null).get(0);

		assertThat(result.alreadyTrackedApplicationId()).isEqualTo(99L);
		assertThat(result.matchScore()).isZero();
	}

	private StudentProfile profile(
			List<String> coreSkills,
			List<String> targetCities,
			List<String> targetRoles,
			String selfIntroduction
	) {
		StudentProfile profile = new StudentProfile();
		profile.setWorkspaceId("default");
		profile.setFullName("Test Candidate");
		profile.setCoreSkillsJson(jsonCodec.toJson(coreSkills));
		profile.setTargetCitiesJson(jsonCodec.toJson(targetCities));
		profile.setTargetRolesJson(jsonCodec.toJson(targetRoles));
		profile.setSelfIntroduction(selfIntroduction);
		profile.setLinksJson("[]");
		return profile;
	}

	private JobPoolItem item(
			long id,
			String title,
			String organization,
			String city,
			String description,
			List<String> skills
	) {
		JobPoolItem item = new JobPoolItem();
		item.setId(id);
		item.setWorkspaceId("default");
		item.setSource(JobPoolSource.CURATED_CHINA_CAMPUS);
		item.setExternalId("external-" + id);
		item.setTitle(title);
		item.setOrganization(organization);
		item.setCity(city);
		item.setApplicationType(ApplicationType.JOB);
		item.setDescription(description);
		item.setSkillsJson(jsonCodec.toJson(skills));
		item.setFetchedAt(OffsetDateTime.now(ZoneOffset.UTC));
		return item;
	}
}
