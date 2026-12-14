# Jira integration

## Contents
1. Setup · 2. How each artifact is represented · 3. Guide for the BA · 3b. QA in Jira · 4. Feedback loop · 4b. Board columns · 4c. Scheduled sync · 5. Common errors

## 1. Setup

**Requirements (the user does this; don't automate it):**
1. An Atlassian account. A **personal** email is safer for small teams: a corporate email can end up as an account managed by the company.
2. A **team-managed Scrum** project with a short key (for example `FUT`). The Free plan allows up to 10 users.
3. An API token, created at https://id.atlassian.com/manage-profile/security/api-tokens.
4. The BA invited to the project with their own email.

Only **Jira Cloud** is supported (`*.atlassian.net`); Jira Server / Data Center is not.

**In the repo:**
1. Copy `.jelt-sl/.env.example` to `.jelt-sl/.env` and ask the user to fill in `JIRA_API_TOKEN` **themselves**. Don't ask them to paste the token in the chat. The `.env` is already in `.gitignore`.
2. In `.jelt-sl/config.json` set `jira.enabled: true`, `jira.projectKey` and `jira.baseUrl`.
3. Run `node <skill>/scripts/jira.mjs check`. It shows whether the configured issue types exist. If one is missing (for example `Bug` in some projects), set `jira.issueTypes` to a type that does exist.
4. If the board statuses have other names (for example "Por hacer", "En curso", "Listo"), adjust `jira.statuses`.

## 2. How each artifact is represented

| Local | Jira | Notes |
|---|---|---|
| Epic `EP-001` | `Epic` issue | Summary `[EP-001] title` |
| Story `HU-001` | `Story`, child of its epic (`parent`) | The description includes the AC |
| Bug `BUG-001` | `Bug` | |
| CR `CR-001` | `Task` with the `change-request` label | |

- Every issue carries the `jelt-sl` label and its local ID, plus `area-<area>` labels when the story has areas.
- The repo is the source of truth. If the BA edits the description in Jira, the next `push` overwrites it. That's why the BA must give feedback **in comments**, not by editing the description.
- `push` only updates issues whose content changed (hash stored in `jira_hash`).

## 3. Guide for the BA

Share it with the BA as is or adapted:

> **How to review tickets**
> - Tickets waiting for your review have the **`ba-review`** label. Filter: `labels = ba-review`.
> - **Approve:** write a comment starting with **`/approve`**. You can also remove `ba-review` and add `ba-approved`.
> - **Send back with feedback:** write a comment **`/changes <what needs to change and why>`**. You can also write a normal comment, remove `ba-review` and add `ba-changes`. Don't edit the description: it gets overwritten on the next sync.
> - Changed your mind? Write another command: the last one in the review round counts.
> - **Ask for new work:** create the Epic, Story or Bug as usual and add the **`jelt-new`** label. It comes in as a draft, and the team sends it back to you for review with its acceptance criteria.
> - **Change something already approved:** create a *Task* with the **`change-request`** label and describe the change and its reason.
> - When the team processes your feedback you'll see a `[jelt-sl] CR-xxx: ...` comment and the `in-rework` label. When the ticket comes back with `ba-review`, it already includes your changes.

The Spanish forms `/aprobar` and `/cambios` are accepted too.

The full, non-technical version for the BA is `docs/roles/BA-PO.md` in the kit.

Tip: create a Jira filter or view "Waiting for BA" with `project = <KEY> AND labels = ba-review`.

Every time a story enters review, `push --review` posts a `[jelt-sl] Sent for review...` comment. `pull` only reads commands written after the last `[jelt-sl]` comment, so commands from earlier rounds are not processed again. When applying an `/approve`, `pull` changes the labels in Jira and confirms with a comment.

Story points are sent to the "Story point estimate" (or "Story Points") field; its id is detected once and stored in `state.json`.

Labels are used instead of statuses because they work without touching the Jira workflow, which on the Free plan requires manual setup. If the user prefers "BA Review" or "Changes Requested" columns on the board, they can create them and keep using the labels as the sync signal.

**Local approval:** if the BA can't access Jira, they can approve locally (`/ba approve <ID> --local`). The story gets `approval: local`; the next `push` posts "Approved locally by …" on the ticket once and sets `approval: local-synced`.

## 3b. QA in Jira

For QA without repository access. When a story becomes `verifying` (or a bug `fixed`), `push` adds `qa-review` and posts `[jelt-sl] Ready for QA. Reply with a comment: /pass or /fail <what fails>`. That comment starts the QA round.

`pull` reads the last `/pass` or `/fail` of the round (also `/pasa`, `/falla`), only while the local item is still waiting for QA:
- `/pass`: story → `done`, bug → `verified`.
- `/fail <reason>`: story → `qa-rejected` plus a new `BUG` linked to it (severity high, QA's text as the actual result); bug → `in-progress`, no new bug.
- A row in "History" with the author, and one acknowledgement comment `(jelt-sl) QA result recorded…`. It doesn't start with `[jelt-sl]`, so it doesn't open a new round.
- The JSON result has `qaPassed` and `qaFailed`. Jira labels are corrected by the next `push`, from the new local status: run `push` for those items (and the new BUG) after `pull`.

Running `pull` again, or from CI before the PR is merged, gives the same result: same BUG ID, no second acknowledgement. This doesn't replace automated integration/E2E tests: tell the user when an item passed in Jira but its `[integration]`/`[e2e]` Verify lines were never run.

## 4. Feedback loop

```
draft ──push --review──▶ ba-review ──BA: /approve──▶ approved ──▶ plan/implement
                            │
                            └──BA: /changes + comment──▶ changes-requested
                                    │  pull → CR → ack (in-rework)
                                    ▼
                               refine (edit the story) ──push --review──▶ ba-review
```

## 4b. Board columns

`push` moves each issue to the column that matches its local status (names in `jira.statuses`), every time the issue is created or changes:

| Local status | Column |
|---|---|
| `in-progress`, `verifying`, `qa-rejected` · bug `fixed` · CR `accepted`, `refined` | `statuses.inProgress` |
| `done`, `cancelled` · bug `verified`, `closed` · CR `rejected` | `statuses.done` |
| everything else (`draft`, `ba-review`, `approved`, `planned`, `changes-requested`, bug `open`/`triaged`, CR `proposed`) | `statuses.todo` |

QA statuses also get labels: `qa-review` while the story is `verifying`, and `qa-rejected` when QA sends it back.

- `push --columns` also checks the column of issues without content changes.
- `pull` reports columns moved by hand in Jira under `drift`. It doesn't fix them on its own, because it can't know which side is right.
- `transition` is still available to move a column by hand.

## 4c. Scheduled sync (BA working only in Jira)

`templates/github/jelt-sync.yml` (installed with `install.sh <project> --with-sync`) runs every hour in GitHub Actions:
1. `jira.mjs pull --inbox <docsDir>/jira-inbox.md`: applies approvals; send-backs, new CRs and drift are written to the inbox file (removed when nothing is pending; no timestamps, so an unchanged inbox gives no diff).
2. `jira.mjs import --only-label jelt-new --no-label`: brings in the issues the BA labeled `jelt-new` as drafts. `--no-label` because the IDs are only final once the PR is merged; the next `push` adds the `jelt-sl` labels.
3. If anything changed, it commits to the `jelt-sl/jira-sync` branch and opens or updates a PR.

Both commands are idempotent until a developer acts: send-backs stay in the inbox until `ack`, new CRs until a local CR has their key. When a merged PR brings `jira-inbox.md`, run `ba-sync` as usual: `pull` returns the same items as JSON and the next scheduled run removes the file.

## 5. Common errors

| Error | Cause | Fix |
|---|---|---|
| 401 | Wrong token or email | Check `.jelt-sl/.env` |
| 404 on the project | Misspelled key or no permissions | Check `jira.projectKey` and that the user is a member |
| 400 `issuetype` | The type doesn't exist in the project | Adjust `jira.issueTypes` (see `check`) |
| 400 `parent` | Old project without the `parent` hierarchy | The script retries without a parent and warns |
| `no transition to ...` | Different status name | Use one of the listed names and update `jira.statuses` |
