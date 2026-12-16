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

The list shows the four fixture characters and ignores search and sort. Each fixture's sheet is at its name, such as `/characters/brenna`. `/characters/loading` never finishes loading, and any other id is not found. If you turn the mode on or off and nothing changes, start Expo with `--clear`. Don't set it in `.env`, or `check:a11y` and the comparison screenshots would run on the fixtures too.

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

## Checks

```bash
npm run format:check
npm run lint
npm run typecheck
npm test
npm run check:a11y
```

`npm run format` fixes anything `format:check` reports.

`check:a11y` builds the app and checks its accessibility and hit areas in a browser, so it needs `chromium` on your `PATH`. It answers the API itself, so Rails can be off. Add a page to `scripts/a11y/pages.js` for every new route, tab and state.
