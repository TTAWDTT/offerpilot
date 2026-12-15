package edu.tongji.offerpilot.jobpool;

import static org.assertj.core.api.Assertions.assertThat;

import edu.tongji.offerpilot.shared.entity.JobPoolItem;
import edu.tongji.offerpilot.shared.model.JobPoolSource;
import org.junit.jupiter.api.Test;

class JobPoolApplicationFieldsTest {

	@Test
	void truncatesLongTitleAndPadsShortDescription() {
		JobPoolItem item = new JobPoolItem();
		item.setSource(JobPoolSource.V2EX_LIVE);
		item.setTitle("L".repeat(128));
		item.setOrganization("Example Org");
		item.setDescription("abcd");

		JobPoolApplicationFields fields = JobPoolApplicationFields.from(item);

		assertThat(fields.title()).hasSize(120).isEqualTo("L".repeat(120));
		assertThat(fields.organization()).isEqualTo("Example Org");
		assertThat(fields.description())
				.isEqualTo("abcd\n\nImported from the V2EX_LIVE job pool.")
				.hasSize(43);
	}

	@Test
	void keepsLongDescriptionAndTrimsTitleAndOrganization() {
		JobPoolItem item = new JobPoolItem();
		item.setSource(JobPoolSource.RUBYCHINA_LIVE);
		item.setTitle("  Backend Intern  ");
		item.setOrganization("  Example Org  ");
		item.setDescription("This description is already long enough for tracking.");

		JobPoolApplicationFields fields = JobPoolApplicationFields.from(item);

		assertThat(fields.title()).isEqualTo("Backend Intern");
		assertThat(fields.organization()).isEqualTo("Example Org");
		assertThat(fields.description()).isEqualTo("This description is already long enough for tracking.");
	}
}
