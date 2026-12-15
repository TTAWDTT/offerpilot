package edu.tongji.offerpilot.ai;

import edu.tongji.offerpilot.shared.entity.ApplicationRecord;
import edu.tongji.offerpilot.shared.entity.ExperienceCard;
import edu.tongji.offerpilot.shared.entity.InterviewPrepPack;
import edu.tongji.offerpilot.shared.entity.MatchReport;
import edu.tongji.offerpilot.shared.error.BadRequestException;
import edu.tongji.offerpilot.shared.error.ResourceNotFoundException;
import edu.tongji.offerpilot.shared.model.ApplicationStage;
import edu.tongji.offerpilot.shared.repository.ApplicationRepository;
import edu.tongji.offerpilot.shared.repository.ExperienceCardRepository;
import edu.tongji.offerpilot.shared.repository.InterviewPrepPackRepository;
import edu.tongji.offerpilot.shared.repository.MatchReportRepository;
import edu.tongji.offerpilot.shared.util.JsonCodec;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class InterviewPrepService {

	private final ApplicationRepository applicationRepository;

	private final ExperienceCardRepository experienceCardRepository;

	private final MatchReportRepository matchReportRepository;

	private final InterviewPrepPackRepository interviewPrepPackRepository;

	private final AiGateway aiGateway;

	private final JsonCodec jsonCodec;

	public InterviewPrepService(
			ApplicationRepository applicationRepository,
			ExperienceCardRepository experienceCardRepository,
			MatchReportRepository matchReportRepository,
			InterviewPrepPackRepository interviewPrepPackRepository,
			AiGateway aiGateway,
			JsonCodec jsonCodec
	) {
		this.applicationRepository = applicationRepository;
		this.experienceCardRepository = experienceCardRepository;
		this.matchReportRepository = matchReportRepository;
		this.interviewPrepPackRepository = interviewPrepPackRepository;
		this.aiGateway = aiGateway;
		this.jsonCodec = jsonCodec;
	}

	@Transactional
	public InterviewPrepPack generate(Long applicationId, ApplicationStage triggerStage) {
		if (triggerStage == null) {
			throw new BadRequestException("triggerStage is required");
		}
		ApplicationRecord application = applicationRepository.findById(applicationId)
				.orElseThrow(() -> new ResourceNotFoundException("Application not found: " + applicationId));
		List<ExperienceCard> cards = experienceCardRepository
				.findByWorkspaceIdOrderByUpdatedAtDescIdDesc(application.getWorkspaceId());
		List<ExperienceCard> selected = selectCards(application, cards);
		AiOutcome<List<InterviewQuestion>> outcome = aiGateway.generateInterviewQuestions(application, selected);
		InterviewPrepPack pack = new InterviewPrepPack();
		pack.setApplicationId(application.getId());
		pack.setTriggerStage(triggerStage);
		pack.setQuestionsJson(jsonCodec.toJson(outcome.value()));
		pack.setAiMode(outcome.mode());
		return interviewPrepPackRepository.save(pack);
	}

	private List<ExperienceCard> selectCards(ApplicationRecord application, List<ExperienceCard> cards) {
		Map<Long, ExperienceCard> byId = new LinkedHashMap<>();
		for (ExperienceCard card : cards) {
			byId.put(card.getId(), card);
		}
		MatchReport latest = matchReportRepository
				.findFirstByApplicationIdOrderByGeneratedAtDescIdDesc(application.getId())
				.orElse(null);
		if (latest != null) {
			List<ExperienceCard> selected = new ArrayList<>();
			for (Long cardId : jsonCodec.readLongList(latest.getSelectedCardIdsJson())) {
				ExperienceCard card = byId.get(cardId);
				if (card != null) {
					selected.add(card);
				}
			}
			return selected;
		}
		List<ExperienceCard> sorted = new ArrayList<>(cards);
		sorted.sort(Comparator
				.comparing(ExperienceCard::getUpdatedAt, Comparator.nullsLast(Comparator.reverseOrder()))
				.thenComparing(ExperienceCard::getId, Comparator.nullsLast(Comparator.reverseOrder())));
		int limit = Math.min(Math.max(1, application.getTopN()), sorted.size());
		return List.copyOf(sorted.subList(0, limit));
	}
}
