package edu.tongji.offerpilot.jobpool;

import edu.tongji.offerpilot.ai.SkillExtractor;
import edu.tongji.offerpilot.ai.TextUtil;
import edu.tongji.offerpilot.application.ApplicationService;
import edu.tongji.offerpilot.application.CreateApplicationRequest;
import edu.tongji.offerpilot.application.CreateApplicationResponse;
import edu.tongji.offerpilot.jobpool.RadarCatalog.Job;
import edu.tongji.offerpilot.jobpool.RadarCatalog.Posting;
import edu.tongji.offerpilot.shared.error.BadRequestException;
import edu.tongji.offerpilot.shared.error.ResourceNotFoundException;
import edu.tongji.offerpilot.shared.error.VersionConflictException;
import edu.tongji.offerpilot.shared.model.ApplicationStage;
import edu.tongji.offerpilot.shared.model.ApplicationType;
import edu.tongji.offerpilot.shared.repository.ApplicationRepository;
import edu.tongji.offerpilot.shared.repository.ExperienceCardRepository;
import edu.tongji.offerpilot.shared.repository.StudentProfileRepository;
import edu.tongji.offerpilot.shared.util.JsonCodec;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class RadarRecommendations {
	private static final int PAGE_SIZE = 20;
	private static final String WORKSPACE = ApplicationService.DEFAULT_WORKSPACE;
	private static final ZoneId CHINA = ZoneId.of("Asia/Shanghai");
	private static final Comparator<Rank> NEWEST = Comparator
			.comparing((Rank rank) -> rank.posting().firstSeenAt()).reversed()
			.thenComparing(rank -> rank.posting().publishedAt(), Comparator.nullsLast(Comparator.reverseOrder()))
			.thenComparing(rank -> rank.posting().id());
	private final RadarCatalog catalog;
	private final RadarRefresh refresh;
	private final StudentProfileRepository profiles;
	private final ExperienceCardRepository experiences;
	private final ApplicationRepository applications;
	private final ApplicationService tracker;
	private final JsonCodec json;

	RadarRecommendations(RadarCatalog catalog, RadarRefresh refresh, StudentProfileRepository profiles,
			ExperienceCardRepository experiences, ApplicationRepository applications, ApplicationService tracker,
			JsonCodec json) {
		this.catalog = catalog;
		this.refresh = refresh;
		this.profiles = profiles;
		this.experiences = experiences;
		this.applications = applications;
		this.tracker = tracker;
		this.json = json;
	}

	@Transactional(readOnly = true)
	public Page search(Filters filters) {
		var snapshot = catalog.snapshot();
		Profile profile = profile();
		List<Rank> results = new ArrayList<>();
		Instant cutoff = Instant.now().minus(48, ChronoUnit.HOURS);
		LocalDate today = LocalDate.now(CHINA);
		for (Job job : snapshot.jobs().values()) {
			var posting = job.posting();
			boolean recent = posting.recent() && !posting.lastSeenAt().isBefore(cutoff);
			if ((recent || filters.includeStale()) && filters.matches(job, today)) {
				results.add(profile.rank(job, recent));
			}
		}
		results.sort(filters.order());
		int page = Math.min(filters.page(), Math.max(1, Math.ceilDiv(results.size(), PAGE_SIZE)));
		int start = (page - 1) * PAGE_SIZE;
		var tracked = tracked();
		var items = results.subList(start, Math.min(start + PAGE_SIZE, results.size())).stream()
				.map(rank -> rank.row(profile, tracked.get(fields(rank.posting())))).toList();
		return new Page(items, results.size(), page, PAGE_SIZE, snapshot.generation(), snapshot.asOf(),
				snapshot.categories(), snapshot.cities(), snapshot.degrees(), snapshot.years(),
				refresh.syncing(), refresh.error(), refresh.checkedAt());
	}

	@Transactional
	public CreateApplicationResponse track(long id) {
		Job job = catalog.snapshot().jobs().get(id);
		if (job == null || expired(job.posting(), LocalDate.now(CHINA))) {
			throw new ResourceNotFoundException("This posting is no longer available.");
		}
		var fields = fields(job.posting());
		if (tracked().containsKey(fields)) {
			throw new VersionConflictException("This posting is already on the board.");
		}
		return tracker.create(new CreateApplicationRequest(job.posting().applicationType(), fields.title(),
				fields.organization(), fields.description(), ApplicationStage.SAVED, 3));
	}

	List<RadarCatalog.CalendarEntry> calendar() {
		LocalDate today = LocalDate.now(CHINA);
		return catalog.snapshot().calendar().stream().filter(e -> !e.end().isBefore(today)).toList();
	}

	private Profile profile() {
		Set<String> skills = new HashSet<>();
		Set<String> cities = new HashSet<>();
		List<String> roles = new ArrayList<>();
		profiles.findById(WORKSPACE).ifPresent(p -> {
			skills.addAll(SkillExtractor.normalizeSkills(json.readStringList(p.getCoreSkillsJson())));
			skills.addAll(SkillExtractor.extractSkills(p.getSelfIntroduction()));
			json.readStringList(p.getTargetCitiesJson()).forEach(city -> cities.add(LiveFeedSupport.canonicalCity(city)));
			json.readStringList(p.getTargetRolesJson()).forEach(role -> roles.add(role.toLowerCase(Locale.ROOT)));
		});
		for (var card : experiences.findByWorkspaceIdOrderByUpdatedAtDescIdDesc(WORKSPACE)) {
			skills.addAll(SkillExtractor.normalizeSkills(json.readStringList(card.getSkillsJson())));
			skills.addAll(SkillExtractor.extractSkills(card.getTitle() + " " + card.getSummary() + " "
					+ String.join(" ", json.readStringList(card.getHighlightsJson()))));
		}
		return new Profile(skills, cities, roles);
	}

	private Map<JobPoolApplicationFields, Long> tracked() {
		var result = new HashMap<JobPoolApplicationFields, Long>();
		for (var app : applications.findByWorkspaceIdOrderByUpdatedAtDescIdDesc(WORKSPACE)) {
			result.putIfAbsent(new JobPoolApplicationFields(app.getTargetTitle(), app.getOrganization(),
					app.getDescription()), app.getId());
		}
		return result;
	}

	private static JobPoolApplicationFields fields(Posting p) {
		return new JobPoolApplicationFields(TextUtil.truncate(p.title(), 120).strip(),
				TextUtil.truncate(p.organization(), 120).strip(), TextUtil.truncate(p.description(), 20000).strip());
	}

	private static boolean expired(Posting p, LocalDate today) {
		return p.deadline() != null && p.deadline().isBefore(today);
	}

	record Filters(List<String> city, String query, ApplicationType applicationType, String category, String degree,
			Integer graduateYear, String sort, List<String> companies, boolean followedOnly, boolean includeStale, int page) {
		Filters {
			if (page < 1 || !List.of("recommended", "deadline", "latest").contains(sort)
					|| TextUtil.codePointLength(query) > 200) {
				throw new BadRequestException("Invalid Job Radar filters");
			}
			city = city.stream().map(LiveFeedSupport::canonicalCity).toList();
			query = query.strip().toLowerCase(Locale.ROOT);
		}

		boolean matches(Job job, LocalDate today) {
			Posting p = job.posting();
			return !expired(p, today)
					&& (!sort.equals("deadline") || p.deadline() != null)
					&& (applicationType == null || applicationType == p.applicationType())
					&& (category == null || category.equals(p.category()))
					&& (degree == null || degree.equals(p.degree()))
					&& (graduateYear == null || graduateYear.equals(p.graduateYear()))
					&& (!followedOnly || companies.contains(p.organization()))
					&& (city.isEmpty() || !java.util.Collections.disjoint(city, job.cities()))
					&& (query.isEmpty() || job.searchText().contains(query));
		}

		Comparator<Rank> order() {
			return switch (sort) {
				case "deadline" -> Comparator.comparing((Rank r) -> r.posting().deadline()).thenComparing(NEWEST);
				case "latest" -> NEWEST;
				default -> Comparator.comparingInt(Rank::score).reversed().thenComparing(NEWEST);
			};
		}
	}

	private record Profile(Set<String> skills, Set<String> cities, List<String> roles) {
		Rank rank(Job job, boolean recent) {
			boolean cityMatch = !cities.isEmpty() && !java.util.Collections.disjoint(cities, job.cities());
			boolean roleMatch = false;
			if (!roles.isEmpty()) {
				String label = (job.posting().title() + " " + job.posting().category()).toLowerCase(Locale.ROOT);
				roleMatch = roles.stream().anyMatch(label::contains);
			}
			int matched = 0;
			for (String skill : job.skills()) {
				if (skills.contains(skill)) matched++;
			}
			int possible = 70 + (roles.isEmpty() ? 0 : 20) + (cities.isEmpty() ? 0 : 10);
			double coverage = job.skills().isEmpty() ? 0 : (double) matched / job.skills().size();
			int score = (int) Math.round(100 * (70 * coverage + (roleMatch ? 20 : 0) + (cityMatch ? 10 : 0)) / possible);
			return new Rank(job, score, cityMatch, recent);
		}
	}

	private record Rank(Job job, int score, boolean cityMatched, boolean recent) {
		Posting posting() { return job.posting(); }

		Row row(Profile profile, Long trackedId) {
			Posting p = posting();
			var matched = job.skills().stream().filter(profile.skills()::contains).toList();
			var missing = job.skills().stream().filter(s -> !profile.skills().contains(s)).toList();
			return new Row(job.id(), p.id(), p.sourceId(), p.title(), p.organization(), p.cities(),
					String.join("、", p.cities()), p.applicationType(), p.category(), p.degree(), p.graduateYear(),
					p.description(), p.sourceUrl(), p.publishedAt(), p.firstSeenAt(), p.lastSeenAt(), p.deadline(),
					recent, p.lastSeenAt(), job.skills(), score, matched, missing, cityMatched, trackedId,
					!profile.skills().isEmpty());
		}
	}

	record Row(long id, String externalId, String sourceId, String title, String organization, List<String> cities,
			String city, ApplicationType applicationType, String category, String degree, Integer graduateYear,
			String description, String sourceUrl, LocalDate publishedAt, Instant firstSeenAt, Instant lastSeenAt,
			LocalDate deadline, boolean recent, Instant fetchedAt, List<String> skills, int matchScore,
			List<String> matchedSkills, List<String> missingSkills, boolean cityMatched,
			Long alreadyTrackedApplicationId, boolean personalized) {}

	record Page(List<Row> items, int total, int page, int size, String generation, Instant asOf,
			List<String> categories, List<String> cities, List<String> degrees, List<Integer> years,
			boolean syncing, String syncError, Instant checkedAt) {}
}
