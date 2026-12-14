package edu.tongji.offerpilot.shared.repository;

import edu.tongji.offerpilot.shared.entity.InterviewNote;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface InterviewNoteRepository extends JpaRepository<InterviewNote, Long> {

	List<InterviewNote> findByApplicationIdOrderByCreatedAtDescIdDesc(Long applicationId);

	List<InterviewNote> findByApplicationIdInOrderByCreatedAtDescIdDesc(List<Long> applicationIds);

	long countByApplicationId(Long applicationId);
}
