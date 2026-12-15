package edu.tongji.offerpilot.observability;

import edu.tongji.offerpilot.ai.AiGateway;
import edu.tongji.offerpilot.shared.model.AsyncJobStatus;
import edu.tongji.offerpilot.shared.repository.AsyncJobRepository;
import java.sql.SQLException;
import javax.sql.DataSource;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Service;

@Service
public class ObservabilityService {

	private static final String WORKSPACE_ID = "default";

	private final Environment environment;

	private final DataSource dataSource;

	private final AsyncJobRepository asyncJobRepository;

	private final AiGateway aiGateway;

	private final String jmsMode;

	public ObservabilityService(
			Environment environment,
			DataSource dataSource,
			AsyncJobRepository asyncJobRepository,
			AiGateway aiGateway,
			@Value("${spring.artemis.mode:embedded}") String jmsMode
	) {
		this.environment = environment;
		this.dataSource = dataSource;
		this.asyncJobRepository = asyncJobRepository;
		this.aiGateway = aiGateway;
		this.jmsMode = jmsMode;
	}

	public ObservabilitySummaryResponse summary() {
		return new ObservabilitySummaryResponse(
				activeProfile(),
				databaseEngine(),
				jmsMode,
				aiGateway.configuredMode(),
				asyncJobRepository.countByWorkspaceIdAndStatus(WORKSPACE_ID, AsyncJobStatus.QUEUED),
				asyncJobRepository.countByWorkspaceIdAndStatus(WORKSPACE_ID, AsyncJobStatus.PROCESSING),
				asyncJobRepository.countByWorkspaceIdAndStatus(WORKSPACE_ID, AsyncJobStatus.COMPLETED),
				asyncJobRepository.countByWorkspaceIdAndStatus(WORKSPACE_ID, AsyncJobStatus.FAILED));
	}

	private String activeProfile() {
		String[] activeProfiles = environment.getActiveProfiles();
		return activeProfiles.length == 0 ? "default" : String.join(",", activeProfiles);
	}

	private String databaseEngine() {
		try (var connection = dataSource.getConnection()) {
			return connection.getMetaData().getDatabaseProductName();
		} catch (SQLException ex) {
			return "unknown";
		}
	}
}
