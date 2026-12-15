package edu.tongji.offerpilot.jobpool;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import edu.tongji.offerpilot.shared.model.JobPoolSource;
import java.util.ArrayList;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
public class RubyChinaJobFeedClient implements JobFeedClient {

	private final ObjectMapper objectMapper;

	private final String endpoint;

	public RubyChinaJobFeedClient(
			ObjectMapper objectMapper,
			@Value("${offerpilot.job-pool.rubychina-url:https://ruby-china.org/api/v3/topics.json?node_id=25}") String endpoint
	) {
		this.objectMapper = objectMapper;
		this.endpoint = endpoint;
	}

	@Override
	public List<JobFeedItem> fetch() {
		JsonNode root = LiveFeedSupport.fetchJson(endpoint, objectMapper);
		JsonNode topics = root.path("topics");
		if (!topics.isArray()) {
			return List.of();
		}
		List<JobFeedItem> items = new ArrayList<>();
		for (JsonNode topic : topics) {
			String id = topic.path("id").asText(null);
			String title = topic.path("title").asText(null);
			String body = topic.path("body").asText("");
			String organization = topic.path("user").path("login").asText("RubyChina Community");
			String url = topic.path("html_url").asText(null);
			if (url == null && id != null) {
				url = "https://ruby-china.org/topics/" + id;
			}
			JobFeedItem item = LiveFeedSupport.toItem(
					JobPoolSource.RUBYCHINA_LIVE, id, title, organization, body, url);
			if (item != null) {
				items.add(item);
			}
		}
		return List.copyOf(items);
	}
}
