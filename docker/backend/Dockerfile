# syntax=docker/dockerfile:1
FROM eclipse-temurin:21-jdk AS build
WORKDIR /workspace
COPY backend/pom.xml backend/mvnw backend/mvnw.cmd ./backend/
COPY backend/.mvn ./backend/.mvn
RUN chmod +x backend/mvnw
WORKDIR /workspace/backend
RUN ./mvnw -B -DskipTests dependency:go-offline
COPY backend/src ./src
RUN ./mvnw -B -DskipTests package

FROM eclipse-temurin:21-jre
WORKDIR /app
RUN groupadd --system --gid 10001 offerpilot && useradd --system --uid 10001 --gid offerpilot offerpilot
COPY --from=build --chown=offerpilot:offerpilot /workspace/backend/target/offerpilot-*.jar /app/offerpilot.jar
USER offerpilot
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "/app/offerpilot.jar"]
