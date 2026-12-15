package edu.tongji.offerpilot.ai;

import edu.tongji.offerpilot.shared.entity.ApplicationRecord;
import edu.tongji.offerpilot.shared.entity.ExperienceCard;
import edu.tongji.offerpilot.shared.entity.MatchReport;
import edu.tongji.offerpilot.shared.entity.StudentProfile;
import edu.tongji.offerpilot.shared.error.BadRequestException;
import edu.tongji.offerpilot.shared.error.ResourceNotFoundException;
import edu.tongji.offerpilot.shared.repository.ApplicationRepository;
import edu.tongji.offerpilot.shared.repository.ExperienceCardRepository;
import edu.tongji.offerpilot.shared.repository.MatchReportRepository;
import edu.tongji.offerpilot.shared.repository.StudentProfileRepository;
import edu.tongji.offerpilot.shared.util.JsonCodec;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class MatchService {

	private final ApplicationRepository applicationRepository;

	private final ExperienceCardRepository experienceCardRepository;

	private final StudentProfileRepository studentProfileRepository;

	private final MatchReportRepository matchReportRepository;

	private final AiGateway aiGateway;

	private final TailoredResumeBuilder tailoredResumeBuilder;

	private final JsonCodec jsonCodec;

	public MatchService(
			ApplicationRepository applicationRepository,
			ExperienceCardRepository experienceCardRepository,
			StudentProfileRepository studentProfileRepository,
			MatchReportRepository matchReportRepository,
			AiGateway aiGateway,
			TailoredResumeBuilder tailoredResumeBuilder,
			JsonCodec jsonCodec
	) {
		this.applicationRepository = applicationRepository;
		this.experienceCardRepository = experienceCardRepository;
		this.studentProfileRepository = studentProfileRepository;
		this.matchReportRepository = matchReportRepository;
		this.aiGateway = aiGateway;
		this.tailoredResumeBuilder = tailoredResumeBuilder;
		this.jsonCodec = jsonCodec;
	}

	@Transactional
	public MatchReport generateForApplication(Long applicationId, int topN) {
		if (topN < 1 || topN > 10) {
			throw new BadRequestException("topN must be between 1 and 10");
		}
		ApplicationRecord application = applicationRepository.findById(applicationId)
				.orElseThrow(() -> new ResourceNotFoundException("Application not found: " + applicationId));
		List<ExperienceCard> cards = experienceCardRepository
				.findByWorkspaceIdOrderByUpdatedAtDescIdDesc(application.getWorkspaceId());
		StudentProfile profile = studentProfileRepository.findById(application.getWorkspaceId()).orElse(null);

		AiOutcome<RequirementExtraction> extraction = aiGateway.extractRequirements(application.getDescription());
		RequirementExtraction requirements = extraction.value();
		List<String> requiredSkills = SkillExtractor.normalizeSkills(requirements.skills());
		LinkedHashSet<String> requiredTerms = new LinkedHashSet<>();
		Map<String, String> requiredSkillDisplay = new LinkedHashMap<>();
		for (String skill : requiredSkills) {
			requiredSkillDisplay.putIfAbsent(lower(skill), skill);
			requiredTerms.add(lower(skill));
		}
		for (String keyword : requirements.keywords()) {
			String normalized = TextUtil.trimToNull(keyword);
			if (normalized != null) {
				requiredTerms.add(lower(normalized));
			}
		}

		Set<String> librarySkillTerms = new LinkedHashSet<>();
		Set<String> libraryTerms = new LinkedHashSet<>();
		Map<Long, Set<String>> cardTerms = new LinkedHashMap<>();
		for (ExperienceCard card : cards) {
			Set<String> terms = termsForCard(card);
			cardTerms.put(card.getId(), terms);
			libraryTerms.addAll(terms);
			for (String skill : SkillExtractor.normalizeSkills(jsonCodec.readStringList(card.getSkillsJson()))) {
				librarySkillTerms.add(lower(skill));
			}
		}

		List<String> matchedSkills = new ArrayList<>();
		List<String> missingSkills = new ArrayList<>();
		for (Map.Entry<String, String> entry : requiredSkillDisplay.entrySet()) {
			if (cards.isEmpty()) {
				missingSkills.add(entry.getValue());
			} else if (librarySkillTerms.contains(entry.getKey())) {
				matchedSkills.add(entry.getValue());
			} else {
				missingSkills.add(entry.getValue());
			}
		}

		long covered = requiredTerms.stream().filter(libraryTerms::contains).count();
		int score = 0;
		if (!cards.isEmpty() && !requiredTerms.isEmpty()) {
			score = (int) Math.min(100L, Math.max(0L, Math.round(100.0 * covered / requiredTerms.size())));
		}

		List<ExperienceCard> rankedCards = new ArrayList<>(cards);
		rankedCards.sort(Comparator
				.comparingInt((ExperienceCard card) -> overlapCount(cardTerms.get(card.getId()), requiredTerms)).reversed()
				.thenComparing(ExperienceCard::getUpdatedAt, Comparator.nullsLast(Comparator.reverseOrder()))
				.thenComparing(ExperienceCard::getId, Comparator.nullsLast(Comparator.reverseOrder())));
		var resume = new ResumeTailoring(aiGateway, jsonCodec).select(application, rankedCards, topN, extraction.mode());
		List<Long> selectedIds = resume.cards().stream().map(ExperienceCard::getId).toList();

		MatchReport report = new MatchReport();
		report.setApplicationId(application.getId());
		report.setMatchScore(score);
		report.setMatchedSkillsJson(jsonCodec.toJson(matchedSkills));
		report.setMissingSkillsJson(jsonCodec.toJson(missingSkills));
		report.setSelectedCardIdsJson(jsonCodec.toJson(selectedIds));
		report.setTailoredResumeMarkdown(tailoredResumeBuilder.build(application, profile, resume.cards(), resume.rewrites()));
		report.setAiMode(resume.mode());
		return matchReportRepository.save(report);
	}

	private Set<String> termsForCard(ExperienceCard card) {
		LinkedHashSet<String> terms = new LinkedHashSet<>();
		for (String skill : SkillExtractor.normalizeSkills(jsonCodec.readStringList(card.getSkillsJson()))) {
			terms.add(lower(skill));
		}
		String text = String.join(" ",
				nullToEmpty(card.getTitle()),
				nullToEmpty(card.getOrganization()),
				nullToEmpty(card.getSummary()),
				String.join(" ", jsonCodec.readStringList(card.getHighlightsJson())));
		for (String keyword : SkillExtractor.extractKeywords(text)) {
			terms.add(lower(keyword));
		}
		return terms;
	}

	private static int overlapCount(Set<String> cardTerms, Set<String> requiredTerms) {
		if (cardTerms == null || requiredTerms.isEmpty()) {
			return 0;
		}
		int count = 0;
		for (String term : requiredTerms) {
			if (cardTerms.contains(term)) {
				count++;
			}
		}
		return count;
	}

	private static String lower(String value) {
		return value.toLowerCase(Locale.ROOT);
	}

	private static String nullToEmpty(String value) {
		return value == null ? "" : value;
	}
}
