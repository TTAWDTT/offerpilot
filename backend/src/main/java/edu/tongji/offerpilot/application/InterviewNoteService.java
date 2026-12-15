package edu.tongji.offerpilot.application;

import edu.tongji.offerpilot.shared.entity.InterviewNote;
import edu.tongji.offerpilot.shared.error.BadRequestException;
import edu.tongji.offerpilot.shared.repository.InterviewNoteRepository;
import edu.tongji.offerpilot.shared.util.JsonCodec;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class InterviewNoteService {

	private final ApplicationService applicationService;
	private final InterviewNoteRepository noteRepository;
	private final ApplicationMapper mapper;
	private final JsonCodec jsonCodec;

	public InterviewNoteService(
			ApplicationService applicationService,
			InterviewNoteRepository noteRepository,
			ApplicationMapper mapper,
			JsonCodec jsonCodec
	) {
		this.applicationService = applicationService;
		this.noteRepository = noteRepository;
		this.mapper = mapper;
		this.jsonCodec = jsonCodec;
	}

	@Transactional(readOnly = true)
	public List<InterviewNoteResponse> list(Long applicationId) {
		applicationService.findOrThrow(applicationId);
		return noteRepository.findByApplicationIdOrderByCreatedAtDescIdDesc(applicationId).stream()
				.map(mapper::toNote)
				.toList();
	}

	@Transactional
	public InterviewNoteResponse create(Long applicationId, CreateInterviewNoteRequest request) {
		applicationService.findOrThrow(applicationId);
		ValidatedNote validated = validate(request);

		InterviewNote note = new InterviewNote();
		note.setApplicationId(applicationId);
		note.setRoundName(validated.roundName());
		note.setNotes(validated.notes());
		note.setWeakTopicsJson(jsonCodec.toJson(validated.weakTopics()));
		note.setSelfRating(validated.selfRating());
		return mapper.toNote(noteRepository.saveAndFlush(note));
	}

	private ValidatedNote validate(CreateInterviewNoteRequest request) {
		if (request == null) {
			throw new BadRequestException("Request body is required", List.of("body: must not be null"));
		}
		List<String> details = new ArrayList<>();

		String roundName = trimToNull(request.roundName());
		if (roundName == null) {
			details.add("roundName: must not be blank");
		} else if (codePoints(roundName) > 80) {
			details.add("roundName: must be at most 80 code points");
		}

		String notes = trimToNull(request.notes());
		if (notes == null) {
			details.add("notes: must not be blank");
		} else if (codePoints(notes) > 5000) {
			details.add("notes: must be at most 5000 code points");
		}

		List<String> weakTopics = validateWeakTopics(request.weakTopics(), details);

		Integer selfRating = request.selfRating();
		if (selfRating != null && (selfRating < 1 || selfRating > 5)) {
			details.add("selfRating: must be between 1 and 5");
		}

		if (!details.isEmpty()) {
			throw new BadRequestException("Interview note validation failed", details);
		}
		return new ValidatedNote(roundName, notes, weakTopics, selfRating);
	}

	private List<String> validateWeakTopics(List<String> input, List<String> details) {
		if (input == null) {
			return List.of();
		}
		if (input.size() > 15) {
			details.add("weakTopics: must contain at most 15 items");
		}
		Map<String, String> deduplicated = new LinkedHashMap<>();
		for (int i = 0; i < input.size(); i++) {
			String item = trimToNull(input.get(i));
			if (item == null) {
				details.add("weakTopics[" + i + "]: must not be blank");
				continue;
			}
			String collapsed = item.replaceAll("\\s+", " ");
			if (codePoints(collapsed) > 60) {
				details.add("weakTopics[" + i + "]: must be at most 60 code points");
				continue;
			}
			deduplicated.putIfAbsent(collapsed.toLowerCase(Locale.ROOT), collapsed);
		}
		return List.copyOf(deduplicated.values());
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

	private record ValidatedNote(
			String roundName,
			String notes,
			List<String> weakTopics,
			Integer selfRating
	) {
	}
}
