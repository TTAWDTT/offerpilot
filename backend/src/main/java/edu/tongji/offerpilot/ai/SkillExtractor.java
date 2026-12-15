package edu.tongji.offerpilot.ai;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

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
			"Netty", "Dubbo", "JWT", "OAuth", "WebSocket", "GitHub Actions"
	);

	private static final Map<String, String> ALIAS_TO_CANONICAL = new LinkedHashMap<>();

	private static final List<SkillPattern> SKILL_PATTERNS;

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

		List<SkillPattern> patterns = new ArrayList<>();
		for (Map.Entry<String, String> entry : ALIAS_TO_CANONICAL.entrySet()) {
			patterns.add(new SkillPattern(entry.getKey(), entry.getValue(), compilePattern(entry.getKey())));
		}
		patterns.sort(Comparator.comparingInt((SkillPattern pattern) -> pattern.alias().length()).reversed());
		SKILL_PATTERNS = List.copyOf(patterns);
	}

	private SkillExtractor() {
	}

	public static List<String> extractSkills(String text) {
		if (text == null || text.isBlank()) {
			return List.of();
		}
		String normalized = normalizeWhitespace(text.toLowerCase(Locale.ROOT));
		boolean[] occupied = new boolean[normalized.length()];
		List<SkillMatch> matches = new ArrayList<>();
		for (SkillPattern skillPattern : SKILL_PATTERNS) {
			Matcher matcher = skillPattern.pattern().matcher(normalized);
			while (matcher.find()) {
				int start = matcher.start();
				int end = matcher.end();
				if (!isFree(occupied, start, end)) {
					continue;
				}
				for (int i = start; i < end; i++) {
					occupied[i] = true;
				}
				matches.add(new SkillMatch(start, skillPattern.canonical()));
			}
		}
		matches.sort(Comparator.comparingInt(SkillMatch::position));
		LinkedHashSet<String> result = new LinkedHashSet<>();
		for (SkillMatch match : matches) {
			result.add(match.canonical());
		}
		return List.copyOf(result);
	}

	public static List<String> extractKeywords(String text) {
		if (text == null || text.isBlank()) {
			return List.of();
		}
		String normalized = normalizeWhitespace(text.toLowerCase(Locale.ROOT));
		String withoutSkills = removeSkillAliases(normalized);
		Matcher matcher = Pattern.compile("[a-z][a-z0-9]{1,}").matcher(withoutSkills);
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
		return value.trim().replaceAll("\\s+", " ");
	}

	private static String removeSkillAliases(String normalizedText) {
		boolean[] occupied = new boolean[normalizedText.length()];
		for (SkillPattern skillPattern : SKILL_PATTERNS) {
			Matcher matcher = skillPattern.pattern().matcher(normalizedText);
			while (matcher.find()) {
				int start = matcher.start();
				int end = matcher.end();
				if (isFree(occupied, start, end)) {
					for (int i = start; i < end; i++) {
						occupied[i] = true;
					}
				}
			}
		}
		StringBuilder builder = new StringBuilder(normalizedText.length());
		for (int i = 0; i < normalizedText.length(); i++) {
			builder.append(occupied[i] ? ' ' : normalizedText.charAt(i));
		}
		return builder.toString();
	}

	private static boolean isFree(boolean[] occupied, int start, int end) {
		for (int i = start; i < end; i++) {
			if (occupied[i]) {
				return false;
			}
		}
		return true;
	}

	private static Pattern compilePattern(String alias) {
		String[] parts = alias.split(" ");
		StringBuilder body = new StringBuilder();
		for (int i = 0; i < parts.length; i++) {
			if (i > 0) {
				body.append("\\s+");
			}
			body.append(Pattern.quote(parts[i]));
		}
		return Pattern.compile("(?<![a-z0-9])" + body + "(?![a-z0-9])");
	}

	private record SkillPattern(String alias, String canonical, Pattern pattern) {
	}

	private record SkillMatch(int position, String canonical) {
	}
}
