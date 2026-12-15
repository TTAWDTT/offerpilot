package edu.tongji.offerpilot.jobpool;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.nio.file.Path;
import java.time.Instant;
import java.util.concurrent.atomic.AtomicBoolean;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@EnableScheduling
class RadarRefresh {
	private static final Logger LOG = LoggerFactory.getLogger(RadarRefresh.class);
	private final Feed radar;
	private final Feed boards;

	RadarRefresh(ObjectMapper mapper,
			@Value("${offerpilot.radar.directory:./data/radar}") String directory,
			@Value("${offerpilot.radar.sync-script:}") String script,
			@Value("${offerpilot.radar.boards-script:}") String boardsScript,
			@Value("${offerpilot.radar.python:python3}") String python) {
		radar = new Feed(mapper, directory, "jobs.jsonl", python, script);
		boards = new Feed(mapper, directory, "boards.jsonl", python, boardsScript);
	}

	Feed feed(boolean direct) {
		return direct ? boards : radar;
	}

	@Scheduled(fixedDelayString = "PT1H")
	void checkRadar() {
		if (radar.enabled()) radar.request();
	}

	@Scheduled(fixedDelayString = "PT30M")
	void checkBoards() {
		if (boards.enabled()) boards.request();
	}

	static final class Feed {
		private final RadarCatalog catalog;
		private final ProcessBuilder importer;
		private final AtomicBoolean running = new AtomicBoolean();
		private volatile String error;
		private volatile Instant checkedAt;

		Feed(ObjectMapper mapper, String directory, String file, String python, String script) {
			catalog = new RadarCatalog(mapper, Path.of(directory, file));
			importer = script.isBlank() ? null : new ProcessBuilder(python, script, "--directory", directory)
					.redirectOutput(ProcessBuilder.Redirect.INHERIT)
					.redirectError(ProcessBuilder.Redirect.INHERIT);
		}

		void request() {
			if (running.compareAndSet(false, true)) {
				error = null;
				Thread.startVirtualThread(this::refresh);
			}
		}

		private void refresh() {
			try {
				if (enabled() && importer.start().waitFor() != 0) {
					throw new IOException("The import process failed");
				}
				catalog.reload();
				checkedAt = Instant.now();
				var failed = snapshot().failed();
				if (failed != null && !failed.isEmpty()) {
					error = "Could not refresh: " + String.join(", ", failed);
				}
			} catch (IOException | RuntimeException | InterruptedException ex) {
				LOG.warn("Keeping the previous catalog", ex);
				error = "Unable to refresh this source";
			} finally {
				running.set(false);
			}
		}

		RadarCatalog.Snapshot snapshot() { return catalog.snapshot(); }
		boolean enabled() { return importer != null; }
		boolean syncing() { return running.get(); }
		String error() { return error; }
		Instant checkedAt() { return checkedAt; }
	}
}
