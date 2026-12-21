package com.example.stockmarketpro;

import org.junit.jupiter.api.Test;
import java.time.LocalDate;
import java.util.List;
import java.util.stream.IntStream;
import static org.junit.jupiter.api.Assertions.*;

class ForecastServiceTests {
    @Test
    void predictsDistinctWeeklyPricesAndReportsBothErrors() {
        LocalDate start = LocalDate.of(2025, 1, 6);
        List<forecastService.Observation> observations = IntStream.range(0, 30)
                .mapToObj(i -> new forecastService.Observation(
                        start.plusWeeks(i).toString(), 2.0 + i * 0.05)).toList();
        var result = forecastService.forecast(observations, 5);
        @SuppressWarnings("unchecked")
        var predictions = (List<forecastService.Prediction>) result.get("predictions");
        assertEquals(5, predictions.size());
        assertEquals(start.plusWeeks(30).toString(), predictions.get(0).date());
        assertEquals(start.plusWeeks(34).toString(), predictions.get(4).date());
        assertEquals(3.50, predictions.get(0).predictedPrice(), 0.00001);
        assertEquals(3.70, predictions.get(4).predictedPrice(), 0.00001);
        assertEquals(0.0, (double) result.get("validationMAE"), 0.00001);
        assertEquals(0.175, (double) result.get("naiveValidationMAE"), 0.00001);
    }

    @Test
    void rejectsInsufficientHistoryAndInvalidHorizons() {
        assertThrows(IllegalArgumentException.class, () -> forecastService.forecast(List.of(), 5));
        assertThrows(IllegalArgumentException.class, () -> forecastService.forecast(List.of(), 11));
    }
}
