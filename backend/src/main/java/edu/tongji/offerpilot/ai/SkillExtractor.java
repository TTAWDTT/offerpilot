package edu.tongji.offerpilot.ai;

import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/**
 * Deterministic skill and keyword extraction shared by JD matching and the job pool.
 * It is deliberately dictionary based so that the fallback AI mode stays reproducible.
 */
public final class SkillExtractor {

	private static final List<String> CANONICAL_SKILLS = List.of(
			"Java", "Spring Boot", "Spring", "Spring Cloud", "Spring Security", "MyBatis", "JPA", "Hibernate",
			"JMS", "ActiveMQ", "Artemis", "Kafka", "RabbitMQ", "SQL", "MySQL", "PostgreSQL", "Oracle", "MongoDB",
			"Redis", "Elasticsearch", "Docker", "Kubernetes", "Linux", "Git", "Maven", "Gradle", "JUnit",
			"Mockito", "REST", "Microservices", "Python", "C++", "C#", "Go", "JavaScript", "TypeScript", "React",
			"Vue", "Node.js", "HTML", "CSS", "AWS", "Azure", "GCP", "Jenkins", "CI/CD", "Prometheus", "Grafana",
			"Actuator", "OpenAPI", "Swagger", "JVM", "Multithreading", "Data Structures", "Algorithms",
			"Operating Systems", "Computer Networks", "Android", "Kotlin", "Scala", "Spark", "Hadoop", "Flink",
			"Pandas", "NumPy", "PyTorch", "TensorFlow", "Machine Learning", "Deep Learning", "NLP", "LLM", "AI",
			"Netty", "Dubbo", "JWT", "OAuth", "WebSocket", "GitHub Actions", "Computer Vision",
			"Reinforcement Learning", "Data Mining", "Data Analysis", "Distributed Systems", "Concurrent Programming",
			"Embedded Systems", "Signal Processing", "Digital Circuits", "Analog Circuits", "Circuit Design"
	);

	private static final Map<String, String> ALIAS_TO_CANONICAL = new LinkedHashMap<>();

	private static final Pattern SKILL_PATTERN;
	private static final Pattern KEYWORD = Pattern.compile("[a-z][a-z0-9]{1,}");
	private static final Pattern WHITESPACE = Pattern.compile("\\s+");

	private static final Set<String> STOPWORDS = Set.of(
			"the", "and", "for", "with", "that", "this", "are", "you", "your", "our", "will", "have", "has",
			"from", "into", "using", "use", "used", "experience", "experiences", "ability", "able", "work",
			"working", "team", "teams", "strong", "good", "new", "plus", "etc", "required", "require",
			"requirements", "responsibilities", "responsible", "including", "include", "includes", "preferred",
			"must", "should", "can", "may", "not", "but", "all", "any", "more", "other", "about", "who", "what",
			"when", "where", "how", "why", "their", "them", "they", "its", "it", "to", "of", "in", "on", "at", "as",
			"is", "be", "or", "by", "we", "job", "role", "position", "candidate", "candidates", "skills", "skill",
			"knowledge", "familiar", "familiarity", "proficiency", "proficient", "hands", "solid", "understanding",
			"degree", "computer", "science", "years", "year", "senior", "junior", "intern", "internship",
			"design", "develop", "developer", "developers", "development", "build", "building", "systems", "system", "application",
			"applications", "software", "engineer", "engineering", "backend", "frontend", "full", "stack"
	);

	static {
		for (String skill : CANONICAL_SKILLS) {
			ALIAS_TO_CANONICAL.put(skill.toLowerCase(Locale.ROOT), skill);
		}
		Map<String, String> aliases = new LinkedHashMap<>();
		aliases.put("springboot", "Spring Boot");
		aliases.put("spring boot", "Spring Boot");
		aliases.put("springframework", "Spring");
		aliases.put("postgres", "PostgreSQL");
		aliases.put("postgresql", "PostgreSQL");
		aliases.put("js", "JavaScript");
		aliases.put("ts", "TypeScript");
		aliases.put("nodejs", "Node.js");
		aliases.put("node.js", "Node.js");
		aliases.put("k8s", "Kubernetes");
		aliases.put("mvn", "Maven");
		aliases.put("restful", "REST");
		aliases.put("microservice", "Microservices");
		aliases.put("golang", "Go");
		aliases.put("junit5", "JUnit");
		aliases.put("github actions", "GitHub Actions");
		aliases.put("cicd", "CI/CD");
		aliases.put("ci/cd", "CI/CD");
		aliases.put("active mq", "ActiveMQ");
		aliases.put("oracle db", "Oracle");
		aliases.put("sql server", "SQL");
		aliases.put("ml", "Machine Learning");
		ALIAS_TO_CANONICAL.putAll(aliases);

		Map<String, String> chinese = Map.ofEntries(
				Map.entry("机器学习", "Machine Learning"),
				Map.entry("深度学习", "Deep Learning"),
				Map.entry("操作系统", "Operating Systems"),
				Map.entry("数据结构", "Data Structures"),
				Map.entry("计算机网络", "Computer Networks"),
				Map.entry("微服务", "Microservices"),
				Map.entry("大语言模型", "LLM"),
				Map.entry("大型语言模型", "LLM"),
				Map.entry("自然语言处理", "NLP"),
				Map.entry("人工智能", "AI"),
				Map.entry("算法", "Algorithms"),
				Map.entry("多线程", "Multithreading"),
				Map.entry("并发编程", "Concurrent Programming"),
				Map.entry("分布式系统", "Distributed Systems"),
				Map.entry("计算机视觉", "Computer Vision"),
				Map.entry("强化学习", "Reinforcement Learning"),
				Map.entry("数据挖掘", "Data Mining"),
				Map.entry("数据分析", "Data Analysis"),
				Map.entry("嵌入式系统", "Embedded Systems"),
				Map.entry("信号处理", "Signal Processing"),
				Map.entry("数字电路", "Digital Circuits"),
				Map.entry("模拟电路", "Analog Circuits"),
				Map.entry("电路设计", "Circuit Design"),
				Map.entry("安卓", "Android")
		);
		// Chinese phrases can directly adjoin Latin tags, e.g. Java微服务.
		SKILL_PATTERN = Pattern.compile("(?<![a-z0-9])(?=[a-z])(?:" + alternatives(ALIAS_TO_CANONICAL)
				+ ")(?![a-z0-9])|" + alternatives(chinese));
		ALIAS_TO_CANONICAL.putAll(chinese);
	}

	private SkillExtractor() {
	}

	public static List<String> extractSkills(String text) {
		if (text == null || text.isBlank()) {
			return List.of();
		}
		Matcher matcher = SKILL_PATTERN.matcher(normalizeWhitespace(text.toLowerCase(Locale.ROOT)));
		LinkedHashSet<String> result = new LinkedHashSet<>();
		while (matcher.find()) {
			result.add(ALIAS_TO_CANONICAL.get(matcher.group()));
		}
		return List.copyOf(result);
	}

	public static List<String> extractKeywords(String text) {
		if (text == null || text.isBlank()) {
			return List.of();
		}
		String normalized = normalizeWhitespace(text.toLowerCase(Locale.ROOT));
		String withoutSkills = SKILL_PATTERN.matcher(normalized).replaceAll(" ");
		Matcher matcher = KEYWORD.matcher(withoutSkills);
		LinkedHashSet<String> result = new LinkedHashSet<>();
		while (matcher.find()) {
			String token = matcher.group();
			if (!STOPWORDS.contains(token)) {
				result.add(token);
			}
		}
		return List.copyOf(result);
	}

	public static String normalizeSkill(String raw) {
		String trimmed = TextUtil.trimToNull(raw);
		if (trimmed == null) {
			return null;
		}
		String collapsed = normalizeWhitespace(trimmed);
		String canonical = ALIAS_TO_CANONICAL.get(collapsed.toLowerCase(Locale.ROOT));
		return canonical != null ? canonical : collapsed;
	}

	public static List<String> normalizeSkills(List<String> rawSkills) {
		if (rawSkills == null || rawSkills.isEmpty()) {
			return List.of();
		}
		LinkedHashMap<String, String> deduplicated = new LinkedHashMap<>();
		for (String rawSkill : rawSkills) {
			String normalized = normalizeSkill(rawSkill);
			if (normalized != null) {
				deduplicated.putIfAbsent(normalized.toLowerCase(Locale.ROOT), normalized);
			}
		}
		return List.copyOf(deduplicated.values());
	}

	public static LinkedHashSet<String> normalizedLowerSet(List<String> values) {
		LinkedHashSet<String> result = new LinkedHashSet<>();
		if (values == null) {
			return result;
		}
		for (String value : values) {
			String normalized = normalizeSkill(value);
			if (normalized != null) {
				result.add(normalized.toLowerCase(Locale.ROOT));
			}
		}
		return result;
	}

	private static String normalizeWhitespace(String value) {
		return WHITESPACE.matcher(value.trim()).replaceAll(" ");
	}

	private static String alternatives(Map<String, String> aliases) {
		return aliases.keySet().stream()
				.sorted(Comparator.comparingInt(String::length).reversed())
				.map(Pattern::quote)
				.collect(Collectors.joining("|"));
	}
}
