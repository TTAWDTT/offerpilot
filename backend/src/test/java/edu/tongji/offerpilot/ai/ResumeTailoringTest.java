package edu.tongji.offerpilot.ai;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.ObjectMapper;
import edu.tongji.offerpilot.shared.entity.ApplicationRecord;
import edu.tongji.offerpilot.shared.entity.ExperienceCard;
import edu.tongji.offerpilot.shared.model.AiMode;
import edu.tongji.offerpilot.shared.util.JsonCodec;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class ResumeTailoringTest {
	private final ObjectMapper mapper = new ObjectMapper();
	private final JsonCodec json = new JsonCodec(mapper);
	private final ApplicationRecord target = new ApplicationRecord();

	@Test
	void selectsAndRewritesTheCitedProjectWithoutForwardingContactDetails() {
		var result = select(2, "在 Python 项目中将测试覆盖率提升至 80%。");
		assertThat(result.mode()).isEqualTo(AiMode.LLM);
		assertThat(result.cards()).extracting(ExperienceCard::getId).containsExactly(2L);
		String resume = new TailoredResumeBuilder(json).build(target, null, result.cards(), result.rewrites());
		assertThat(resume).contains("在 Python 项目中将测试覆盖率提升至 80%。", "模拟器测试", "测试开发")
				.doesNotContain("预约服务", "课程项目的原始记录", "example.org");
	}

	@ParameterizedTest
	@ValueSource(strings = {"使用 Python 将覆盖率提高到 95%。", "使用 Java 编写测试。",
			"主导 Python 实验并取得专利。", "将延迟降低 80%。", "获得硕士学位。"})
	void rejectsUnsupportedClaimsAndUsesTheOriginalExperience(String rewrite) {
		var result = select(2, rewrite);
		assertThat(result.mode()).isEqualTo(AiMode.FALLBACK);
		assertThat(result.rewrites()).isEmpty();
		assertThat(result.cards()).extracting(ExperienceCard::getId).containsExactly(1L);
	}

	@Test
	void rejectsAnUnknownCardId() {
		assertThat(select(99, "使用 Python 完成测试。").mode()).isEqualTo(AiMode.FALLBACK);
	}

	private ResumeTailoring.Selection select(long selected, String rewrite) {
		target.setOrganization("示例单位");
		target.setTargetTitle("测试开发");
		target.setDescription("Python 测试和性能分析能力，联系 hr@example.org。");
		var a = new ExperienceCard();
		a.setId(1L);
		a.setTitle("预约服务");
		a.setSummary("负责 Java 接口。");
		var b = new ExperienceCard();
		b.setId(2L);
		b.setTitle("模拟器测试");
		b.setSummary("课程项目的原始记录：使用 Python 将测试覆盖率提升至 80%。联系学生 13900001111");
		var config = new AiProperties();
		config.setApiKey("test");
		LlmClient client = (system, prompt) -> {
			assertThat(prompt).contains("测试开发", "模拟器测试").doesNotContain("hr@example.org", "13900001111");
			return """
					{"sections":[{"cardId":%d,"bullets":[{"fact":1,"text":"%s"}]}]}
					""".formatted(selected, rewrite);
		};
		var gateway = new AiGateway(config, client, new DeterministicFallbackEngine(json),
				new SimpleMeterRegistry(), mapper);
		return new ResumeTailoring(gateway, json).select(target, List.of(a, b), 1, AiMode.LLM);
	}
}
