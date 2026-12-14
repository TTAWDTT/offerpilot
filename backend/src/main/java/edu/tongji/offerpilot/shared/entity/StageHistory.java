package edu.tongji.offerpilot.shared.entity;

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
@Table(name = "stage_history")
public class StageHistory {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(name = "application_id", nullable = false)
	private Long applicationId;

	@Enumerated(EnumType.STRING)
	@Column(name = "from_stage", length = 32)
	private ApplicationStage fromStage;

	@Enumerated(EnumType.STRING)
	@Column(name = "to_stage", nullable = false, length = 32)
	private ApplicationStage toStage;

	@Column(name = "changed_at", nullable = false)
	private OffsetDateTime changedAt;

	@PrePersist
	void onCreate() {
		if (changedAt == null) {
			changedAt = OffsetDateTime.now(ZoneOffset.UTC);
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

	public ApplicationStage getFromStage() {
		return fromStage;
	}

	public void setFromStage(ApplicationStage fromStage) {
		this.fromStage = fromStage;
	}

	public ApplicationStage getToStage() {
		return toStage;
	}

	public void setToStage(ApplicationStage toStage) {
		this.toStage = toStage;
	}

	public OffsetDateTime getChangedAt() {
		return changedAt;
	}

	public void setChangedAt(OffsetDateTime changedAt) {
		this.changedAt = changedAt;
	}
}
