package edu.tongji.offerpilot.jobpool;

import java.io.IOException;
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
	private final RadarCatalog catalog;
	private final String directory;
	private final String script;
	private final String python;
	private final AtomicBoolean running = new AtomicBoolean();
	private volatile String error;
	private volatile Instant checkedAt;

	RadarRefresh(RadarCatalog catalog,
			@Value("${offerpilot.radar.directory:./data/radar}") String directory,
			@Value("${offerpilot.radar.sync-script:}") String script,
			@Value("${offerpilot.radar.python:python3}") String python) {
		this.catalog = catalog;
		this.directory = directory;
		this.script = script;
		this.python = python;
	}

	@Scheduled(fixedDelayString = "PT1H")
	void checkForUpdates() {
		if (!script.isBlank()) {
			request();
		}
	}

	void request() {
		if (running.compareAndSet(false, true)) {
			error = null;
			Thread.startVirtualThread(this::refresh);
		}
	}

	private void refresh() {
		try {
			if (!script.isBlank()) {
				Process sync = new ProcessBuilder(python, script, "--directory", directory)
						.redirectOutput(ProcessBuilder.Redirect.INHERIT)
						.redirectError(ProcessBuilder.Redirect.INHERIT).start();
				if (sync.waitFor() != 0) {
					throw new IOException("Job Radar import failed");
				}
			}
			catalog.reload();
			checkedAt = Instant.now();
		} catch (IOException | RuntimeException | InterruptedException ex) {
			LOG.warn("Keeping the previous Job Radar catalog", ex);
			error = "Unable to refresh Job Radar";
		} finally {
			running.set(false);
		}
	}

	boolean syncing() { return running.get(); }
	String error() { return error; }
	Instant checkedAt() { return checkedAt; }
}
