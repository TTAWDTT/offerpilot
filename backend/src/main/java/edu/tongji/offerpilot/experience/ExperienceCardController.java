package edu.tongji.offerpilot.experience;

import edu.tongji.offerpilot.shared.model.ExperienceCategory;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/experiences")
@Tag(name = "Experiences", description = "Member A - Experience asset library CRUD")
public class ExperienceCardController {

	private final ExperienceCardService service;

	public ExperienceCardController(ExperienceCardService service) {
		this.service = service;
	}

	@GetMapping
	@Operation(summary = "List experience cards ordered by updatedAt DESC, id DESC")
	public List<ExperienceCardResponse> list(
			@RequestParam(required = false) ExperienceCategory category,
			@RequestParam(required = false) String skill
	) {
		return service.list(category, skill);
	}

	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	@Operation(summary = "Create an experience card")
	public ExperienceCardResponse create(@RequestBody ExperienceCardRequest request) {
		return service.create(request);
	}

	@GetMapping("/{id}")
	@Operation(summary = "Get one experience card")
	public ExperienceCardResponse get(@PathVariable Long id) {
		return service.get(id);
	}

	@PutMapping("/{id}")
	@Operation(summary = "Update an experience card")
	public ExperienceCardResponse update(@PathVariable Long id, @RequestBody ExperienceCardRequest request) {
		return service.update(id, request);
	}

	@DeleteMapping("/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	@Operation(summary = "Delete an experience card")
	public void delete(@PathVariable Long id) {
		service.delete(id);
	}
}
