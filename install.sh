#!/usr/bin/env bash
# Installs the jelt-sl kit.
#   bash install.sh /path/to/project            -> into a project, for Claude Code (shared through git)
#   bash install.sh --user                      -> into ~/.claude (all your projects, Claude Code)
# Options (projects only, except --for):
#   --for claude    Claude Code (default). GitHub Copilot in VS Code reads this layout too.
#   --for copilot   GitHub Copilot only: .github/skills, .github/agents, AGENTS.md (VS Code, JetBrains, CLI, GitHub).
#   --for all       Mixed team, Claude Code + Copilot: the Claude layout (Copilot in VS Code reads it).
#   --with-sync     Also installs the scheduled Jira sync workflow (.github/workflows).
# Never overwrites an existing CLAUDE.md or AGENTS.md. Existing skills/agents with the same name are replaced.
set -euo pipefail
KIT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TARGET=""; SYNC=""; FOR="claude"
while [ $# -gt 0 ]; do
  case "$1" in
    --with-sync) SYNC=1 ;;
    --for) FOR="${2:-}"; shift ;;
    --for=*) FOR="${1#--for=}" ;;
    *) TARGET="$1" ;;
  esac
  shift
done
usage() { echo "Usage: bash install.sh /path/to/project [--for claude|copilot|all] [--with-sync]   |   bash install.sh --user [--for claude|copilot]"; exit 1; }
[ -n "$TARGET" ] || usage
case "$FOR" in claude|copilot|all) ;; *) echo "Unknown --for value: $FOR"; usage ;; esac

if [ "$TARGET" = "--user" ]; then
  PROJECT=""
  [ -z "$SYNC" ] || { echo "--with-sync needs a project path: the workflow and the skill must live in the repo"; exit 1; }
  if [ "$FOR" = "copilot" ]; then BASE="$HOME/.copilot"; else BASE="$HOME/.claude"; fi
else
  [ -d "$TARGET" ] || { echo "Folder not found: $TARGET"; exit 1; }
  PROJECT="$(cd "$TARGET" && pwd)"
  if [ "$FOR" = "copilot" ]; then BASE="$PROJECT/.github"; else BASE="$PROJECT/.claude"; fi
fi

# Skills
mkdir -p "$BASE/skills" "$BASE/agents"
for s in "$KIT"/.claude/skills/*/; do
  name="$(basename "$s")"; rm -rf "$BASE/skills/$name"; cp -R "$s" "$BASE/skills/$name"
done

# Agents: Claude format as is; for Copilot, .agent.md files without Claude's tool names (all tools allowed).
for a in "$KIT"/.claude/agents/*.md; do
  name="$(basename "$a" .md)"
  if [ "$FOR" = "copilot" ]; then
    perl -ne 'if ($. == 1 || !$done) { if (/^---\s*$/ && $. > 1) { print "user-invocable: false\n"; $done = 1 } next if /^tools:/ } print' \
      "$a" > "$BASE/agents/$name.agent.md"
  else
    cp "$a" "$BASE/agents/$name.md"
  fi
done

# For Copilot, point the installed files at Copilot's locations and context file.
if [ "$FOR" = "copilot" ]; then
  find "$BASE/skills" "$BASE/agents" -type f \( -name '*.md' -o -name '*.mjs' \) -exec perl -pi -e '
    s{~/\.claude/skills}{~/.copilot/skills}g;
    s{\.claude/skills}{.github/skills}g;
    s{\.claude/agents/}{.github/agents/}g;
    s{CLAUDE\.md}{AGENTS.md}g;
  ' {} +
fi
echo "✔ Skills and agents installed in $BASE (for: $FOR)"

if [ -n "$PROJECT" ]; then
  if [ "$FOR" = "copilot" ]; then CTX="AGENTS.md"; else CTX="CLAUDE.md"; fi
  if [ -f "$PROJECT/$CTX" ]; then
    echo "• $CTX already exists: left untouched (/jelt-sl init will add the Stack, Commands and Repository map sections)"
  else
    if [ "$FOR" = "copilot" ]; then
      perl -pe 's{\.claude/skills}{.github/skills}g; s{CLAUDE\.md}{AGENTS.md}g' "$KIT/templates/CLAUDE.md" > "$PROJECT/$CTX"
    else
      cp "$KIT/templates/CLAUDE.md" "$PROJECT/$CTX"
    fi
    echo "✔ $CTX created"
  fi
  if [ -n "$SYNC" ]; then
    mkdir -p "$PROJECT/.github/workflows"
    if [ "$FOR" = "copilot" ]; then
      perl -pe 's{\.claude/skills}{.github/skills}g' "$KIT/templates/github/jelt-sync.yml" > "$PROJECT/.github/workflows/jelt-sync.yml"
    else
      cp "$KIT/templates/github/jelt-sync.yml" "$PROJECT/.github/workflows/jelt-sync.yml"
    fi
    echo "✔ Scheduled Jira sync: .github/workflows/jelt-sync.yml (add the 3 JIRA_* secrets: see docs/GUIDE.md)"
  fi
fi

command -v node >/dev/null 2>&1 && node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 18 ? 0 : 1)' \
  && echo "✔ Node $(node --version)" || echo "⚠ Node.js 18+ not found: install it from https://nodejs.org (needed by the skill scripts only)"
case "$FOR" in
  copilot) echo "Next: reload VS Code (or your IDE), open Copilot Chat in Agent mode and type /jelt-sl init" ;;
  all)     echo "Next: Claude Code users run /jelt-sl init; Copilot users (VS Code, Agent mode) use the same commands" ;;
  *)       echo "Next: restart Claude Code, open the project and run /jelt-sl init" ;;
esac
