package edu.tongji.offerpilot.shared.entity;

import edu.tongji.offerpilot.shared.model.ExperienceCategory;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;

@Entity
@Table(name = "experience_cards")
public class ExperienceCard {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(name = "workspace_id", nullable = false, length = 64)
	private String workspaceId = "default";

	@Enumerated(EnumType.STRING)
	@Column(name = "category", nullable = false, length = 32)
	private ExperienceCategory category;

	@Column(name = "title", nullable = false, length = 120)
	private String title;

	@Column(name = "organization", length = 120)
	private String organization;

	@Column(name = "timeframe", length = 60)
	private String timeframe;

	@Column(name = "summary", nullable = false, columnDefinition = "TEXT")
	private String summary;

	@Column(name = "highlights_json", nullable = false, columnDefinition = "TEXT")
	private String highlightsJson = "[]";

	@Column(name = "skills_json", nullable = false, columnDefinition = "TEXT")
	private String skillsJson = "[]";

	@Column(name = "created_at", nullable = false)
	private OffsetDateTime createdAt;

	@Column(name = "updated_at", nullable = false)
	private OffsetDateTime updatedAt;

	@PrePersist
	void onCreate() {
		OffsetDateTime now = OffsetDateTime.now(ZoneOffset.UTC);
		if (createdAt == null) {
			createdAt = now;
		}
		if (updatedAt == null) {
			updatedAt = now;
		}
	}

	@PreUpdate
	void onUpdate() {
		updatedAt = OffsetDateTime.now(ZoneOffset.UTC);
	}

	public Long getId() {
		return id;
	}

	public void setId(Long id) {
		this.id = id;
	}

	public String getWorkspaceId() {
		return workspaceId;
	}

	public void setWorkspaceId(String workspaceId) {
		this.workspaceId = workspaceId;
	}

	public ExperienceCategory getCategory() {
		return category;
	}

	public void setCategory(ExperienceCategory category) {
		this.category = category;
	}

	public String getTitle() {
		return title;
	}

	public void setTitle(String title) {
		this.title = title;
	}

	public String getOrganization() {
		return organization;
	}

	public void setOrganization(String organization) {
		this.organization = organization;
	}

	public String getTimeframe() {
		return timeframe;
	}

	public void setTimeframe(String timeframe) {
		this.timeframe = timeframe;
	}

	public String getSummary() {
		return summary;
	}

	public void setSummary(String summary) {
		this.summary = summary;
	}

	public String getHighlightsJson() {
		return highlightsJson;
	}

	public void setHighlightsJson(String highlightsJson) {
		this.highlightsJson = highlightsJson;
	}

	public String getSkillsJson() {
		return skillsJson;
	}

	public void setSkillsJson(String skillsJson) {
		this.skillsJson = skillsJson;
	}

	public OffsetDateTime getCreatedAt() {
		return createdAt;
	}

	public void setCreatedAt(OffsetDateTime createdAt) {
		this.createdAt = createdAt;
	}

	public OffsetDateTime getUpdatedAt() {
		return updatedAt;
	}

	public void setUpdatedAt(OffsetDateTime updatedAt) {
		this.updatedAt = updatedAt;
	}
}
