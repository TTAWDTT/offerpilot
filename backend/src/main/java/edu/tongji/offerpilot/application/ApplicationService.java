package edu.tongji.offerpilot.application;

import edu.tongji.offerpilot.applicationlist.ApplicationListReader;
import edu.tongji.offerpilot.shared.entity.ApplicationRecord;
import edu.tongji.offerpilot.shared.entity.AsyncJob;
import edu.tongji.offerpilot.shared.entity.StageHistory;
import edu.tongji.offerpilot.shared.error.BadRequestException;
import edu.tongji.offerpilot.shared.error.ResourceNotFoundException;
import edu.tongji.offerpilot.shared.error.VersionConflictException;
import edu.tongji.offerpilot.shared.jms.AsyncJobDispatcher;
import edu.tongji.offerpilot.shared.model.ApplicationStage;
import edu.tongji.offerpilot.shared.repository.ApplicationRepository;
import edu.tongji.offerpilot.shared.repository.StageHistoryRepository;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ApplicationService {

	public static final String DEFAULT_WORKSPACE = "default";
	private static final int DEFAULT_TOP_N = 3;

	private final ApplicationRepository applicationRepository;
	private final StageHistoryRepository stageHistoryRepository;
	private final AsyncJobDispatcher asyncJobDispatcher;
	private final ApplicationMapper mapper;
	private final ApplicationListReader applicationListReader;

	public ApplicationService(
			ApplicationRepository applicationRepository,
			StageHistoryRepository stageHistoryRepository,
			AsyncJobDispatcher asyncJobDispatcher,
			ApplicationMapper mapper,
			ApplicationListReader applicationListReader
	) {
		this.applicationRepository = applicationRepository;
		this.stageHistoryRepository = stageHistoryRepository;
		this.asyncJobDispatcher = asyncJobDispatcher;
		this.mapper = mapper;
		this.applicationListReader = applicationListReader;
	}

	@Transactional(readOnly = true)
	public List<ApplicationSummaryResponse> list(ApplicationStage stage) {
		List<ApplicationRecord> applications = stage == null
				? applicationRepository.findByWorkspaceIdOrderByUpdatedAtDescIdDesc(DEFAULT_WORKSPACE)
				: applicationRepository.findByWorkspaceIdAndStageOrderByUpdatedAtDescIdDesc(DEFAULT_WORKSPACE, stage);
		return applicationListReader.summarize(applications);
	}

	@Transactional
	public CreateApplicationResponse create(CreateApplicationRequest request) {
		ValidatedApplication validated = validate(request);
		ApplicationRecord application = new ApplicationRecord();
		application.setWorkspaceId(DEFAULT_WORKSPACE);
		application.setApplicationType(validated.applicationType());
		application.setTargetTitle(validated.targetTitle());
		application.setOrganization(validated.organization());
		application.setDescription(validated.description());
		application.setStage(validated.initialStage());
		application.setTopN(validated.topN());
		application.setVersion(0L);
		ApplicationRecord saved = applicationRepository.saveAndFlush(application);

		StageHistory initialHistory = new StageHistory();
		initialHistory.setApplicationId(saved.getId());
		initialHistory.setFromStage(null);
		initialHistory.setToStage(saved.getStage());
		stageHistoryRepository.save(initialHistory);

		AsyncJob matchJob = asyncJobDispatcher.enqueueJdMatch(DEFAULT_WORKSPACE, saved.getId(), saved.getTopN());
		return new CreateApplicationResponse(mapper.toSummary(saved), matchJob.getId());
	}

	@Transactional(readOnly = true)
	public ApplicationDetailResponse get(Long id) {
		return mapper.toDetail(findOrThrow(id));
	}

	@Transactional
	public void delete(Long id) {
		ApplicationRecord application = findOrThrow(id);
		applicationRepository.delete(application);
		applicationRepository.flush();
	}

	@Transactional
	public UpdateStageResponse updateStage(Long id, UpdateStageRequest request) {
		if (request == null) {
			throw new BadRequestException("Request body is required", List.of("body: must not be null"));
		}
		List<String> details = new ArrayList<>();
		if (request.stage() == null) {
			details.add("stage: must not be null");
		}
		if (request.version() == null) {
			details.add("version: must not be null");
		}
		if (!details.isEmpty()) {
			throw new BadRequestException("Stage update validation failed", details);
		}

		ApplicationRecord application = findOrThrow(id);
		// FR-04: re-submitting the current stage is idempotent even when the client
		// still carries an older version, because no state would be overwritten.
		if (application.getStage() == request.stage()) {
			return new UpdateStageResponse(mapper.toSummary(application), true, null);
		}
		if (!request.version().equals(application.getVersion())) {
			throw new VersionConflictException(
					"Application version " + request.version() + " does not match current version " + application.getVersion());
		}

		ApplicationStage previousStage = application.getStage();
		StageHistory history = new StageHistory();
		history.setApplicationId(application.getId());
		history.setFromStage(previousStage);
		history.setToStage(request.stage());
		history.setChangedAt(OffsetDateTime.now(ZoneOffset.UTC));
		stageHistoryRepository.save(history);

		application.setStage(request.stage());
		ApplicationRecord saved = applicationRepository.saveAndFlush(application);

		String prepJobId = null;
		if (saved.getStage().triggersInterviewPrep()) {
			AsyncJob prepJob = asyncJobDispatcher.enqueueInterviewPrep(
					saved.getWorkspaceId(), saved.getId(), saved.getStage());
			prepJobId = prepJob.getId();
		}
		return new UpdateStageResponse(mapper.toSummary(saved), false, prepJobId);
	}

	ApplicationRecord findOrThrow(Long id) {
		return applicationRepository.findById(id)
				.filter(application -> DEFAULT_WORKSPACE.equals(application.getWorkspaceId()))
				.orElseThrow(() -> new ResourceNotFoundException("Application " + id + " was not found"));
	}

	private ValidatedApplication validate(CreateApplicationRequest request) {
		if (request == null) {
			throw new BadRequestException("Request body is required", List.of("body: must not be null"));
		}
		List<String> details = new ArrayList<>();
		if (request.applicationType() == null) {
			details.add("applicationType: must be one of JOB, INTERNSHIP, GRAD_SCHOOL");
		}

		String targetTitle = trimToNull(request.targetTitle());
		if (targetTitle == null) {
			details.add("targetTitle: must not be blank");
		} else if (codePoints(targetTitle) > 120) {
			details.add("targetTitle: must be at most 120 code points");
		}

		String organization = trimToNull(request.organization());
		if (organization == null) {
			details.add("organization: must not be blank");
		} else if (codePoints(organization) > 120) {
			details.add("organization: must be at most 120 code points");
		}

		String description = trimToNull(request.description());
		if (description == null) {
			details.add("description: must not be blank");
		} else {
			int length = codePoints(description);
			if (length < 20 || length > 20000) {
				details.add("description: must be between 20 and 20000 code points");
			}
		}

		int topN = request.topN() == null ? DEFAULT_TOP_N : request.topN();
		if (topN < 1 || topN > 10) {
			details.add("topN: must be between 1 and 10");
		}

		ApplicationStage initialStage = request.initialStage() == null ? ApplicationStage.SAVED : request.initialStage();

		if (!details.isEmpty()) {
			throw new BadRequestException("Application validation failed", details);
		}
		return new ValidatedApplication(request.applicationType(), targetTitle, organization, description, initialStage, topN);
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

	private record ValidatedApplication(
			edu.tongji.offerpilot.shared.model.ApplicationType applicationType,
			String targetTitle,
			String organization,
			String description,
			ApplicationStage initialStage,
			int topN
	) {
	}
}
