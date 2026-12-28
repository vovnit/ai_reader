#!/bin/sh
# Copies the prepare-book skill, with the code it links to, into a folder of
# skills. Claude Code can install it as a plugin instead (README.md).
#
#   ./install.sh                     ~/.agents/skills, which Codex and others read
#   ./install.sh ~/.claude/skills    Claude Code, without the plugin
set -e
from="$(cd "$(dirname "$0")" && pwd)/skills/prepare-book"
to="${1:-$HOME/.agents/skills}/prepare-book"

# Only ever replaces an earlier copy of this skill.
if [ -e "$to" ] && ! grep -q "^name: prepare-book$" "$to/SKILL.md" 2>/dev/null; then
    echo "$to is something else; not touched." >&2
    exit 1
fi
mkdir -p "$(dirname "$to")"
rm -rf "$to"
# -L copies the files behind the links.
cp -RL "$from" "$to"
echo "Installed $to"
