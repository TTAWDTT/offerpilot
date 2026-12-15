package edu.tongji.offerpilot.jobpool;

import edu.tongji.offerpilot.ai.SkillExtractor;
import edu.tongji.offerpilot.ai.TextUtil;
import edu.tongji.offerpilot.shared.entity.JobPoolItem;
import edu.tongji.offerpilot.shared.model.ApplicationType;
import edu.tongji.offerpilot.shared.repository.JobPoolItemRepository;
import edu.tongji.offerpilot.shared.util.JsonCodec;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class JobPoolUpsertService {

	private final JobPoolItemRepository jobPoolItemRepository;

	private final JsonCodec jsonCodec;

	public JobPoolUpsertService(JobPoolItemRepository jobPoolItemRepository, JsonCodec jsonCodec) {
		this.jobPoolItemRepository = jobPoolItemRepository;
		this.jsonCodec = jsonCodec;
	}

	@Transactional
	public int upsert(String workspaceId, List<JobFeedItem> items) {
		int upserted = 0;
		for (JobFeedItem item : items) {
			if (upsertOne(workspaceId, item)) {
				upserted++;
			}
		}
		return upserted;
	}

	private boolean upsertOne(String workspaceId, JobFeedItem sourceItem) {
		if (sourceItem == null || sourceItem.source() == null) {
			return false;
		}
		String externalId = TextUtil.truncateTrimmed(sourceItem.externalId(), 120);
		String title = TextUtil.truncateTrimmed(sourceItem.title(), 160);
		String organization = TextUtil.truncateTrimmed(sourceItem.organization(), 120);
		String city = TextUtil.truncateTrimmed(sourceItem.city(), 60);
		String description = TextUtil.truncateTrimmed(sourceItem.description(), 20_000);
		if (externalId == null || title == null || organization == null || city == null || description == null) {
			return false;
		}
		if (JobTitleFilter.isExcluded(title)) {
			return false;
		}
		JobPoolItem item = jobPoolItemRepository
				.findByWorkspaceIdAndSourceAndExternalId(workspaceId, sourceItem.source(), externalId)
				.orElseGet(JobPoolItem::new);
		item.setWorkspaceId(workspaceId);
		item.setSource(sourceItem.source());
		item.setExternalId(externalId);
		item.setTitle(title);
		item.setOrganization(organization);
		item.setCity(city);
		item.setSalaryRange(TextUtil.truncateTrimmed(sourceItem.salaryRange(), 80));
		item.setApplicationType(sourceItem.applicationType() == null ? ApplicationType.JOB : sourceItem.applicationType());
		item.setDescription(description);
		item.setSkillsJson(jsonCodec.toJson(
				TextUtil.truncateTrimmedList(SkillExtractor.normalizeSkills(sourceItem.skills()), 30, 40)));
		item.setSourceUrl(TextUtil.truncateTrimmed(sourceItem.sourceUrl(), 500));
		item.setActive(true);
		item.setFetchedAt(OffsetDateTime.now(ZoneOffset.UTC));
		jobPoolItemRepository.save(item);
		return true;
	}
}
