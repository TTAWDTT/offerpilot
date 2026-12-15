package edu.tongji.offerpilot.jobpool;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import edu.tongji.offerpilot.ai.SkillExtractor;
import edu.tongji.offerpilot.ai.TextUtil;
import edu.tongji.offerpilot.shared.model.ApplicationType;
import edu.tongji.offerpilot.shared.model.JobPoolSource;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.HttpTimeoutException;
import java.time.Duration;
import java.util.List;
import java.util.Locale;

final class LiveFeedSupport {

	private static final Duration CONNECT_TIMEOUT = Duration.ofSeconds(3);

	private static final Duration REQUEST_TIMEOUT = Duration.ofSeconds(5);

	private static final List<String[]> CITIES = List.of(
			new String[] {"shanghai", "\u4e0a\u6d77", "Shanghai"},
			new String[] {"beijing", "\u5317\u4eac", "Beijing"},
			new String[] {"shenzhen", "\u6df1\u5733", "Shenzhen"},
			new String[] {"hangzhou", "\u676d\u5dde", "Hangzhou"},
			new String[] {"guangzhou", "\u5e7f\u5dde", "Guangzhou"},
			new String[] {"chengdu", "\u6210\u90fd", "Chengdu"},
			new String[] {"wuhan", "\u6b66\u6c49", "Wuhan"},
			new String[] {"nanjing", "\u5357\u4eac", "Nanjing"},
			new String[] {"suzhou", "\u82cf\u5dde", "Suzhou"},
			new String[] {"xian", "\u897f\u5b89", "Xi'an"},
			new String[] {"xiamen", "\u53a6\u95e8", "Xiamen"},
			new String[] {"tianjin", "\u5929\u6d25", "Tianjin"},
			new String[] {"chongqing", "\u91cd\u5e86", "Chongqing"},
			new String[] {"remote", "\u8fdc\u7a0b", "Remote"}
	);

	private LiveFeedSupport() {
	}

	static JsonNode fetchJson(String endpoint, ObjectMapper objectMapper) {
		HttpClient client = HttpClient.newBuilder()
				.connectTimeout(CONNECT_TIMEOUT)
				.followRedirects(HttpClient.Redirect.NORMAL)
				.build();
		HttpRequest request = HttpRequest.newBuilder(URI.create(endpoint))
				.timeout(REQUEST_TIMEOUT)
				.header("Accept", "application/json")
				.header("User-Agent", "OfferPilot/1.0")
				.GET()
				.build();
		try {
			HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());
			if (response.statusCode() < 200 || response.statusCode() >= 300) {
				throw new IllegalStateException("Job feed returned HTTP " + response.statusCode());
			}
			return objectMapper.readTree(response.body());
		} catch (HttpTimeoutException ex) {
			throw new IllegalStateException("Job feed request timed out", ex);
		} catch (InterruptedException ex) {
			Thread.currentThread().interrupt();
			throw new IllegalStateException("Job feed request was interrupted", ex);
		} catch (IOException ex) {
			throw new IllegalStateException("Job feed request failed", ex);
		}
	}

	static JobFeedItem toItem(
			JobPoolSource source,
			String externalId,
			String title,
			String organization,
			String text,
			String sourceUrl
	) {
		if (externalId == null || externalId.isBlank() || title == null || title.isBlank()) {
			return null;
		}
		String cleanTitle = TextUtil.truncateTrimmed(title, 160);
		if (cleanTitle == null || JobTitleFilter.isExcluded(cleanTitle)) {
			return null;
		}
		String cleanOrganization = TextUtil.truncateTrimmed(organization, 120);
		if (cleanOrganization == null) {
			cleanOrganization = "Community";
		}
		String body = text == null ? "" : text.trim();
		String description = TextUtil.truncateTrimmed(body.isBlank() ? cleanTitle : body, 20_000);
		String combined = cleanTitle + " " + body;
		List<String> skills = TextUtil.truncateTrimmedList(
				SkillExtractor.normalizeSkills(SkillExtractor.extractSkills(combined)), 30, 40);
		return new JobFeedItem(
				source,
				TextUtil.truncate(externalId.trim(), 120),
				cleanTitle,
				cleanOrganization,
				inferCity(combined),
				null,
				inferType(combined),
				description,
				skills,
				TextUtil.truncateTrimmed(sourceUrl, 500));
	}

	static String inferCity(String text) {
		String lower = text == null ? "" : text.toLowerCase(Locale.ROOT);
		for (String[] city : CITIES) {
			if (lower.contains(city[0]) || (!city[1].isEmpty() && text.contains(city[1]))) {
				return city[2];
			}
		}
		return "China";
	}

	static String canonicalCity(String value) {
		String trimmed = TextUtil.trimToNull(value);
		if (trimmed == null) {
			return null;
		}
		String lower = trimmed.toLowerCase(Locale.ROOT);
		for (String[] city : CITIES) {
			if (lower.equals(city[0])
					|| trimmed.equals(city[1])
					|| lower.equals(city[2].toLowerCase(Locale.ROOT))) {
				return city[2].toLowerCase(Locale.ROOT);
			}
		}
		return lower;
	}

	static ApplicationType inferType(String text) {
		String lower = text == null ? "" : text.toLowerCase(Locale.ROOT);
		if (lower.contains("intern") || lower.contains("\u5b9e\u4e60")) {
			return ApplicationType.INTERNSHIP;
		}
		return ApplicationType.JOB;
	}
}
