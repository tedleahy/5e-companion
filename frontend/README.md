# 5e Companion front end

An [Expo](https://expo.dev) app for web, Android and iOS, using Expo Router.

## Running it

```bash
npm install
cp .env.example .env
npx expo start
```

Then press `w` to open the web build. The app reads the characters of the demo user that the backend seed creates, so seed the database and start Rails first (see `backend/README.md`).

`.env` sets where the API is and the development bearer token. Expo builds both into the bundle when Metro starts, so restart Metro after changing them.

### Fixture mode

The app can run on the golden fixtures in `contracts/character-sheet` instead of the API, so Rails can be off:

```bash
EXPO_PUBLIC_FIXTURES=true npx expo start
```

The list shows the four fixture characters and ignores search and sort. Each fixture's sheet is at its name, such as `/characters/brenna`. `/characters/loading` never finishes loading, and any other id is not found. Saving works for the changes in `contracts/character-sheet/writes`, made on the sheet each example starts from, and lasts until the app reloads. Any other change is refused. Don't set it in `.env`, or `check:a11y` would run on the fixtures too.

## Running on your phone over Tailscale

The phone can be on a different network from this computer, as long as both are on the tailnet. This works in Expo Go and in the phone's browser.

1. Start Rails on this computer's Tailscale address, as `backend/README.md` describes:

   ```bash
   bin/dev -b "$(tailscale ip -4)"
   ```

2. In `.env`, point the app at that address. On a phone, `localhost` means the phone itself.

   ```bash
   EXPO_PUBLIC_API_URL=http://<Tailscale IP or MagicDNS name>:3000
   ```

3. Start Metro on the same address. Otherwise Expo Go is given the LAN address, which doesn't work from another network. You don't need `--tunnel`.

   ```bash
   REACT_NATIVE_PACKAGER_HOSTNAME=<same address> npx expo start
   ```

4. Scan the QR code with Expo Go, or open `http://<same address>:8081` in the phone's browser.

Use plain `http`. Tailscale already encrypts the connection. If you open the web build over `https`, for example through `tailscale serve`, serve the API over `https` too, or the browser blocks its requests as mixed content.

## Web screenshots

`scripts/shoot.sh` screenshots one route at phone, tablet and desktop sizes, using the API settings in `.env`, and saves to `frontend/shots/`. Any `EXPO_PUBLIC_` variable set on the command line wins. Start Rails first, or use the fixtures:

```bash
./scripts/shoot.sh /characters/4
EXPO_PUBLIC_FIXTURES=true ./scripts/shoot.sh '/characters/brenna?tab=spells'
```

`bin/compare-frames <id>`, at the repository root, pairs a build step's screenshots with their mockup frames in `docs/sheet-build/comparison/<id>/index.html`. It reads the step's entries from `docs/sheet-build/frames/<id>.json`, or from `docs/sheet-build/frames.json` for older steps:

```json
{
  "2.2": [
    {
      "frame": "t1",
      "mockup": "character-sheet",
      "route": "/characters/brenna",
      "data": "fixtures",
      "viewport": "820x1180",
      "shows": "Loading character…",
      "state": "loading"
    }
  ]
}
```

- `frame` and `mockup` are what `mockups/shoot.sh` takes. A frame the mockup doesn't have stops the run before anything is built. `mockupScroll` scrolls a phone frame down by that many points first. An entry with only these is a mockup frame the app doesn't have yet.
- `route` is the app page to pair with it. `/component-library` works too, from a development build, and `/component-library?section=SheetPlate` shows that section alone.
- `data` is `fixtures`, where a sheet is at its name, such as `/characters/brenna`, or `seeded`, which starts Rails on freshly seeded data, where Brenna is `/characters/4`. Leave it out for the component library, which calls no API. Any other value stops the run.
- `viewport` is the window size in points.
- `shows` is text on the finished page, which the script waits for. Every entry with a `route` needs it. If it never appears, the run fails.
- `tab` is optional: `play`, `stats`, `spells`, `gear` or `character`. The script presses that tab with the mouse unless the sheet opened on it, then waits for `shows` in that tab's section alone.
- `state` is optional: `compact` scrolls until the phone plate collapses, `skills` scrolls a wide sheet's Stats to Skills with the mouse wheel, `loading` never answers the request, `failed` drops the connection, and `unauthorized` answers 401.
- `actions` is optional, and lists what the player does once the page is in its `state`. See below.
- `save` is how the faked API answers any change those actions make. `held` never answers, `failed` is a 500, `stale` is refused because the sheet has changed since, and `saved` works. The last two need `sheet`, with the fields that the newer or saved sheet has instead, such as `{"notes": "…"}`.
- `given` is what the character's sheet starts with instead, such as `{"exhaustion_level": 2}`. In a list such as `resources`, rows go by id: `{"resources": {"brenna-res-hit-dice": {"current": 3}}}`. `sheet` takes the same.
- `previews` lists what Rest's previews answer, in the order the app asks, with the last one repeated. Each is the name of an example in `contracts/character-sheet/writes/rest.json`, a whole preview, or `stale`, which changes the sheet to `sheet` and is refused.
- `change` is what the step changes about an existing frame. Run `bin/compare-frames <id> --before` on the original code to keep the picture it's compared with.

An entry with `actions` pictures what they lead to:

```json
{
  "frame": "63",
  "mockup": "character-sheet",
  "route": "/characters/brenna?tab=character",
  "viewport": "390x812",
  "shows": "About Brenna",
  "save": "failed",
  "actions": [
    { "press": "Show all", "shows": "Show less" },
    {
      "type": " Ask Tamsin.",
      "into": "Notes about Brenna",
      "shows": "Not saved. Your text is kept here."
    }
  ]
}
```

- `press` clicks the middle of a control with the mouse. `type` adds text at the end of the field in `into`. Both are found by the exact name a screen reader gives them. The run fails if there's no such control, or more than one.
- `shows` is what the action leads to: the whole of a text or of a control's name, with a line break counted as a space. Every action needs it, and it can't be there already. The last one is scrolled into view for the picture.
- `at`, on a `press`, is how far across the control to click, from 0 at its left to under 1. Leave it out for the middle. A row of boxes is one control, so `0.25` clicks the first of two.
- `random`, on a `press`, is what `Math.random` returns next, in order, each from 0 to under 1. `[0.7, 0.6]` rolls 6 and 5 on two d8s.

Actions work on the fixtures and the component library. On `seeded` data the run stops, because a saved change would show in every seeded picture after it. Each entry starts from a fresh page and the original fixtures.

One Chromium takes the mockups first, with reduced motion so that dice and spinners look the same every time, then the app. A step with any `seeded` entry runs the tests from `check:smoke` against Rails before its app pictures, and takes none of those if they fail.

## Android screenshots

`bin/android-shot`, at the repository root, screenshots a route in Expo Go on an Android emulator shaped like a Pixel 9, at any system text size:

```bash
bin/android-shot /component-library --font-scale 1 --font-scale 2 --to ArmorRing --to SheetTabs
```

- `--font-scale` is the system text size. 1 is the default and 2 is Android's largest.
- `--to` scrolls down to that exact text first. Give several to get a screenshot of each, listed from top to bottom.
- `--window 720x1100` makes the screen that size in points, for tablet and desktop layouts. The size is added to the file name. The emulator goes back to the phone's size afterwards.
- `--port` uses a dev server that's already running, instead of starting one. Make sure it's this worktree's.

It runs on the fixtures, takes about two minutes, and saves to `frontend/shots/android/`. It stops the emulator and its own dev server when it finishes. Only one run happens at a time, and it refuses to start without about 4.5 GB of free memory.

To install the emulator on Linux with KVM, which takes about 6 GB of disk and accepts Google's Android SDK license:

```bash
mkdir -p ~/Android/jre ~/Android/Sdk/cmdline-tools && cd ~/Android
curl -fL 'https://api.adoptium.net/v3/binary/latest/21/ga/linux/x64/jre/hotspot/normal/eclipse' | tar xz -C jre --strip-components=1
curl -fLo tools.zip https://dl.google.com/android/repository/commandlinetools-linux-17093898_latest.zip
unzip -q tools.zip && mv cmdline-tools Sdk/cmdline-tools/latest && rm tools.zip
export JAVA_HOME=~/Android/jre ANDROID_HOME=~/Android/Sdk
bin=Sdk/cmdline-tools/latest/bin
$bin/android --no-metrics --sdk=$ANDROID_HOME sdk install platform-tools emulator system-images/android-36/default/x86_64
echo no | $bin/avdmanager create avd -n 5e-pixel-9 -k 'system-images;android-36;default;x86_64' -d pixel_9
```

These commands avoid sending usage metrics to Google. Keep it that way: install packages with `android --no-metrics`, because `sdkmanager` sends metrics and has no option to stop it, and use the `default` system image, which has no Google Play services.

The script downloads the Expo Go release that matches the project's SDK by itself.

## Checks

```bash
npm run format:check
npm run lint
npm run typecheck
npm test
npm run check:a11y
npm run check:smoke
```

`npm run format` fixes anything `format:check` reports.

`check:a11y` builds the app and checks its accessibility and hit areas in a browser, so it needs `chromium` on your `PATH`. It answers the API itself, so Rails can be off. For each new route, tab or state, export an array of cases from `scripts/a11y/pages/<screen>.js`. The loader in `scripts/a11y/pages.js` describes the fields and appends modules in filename order.

`check:smoke` builds the app and runs the whole-sheet smoke test in Chromium. It opens Brenna
from the list. After scrolling Play, it presses Right Arrow and checks the Stats tab's focus, the
tall header and the scroll position. Then it scrolls Stats, clicks Gear and checks the header and
scroll again before going back to the list. Next it holds a sheet's reply back, to check that Back
keeps keyboard focus when the sheet arrives. Then it resizes the sheet across every breakpoint and
checks that scroll positions, keyboard focus and typed text survive, that a focused control stays in
view, and that a tablet's tabs answer a real mouse press. After editing the notes it spends uses with
the mouse and the keyboard, and has a save fail. Like `check:a11y`, it answers the API itself,
so Rails can be off. `bin/check-step` runs both.

From the repository root, `bin/compare-frames` runs the same smoke test against the seeded API before
it captures a step that has `seeded` entries, such as 1.9. It resets the comparison database, starts
Rails and opens Brenna from the seeded list.
