package edu.tongji.offerpilot.demo;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/demo")
@Tag(name = "Demo", description = "Member A - Idempotent demo dataset seed and reset")
public class DemoController {

	private final DemoService demoService;

	public DemoController(DemoService demoService) {
		this.demoService = demoService;
	}

	@PostMapping("/seed")
	@Operation(summary = "Idempotently reset workspace and load realistic demo dataset")
	public DemoOperationResponse seed() {
		return demoService.seed();
	}

	@PostMapping("/reset")
	@Operation(summary = "Clear all records in workspace")
	public DemoOperationResponse reset() {
		return demoService.reset();
	}
}
