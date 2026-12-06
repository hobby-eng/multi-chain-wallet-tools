#!/usr/bin/env bash
# The SessionStart hook of .claude/settings.json. Outside the cloud (CLAUDE_CODE_REMOTE unset) it
# does nothing, so local sessions keep their own toolchains. In a cloud session it gives the
# session's commands (CLAUDE_ENV_FILE) the workspace toolchains on PATH and the Corepack variables
# unset, as tooling/cloud-setup.sh has them, and starts that setup in the background, as it takes
# longer than a hook may: its log is ../workingspace/cloud-setup.log, and
# ../workingspace/cloud-setup.status holds "running <PID>" while it runs and "ready" or "failed" when
# it ends.
#
# A lock decides whether a setup runs: ../workingspace/cloud-setup.lock, which the hook takes with
# flock before it starts the setup, and which the setup then holds on the hook's descriptor 9 for its
# whole run, with every process of it that inherits the descriptor. The kernel releases the lock
# when the last of these processes ends, also when one stays a zombie, and after a restart. So of two
# starts at the same moment one starts the setup, a start while a setup runs starts none, and a
# status left at "running" by a setup that was killed does not keep the next start from running it
# again. A process that keeps the descriptor after its setup has ended keeps the lock too, and no
# setup starts until it ends: the setup starts dockerd without the descriptor for that reason. The
# status only reports. Without flock or setsid the hook starts no setup, and says so.
set -euo pipefail
[ "${CLAUDE_CODE_REMOTE:-}" = "true" ] || exit 0

repository="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
tools="$(dirname -- "$repository")/workingspace"
mkdir -p "$tools"

# The paths go in quoted by printf %q and as arguments, never as text of a command line, so that no
# character of them is read as shell syntax. COREPACK_INTEGRITY_KEYS can replace the npm key that
# pnpm's program is checked with, or turn the check off (tooling/cloud-setup.sh).
if [ -n "${CLAUDE_ENV_FILE:-}" ]; then
  {
    printf 'export CARGO_HOME=%q\n' "$tools/cargo"
    printf 'export RUSTUP_HOME=%q\n' "$tools/rustup"
    printf 'export PATH=%q:"$PATH"\n' "$tools/node/bin:$tools/cargo/bin"
    printf 'unset COREPACK_INTEGRITY_KEYS COREPACK_NPM_REGISTRY\n'
  } >> "$CLAUDE_ENV_FILE"
fi

if ! command -v setsid > /dev/null; then
  echo "Cloud setup was not started: setsid is missing."
  exit 0
fi
exec 9>> "$tools/cloud-setup.lock"
taken=0
flock -n 9 || taken=$?
if [ "$taken" -eq 1 ]; then
  echo "Cloud setup runs in the background, or a process it left holds its lock: see" \
    "$tools/cloud-setup.log and cloud-setup.status."
  exit 0
fi
if [ "$taken" -ne 0 ]; then
  echo "Cloud setup was not started: flock could not take $tools/cloud-setup.lock ($taken)."
  exit 0
fi
rm -f -- "$tools/cloud-setup.status"
# The setup inherits descriptor 9, and with it the lock, which outlives this hook.
setsid bash -c 'echo "running $$" > "$2/cloud-setup.status"
  if bash "$1/tooling/cloud-setup.sh" > "$2/cloud-setup.log" 2>&1; then
    echo ready > "$2/cloud-setup.status"
  else
    echo failed > "$2/cloud-setup.status"
  fi' \
  cloud-setup "$repository" "$tools" < /dev/null > /dev/null 2>&1 &
echo "Cloud setup runs in the background: see $tools/cloud-setup.log and cloud-setup.status."
