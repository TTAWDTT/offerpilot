package edu.tongji.offerpilot.shared.entity;

import edu.tongji.offerpilot.shared.model.AiMode;
import edu.tongji.offerpilot.shared.model.AsyncJobStatus;
import edu.tongji.offerpilot.shared.model.AsyncJobType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;

@Entity
@Table(name = "async_jobs")
public class AsyncJob {

	@Id
	@Column(name = "id", nullable = false, length = 36)
	private String id;

	@Column(name = "workspace_id", nullable = false, length = 64)
	private String workspaceId = "default";

	@Enumerated(EnumType.STRING)
	@Column(name = "job_type", nullable = false, length = 32)
	private AsyncJobType jobType;

	@Enumerated(EnumType.STRING)
	@Column(name = "status", nullable = false, length = 32)
	private AsyncJobStatus status = AsyncJobStatus.QUEUED;

	@Column(name = "application_id")
	private Long applicationId;

	@Column(name = "created_count")
	private Integer createdCount;

	@Enumerated(EnumType.STRING)
	@Column(name = "ai_mode", length = 16)
	private AiMode aiMode;

	@Column(name = "error_summary", length = 500)
	private String errorSummary;

	@Column(name = "attempt_count", nullable = false)
	private int attemptCount = 0;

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

	public String getId() {
		return id;
	}

	public void setId(String id) {
		this.id = id;
	}

	public String getWorkspaceId() {
		return workspaceId;
	}

	public void setWorkspaceId(String workspaceId) {
		this.workspaceId = workspaceId;
	}

	public AsyncJobType getJobType() {
		return jobType;
	}

	public void setJobType(AsyncJobType jobType) {
		this.jobType = jobType;
	}

	public AsyncJobStatus getStatus() {
		return status;
	}

	public void setStatus(AsyncJobStatus status) {
		this.status = status;
	}

	public Long getApplicationId() {
		return applicationId;
	}

	public void setApplicationId(Long applicationId) {
		this.applicationId = applicationId;
	}

	public Integer getCreatedCount() {
		return createdCount;
	}

	public void setCreatedCount(Integer createdCount) {
		this.createdCount = createdCount;
	}

	public AiMode getAiMode() {
		return aiMode;
	}

	public void setAiMode(AiMode aiMode) {
		this.aiMode = aiMode;
	}

	public String getErrorSummary() {
		return errorSummary;
	}

	public void setErrorSummary(String errorSummary) {
		this.errorSummary = errorSummary;
	}

	public int getAttemptCount() {
		return attemptCount;
	}

	public void setAttemptCount(int attemptCount) {
		this.attemptCount = attemptCount;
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
