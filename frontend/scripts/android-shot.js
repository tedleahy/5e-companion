// cspell:words getprop dumpsys uiautomator sdcard screencap restorecon devmenu sharedpreferences prefs swangle
const { execFileSync, spawn } = require('node:child_process');
const {
    createWriteStream,
    existsSync,
    mkdirSync,
    readFileSync,
    writeFileSync,
} = require('node:fs');
const { createServer } = require('node:net');
const { homedir } = require('node:os');
const path = require('node:path');
const { Readable } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { setTimeout: sleep } = require('node:timers/promises');

const { hasText, parseArgs, parseNodes, shotName, sdkMajor } = require('./android/parse');

const ANDROID = path.join(homedir(), 'Android');
const ADB = path.join(ANDROID, 'Sdk/platform-tools/adb');
const EMULATOR = path.join(ANDROID, 'Sdk/emulator/emulator');
const AVD = '5e-pixel-9';
// Not the emulator's default port, so a phone or another emulator is never driven by mistake.
const EMULATOR_PORT = 5580;
const EXPO_GO = 'host.exp.exponent';
const SHOTS = path.resolve(__dirname, '../shots/android');

/** Free memory the emulator needs, in megabytes. It uses about 3100 of them. */
const EMULATOR_MEMORY = 3600;
/** Free memory Metro needs, in megabytes. */
const METRO_MEMORY = 900;

/** The phone's width and height, in pixels. */
const SCREEN = { width: 1080, height: 2424 };
/** The density `--window` uses, which is common on tablets: two pixels to a point. */
const WINDOW_DENSITY = 320;
/** How far down the screen a `--to` target is left, in pixels, clear of the status bar. */
const TARGET_TOP = 260;

/** Screenshots the route at each text size, then stops whatever it started. */
async function main() {
    const options = parseArgs(process.argv.slice(2));
    checkReady(options.port === null);

    const started = [];
    const stop = () => started.splice(0).forEach((child) => killGroup(child));
    // Without this, Ctrl-C would leave the emulator holding its memory.
    for (const signal of ['SIGINT', 'SIGTERM']) {
        process.on(signal, () => {
            stop();
            process.exit(1);
        });
    }

    try {
        const port = options.port ?? (await freePort());
        if (options.port === null) started.push(startMetro(port));
        started.push(startEmulator());
        await Promise.all([waitForMetro(port), waitForBoot()]);
        // The emulator remembers its size, so this also undoes one left by an interrupted run.
        resetScreen();
        const screen = options.window ? resizeScreen(options.window) : SCREEN;
        await installExpoGo();
        // Built before the app opens, so the app isn't left waiting on a slow first build.
        await buildBundle(port);

        mkdirSync(SHOTS, { recursive: true });
        for (const fontScale of options.fontScales) {
            await shootAt(fontScale, port, screen, options).catch((error) => {
                const file = saveScreen('failed.png');
                throw new Error(`${error.message}\nThe screen at the time: ${file}`);
            });
        }
    } finally {
        await shutDownEmulator(options.window !== null);
        stop();
    }
}

/** Throws when the emulator isn't installed or there isn't the memory to run it. */
function checkReady(needsMetro) {
    if (!existsSync(ADB) || !existsSync(EMULATOR)) {
        throw new Error('The emulator is not installed. See "Android screenshots" in README.md.');
    }
    const needed = EMULATOR_MEMORY + (needsMetro ? METRO_MEMORY : 0);
    const free = Number(/MemAvailable:\s+(\d+)/.exec(readFileSync('/proc/meminfo', 'utf8'))[1]);
    const freeMegabytes = Math.round(free / 1024);
    // Running out makes the kernel kill processes, which has taken a whole agent session with it.
    if (freeMegabytes < needed) {
        throw new Error(
            `Needs ${needed} MB of free memory and there is ${freeMegabytes} MB. ` +
                'Stop a dev server, or ask the plan owner what can be closed.',
        );
    }
}

/** Resolves to a port nothing is listening on. */
function freePort() {
    return new Promise((resolve, reject) => {
        const server = createServer();
        server.on('error', reject);
        server.listen(0, '127.0.0.1', () => {
            const { port } = server.address();
            server.close(() => resolve(port));
        });
    });
}

/**
 * Asks the emulator to shut down, so it saves its disk cleanly, and gives it 15 seconds to.
 *
 * @param resized - Whether to put it back to the phone's size first.
 */
async function shutDownEmulator(resized) {
    try {
        if (resized) {
            resetScreen();
            // Android writes settings to disk a couple of seconds late, and `emu kill` won't wait.
            await sleep(3000);
            shell('sync');
        }
        adb('emu', 'kill');
        await waitFor('the emulator to stop', 15, () => {
            const devices = execFileSync(ADB, ['devices']).toString();
            return !devices.includes(`emulator-${EMULATOR_PORT}`);
        });
        // It leaves adb's list a little before it has finished writing.
        await sleep(3000);
    } catch {
        // It never started, or it hung. The caller force-stops it either way.
    }
}

function startMetro(port) {
    return startGroup('npx', ['expo', 'start', '--port', String(port)], {
        EXPO_PUBLIC_FIXTURES: 'true',
    });
}

function startEmulator() {
    return startGroup(EMULATOR, [
        ...['-avd', AVD, '-port', String(EMULATOR_PORT)],
        ...['-no-window', '-no-audio', '-no-boot-anim', '-no-snapshot', '-no-metrics'],
        // Without a window the emulator can't use the graphics chip, and hangs if told to.
        ...['-gpu', 'swangle'],
    ]);
}

/** Starts a command in its own process group, so everything it starts can be stopped with it. */
function startGroup(command, args, env = {}) {
    const child = spawn(command, args, {
        detached: true,
        env: { ...process.env, ...env },
        stdio: 'ignore',
    });
    child.on('error', (error) => console.error(`${command}: ${error.message}`));
    return child;
}

/** Stops a process group for good. A hung emulator ignores anything gentler. */
function killGroup(child) {
    try {
        process.kill(-child.pid, 'SIGKILL');
    } catch {
        // It has already exited.
    }
}

/** Runs adb on this script's emulator and returns its output. */
function adb(...args) {
    return execFileSync(ADB, ['-s', `emulator-${EMULATOR_PORT}`, ...args], {
        maxBuffer: 64 * 1024 * 1024,
        stdio: ['ignore', 'pipe', 'pipe'],
        timeout: 120000,
    });
}

function shell(command) {
    return adb('shell', command).toString().trim();
}

/** Calls `check` until it returns something truthy, treating a throw as not yet. */
async function waitFor(what, seconds, check) {
    const deadline = Date.now() + seconds * 1000;
    while (Date.now() < deadline) {
        const result = await Promise.resolve()
            .then(check)
            .catch(() => null);
        if (result) return result;
        await sleep(1000);
    }
    throw new Error(`Gave up waiting for ${what} after ${seconds} seconds`);
}

function waitForMetro(port) {
    return waitFor('Metro', 90, async () => (await fetch(`http://127.0.0.1:${port}/status`)).ok);
}

function waitForBoot() {
    return waitFor('the emulator', 180, () => shell('getprop sys.boot_completed') === '1');
}

/**
 * Makes the emulator's screen the size of a window, and returns that size in pixels.
 *
 * @param window - The `width` and `height` to have, in points.
 */
function resizeScreen(window) {
    // Android counts 160 pixels to the inch as one to a point.
    const scale = WINDOW_DENSITY / 160;
    const screen = { width: window.width * scale, height: window.height * scale };
    shell(`wm size ${screen.width}x${screen.height} && wm density ${WINDOW_DENSITY}`);
    return screen;
}

/** Puts the emulator's screen back to the phone's size. */
function resetScreen() {
    shell('wm size reset && wm density reset');
}

/** Installs the Expo Go release for the project's SDK, unless the emulator already has it. */
async function installExpoGo() {
    const expo = readFileSync(require.resolve('expo/package.json'), 'utf8');
    const major = sdkMajor(JSON.parse(expo).version);
    const installed = /versionName=(\d+)/.exec(shell(`dumpsys package ${EXPO_GO}`))?.[1];
    if (installed === major) return;

    const apk = path.join(ANDROID, 'expo-go', `${major}.apk`);
    if (!existsSync(apk)) {
        const versions = await (await fetch('https://api.expo.dev/v2/versions/latest')).json();
        const url = versions.data.sdkVersions[`${major}.0.0`].androidClientUrl;
        mkdirSync(path.dirname(apk), { recursive: true });
        // Renamed once it's whole, so an interrupted download isn't installed next time.
        await pipeline(Readable.fromWeb((await fetch(url)).body), createWriteStream(`${apk}.part`));
        execFileSync('mv', [`${apk}.part`, apk]);
    }
    if (installed) adb('uninstall', EXPO_GO);
    adb('install', apk);
    await hideDeveloperMenu();
}

/** The settings that keep Expo Go's first-run sheet and floating button from covering the app. */
const EXPO_GO_SETTINGS = {
    'expo.modules.devmenu.sharedpreferences': { showsAtLaunch: false, showFab: false },
    'host.exp.exponent.SharedPreferences': { is_onboarding_finished: true },
};

async function hideDeveloperMenu() {
    const data = `/data/data/${EXPO_GO}`;
    const folder = `${data}/shared_prefs`;

    // Only root can write another app's settings.
    adb('root');
    await waitFor('adb as root', 30, () => shell('id -u') === '0');
    shell(`mkdir -p ${folder}`);
    for (const [file, settings] of Object.entries(EXPO_GO_SETTINGS)) {
        const entries = Object.entries(settings)
            .map(([name, value]) => `<boolean name="${name}" value="${value}" />`)
            .join('');
        shell(`echo '<map>${entries}</map>' > ${folder}/${file}.xml`);
    }
    shell(`chown -R $(stat -c %U:%G ${data}) ${folder}`);
    shell(`restorecon -R ${folder}`);
}

/** Has Metro build the Android bundle, and throws when it can't. */
async function buildBundle(port) {
    const manifest = await fetch(`http://127.0.0.1:${port}/`, {
        headers: { 'expo-platform': 'android', accept: 'application/expo+json' },
    });
    const text = await manifest.text();
    const { launchAsset } = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
    const bundle = await fetch(launchAsset.url);
    const body = await bundle.text();
    if (!bundle.ok) throw new Error(`The app doesn't build:\n${body.slice(0, 2000)}`);
}

/** Opens the route at one text size and screenshots it, or each `--to` target in it. */
async function shootAt(fontScale, port, screen, { route, targets, window }) {
    await closeApp();
    shell(`settings put system font_scale ${fontScale}`);
    // The screen can only be read while nothing moves, and the app holds its spinner still for this.
    for (const name of ['window_animation', 'transition_animation', 'animator_duration']) {
        shell(`settings put global ${name}_scale 0`);
    }
    // Set every time, because restarting adb as root drops it.
    adb('reverse', `tcp:${port}`, `tcp:${port}`);
    const url = `exp://127.0.0.1:${port}/--${route}`;
    shell(`am start -W -a android.intent.action.VIEW -d '${url}' ${EXPO_GO}`);
    await waitForApp();

    for (const target of targets.length > 0 ? targets : [null]) {
        if (target !== null) await scrollTo(target, screen);
        console.log(saveScreen(shotName(route, target, fontScale, window)));
    }
}

/**
 * Closes Expo Go and waits for Android to drop its window, which takes about a second. Reopening it
 * sooner makes Expo Go find the old window, switch to that and close.
 */
async function closeApp() {
    shell(`am force-stop ${EXPO_GO}`);
    await waitFor('the app to close', 30, () => {
        return !shell('dumpsys activity activities').includes(`${EXPO_GO}/`);
    });
}

/** Saves what's on the emulator's screen and returns the file's path from the repository root. */
function saveScreen(name) {
    const file = path.join(SHOTS, name);
    writeFileSync(file, adb('exec-out', 'screencap', '-p'));
    return path.relative(path.resolve(__dirname, '../..'), file);
}

/** Everything on screen with text or a label, as `{ text, label, top, app }`. */
function readScreen() {
    shell('uiautomator dump /sdcard/screen.xml');
    return parseNodes(adb('exec-out', 'cat', '/sdcard/screen.xml').toString());
}

/** Waits until the app shows some text and has stopped changing. */
async function waitForApp() {
    let last = null;
    await waitFor('the app to load', 90, () => {
        const nodes = readScreen().filter((node) => node.app === EXPO_GO);
        const now = JSON.stringify(nodes);
        const settled = nodes.length > 0 && now === last;
        last = now;
        return settled;
    });
}

/** Scrolls down until `target` is near the top of the screen, or as close as the page allows. */
async function scrollTo(target, screen) {
    let last = null;
    for (;;) {
        const nodes = readScreen();
        const found = nodes.find((node) => hasText(node, target));
        if (found) {
            const distance = found.top - TARGET_TOP;
            // Slow enough not to fling past it.
            if (distance > 60) await swipeUp(distance, 900, screen);
            return;
        }
        const now = JSON.stringify(nodes);
        if (now === last) {
            throw new Error(`"${target}" isn't below here. List --to targets from top to bottom.`);
        }
        last = now;
        await swipeUp(1500, 400, screen);
    }
}

async function swipeUp(distance, milliseconds, screen) {
    const x = screen.width / 2;
    const from = screen.height - 300;
    shell(`input swipe ${x} ${from} ${x} ${Math.max(from - distance, 150)} ${milliseconds}`);
    await sleep(500);
}

main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
});
