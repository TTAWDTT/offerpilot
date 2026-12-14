package edu.tongji.offerpilot.shared.repository;

import edu.tongji.offerpilot.shared.entity.MatchReport;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface MatchReportRepository extends JpaRepository<MatchReport, Long> {

	Optional<MatchReport> findFirstByApplicationIdOrderByGeneratedAtDescIdDesc(Long applicationId);

	List<MatchReport> findByApplicationIdOrderByGeneratedAtDescIdDesc(Long applicationId);
}
