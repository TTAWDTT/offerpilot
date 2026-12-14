package edu.tongji.offerpilot.shared.repository;

import edu.tongji.offerpilot.shared.entity.ApplicationRecord;
import edu.tongji.offerpilot.shared.model.ApplicationStage;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ApplicationRepository extends JpaRepository<ApplicationRecord, Long> {

	List<ApplicationRecord> findByWorkspaceIdOrderByUpdatedAtDescIdDesc(String workspaceId);

	List<ApplicationRecord> findByWorkspaceIdAndStageOrderByUpdatedAtDescIdDesc(String workspaceId, ApplicationStage stage);

	void deleteByWorkspaceId(String workspaceId);
}
