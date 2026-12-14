# jelt-sl phases — detailed instructions

`J` = `node <skill>/scripts/jelt.mjs`, `JI` = `node <skill>/scripts/jira.mjs`, `JA` = `node <skill>/scripts/audit.mjs`.

🤖 marks the steps that are delegated to subagents. The hand-off prompts are in `orchestration.md` §3. Remember: only the orchestrator runs `J` and `JI`.

## Contents
0. audit · 1. init · 1b. jira-import · 2. prd · 3. trd · 4. personas · 5. epic · 6. story · 7. ba-review · 8. ba-sync · 9. cr / refine · 10. bug · 11. test-spec · 12. plan · 13. implement · 14. verify · 15. review · 16. reconcile

---

## 0. audit (existing repos)
1. `JA . --out jelt/audit-<YYYY-MM-DD>.md`. It's read-only and doesn't need `init`. With `--json` the output can be processed.
2. 🤖 In large repos (more than 3 modules or areas), launch one `Explore` per module in parallel (template 3.6) to confirm risks and hotspots in the actual code, not just in the metrics.
3. Read the report and complete the **Interpretation** section:
   - **Risks:** no tests in critical modules, no CI, committed `.env` files with possible secrets, very old dependencies, huge files.
   - **Hotspots:** the most changed and largest files are candidates for refactoring and for more tests before touching them.
   - **Detected conventions:** style, test runner and available scripts. The `Verify:` lines will use that runner.
   - Prioritized **recommendations**. High-severity ones are proposed as bugs or technical stories, but don't create them without confirmation.
4. Also run `stack.mjs` (without `--write` if there's no `init` yet) and include the detected stack in the Interpretation.
5. Share the summary with the user. The audit feeds the brownfield PRD and TRD.

## 1b. jira-import (projects with existing tickets)
1. `JI import --dry-run` lists what would be imported: project issues without the `jelt-sl` label, excluding subtasks and CRs. To narrow it down use `--jql "<JQL>"`, for example `project = ABC AND sprint in openSprints()`.
2. Confirm the scope with the user. Importing hundreds of old tickets is rarely worth it; the usual choice is the active backlog.
3. `JI import`: creates epics, stories and bugs with their local ID. It maps the status by category (to do → `draft`, in progress → `in-progress`, done → `done`) and links stories to their epic. It labels the Jira issues with `jelt-sl` and their ID; with `--no-label` nothing is written to Jira.
4. Imported items keep their original description and **don't overwrite Jira** until they're edited locally.
5. **Refine what was imported:** prioritize what is in progress or coming next. Rewrite each artifact into the jelt-sl format (story, Given/When/Then AC, `Verify:`) keeping the "Original description" and adding a row to the history. Then `JI push <IDs> --review` so the BA validates the new wording. Note that the Jira summary will get the `[ID]` prefix.

## 1. init
1. `J init --name "<name>" [--lang en] [--profile standard|lite]` at the repo root. Ask the user which language the project documents should be written in. If there's no git repo, suggest `git init`.
2. **Stack:** `node <skill>/scripts/stack.mjs --write`. Show the user what was detected (project type, areas and commands) and ask about anything reported as "not detected" or that looks wrong (use `references/stacks.md` to propose values). Then run `stack.mjs --claude-md` and **merge** its output into CLAUDE.md (Stack, Commands and Repository map sections), keeping whatever the user already had. In a new project without code, ask for the type (frontend, backend, fullstack or mobile) and the stack chosen in the TRD, and fill in CLAUDE.md with the commands from `references/stacks.md`.
3. Ask whether Jira will be used. If so, follow the "Setup" section of `references/jira.md`.
4. Finish with `J hint`.

## 2. prd
**Greenfield (interview).** `J new prd "<product name>"` and interview in short rounds:
1. Problem, target users, why now.
2. Must-have MVP features versus nice-to-haves (MoSCoW).
3. Data sources and external integrations, with their costs and limits.
4. Non-functional requirements: platforms, performance, language, authentication.
5. Success metrics and what is out of scope.

If the user provides references (example sites, competitors), review them and propose concrete features instead of asking in the abstract. Flag obvious legal risks (scraping, data licenses) as risks in the PRD.

**Brownfield.** Start from the audit (phase 0). Read the code (routes, models, screens, tests) and write the PRD of what the system *does*. Mark with `(inferred)` anything not backed by tests. 🤖 In large repos, launch one `Explore` per module in parallel to extract routes, models and business rules with file:line, and write the PRD yourself from their reports. Do it module by module: one feature section per module, confirming with the user before moving on. End with an "Upcoming changes" section with what the user wants to build; that is what will become epics.

When done, leave `status: draft`. The PRD doesn't go to Jira: the BA reviews the epics and stories, which are their units of work. If the user wants the BA to see the PRD, upload it as a comment or attachment on the first epic.

## 3. trd
`J new trd "<name>"`. Based on the PRD:
- Propose the stack with a justification tied to the requirements. If there are reasonable alternatives, recommend one and record it as an ADR.
- For each external integration, document authentication, limits, caching strategy and what happens if it fails.
- Include a mermaid architecture diagram.
- Define the test strategy: tools, test types and how the `Verify:` lines are run.

## 4. personas
`J new personas "<name>"`. Between 2 and 4 brief personas. Include the BA or the administrator only if they have features of their own.

## 5. epic
For each functional area of the PRD: `J new epic "<title>"` and fill in goal, scope and criteria. An MVP usually has 3 to 8 epics. Order them by dependency and value (`priority: high|medium|low`).

## 6. story
`J new story "<title>" --epic EP-001`. Rules:
- "As a / I want / so that" format, with a real persona.
- Between 2 and 5 AC in **Given / When / Then** format. Each AC carries typed `Verify:` lines with the command or test that will check it: `[unit]` (Dev) and `[integration]` or `[e2e]` (QA), for example `Verify: [unit] npm test -- favorites.spec.ts -t "HU-001 AC1"`. If the test doesn't exist yet, write the path and name it will have.
- The `Verify:` lines use the commands of the matching area in `config.stack` (or CLAUDE.md) and follow `references/stacks.md` for that language.
- It must be INVEST: if it doesn't fit in one implementation session, split it.
- Estimate `points` (1, 2, 3, 5, 8). A story of 8 or more should almost always be split.

🤖 **Several epics at once:**
1. Agree with the user on the list of stories per epic (titles only).
2. Create ALL the files sequentially: `J new story "<title>" --epic EP-xxx`, one per story.
3. Launch one `story-writer` per epic in parallel (template 3.1) with the paths of its stories.
4. Review the reports: apply the proposed splits (create the new files yourself) and gather the open questions for the user.

## 7. ba-review
1. Check that the stories have complete AC (the BA mainly reviews the AC).
2. `JI push <IDs...> --review` (or `JI push --all --review`). Epics are pushed before their stories so they can be linked.
3. Explain to the user what the BA will see and remind them of the conventions in `references/jira.md` § "Guide for the BA".

## 8. ba-sync (`/sync`)
The `sync` skill is the entry point for every role. `JI sync --json` runs pull → import (`jelt-new`) → push and returns `pulled`, `imported`, `pushed` and `decide` (`changes`, `newCRs`, `drift`). `JI pull` alone returns these lists:
   - `approved`: already marked as `approved` locally. Just report them.
   - `changes`: send-backs with the BA's comments. For each one:
     a. `J new cr "<summary of the change>" --story <ID>` (or `--epic`).
     b. Fill in "Original feedback" with the literal text and its author, and `source: <KEY>`.
     c. Write the "Interpretation" in verifiable terms. If the feedback is ambiguous, ask the user before applying it.
     d. `JI ack <KEY> --cr <CR-xxx>` to let the BA know it was received.
   - `newCRs`: new requests the BA created with the `change-request` label. Create a CR with `J new cr`, set `jira: <KEY>` with `J set` and assess its impact.
   - `drift`: issues whose Jira column doesn't match their local status (someone moved it by hand). Ask the user which one is right: if Jira, update the local status with `J set`; if local, `JI push <IDs> --columns`.
Then continue with **refine** to apply the CRs.

## 9. cr / refine
- **cr:** record a change requested outside Jira (by the user, the customer or the team itself while implementing) with `J new cr "<title>" [--story|--epic]`. If the change alters already-approved requirements, send it to the BA with `JI push CR-xxx --review`: once approved it becomes `accepted`, and then it's applied with **refine**.
- **refine:** for each CR in `proposed` or `accepted`:
  1. Analyze its impact on the PRD, epics, stories, code already written and tests.
  2. Decide with the user: accept, reject (with a reason) or split.
  3. If accepted, edit the affected artifacts and add a row to the "History" of each one citing the CR. If the change is large, create new stories instead of bloating the existing ones.
  4. Modified stories go back to `draft` and, with Jira, to **ba-review** (`JI push <IDs> --review`). Set the CR to `refined` and, once the BA approves, to `done`.
  5. If the story was already implemented, create the rework tasks (new plan) instead of rewriting the history.

## 10. bug
- `J new bug "<title>" [--story HU-001]` with the steps to reproduce and the severity.
- **Triage:** confirm it reproduces and decide severity and priority, then `J set BUG-xxx status=triaged`. Push it to Jira with `JI push BUG-xxx`.
- 🤖 **Investigation:** if the cause isn't obvious, launch 2 or 3 `Explore` agents in parallel, one per hypothesis or layer (template 3.6). Write the root cause in the BUG before fixing.
- **Fix:** first a failing test that reproduces the bug, then the fix (with an `implementer` if it touches a specific area). Verify with the `test-runner`. Fill in the root cause and the `Verify:` line, and move it to `fixed`. After verification, to `verified`.

## 11. test-spec
Per epic: `J new testspec "<title>" --epic EP-001`. 🤖 With several epics, create all the QA files first and launch one `story-writer` in QA mode per epic. Fill in the matrix with one row per AC of each story, with the test type (unit, integration, e2e) and the concrete test. Spot AC that can't be tested and propose rewording them.

## 12. plan
Only for `approved` stories, or `draft` if there is no BA gate. `J new plan "<title>" --story HU-001`:
- 🤖 Launch the `planner` (template 3.2) to fill in the PLAN: files, TDD steps (one test per AC), **tasks by area** with no shared files, and shared contracts.
- Review the plan: every AC has its step and the areas don't overlap. Show it to the user and wait for approval.
- Set the story to `planned` with its areas: `J set HU-001 status=planned "areas=[backend, frontend]"` (area names are the ones in `config.stack.areas`).
- With several approved stories, you can launch one `planner` per story in parallel (create the PLAN files first).
- With Jira: `JI push HU-001` (syncs labels and column).

## 13. implement
0. If the project uses git, create the branch `feat/HU-001-<slug>` (or `fix/BUG-001-<slug>`) from the config's `git.integrationBranch`, up to date with the remote. Don't work directly on environment branches (`git.branches`).
1. `J set HU-001 status=in-progress`. With Jira: `JI push HU-001`, which moves the column to "In Progress" automatically.
2. 🤖 Launch **in parallel** one `implementer` per plan area that doesn't depend on another (template 3.3), giving each one its section of the plan, the shared contracts and its AC with their Verify lines. Dependent areas are launched once the ones they need are finished. If the plan has a single area, a single `implementer`.
3. With the reports: resolve anything "pending outside my area" (yourself or with that area's implementer). If someone deviated from the plan, update the PLAN and explain why in its history. Code conventions are the ones in CLAUDE.md and the existing code.
4. When done, `J set HU-001 status=verifying` and move on to **verify**.
5. If the user uses git, propose one commit per story, with the ID in the message (`feat(HU-001): ...`). Open the PR against `git.integrationBranch`. Promotion between environments (for example `develop → staging → main`) is the user's decision: propose it, don't do it on your own.
6. After a story's PR is merged, delete its branch (on GitHub: `gh pr merge --delete-branch` or the repo option "Automatically delete head branches"). Locally: switch to the base branch, `git pull`, `git fetch --prune` and `git branch -d <branch>`. Never delete environment branches (`git.branches`). If the repo deletes branches automatically, those branches must be protected against deletion.

## 14. verify
Verification has two halves, one per role:
- **Dev (`/dev deliver`):** `Verify: [unit]` lines + build + lint + `code-reviewer` → `status=verifying`.
- **QA (`/qa test` → `/qa approve` or `/qa reject`):** 🤖 `qa-engineer` with the `[integration]`/`[e2e]` lines (template 3.7) + `[unit]` regression → `done`, or `qa-rejected` with a linked BUG.

If `verify` is called directly (without roles), do both halves in a row:
1. 🤖 Launch the `test-runner` (template 3.4) with all the story's `Verify:` lines and the scope of the affected suite.
2. Mark in the story which AC passed. If any fails: `J set HU-001 status=in-progress`, fix it with the affected area's `implementer` and verify again. At most 3 rounds; if it still fails, stop and explain the failure to the user.
3. If they all pass: `J set HU-001 status=done`. With Jira: `JI push HU-001` (moves the column to "Done") and `JI comment HU-001 "Verified: AC1..ACn OK. Commit <sha>"`. If the project uses PRs (`git.integrationBranch`), leave the story in `verifying` until its PR is merged, then move it to `done`.

## 15. review
When every story of an epic is `done`: `J new review "<title>" --epic EP-001`.
- Review the epic's diff: correctness, security (secrets, input validation), AC coverage and technical debt.
- 🤖 Always delegate the review to the `code-reviewer` (template 3.5): it has no context from the implementation, and the author shouldn't review their own work. Copy its findings table and AC coverage into the REV.
- For each high-severity finding, create a bug or a story.
- Verdict `approved`: set the epic to `done`. Verdict `changes-needed`: leave the epic open.

## 16. reconcile
- `J status --json` and compare with reality: `done` stories without tests, code without a story, statuses that differ from Jira's (`JI pull`).
- Propose the fixes to the user before applying them.
