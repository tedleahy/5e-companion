#!/usr/bin/env bash
# Screenshot the web build at phone, tablet portrait, tablet landscape and desktop sizes.
#
#   ./scripts/shoot.sh                          # the character list, at /
#   ./scripts/shoot.sh /component-library       # any other route
#   ./scripts/shoot.sh '/characters/brenna?tab=spells'  # open a sheet tab
#   EXPO_PUBLIC_API_TOKEN=wrong ./scripts/shoot.sh   # EXPO_PUBLIC_* overrides reach the build
#
# Expects PostgreSQL, a seeded database and `bin/rails s` to be running already. Compare the
# results with `mockups/shoot.sh character-list`.
#
# Chromium is the snap build, so it cannot read /tmp: the build is served over localhost from
# under ~/.cache instead. It cannot write there either, so output lands in frontend/shots/.
set -euo pipefail
cd "$(dirname "$0")/.."

ROUTE="${1:-/}"
# Width by height, in points. Each is taken at 2x.
SIZES=(390x812 820x1180 1180x820 1440x900)

# The build reads .env, but a variable already in the environment wins, as Expo's own loading does.
API_URL="${EXPO_PUBLIC_API_URL:-$(sed -n 's/^EXPO_PUBLIC_API_URL=//p' .env 2>/dev/null || true)}"
if ! curl -s -o /dev/null --max-time 3 "$API_URL/up"; then
  echo "warning: can't reach the API at ${API_URL:-(unset)}; is bin/rails s running?" >&2
  echo "carrying on, so the screenshots will show what the app does without it." >&2
fi

mkdir -p "$HOME/.cache"
WORK="$(mktemp -d "$HOME/.cache/app-shots.XXXXXX")"
# Chromium is a snap, which can't write to a hidden folder and has its own /tmp.
PROFILE="$(mktemp -d "$HOME/5e-chromium-XXXXXX")"
cleanup() {
  if [[ -n "${SERVER:-}" ]]; then
    kill "$SERVER" 2>/dev/null || true
    wait "$SERVER" 2>/dev/null || true
  fi
  rm -rf "$WORK" "$PROFILE"
}
trap cleanup EXIT
mkdir -p shots

# The component library only exists in development builds, and redirects to / in a release one.
EXPORT_MODE=()
if [ "$ROUTE" = /component-library ]; then
  EXPORT_MODE=(--dev)
fi

# Metro inlines EXPO_PUBLIC_* values when it transforms a file and caches the result, so without
# --clear an override would be ignored for any file the cache already holds.
npx expo export -p web --clear "${EXPORT_MODE[@]}" --output-dir "$WORK/dist" >/dev/null

# The build is a single page app, so any path that isn't a file gets index.html.
python3 - "$WORK/dist" "$WORK/port" <<'PY' >/dev/null 2>&1 &
import functools, http.server, os, sys
root, port_file = sys.argv[1], sys.argv[2]

class Handler(http.server.SimpleHTTPRequestHandler):
    def send_head(self):
        if not os.path.isfile(self.translate_path(self.path)):
            self.path = '/index.html'
        return super().send_head()

server = http.server.ThreadingHTTPServer(
    ('127.0.0.1', 0), functools.partial(Handler, directory=root)
)
with open(port_file + '.tmp', 'w') as fh:
    fh.write(str(server.server_address[1]))
os.replace(port_file + '.tmp', port_file)
server.serve_forever()
PY
SERVER=$!
PORT=
for _ in $(seq 1 50); do
  if [[ -s "$WORK/port" ]]; then
    PORT=$(<"$WORK/port")
    break
  fi
  kill -0 "$SERVER" 2>/dev/null || break
  sleep 0.1
done
[[ -n "$PORT" ]] || { echo "Could not serve app shots." >&2; exit 1; }

NAME="$(echo "$ROUTE" | tr -c 'a-z0-9-\n' '-' | sed 's/^-*//; s/-*$//')"
NAME="${NAME:-characters}"

for size in "${SIZES[@]}"; do
  out="shots/$NAME-$size.png"
  chromium --headless=new --disable-gpu --hide-scrollbars \
    --user-data-dir="$PROFILE" \
    --force-device-scale-factor=2 --window-size="${size/x/,}" \
    --screenshot="$PWD/$out" --virtual-time-budget=8000 \
    "http://127.0.0.1:$PORT$ROUTE" >/dev/null 2>&1
  echo "$out"
done
