package edu.tongji.offerpilot.ai;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.nullValue;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import edu.tongji.offerpilot.demo.DemoService;
import edu.tongji.offerpilot.shared.repository.ApplicationRepository;
import edu.tongji.offerpilot.shared.repository.InterviewNoteRepository;
import edu.tongji.offerpilot.shared.repository.InterviewPrepPackRepository;
import edu.tongji.offerpilot.shared.util.JsonCodec;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronizationManager;

@SpringBootTest(properties = {
		"spring.datasource.url=jdbc:h2:mem:coach;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH",
		"offerpilot.radar.directory=target/test-data/empty-radar",
		"offerpilot.radar.sync-script=", "offerpilot.radar.boards-script=",
		"offerpilot.llm.api-key=offline-test", "offerpilot.llm.model=test-model"
})
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DirtiesContext
class CoachControllerTest {
	@Autowired MockMvc mvc;
	@Autowired DemoService demo;
	@Autowired InterviewPrepPackRepository packs;
	@Autowired ApplicationRepository applications;
	@Autowired InterviewNoteRepository notes;
	@Autowired JsonCodec json;
	@MockBean LlmClient client;

	@BeforeEach
	void seed() {
		demo.seed();
	}

	@Test
	void passesOnlyTheSelectedQuestionAndRedactedAnswerToTheModel() throws Exception {
		var pack = packs.findAll().getFirst();
		when(client.completeJson(anyString(), anyString())).thenAnswer(call -> {
			assertThat(TransactionSynchronizationManager.isActualTransactionActive()).isFalse();
			assertThat(call.<String>getArgument(1)).contains("Describe a technical decision", "Redis")
					.doesNotContain("Walk through how", "contact@example.org", "13900001111");
			return """
					{"strength":"说清了缓存方案","gap":"未说明一致性","suggestion":"补充过期策略","followUp":"如何验证？"}
					""";
		});
		feedback(pack.getApplicationId(), pack.getId(), 1, "我采用 Redis 缓存。contact@example.org 13900001111")
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.aiMode").value("LLM"))
				.andExpect(jsonPath("$.model").value("test-model"))
				.andExpect(jsonPath("$.followUp").value("如何验证？"));
	}

	@Test
	void rejectsWrongApplicationInvalidIndexAndEmptyAnswersWithoutCallingTheModel() throws Exception {
		var all = packs.findAll();
		var pack = all.getFirst();
		feedback(all.getLast().getApplicationId(), pack.getId(), 0, "Example").andExpect(status().isNotFound());
		feedback(pack.getApplicationId(), pack.getId(), 5, "Example").andExpect(status().isBadRequest());
		feedback(pack.getApplicationId(), pack.getId(), 0, " ").andExpect(status().isBadRequest());
		feedback(pack.getApplicationId(), pack.getId(), 0, "答".repeat(4001)).andExpect(status().isBadRequest());
		verifyNoInteractions(client);
	}

	@Test
	void reviewsStageHistoryAndNotesWithoutSendingPrivateFieldsAndFallsBackOnIncompleteJson() throws Exception {
		var note = notes.findAll().getFirst();
		note.setNotes("面试中未解释索引的选择。联系人：示例老师，邮箱 coach@example.org");
		notes.save(note);
		when(client.completeJson(anyString(), anyString())).thenAnswer(call -> {
			assertThat(TransactionSynchronizationManager.isActualTransactionActive()).isFalse();
			assertThat(call.<String>getArgument(1)).contains("reachedCount", "索引的选择", "System Design")
					.doesNotContain("示例老师", "coach@example.org");
			return "{\"summary\":\"incomplete\"}";
		});
		mvc.perform(post("/api/ai/review")).andExpect(status().isOk())
				.andExpect(jsonPath("$.aiMode").value("FALLBACK"))
				.andExpect(jsonPath("$.model").value(nullValue()))
				.andExpect(jsonPath("$.patterns[0]", containsString("System Design")))
				.andExpect(jsonPath("$.actions[0]").isNotEmpty());
	}

	@Test
	@Transactional
	void ignoresApplicationsAndQuestionsOutsideTheWorkspace() throws Exception {
		var pack = packs.findAll().getFirst();
		var app = applications.findById(pack.getApplicationId()).orElseThrow();
		app.setWorkspaceId("unrelated");
		applications.saveAndFlush(app);
		demo.reset();
		feedback(app.getId(), pack.getId(), 0, "Example").andExpect(status().isNotFound());
		mvc.perform(post("/api/ai/review")).andExpect(status().isOk())
				.andExpect(jsonPath("$.aiMode").value("FALLBACK"))
				.andExpect(jsonPath("$.patterns").isEmpty())
				.andExpect(jsonPath("$.actions[0]").isNotEmpty());
		verifyNoInteractions(client);
	}

	private ResultActions feedback(long appId, long packId, int index, String answer) throws Exception {
		return mvc.perform(post("/api/ai/feedback").contentType(MediaType.APPLICATION_JSON)
				.content(json.toJson(new CoachController.Answer(appId, packId, index, answer))));
	}
}
