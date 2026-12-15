package edu.tongji.offerpilot.jobpool;

import static org.assertj.core.api.Assertions.assertThat;

import edu.tongji.offerpilot.shared.model.ApplicationType;
import edu.tongji.offerpilot.shared.model.JobPoolSource;
import java.util.List;
import org.junit.jupiter.api.Test;

class JobTitleFilterTest {

	@Test
	void excludesClosedAndSpamTitles() {
		assertThat(JobTitleFilter.isExcluded("Java Developer \u5df2\u62db\u5230")).isTrue();
		assertThat(JobTitleFilter.isExcluded("\u62db\u8058\u7ed3\u675f: Backend Intern")).isTrue();
		assertThat(JobTitleFilter.isExcluded("\u5df2\u5173\u95ed")).isTrue();
		assertThat(JobTitleFilter.isExcluded("\u3010\u4e3e\u62a5\u3011need Java developer")).isTrue();
		assertThat(JobTitleFilter.isExcluded("\u9a97\u5b50\u62db\u8058")).isTrue();
		assertThat(JobTitleFilter.isExcluded("\u9493\u9c7c\u7f51\u7ad9")).isTrue();
		assertThat(JobTitleFilter.isExcluded("Java Backend Intern")).isFalse();
		assertThat(JobTitleFilter.isExcluded(null)).isFalse();
	}

	@Test
	void canonicalizesCityNamesAndAliases() {
		assertThat(LiveFeedSupport.canonicalCity(" \u4e0a\u6d77 ")).isEqualTo("shanghai");
		assertThat(LiveFeedSupport.canonicalCity("Shanghai")).isEqualTo("shanghai");
		assertThat(LiveFeedSupport.canonicalCity("Xi'an")).isEqualTo("xi'an");
		assertThat(LiveFeedSupport.canonicalCity("\u897f\u5b89")).isEqualTo("xi'an");
		assertThat(LiveFeedSupport.canonicalCity("xian")).isEqualTo("xi'an");
		assertThat(LiveFeedSupport.canonicalCity("Unknown City")).isEqualTo("unknown city");
		assertThat(LiveFeedSupport.canonicalCity("  ")).isNull();
	}

	@Test
	void liveFeedMappingInfersCityTypeAndSkillsAndFiltersTitles() {
		JobFeedItem item = LiveFeedSupport.toItem(
				JobPoolSource.V2EX_LIVE,
				"101",
				"Java Backend Intern",
				"alice",
				"Build Spring Boot and JMS services. Work location: Shanghai.",
				"https://www.v2ex.com/t/101");

		assertThat(item).isNotNull();
		assertThat(item.source()).isEqualTo(JobPoolSource.V2EX_LIVE);
		assertThat(item.city()).isEqualTo("Shanghai");
		assertThat(item.applicationType()).isEqualTo(ApplicationType.INTERNSHIP);
		assertThat(item.skills()).contains("Java", "Spring Boot", "JMS");
		assertThat(item.organization()).isEqualTo("alice");
		assertThat(item.sourceUrl()).isEqualTo("https://www.v2ex.com/t/101");
		assertThat(LiveFeedSupport.inferCity("\u5de5\u4f5c\u5730\u70b9\uff1a\u5317\u4eac")).isEqualTo("Beijing");

		JobFeedItem excluded = LiveFeedSupport.toItem(
				JobPoolSource.V2EX_LIVE, "102", "Java Developer \u5df2\u62db\u5230", "alice", "body", null);
		assertThat(excluded).isNull();
	}
}
