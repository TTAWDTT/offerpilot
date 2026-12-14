package edu.tongji.offerpilot.shared.entity;

import edu.tongji.offerpilot.shared.model.ApplicationType;
import edu.tongji.offerpilot.shared.model.JobPoolSource;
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
@Table(name = "job_pool_items")
public class JobPoolItem {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(name = "workspace_id", nullable = false, length = 64)
	private String workspaceId = "default";

	@Enumerated(EnumType.STRING)
	@Column(name = "source", nullable = false, length = 32)
	private JobPoolSource source;

	@Column(name = "external_id", nullable = false, length = 120)
	private String externalId;

	@Column(name = "title", nullable = false, length = 160)
	private String title;

	@Column(name = "organization", nullable = false, length = 120)
	private String organization;

	@Column(name = "city", nullable = false, length = 60)
	private String city;

	@Column(name = "salary_range", length = 80)
	private String salaryRange;

	@Enumerated(EnumType.STRING)
	@Column(name = "application_type", nullable = false, length = 32)
	private ApplicationType applicationType;

	@Column(name = "description", nullable = false, columnDefinition = "TEXT")
	private String description;

	@Column(name = "skills_json", nullable = false, columnDefinition = "TEXT")
	private String skillsJson = "[]";

	@Column(name = "source_url", length = 500)
	private String sourceUrl;

	@Column(name = "active", nullable = false)
	private boolean active = true;

	@Column(name = "fetched_at", nullable = false)
	private OffsetDateTime fetchedAt;

	@Column(name = "created_at", nullable = false)
	private OffsetDateTime createdAt;

	@PrePersist
	void onCreate() {
		OffsetDateTime now = OffsetDateTime.now(ZoneOffset.UTC);
		if (fetchedAt == null) {
			fetchedAt = now;
		}
		if (createdAt == null) {
			createdAt = now;
		}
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

	public JobPoolSource getSource() {
		return source;
	}

	public void setSource(JobPoolSource source) {
		this.source = source;
	}

	public String getExternalId() {
		return externalId;
	}

	public void setExternalId(String externalId) {
		this.externalId = externalId;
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

	public String getCity() {
		return city;
	}

	public void setCity(String city) {
		this.city = city;
	}

	public String getSalaryRange() {
		return salaryRange;
	}

	public void setSalaryRange(String salaryRange) {
		this.salaryRange = salaryRange;
	}

	public ApplicationType getApplicationType() {
		return applicationType;
	}

	public void setApplicationType(ApplicationType applicationType) {
		this.applicationType = applicationType;
	}

	public String getDescription() {
		return description;
	}

	public void setDescription(String description) {
		this.description = description;
	}

	public String getSkillsJson() {
		return skillsJson;
	}

	public void setSkillsJson(String skillsJson) {
		this.skillsJson = skillsJson;
	}

	public String getSourceUrl() {
		return sourceUrl;
	}

	public void setSourceUrl(String sourceUrl) {
		this.sourceUrl = sourceUrl;
	}

	public boolean isActive() {
		return active;
	}

	public void setActive(boolean active) {
		this.active = active;
	}

	public OffsetDateTime getFetchedAt() {
		return fetchedAt;
	}

	public void setFetchedAt(OffsetDateTime fetchedAt) {
		this.fetchedAt = fetchedAt;
	}

	public OffsetDateTime getCreatedAt() {
		return createdAt;
	}

	public void setCreatedAt(OffsetDateTime createdAt) {
		this.createdAt = createdAt;
	}
}
