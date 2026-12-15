package edu.tongji.offerpilot.jobpool;

import org.flywaydb.core.api.migration.BaseJavaMigration;
import org.flywaydb.core.api.migration.Context;
import org.springframework.stereotype.Component;

@Component
public class V3__radar_tracking extends BaseJavaMigration {
	@Override
	public void migrate(Context context) throws Exception {
		try (var statement = context.getConnection().createStatement()) {
			statement.execute("""
					CREATE TABLE radar_tracking (
						workspace_id VARCHAR(64) NOT NULL,
						external_id VARCHAR(255) NOT NULL,
						application_id BIGINT NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
						PRIMARY KEY (workspace_id, external_id)
					)
					""");
		}
	}
}
