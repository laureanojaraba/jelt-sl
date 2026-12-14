---
name: sync
description: Syncs a jelt-sl project with Jira in both directions, for any role (BA/PO, Dev or QA). Brings in BA approvals and send-backs, QA /pass and /fail results and new tickets labeled jelt-new; pushes local changes; and walks the user through what needs a decision. Use it when the user types /sync or asks to sync, update or refresh from Jira, or asks "what's new in Jira?".
argument-hint: "[--dry-run]"
---
# /sync: one command for everyone

Input: `$ARGUMENTS` (if this shows a placeholder word instead of real text, use what the user wrote after the command).

Any role can run it: BA/PO, Dev or QA. Talk to the user in the language they write in, in plain words: they may not be a developer. Requires `.jelt-sl/config.json`.
`J` = `node <jelt-sl skill>/scripts/jelt.mjs`, `JI` = `node <jelt-sl skill>/scripts/jira.mjs`.

## 0. Before syncing
- **No Jira** (`jira.enabled` is false or the `.jelt-sl/.env` credentials are missing): say so in one line, show `J status`, and explain that Jira is optional (setup: jelt-sl's `references/jira.md` §1). Never ask for the token in the chat. Stop here.
- **Scheduled sync PR open:** if the project uses the scheduled sync and there is an open pull request from the `jelt-sl/jira-sync` branch, recommend merging it first. Syncing locally before that can create the same imported items twice with different IDs. Continue only if the user agrees.
- `--dry-run`: preview without changing anything. Don't run `sync` or `pull`: they write to Jira. Show `J status` and `JI import --only-label jelt-new --dry-run` (new tickets that would come in), and say that a real `/sync` also applies BA and QA decisions. Stop here.

## 1. Sync
Run `JI sync --json`. It does, in order:
1. **Pull:** applies BA approvals (`/approve`) and QA results (`/pass`, `/fail` → a story gets `qa-rejected` plus a new BUG).
2. **Import:** brings in new Jira issues labeled `jelt-new` as drafts.
3. **Push:** sends local changes to Jira: statuses, labels, new bugs, local approvals.

It never applies what needs judgment. That comes back in `decide`.

## 2. What needs a decision (`decide`)
Go through each list. Explain each item in one plain sentence and propose the action; the user confirms.

| List | What it is | What to do (details in jelt-sl's `references/phases.md` §8) |
|---|---|---|
| `changes` | The BA sent a ticket back with `/changes` | Create a CR: `J new cr "<summary>" --story <ID>`, copy the BA's literal text, write the interpretation, then `JI ack <KEY> --cr <CR>`. If the feedback is ambiguous, ask before interpreting |
| `newCRs` | The BA created a Task with `change-request` | `J new cr "<summary>"` + `J set <CR> jira=<KEY>`, with the impact on stories and code |
| `drift` | Someone moved a ticket to another column by hand | Ask which is right. Jira → `J set <ID> status=<status>`. Local → `JI push <ID> --columns`. Moving to "Done" without QA is a warning sign: say so |

**Who decides:** turning a BA send-back into a CR is recording, so any role can do it. Changing scope (applying the CR to the stories) is the BA's job (`/ba change`), and accepting a column moved to Done is QA's. If the user isn't that role, create the CR, leave it `proposed`, and tell them who has to act.

After creating CRs or changing statuses, run `JI push <IDs>` so Jira reflects them.

## 3. Summary
End with a short summary in this order:
1. **From Jira:** approved, passed or failed by QA (with the new BUG), new items.
2. **To Jira:** what was created or updated.
3. **Decisions:** what was done, and what is still waiting and for whom.
4. **Next step for the user's role:** `J hint --role <ba|dev|qa>`. If the role isn't clear, ask once or show all three inboxes briefly.

If the sync changed files under the docs folder, propose a commit (`chore(jelt): sync with Jira`). Don't commit or push without the user's confirmation. A BA or QA who doesn't use git can ask a developer to do it: tell them which files changed.

## Errors
- 401: wrong email or token in `.jelt-sl/.env`. 404: wrong project key or no access. Network error: Jira unreachable; local work keeps going and `/sync` can be run later.
- Everything in `JI sync` can be run again safely: a second run doesn't duplicate bugs, comments or imports.
