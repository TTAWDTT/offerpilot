package edu.tongji.offerpilot.jobpool;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import edu.tongji.offerpilot.shared.model.JobPoolSource;
import java.util.ArrayList;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
public class V2exJobFeedClient implements JobFeedClient {

	private final ObjectMapper objectMapper;

	private final String endpoint;

	public V2exJobFeedClient(
			ObjectMapper objectMapper,
			@Value("${offerpilot.job-pool.v2ex-url:https://www.v2ex.com/api/topics/show.json?node_name=jobs}") String endpoint
	) {
		this.objectMapper = objectMapper;
		this.endpoint = endpoint;
	}

	@Override
	public List<JobFeedItem> fetch() {
		JsonNode root = LiveFeedSupport.fetchJson(endpoint, objectMapper);
		if (!root.isArray()) {
			return List.of();
		}
		List<JobFeedItem> items = new ArrayList<>();
		for (JsonNode topic : root) {
			String id = topic.path("id").asText(null);
			String title = topic.path("title").asText(null);
			String content = topic.path("content").asText("");
			String organization = topic.path("member").path("username").asText("V2EX Community");
			String url = topic.path("url").asText(null);
			JobFeedItem item = LiveFeedSupport.toItem(
					JobPoolSource.V2EX_LIVE, id, title, organization, content, url);
			if (item != null) {
				items.add(item);
			}
		}
		return List.copyOf(items);
	}
}
