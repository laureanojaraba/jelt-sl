# Changelog

## 1.1.0

### GitHub Copilot support
- `install.sh --for claude|copilot|all` (`install.ps1 -For …`). `copilot` installs into `.github/skills`, `.github/agents/*.agent.md` and `AGENTS.md`, with the paths and the context file adapted. `all` keeps the Claude layout, which Copilot in VS Code also reads.
- Skills no longer depend on the tool filling in the arguments placeholder: if it doesn't, they use what the user wrote after the command.

### Small changes without a story: `/dev quick`
- `/dev quick "<description>"` for refactors, tech debt, dependency updates, config and minor internal fixes. It skips the BA but keeps unit tests, code review and a light record (`TASK-001`, new `task` type, `jelt/tasks/`).
- A scope check comes first: anything that changes what the user sees or a story's AC is sent to the BA as a story, CR or bug instead (unless the user insists, which is recorded).
- Quick tasks are local only (not synced to Jira). Dev can ask QA to check one (`qa: yes` → QA inbox, `/qa approve|reject TASK-x`).

### BA working only in Jira
- New Jira label `jelt-new`: the BA creates an epic, story or bug in Jira, adds the label, and it comes in as a draft.
- `jira.mjs pull --inbox <file>`: writes the send-backs, new CRs and drift that still need a person as Markdown (for CI).
- `jira.mjs import --only-label <label>`: imports only the issues with that label.
- Scheduled sync: `templates/github/jelt-sync.yml` (GitHub Actions, hourly) pulls from Jira and opens or updates a pull request. Install it with `install.sh <project> --with-sync` (`-WithSync` on Windows).

### QA working only in Jira
- QA comments `/pass` or `/fail <what fails>` (also `/pasa`, `/falla`) on tickets with `qa-review`. `pull` applies it: story → `done` or `qa-rejected` with a new linked BUG; bug → `verified` or back to `in-progress`. One acknowledgement comment, and idempotent (safe from CI).
- `push` posts "Ready for QA" when an item enters QA; fixed bugs now get the `qa-review` label too.

### One sync command for everyone: `/sync`
- New skill `/sync`, for any role: pulls BA approvals and QA results, imports `jelt-new` tickets, pushes local changes, and walks the user through what needs a decision (send-backs, new CRs, columns moved by hand).
- New `jira.mjs sync [--json]`: pull → import → push in one step, with a plain summary (From Jira / To Jira / Needs a decision). Safe to run again.
- `/ba sync` and the `ba-sync` phase now follow `/sync`.

### Docs
- Guides by role in `docs/roles/`: BA-PO (no code or GitHub needed, Jira-only or with Claude), QA (including working without repository access) and DEV.

## 1.0.0

First public release of the kit. Built on top of the original `jelt-sl` skill (SDLC with BA review and Jira sync).

### Roles: BA/PO · Dev · QA
- New skills `/ba`, `/dev`, `/qa`, with English commands. Each one, with no arguments, shows that role's inbox.
- Each role only moves its own statuses. New `qa-rejected` status; `verifying` now means "with QA".
- Acceptance criteria carry typed `Verify:` lines: `[unit]` (Dev), `[integration]` / `[e2e]` (QA).
- `jelt.mjs hint --role ba|dev|qa [--area <area>]`: per-role inbox with the suggested command.

### Approval: Jira first, local fallback
- `/ba approve <ID> --local` records `approval: local`, `approved_by` and `approved_at`. The next `jira.mjs push` posts it as a comment on the ticket, once (`approval: local-synced`). Projects can start without Jira and migrate later.

### Any language, any project type
- `scripts/stack.mjs`: detects language, framework, project type (frontend / backend / fullstack / mobile) and per-area commands (install, build, lint, unit, integration, e2e, run). Supports PHP, Python, JS/TS, .NET, Java/Kotlin, Go, Ruby, Dart/Flutter, Rust, static sites, monorepos and embedded frontends (Laravel + Vue, Rails…). `--write` saves to `config.stack`; `--claude-md` generates the CLAUDE.md sections.
- `references/stacks.md`: which unit / integration / e2e tool to use in each language, and how to write `Verify:` lines.
- Stories get `areas` and `built`. Dev can build one area at a time (`/dev build HU-001 frontend`); `deliver` requires all of them. Jira tickets get `area-<area>` labels.

### Orchestration
- `jelt-sl` acts as the orchestrator and delegates to agents: `planner`, `implementer`, `test-runner`, `code-reviewer`, `story-writer` and `qa-engineer`.
- `references/orchestration.md`: orchestrator rules, phase → agent table and hand-off prompt templates.
- Only the orchestrator runs `jelt.mjs` / `jira.mjs`, and it creates files before delegating, so parallel agents never get duplicate IDs.

### English everywhere
- Skills, agents, templates, references and script messages are in English. Claude still answers in the language the user writes in.
- The original `/refinar` skill is now `/refine`.
- New projects use English folders (`epics`, `stories`, `changes`, `bugs`, `plans`, `test-specs`, `reviews`) and `language: en`. Projects created before 1.0 (no `dirs` in `config.json`) keep their Spanish folders automatically.
- ID prefixes (`EP`, `HU`, `CR`, `BUG`…) and the Jira description footer are unchanged, so already-synced issues are not rewritten. Jira comments accept `/approve` and `/changes` (and still `/aprobar` and `/cambios`).

### Prompting
- `/refine` and `docs/PROMPT-TEMPLATE.md` share the same template (GOAL / WHERE / DETAILS / CONSTRAINTS / DONE WHEN).

### Fixes to the original scripts
- `lib.mjs`: titles containing `:` and quotes gained extra backslashes on every save.
- `lib.mjs`: the closing quote was lost in values not fully wrapped in quotes.
- `jelt.mjs`: titles starting with `[` were read as lists. Front matter values are now quoted when needed.
- `lib.mjs`: `--key=value` truncated the value at the second `=` (e.g. `--jql="project = ABC"`).
- `jira.mjs`: a change request with only `--epic` was not linked in Jira.
- Agent `planner` could not write the PLAN file (no write tools). Fixed.
- `jelt.mjs new` and `jira.mjs import` create the target folder if it is missing.
- `stack.mjs` and `audit.mjs` give a clear error when the folder does not exist.
- Templates `bug.md` and `plan.md` rebuilt (they came empty). `plan.md` now has "Tasks by area" and "Shared contracts".

### Known limitations
- `jira.mjs` supports Jira Cloud only (not Server / Data Center).
- `jira.mjs` was tested against a mock Jira server, not a live instance.
