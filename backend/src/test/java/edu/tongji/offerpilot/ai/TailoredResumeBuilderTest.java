package edu.tongji.offerpilot.ai;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.ObjectMapper;
import edu.tongji.offerpilot.shared.entity.ApplicationRecord;
import edu.tongji.offerpilot.shared.entity.ExperienceCard;
import edu.tongji.offerpilot.shared.entity.StudentProfile;
import edu.tongji.offerpilot.shared.util.JsonCodec;
import java.util.List;
import org.junit.jupiter.api.Test;

class TailoredResumeBuilderTest {

	private final JsonCodec jsonCodec = new JsonCodec(new ObjectMapper());

	private final TailoredResumeBuilder builder = new TailoredResumeBuilder(jsonCodec);

	@Test
	void incorporatesProfileAndOnlyStoredCardFacts() {
		StudentProfile profile = new StudentProfile();
		profile.setWorkspaceId("default");
		profile.setFullName("Test Candidate");
		profile.setUniversity("Tongji University");
		profile.setMajor("Computer Science");
		profile.setGraduationYear(2027);
		profile.setSelfIntroduction("Backend engineering student focused on Java.");
		profile.setLinksJson(jsonCodec.toJson(List.of("https://example.test/candidate")));

		ExperienceCard card = new ExperienceCard();
		card.setTitle("Campus Scheduling Service");
		card.setOrganization("Example Lab");
		card.setSummary("Built a Java service for course scheduling.");
		card.setHighlightsJson(jsonCodec.toJson(List.of("Reduced manual scheduling by 30 percent")));
		card.setSkillsJson(jsonCodec.toJson(List.of("Java", "SQL")));

		String markdown = builder.build(application(), profile, List.of(card));

		assertThat(markdown).contains(
				"# Test Candidate",
				"Tongji University | Computer Science | Graduation year 2027",
				"https://example.test/candidate",
				"Backend engineering student focused on Java.",
				"Campus Scheduling Service",
				"Example Lab",
				"Built a Java service for course scheduling.",
				"Reduced manual scheduling by 30 percent",
				"Java, SQL",
				"Java Backend Intern at Example Tech");
		assertThat(markdown).doesNotContain("ACME", "Invented Organization");
	}

	@Test
	void rendersFallbackTitleAndBulletsOnceWhileKeepingTheNarrative() {
		ResumeCardDraft draft = new DeterministicFallbackEngine(jsonCodec).extractResume("""
				Search service
				Built a Java service for course search.
				- Added a SQL store.
				• Introduced a cache.
				""").cards().getFirst();
		ExperienceCard card = new ExperienceCard();
		card.setTitle(draft.title());
		card.setSummary(draft.summary());
		card.setHighlightsJson(jsonCodec.toJson(draft.highlights()));
		card.setSkillsJson(jsonCodec.toJson(draft.skills()));

		String markdown = builder.build(application(), null, List.of(card));

		assertThat(markdown).endsWith("""
				### Search service

				Built a Java service for course search.

				- Added a SQL store.
				- Introduced a cache.

				**Skills:** Java, SQL
				""");
	}

	@Test
	void keepsDistinctSummaryLinesThatShareATitleOrHighlightPrefix() {
		ExperienceCard card = new ExperienceCard();
		card.setTitle("Search service");
		card.setSummary("Search service for students.\n- Added a cache for course names.");
		card.setHighlightsJson(jsonCodec.toJson(List.of("Added a cache")));

		String markdown = builder.build(application(), null, List.of(card));

		assertThat(markdown).contains("Search service for students.\n- Added a cache for course names.\n\n- Added a cache\n");
	}

	@Test
	void emptyLibraryShowsGuidance() {
		String markdown = builder.build(application(), null, List.of());

		assertThat(markdown).contains("No experience cards are available yet");
	}

	private ApplicationRecord application() {
		ApplicationRecord application = new ApplicationRecord();
		application.setTargetTitle("Java Backend Intern");
		application.setOrganization("Example Tech");
		return application;
	}
}
