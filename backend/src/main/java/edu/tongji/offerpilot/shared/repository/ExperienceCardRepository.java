package edu.tongji.offerpilot.shared.repository;

import edu.tongji.offerpilot.shared.entity.ExperienceCard;
import edu.tongji.offerpilot.shared.model.ExperienceCategory;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ExperienceCardRepository extends JpaRepository<ExperienceCard, Long> {

	List<ExperienceCard> findByWorkspaceIdOrderByUpdatedAtDescIdDesc(String workspaceId);

	List<ExperienceCard> findByWorkspaceIdAndCategoryOrderByUpdatedAtDescIdDesc(String workspaceId, ExperienceCategory category);

	void deleteByWorkspaceId(String workspaceId);
}
