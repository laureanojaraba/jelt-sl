# Guide for Developers

You decide **how** things get built: plan, code, unit tests, code review and pull requests. The [full guide](../GUIDE.md) covers installation and setup; this page is your day-to-day.

## Your commands

| You type | What happens |
|---|---|
| `/dev` | Your pending work, in priority order: QA rejections → bugs → in progress → new |
| `/dev --area frontend` | Only your area (`frontend`, `backend`, `mobile`…) |
| `/dev plan HU-001` | Technical plan. You approve it before any code is written |
| `/dev build HU-001` | Unit tests first, then code (TDD). One agent per area, in parallel |
| `/dev build HU-001 backend` | Only your area. The plan defines the contract with the other areas |
| `/dev deliver HU-001` | Unit tests + build + lint, code review, PR proposal → hands over to QA |
| `/dev fix HU-001` | Fix what QA rejected (starts with a test that reproduces it) |
| `/dev fix BUG-003` | Fix a bug: root cause, regression test, fix |
| `/dev quick "<description>"` | Small change without a story (see below) |

Claude never commits, pushes or opens a PR without asking you.

## Small changes without a story: `/dev quick`

For work that doesn't change what the user sees or can do: a refactor, tech debt, a dependency update, configuration, a minor internal fix, docs.

```
/dev quick Extract the duplicated date-formatting code into a shared helper
```

Claude:
1. **Checks the scope.** If the change alters user-facing behavior or the AC of a story, it stops and suggests a story (`/ba`), a change request or a bug instead. If you insist, it continues and records why.
2. Creates a light record `TASK-001` (what, why, files, tests), so the change is still traceable.
3. Implements it with unit tests, runs the tests and the code review, and proposes the commit and PR.
4. Closes it as `done`. For risky shared code (auth, payments, data), it sends it to QA instead.

Quick tasks don't go to the BA or to Jira. `/dev quick TASK-001` resumes one in progress.

**No jelt-sl in the project at all?** Use `/feature <description>` and `/bugfix <error>`: same process (plan → code → tests → review) without stories or BA.

## Statuses you move

```
approved → planned → in-progress → verifying (QA)
qa-rejected → in-progress
bug: open → triaged → in-progress → fixed
quick task: in-progress → done   (or → verifying when QA should check it)
```

If Jira is on and `requireBaApproval` is `true`, Claude warns you before building a story the BA hasn't approved. Teams that don't want that gate set `"requireBaApproval": false` in `.jelt-sl/config.json`.

## When the BA works only in Jira

Run `/jelt-sl ba-sync` to bring in approvals, send-backs and change requests, or set up the [scheduled Jira sync](../GUIDE.md#scheduled-jira-sync) so it runs every hour and opens a pull request with the changes. After merging that PR, if it contains `jelt/jira-inbox.md`, run `/jelt-sl ba-sync` to turn the send-backs into change requests.

See also: [BA/PO guide](BA-PO.md) · [QA guide](QA.md) · [Command cheat sheet](../COMMANDS.md)
