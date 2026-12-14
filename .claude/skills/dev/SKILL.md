---
name: dev
description: Developer role in jelt-sl projects. Plans and implements approved stories with TDD and unit tests, fixes bugs and QA rejections, and hands work over to QA with a code review. Use it when the user types /dev or acts as a developer (implement, plan, fix, deliver, code).
argument-hint: "[plan|build|fix|deliver] [ID] [area] | --area <area>"
---
# /dev: Developer

Input: `$ARGUMENTS`. The first word is the subcommand; the rest are its arguments.

A role view on top of `jelt-sl`: it uses its scripts, phases (`references/phases.md`) and orchestration (`references/orchestration.md`, templates §3). Requires `.jelt-sl/config.json`. Talk to the user in the language they write in.
`J` = `node <jelt-sl skill>/scripts/jelt.mjs`, `JI` = `node <jelt-sl skill>/scripts/jira.mjs`.

## Your responsibility
How it gets built: code, **unit tests** (TDD with the `Verify: [unit]` lines), code review and branches/PRs. You **don't** change requirements or AC (if an AC is ambiguous or impossible, ask the BA and record it as an open question), and you **don't** write integration/E2E tests or mark a story as done: that's QA's job.
Statuses you can move: `approved → planned → in-progress → verifying` and `qa-rejected → in-progress`; bugs `open → triaged → in-progress → fixed`.

**BA rule:** if `jira.enabled` and `requireBaApproval`, don't plan or implement stories that aren't `approved`. If the user insists, warn about the risk and record it in the history.

## Subcommands

| Subcommand | What it does |
|---|---|
| *(empty)* or `--area <area>` | Inbox: `J hint --role dev [--area <area>]`. Priority: QA rejections → bugs → in progress → new. With `--area frontend` (or `backend`, `mobile`…) you only see what touches that area: for teams with specialists. |
| `plan <ID>` | `plan` phase: `J new plan` → `planner` agent → show the plan → user approves → `J set <ID> status=planned "areas=[…]"` with the plan's areas (+ `JI push`). |
| `build <ID> [area]` | `implement` phase: branch `feat/<ID>-<slug>` from `git.integrationBranch`, `status=in-progress` (+ `JI push`) and TDD with the `Verify: [unit]` lines only. **No area:** one `implementer` per pending area, in parallel (full fullstack). **With an area** (`frontend`, `backend`…): only that one, so each specialist builds their part; if another area it depends on isn't in `built`, say so and use the plan's contract. When each area is finished, add it to `built` (`J set <ID> "built=[backend, frontend]"`). If the story has no plan, run `plan` first. |
| `fix <ID>` | **`qa-rejected` story:** read the linked BUG and QA's report, write the unit test that reproduces the failure, fix it and `deliver` again. **BUG:** `bug` phase (triage if `open`, root cause, regression test, fix) and `status=fixed` (+ `JI push`). |
| `deliver <ID>` | Hand over to QA (see below). |

## `deliver`: hand over to QA
0. Check that every one of the story's `areas` is in `built`. If one is missing, say which one and who must build it (`/dev build <ID> <area>`).
1. 🤖 `test-runner` with only the story's `Verify: [unit]` lines + build + lint **of each area** (commands from `config.stack.areas`). If it fails: fix and repeat (at most 3 rounds).
2. 🤖 `code-reviewer` on `git diff <integrationBranch>...HEAD`. Fix the 🔴 findings; list the pending 🟡 ones.
3. Propose the commit `feat(<ID>): …` and the PR against `git.integrationBranch`. Don't commit or push without the user's confirmation.
4. `J set <ID> status=verifying` (+ `JI push <ID>` → `qa-review` label, In Progress column) and a row in the "History": `Delivered to QA · unit OK · review <verdict>`.
5. Summarize what QA must test: AC, test data, how to start the environment.

## Stack
Each area's commands are in `config.stack.areas` and CLAUDE.md. To write unit tests in a specific language, follow jelt-sl's `references/stacks.md`. Give each `implementer` the commands of ITS area.

## When done
Summarize IDs, statuses, branch/PR and what goes to QA (`/qa`). Run `J hint --role dev`.
