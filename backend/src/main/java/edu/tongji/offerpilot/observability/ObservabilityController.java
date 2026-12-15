package edu.tongji.offerpilot.observability;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/observability")
public class ObservabilityController {

	private final ObservabilityService observabilityService;

	public ObservabilityController(ObservabilityService observabilityService) {
		this.observabilityService = observabilityService;
	}

	@GetMapping("/summary")
	public ObservabilitySummaryResponse summary() {
		return observabilityService.summary();
	}
}
