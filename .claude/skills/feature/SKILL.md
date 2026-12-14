---
name: feature
description: Implements a complete feature with the team process (plan → parallel implementation → tests → review). Use it when the user asks to create, add or build a new feature in a project that doesn't use jelt-sl.
argument-hint: "<feature description>"
---
# Feature: full process

Request: $ARGUMENTS (if this shows a placeholder word instead of real text, use what the user wrote after the command)

Talk to the user in the language they write in.

IMPORTANT: subagents DON'T see this conversation. Every time you launch one, give it EVERYTHING it needs: the request, the approved plan (or its part of it), the shared contracts and its assigned area.

## Step 0a: jelt-sl project?
If `.jelt-sl/config.json` exists, DON'T follow this skill: use the `jelt-sl` skill (or the `/ba` → `/dev` → `/qa` roles). The request goes in as a new story (`story` phase), or as a `cr` if it changes something already approved, and it's implemented with the `plan` → `implement` → `verify` phases. That keeps the BA approval and traceability. If it's only a small technical change with no user-facing effect (refactor, dependency, config), use `/dev quick` instead. Tell the user in one line.

## Step 0b: Is the request clear?
If the goal or the done criteria are missing and can't be worked out from the code, ask at most 3 concrete questions and wait for the answer. If it's clear, go on.

## Step 1: Plan
Launch the `planner` agent with the full request.
Show the user a summary of the plan (areas, files, contracts, risks) and WAIT for approval or adjustments. Don't implement without approval.

## Step 2: Parallel implementation
For each plan area that can run in parallel, launch an `implementer` agent AT THE SAME TIME (in the same message), giving each one:
- the original request,
- its "Tasks by area" section of the plan, copied in full,
- the complete "Shared contracts",
- the list of files or folders it may touch (its area), the commands of its area (from CLAUDE.md), and the warning that other agents are working on the other areas.
Areas that depend on others are launched after those are finished.
If an implementer reports "Pending outside my area", resolve it yourself or assign it to that area's implementer.

## Step 3: Verification (loop, at most 3 rounds)
1. Launch `test-runner`.
2. If it comes back ❌ RED: fix the failures (yourself if they're small, or with an `implementer` for that area) and go back to 1.
3. If it's still red after 3 rounds: stop and explain to the user what fails and why.

## Step 4: Review
Launch `code-reviewer`. Fix the 🔴 findings. Fix the 🟡 ones if they're simple; otherwise leave them listed.
If you fixed anything, run `test-runner` once more.

## Step 5: Delivery
Reply to the user with:
- **What was done** (per area, 1-2 lines each)
- **Files** changed
- **Tests:** final result
- **Review:** verdict and pending findings
- **Decisions and new dependencies** to keep in mind
- **Suggested commit message** (don't commit unless asked)
