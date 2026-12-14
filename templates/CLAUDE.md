# CLAUDE.md — Project context

> Every agent and skill reads this file.
> **With jelt-sl, the Stack, Commands and Repository map sections fill themselves in:** `/jelt-sl init` (or `node .claude/skills/jelt-sl/scripts/stack.mjs --claude-md`) detects the language, framework and commands of each area. Check whatever is left as TODO.

## Project
TODO: what the application does, in 2-3 lines.

## Stack
Project type: **TODO** (frontend | backend | fullstack | mobile)

| Area | Folder | Language | Framework |
|---|---|---|---|
| backend | TODO: e.g. `api` | TODO: e.g. PHP | TODO: e.g. Laravel 11 |
| frontend | TODO: e.g. `web` | TODO: e.g. TypeScript | TODO: e.g. React 18 |

## Commands
Run them from the directory shown for each area. **Unit = Dev · Integration and E2E = QA.**

### backend (run in `TODO`)
| Action | Command |
|---|---|
| Install | TODO: e.g. `composer install` |
| Build | TODO |
| Lint | TODO: e.g. `vendor/bin/pint --test` |
| Unit tests (Dev) | TODO: e.g. `php artisan test --testsuite=Unit` |
| Single unit test | TODO: e.g. `php artisan test --filter "<name>"` |
| Integration tests (QA) | TODO: e.g. `php artisan test --testsuite=Feature` |
| E2E tests (QA) | TODO: e.g. `php artisan dusk` |
| Run | TODO: e.g. `php artisan serve` |

### frontend (run in `TODO`)
| Action | Command |
|---|---|
| Install | TODO: e.g. `npm install` |
| Build | TODO: e.g. `npm run build` |
| Lint | TODO: e.g. `npm run lint` |
| Unit tests (Dev) | TODO: e.g. `npx vitest run` |
| Single unit test | TODO: e.g. `npx vitest run <file> -t "<name>"` |
| Integration tests (QA) | TODO |
| E2E tests (QA) | TODO: e.g. `npx playwright test` |
| Run | TODO: e.g. `npm run dev` |

## Repository map
Orchestrators use this map to split work between agents (and developers) without collisions.
| Area | Folders | Tests in |
|---|---|---|
| backend | TODO | TODO |
| frontend | TODO | TODO |
| shared | TODO: e.g. API contracts, types | — |

## Conventions
- TODO: style per language (e.g. PSR-12 in PHP, ESLint + Prettier in TS, PEP 8 in Python)
- TODO: error handling
- TODO: commits (e.g. Conventional Commits with the ID: `feat(HU-012): …`)
- All new code comes with tests. Test names include the ID and the AC (`HU-012 AC1 …`).

## Forbidden
- Committing, pushing or deploying unless the user asks.
- Touching production configuration or secrets (.env, appsettings.Production.json…).
- Adding new dependencies without mentioning it in the final summary.
