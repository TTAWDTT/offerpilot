package edu.tongji.offerpilot.jobpool;

import edu.tongji.offerpilot.application.CreateApplicationResponse;
import edu.tongji.offerpilot.shared.model.ApplicationType;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/radar")
class RadarController {
	private final RadarRecommendations recommendations;
	private final RadarRefresh refresh;
	private final RadarAdvisor advisor;

	RadarController(RadarRecommendations recommendations, RadarRefresh refresh, RadarAdvisor advisor) {
		this.recommendations = recommendations;
		this.refresh = refresh;
		this.advisor = advisor;
	}

	record Selection(@NotEmpty @Size(max = RadarRecommendations.PAGE_SIZE) List<@NotNull Long> ids) {}

	@PostMapping("/recommend")
	RadarAdvisor.Result recommend(@Valid @RequestBody Selection selection) {
		return advisor.recommend(selection.ids());
	}

	@GetMapping("/jobs")
	RadarRecommendations.Page jobs(
			@RequestParam(defaultValue = "false") boolean direct,
			@RequestParam(defaultValue = "") List<String> city,
			@RequestParam(defaultValue = "") String query,
			@RequestParam(required = false) ApplicationType applicationType,
			@RequestParam(required = false) String category,
			@RequestParam(required = false) String degree,
			@RequestParam(required = false) Integer graduateYear,
			@RequestParam(defaultValue = "recommended") String sort,
			@RequestParam(defaultValue = "") List<String> companies,
			@RequestParam(defaultValue = "false") boolean followedOnly,
			@RequestParam(defaultValue = "false") boolean includeStale,
			@RequestParam(defaultValue = "1") int page) {
		return recommendations.search(direct, new RadarRecommendations.Filters(city, query, applicationType,
				category, degree, graduateYear, sort, companies, followedOnly, includeStale, page));
	}

	@PostMapping("/sync")
	@ResponseStatus(HttpStatus.ACCEPTED)
	Map<String, Boolean> sync(@RequestParam(defaultValue = "false") boolean direct) {
		refresh.feed(direct).request();
		return Map.of("accepted", true);
	}

	@GetMapping("/calendar")
	List<RadarCatalog.CalendarEntry> calendar() {
		return recommendations.calendar();
	}

	@PostMapping("/jobs/{id}/track")
	@ResponseStatus(HttpStatus.CREATED)
	CreateApplicationResponse track(@PathVariable long id) {
		return recommendations.track(id);
	}
}
