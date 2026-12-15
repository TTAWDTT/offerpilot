package edu.tongji.offerpilot.jobpool;

import com.fasterxml.jackson.databind.ObjectMapper;
import edu.tongji.offerpilot.ai.SkillExtractor;
import edu.tongji.offerpilot.shared.model.ApplicationType;
import jakarta.annotation.PostConstruct;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
class RadarCatalog {
	private static final Logger LOG = LoggerFactory.getLogger(RadarCatalog.class);
	private final ObjectMapper mapper;
	private final Path file;
	private volatile Snapshot current = new Snapshot(null, null, Map.of(), List.of(), List.of(), List.of(), List.of(), List.of());

	RadarCatalog(ObjectMapper mapper, @Value("${offerpilot.radar.directory:./data/radar}") String directory) {
		this.mapper = mapper;
		this.file = Path.of(directory, "jobs.jsonl");
	}

	@PostConstruct
	void start() {
		if (Files.isRegularFile(file)) {
			try {
				reload();
			} catch (IOException | RuntimeException ex) {
				LOG.warn("Cannot load the local Job Radar catalog. Other sources remain available.", ex);
			}
		}
	}

	Snapshot snapshot() {
		return current;
	}

	void reload() throws IOException {
		try (var input = Files.newBufferedReader(file)) {
			var header = mapper.readValue(input.readLine(), Header.class);
			if (header.generation().equals(current.generation()) && header.calendar().equals(current.calendar())) {
				return;
			}
			Map<Long, Job> jobs = new HashMap<>();
			String line;
			while ((line = input.readLine()) != null) {
				Posting posting = mapper.readValue(line, Posting.class);
				Job job = new Job(posting);
				if (jobs.put(job.id(), job) != null) {
					throw new IOException("Duplicate Job Radar identifier");
				}
			}
			if (jobs.isEmpty()) {
				throw new IOException("The new Job Radar catalog is empty");
			}
			// Readers must see all records and filter options from the same generation.
			current = Snapshot.index(header, jobs);
			LOG.info("Loaded {} Job Radar postings from {}", jobs.size(), header.generation());
		}
	}

	record CalendarEntry(String company, String type, Integer year, List<String> cities,
			LocalDate start, LocalDate end, String url, LocalDate asOf) {}

	record Header(String generation, Instant asOf, List<CalendarEntry> calendar) {
		Header {
			calendar = calendar == null ? List.of() : List.copyOf(calendar);
		}
	}

	record Posting(String id, String sourceId, String title, String organization, List<String> cities,
			ApplicationType applicationType, String degree, Integer graduateYear, String category,
			String description, String sourceUrl, LocalDate publishedAt, Instant firstSeenAt,
			Instant lastSeenAt, LocalDate deadline, boolean recent) {}

	record Job(long id, Posting posting, List<String> skills, String searchText, List<String> cities) {
		Job(Posting p) {
			this(numericId(p.id()), p, SkillExtractor.extractSkills(p.title() + " " + p.description()));
		}

		private Job(long id, Posting p, List<String> skills) {
			this(id, p, skills, String.join(" ", p.title(), p.organization(), p.category(),
					String.join(" ", p.cities()), String.join(" ", skills), p.description()).toLowerCase(Locale.ROOT),
					p.cities().stream().map(LiveFeedSupport::canonicalCity).toList());
		}

		// Keep IDs stable across imports and within JavaScript's exact integer range.
		private static long numericId(String key) {
			return UUID.nameUUIDFromBytes(key.getBytes(StandardCharsets.UTF_8)).getMostSignificantBits() >>> 11;
		}
	}

	record Snapshot(String generation, Instant asOf, Map<Long, Job> jobs, List<String> categories,
			List<String> cities, List<String> degrees, List<Integer> years, List<CalendarEntry> calendar) {
		private static Snapshot index(Header header, Map<Long, Job> jobs) {
			List<Posting> rows = jobs.values().stream().map(Job::posting).toList();
			var counts = rows.stream().flatMap(p -> p.cities().stream())
					.collect(Collectors.groupingBy(Function.identity(), Collectors.counting()));
			var cities = new ArrayList<>(counts.keySet());
			cities.sort(Comparator.<String, Long>comparing(counts::get).reversed().thenComparing(Function.identity()));
			return new Snapshot(header.generation(), header.asOf(), Map.copyOf(jobs),
					rows.stream().map(Posting::category).distinct().sorted().toList(), List.copyOf(cities),
					rows.stream().map(Posting::degree).filter(Objects::nonNull).distinct().sorted().toList(),
					rows.stream().map(Posting::graduateYear).filter(Objects::nonNull).distinct().sorted().toList(),
					header.calendar());
		}
	}
}
