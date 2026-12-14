package edu.tongji.offerpilot.shared.repository;

import edu.tongji.offerpilot.shared.entity.AsyncJob;
import edu.tongji.offerpilot.shared.model.AsyncJobStatus;
import java.util.List;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AsyncJobRepository extends JpaRepository<AsyncJob, String> {

	List<AsyncJob> findByWorkspaceIdOrderByCreatedAtDesc(String workspaceId, Pageable pageable);

	long countByWorkspaceIdAndStatus(String workspaceId, AsyncJobStatus status);

	void deleteByWorkspaceId(String workspaceId);
}
