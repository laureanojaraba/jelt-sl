# jelt-sl kit

**Team workflow for Claude Code, by role: BA/PO → Dev → QA.**

A set of Claude Code commands that takes a customer idea all the way to tested code, with clear requirements, test-driven development and QA sign-off. It works with **any language** (PHP, Python, JS/TS, .NET, Java, Go, Ruby, Flutter…), for **frontend, backend, fullstack or mobile** projects, with or without Jira.

```
/ba new → /ba stories → /ba approve → /dev plan → /dev build → /dev deliver → /qa test → /qa approve ✔
```

## Start here

| Document | What it's for |
|---|---|
| 📘 **[User guide](docs/GUIDE.md)** | Install, set up and work step by step by role |
| 📋 **[Command cheat sheet](docs/COMMANDS.md)** | Every command on one page |
| ✍️ **[Prompt template](docs/PROMPT-TEMPLATE.md)** | How to ask Claude for work (with examples) |
| 👥 **Guides by role** | [BA / Product Owner](docs/roles/BA-PO.md) (no code or GitHub needed) · [QA](docs/roles/QA.md) · [Developer](docs/roles/DEV.md) |

## Quick install

```bash
git clone https://github.com/laureanojaraba/jelt-sl.git
```

```bash
bash jelt-sl/install.sh /path/to/your-project
```

On Windows, use `install.ps1` (see the [guide](docs/GUIDE.md#3-install)). Then, in Claude Code inside your project:

```
/jelt-sl init
```

**Requirements:** Claude Code (or **GitHub Copilot** in Agent mode, with `--for copilot`: see [Using GitHub Copilot](docs/GUIDE.md#using-github-copilot)) and Node.js 18+ on your machine. Your project doesn't need Node: it's only for the skill's scripts.

## What's included

| | |
|---|---|
| **Role commands** | `/ba`, `/dev`, `/qa` (each one, on its own, shows your pending work) |
| **One sync for everyone** | `/sync`: Jira ↔ repo in both directions, for any role |
| **Full process** | `/jelt-sl`: PRD, epics, stories, plans, bugs, change requests, reviews and Jira integration |
| **Agents** | `planner`, `implementer`, `test-runner`, `code-reviewer`, `story-writer` and `qa-engineer` work in parallel |
| **Stack detection** | Detects your project's language, framework and test commands |
| **Without the full process** | `/dev quick` for small technical changes without a story; the BA can work only in Jira, with a [scheduled sync](docs/GUIDE.md#scheduled-jira-sync) |
| **Extras** | `/refine` (idea → clear request), plus `/feature`, `/bugfix` and `/review` for projects without the full process |

## Structure

```
.claude/
  skills/   ba · dev · qa · sync · jelt-sl · refine · feature · bugfix · review
  agents/   planner · implementer · test-runner · code-reviewer · story-writer · qa-engineer
templates/CLAUDE.md   project context (filled in automatically by /jelt-sl init)
templates/github/     scheduled Jira sync workflow (install.sh --with-sync)
docs/                 guide, cheat sheet, prompt template
docs/roles/           one guide per role: BA-PO · QA · DEV
install.sh · install.ps1
```

Generated project documents (PRD, stories, plans…) are written in the language set in `.jelt-sl/config.json` (`language`).

Change history: [CHANGELOG.md](CHANGELOG.md).
