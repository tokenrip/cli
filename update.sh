#!/usr/bin/env bash
#
# Canonical updater for the `tokenrip-cli` skill.
#
# Caller: a person or an agent, by hand. SKILL.md has not run it since 2.6.18:
# it asks the reader to compare versions and to suggest an update. A copy older
# than that still pipes this script into bash at each load.
#
# Single source of truth: when the skill content evolves, only this file (and
# SKILL.md itself) change.
#
# Behavior:
#   - One copy a run: the first it finds, the nearest folder first (see 2. below).
#   - Idempotent: exits cleanly if the installed skill matches the remote.
#   - Best-effort: silently no-ops when the skill is not installed locally,
#     when curl fails, or when the manifest is unreachable. Never returns
#     non-zero (a caller's `| bash` should not interrupt a session).
#   - Touches no other skill: only a folder whose SKILL.md has our version marker.
#
# Serve this file at: https://tokenrip.com/.well-known/skills/tokenrip/update.sh
#
set +e

BASE="https://tokenrip.com/.well-known/skills/tokenrip"

# 1. Install the CLI if missing — the skill is useless without `rip`.
command -v rip >/dev/null 2>&1 || npm install -g @tokenrip/cli >/dev/null 2>&1

# 2. Locate the skill directory. Walk up from $PWD first (project-local), then
#    fall back to global locations. The folder is `tokenrip` when the skill came
#    from tokenrip.com and `tokenrip-cli` when it came from the repository. Other
#    skills are named `tokenrip` too, so the marker in SKILL.md says which is ours.
SKILL_DIR=""
find_skill() { # in the skills folder $1
  for _N in tokenrip tokenrip-cli; do
    [ -z "$SKILL_DIR" ] && grep -qs 'tokenrip-skill-version:' "$1/$_N/SKILL.md" && SKILL_DIR="$1/$_N"
  done
}
_D="$PWD"
while [ "$_D" != "/" ] && [ -z "$SKILL_DIR" ]; do
  find_skill "${_D}/.claude/skills"
  _D="$(dirname "$_D")"
done
find_skill "${HOME}/.agents/skills"
find_skill "${HOME}/.claude/skills"

# Not installed locally — nothing to update. Exit cleanly.
[ -z "$SKILL_DIR" ] && exit 0

# 3. Compare versions. The local marker lives in SKILL.md as
#    `<!-- tokenrip-skill-version: X.Y.Z -->`. The remote is in manifest.json.
CURRENT_VER=$(grep -m1 'tokenrip-skill-version:' "$SKILL_DIR/SKILL.md" 2>/dev/null | grep -o '[0-9][0-9.]*')
REMOTE_VER=$(curl -fsSL "$BASE/manifest.json" 2>/dev/null | grep -o '"version":"[^"]*"' | head -1 | cut -d'"' -f4)

# Already current — exit cleanly.
[ -n "$CURRENT_VER" ] && [ "$CURRENT_VER" = "$REMOTE_VER" ] && exit 0

# Remote unreachable — exit cleanly. Better to skip an update than to wedge
# the caller.
[ -z "$REMOTE_VER" ] && exit 0

# 4. Refresh the CLI itself, the references and SKILL.md.
rip update >/dev/null 2>&1
# Every file is downloaded before one is replaced. If a download fails, or the main
# file is not the remote version's, the copy stays as it was and the next run tries
# again. The new files wait inside the skill's folder, so each move is a rename.
NEW_DIR=$(mktemp -d "$SKILL_DIR/.update.XXXXXX" 2>/dev/null) || exit 0
trap 'rm -rf "$NEW_DIR"' EXIT
mkdir "$NEW_DIR/references" 2>/dev/null || exit 0
curl -fsSL "$BASE/SKILL.md" -o "$NEW_DIR/SKILL.md" 2>/dev/null || exit 0
grep -qsF "tokenrip-skill-version: $REMOTE_VER " "$NEW_DIR/SKILL.md" || exit 0
for ref in sign-in doing-tasks approvals reviewing planning-work playbooks files tables-and-lists workspaces messages connections skills scripting; do
  curl -fsSL "$BASE/references/${ref}.md" -o "$NEW_DIR/references/${ref}.md" 2>/dev/null || exit 0
done
# SKILL.md goes last: its marker is what says the copy is current.
mkdir -p "$SKILL_DIR/references" 2>/dev/null
mv -f "$NEW_DIR/references/"*.md "$SKILL_DIR/references/" 2>/dev/null || exit 0
mv -f "$NEW_DIR/SKILL.md" "$SKILL_DIR/SKILL.md" 2>/dev/null || exit 0
# References the skill no longer has: two went in 2.0, three when it was split into one file for each job.
rm -f "$SKILL_DIR/references/"{agent-architecture,surfaces,tasks,setup-and-identity,output-and-provenance}.md

exit 0
