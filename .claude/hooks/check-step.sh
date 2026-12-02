#!/usr/bin/env bash
set -euo pipefail

# Read the hook's input before any early exit, so the writer never hits a closed pipe.
input=$(cat)

marker="${CLAUDE_PROJECT_DIR}/.sheet-step"
if [[ ! -f "$marker" ]]; then
    exit 0
fi

# Claude sets this when a stop was already blocked, which caps the hook at one block.
if [[ "$(/usr/bin/jq -r '.stop_hook_active' <<<"$input")" == true ]]; then
    exit 0
fi

# The marker's id, with the surrounding whitespace removed.
id=$(<"$marker")
id="${id#"${id%%[![:space:]]*}"}"
id="${id%"${id##*[![:space:]]}"}"

# Exit 2 is what blocks the stop and gives stderr back to the model.
if output=$("${CLAUDE_PROJECT_DIR}/bin/check-step" --quick "$id" 2>&1); then
    exit 0
fi
printf '%s\n' "$output" >&2
echo "Fix the failures before stopping, or say in the handoff why you can't." >&2
exit 2
