package edu.tongji.offerpilot.ai;

import edu.tongji.offerpilot.shared.entity.ApplicationRecord;
import edu.tongji.offerpilot.shared.entity.ExperienceCard;
import edu.tongji.offerpilot.shared.entity.StudentProfile;
import edu.tongji.offerpilot.shared.util.JsonCodec;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;

/**
 * Identity, dates, titles and skill tags always come from saved data.
 */
@Component
public class TailoredResumeBuilder {

	private final JsonCodec jsonCodec;

	public TailoredResumeBuilder(JsonCodec jsonCodec) {
		this.jsonCodec = jsonCodec;
	}

	public String build(ApplicationRecord application, StudentProfile profile, List<ExperienceCard> selectedCards) {
		return build(application, profile, selectedCards, Map.of());
	}

	String build(ApplicationRecord application, StudentProfile profile, List<ExperienceCard> selectedCards,
			Map<Long, List<String>> rewrites) {
		StringBuilder markdown = new StringBuilder();
		boolean tailored = !rewrites.isEmpty();
		if (profile != null) {
			appendProfileHeader(markdown, profile, tailored);
		} else {
			markdown.append(tailored ? "# 个人简历\n" : "# Tailored Resume\n");
		}
		markdown.append(tailored ? "\n## 求职意向\n" : "\n## Target\n")
				.append(application.getTargetTitle().trim())
				.append(tailored ? " · " : " at ")
				.append(application.getOrganization().trim())
				.append("\n");

		if (selectedCards.isEmpty()) {
			markdown.append("\n## Guidance\n")
					.append("No experience cards are available yet. Add experience cards or import a resume, ")
					.append("then re-run matching to build a tailored resume. The match report lists the missing ")
					.append("skills requested by this target description.\n");
			return markdown.toString();
		}

		markdown.append(tailored ? "\n## 相关经历\n" : "\n## Selected Experience\n");
		for (ExperienceCard card : selectedCards) {
			String title = card.getTitle().trim();
			markdown.append("\n### ").append(title).append("\n");
			List<String> meta = new ArrayList<>();
			String organization = TextUtil.trimToNull(card.getOrganization());
			String timeframe = TextUtil.trimToNull(card.getTimeframe());
			if (organization != null) {
				meta.add(organization);
			}
			if (timeframe != null) {
				meta.add(timeframe);
			}
			if (!meta.isEmpty()) {
				markdown.append("*").append(String.join(" | ", meta)).append("*\n");
			}
			if (tailored) {
				markdown.append("\n");
				for (String point : rewrites.get(card.getId())) {
					markdown.append("- ").append(point).append("\n");
				}
				continue;
			}
			appendOriginal(markdown, card, title);
		}
		return markdown.toString();
	}

	private void appendOriginal(StringBuilder markdown, ExperienceCard card, String title) {
		List<String> highlights = jsonCodec.readStringList(card.getHighlightsJson()).stream()
				.map(TextUtil::trimToNull)
				.filter(Objects::nonNull)
				.filter(line -> !line.equals(title))
				.distinct().toList();
		// Fallback imports retain the entire source paragraph in the summary.
		String summary = card.getSummary().lines()
				.filter(line -> !line.trim().equals(title))
				.filter(line -> {
					String text = line.trim().replaceFirst("^[-*•·]\\s*", "");
					return !text.equals(title) && !highlights.contains(text);
				})
				.collect(Collectors.joining("\n")).trim();
		if (!summary.isEmpty()) {
			markdown.append("\n").append(summary).append("\n");
		}
		if (!highlights.isEmpty()) {
			markdown.append("\n");
			for (String highlight : highlights) {
				markdown.append("- ").append(highlight).append("\n");
			}
		}
		List<String> skills = jsonCodec.readStringList(card.getSkillsJson());
		if (!skills.isEmpty()) {
			markdown.append("\n**Skills:** ")
					.append(String.join(", ", skills.stream().filter(skill -> skill != null && !skill.isBlank())
							.map(String::trim).toList()))
					.append("\n");
		}
	}

	private void appendProfileHeader(StringBuilder markdown, StudentProfile profile, boolean tailored) {
		if (profile.getFullName() != null && !profile.getFullName().isBlank()) {
			markdown.append("# ").append(profile.getFullName().trim()).append("\n");
		} else {
			markdown.append("# Tailored Resume\n");
		}
		List<String> details = new ArrayList<>();
		addIfText(details, profile.getUniversity());
		addIfText(details, profile.getMajor());
		if (profile.getGraduationYear() != null) {
			details.add(tailored ? profile.getGraduationYear() + " 届" : "Graduation year " + profile.getGraduationYear());
		}
		if (!details.isEmpty()) {
			markdown.append("\n").append(String.join(" | ", details)).append("\n");
		}
		List<String> links = jsonCodec.readStringList(profile.getLinksJson());
		if (!links.isEmpty()) {
			markdown.append("\n");
			for (String link : links) {
				if (link != null && !link.isBlank()) {
					markdown.append("- ").append(link.trim()).append("\n");
				}
			}
		}
		if (profile.getSelfIntroduction() != null && !profile.getSelfIntroduction().isBlank()) {
			markdown.append(tailored ? "\n## 个人简介\n" : "\n## Introduction\n")
					.append(profile.getSelfIntroduction().trim())
					.append("\n");
		}
	}

	private static void addIfText(List<String> values, String value) {
		if (value != null && !value.isBlank()) {
			values.add(value.trim());
		}
	}
}
