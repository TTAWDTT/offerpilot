package edu.tongji.offerpilot.demo;

import edu.tongji.offerpilot.shared.entity.ApplicationRecord;
import edu.tongji.offerpilot.shared.entity.AsyncJob;
import edu.tongji.offerpilot.shared.entity.ExperienceCard;
import edu.tongji.offerpilot.shared.entity.InterviewNote;
import edu.tongji.offerpilot.shared.entity.InterviewPrepPack;
import edu.tongji.offerpilot.shared.entity.MatchReport;
import edu.tongji.offerpilot.shared.entity.StageHistory;
import edu.tongji.offerpilot.shared.model.AiMode;
import edu.tongji.offerpilot.shared.model.ApplicationStage;
import edu.tongji.offerpilot.shared.model.ApplicationType;
import edu.tongji.offerpilot.shared.model.ExperienceCategory;
import edu.tongji.offerpilot.shared.repository.ApplicationRepository;
import edu.tongji.offerpilot.shared.repository.AsyncJobRepository;
import edu.tongji.offerpilot.shared.repository.ExperienceCardRepository;
import edu.tongji.offerpilot.shared.repository.InterviewNoteRepository;
import edu.tongji.offerpilot.shared.repository.InterviewPrepPackRepository;
import edu.tongji.offerpilot.shared.repository.JobPoolItemRepository;
import edu.tongji.offerpilot.shared.repository.MatchReportRepository;
import edu.tongji.offerpilot.shared.repository.StageHistoryRepository;
import edu.tongji.offerpilot.shared.repository.StudentProfileRepository;
import edu.tongji.offerpilot.shared.util.JsonCodec;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class DemoService {

	public static final String DEFAULT_WORKSPACE = "default";

	private final ExperienceCardRepository experienceCardRepository;
	private final ApplicationRepository applicationRepository;
	private final StageHistoryRepository stageHistoryRepository;
	private final MatchReportRepository matchReportRepository;
	private final InterviewPrepPackRepository prepPackRepository;
	private final InterviewNoteRepository interviewNoteRepository;
	private final AsyncJobRepository asyncJobRepository;
	private final StudentProfileRepository studentProfileRepository;
	private final JobPoolItemRepository jobPoolItemRepository;
	private final JsonCodec jsonCodec;

	public DemoService(
			ExperienceCardRepository experienceCardRepository,
			ApplicationRepository applicationRepository,
			StageHistoryRepository stageHistoryRepository,
			MatchReportRepository matchReportRepository,
			InterviewPrepPackRepository prepPackRepository,
			InterviewNoteRepository interviewNoteRepository,
			AsyncJobRepository asyncJobRepository,
			StudentProfileRepository studentProfileRepository,
			JobPoolItemRepository jobPoolItemRepository,
			JsonCodec jsonCodec
	) {
		this.experienceCardRepository = experienceCardRepository;
		this.applicationRepository = applicationRepository;
		this.stageHistoryRepository = stageHistoryRepository;
		this.matchReportRepository = matchReportRepository;
		this.prepPackRepository = prepPackRepository;
		this.interviewNoteRepository = interviewNoteRepository;
		this.asyncJobRepository = asyncJobRepository;
		this.studentProfileRepository = studentProfileRepository;
		this.jobPoolItemRepository = jobPoolItemRepository;
		this.jsonCodec = jsonCodec;
	}

	@Transactional
	public DemoOperationResponse seed() {
		clearWorkspace();
		OffsetDateTime base = OffsetDateTime.now(ZoneOffset.UTC);

		List<ExperienceCard> cards = seedExperienceCards(base);
		List<ApplicationRecord> applications = seedApplications(base, cards);
		seedStageHistories(base, applications);
		seedMatchReports(base, applications, cards);
		seedInterviewPrepPacks(base, applications);
		List<InterviewNote> notes = seedInterviewNotes(base, applications);

		return new DemoOperationResponse(cards.size(), applications.size(), notes.size());
	}

	@Transactional
	public DemoOperationResponse reset() {
		clearWorkspace();
		return new DemoOperationResponse(0, 0, 0);
	}

	private void clearWorkspace() {
		List<ApplicationRecord> applications =
				applicationRepository.findByWorkspaceIdOrderByUpdatedAtDescIdDesc(DEFAULT_WORKSPACE);
		if (!applications.isEmpty()) {
			List<Long> applicationIds = applications.stream().map(ApplicationRecord::getId).toList();
			List<InterviewNote> notes =
					interviewNoteRepository.findByApplicationIdInOrderByCreatedAtDescIdDesc(applicationIds);
			if (!notes.isEmpty()) {
				interviewNoteRepository.deleteAllInBatch(notes);
			}
			for (ApplicationRecord app : applications) {
				List<InterviewPrepPack> packs =
						prepPackRepository.findByApplicationIdOrderByGeneratedAtDescIdDesc(app.getId());
				if (!packs.isEmpty()) {
					prepPackRepository.deleteAllInBatch(packs);
				}
				List<MatchReport> reports =
						matchReportRepository.findByApplicationIdOrderByGeneratedAtDescIdDesc(app.getId());
				if (!reports.isEmpty()) {
					matchReportRepository.deleteAllInBatch(reports);
				}
			}
			List<StageHistory> histories =
					stageHistoryRepository.findByApplicationIdInOrderByChangedAtAscIdAsc(applicationIds);
			if (!histories.isEmpty()) {
				stageHistoryRepository.deleteAllInBatch(histories);
			}
		}

		List<AsyncJob> jobs = asyncJobRepository.findAll().stream()
				.filter(job -> DEFAULT_WORKSPACE.equals(job.getWorkspaceId()))
				.toList();
		if (!jobs.isEmpty()) {
			asyncJobRepository.deleteAllInBatch(jobs);
		}
		if (!applications.isEmpty()) {
			applicationRepository.deleteAllInBatch(applications);
		}
		List<ExperienceCard> cards =
				experienceCardRepository.findByWorkspaceIdOrderByUpdatedAtDescIdDesc(DEFAULT_WORKSPACE);
		if (!cards.isEmpty()) {
			experienceCardRepository.deleteAllInBatch(cards);
		}
		studentProfileRepository.findById(DEFAULT_WORKSPACE).ifPresent(studentProfileRepository::delete);
		jobPoolItemRepository.deleteByWorkspaceId(DEFAULT_WORKSPACE);
	}

	private List<ExperienceCard> seedExperienceCards(OffsetDateTime base) {
		List<ExperienceCard> cards = new ArrayList<>();
		cards.add(card(
				ExperienceCategory.PROJECT,
				"Campus Marketplace Backend",
				"Tongji University",
				"2025-2026",
				"Designed and implemented a Spring Boot REST backend for a campus second-hand marketplace, supporting listings, search, and order workflows with PostgreSQL persistence and automated tests.",
				List.of(
						"Built REST endpoints with Spring Boot and validated requests with JUnit 5 tests.",
						"Modeled listings, users, and orders in PostgreSQL with transactional JPA repositories.",
						"Documented API contracts with OpenAPI and verified behavior with MockMvc integration tests."),
				List.of("Java", "Spring Boot", "PostgreSQL", "REST APIs", "JUnit 5", "OpenAPI"),
				base.minusDays(6)
		));
		cards.add(card(
				ExperienceCategory.INTERNSHIP,
				"Backend Development Intern",
				"FinBridge Technology",
				"Summer 2025",
				"Contributed to an internal payments reporting service by implementing JPA queries, Redis caching, and Spring Boot scheduled jobs under senior engineer review.",
				List.of(
						"Implemented Spring Data JPA queries and DTO mapping for reporting endpoints.",
						"Added Redis caching for frequently requested report summaries.",
						"Wrote JUnit 5 tests for service logic and JSON serialization."),
				List.of("Java", "Spring Boot", "Spring Data JPA", "Redis", "SQL", "JUnit 5", "Git"),
				base.minusDays(5)
		));
		cards.add(card(
				ExperienceCategory.PROJECT,
				"Distributed Task Scheduler",
				"Tongji University",
				"2025",
				"Built an event-driven task scheduler using Spring Boot, Jakarta JMS on Apache ActiveMQ Artemis, and PostgreSQL, including retry handling and dead-letter routing for failed jobs.",
				List.of(
						"Published and consumed JSON job messages over Jakarta JMS queues on ActiveMQ Artemis.",
						"Implemented retry limits and dead-letter queue routing for failed tasks.",
						"Containerized the service with Docker and documented queue contracts."),
				List.of("Java", "Spring Boot", "Jakarta JMS", "ActiveMQ Artemis", "PostgreSQL", "Docker", "Micrometer"),
				base.minusDays(4)
		));
		cards.add(card(
				ExperienceCategory.COURSE,
				"Database Systems Design Project",
				"Tongji University",
				"2024",
				"Designed a normalized relational schema for a course registration system and optimized analytical queries using indexing and execution plan analysis.",
				List.of(
						"Normalized tables to third normal form and enforced foreign key constraints.",
						"Optimized slow queries with composite indexes and query plan inspection."),
				List.of("SQL", "PostgreSQL", "Database Design", "Query Optimization"),
				base.minusDays(3)
		));
		cards.add(card(
				ExperienceCategory.RESEARCH,
				"Reliable Messaging Research Assistant",
				"Tongji University",
				"2025-2026",
				"Supported a research group studying reliable message delivery by prototyping Java JMS consumers, collecting delivery metrics, and preparing literature summaries and technical notes.",
				List.of(
						"Prototyped JMS consumer redelivery scenarios and logged delivery outcomes.",
						"Prepared literature reviews and technical writing notes on messaging reliability."),
				List.of("Java", "Jakarta JMS", "ActiveMQ Artemis", "Technical Writing", "Metrics"),
				base.minusDays(2)
		));
		cards.add(card(
				ExperienceCategory.AWARD,
				"ICPC Regional Programming Contest Award",
				"ICPC Regional Site",
				"2024",
				"Earned a regional contest award by solving graph, dynamic programming, and data structure problems under time pressure as part of a three-person team.",
				List.of(
						"Solved graph and dynamic programming problems in C++ during a five-hour contest.",
						"Coordinated problem selection and debugging strategy with teammates."),
				List.of("Algorithms", "Data Structures", "C++", "Problem Solving"),
				base.minusDays(1)
		));
		return experienceCardRepository.saveAllAndFlush(cards);
	}

	private ExperienceCard card(
			ExperienceCategory category,
			String title,
			String organization,
			String timeframe,
			String summary,
			List<String> highlights,
			List<String> skills,
			OffsetDateTime timestamp
	) {
		ExperienceCard card = new ExperienceCard();
		card.setWorkspaceId(DEFAULT_WORKSPACE);
		card.setCategory(category);
		card.setTitle(title);
		card.setOrganization(organization);
		card.setTimeframe(timeframe);
		card.setSummary(summary);
		card.setHighlightsJson(jsonCodec.toJson(highlights));
		card.setSkillsJson(jsonCodec.toJson(skills));
		card.setCreatedAt(timestamp);
		card.setUpdatedAt(timestamp);
		return card;
	}

	private List<ApplicationRecord> seedApplications(OffsetDateTime base, List<ExperienceCard> cards) {
		List<ApplicationRecord> applications = new ArrayList<>();
		applications.add(application(
				ApplicationType.INTERNSHIP,
				"Java Backend Intern",
				"FinBridge Technology",
				"Assist the backend team in building Java Spring Boot REST services backed by PostgreSQL. Responsibilities include writing JUnit 5 tests, working with Spring Data JPA, and documenting APIs with OpenAPI. Exposure to Kafka or Kubernetes is a plus.",
				ApplicationStage.SAVED,
				base.minusDays(5)
		));
		applications.add(application(
				ApplicationType.INTERNSHIP,
				"Spring Boot Backend Intern",
				"CloudLine Systems",
				"Join the platform team to develop Java Spring Boot microservices with SQL databases, Redis caching, and Docker-based deployments. You will write JUnit 5 automated tests and participate in code reviews. Experience with Kafka or Kubernetes is a plus.",
				ApplicationStage.APPLIED,
				base.minusDays(4)
		));
		applications.add(application(
				ApplicationType.INTERNSHIP,
				"Software Engineer Intern",
				"Nimbus Cloud",
				"Work on event-driven backend services using Java, Jakarta JMS, and PostgreSQL. Candidates should understand message retries, dead-letter queues, observability with Micrometer, and database query optimization. Familiarity with Kafka or Kubernetes is a plus.",
				ApplicationStage.ONLINE_ASSESSMENT,
				base.minusDays(3)
		));
		applications.add(application(
				ApplicationType.JOB,
				"Backend Java Developer",
				"Harbor Pay",
				"Design and maintain Spring Boot services for payment workflows. The role requires strong Java, SQL, REST API design, testing discipline with JUnit 5, and experience with message queues such as Jakarta JMS on ActiveMQ Artemis. Familiarity with Kafka or Kubernetes is a plus.",
				ApplicationStage.INTERVIEW_1,
				base.minusDays(2)
		));
		applications.add(application(
				ApplicationType.GRAD_SCHOOL,
				"MSc in Computer Science",
				"Tongji University",
				"The graduate program seeks applicants with strong foundations in algorithms, data structures, database systems, and research experience, including Java programming, technical writing, and software engineering projects. Coursework in machine learning or statistics is valued.",
				ApplicationStage.OFFER,
				base.minusDays(1)
		));
		return applicationRepository.saveAllAndFlush(applications);
	}

	private ApplicationRecord application(
			ApplicationType type,
			String targetTitle,
			String organization,
			String description,
			ApplicationStage stage,
			OffsetDateTime timestamp
	) {
		ApplicationRecord app = new ApplicationRecord();
		app.setWorkspaceId(DEFAULT_WORKSPACE);
		app.setApplicationType(type);
		app.setTargetTitle(targetTitle);
		app.setOrganization(organization);
		app.setDescription(description);
		app.setStage(stage);
		app.setTopN(3);
		app.setVersion(0L);
		app.setCreatedAt(timestamp);
		app.setUpdatedAt(timestamp);
		return app;
	}

	private void seedStageHistories(OffsetDateTime base, List<ApplicationRecord> applications) {
		List<StageHistory> histories = new ArrayList<>();
		addHistory(histories, applications.get(1), ApplicationStage.SAVED, ApplicationStage.APPLIED, base.minusDays(4).plusHours(1));
		addHistory(histories, applications.get(2), ApplicationStage.SAVED, ApplicationStage.APPLIED, base.minusDays(3).plusHours(1));
		addHistory(histories, applications.get(2), ApplicationStage.APPLIED, ApplicationStage.ONLINE_ASSESSMENT, base.minusDays(3).plusHours(4));
		addHistory(histories, applications.get(3), ApplicationStage.SAVED, ApplicationStage.APPLIED, base.minusDays(2).plusHours(1));
		addHistory(histories, applications.get(3), ApplicationStage.APPLIED, ApplicationStage.ONLINE_ASSESSMENT, base.minusDays(2).plusHours(3));
		addHistory(histories, applications.get(3), ApplicationStage.ONLINE_ASSESSMENT, ApplicationStage.INTERVIEW_1, base.minusDays(2).plusHours(6));
		addHistory(histories, applications.get(4), ApplicationStage.SAVED, ApplicationStage.APPLIED, base.minusDays(1).plusHours(1));
		addHistory(histories, applications.get(4), ApplicationStage.APPLIED, ApplicationStage.ONLINE_ASSESSMENT, base.minusDays(1).plusHours(2));
		addHistory(histories, applications.get(4), ApplicationStage.ONLINE_ASSESSMENT, ApplicationStage.INTERVIEW_1, base.minusDays(1).plusHours(4));
		addHistory(histories, applications.get(4), ApplicationStage.INTERVIEW_1, ApplicationStage.INTERVIEW_2, base.minusDays(1).plusHours(6));
		addHistory(histories, applications.get(4), ApplicationStage.INTERVIEW_2, ApplicationStage.OFFER, base.minusDays(1).plusHours(8));
		stageHistoryRepository.saveAllAndFlush(histories);
	}

	private void addHistory(
			List<StageHistory> histories,
			ApplicationRecord application,
			ApplicationStage from,
			ApplicationStage to,
			OffsetDateTime changedAt
	) {
		StageHistory history = new StageHistory();
		history.setApplicationId(application.getId());
		history.setFromStage(from);
		history.setToStage(to);
		history.setChangedAt(changedAt);
		histories.add(history);
	}

	private void seedMatchReports(OffsetDateTime base, List<ApplicationRecord> applications, List<ExperienceCard> cards) {
		addMatchReport(
				applications.get(0),
				List.of(cards.get(0), cards.get(1), cards.get(3)),
				80,
				List.of("Java", "Spring Boot", "Spring Data JPA", "PostgreSQL", "REST APIs", "JUnit 5", "OpenAPI"),
				List.of("Kafka", "Kubernetes"),
				base.minusDays(5).plusMinutes(5)
		);
		addMatchReport(
				applications.get(1),
				List.of(cards.get(1), cards.get(0), cards.get(2)),
				82,
				List.of("Java", "Spring Boot", "SQL", "Redis", "Docker", "JUnit 5"),
				List.of("Kafka", "Kubernetes"),
				base.minusDays(4).plusMinutes(5)
		);
		addMatchReport(
				applications.get(2),
				List.of(cards.get(2), cards.get(4), cards.get(3)),
				85,
				List.of("Java", "Jakarta JMS", "PostgreSQL", "Micrometer", "Query Optimization"),
				List.of("Kafka", "Kubernetes"),
				base.minusDays(3).plusMinutes(5)
		);
		addMatchReport(
				applications.get(3),
				List.of(cards.get(1), cards.get(2), cards.get(0)),
				88,
				List.of("Java", "Spring Boot", "SQL", "REST APIs", "JUnit 5", "ActiveMQ Artemis", "Jakarta JMS"),
				List.of("Kafka", "Kubernetes"),
				base.minusDays(2).plusMinutes(5)
		);
		addMatchReport(
				applications.get(4),
				List.of(cards.get(4), cards.get(5), cards.get(3)),
				79,
				List.of("Java", "Algorithms", "Data Structures", "Database Design", "Technical Writing"),
				List.of("Machine Learning", "Statistics"),
				base.minusDays(1).plusMinutes(5)
		);
	}

	private void addMatchReport(
			ApplicationRecord application,
			List<ExperienceCard> selectedCards,
			int score,
			List<String> matchedSkills,
			List<String> missingSkills,
			OffsetDateTime generatedAt
	) {
		MatchReport report = new MatchReport();
		report.setApplicationId(application.getId());
		report.setMatchScore(score);
		report.setMatchedSkillsJson(jsonCodec.toJson(matchedSkills));
		report.setMissingSkillsJson(jsonCodec.toJson(missingSkills));
		report.setSelectedCardIdsJson(jsonCodec.toJson(selectedCards.stream().map(ExperienceCard::getId).toList()));
		report.setTailoredResumeMarkdown(buildTailoredResume(application, selectedCards));
		report.setAiMode(AiMode.FALLBACK);
		report.setGeneratedAt(generatedAt);
		matchReportRepository.saveAndFlush(report);
	}

	private String buildTailoredResume(ApplicationRecord application, List<ExperienceCard> selectedCards) {
		StringBuilder markdown = new StringBuilder();
		markdown.append("# Tailored Resume: ")
				.append(application.getTargetTitle())
				.append(" at ")
				.append(application.getOrganization())
				.append("\n\n");
		markdown.append("> AI mode: FALLBACK. This draft only rephrases facts stored in the selected experience cards.\n\n");
		markdown.append("## Selected Experience\n\n");
		for (ExperienceCard card : selectedCards) {
			markdown.append("### ").append(card.getTitle());
			if (card.getOrganization() != null && !card.getOrganization().isBlank()) {
				markdown.append(" - ").append(card.getOrganization());
			}
			markdown.append("\n");
			if (card.getTimeframe() != null && !card.getTimeframe().isBlank()) {
				markdown.append(card.getTimeframe()).append("\n");
			}
			markdown.append("\n").append(card.getSummary()).append("\n\n");
			for (String highlight : jsonCodec.readStringList(card.getHighlightsJson())) {
				markdown.append("- ").append(highlight).append("\n");
			}
			markdown.append("\n**Skills:** ")
					.append(String.join(", ", jsonCodec.readStringList(card.getSkillsJson())))
					.append("\n\n");
		}
		return markdown.toString().stripTrailing();
	}

	private void seedInterviewPrepPacks(OffsetDateTime base, List<ApplicationRecord> applications) {
		addPrepPack(applications.get(2), ApplicationStage.ONLINE_ASSESSMENT, base.minusDays(3).plusMinutes(15));
		addPrepPack(applications.get(3), ApplicationStage.INTERVIEW_1, base.minusDays(2).plusMinutes(15));
		addPrepPack(applications.get(4), ApplicationStage.INTERVIEW_2, base.minusDays(1).plusMinutes(15));
	}

	private void addPrepPack(ApplicationRecord application, ApplicationStage triggerStage, OffsetDateTime generatedAt) {
		List<DemoQuestion> questions = List.of(
				new DemoQuestion(
						"Walk through how your experience with " + application.getTargetTitle()
								+ " requirements connects to your selected experience cards.",
						"Role Alignment",
						"Grounds the answer in the target description for " + application.getOrganization() + ".",
						"Map each requirement to one concrete stored card and cite its highlights."),
				new DemoQuestion(
						"Describe a technical decision you made in your " + application.getTargetTitle()
								+ " supporting project and the trade-off involved.",
						"System Design",
						"Tests depth on the selected project facts relevant to the " + application.getOrganization() + " role.",
						"State the constraint, the options, the chosen design, and the measured outcome from the card."),
				new DemoQuestion(
						"How would you apply your database and testing experience to the responsibilities described for "
								+ application.getTargetTitle() + "?",
						"Databases and Testing",
						"Connects stored SQL and JUnit 5 experience to the role description.",
						"Give a concrete example from a stored course or project card."),
				new DemoQuestion(
						"What would you do to close a missing skill gap highlighted by this application?",
						"Skill Gaps",
						"Turns missing skills into a constructive preparation plan.",
						"Name the missing skill, a small practice project, and a milestone to verify progress."),
				new DemoQuestion(
						"Tell us about an event-driven or messaging problem you solved and how you handled failure cases.",
						"Messaging Reliability",
						"Explores JMS retry and dead-letter knowledge relevant to the target description.",
						"Reference the Distributed Task Scheduler or research card facts and explain retry limits and DLQ routing.")
		);
		InterviewPrepPack pack = new InterviewPrepPack();
		pack.setApplicationId(application.getId());
		pack.setTriggerStage(triggerStage);
		pack.setQuestionsJson(jsonCodec.toJson(questions));
		pack.setAiMode(AiMode.FALLBACK);
		pack.setGeneratedAt(generatedAt);
		prepPackRepository.saveAndFlush(pack);
	}

	private List<InterviewNote> seedInterviewNotes(OffsetDateTime base, List<ApplicationRecord> applications) {
		List<InterviewNote> notes = List.of(
				note(
						applications.get(2),
						"Online Assessment Review",
						"Completed two coding problems and a database query optimization section. Timing was comfortable, but the JMS redelivery question needs more preparation.",
						List.of("System Design", "SQL Indexing"),
						3,
						base.minusDays(3).plusHours(5)
				),
				note(
						applications.get(3),
						"Technical Interview 1",
						"Discussed Spring Boot service design, JMS retry behavior, and SQL indexes. Explaining message retry limits clearly was the weakest part.",
						List.of("System Design", "JMS Redelivery"),
						4,
						base.minusDays(2).plusHours(7)
				),
				note(
						applications.get(4),
						"Admissions Interview",
						"Talked through the distributed task scheduler project and research assistant work. Need sharper examples for algorithm analysis and research methodology.",
						List.of("Algorithms", "Research Methodology"),
						4,
						base.minusDays(1).plusHours(9)
				)
		);
		return interviewNoteRepository.saveAllAndFlush(notes);
	}

	private InterviewNote note(
			ApplicationRecord application,
			String roundName,
			String notes,
			List<String> weakTopics,
			int selfRating,
			OffsetDateTime createdAt
	) {
		InterviewNote note = new InterviewNote();
		note.setApplicationId(application.getId());
		note.setRoundName(roundName);
		note.setNotes(notes);
		note.setWeakTopicsJson(jsonCodec.toJson(weakTopics));
		note.setSelfRating(selfRating);
		note.setCreatedAt(createdAt);
		return note;
	}

	private record DemoQuestion(
			String question,
			String focusTopic,
			String rationale,
			String suggestedApproach
	) {
	}
}
