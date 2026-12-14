package edu.tongji.offerpilot.shared.entity;

import edu.tongji.offerpilot.shared.model.AiMode;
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
@Table(name = "match_reports")
public class MatchReport {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(name = "application_id", nullable = false)
	private Long applicationId;

	@Column(name = "match_score", nullable = false)
	private int matchScore;

	@Column(name = "matched_skills_json", nullable = false, columnDefinition = "TEXT")
	private String matchedSkillsJson = "[]";

	@Column(name = "missing_skills_json", nullable = false, columnDefinition = "TEXT")
	private String missingSkillsJson = "[]";

	@Column(name = "selected_card_ids_json", nullable = false, columnDefinition = "TEXT")
	private String selectedCardIdsJson = "[]";

	@Column(name = "tailored_resume_markdown", nullable = false, columnDefinition = "TEXT")
	private String tailoredResumeMarkdown;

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

	public int getMatchScore() {
		return matchScore;
	}

	public void setMatchScore(int matchScore) {
		this.matchScore = matchScore;
	}

	public String getMatchedSkillsJson() {
		return matchedSkillsJson;
	}

	public void setMatchedSkillsJson(String matchedSkillsJson) {
		this.matchedSkillsJson = matchedSkillsJson;
	}

	public String getMissingSkillsJson() {
		return missingSkillsJson;
	}

	public void setMissingSkillsJson(String missingSkillsJson) {
		this.missingSkillsJson = missingSkillsJson;
	}

	public String getSelectedCardIdsJson() {
		return selectedCardIdsJson;
	}

	public void setSelectedCardIdsJson(String selectedCardIdsJson) {
		this.selectedCardIdsJson = selectedCardIdsJson;
	}

	public String getTailoredResumeMarkdown() {
		return tailoredResumeMarkdown;
	}

	public void setTailoredResumeMarkdown(String tailoredResumeMarkdown) {
		this.tailoredResumeMarkdown = tailoredResumeMarkdown;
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
