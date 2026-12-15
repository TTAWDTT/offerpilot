package edu.tongji.offerpilot.jms;

import edu.tongji.offerpilot.shared.entity.AsyncJob;
import edu.tongji.offerpilot.shared.error.BadRequestException;
import edu.tongji.offerpilot.shared.error.ResourceNotFoundException;
import edu.tongji.offerpilot.shared.repository.AsyncJobRepository;
import java.util.List;
import org.springframework.data.domain.PageRequest;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/jobs")
public class JobController {

	private static final String WORKSPACE_ID = "default";

	private final AsyncJobRepository asyncJobRepository;

	public JobController(AsyncJobRepository asyncJobRepository) {
		this.asyncJobRepository = asyncJobRepository;
	}

	@GetMapping
	public List<AsyncJobResponse> list(@RequestParam(value = "limit", required = false) String limitParam) {
		int limit = 20;
		if (limitParam != null && !limitParam.isBlank()) {
			try {
				limit = Integer.parseInt(limitParam.trim());
			} catch (NumberFormatException ex) {
				throw new BadRequestException("limit must be an integer between 1 and 100");
			}
		}
		if (limit < 1 || limit > 100) {
			throw new BadRequestException("limit must be between 1 and 100");
		}
		return asyncJobRepository
				.findByWorkspaceIdOrderByCreatedAtDesc(WORKSPACE_ID, PageRequest.of(0, limit))
				.stream()
				.map(AsyncJobResponse::from)
				.toList();
	}

	@GetMapping("/{jobId}")
	public AsyncJobResponse get(@PathVariable("jobId") String jobId) {
		AsyncJob job = asyncJobRepository.findById(jobId)
				.orElseThrow(() -> new ResourceNotFoundException("Async job not found: " + jobId));
		return AsyncJobResponse.from(job);
	}
}
