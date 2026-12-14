package edu.tongji.offerpilot.shared.repository;

import edu.tongji.offerpilot.shared.entity.JobPoolItem;
import edu.tongji.offerpilot.shared.model.JobPoolSource;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface JobPoolItemRepository extends JpaRepository<JobPoolItem, Long> {

	List<JobPoolItem> findByWorkspaceIdAndActiveTrueOrderByFetchedAtDescIdDesc(String workspaceId);

	Optional<JobPoolItem> findByWorkspaceIdAndSourceAndExternalId(
			String workspaceId,
			JobPoolSource source,
			String externalId
	);

	void deleteByWorkspaceId(String workspaceId);
}
