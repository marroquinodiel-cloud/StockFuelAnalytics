# Build using the same Maven Wrapper and Java version as the original project.
FROM eclipse-temurin:17-jdk AS build
WORKDIR /app
COPY .mvn .mvn
COPY mvnw pom.xml ./
RUN chmod +x mvnw
COPY src src
RUN ./mvnw -B clean package

FROM eclipse-temurin:17-jre
WORKDIR /app
COPY --from=build /app/target/fuelPricePrediction-0.0.1-SNAPSHOT.jar app.jar
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
