package edu.tongji.offerpilot.application;

import edu.tongji.offerpilot.shared.model.ApplicationStage;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/applications")
@Tag(name = "Applications", description = "Member A - Application pipeline, Kanban stage updates, and interview notes")
public class ApplicationController {

	private final ApplicationService applicationService;
	private final InterviewNoteService interviewNoteService;

	public ApplicationController(ApplicationService applicationService, InterviewNoteService interviewNoteService) {
		this.applicationService = applicationService;
		this.interviewNoteService = interviewNoteService;
	}

	@GetMapping
	@Operation(summary = "List applications ordered by updatedAt DESC, id DESC")
	public List<ApplicationSummaryResponse> list(@RequestParam(required = false) ApplicationStage stage) {
		return applicationService.list(stage);
	}

	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	@Operation(summary = "Create an application and enqueue async JD matching")
	public CreateApplicationResponse create(@RequestBody CreateApplicationRequest request) {
		return applicationService.create(request);
	}

	@GetMapping("/{id}")
	@Operation(summary = "Get application detail with stage history, latest match report, prep packs, and notes")
	public ApplicationDetailResponse get(@PathVariable Long id) {
		return applicationService.get(id);
	}

	@DeleteMapping("/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	@Operation(summary = "Delete an application and its child records")
	public void delete(@PathVariable Long id) {
		applicationService.delete(id);
	}

	@PatchMapping("/{id}/stage")
	@Operation(summary = "Update pipeline stage with optimistic locking and auto-triggered interview prep")
	public UpdateStageResponse updateStage(@PathVariable Long id, @RequestBody UpdateStageRequest request) {
		return applicationService.updateStage(id, request);
	}

	@GetMapping("/{id}/notes")
	@Operation(summary = "List interview retrospectives for an application")
	public List<InterviewNoteResponse> listNotes(@PathVariable Long id) {
		return interviewNoteService.list(id);
	}

	@PostMapping("/{id}/notes")
	@ResponseStatus(HttpStatus.CREATED)
	@Operation(summary = "Record an interview retrospective and weak topics")
	public InterviewNoteResponse createNote(@PathVariable Long id, @RequestBody CreateInterviewNoteRequest request) {
		return interviewNoteService.create(id, request);
	}
}
