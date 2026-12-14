#!/usr/bin/env bash
# Installs the jelt-sl kit.
#   bash install.sh /path/to/project   -> into a project (shared through git)
#   bash install.sh --user             -> into ~/.claude (all your projects)
# Never overwrites an existing CLAUDE.md. Existing skills/agents with the same name are replaced.
set -euo pipefail
KIT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TARGET="${1:-}"
if [ -z "$TARGET" ]; then
  echo "Usage: bash install.sh /path/to/project   |   bash install.sh --user"; exit 1
fi
if [ "$TARGET" = "--user" ]; then
  DEST="$HOME/.claude"; PROJECT=""
else
  [ -d "$TARGET" ] || { echo "Folder not found: $TARGET"; exit 1; }
  PROJECT="$(cd "$TARGET" && pwd)"; DEST="$PROJECT/.claude"
fi
mkdir -p "$DEST/skills" "$DEST/agents"
for s in "$KIT"/.claude/skills/*/; do
  name="$(basename "$s")"; rm -rf "$DEST/skills/$name"; cp -R "$s" "$DEST/skills/$name"
done
cp "$KIT"/.claude/agents/*.md "$DEST/agents/"
echo "✔ Skills and agents installed in $DEST"
if [ -n "$PROJECT" ]; then
  if [ -f "$PROJECT/CLAUDE.md" ]; then
    echo "• CLAUDE.md already exists: left untouched (/jelt-sl init will add the Stack, Commands and Repository map sections)"
  else
    cp "$KIT/templates/CLAUDE.md" "$PROJECT/CLAUDE.md"; echo "✔ CLAUDE.md created"
  fi
fi
command -v node >/dev/null 2>&1 && node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 18 ? 0 : 1)' \
  && echo "✔ Node $(node --version)" || echo "⚠ Node.js 18+ not found: install it from https://nodejs.org (needed by the skill scripts only)"
echo "Next: restart Claude Code, open the project and run /jelt-sl init"
