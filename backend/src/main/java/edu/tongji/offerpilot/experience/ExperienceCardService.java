package edu.tongji.offerpilot.experience;

import edu.tongji.offerpilot.shared.entity.ExperienceCard;
import edu.tongji.offerpilot.shared.error.BadRequestException;
import edu.tongji.offerpilot.shared.error.ResourceNotFoundException;
import edu.tongji.offerpilot.shared.model.ExperienceCategory;
import edu.tongji.offerpilot.shared.repository.ExperienceCardRepository;
import edu.tongji.offerpilot.shared.util.JsonCodec;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ExperienceCardService {

	public static final String DEFAULT_WORKSPACE = "default";

	private final ExperienceCardRepository repository;
	private final JsonCodec jsonCodec;

	public ExperienceCardService(ExperienceCardRepository repository, JsonCodec jsonCodec) {
		this.repository = repository;
		this.jsonCodec = jsonCodec;
	}

	@Transactional(readOnly = true)
	public List<ExperienceCardResponse> list(ExperienceCategory category, String skill) {
		List<ExperienceCard> cards = category == null
				? repository.findByWorkspaceIdOrderByUpdatedAtDescIdDesc(DEFAULT_WORKSPACE)
				: repository.findByWorkspaceIdAndCategoryOrderByUpdatedAtDescIdDesc(DEFAULT_WORKSPACE, category);

		if (skill == null || skill.isBlank()) {
			return cards.stream().map(this::toResponse).toList();
		}

		String skillKey = normalizeSkillKey(skill);
		return cards.stream()
				.filter(card -> jsonCodec.readStringList(card.getSkillsJson()).stream()
						.map(ExperienceCardService::normalizeSkillKey)
						.anyMatch(skillKey::equals))
				.map(this::toResponse)
				.toList();
	}

	@Transactional(readOnly = true)
	public ExperienceCardResponse get(Long id) {
		return toResponse(findOrThrow(id));
	}

	@Transactional
	public ExperienceCardResponse create(ExperienceCardRequest request) {
		ValidatedCard validated = validate(request);
		ExperienceCard card = new ExperienceCard();
		card.setWorkspaceId(DEFAULT_WORKSPACE);
		apply(card, validated);
		return toResponse(repository.saveAndFlush(card));
	}

	@Transactional
	public ExperienceCardResponse update(Long id, ExperienceCardRequest request) {
		ExperienceCard card = findOrThrow(id);
		ValidatedCard validated = validate(request);
		apply(card, validated);
		return toResponse(repository.saveAndFlush(card));
	}

	@Transactional
	public void delete(Long id) {
		ExperienceCard card = findOrThrow(id);
		repository.delete(card);
	}

	private ExperienceCard findOrThrow(Long id) {
		return repository.findById(id)
				.filter(card -> DEFAULT_WORKSPACE.equals(card.getWorkspaceId()))
				.orElseThrow(() -> new ResourceNotFoundException("Experience card " + id + " was not found"));
	}

	private void apply(ExperienceCard card, ValidatedCard validated) {
		card.setCategory(validated.category());
		card.setTitle(validated.title());
		card.setOrganization(validated.organization());
		card.setTimeframe(validated.timeframe());
		card.setSummary(validated.summary());
		card.setHighlightsJson(jsonCodec.toJson(validated.highlights()));
		card.setSkillsJson(jsonCodec.toJson(validated.skills()));
	}

	private ValidatedCard validate(ExperienceCardRequest request) {
		if (request == null) {
			throw new BadRequestException("Request body is required", List.of("body: must not be null"));
		}
		List<String> details = new ArrayList<>();
		if (request.category() == null) {
			details.add("category: must be one of PROJECT, INTERNSHIP, COURSE, RESEARCH, AWARD");
		}

		String title = trimToNull(request.title());
		if (title == null) {
			details.add("title: must not be blank");
		} else if (codePoints(title) > 120) {
			details.add("title: must be at most 120 code points");
		}

		String organization = trimToNull(request.organization());
		if (organization != null && codePoints(organization) > 120) {
			details.add("organization: must be at most 120 code points");
		}

		String timeframe = trimToNull(request.timeframe());
		if (timeframe != null && codePoints(timeframe) > 60) {
			details.add("timeframe: must be at most 60 code points");
		}

		String summary = trimToNull(request.summary());
		if (summary == null) {
			details.add("summary: must not be blank");
		} else if (codePoints(summary) > 2000) {
			details.add("summary: must be at most 2000 code points");
		}

		List<String> highlights = validateHighlights(request.highlights(), details);
		List<String> skills = validateSkills(request.skills(), details);

		if (!details.isEmpty()) {
			throw new BadRequestException("Experience card validation failed", details);
		}
		return new ValidatedCard(request.category(), title, organization, timeframe, summary, highlights, skills);
	}

	private List<String> validateHighlights(List<String> input, List<String> details) {
		if (input == null) {
			return List.of();
		}
		if (input.size() > 10) {
			details.add("highlights: must contain at most 10 items");
		}
		List<String> normalized = new ArrayList<>();
		for (int i = 0; i < input.size(); i++) {
			String item = trimToNull(input.get(i));
			if (item == null) {
				details.add("highlights[" + i + "]: must not be blank");
				continue;
			}
			if (codePoints(item) > 300) {
				details.add("highlights[" + i + "]: must be at most 300 code points");
			}
			normalized.add(item);
		}
		return normalized;
	}

	private List<String> validateSkills(List<String> input, List<String> details) {
		if (input == null) {
			return List.of();
		}
		if (input.size() > 30) {
			details.add("skills: must contain at most 30 items");
		}
		Map<String, String> deduplicated = new LinkedHashMap<>();
		for (int i = 0; i < input.size(); i++) {
			String item = trimToNull(input.get(i));
			if (item == null) {
				details.add("skills[" + i + "]: must not be blank");
				continue;
			}
			String collapsed = item.replaceAll("\\s+", " ");
			if (codePoints(collapsed) > 40) {
				details.add("skills[" + i + "]: must be at most 40 code points");
				continue;
			}
			deduplicated.putIfAbsent(normalizeSkillKey(collapsed), collapsed);
		}
		return List.copyOf(deduplicated.values());
	}

	private ExperienceCardResponse toResponse(ExperienceCard card) {
		return new ExperienceCardResponse(
				card.getId(),
				card.getCategory(),
				card.getTitle(),
				card.getOrganization(),
				card.getTimeframe(),
				card.getSummary(),
				jsonCodec.readStringList(card.getHighlightsJson()),
				jsonCodec.readStringList(card.getSkillsJson()),
				card.getCreatedAt(),
				card.getUpdatedAt()
		);
	}

	public static String normalizeSkillKey(String skill) {
		return skill.trim().replaceAll("\\s+", " ").toLowerCase(Locale.ROOT);
	}

	private static String trimToNull(String value) {
		if (value == null) {
			return null;
		}
		String trimmed = value.strip();
		return trimmed.isEmpty() ? null : trimmed;
	}

	private static int codePoints(String value) {
		return value.codePointCount(0, value.length());
	}

	private record ValidatedCard(
			ExperienceCategory category,
			String title,
			String organization,
			String timeframe,
			String summary,
			List<String> highlights,
			List<String> skills
	) {
	}
}
