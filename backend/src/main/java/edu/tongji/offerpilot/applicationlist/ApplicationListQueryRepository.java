package edu.tongji.offerpilot.applicationlist;

import edu.tongji.offerpilot.shared.entity.InterviewNote;
import edu.tongji.offerpilot.shared.entity.InterviewPrepPack;
import edu.tongji.offerpilot.shared.entity.MatchReport;
import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;
import org.springframework.data.repository.query.Param;

/**
 * Batch queries used by the application list read path.
 *
 * <p>They replace the three per-application repository calls made by
 * {@code ApplicationMapper.toSummary}. The detail/write path keeps using the
 * existing single-record mapper.</p>
 */
public interface ApplicationListQueryRepository extends Repository<MatchReport, Long> {

	/**
	 * Returns the latest report per application, ordered by
	 * {@code generatedAt DESC, id DESC}. One row per application is guaranteed
	 * by the {@code not exists} predicate, even when timestamps tie.
	 */
	@Query("""
			select report
			from MatchReport report
			where report.applicationId in :applicationIds
			  and not exists (
			    select 1
			    from MatchReport newer
			    where newer.applicationId = report.applicationId
			      and (
			        newer.generatedAt > report.generatedAt
			        or (newer.generatedAt = report.generatedAt and newer.id > report.id)
			      )
			  )
			""")
	List<MatchReport> findLatestReports(@Param("applicationIds") Collection<Long> applicationIds);

	@Query("""
			select pack.applicationId as applicationId, count(pack) as total
			from InterviewPrepPack pack
			where pack.applicationId in :applicationIds
			group by pack.applicationId
			""")
	List<ApplicationCount> countPrepPacks(@Param("applicationIds") Collection<Long> applicationIds);

	@Query("""
			select note.applicationId as applicationId, count(note) as total
			from InterviewNote note
			where note.applicationId in :applicationIds
			group by note.applicationId
			""")
	List<ApplicationCount> countNotes(@Param("applicationIds") Collection<Long> applicationIds);

	interface ApplicationCount {
		Long getApplicationId();

		Long getTotal();
	}
}
