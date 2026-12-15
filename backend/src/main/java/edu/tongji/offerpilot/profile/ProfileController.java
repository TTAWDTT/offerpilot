package edu.tongji.offerpilot.profile;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/profile")
@Tag(name = "Profile", description = "Member A - Student profile and self-introduction")
public class ProfileController {

	private final ProfileService profileService;

	public ProfileController(ProfileService profileService) {
		this.profileService = profileService;
	}

	@GetMapping
	@Operation(summary = "Get student profile and self-introduction (returns default empty shell if unset)")
	public StudentProfileResponse get() {
		return profileService.get();
	}

	@PutMapping
	@Operation(summary = "Save or update student profile and self-introduction")
	public StudentProfileResponse update(@RequestBody StudentProfileRequest request) {
		return profileService.save(request);
	}
}
