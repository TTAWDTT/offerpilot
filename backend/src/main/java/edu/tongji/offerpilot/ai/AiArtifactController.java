package edu.tongji.offerpilot.ai;

import com.fasterxml.jackson.core.type.TypeReference;
import edu.tongji.offerpilot.jms.AsyncJobAcceptedResponse;
import edu.tongji.offerpilot.shared.entity.ApplicationRecord;
import edu.tongji.offerpilot.shared.entity.AsyncJob;
import edu.tongji.offerpilot.shared.entity.InterviewPrepPack;
import edu.tongji.offerpilot.shared.entity.MatchReport;
import edu.tongji.offerpilot.shared.error.BadRequestException;
import edu.tongji.offerpilot.shared.error.ResourceNotFoundException;
import edu.tongji.offerpilot.shared.jms.AsyncJobDispatcher;
import edu.tongji.offerpilot.shared.repository.ApplicationRepository;
import edu.tongji.offerpilot.shared.repository.InterviewPrepPackRepository;
import edu.tongji.offerpilot.shared.repository.MatchReportRepository;
import edu.tongji.offerpilot.shared.util.JsonCodec;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/applications")
public class AiArtifactController {

	private static final TypeReference<List<InterviewQuestion>> QUESTION_LIST_TYPE = new TypeReference<>() {};

	private final ApplicationRepository applicationRepository;

	private final MatchReportRepository matchReportRepository;

	private final InterviewPrepPackRepository interviewPrepPackRepository;

	private final AsyncJobDispatcher asyncJobDispatcher;

	private final JsonCodec jsonCodec;

	public AiArtifactController(
			ApplicationRepository applicationRepository,
			MatchReportRepository matchReportRepository,
			InterviewPrepPackRepository interviewPrepPackRepository,
			AsyncJobDispatcher asyncJobDispatcher,
			JsonCodec jsonCodec
	) {
		this.applicationRepository = applicationRepository;
		this.matchReportRepository = matchReportRepository;
		this.interviewPrepPackRepository = interviewPrepPackRepository;
		this.asyncJobDispatcher = asyncJobDispatcher;
		this.jsonCodec = jsonCodec;
	}

	@GetMapping("/{id}/match")
	public MatchReportResponse getLatestMatch(@PathVariable("id") Long applicationId) {
		findApplication(applicationId);
		MatchReport report = matchReportRepository
				.findFirstByApplicationIdOrderByGeneratedAtDescIdDesc(applicationId)
				.orElseThrow(() -> new ResourceNotFoundException("Match report not found for application: " + applicationId));
		return toResponse(report);
	}

	@PostMapping("/{id}/match")
	public ResponseEntity<AsyncJobAcceptedResponse> rerunMatch(
			@PathVariable("id") Long applicationId,
			@RequestBody(required = false) MatchRerunRequest request
	) {
		int topN = request == null || request.topN() == null ? 3 : request.topN();
		if (topN < 1 || topN > 10) {
			throw new BadRequestException("topN must be between 1 and 10");
		}
		ApplicationRecord application = findApplication(applicationId);
		AsyncJob job = asyncJobDispatcher.enqueueJdMatch(application.getWorkspaceId(), applicationId, topN);
		return ResponseEntity.status(HttpStatus.ACCEPTED)
				.body(new AsyncJobAcceptedResponse(job.getId(), job.getJobType(), job.getStatus()));
	}

	@GetMapping("/{id}/interview-prep")
	public List<InterviewPrepPackResponse> listInterviewPrep(@PathVariable("id") Long applicationId) {
		findApplication(applicationId);
		return interviewPrepPackRepository.findByApplicationIdOrderByGeneratedAtDescIdDesc(applicationId).stream()
				.map(this::toResponse)
				.toList();
	}

	private ApplicationRecord findApplication(Long applicationId) {
		return applicationRepository.findById(applicationId)
				.orElseThrow(() -> new ResourceNotFoundException("Application not found: " + applicationId));
	}

	private MatchReportResponse toResponse(MatchReport report) {
		return new MatchReportResponse(
				report.getId(),
				report.getApplicationId(),
				report.getMatchScore(),
				jsonCodec.readStringList(report.getMatchedSkillsJson()),
				jsonCodec.readStringList(report.getMissingSkillsJson()),
				jsonCodec.readLongList(report.getSelectedCardIdsJson()),
				report.getTailoredResumeMarkdown(),
				report.getAiMode(),
				report.getGeneratedAt());
	}

	private InterviewPrepPackResponse toResponse(InterviewPrepPack pack) {
		return new InterviewPrepPackResponse(
				pack.getId(),
				pack.getApplicationId(),
				pack.getTriggerStage(),
				jsonCodec.fromJson(pack.getQuestionsJson(), QUESTION_LIST_TYPE),
				pack.getAiMode(),
				pack.getGeneratedAt());
	}
}
