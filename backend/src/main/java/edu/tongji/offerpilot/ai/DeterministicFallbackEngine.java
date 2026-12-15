package edu.tongji.offerpilot.ai;

import edu.tongji.offerpilot.shared.entity.ApplicationRecord;
import edu.tongji.offerpilot.shared.entity.ExperienceCard;
import edu.tongji.offerpilot.shared.model.ExperienceCategory;
import edu.tongji.offerpilot.shared.util.JsonCodec;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import org.springframework.stereotype.Component;

@Component
public class DeterministicFallbackEngine {

	private final JsonCodec jsonCodec;

	public DeterministicFallbackEngine(JsonCodec jsonCodec) {
		this.jsonCodec = jsonCodec;
	}

	public ResumeExtraction extractResume(String rawText) {
		String text = rawText == null ? "" : rawText.trim();
		List<ResumeCardDraft> cards = new ArrayList<>();
		String[] paragraphs = text.split("\\r?\\n\\s*\\r?\\n+");
		for (String paragraph : paragraphs) {
			String trimmed = paragraph.trim();
			if (trimmed.isEmpty()) {
				continue;
			}
			String[] lines = trimmed.split("\\r?\\n");
			String firstLine = lines.length == 0 ? trimmed : lines[0].trim();
			String title = TextUtil.truncateTrimmed(firstLine, 120);
			if (title == null) {
				title = "Imported resume entry";
			}
			List<String> highlights = new ArrayList<>();
			for (int i = 1; i < lines.length; i++) {
				String line = lines[i].trim();
				if (line.startsWith("-") || line.startsWith("*") || line.startsWith("\u2022") || line.startsWith("\u00b7")) {
					String bullet = TextUtil.truncateTrimmed(line.substring(1), 300);
					if (bullet != null && highlights.size() < 10) {
						highlights.add(bullet);
					}
				}
			}
			List<String> skills = TextUtil.truncateTrimmedList(
					SkillExtractor.normalizeSkills(SkillExtractor.extractSkills(trimmed)), 30, 40);
			String summary = TextUtil.truncateTrimmed(trimmed, 2000);
			if (summary == null) {
				continue;
			}
			cards.add(new ResumeCardDraft(
					inferCategory(trimmed).name(),
					title,
					null,
					null,
					summary,
					highlights,
					skills));
		}
		if (cards.isEmpty()) {
			String summary = TextUtil.truncateTrimmed(text, 2000);
			if (summary == null) {
				summary = "Resume text was provided without structured paragraphs.";
			}
			String title = TextUtil.truncateTrimmed(text, 120);
			cards.add(new ResumeCardDraft(
					ExperienceCategory.PROJECT.name(),
					title == null ? "Imported resume entry" : title,
					null,
					null,
					summary,
					List.of(),
					TextUtil.truncateTrimmedList(
							SkillExtractor.normalizeSkills(SkillExtractor.extractSkills(text)), 30, 40)));
		}
		return new ResumeExtraction(List.copyOf(cards));
	}

	public RequirementExtraction extractRequirements(String description) {
		List<String> skills = SkillExtractor.normalizeSkills(SkillExtractor.extractSkills(description));
		List<String> keywords = SkillExtractor.extractKeywords(description);
		return new RequirementExtraction(skills, keywords);
	}

	public List<InterviewQuestion> buildInterviewQuestions(ApplicationRecord application, List<ExperienceCard> cards) {
		String targetTitle = safeText(application.getTargetTitle(), "the target role");
		String organization = safeText(application.getOrganization(), "the organization");
		List<String> requiredSkills = SkillExtractor.normalizeSkills(SkillExtractor.extractSkills(application.getDescription()));
		LinkedHashSet<String> librarySkills = new LinkedHashSet<>();
		for (ExperienceCard card : cards) {
			librarySkills.addAll(SkillExtractor.normalizeSkills(jsonCodec.readStringList(card.getSkillsJson())));
		}
		List<String> matchedSkills = requiredSkills.stream()
				.filter(skill -> librarySkills.stream().anyMatch(library -> library.equalsIgnoreCase(skill)))
				.toList();
		List<String> missingSkills = requiredSkills.stream()
				.filter(skill -> librarySkills.stream().noneMatch(library -> library.equalsIgnoreCase(skill)))
				.toList();
		List<String> keywords = SkillExtractor.extractKeywords(application.getDescription());
		String firstCardTitle = cards.isEmpty() ? "your strongest project" : cards.get(0).getTitle();
		String secondCardTitle = cards.size() > 1 ? cards.get(1).getTitle() : firstCardTitle;
		String matchedSkill = matchedSkills.isEmpty() ? "your core technical stack" : matchedSkills.get(0);
		String missingSkill = missingSkills.isEmpty()
				? (requiredSkills.isEmpty() ? "the main technology in the description" : requiredSkills.get(0))
				: missingSkills.get(0);
		String keyword = keywords.isEmpty() ? "the role requirements" : keywords.get(0);

		List<InterviewQuestion> questions = new ArrayList<>();
		questions.add(new InterviewQuestion(
				"Walk me through " + firstCardTitle + " and explain the key technical decisions you made.",
				firstCardTitle,
				"Grounds the answer in an experience card selected for this application.",
				"Summarize the goal, your contribution, the trade-offs, and a measurable result from the card."));
		questions.add(new InterviewQuestion(
				"How would you apply " + matchedSkill + " in the " + targetTitle + " role at " + organization + "?",
				matchedSkill,
				"The target description and your experience library both reference this capability.",
				"Connect one concrete example from your cards to a realistic task in the target description."));
		questions.add(new InterviewQuestion(
				"The description mentions " + missingSkill + ". How would you close that gap before the interview and on the job?",
				missingSkill,
				"This topic appears in the target description but is not represented in your current cards.",
				"State a focused learning plan, a small practice project, and how you would verify your understanding."));
		questions.add(new InterviewQuestion(
				"Describe a reliable design for a system that supports " + keyword + " for " + organization + ".",
				keyword,
				"Uses a keyword from the target description to test practical system design.",
				"Clarify requirements, outline components and data flow, then discuss failure handling and tests."));
		questions.add(new InterviewQuestion(
				"Which result from " + secondCardTitle + " would you highlight for " + targetTitle + ", and why?",
				secondCardTitle,
				"Asks you to connect stored evidence to the target role without inventing new facts.",
				"Pick one fact from the card, explain its relevance, and quantify the impact only if the card records it."));
		questions.add(new InterviewQuestion(
				"How would you explain the main trade-off behind " + firstCardTitle + " to a non-technical stakeholder?",
				"Communication",
				"Checks that you can justify decisions from your selected experience cards.",
				"Frame the trade-off in terms of cost, risk, and user impact, then give the decision and its reason."));
		return List.copyOf(questions);
	}

	private ExperienceCategory inferCategory(String text) {
		String lower = text.toLowerCase(Locale.ROOT);
		if (lower.contains("intern") || lower.contains("\u5b9e\u4e60")) {
			return ExperienceCategory.INTERNSHIP;
		}
		if (lower.contains("course") || lower.contains("\u8bfe\u7a0b")) {
			return ExperienceCategory.COURSE;
		}
		if (lower.contains("research") || lower.contains("\u7814\u7a76")) {
			return ExperienceCategory.RESEARCH;
		}
		if (lower.contains("award") || lower.contains("scholarship") || lower.contains("\u5956")) {
			return ExperienceCategory.AWARD;
		}
		return ExperienceCategory.PROJECT;
	}

	private static String safeText(String value, String fallback) {
		return value == null || value.isBlank() ? fallback : value.trim();
	}
}
