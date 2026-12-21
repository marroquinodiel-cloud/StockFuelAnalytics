# FuelPricePrediction

An adaptation of the supplied StockMarketPrediction class project. The Spring Boot
REST controller, Java HttpClient/Jackson fetch-and-parse pattern, expiring cache,
ordinary-least-squares trend model, Chart.js dashboard, browser watchlist and
rule-based advisor are retained. The data source, units, weekly dates, UI copy,
and fuel-specific functionality have been changed.

## Run locally (IntelliJ, Windows PowerShell)

1. Open the extracted **FuelPricePrediction** folder in IntelliJ and allow it to
   import `pom.xml`. Use a Java 17+ JDK.
2. Obtain your own key from https://www.eia.gov/opendata/register.php.
3. Copy `application-local.properties.example` in the project root, rename the
   copy to `application-local.properties`, then paste your key on the
   `EIA_API_KEY=` line. The local file is ignored by Git and must remain private.
   Alternatively, set it temporarily in the same PowerShell terminal:
   ```powershell
   $env:EIA_API_KEY="YOUR_KEY"
   ```
4. Run the same Maven Wrapper command used for the class project:
   ```powershell
   .\mvnw.cmd spring-boot:run
   ```
5. Open http://localhost:8080. The default fuel is U.S. regular gasoline.
   If edits do not appear, use Ctrl+F5 in the browser.
6. Run the regression and application-context tests with:
   ```powershell
   .\mvnw.cmd test
   ```

The EIA API requires a key and internet access; Chart.js uses a CDN. No private
key or fake historical data is included. If data cannot load, the status line
shows the backend error rather than displaying made-up prices.

## REST endpoints

- `GET /api/fuel/REGULAR` (also MIDGRADE, PREMIUM, DIESEL)
- `GET /api/forecast/REGULAR?weeks=5` (valid horizons 1–10)

History includes up to 104 weekly U.S. retail price observations. High/low are
the extrema of the latest available 52 observations, not daily session highs
or lows. Weekly moving average uses the latest 20 observations when available.
Prices, forecasts, and MAE are in USD per gallon. If any values are missing,
the history chart shows available observations. Forecasting uses the last 30
observations and assumes approximately weekly spacing.

## Files changed from the class project

| Original | Adaptation |
| --- | --- |
| stockController.java | FuelController.java — EIA request, four allowlisted series, price record and metrics, same REST and cache pattern |
| forecastService.java | Same OLS algorithm, weekly dates, different forecast index per future week, comparable fixed-origin naive baseline and consistent JSON field names |
| StockMarketProApplication.java | FuelPricePredictionApplication.java — same Spring Boot entry point |
| index.html | Same dashboard layout, new fuel labels/selectors and weekly metric cards |
| script.js | Same fetch, view switching, charting and watchlist; fuel search and cost advisor |
| style.css | Original responsive layout restyled with a light dashboard, teal data accents, amber branding |
| application.properties | Moved outside static; optional private local settings and deployment port |
| pom.xml | Existing Maven/Spring Boot versions and dependencies retained; artifact renamed |
| Dockerfile | New: package and run the existing Java application for hosting |
| ForecastServiceTests.java | New: regression test for weekly dates, projected prices, MAE and invalid inputs |

The original Java package path (`com.example.stockmarketpro`) remains unchanged
intentionally to minimize changes to class-project structure.

## How the forecast works

The latest 30 weekly observations are split chronologically into 24 training
and 6 validation observations. The regression fits price against observation
index. Validation MAE is measured against the six held-out prices. The naive
baseline predicts the last training price for each of the same six weeks,
so both models use the same information. After validation, the regression
is refitted on all 30 observations and forecasts 3, 5, or 10 future weeks.
Forecasts are educational; they do not account for oil markets, supply disruptions,
seasonality or local station prices, and have no confidence interval.

