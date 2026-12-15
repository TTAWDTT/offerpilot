package edu.tongji.offerpilot.ai;

import edu.tongji.offerpilot.shared.model.AiMode;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
class AiStatusController {
	private final AiGateway gateway;
	private final boolean sample;
	private final Integer companionPort;

	AiStatusController(AiGateway gateway, @Value("${offerpilot.sample:false}") boolean sample,
			@Value("${offerpilot.companion-port:#{null}}") Integer companionPort) {
		this.gateway = gateway;
		this.sample = sample;
		this.companionPort = companionPort;
	}

	record Status(AiMode mode, String model, boolean sample, Integer companionPort) {}

	@GetMapping("/api/ai/status")
	Status status() {
		return new Status(gateway.configuredMode(), gateway.usesLlmClient() ? gateway.model() : null, sample, companionPort);
	}
}
