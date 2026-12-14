# Command cheat sheet

> Type these commands in the Claude Code chat (VS Code or terminal).
> **Tip:** your role on its own (`/ba`, `/dev`, `/qa`) shows what you have pending and which command to use next.

## BA / Product Owner: what gets built

| Command | What it does |
|---|---|
| `/ba` | Show my pending work |
| `/ba new <idea>` | Start: customer need → PRD or epic |
| `/ba stories EP-001` | Write user stories with acceptance criteria |
| `/ba review HU-001 HU-002` | Send stories for review (Jira) |
| `/ba approve HU-001` | Approve (with Jira: comment `/approve` on the ticket) |
| `/ba approve HU-001 --local` | Approve without Jira (synced later) |
| `/ba reject HU-001 <reason>` | Send back with feedback |
| `/ba change <text>` | Change something already approved |
| `/ba sync` | Same as `/sync` |
| `/ba status` | Progress by epic |

## Dev: how it gets built

| Command | What it does |
|---|---|
| `/dev` | Show my pending work |
| `/dev --area frontend` | Only my area (`frontend`, `backend`, `mobile`…) |
| `/dev plan HU-001` | Technical plan (you approve it before coding) |
| `/dev build HU-001` | Build everything (fullstack) with unit tests |
| `/dev build HU-001 backend` | Build only my area |
| `/dev fix HU-001` | Fix what QA rejected |
| `/dev fix BUG-003` | Fix a bug |
| `/dev deliver HU-001` | Tests + code review + PR → hand over to QA |
| `/dev quick "<description>"` | Small technical change without a story (refactor, deps, config) |
| `/dev quick TASK-001` | Resume a quick task |

## QA: check that it works

| Command | What it does |
|---|---|
| `/qa` | Show my pending work |
| `/qa plan EP-001` | Test plan for an epic |
| `/qa test HU-001` | Test it (integration + E2E) |
| `/qa test HU-001 e2e` | E2E only (or `integration`) |
| `/qa bug <description>` | Report a bug |
| `/qa approve HU-001` | Approve → done |
| `/qa reject HU-001 <reason>` | Reject → back to Dev |

## Everyone

| Command | What it does |
|---|---|
| `/refine <idea>` | Turn a loose idea into a clear request ([template](PROMPT-TEMPLATE.md)) |
| `/sync` | Sync with Jira, both ways (any role) |
| `/jelt-sl` | Project status and next step |
| `/jelt-sl init` | Enable the skill in a project (once) |
| `/jelt-sl audit` | Analyze an existing project |
| `/review` | Quick review of the current changes |

## BA in Jira (no Claude or GitHub needed)

| In Jira | Effect |
|---|---|
| Comment `/approve` | Approves the ticket |
| Comment `/changes <what to change>` | Sends it back with feedback |
| New ticket + label `jelt-new` | Brings new work in (epic, story or bug) |
| New Task + label `change-request` | Asks for a change to something approved |

## QA in Jira (no repository needed)

| In Jira, on a ticket with `qa-review` | Effect |
|---|---|
| Comment `/pass` | Story done / bug confirmed fixed |
| Comment `/fail <what fails>` | Back to Dev (a bug is created for stories) |

## The flow in one line

```
/ba new → /ba stories → /ba approve → /dev plan → /dev build → /dev deliver → /qa test → /qa approve ✔
                                                       ▲                                  │
                                                       └──────── /dev fix ◀── /qa reject ─┘
```

## Story statuses

| Status | Meaning | Whose turn |
|---|---|---|
| `draft` | Being written | BA |
| `ba-review` | Waiting for approval | BA |
| `approved` | Approved, ready to build | Dev |
| `planned` / `in-progress` | Planned / being built | Dev |
| `verifying` | Delivered, being tested | QA |
| `qa-rejected` | QA found problems | Dev |
| `done` | Finished ✔ | — |

## IDs

`EP` epic · `HU` user story · `BUG` bug · `CR` change request · `TASK` quick task · `PLAN` plan · `QA` test spec · `REV` review

## Terminal (optional, from the project root)

```bash
node .claude/skills/jelt-sl/scripts/jelt.mjs hint --role dev
```

```bash
node .claude/skills/jelt-sl/scripts/stack.mjs
```

```bash
node .claude/skills/jelt-sl/scripts/jira.mjs check
```

```bash
bash jelt-sl/install.sh /path/to/your-project --with-sync
```

The first shows a role's pending work, the second the detected stack, the third checks the Jira connection, and the last installs the kit with the scheduled Jira sync.
