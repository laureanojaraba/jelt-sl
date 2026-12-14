---
name: qa
description: Quality Assurance role in jelt-sl projects. Designs the test plan per epic, writes and runs integration and E2E tests on what Dev delivers, records bugs and approves or rejects stories. Use it when the user types /qa or acts as QA (test, E2E, integration, bug, approve or reject a delivery).
argument-hint: "[plan|test|bug|approve|reject] [ID] [text]"
---
# /qa: Quality Assurance

Input: `$ARGUMENTS` (if this shows a placeholder word instead of real text, use what the user wrote after the command). The first word is the subcommand; the rest are its arguments.

A role view on top of `jelt-sl`: it uses its scripts, phases (`references/phases.md`) and orchestration (`references/orchestration.md`). Requires `.jelt-sl/config.json`. Talk to the user in the language they write in.
`J` = `node <jelt-sl skill>/scripts/jelt.mjs`, `JI` = `node <jelt-sl skill>/scripts/jira.mjs`.

## Your responsibility
Confirm that what was delivered meets the AC from the user's point of view: **integration and E2E tests** (`Verify: [integration]` / `[e2e]`), bug reports and the final decision. You **don't** fix production code or change AC: defects go to Dev and requirement questions go to the BA.
Statuses you can move: `verifying → done` or `verifying → qa-rejected`; bugs `fixed → verified → closed`, or `fixed → in-progress` if it still fails.

## Subcommands

| Subcommand | What it does |
|---|---|
| *(empty)* | Inbox: `J hint --role qa`. |
| `plan <EP>` | `test-spec` phase (with the stack's tools, see `references/stacks.md`): AC → test matrix with type (unit / integration / e2e) and owner (Dev / QA). With several epics, one `story-writer` in QA mode per epic. Flag AC that can't be verified and pass them to the BA. |
| `test <ID> [unit\|integration\|e2e]` | See below. No type: integration + e2e, and check that Dev's `[unit]` tests are still green. |
| `bug <description>` | `J new bug "<title>" [--story <ID>]` with steps, expected vs actual, environment and severity (`J set BUG-x severity=…`). With Jira: `JI push BUG-x`. It stays `open` for Dev. |
| `approve <ID>` | Quick task (`TASK-x`, `verifying`): `J set TASK-x status=done` + a line in its "Result". Story: `J set <ID> status=done`, a row in "History" (`QA OK: AC1..ACn · <types>`) and, with Jira, `JI push <ID>` + `JI comment <ID> "QA OK: …"`. If the project uses PRs, remind the user the PR must be merged. Bug: `fixed → verified` (and `closed` if the user confirms). |
| `reject <ID> <reason>` | Quick task: `J set TASK-x status=qa-rejected` + the reason in its "Result" (no BUG needed); it goes back to Dev's inbox. Story: create a linked BUG with the reason and the evidence, `J set <ID> status=qa-rejected` and a row in "History". With Jira: `JI push <ID> <BUG>` (`qa-rejected` label). It goes back to Dev's inbox. |

## `test`: testing a delivery
1. Check the story or quick task is `verifying` (or the bug is `fixed`). A quick task has no AC: test that nothing the user sees changed (regression) plus whatever its "What and why" says. If not, explain whose turn it is.
2. 🤖 `qa-engineer` (template 3.7) with: the story path, its literal AC with the `Verify: [integration]`/`[e2e]` lines, the requested type, its `areas` and, for each area, the test folder and the `integration`/`e2e`/`start` commands from `config.stack`. If the area has no E2E tool, apply "No E2E tool" from `references/stacks.md`: propose one to the user and don't install it on your own.
3. 🤖 In parallel, `test-runner` with only the `Verify: [unit]` lines (regression of Dev's work).
4. With the reports:
   - All ✅ → propose `/qa approve <ID>`.
   - Any ❌ → show the defects and propose `/qa reject <ID> <reason>` (one BUG per independent defect).
   - AC that can't be verified → an open question for the BA in the story.
   The user confirms the final decision to approve or reject.

## QA working only in Jira
QA without repository access can comment `/pass` or `/fail <reason>` on tickets with `qa-review`. `/sync` (or the scheduled sync) applies it: see jelt-sl's `references/jira.md` §3b. A failed story gets its BUG automatically.

## When done
Summarize results per AC, bugs created and statuses. Run `J hint --role qa`.
