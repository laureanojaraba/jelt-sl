---
name: bugfix
description: Diagnoses and fixes a bug with a rigorous process (reproduce → root cause → failing test → fix → verify). Use it when the user reports an error, failure, exception or incorrect behavior.
argument-hint: "<bug description, error or steps to reproduce>"
---
# Bugfix

Reported bug: $ARGUMENTS (if this shows a placeholder word instead of real text, use what the user wrote after the command)

Talk to the user in the language they write in.

## Step 0: jelt-sl project?
If `.jelt-sl/config.json` exists, use the `bug` phase of the `jelt-sl` skill (or `/qa bug` + `/dev fix`) to record the BUG with its ID, triage and statuses, and apply steps 1–5 of this skill inside it to investigate and fix.

## Step 1: Investigate
If the origin isn't obvious, launch 2 or 3 `Explore` agents IN PARALLEL, each with a different hypothesis or area of the code (e.g. "data layer", "API validation", "UI state"). Give each one the full bug description.

## Step 2: Root cause
With the results, determine the root cause (not the symptom). Explain it to the user in 2-4 lines, with file:line.
If there's more than one possible cause and you can't rule them out, ask before going on.

## Step 3: Reproducing test
Write a test that FAILS because of the bug. Run it and confirm it fails for the right reason.
(If the bug can't be covered by an automated test, explain why and describe the manual check.)

## Step 4: Minimal fix
Apply the smallest change that fixes the root cause. Don't refactor unrelated code.
Search (with Grep) whether the same faulty pattern exists elsewhere and report it.

## Step 5: Verify
1. Launch `test-runner`: the new test must pass and nothing else may break.
2. Launch `code-reviewer` on the diff.

## Step 6: Delivery
- **Root cause**
- **Fix** (files)
- **Test added**
- **Same pattern elsewhere** (if any)
- **Suggested commit message**
