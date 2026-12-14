# Orchestrating jelt-sl with subagents

jelt-sl works as the **orchestrator**: it runs the process, the statuses and Jira. The heavy work (investigating, implementing, testing, reviewing) is delegated to subagents with their own context. That keeps the main conversation free of code dumps and lets independent parts move forward in parallel.

Read this before the first delegating phase of the session.

## Contents
1. Orchestrator rules · 2. Which agent each phase uses · 3. Hand-off prompts · 4. Parallel batches · 5. Without agents

---

## 1. Orchestrator rules (mandatory)

1. **Only the orchestrator runs `jelt.mjs` and `jira.mjs`.** Subagents don't change statuses or talk to Jira: they edit code or documents and return a report. This prevents duplicate IDs (`new` works out the next ID by reading the disk, so two agents at once would get the same one) and inconsistent statuses.
2. **Create artifacts before delegating.** If several agents are going to write stories or plans, run all the `jelt.mjs new` commands one by one first, and give each agent the path of the file it must fill in.
3. **Subagents can't see this conversation.** Every hand-off prompt must include everything needed: artifact paths, the relevant text (AC, plan, contracts), the agent's area and what it must not touch. Use the templates in §3.
4. **No overlapping areas.** Two agents working in parallel never edit the same file. Split by the "Repository map" in CLAUDE.md or by artifact.
5. **The orchestrator decides and records.** With the reports, the orchestrator updates statuses (`jelt.mjs set`), the artifacts' history and Jira.
6. **Capped loops.** Verify → fix runs at most 3 rounds. After that, stop and explain to the user what is failing.
7. **Human checkpoints stay in place:** BA approval (`requireBaApproval`), the user's approval of the plan, and decisions on ambiguous CRs.

## 2. Which agent each phase uses

| Phase | Agent(s) | Parallel | The orchestrator |
|---|---|---|---|
| `audit` | `Explore` × module (large repos only) | Yes | Runs `audit.mjs`, splits the modules and writes the Interpretation |
| brownfield `prd` | `Explore` × module | Yes | Interviews, confirms with the user and writes the PRD |
| `story` (several epics) | `story-writer` × epic | Yes | Creates the files with `new` first; checks INVEST and Verify |
| `test-spec` | `story-writer` × epic (QA mode) | Yes | Creates the QA files first |
| `plan` | `planner` | — (1 per story) | Creates the PLAN file, gets the user's approval and runs `set planned` |
| `implement` | `implementer` × plan area | Yes | Branch, statuses, Jira and resolving "pending outside my area" |
| `verify` / `/dev deliver` | `test-runner` (`[unit]` only) + `code-reviewer` | Yes | `set verifying` and hand-off to QA |
| `/qa test` | `qa-engineer` (`[integration]`/`[e2e]`) + `test-runner` (`[unit]` regression) | Yes | Proposes approve or reject; the user decides |
| `review` | `code-reviewer` (no context from the implementation) | — | Creates the REV, the verdict and the bugs or stories for 🔴 findings |
| `bug` | `Explore` × hypothesis → `implementer` | Yes (hypotheses) | Triage, regression test, statuses |
| `ba-sync`, `cr`, `refine`, `reconcile`, `init`, `ba-review` | — (not delegated) | — | These are decision and status phases: the orchestrator does them |

The `planner`, `implementer`, `test-runner`, `code-reviewer`, `story-writer` and `qa-engineer` agents live in `.claude/agents/`. `Explore` is a built-in Claude Code agent.

## 3. Hand-off prompts

Copy the template, replace the `<...>` with real content (not with references to "the above") and launch the agent.

### 3.1 story-writer (one epic)
```
jelt-sl project. Document language: <config.language>.
Your epic: <EP-xxx> — <title>. File: <EP path>.
Context: read <prd.md path>, <personas.md path> and the epic file.
Files already created that you must FILL IN (don't create others; don't change id/status/jira in the front matter):
- <HU-xxx>: <path> — <planned title>
- <HU-yyy>: <path> — <planned title>
Test commands per area (for the Verify lines): <commands from config.stack / CLAUDE.md>.
If the epic needs more stories than the ones created, DON'T create them: propose them in your report.
```

### 3.2 planner (one story)
```
jelt-sl project. Plan story <HU-xxx> (status: <status>).
Story: <path>. Read it in full: the AC and Verify lines are the contract.
Technical context: <trd.md path> and CLAUDE.md.
Plan file already created that you must FILL IN following its template: <PLAN-xxx path>.
Rules: one TDD step per AC; split by areas with no shared files; explicit shared contracts.
Don't edit any other file.
```

### 3.3 implementer (one area)
```
jelt-sl project. Story <HU-xxx> on branch <feat/HU-xxx-slug> (already created, don't switch branches).
Your AREA: <name>. You may only modify: <folders/files>.
Other agents are working in parallel on: <other areas and their folders>. Don't touch them.
Your area's commands (from CLAUDE.md): unit <…> · single test <…> · lint <…>.
Plan task (copied from PLAN-xxx):
<paste the whole "Area: <name>" section>
Shared contracts (follow them to the letter):
<paste the whole section>
AC covered by your area, with their Verify lines:
<paste the AC>
Method: TDD per AC with the [unit] lines (red → green → refactor). Don't commit. Don't run jelt.mjs or jira.mjs.
```

### 3.4 test-runner (verify)
```
jelt-sl project. Verify story <HU-xxx>.
Run IN ORDER these Verify lines (one per AC), only of type <[unit] | all>, and report each one separately:
- AC1: <command>
- AC2: <command>
Then run the affected suite: <command or scope>, plus build and lint of each area.
Add an "AC | Verify | Result" table to your report.
```

### 3.5 code-reviewer (epic review)
```
jelt-sl project. Review epic <EP-xxx> as an independent reviewer: you took no part in the implementation.
Diff to review: <git diff <integrationBranch>...HEAD | list of commits | list of PRs>.
Stories of the epic (read their AC): <HU paths>.
Besides your checklist, fill in the AC coverage: for each story, which AC have a test that really checks what they say.
```

### 3.6 Explore (audit, brownfield prd or bug hypothesis)
```
Investigate ONLY <module/folder | hypothesis>. Don't edit anything.
Question: <what I need to know>.
Return: facts with file:line, no general opinions; at most <N> lines.
```

### 3.7 qa-engineer (testing a delivery)
```
jelt-sl project. Test story <HU-xxx> (status: verifying), delivered by Dev on branch <branch>.
Story: <path>. Literal AC with their [integration]/[e2e] Verify lines:
<paste the AC>
Requested test type: <integration | e2e | both>.
Story areas and, for each one, test folder, tool and commands (from CLAUDE.md): <…>.
How to start the environment and the test data (from Dev's delivery): <…>.
Don't modify production code. Report defects with steps to reproduce.
```

## 4. Parallel batches

- **Stories for several epics** (`story`): one `story-writer` per epic, all in the same message.
- **Plans for several stories** (`plan`): one `planner` per story, in parallel. They're read-only except for their own PLAN file.
- **Implementing several stories at once:** only if they're independent (no shared files) and the user asks for it. Each story needs its own branch, so each one goes in its own **git worktree**:
  ```
  git worktree add ../<repo>-HU-001 -b feat/HU-001-<slug> <integrationBranch>
  ```
  Launch the `implementer` agents giving each one the absolute path of its worktree. If your Claude Code version can isolate a subagent in a worktree, you can use that option. The orchestrator keeps managing statuses and Jira from the main repo. When done, `git worktree remove` each worktree.

## 5. Without agents

If `.claude/agents/` doesn't have the agents in the table, or the user prefers not to delegate, run the phase yourself following `phases.md`. The process and the statuses are the same; only who does the work changes.
