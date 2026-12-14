package edu.tongji.offerpilot.shared.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;

@Entity
@Table(name = "student_profiles")
public class StudentProfile {

	@Id
	@Column(name = "workspace_id", nullable = false, length = 64)
	private String workspaceId = "default";

	@Column(name = "full_name", nullable = false, length = 80)
	private String fullName;

	@Column(name = "university", length = 120)
	private String university;

	@Column(name = "major", length = 120)
	private String major;

	@Column(name = "graduation_year")
	private Integer graduationYear;

	@Column(name = "target_cities_json", nullable = false, columnDefinition = "TEXT")
	private String targetCitiesJson = "[]";

	@Column(name = "target_roles_json", nullable = false, columnDefinition = "TEXT")
	private String targetRolesJson = "[]";

	@Column(name = "self_introduction", nullable = false, columnDefinition = "TEXT")
	private String selfIntroduction = "";

	@Column(name = "core_skills_json", nullable = false, columnDefinition = "TEXT")
	private String coreSkillsJson = "[]";

	@Column(name = "links_json", nullable = false, columnDefinition = "TEXT")
	private String linksJson = "[]";

	@Column(name = "updated_at", nullable = false)
	private OffsetDateTime updatedAt;

	@PrePersist
	@PreUpdate
	void touch() {
		updatedAt = OffsetDateTime.now(ZoneOffset.UTC);
	}

	public String getWorkspaceId() {
		return workspaceId;
	}

	public void setWorkspaceId(String workspaceId) {
		this.workspaceId = workspaceId;
	}

	public String getFullName() {
		return fullName;
	}

	public void setFullName(String fullName) {
		this.fullName = fullName;
	}

	public String getUniversity() {
		return university;
	}

	public void setUniversity(String university) {
		this.university = university;
	}

	public String getMajor() {
		return major;
	}

	public void setMajor(String major) {
		this.major = major;
	}

	public Integer getGraduationYear() {
		return graduationYear;
	}

	public void setGraduationYear(Integer graduationYear) {
		this.graduationYear = graduationYear;
	}

	public String getTargetCitiesJson() {
		return targetCitiesJson;
	}

	public void setTargetCitiesJson(String targetCitiesJson) {
		this.targetCitiesJson = targetCitiesJson;
	}

	public String getTargetRolesJson() {
		return targetRolesJson;
	}

	public void setTargetRolesJson(String targetRolesJson) {
		this.targetRolesJson = targetRolesJson;
	}

	public String getSelfIntroduction() {
		return selfIntroduction;
	}

	public void setSelfIntroduction(String selfIntroduction) {
		this.selfIntroduction = selfIntroduction;
	}

	public String getCoreSkillsJson() {
		return coreSkillsJson;
	}

	public void setCoreSkillsJson(String coreSkillsJson) {
		this.coreSkillsJson = coreSkillsJson;
	}

	public String getLinksJson() {
		return linksJson;
	}

	public void setLinksJson(String linksJson) {
		this.linksJson = linksJson;
	}

	public OffsetDateTime getUpdatedAt() {
		return updatedAt;
	}

	public void setUpdatedAt(OffsetDateTime updatedAt) {
		this.updatedAt = updatedAt;
	}
}
