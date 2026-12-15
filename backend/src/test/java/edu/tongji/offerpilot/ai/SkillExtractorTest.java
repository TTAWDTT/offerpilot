package edu.tongji.offerpilot.ai;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.ObjectMapper;
import edu.tongji.offerpilot.shared.util.JsonCodec;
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
	void usesTheSameSkillNamesForChineseResumesEnglishRequirementsAndManualTags() {
		var engine = new DeterministicFallbackEngine(new JsonCodec(new ObjectMapper()));
		var card = engine.extractResume("机器学习项目\n- 用深度学习和大语言模型解决自然语言处理问题。").cards().getFirst();
		var job = engine.extractRequirements("Machine learning, deep learning, LLM and NLP");

		assertThat(card.skills()).containsExactly("Machine Learning", "Deep Learning", "LLM", "NLP");
		assertThat(job.skills()).isEqualTo(card.skills());
		assertThat(SkillExtractor.normalizeSkills(List.of("机器学习", "ML", "深度学习", "大型语言模型", "NLP")))
				.isEqualTo(card.skills());
	}

	@Test
	void extractsSkillsFromMixedLanguageJobTextInOrderWithoutDuplicates() {
		String text = "熟悉计算机网络、操作系统和数据结构，能维护Java微服务。熟悉微服务和Spring\nBoot。";
		assertThat(SkillExtractor.extractSkills(text))
				.containsExactly("Computer Networks", "Operating Systems", "Data Structures", "Java",
						"Microservices", "Spring Boot");
		assertThat(SkillExtractor.extractKeywords(text)).isEmpty();
	}

	@Test
	void respectsLatinWordBoundariesAndLiteralPunctuation() {
		assertThat(SkillExtractor.extractSkills("MongoX Django Java8 C++、C# 和 Node.js，使用SQL Server"))
				.containsExactly("C++", "C#", "Node.js", "SQL");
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
