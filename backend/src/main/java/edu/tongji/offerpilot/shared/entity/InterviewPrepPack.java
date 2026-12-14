package edu.tongji.offerpilot.shared.entity;

import edu.tongji.offerpilot.shared.model.AiMode;
import edu.tongji.offerpilot.shared.model.ApplicationStage;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;

@Entity
@Table(name = "interview_prep_packs")
public class InterviewPrepPack {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(name = "application_id", nullable = false)
	private Long applicationId;

	@Enumerated(EnumType.STRING)
	@Column(name = "trigger_stage", nullable = false, length = 32)
	private ApplicationStage triggerStage;

	@Column(name = "questions_json", nullable = false, columnDefinition = "TEXT")
	private String questionsJson = "[]";

	@Enumerated(EnumType.STRING)
	@Column(name = "ai_mode", nullable = false, length = 16)
	private AiMode aiMode;

	@Column(name = "generated_at", nullable = false)
	private OffsetDateTime generatedAt;

	@PrePersist
	void onCreate() {
		if (generatedAt == null) {
			generatedAt = OffsetDateTime.now(ZoneOffset.UTC);
		}
	}

	public Long getId() {
		return id;
	}

	public void setId(Long id) {
		this.id = id;
	}

	public Long getApplicationId() {
		return applicationId;
	}

	public void setApplicationId(Long applicationId) {
		this.applicationId = applicationId;
	}

	public ApplicationStage getTriggerStage() {
		return triggerStage;
	}

	public void setTriggerStage(ApplicationStage triggerStage) {
		this.triggerStage = triggerStage;
	}

	public String getQuestionsJson() {
		return questionsJson;
	}

	public void setQuestionsJson(String questionsJson) {
		this.questionsJson = questionsJson;
	}

	public AiMode getAiMode() {
		return aiMode;
	}

	public void setAiMode(AiMode aiMode) {
		this.aiMode = aiMode;
	}

	public OffsetDateTime getGeneratedAt() {
		return generatedAt;
	}

	public void setGeneratedAt(OffsetDateTime generatedAt) {
		this.generatedAt = generatedAt;
	}
}
