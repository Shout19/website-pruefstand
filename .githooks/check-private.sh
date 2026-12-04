#!/bin/sh
# Shared checks for the pre-commit and pre-push hooks.
# Private words live outside the repository in .git/info/private-words
# (one per line), so the list itself is never published.

fail() { echo "BLOCKED: $1" >&2; exit 1; }

check_email() {
  email=$(git config user.email)
  case "$email" in
    *@users.noreply.github.com) ;;
    *) fail "commit email must be a GitHub noreply address (git config user.email)" ;;
  esac
}

# Reads file paths on stdin and fails on Claude or agent files.
AGENT_FILES='(^|/)(CLAUDE(\.local)?\.md|AGENTS\.md|\.mcp\.json)$|(^|/)\.claude/'
check_paths() {
  hits=$(grep -i -E "$AGENT_FILES" | head -5)
  [ -z "$hits" ] || fail "Claude or agent files must not be committed:
$hits"
}

# Reads text on stdin and fails if it contains a private word.
check_words() {
  list="$(git rev-parse --git-dir)/info/private-words"
  [ -s "$list" ] || return 0
  hits=$(grep -i -F -f "$list" | head -5)
  [ -z "$hits" ] || fail "private data found (list: $list):
$hits"
}
