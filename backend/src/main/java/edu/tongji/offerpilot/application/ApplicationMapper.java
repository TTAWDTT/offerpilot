package edu.tongji.offerpilot.application;

import com.fasterxml.jackson.core.type.TypeReference;
import edu.tongji.offerpilot.shared.entity.ApplicationRecord;
import edu.tongji.offerpilot.shared.entity.InterviewNote;
import edu.tongji.offerpilot.shared.entity.InterviewPrepPack;
import edu.tongji.offerpilot.shared.entity.MatchReport;
import edu.tongji.offerpilot.shared.entity.StageHistory;
import edu.tongji.offerpilot.shared.repository.InterviewNoteRepository;
import edu.tongji.offerpilot.shared.repository.InterviewPrepPackRepository;
import edu.tongji.offerpilot.shared.repository.MatchReportRepository;
import edu.tongji.offerpilot.shared.repository.StageHistoryRepository;
import edu.tongji.offerpilot.shared.util.JsonCodec;
import java.util.List;
import java.util.Optional;
import org.springframework.stereotype.Component;

@Component
public class ApplicationMapper {

	private static final TypeReference<List<InterviewQuestionItem>> QUESTION_LIST_TYPE = new TypeReference<>() {};

	private final MatchReportRepository matchReportRepository;
	private final InterviewPrepPackRepository prepPackRepository;
	private final InterviewNoteRepository noteRepository;
	private final StageHistoryRepository stageHistoryRepository;
	private final JsonCodec jsonCodec;

	public ApplicationMapper(
			MatchReportRepository matchReportRepository,
			InterviewPrepPackRepository prepPackRepository,
			InterviewNoteRepository noteRepository,
			StageHistoryRepository stageHistoryRepository,
			JsonCodec jsonCodec
	) {
		this.matchReportRepository = matchReportRepository;
		this.prepPackRepository = prepPackRepository;
		this.noteRepository = noteRepository;
		this.stageHistoryRepository = stageHistoryRepository;
		this.jsonCodec = jsonCodec;
	}

	public ApplicationSummaryResponse toSummary(ApplicationRecord app) {
		Optional<MatchReport> latestMatch = matchReportRepository
				.findFirstByApplicationIdOrderByGeneratedAtDescIdDesc(app.getId());
		return new ApplicationSummaryResponse(
				app.getId(),
				app.getApplicationType(),
				app.getTargetTitle(),
				app.getOrganization(),
				app.getStage(),
				app.getTopN(),
				app.getVersion(),
				latestMatch.map(MatchReport::getMatchScore).orElse(null),
				latestMatch.map(MatchReport::getAiMode).orElse(null),
				(int) prepPackRepository.countByApplicationId(app.getId()),
				(int) noteRepository.countByApplicationId(app.getId()),
				app.getCreatedAt(),
				app.getUpdatedAt()
		);
	}

	public ApplicationDetailResponse toDetail(ApplicationRecord app) {
		MatchReportResponse latestMatchReport = matchReportRepository
				.findFirstByApplicationIdOrderByGeneratedAtDescIdDesc(app.getId())
				.map(this::toMatchReport)
				.orElse(null);
		List<StageHistoryEntry> history = stageHistoryRepository
				.findByApplicationIdOrderByChangedAtAscIdAsc(app.getId()).stream()
				.map(this::toHistoryEntry)
				.toList();
		List<InterviewPrepPackResponse> prepPacks = prepPackRepository
				.findByApplicationIdOrderByGeneratedAtDescIdDesc(app.getId()).stream()
				.map(this::toPrepPack)
				.toList();
		List<InterviewNoteResponse> notes = noteRepository
				.findByApplicationIdOrderByCreatedAtDescIdDesc(app.getId()).stream()
				.map(this::toNote)
				.toList();

		return new ApplicationDetailResponse(
				app.getId(),
				app.getApplicationType(),
				app.getTargetTitle(),
				app.getOrganization(),
				app.getDescription(),
				app.getStage(),
				app.getTopN(),
				app.getVersion(),
				latestMatchReport,
				history,
				prepPacks,
				notes,
				app.getCreatedAt(),
				app.getUpdatedAt()
		);
	}

	public MatchReportResponse toMatchReport(MatchReport report) {
		return new MatchReportResponse(
				report.getId(),
				report.getApplicationId(),
				report.getMatchScore(),
				jsonCodec.readStringList(report.getMatchedSkillsJson()),
				jsonCodec.readStringList(report.getMissingSkillsJson()),
				jsonCodec.readLongList(report.getSelectedCardIdsJson()),
				report.getTailoredResumeMarkdown(),
				report.getAiMode(),
				report.getGeneratedAt()
		);
	}

	public InterviewPrepPackResponse toPrepPack(InterviewPrepPack pack) {
		List<InterviewQuestionItem> questions;
		try {
			questions = jsonCodec.fromJson(pack.getQuestionsJson(), QUESTION_LIST_TYPE);
		} catch (IllegalArgumentException ex) {
			questions = List.of();
		}
		return new InterviewPrepPackResponse(
				pack.getId(),
				pack.getApplicationId(),
				pack.getTriggerStage(),
				questions,
				pack.getAiMode(),
				pack.getGeneratedAt()
		);
	}

	public InterviewNoteResponse toNote(InterviewNote note) {
		return new InterviewNoteResponse(
				note.getId(),
				note.getApplicationId(),
				note.getRoundName(),
				note.getNotes(),
				jsonCodec.readStringList(note.getWeakTopicsJson()),
				note.getSelfRating(),
				note.getCreatedAt()
		);
	}

	private StageHistoryEntry toHistoryEntry(StageHistory entry) {
		return new StageHistoryEntry(
				entry.getId(),
				entry.getFromStage(),
				entry.getToStage(),
				entry.getChangedAt()
		);
	}
}
