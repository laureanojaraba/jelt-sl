---
name: dev
description: Developer role in jelt-sl projects. Plans and implements approved stories with TDD and unit tests, fixes bugs and QA rejections, makes small technical changes without a story (quick tasks), and hands work over to QA with a code review. Use it when the user types /dev or acts as a developer (implement, plan, fix, deliver, code).
argument-hint: "[plan|build|fix|deliver|quick] [ID] [area] | quick \"<description>\" | --area <area>"
---
# /dev: Developer

Input: `$ARGUMENTS` (if this shows a placeholder word instead of real text, use what the user wrote after the command). The first word is the subcommand; the rest are its arguments.

A role view on top of `jelt-sl`: it uses its scripts, phases (`references/phases.md`) and orchestration (`references/orchestration.md`, templates §3). Requires `.jelt-sl/config.json`. Talk to the user in the language they write in.
`J` = `node <jelt-sl skill>/scripts/jelt.mjs`, `JI` = `node <jelt-sl skill>/scripts/jira.mjs`.

## Your responsibility
How it gets built: code, **unit tests** (TDD with the `Verify: [unit]` lines), code review and branches/PRs. You **don't** change requirements or AC (if an AC is ambiguous or impossible, ask the BA and record it as an open question), and you **don't** write integration/E2E tests or mark a story as done: that's QA's job.
Statuses you can move: `approved → planned → in-progress → verifying` and `qa-rejected → in-progress`; bugs `open → triaged → in-progress → fixed`; quick tasks `in-progress → done` (or `→ verifying` when QA should check them).

**BA rule:** if `jira.enabled` and `requireBaApproval`, don't plan or implement stories that aren't `approved`. If the user insists, warn about the risk and record it in the history.

## Subcommands

| Subcommand | What it does |
|---|---|
| *(empty)* or `--area <area>` | Inbox: `J hint --role dev [--area <area>]`. Priority: QA rejections → bugs → in progress → new. With `--area frontend` (or `backend`, `mobile`…) you only see what touches that area: for teams with specialists. |
| `plan <ID>` | `plan` phase: `J new plan` → `planner` agent → show the plan → user approves → `J set <ID> status=planned "areas=[…]"` with the plan's areas (+ `JI push`). |
| `build <ID> [area]` | `implement` phase: branch `feat/<ID>-<slug>` from `git.integrationBranch`, `status=in-progress` (+ `JI push`) and TDD with the `Verify: [unit]` lines only. **No area:** one `implementer` per pending area, in parallel (full fullstack). **With an area** (`frontend`, `backend`…): only that one, so each specialist builds their part; if another area it depends on isn't in `built`, say so and use the plan's contract. When each area is finished, add it to `built` (`J set <ID> "built=[backend, frontend]"`). If the story has no plan, run `plan` first. |
| `fix <ID>` | **`qa-rejected` story:** read the linked BUG and QA's report, write the unit test that reproduces the failure, fix it and `deliver` again. **BUG:** `bug` phase (triage if `open`, root cause, regression test, fix) and `status=fixed` (+ `JI push`). |
| `deliver <ID>` | Hand over to QA (see below). |
| `quick "<description>"` · `quick <TASK>` | Small technical change without a story: refactor, tech debt, dependency update, config, minor fix, docs. See below. `quick <TASK>` resumes one that's in progress. |

## `deliver`: hand over to QA
0. Check that every one of the story's `areas` is in `built`. If one is missing, say which one and who must build it (`/dev build <ID> <area>`).
1. 🤖 `test-runner` with only the story's `Verify: [unit]` lines + build + lint **of each area** (commands from `config.stack.areas`). If it fails: fix and repeat (at most 3 rounds).
2. 🤖 `code-reviewer` on `git diff <integrationBranch>...HEAD`. Fix the 🔴 findings; list the pending 🟡 ones.
3. Propose the commit `feat(<ID>): …` and the PR against `git.integrationBranch`. Don't commit or push without the user's confirmation.
4. `J set <ID> status=verifying` (+ `JI push <ID>` → `qa-review` label, In Progress column) and a row in the "History": `Delivered to QA · unit OK · review <verdict>`.
5. Summarize what QA must test: AC, test data, how to start the environment.

## `quick`: small changes without a story
For work that doesn't change what the user sees or can do. It skips the BA (no story, no approval) but keeps tests, review and a trace.

1. **Scope check first.** It's a quick task only if ALL of these hold:
   - no new or changed user-facing behavior (screens, flows, API responses clients rely on, messages, permissions);
   - it doesn't change the AC of any story;
   - it's small and low-risk (one sitting, no data migration users would notice).

   If one fails, stop and say why, and propose the right path: a story (`/ba new` or `/ba stories <EP>`), a CR on an approved story (`/ba change <ID>`) or a bug (`/qa bug`). If the user insists, continue, but write `Scope: user insisted — <reason>` in the task's "Result".
2. `J new task "<title>" [--story <ID>]` and fill in "What and why", `kind` (refactor | tech | fix | chore | docs) and `areas` (`J set TASK-x kind=… "areas=[…]"`).
3. Branch `chore/<TASK>-<slug>` (or `fix/…`, `refactor/…`) from `git.integrationBranch`. No `planner` for a single area; for 2+ areas, a short plan in the task itself (no PLAN file).
4. Implement with unit tests. For a refactor, the existing tests must stay green; add tests only where coverage is missing for the code you touch.
5. 🤖 `test-runner` (unit + build + lint of the touched areas) and 🤖 `code-reviewer` on the diff. Same rules as `deliver` (at most 3 fix rounds).
6. Propose the commit `chore(<TASK>): …` (`refactor(…)`, `fix(…)`…) and the PR. Don't commit or push without the user's confirmation.
7. Close it: `J set TASK-x status=done` and fill in "Result". If it touches risky shared code (auth, payments, data) or the user asks, set `qa=yes status=verifying` instead: it goes to the QA inbox.

Quick tasks are local only: they are not pushed to Jira. If the team wants them on the board, create the ticket by hand and put its key in `jira:`.

## Stack
Each area's commands are in `config.stack.areas` and CLAUDE.md. To write unit tests in a specific language, follow jelt-sl's `references/stacks.md`. Give each `implementer` the commands of ITS area.

## When done
Summarize IDs, statuses, branch/PR and what goes to QA (`/qa`). Run `J hint --role dev`.
