package edu.tongji.offerpilot.jobpool;

import edu.tongji.offerpilot.shared.model.ApplicationType;
import edu.tongji.offerpilot.shared.model.JobPoolSource;
import java.util.List;
import org.springframework.stereotype.Component;

@Component
public class CuratedChinaCampusCatalog {

	private static final List<JobFeedItem> ITEMS = List.of(
			item("campus-java-shanghai-01", "Java Backend Intern", "ByteDance", "Shanghai",
					"400-500 RMB/day", ApplicationType.INTERNSHIP,
					"Build Java backend services with Spring Boot, JMS and Redis for high-traffic campus products.",
					List.of("Java", "Spring Boot", "JMS", "Redis", "SQL")),
			item("campus-java-hangzhou-01", "Java Backend Intern", "Alibaba", "Hangzhou",
					"350-500 RMB/day", ApplicationType.INTERNSHIP,
					"Develop microservices with Java, Spring Cloud, Kafka and MySQL in a large scale e-commerce platform.",
					List.of("Java", "Spring Cloud", "Microservices", "Kafka", "MySQL")),
			item("campus-backend-shenzhen-01", "Backend Development Intern", "Tencent", "Shenzhen",
					"400-500 RMB/day", ApplicationType.INTERNSHIP,
					"Implement reliable backend APIs with Java and Go, and operate services on Linux with Docker.",
					List.of("Java", "Go", "REST", "Linux", "Docker")),
			item("campus-java-beijing-01", "Java Backend Intern", "JD.com", "Beijing",
					"300-450 RMB/day", ApplicationType.INTERNSHIP,
					"Work on Spring Boot services, JPA persistence, Redis caching and distributed message queues.",
					List.of("Java", "Spring Boot", "JPA", "Redis", "RabbitMQ")),
			item("campus-backend-shanghai-02", "Backend Intern", "Meituan", "Shanghai",
					"350-500 RMB/day", ApplicationType.INTERNSHIP,
					"Design REST APIs and SQL schemas with Java, Spring Boot and MyBatis for local services.",
					List.of("Java", "Spring Boot", "MyBatis", "SQL", "REST")),
			item("campus-java-hangzhou-02", "Java Game Services Intern", "NetEase", "Hangzhou",
					"300-450 RMB/day", ApplicationType.INTERNSHIP,
					"Build game backend services with Netty, Java multithreading and Redis.",
					List.of("Java", "Netty", "Multithreading", "Redis", "Linux")),
			item("campus-java-shanghai-03", "Java Backend Developer (New Grad)", "Bilibili", "Shanghai",
					"25-35k RMB/month", ApplicationType.JOB,
					"Own Java microservices that serve video recommendations with Spring Boot, Kafka and Elasticsearch.",
					List.of("Java", "Spring Boot", "Microservices", "Kafka", "Elasticsearch")),
			item("campus-java-hangzhou-03", "Java Backend Developer (New Grad)", "Ant Group", "Hangzhou",
					"25-35k RMB/month", ApplicationType.JOB,
					"Develop payment backend systems with Java, Spring Boot, JMS, SQL and distributed transaction patterns.",
					List.of("Java", "Spring Boot", "JMS", "SQL", "Microservices")),
			item("campus-grad-cs-shanghai-01", "MSc in Computer Science", "Tongji University", "Shanghai",
					null, ApplicationType.GRAD_SCHOOL,
					"Graduate program in computer science covering algorithms, distributed systems, database systems and software engineering.",
					List.of("Algorithms", "Data Structures", "Operating Systems", "Computer Networks"))
	);

	private static JobFeedItem item(
			String externalId,
			String title,
			String organization,
			String city,
			String salaryRange,
			ApplicationType applicationType,
			String description,
			List<String> skills
	) {
		return new JobFeedItem(
				JobPoolSource.CURATED_CHINA_CAMPUS,
				externalId,
				title,
				organization,
				city,
				salaryRange,
				applicationType,
				description,
				skills,
				null);
	}

	public List<JobFeedItem> items() {
		return ITEMS;
	}
}
