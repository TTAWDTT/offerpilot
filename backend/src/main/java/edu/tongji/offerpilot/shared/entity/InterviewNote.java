package edu.tongji.offerpilot.shared.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;

@Entity
@Table(name = "interview_notes")
public class InterviewNote {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(name = "application_id", nullable = false)
	private Long applicationId;

	@Column(name = "round_name", nullable = false, length = 80)
	private String roundName;

	@Column(name = "notes", nullable = false, columnDefinition = "TEXT")
	private String notes;

	@Column(name = "weak_topics_json", nullable = false, columnDefinition = "TEXT")
	private String weakTopicsJson = "[]";

	@Column(name = "self_rating")
	private Integer selfRating;

	@Column(name = "created_at", nullable = false)
	private OffsetDateTime createdAt;

	@PrePersist
	void onCreate() {
		if (createdAt == null) {
			createdAt = OffsetDateTime.now(ZoneOffset.UTC);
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

	public String getRoundName() {
		return roundName;
	}

	public void setRoundName(String roundName) {
		this.roundName = roundName;
	}

	public String getNotes() {
		return notes;
	}

	public void setNotes(String notes) {
		this.notes = notes;
	}

	public String getWeakTopicsJson() {
		return weakTopicsJson;
	}

	public void setWeakTopicsJson(String weakTopicsJson) {
		this.weakTopicsJson = weakTopicsJson;
	}

	public Integer getSelfRating() {
		return selfRating;
	}

	public void setSelfRating(Integer selfRating) {
		this.selfRating = selfRating;
	}

	public OffsetDateTime getCreatedAt() {
		return createdAt;
	}

	public void setCreatedAt(OffsetDateTime createdAt) {
		this.createdAt = createdAt;
	}
}
