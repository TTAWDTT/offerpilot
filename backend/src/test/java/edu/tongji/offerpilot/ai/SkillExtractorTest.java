package edu.tongji.offerpilot.ai;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.Test;

class SkillExtractorTest {

	@Test
	void extractsCaseInsensitiveSkillsAndPrefersLongestAlias() {
		List<String> skills = SkillExtractor.extractSkills(
				"Java developer with Spring Boot, JavaScript, postgres and k8s experience.");

		assertThat(skills).contains("Java", "Spring Boot", "JavaScript", "PostgreSQL", "Kubernetes");
		assertThat(skills).doesNotContain("Spring");
	}

	@Test
	void normalizesAndDeduplicatesSkillsIgnoringCase() {
		assertThat(SkillExtractor.normalizeSkills(List.of("java", "JAVA", "Spring Boot", "springboot", " ")))
				.containsExactly("Java", "Spring Boot");
	}

	@Test
	void keywordsExcludeRecognizedSkillsAndStopwords() {
		List<String> keywords = SkillExtractor.extractKeywords(
				"We need Java developers to build scalable microservices with Redis");

		assertThat(keywords).doesNotContain("java", "developers", "build", "with", "redis", "we", "to");
		assertThat(keywords).contains("scalable");
	}

	@Test
	void measuresAndTruncatesByUnicodeCodePoints() {
		String value = "\uD83D\uDE00a";

		assertThat(TextUtil.codePointLength(value)).isEqualTo(2);
		assertThat(TextUtil.truncate(value, 1)).isEqualTo("\uD83D\uDE00");
		assertThat(TextUtil.codePointLength(TextUtil.truncate(value, 1))).isEqualTo(1);
	}
}
