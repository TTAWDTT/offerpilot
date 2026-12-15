package edu.tongji.offerpilot.analytics;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/analytics")
@Tag(name = "Analytics", description = "Member A - Conversion funnel and weak-topic analytics")
public class AnalyticsController {

	private final AnalyticsService analyticsService;

	public AnalyticsController(AnalyticsService analyticsService) {
		this.analyticsService = analyticsService;
	}

	@GetMapping("/funnel")
	@Operation(summary = "Get pipeline stage reach counts, conversion rates, current distribution, and top weak topics")
	public AnalyticsFunnelResponse funnel() {
		return analyticsService.funnel();
	}
}
