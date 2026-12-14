# User guide

This guide takes you from zero to your first finished story. Looking for a single command? See the [command cheat sheet](COMMANDS.md).

## Contents
1. [What it is](#1-what-it-is) · 2. [What you need](#2-what-you-need) · 3. [Install](#3-install) · 4. [Enable it in a project](#4-enable-it-in-a-project) · 5. [Your day-to-day by role](#5-your-day-to-day-by-role) · 6. [Jira (optional)](#6-jira-optional) · 7. [Troubleshooting](#7-troubleshooting)

---

## 1. What it is

A set of Claude Code commands that organizes the team's work into **three roles**:

| Role | Command | Responsible for |
|---|---|---|
| **BA / Product Owner** | `/ba` | What the customer needs: requirements, user stories, acceptance criteria |
| **Developer** | `/dev` | Code, unit tests and code review |
| **QA** | `/qa` | Integration and E2E tests; approve or reject |

A story moves from one role to the next, like an assembly line:

```
 BA writes and approves  →  Dev builds and delivers  →  QA tests and approves  →  ✔ Done
                               ▲                            │
                               └──── if it fails, back ─────┘
```

Everything is saved as documents in your project's `jelt/` folder (and in Jira, if you use it). That's why each person can work on their own, at their own pace.

It works with projects in **any language** (PHP, Python, JavaScript/TypeScript, C#/.NET, Java, Go, Ruby, Flutter…) and of any type: frontend, backend, fullstack or mobile.

## 2. What you need

| You need | How to check |
|---|---|
| **Claude Code** (VS Code extension or terminal), **or GitHub Copilot** in Agent mode (see [Using GitHub Copilot](#using-github-copilot)) | Type `/` in the chat and you'll see the command list |
| **Node.js 18 or later**, on your machine only (your project doesn't need it) | `node --version` → `v18` or higher. If missing: [nodejs.org](https://nodejs.org) |
| **Git** (recommended) | `git --version` |
| **Jira Cloud** (optional) | See [section 6](#6-jira-optional) |

## 3. Install

Pick **one** option:

**A. In a project** (the team shares it through git). Recommended to start.

macOS / Linux:
```bash
git clone https://github.com/laureanojaraba/jelt-sl.git
```
```bash
bash jelt-sl/install.sh /path/to/your-project
```

Windows (PowerShell):
```powershell
git clone https://github.com/laureanojaraba/jelt-sl.git
```
```powershell
powershell -ExecutionPolicy Bypass -File jelt-sl\install.ps1 C:\path\to\your-project
```

**B. For you, in all your projects:** same, but pass `--user` instead of a path. It installs into your personal `~/.claude/` folder.

**C. By hand:** copy the kit's `.claude/` folder to your project root, and `templates/CLAUDE.md` to the root as `CLAUDE.md`. (For Copilot, use the installer: it adapts the paths.)

Then **restart Claude Code** (close and reopen VS Code) so it picks up the new commands.

### Using GitHub Copilot

The kit also works with **GitHub Copilot** in **Agent mode**: the same commands (`/ba`, `/dev`, `/qa`, `/sync`…), the same files and the same Jira flow. Choose the install that matches your team:

| Your team uses | Install with | What it installs |
|---|---|---|
| Claude Code only | *(default)* | `.claude/skills`, `.claude/agents`, `CLAUDE.md` |
| Copilot only | `--for copilot` (Windows: `-For copilot`) | `.github/skills`, `.github/agents`, `AGENTS.md` |
| Both (mixed team) | `--for all` (Windows: `-For all`) | The Claude layout. Copilot in VS Code reads it too, so nothing is duplicated |

```bash
bash jelt-sl/install.sh /path/to/your-project --for copilot
```

Then reload VS Code, open Copilot Chat, switch to **Agent** mode and type `/jelt-sl init`.

Good to know:
- **Skills must be enabled for Copilot.** Support depends on your Copilot version and your company's Copilot policies. If `/ba` doesn't show up when you type `/`, update VS Code and the Copilot extension, or ask your Copilot admin.
- **Agent mode only.** In Ask or Edit mode Copilot can't run the kit's scripts.
- **Mixed team with Copilot outside VS Code** (Copilot on GitHub.com, CLI, JetBrains): those read `.github/skills` and `AGENTS.md`. Use `--for copilot` there, or ask Claude to set up both.
- **Slower, same result.** Claude Code runs the helper agents (planner, implementer…) in parallel. Copilot does the same work one step at a time, or through its own subagents where available.
- **Not tested on Copilot by the kit author yet.** If something doesn't work, report it with your Copilot version.

## 4. Enable it in a project

Once per project. Open the project in VS Code, open Claude Code and type:

```
/jelt-sl init
```

Claude will:
1. Create the `.jelt-sl/` folder with the configuration.
2. **Detect your stack**: language, framework, whether it's frontend, backend or fullstack, and the test commands.
3. Fill in `CLAUDE.md` with what it found and ask you about anything it couldn't work out.
4. Ask whether you'll use Jira.

Does the project already have code? Start with `/jelt-sl audit` instead: it analyzes the repo and then runs `init`.

Review `CLAUDE.md` and commit `.claude/`, `.jelt-sl/config.json` and `CLAUDE.md` so your team gets the same setup.

## 5. Your day-to-day by role

> **One page per role:** [BA / Product Owner](roles/BA-PO.md) (no code or GitHub needed) · [QA](roles/QA.md) · [Developer](roles/DEV.md). Share them with your team.
>
> **Golden rule:** always start by typing your role (`/ba`, `/dev` or `/qa`). Claude tells you what's pending and which command to use.
>
> **Before asking for something, use the [prompt template](PROMPT-TEMPLATE.md)** (optional, but it gives better results).

### BA / Product Owner
1. `/ba new <customer idea>`: Claude interviews you (a few questions at a time) and creates the requirements document (PRD) and the epics.
2. `/ba stories EP-001`: generates the user stories with acceptance criteria in *Given / When / Then* format. Review them and ask for changes in the chat.
3. `/ba approve HU-001`: the story moves to Dev. With Jira, you approve it on the ticket with a `/approve` comment.
4. The customer changed their mind? `/ba change <what changes>`.

### Developer
1. `/dev` (or `/dev --area frontend` if you only do frontend): you see the approved stories.
2. `/dev plan HU-001`: Claude proposes a technical plan. Approve it or ask for changes.
3. `/dev build HU-001`: Claude writes the unit tests first, then the code (TDD). Several agents work in parallel (backend and frontend at the same time). Only doing one part? `/dev build HU-001 backend`.
4. `/dev deliver HU-001`: runs the tests, reviews the code, prepares the PR and hands it to QA. **Claude never commits or pushes without asking you.**
5. QA rejected it? It shows up in your `/dev`: `/dev fix HU-001`.
6. Small technical change with no story (refactor, dependency update, config)? `/dev quick "<description>"`. It keeps tests, review and a light `TASK-001` record, but skips the BA. If the change affects what users see, Claude suggests a story instead.

### QA
1. `/qa`: you see what Dev delivered.
2. `/qa plan EP-001` (optional): test plan for the epic.
3. `/qa test HU-001`: Claude writes and runs the integration and E2E tests from the acceptance criteria.
4. Depending on the result:
   - ✅ `/qa approve HU-001`: the story is done.
   - ❌ `/qa reject HU-001 <reason>`: it goes back to Dev with a bug.
5. Found something outside a story? `/qa bug <description>`.

### Who tests what?

| Test type | Who | Example |
|---|---|---|
| Unit | Dev | "The discount calculation returns 90" |
| Integration | QA | "The API returns the invoice with the discount applied" |
| E2E | QA | "The user downloads the PDF and sees €90" |

Each acceptance criterion says which test checks it and who writes it:
```
- Verify: [unit] php artisan test --filter "HU-014 AC1"        ← Dev
- Verify: [e2e] npx playwright test -g "HU-014 AC1"            ← QA
```

## 6. Jira (optional)

Without Jira everything works locally. With Jira, the BA reviews and approves from the tickets.

**Requirements:** Jira **Cloud** (`yourcompany.atlassian.net`; Jira Server is not supported), a Scrum project and an API token.

1. Create the token at [id.atlassian.com → API tokens](https://id.atlassian.com/manage-profile/security/api-tokens).
2. In your project, copy `.jelt-sl/.env.example` to `.jelt-sl/.env` and fill it in **yourself** (never paste the token into the chat):
   ```
   JIRA_BASE_URL=https://yourcompany.atlassian.net
   JIRA_EMAIL=you@company.com
   JIRA_API_TOKEN=your-token
   ```
   This file is never committed to git.
3. Ask Claude: "enable Jira with project ABC". It updates the configuration and checks the connection.

**The BA in Jira:** tickets waiting for review have the `ba-review` label. To approve, comment `/approve`. To send back, comment `/changes <what to change>`. Don't edit the ticket description: it gets overwritten.

**Sync, for everyone:** type `/sync`. It brings in BA approvals and send-backs, QA results and new tickets, pushes your local changes to Jira, and walks you through anything that needs a decision. Any role can run it, as often as you like.

**QA in Jira:** tickets ready for testing have the `qa-review` label. QA comments `/pass` or `/fail <what fails>`, so QA without access to the repository can still sign off (see the [QA guide](roles/QA.md#working-without-github)).

**The BA asks for new work in Jira:** they create the ticket as usual and add the label `jelt-new`. It comes in as a `draft` story (or epic or bug) on the next sync.

**Jira unavailable?** `/ba approve HU-001 --local` approves locally, and the next `/sync` pushes it to Jira.

### Scheduled Jira sync

With it, the BA and QA can work **only in Jira** and nobody has to remember to sync. A GitHub Action runs every hour: it applies BA approvals and QA results, brings in the tickets labeled `jelt-new`, and opens (or updates) a pull request with the changes for a developer to review and merge. Send-backs and new change requests are listed in `jelt/jira-inbox.md`; a developer turns them into change requests with `/jelt-sl ba-sync`.

Setup, once per project (needs GitHub; on GitLab or others, run the same commands in your CI):
1. Install with the flag: `bash jelt-sl/install.sh /path/to/your-project --with-sync`. This adds `.github/workflows/jelt-sync.yml`. The skill must be installed in the project (not with `--user`) and committed.
2. In GitHub → your repo → **Settings → Secrets and variables → Actions**, add three secrets: `JIRA_BASE_URL`, `JIRA_EMAIL`, `JIRA_API_TOKEN` (the same values as your `.jelt-sl/.env`; use a bot or service account if you can).
3. In **Settings → Actions → General → Workflow permissions**, tick **Allow GitHub Actions to create and approve pull requests**.
4. Commit and push. Test it from the **Actions** tab → *jelt-sl Jira sync* → **Run workflow**.

Change the schedule in the `cron:` line of the workflow (times are UTC). Note: pull requests opened by this workflow don't trigger other workflows (a GitHub rule); push an empty commit to the branch if your CI must run on them.

## 7. Troubleshooting

| Problem | Fix |
|---|---|
| `/ba`, `/dev`, `/qa` don't show up | Restart VS Code. Check that `.claude/skills/ba/SKILL.md` exists in your project (or in `~/.claude/`) |
| ".jelt-sl/config.json not found" | Run `/jelt-sl init` in that project |
| `node: command not found` | Install Node.js 18+ (only needed by the skill) |
| Wrong test commands | Fix them in `CLAUDE.md` (Commands section) or ask: "fix the backend unit test command" |
| Claude won't build a story that isn't approved | That's a safeguard: run `/ba approve` first |
| Jira error 401 | Wrong token or email in `.jelt-sl/.env` |
| Jira error 404 | Misspelled project key, or you're not a member of the project |

Anything else? Ask Claude directly: "how do I do X with jelt-sl?". The skill ships with its own documentation.
