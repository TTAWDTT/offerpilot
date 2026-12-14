package edu.tongji.offerpilot.shared.repository;

import edu.tongji.offerpilot.shared.entity.StudentProfile;
import org.springframework.data.jpa.repository.JpaRepository;

public interface StudentProfileRepository extends JpaRepository<StudentProfile, String> {
}
