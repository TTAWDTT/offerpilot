package edu.tongji.offerpilot.jobpool;

import edu.tongji.offerpilot.jms.AsyncJobAcceptedResponse;
import edu.tongji.offerpilot.shared.entity.AsyncJob;
import edu.tongji.offerpilot.shared.error.BadRequestException;
import edu.tongji.offerpilot.shared.jms.AsyncJobDispatcher;
import edu.tongji.offerpilot.shared.model.JobPoolSource;
import java.util.List;
import java.util.Locale;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/job-pool")
public class JobPoolController {

	private static final String WORKSPACE_ID = "default";

	private final AsyncJobDispatcher asyncJobDispatcher;

	private final JobPoolRecommendationService recommendationService;

	private final JobPoolTrackService trackService;

	public JobPoolController(
			AsyncJobDispatcher asyncJobDispatcher,
			JobPoolRecommendationService recommendationService,
			JobPoolTrackService trackService
	) {
		this.asyncJobDispatcher = asyncJobDispatcher;
		this.recommendationService = recommendationService;
		this.trackService = trackService;
	}

	@PostMapping("/sync")
	public ResponseEntity<AsyncJobAcceptedResponse> sync(@RequestBody(required = false) JobFeedSyncRequest request) {
		boolean includeLiveFeeds = request == null || request.includeLiveFeeds() == null || request.includeLiveFeeds();
		AsyncJob job = asyncJobDispatcher.enqueueJobFeedSync(WORKSPACE_ID, includeLiveFeeds);
		return ResponseEntity.status(HttpStatus.ACCEPTED)
				.body(new AsyncJobAcceptedResponse(job.getId(), job.getJobType(), job.getStatus()));
	}

	@GetMapping("/recommendations")
	public List<JobPoolRecommendationResponse> recommendations(
			@RequestParam(value = "city", required = false) String city,
			@RequestParam(value = "source", required = false) String source,
			@RequestParam(value = "query", required = false) String query
	) {
		JobPoolSource sourceFilter = parseSource(source);
		return recommendationService.recommendations(WORKSPACE_ID, city, sourceFilter, query);
	}

	@PostMapping("/{id}/track")
	public ResponseEntity<JobPoolTrackResponse> track(
			@PathVariable("id") Long itemId,
			@RequestBody(required = false) JobPoolTrackRequest request
	) {
		JobPoolTrackResponse response = trackService.track(
				WORKSPACE_ID,
				itemId,
				request == null ? null : request.initialStage(),
				request == null ? null : request.topN());
		return ResponseEntity.status(HttpStatus.CREATED).body(response);
	}

	private JobPoolSource parseSource(String source) {
		if (source == null || source.isBlank()) {
			return null;
		}
		try {
			return JobPoolSource.valueOf(source.trim().toUpperCase(Locale.ROOT));
		} catch (IllegalArgumentException ex) {
			throw new BadRequestException("source must be one of V2EX_LIVE, RUBYCHINA_LIVE, CURATED_CHINA_CAMPUS");
		}
	}
}
