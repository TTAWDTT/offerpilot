package edu.tongji.offerpilot.jobpool;

import edu.tongji.offerpilot.shared.entity.ApplicationRecord;
import edu.tongji.offerpilot.shared.entity.AsyncJob;
import edu.tongji.offerpilot.shared.entity.JobPoolItem;
import edu.tongji.offerpilot.shared.entity.StageHistory;
import edu.tongji.offerpilot.shared.error.BadRequestException;
import edu.tongji.offerpilot.shared.error.ResourceNotFoundException;
import edu.tongji.offerpilot.shared.jms.AsyncJobDispatcher;
import edu.tongji.offerpilot.shared.model.ApplicationStage;
import edu.tongji.offerpilot.shared.repository.ApplicationRepository;
import edu.tongji.offerpilot.shared.repository.JobPoolItemRepository;
import edu.tongji.offerpilot.shared.repository.StageHistoryRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class JobPoolTrackService {

	private final JobPoolItemRepository jobPoolItemRepository;

	private final ApplicationRepository applicationRepository;

	private final StageHistoryRepository stageHistoryRepository;

	private final AsyncJobDispatcher asyncJobDispatcher;

	public JobPoolTrackService(
			JobPoolItemRepository jobPoolItemRepository,
			ApplicationRepository applicationRepository,
			StageHistoryRepository stageHistoryRepository,
			AsyncJobDispatcher asyncJobDispatcher
	) {
		this.jobPoolItemRepository = jobPoolItemRepository;
		this.applicationRepository = applicationRepository;
		this.stageHistoryRepository = stageHistoryRepository;
		this.asyncJobDispatcher = asyncJobDispatcher;
	}

	@Transactional
	public JobPoolTrackResponse track(String workspaceId, Long itemId, ApplicationStage requestedStage, Integer requestedTopN) {
		ApplicationStage initialStage = requestedStage == null ? ApplicationStage.SAVED : requestedStage;
		int topN = requestedTopN == null ? 3 : requestedTopN;
		if (topN < 1 || topN > 10) {
			throw new BadRequestException("topN must be between 1 and 10");
		}
		JobPoolItem item = jobPoolItemRepository.findById(itemId)
				.orElseThrow(() -> new ResourceNotFoundException("Job pool item not found: " + itemId));
		if (!workspaceId.equals(item.getWorkspaceId())) {
			throw new ResourceNotFoundException("Job pool item not found: " + itemId);
		}
		ApplicationRecord application = new ApplicationRecord();
		application.setWorkspaceId(workspaceId);
		application.setApplicationType(item.getApplicationType());
		JobPoolApplicationFields fields = JobPoolApplicationFields.from(item);
		application.setTargetTitle(fields.title());
		application.setOrganization(fields.organization());
		application.setDescription(fields.description());
		application.setStage(initialStage);
		application.setTopN(topN);
		ApplicationRecord saved = applicationRepository.saveAndFlush(application);

		StageHistory history = new StageHistory();
		history.setApplicationId(saved.getId());
		history.setFromStage(null);
		history.setToStage(initialStage);
		stageHistoryRepository.save(history);

		AsyncJob job = asyncJobDispatcher.enqueueJdMatch(workspaceId, saved.getId(), topN);
		JobPoolTrackResponse.ApplicationSummary summary = new JobPoolTrackResponse.ApplicationSummary(
				saved.getId(),
				saved.getApplicationType(),
				saved.getTargetTitle(),
				saved.getOrganization(),
				saved.getStage(),
				saved.getTopN(),
				saved.getVersion() == null ? 0L : saved.getVersion(),
				null,
				null,
				0L,
				0L,
				saved.getCreatedAt(),
				saved.getUpdatedAt());
		return new JobPoolTrackResponse(summary, job.getId());
	}
}
