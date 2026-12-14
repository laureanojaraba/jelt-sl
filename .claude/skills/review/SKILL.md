---
name: review
description: Full review of the current changes or of a branch (tests + code review in parallel) with a final verdict. Use it when the user asks to review changes, validate a branch or check whether something is ready to commit or open a PR.
argument-hint: "[base branch, default main]"
---
# Review

Scope: $ARGUMENTS (if this shows a placeholder word instead of real text, use what the user wrote after the command) (if empty: uncommitted changes; if a branch: `git diff <branch>...HEAD`)

Talk to the user in the language they write in.

1. Get the list of changed files for the given scope.
2. Launch IN PARALLEL (in the same message):
   - `test-runner`, with the given scope,
   - `code-reviewer`, telling it exactly which diff to review.
3. Combine the results and reply:

### Verdict: ✅ READY | ❌ NOT READY
### Blockers
(test failures + 🔴 findings)
### Recommended
(🟡 findings)
### Next step
(what to do to become READY)

Don't edit files unless the user asks after seeing the verdict.
