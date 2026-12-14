package edu.tongji.offerpilot.shared.jms;

import edu.tongji.offerpilot.shared.entity.AsyncJob;
import edu.tongji.offerpilot.shared.model.ApplicationStage;

public interface AsyncJobDispatcher {

	AsyncJob enqueueResumeParse(String workspaceId, String rawText, String sourceLabel);

	AsyncJob enqueueJdMatch(String workspaceId, Long applicationId, int topN);

	AsyncJob enqueueInterviewPrep(String workspaceId, Long applicationId, ApplicationStage triggerStage);

	AsyncJob enqueueJobFeedSync(String workspaceId, boolean includeLiveFeeds);
}
