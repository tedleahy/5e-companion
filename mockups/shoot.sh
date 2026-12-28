#!/usr/bin/env bash
# Screenshot a mockup's phone, desktop and tablet frames with headless Chromium.
#
#   ./mockups/shoot.sh character-sheet 1 2 3      # phone frames 1, 2 and 3
#   ./mockups/shoot.sh character-sheet d1 d2      # desktop frames 1 and 2, at 1440 by 900
#   ./mockups/shoot.sh character-sheet t1         # tablet frame 1, at its template's data-size
#   ./mockups/shoot.sh character-sheet            # every frame
#   QUERY=hits ./mockups/shoot.sh character-sheet  # extra query string, here painting hit areas
#   QUERY=scroll=690 ./mockups/shoot.sh character-sheet 6  # scroll a phone frame down 690 points
#
# Output lands in mockups/shots/. bin/compare-frames takes the same pictures through
# frontend/scripts/capture-frames.js.
set -euo pipefail
# From frontend/, mise exec puts the pinned Node on PATH.
cd "$(dirname "$0")/../frontend"
exec env mise exec -- node scripts/mockup-frames.js "$@"
