package edu.tongji.offerpilot.ai;

import com.fasterxml.jackson.annotation.JsonUnwrapped;
import edu.tongji.offerpilot.shared.error.BadRequestException;
import edu.tongji.offerpilot.shared.model.AiMode;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/ai")
class CoachController {
	private final CoachService coach;
	private final AiGateway gateway;

	CoachController(CoachService coach, AiGateway gateway) {
		this.coach = coach;
		this.gateway = gateway;
	}

	record Answer(@NotNull @Positive Long applicationId, @NotNull @Positive Long packId,
			@NotNull @PositiveOrZero Integer questionIndex, @NotBlank String answer) {}

	record Result<T>(AiMode aiMode, String model, @JsonUnwrapped T content) {}

	@PostMapping("/feedback")
	Result<CoachService.Feedback> feedback(@Valid @RequestBody Answer request) {
		String answer = request.answer().strip();
		if (TextUtil.codePointLength(answer) > 4000) {
			throw new BadRequestException("Answer must not exceed 4000 characters");
		}
		return result(coach.feedback(request.applicationId(), request.packId(), request.questionIndex(), answer));
	}

	@PostMapping("/review")
	Result<CoachService.Review> review() {
		return result(coach.review());
	}

	private <T> Result<T> result(AiOutcome<T> outcome) {
		return new Result<>(outcome.mode(), outcome.mode() == AiMode.LLM ? gateway.model() : null, outcome.value());
	}
}
