# Stack guide: tests, Verify lines and conventions

`stack.mjs` detects the stack and its commands. This guide says **which tool to use for each test type** in each language, where tests live and how to write the `Verify:` lines. Use it to fill in whatever `stack.mjs` reports as "not detected", and whenever an agent needs to write tests in a stack it doesn't know.

Common rule: **`[unit]` = Dev**, fast and with no real network or database. **`[integration]` and `[e2e]` = QA**: integration against the real or test API/database; E2E against the running application, from the browser or the client.

Verify lines are written with each stack's "single test" command, filtering by the AC name. That's why **test names include the ID and the AC**: `HU-012 AC1 rejects expired card`.

## Contents
PHP · Python · JavaScript/TypeScript (backend) · Frontend (React, Vue, Angular, Svelte) · Fullstack JS (Next, Nuxt, SvelteKit) · .NET · Java/Kotlin · Go · Ruby · Dart/Flutter · Rust · Native mobile · No E2E tool

---

## PHP
| Type | Laravel | Symfony | Plain PHP |
|---|---|---|---|
| unit | Pest or PHPUnit in `tests/Unit` | PHPUnit in `tests/Unit` | PHPUnit / Pest |
| integration | `tests/Feature` (HTTP + DB with `RefreshDatabase`) | `WebTestCase` in `tests/Functional` | PHPUnit + test DB |
| e2e | Laravel Dusk (`tests/Browser`) or Playwright | Panther or Playwright | Playwright |
```
- Verify: [unit] php artisan test --filter "HU-012 AC1"
- Verify: [integration] php artisan test --testsuite=Feature --filter "HU-012 AC1"
- Verify: [e2e] php artisan dusk --filter "HU-012 AC1"
```
Conventions: PSR-12 (Pint / PHP-CS-Fixer), static analysis with PHPStan or Larastan, factories for test data, `.env.testing` for the test database.

## Python
| Type | Django | FastAPI / Flask | Library |
|---|---|---|---|
| unit | pytest (+ pytest-django) in `tests/unit` | pytest in `tests/unit` | pytest |
| integration | pytest-django `client` + test DB, `tests/integration` | `TestClient` / `test_client()` + test DB | — |
| e2e | pytest-playwright (`live_server`) in `tests/e2e` | pytest-playwright against uvicorn | — |
```
- Verify: [unit] pytest tests/unit -k "hu_012 and ac1"
- Verify: [integration] pytest tests/integration -k "hu_012 and ac1"
- Verify: [e2e] pytest tests/e2e -k "hu_012 and ac1"
```
Test names are snake_case (`test_hu_012_ac1_rejects_expired_card`). With `uv`, `poetry` or `pipenv`, prefix `uv run` / `poetry run` / `pipenv run`. Lint with Ruff; types with mypy or pyright if the project uses them.

## JavaScript / TypeScript (backend: Node, NestJS, Express, Fastify)
| Type | Tool |
|---|---|
| unit | Vitest or Jest (`*.spec.ts` next to the code or in `test/unit`) |
| integration | Supertest + Vitest/Jest against the app (`test/integration`, `*.int.spec.ts`); NestJS: `test/*.e2e-spec.ts` |
| e2e | Playwright or Newman/Postman against the running API |
```
- Verify: [unit] npx vitest run src/payments -t "HU-012 AC1"
- Verify: [integration] npx vitest run test/integration -t "HU-012 AC1"
```

## Frontend (React, Vue, Angular, Svelte)
| Type | React / Vue / Svelte | Angular |
|---|---|---|
| unit | Vitest or Jest + Testing Library (components, hooks, stores) | Jasmine/Karma or Jest (`*.spec.ts`) |
| integration | Testing Library with a mocked API (MSW) | `TestBed` with `HttpClientTestingModule` |
| e2e | Playwright or Cypress | Playwright or Cypress |
```
- Verify: [unit] npx vitest run src/components/Checkout -t "HU-012 AC1"
- Verify: [integration] npx vitest run src/features/checkout -t "HU-012 AC1 (MSW)"
- Verify: [e2e] npx playwright test e2e/checkout.spec.ts -g "HU-012 AC1"
```
In the UI, the acceptance criterion is checked from what the user sees: find elements by role or text (`getByRole`, `getByText`), not by CSS classes. Basic accessibility: labels on forms and keyboard navigation if the AC implies it.

## Fullstack JS (Next.js, Nuxt, Remix, SvelteKit)
One folder with two logical areas. In the plan, split them by folder: **backend** = `app/api`, `server/`, `src/lib/server`, server actions; **frontend** = `app/(routes)`, `components/`, `pages/`. Unit with Vitest/Jest and E2E with Playwright. Integration: API routes with Supertest or `fetch` against the test server.

## .NET (ASP.NET Core, Blazor)
| Type | Tool |
|---|---|
| unit | xUnit / NUnit / MSTest in `tests/<Project>.UnitTests` |
| integration | `WebApplicationFactory` (Microsoft.AspNetCore.Mvc.Testing) + Testcontainers or SQLite, `[Trait("Category","Integration")]` |
| e2e | Microsoft.Playwright (`[Trait("Category","E2E")]`) or Playwright JS |
```
- Verify: [unit] dotnet test --filter "FullyQualifiedName~HU012_AC1"
- Verify: [integration] dotnet test --filter "Category=Integration&FullyQualifiedName~HU012_AC1"
```
Test methods follow `HU012_AC1_RejectsExpiredCard`. Blazor: bUnit for components.

## Java / Kotlin (Spring Boot, Quarkus, Micronaut)
| Type | Tool |
|---|---|
| unit | JUnit 5 + Mockito/MockK (`src/test/java`, `Test` suffix) |
| integration | `@SpringBootTest` / `@WebMvcTest` + Testcontainers, `IT` suffix (Maven Failsafe → `mvn verify`) |
| e2e | Playwright for Java, Selenium or RestAssured against the running app |
```
- Verify: [unit] ./mvnw test -Dtest=PaymentServiceTest#hu012_ac1*
- Verify: [integration] ./mvnw verify -Dit.test=CheckoutIT#hu012_ac1*
```
With Gradle: `./gradlew test --tests "*PaymentServiceTest.hu012_ac1*"`.

## Go
| Type | Tool |
|---|---|
| unit | `testing` + testify, table-driven cases, `go test -short` |
| integration | Tests with `testing.Short()` → `t.Skip()`, or a `//go:build integration` build tag; Testcontainers-go |
| e2e | `net/http/httptest` against the real server, or Playwright/Newman |
```
- Verify: [unit] go test ./internal/payment -run TestHU012_AC1 -short
- Verify: [integration] go test -tags=integration ./... -run TestHU012_AC1
```

## Ruby (Rails, Sinatra)
| Type | RSpec | Minitest (Rails default) |
|---|---|---|
| unit | `spec/models`, `spec/services` | `test/models` |
| integration | `spec/requests` | `test/integration` |
| e2e | `spec/system` (Capybara + Cuprite/Selenium) | `test/system` (`bin/rails test:system`) |
```
- Verify: [unit] bundle exec rspec spec/services/payment_spec.rb -e "HU-012 AC1"
- Verify: [e2e] bundle exec rspec spec/system/checkout_spec.rb -e "HU-012 AC1"
```

## Dart / Flutter
| Type | Tool |
|---|---|
| unit | `flutter test` (`test/`) with mocktail |
| integration | widget tests (`testWidgets`) with mocked dependencies |
| e2e | `integration_test/` (`flutter test integration_test`) or Patrol |
```
- Verify: [unit] flutter test test/payment_test.dart --name "HU-012 AC1"
- Verify: [e2e] flutter test integration_test/checkout_test.dart --name "HU-012 AC1"
```

## Rust
Unit in `#[cfg(test)] mod tests` inside the file (`cargo test --lib`). Integration in `tests/*.rs` (`cargo test --test <name>`). E2E against the running binary (reqwest) or Playwright.

## Native mobile (Android / iOS)
- Android: unit with JUnit (`./gradlew testDebugUnitTest`); E2E with Espresso or Compose UI Test (`./gradlew connectedAndroidTest`, needs an emulator).
- iOS: XCTest (`xcodebuild test -scheme <App> -destination 'platform=iOS Simulator,name=iPhone 15'`), UI with XCUITest. macOS only.

## No E2E tool
If the project has no E2E tool, QA **doesn't install one on its own**: it proposes one to the user (Playwright is the most cross-cutting option, since it works with any backend that serves a web app) and, in the meantime, describes a manual check in the story with steps and the expected result:
```
- Verify: [e2e] MANUAL — 1) Log in as a customer 2) Pay with card 4000…0069 3) See "Card expired"
```
