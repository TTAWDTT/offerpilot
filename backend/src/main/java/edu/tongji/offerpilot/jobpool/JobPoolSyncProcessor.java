package edu.tongji.offerpilot.jobpool;

import java.util.List;
import org.springframework.stereotype.Service;

@Service
public class JobPoolSyncProcessor {

	private final CuratedChinaCampusCatalog curatedCatalog;

	private final List<JobFeedClient> liveFeedClients;

	private final JobPoolUpsertService upsertService;

	public JobPoolSyncProcessor(
			CuratedChinaCampusCatalog curatedCatalog,
			List<JobFeedClient> liveFeedClients,
			JobPoolUpsertService upsertService
	) {
		this.curatedCatalog = curatedCatalog;
		this.liveFeedClients = liveFeedClients;
		this.upsertService = upsertService;
	}

	public int process(String workspaceId, boolean includeLiveFeeds) {
		int upserted = upsertService.upsert(workspaceId, curatedCatalog.items());
		if (!includeLiveFeeds) {
			return upserted;
		}
		for (JobFeedClient client : liveFeedClients) {
			List<JobFeedItem> items;
			try {
				items = client.fetch();
			} catch (RuntimeException ex) {
				// Live feeds are best-effort; the curated catalog remains available.
				continue;
			}
			upserted += upsertService.upsert(workspaceId, items);
		}
		return upserted;
	}
}
