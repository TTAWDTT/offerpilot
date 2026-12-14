package edu.tongji.offerpilot.shared.repository;

import edu.tongji.offerpilot.shared.entity.InterviewPrepPack;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface InterviewPrepPackRepository extends JpaRepository<InterviewPrepPack, Long> {

	List<InterviewPrepPack> findByApplicationIdOrderByGeneratedAtDescIdDesc(Long applicationId);

	long countByApplicationId(Long applicationId);
}
