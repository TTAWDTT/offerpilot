package edu.tongji.offerpilot.shared.repository;

import edu.tongji.offerpilot.shared.entity.StageHistory;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface StageHistoryRepository extends JpaRepository<StageHistory, Long> {

	List<StageHistory> findByApplicationIdOrderByChangedAtAscIdAsc(Long applicationId);

	List<StageHistory> findByApplicationIdInOrderByChangedAtAscIdAsc(List<Long> applicationIds);
}
