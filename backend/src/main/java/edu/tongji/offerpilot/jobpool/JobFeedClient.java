package edu.tongji.offerpilot.jobpool;

import java.util.List;

public interface JobFeedClient {

	List<JobFeedItem> fetch();
}
