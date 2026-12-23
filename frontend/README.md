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

The list shows the four fixture characters and ignores search and sort. Each fixture's sheet is at its name, such as `/characters/brenna`. `/characters/loading` never finishes loading, and any other id is not found. Don't set it in `.env`, or `check:a11y` and the comparison screenshots would run on the fixtures too.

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

## Android screenshots

`bin/android-shot`, at the repository root, screenshots a route in Expo Go on an Android emulator shaped like a Pixel 9, at any system text size:

```bash
bin/android-shot /component-library --font-scale 1 --font-scale 2 --to ArmorRing --to SheetTabs
```

- `--font-scale` is the system text size. 1 is the default and 2 is Android's largest.
- `--to` scrolls down to that exact text first. Give several to get a screenshot of each, listed from top to bottom.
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
scroll again before going back to the list. Like `check:a11y`, it answers the API itself, so Rails
can be off. `bin/check-step` runs both.

From the repository root, `bin/compare-frames 1.9` runs the same smoke test against the seeded
API. It resets the comparison database, starts Rails and opens Brenna from the seeded list. The phone comparisons are in
`docs/sheet-build/comparison/1.9/index.html`. Only loading and network failure interrupt requests.
