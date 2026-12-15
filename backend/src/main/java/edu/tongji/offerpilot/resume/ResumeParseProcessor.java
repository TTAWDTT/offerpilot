package edu.tongji.offerpilot.resume;

import edu.tongji.offerpilot.ai.AiGateway;
import edu.tongji.offerpilot.ai.AiOutcome;
import edu.tongji.offerpilot.ai.ResumeCardDraft;
import edu.tongji.offerpilot.ai.ResumeExtraction;
import edu.tongji.offerpilot.ai.SkillExtractor;
import edu.tongji.offerpilot.ai.TextUtil;
import edu.tongji.offerpilot.shared.entity.ExperienceCard;
import edu.tongji.offerpilot.shared.model.AiMode;
import edu.tongji.offerpilot.shared.model.ExperienceCategory;
import edu.tongji.offerpilot.shared.repository.ExperienceCardRepository;
import edu.tongji.offerpilot.shared.util.JsonCodec;
import java.util.List;
import java.util.Locale;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ResumeParseProcessor {

	private final AiGateway aiGateway;

	private final ExperienceCardRepository experienceCardRepository;

	private final JsonCodec jsonCodec;

	public ResumeParseProcessor(
			AiGateway aiGateway,
			ExperienceCardRepository experienceCardRepository,
			JsonCodec jsonCodec
	) {
		this.aiGateway = aiGateway;
		this.experienceCardRepository = experienceCardRepository;
		this.jsonCodec = jsonCodec;
	}

	@Transactional
	public ResumeProcessingResult process(String workspaceId, String rawText) {
		AiOutcome<ResumeExtraction> outcome = aiGateway.extractResume(rawText);
		int createdCount = 0;
		for (ResumeCardDraft draft : outcome.value().cards()) {
			ExperienceCard card = toEntity(workspaceId, draft);
			if (card != null) {
				experienceCardRepository.save(card);
				createdCount++;
			}
		}
		return new ResumeProcessingResult(outcome.mode(), createdCount);
	}

	private ExperienceCard toEntity(String workspaceId, ResumeCardDraft draft) {
		if (draft == null) {
			return null;
		}
		String title = TextUtil.truncateTrimmed(draft.title(), 120);
		String summary = TextUtil.truncateTrimmed(draft.summary(), 2000);
		if (title == null || summary == null) {
			return null;
		}
		ExperienceCard card = new ExperienceCard();
		card.setWorkspaceId(workspaceId);
		card.setCategory(parseCategory(draft.category()));
		card.setTitle(title);
		card.setOrganization(TextUtil.truncateTrimmed(draft.organization(), 120));
		card.setTimeframe(TextUtil.truncateTrimmed(draft.timeframe(), 60));
		card.setSummary(summary);
		card.setHighlightsJson(jsonCodec.toJson(TextUtil.truncateTrimmedList(draft.highlights(), 10, 300)));
		List<String> skills = SkillExtractor.normalizeSkills(draft.skills()).stream()
				.map(skill -> TextUtil.truncateTrimmed(skill, 40))
				.filter(skill -> skill != null)
				.limit(30)
				.toList();
		card.setSkillsJson(jsonCodec.toJson(skills));
		return card;
	}

	private ExperienceCategory parseCategory(String rawCategory) {
		if (rawCategory == null || rawCategory.isBlank()) {
			return ExperienceCategory.PROJECT;
		}
		try {
			return ExperienceCategory.valueOf(rawCategory.trim().toUpperCase(Locale.ROOT));
		} catch (IllegalArgumentException ex) {
			return ExperienceCategory.PROJECT;
		}
	}

	public record ResumeProcessingResult(AiMode aiMode, int createdCount) {
	}
}
