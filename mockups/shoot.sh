#!/usr/bin/env bash
# Screenshot a mockup's phone, desktop and tablet frames with headless Chromium.
#
#   ./mockups/shoot.sh character-sheet 1 2 3      # phone frames 1, 2 and 3
#   ./mockups/shoot.sh character-sheet d1 d2      # desktop frames 1 and 2, at 1440 by 900
#   ./mockups/shoot.sh character-sheet t1         # tablet frame 1, at its template's data-size
#   ./mockups/shoot.sh character-sheet            # every frame
#   QUERY=hits ./mockups/shoot.sh character-sheet  # extra query string, here painting hit areas
#
# Chromium is the snap build, so it cannot read /tmp and the page is served
# over localhost instead of opened from a file. Output lands in mockups/shots/.
set -euo pipefail
cd "$(dirname "$0")/.."

NAME="${1:?usage: shoot.sh <mockup-name> [frame numbers]}"
shift || true
SRC="mockups/$NAME.html"
[ -f "$SRC" ] || { echo "no such mockup: $SRC" >&2; exit 1; }

mkdir -p "$HOME/.cache"
exec {lock}>"$HOME/.cache/5e-mockup-shot.lock"
flock -w 900 "$lock" || { echo 'Timed out waiting for another mockup capture.' >&2; exit 1; }
WORK="$(mktemp -d "$HOME/.cache/mockup-shots.XXXXXX")"
cleanup() {
  if [[ -n "${SERVER:-}" ]]; then
    kill "$SERVER" 2>/dev/null || true
    wait "$SERVER" 2>/dev/null || true
  fi
  rm -rf "$WORK"
}
trap cleanup EXIT
mkdir -p mockups/shots

# A copy with a helper that isolates one frame and strips the gallery chrome.
# The mockup itself never carries screenshot code.
python3 - "$SRC" "$WORK/preview.html" <<'PY'
import sys
src, dst = sys.argv[1], sys.argv[2]
helper = """
<script>
(function(){
  var m = location.search.match(/frame=(\\d+)/), dm = location.search.match(/(desk|tab)=(\\d+)/);
  if(!m && !dm) return;
  ['.gal-top','#mixer'].forEach(function(s){ var e=document.querySelector(s); if(e) e.remove(); });
  document.querySelectorAll('.frames-head,.frames-break').forEach(function(h){ h.remove(); });
  document.querySelector('.studio').style.padding = '0';
  if(dm){
    var kind = dm[1] === 'tab' ? 'tablet' : 'desk', k = +dm[2] - 1;
    document.querySelectorAll('.framewrap').forEach(function(w){ w.remove(); });
    document.querySelectorAll('.deskwrap').forEach(function(w){ if(w.dataset.kind !== kind) w.remove(); });
    document.querySelectorAll('.deskwrap').forEach(function(w,j){ if(j!==k) w.remove(); });
    var dw = document.querySelector('.deskwrap');
    if(dw){
      var da = dw.querySelector('.frame-label'), db = dw.querySelector('.frame-note');
      if(da) da.remove(); if(db) db.remove();
      dw.style.cssText += ';flex:none;width:' + dw.querySelector('.stage').dataset.w + 'px';
    }
    var st = document.querySelector('.stage');
    if(st){ st.style.borderRadius = '0'; st.style.boxShadow = 'none'; }
    window.dispatchEvent(new Event('resize'));
    return;
  }
  var i = +m[1] - 1;
  document.querySelectorAll('.deskwrap').forEach(function(w){ w.remove(); });
  document.querySelectorAll('.framewrap').forEach(function(w,j){ if(j!==i) w.remove(); });
  var fw = document.querySelector('.framewrap');
  if(fw){
    var a = fw.querySelector('.frame-label'), b = fw.querySelector('.frame-note');
    if(a) a.remove(); if(b) b.remove();
    fw.style.width = '390px';
  }
  var ph = document.querySelector('.phone');
  if(ph){ ph.style.cssText += ';border-radius:0;box-shadow:none;padding:0;width:390px'; }
  var sc = document.querySelector('.phone-screen'); if(sc) sc.style.borderRadius = '0';
  var y = location.search.match(/scroll=(\\d+)/);
  if(y) setTimeout(function(){ document.querySelector('.phone-scroll').scrollTop = +y[1]; }, 200);
})();
</script>
</body>"""
open(dst, 'w').write(open(src).read().replace('</body>', helper, 1))
PY

python3 -m http.server 8932 --bind 127.0.0.1 --directory "$WORK" >/dev/null 2>&1 &
SERVER=$!
sleep 1
kill -0 "$SERVER" 2>/dev/null || { echo "Could not serve mockup shots on port 8932." >&2; exit 1; }

# Phone frames are numbered, desktop frames are d1, d2 and on, tablet frames t1 and on.
# Parts are not frames.
if [ "$#" -eq 0 ]; then
  set -- $(python3 -c "
import re
ids = re.findall(r'id=\"tpl-([\w-]+)\"', open('$SRC').read())
phone = [i for i in ids if not i.startswith(('d-', 't-', 'part-'))]
desk = [i for i in ids if i.startswith('d-')]
tab = [i for i in ids if i.startswith('t-')]
print(' '.join([str(n + 1) for n in range(len(phone))] + ['d%d' % (n + 1) for n in range(len(desk))] + ['t%d' % (n + 1) for n in range(len(tab))]))")
fi

for i in "$@"; do
  out="mockups/shots/$NAME-$i.png"
  case "$i" in
    d*) size=1440,900; q="desk=${i#d}" ;;
    t*) size=$(python3 -c "
import re
w, h = re.findall(r'id=\"tpl-t-[\w-]+\" data-size=\"(\d+)x(\d+)\"', open('$SRC').read())[${i#t} - 1]
print(w + ',' + h)"); q="tab=${i#t}" ;;
    *)  size=390,812;  q="frame=$i" ;;
  esac
  # The gallery builds screens only near the viewport, and the helper picks a
  # frame out by its position on the page, so ?all builds every screen first.
  chromium --headless=new --disable-gpu --hide-scrollbars \
    --force-device-scale-factor=2 --window-size=$size \
    --screenshot="$PWD/$out" --virtual-time-budget=5000 \
    "http://localhost:8932/preview.html?all&$q${QUERY:+&$QUERY}" >/dev/null 2>&1
  echo "$out"
done
