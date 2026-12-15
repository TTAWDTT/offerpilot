package edu.tongji.offerpilot.jobpool;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.util.List;
import org.junit.jupiter.api.Test;

class JobPoolSyncProcessorTest {

	@Test
	void skipsLiveFeedsWhenDisabled() {
		JobPoolUpsertService upsertService = mock(JobPoolUpsertService.class);
		when(upsertService.upsert(anyString(), anyList())).thenAnswer(invocation -> ((List<?>) invocation.getArgument(1)).size());
		JobFeedClient liveClient = mock(JobFeedClient.class);
		CuratedChinaCampusCatalog catalog = new CuratedChinaCampusCatalog();
		JobPoolSyncProcessor processor = new JobPoolSyncProcessor(catalog, List.of(liveClient), upsertService);

		int processed = processor.process("default", false);

		assertThat(processed).isEqualTo(catalog.items().size());
		verifyNoInteractions(liveClient);
	}

	@Test
	void keepsCuratedCatalogWhenLiveFeedFails() {
		JobPoolUpsertService upsertService = mock(JobPoolUpsertService.class);
		when(upsertService.upsert(anyString(), anyList())).thenAnswer(invocation -> ((List<?>) invocation.getArgument(1)).size());
		JobFeedClient failingClient = mock(JobFeedClient.class);
		when(failingClient.fetch()).thenThrow(new IllegalStateException("offline"));
		CuratedChinaCampusCatalog catalog = new CuratedChinaCampusCatalog();
		JobPoolSyncProcessor processor = new JobPoolSyncProcessor(catalog, List.of(failingClient), upsertService);

		int processed = processor.process("default", true);

		assertThat(processed).isEqualTo(catalog.items().size());
		verify(upsertService, times(1)).upsert(anyString(), anyList());
	}
}
