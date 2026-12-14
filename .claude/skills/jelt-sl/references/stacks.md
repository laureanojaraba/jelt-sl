# Guía por stack: pruebas, líneas Verify y convenciones

`stack.mjs` detecta el stack y sus comandos. Esta guía dice **qué herramienta usar para cada tipo de prueba** en cada lenguaje, dónde van los tests y cómo escribir las líneas `Verify:`. Úsala para rellenar lo que `stack.mjs` marque como "sin detectar" y cuando un agente necesite escribir pruebas en un stack que no conoce.

Regla común: **`[unit]` = Dev**, rápido y sin red ni base de datos real. **`[integration]` y `[e2e]` = QA**: integración contra la API o la base de datos real o de prueba; E2E contra la aplicación levantada, desde el navegador o el cliente.

Las líneas Verify se escriben con el comando de "un test" de la sección de cada stack, filtrando por el nombre del AC. Por eso **los nombres de los tests incluyen el ID y el AC**: `HU-012 AC1 rechaza tarjeta vencida`.

## Contenido
PHP · Python · JavaScript/TypeScript (backend) · Frontend (React, Vue, Angular, Svelte) · Fullstack JS (Next, Nuxt, SvelteKit) · .NET · Java/Kotlin · Go · Ruby · Dart/Flutter · Rust · Móvil nativo · Sin herramienta de E2E

---

## PHP
| Tipo | Laravel | Symfony | PHP sin framework |
|---|---|---|---|
| unit | Pest o PHPUnit en `tests/Unit` | PHPUnit en `tests/Unit` | PHPUnit / Pest |
| integration | `tests/Feature` (HTTP + BD con `RefreshDatabase`) | `WebTestCase` en `tests/Functional` | PHPUnit + BD de prueba |
| e2e | Laravel Dusk (`tests/Browser`) o Playwright | Panther o Playwright | Playwright |
```
- Verify: [unit] php artisan test --filter "HU-012 AC1"
- Verify: [integration] php artisan test --testsuite=Feature --filter "HU-012 AC1"
- Verify: [e2e] php artisan dusk --filter "HU-012 AC1"
```
Convenciones: PSR-12 (Pint / PHP-CS-Fixer), análisis estático con PHPStan o Larastan, factories para los datos de prueba, `.env.testing` para la base de datos de pruebas.

## Python
| Tipo | Django | FastAPI / Flask | Librería |
|---|---|---|---|
| unit | pytest (+ pytest-django) en `tests/unit` | pytest en `tests/unit` | pytest |
| integration | `client` de pytest-django + BD de prueba, `tests/integration` | `TestClient` / `test_client()` + BD de prueba | — |
| e2e | pytest-playwright (`live_server`) en `tests/e2e` | pytest-playwright contra uvicorn | — |
```
- Verify: [unit] pytest tests/unit -k "hu_012 and ac1"
- Verify: [integration] pytest tests/integration -k "hu_012 and ac1"
- Verify: [e2e] pytest tests/e2e -k "hu_012 and ac1"
```
Los nombres de test van en snake_case (`test_hu_012_ac1_rechaza_tarjeta_vencida`). Con `uv`, `poetry` o `pipenv`, antepón `uv run` / `poetry run` / `pipenv run`. Lint con Ruff; tipos con mypy o pyright si el proyecto los usa.

## JavaScript / TypeScript (backend: Node, NestJS, Express, Fastify)
| Tipo | Herramienta |
|---|---|
| unit | Vitest o Jest (`*.spec.ts` junto al código o en `test/unit`) |
| integration | Supertest + Vitest/Jest contra la app (`test/integration`, `*.int.spec.ts`); NestJS: `test/*.e2e-spec.ts` |
| e2e | Playwright o Newman/Postman contra la API levantada |
```
- Verify: [unit] npx vitest run src/payments -t "HU-012 AC1"
- Verify: [integration] npx vitest run test/integration -t "HU-012 AC1"
```

## Frontend (React, Vue, Angular, Svelte)
| Tipo | React / Vue / Svelte | Angular |
|---|---|---|
| unit | Vitest o Jest + Testing Library (componentes, hooks, stores) | Jasmine/Karma o Jest (`*.spec.ts`) |
| integration | Testing Library con la API simulada (MSW) | `TestBed` con `HttpClientTestingModule` |
| e2e | Playwright o Cypress | Playwright o Cypress |
```
- Verify: [unit] npx vitest run src/components/Checkout -t "HU-012 AC1"
- Verify: [integration] npx vitest run src/features/checkout -t "HU-012 AC1 (MSW)"
- Verify: [e2e] npx playwright test e2e/checkout.spec.ts -g "HU-012 AC1"
```
En la UI, el criterio de aceptación se comprueba desde lo que ve el usuario: busca elementos por rol o por texto (`getByRole`, `getByText`), no por clases CSS. Accesibilidad básica: etiquetas en formularios y navegación con teclado si el AC lo implica.

## Fullstack JS (Next.js, Nuxt, Remix, SvelteKit)
Una sola carpeta con dos áreas lógicas. En el plan, sepáralas por carpetas: **backend** = `app/api`, `server/`, `src/lib/server`, acciones del servidor; **frontend** = `app/(rutas)`, `components/`, `pages/`. Unit con Vitest/Jest y E2E con Playwright. Integration: rutas de API con Supertest o `fetch` contra el servidor de prueba.

## .NET (ASP.NET Core, Blazor)
| Tipo | Herramienta |
|---|---|
| unit | xUnit / NUnit / MSTest en `tests/<Proyecto>.UnitTests` |
| integration | `WebApplicationFactory` (Microsoft.AspNetCore.Mvc.Testing) + Testcontainers o SQLite, `[Trait("Category","Integration")]` |
| e2e | Microsoft.Playwright (`[Trait("Category","E2E")]`) o Playwright JS |
```
- Verify: [unit] dotnet test --filter "FullyQualifiedName~HU012_AC1"
- Verify: [integration] dotnet test --filter "Category=Integration&FullyQualifiedName~HU012_AC1"
```
Los métodos de test siguen `HU012_AC1_RechazaTarjetaVencida`. Blazor: bUnit para componentes.

## Java / Kotlin (Spring Boot, Quarkus, Micronaut)
| Tipo | Herramienta |
|---|---|
| unit | JUnit 5 + Mockito/MockK (`src/test/java`, sufijo `Test`) |
| integration | `@SpringBootTest` / `@WebMvcTest` + Testcontainers, sufijo `IT` (Maven Failsafe → `mvn verify`) |
| e2e | Playwright for Java, Selenium o RestAssured contra la app levantada |
```
- Verify: [unit] ./mvnw test -Dtest=PaymentServiceTest#hu012_ac1*
- Verify: [integration] ./mvnw verify -Dit.test=CheckoutIT#hu012_ac1*
```
Con Gradle: `./gradlew test --tests "*PaymentServiceTest.hu012_ac1*"`.

## Go
| Tipo | Herramienta |
|---|---|
| unit | `testing` + testify, tablas de casos, `go test -short` |
| integration | Tests con `testing.Short()` → `t.Skip()`, o build tag `//go:build integration`; Testcontainers-go |
| e2e | `net/http/httptest` contra el servidor real, o Playwright/Newman |
```
- Verify: [unit] go test ./internal/payment -run TestHU012_AC1 -short
- Verify: [integration] go test -tags=integration ./... -run TestHU012_AC1
```

## Ruby (Rails, Sinatra)
| Tipo | RSpec | Minitest (Rails por defecto) |
|---|---|---|
| unit | `spec/models`, `spec/services` | `test/models` |
| integration | `spec/requests` | `test/integration` |
| e2e | `spec/system` (Capybara + Cuprite/Selenium) | `test/system` (`bin/rails test:system`) |
```
- Verify: [unit] bundle exec rspec spec/services/payment_spec.rb -e "HU-012 AC1"
- Verify: [e2e] bundle exec rspec spec/system/checkout_spec.rb -e "HU-012 AC1"
```

## Dart / Flutter
| Tipo | Herramienta |
|---|---|
| unit | `flutter test` (`test/`) con mocktail |
| integration | widget tests (`testWidgets`) con dependencias simuladas |
| e2e | `integration_test/` (`flutter test integration_test`) o Patrol |
```
- Verify: [unit] flutter test test/payment_test.dart --name "HU-012 AC1"
- Verify: [e2e] flutter test integration_test/checkout_test.dart --name "HU-012 AC1"
```

## Rust
Unit en `#[cfg(test)] mod tests` dentro del archivo (`cargo test --lib`). Integration en `tests/*.rs` (`cargo test --test <nombre>`). E2E contra el binario levantado (reqwest) o Playwright.

## Móvil nativo (Android / iOS)
- Android: unit con JUnit (`./gradlew testDebugUnitTest`); E2E con Espresso o Compose UI Test (`./gradlew connectedAndroidTest`, necesita emulador).
- iOS: XCTest (`xcodebuild test -scheme <App> -destination 'platform=iOS Simulator,name=iPhone 15'`), UI con XCUITest. Solo en macOS.

## Sin herramienta de E2E
Si el proyecto no tiene herramienta de E2E, QA **no la instala por su cuenta**: propone una al usuario (Playwright es la opción más transversal, porque funciona con cualquier backend que sirva una web) y, mientras tanto, describe en la historia una verificación manual con pasos y resultado esperado:
```
- Verify: [e2e] MANUAL — 1) Iniciar sesión como cliente 2) Pagar con tarjeta 4000…0069 3) Ver "Tarjeta vencida"
```
