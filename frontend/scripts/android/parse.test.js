// cspell:words Couldn apos armorring
const { hasText, parseArgs, parseNodes, shotName } = require('./parse');

describe('parseArgs', () => {
    it('defaults to the normal text size, its own Metro and a phone', () => {
        expect(parseArgs(['/'])).toEqual({
            route: '/',
            fontScales: [1],
            targets: [],
            port: null,
            window: null,
        });
    });

    it('takes several text sizes and targets, in order', () => {
        const args = ['/component-library', '--font-scale', '1', '--to', 'ArmorRing'];

        expect(parseArgs([...args, '--font-scale', '2', '--to', 'Mark', '--port', '8081'])).toEqual(
            {
                route: '/component-library',
                fontScales: [1, 2],
                targets: ['ArmorRing', 'Mark'],
                port: 8081,
                window: null,
            },
        );
    });

    it('takes a window size in points', () => {
        expect(parseArgs(['/', '--window', '720x1100']).window).toEqual({
            width: 720,
            height: 1100,
        });
    });

    it('accepts a route with query parameters', () => {
        expect(parseArgs(['/characters/brenna?tab=spells'])).toEqual({
            route: '/characters/brenna?tab=spells',
            fontScales: [1],
            targets: [],
            port: null,
            window: null,
        });
    });

    it.each([
        ['no route', []],
        ['two routes', ['/', '/characters/brenna']],
        ['a route without a slash', ['component-library']],
        ['a route that could run a command', ["/'; reboot; '"]],
        ['a query parameter that could run a command', ['/characters/brenna?tab=spells;reboot']],
        ['an option without a value', ['/', '--to']],
        ['a text size that is not a number', ['/', '--font-scale', 'big']],
        ['a window without a height', ['/', '--window', '720']],
        ['a window with no width', ['/', '--window', '0x1100']],
        ['a window that could run a command', ['/', '--window', '720x1100;reboot']],
        ['an unknown option', ['/', '--width', '390']],
    ])('shows the usage for %s', (_case, args) => {
        expect(() => parseArgs(args)).toThrow('Usage: bin/android-shot');
    });
});

describe('parseNodes', () => {
    it('keeps nodes with text or a label, with their top edge and app', () => {
        const xml = `<hierarchy>
            <node index="0" text="" package="app" content-desc="" bounds="[0,0][1080,2424]">
            <node text="Couldn&apos;t load" package="app" content-desc="" bounds="[42,-8][500,90]" />
            <node text="" package="app" content-desc="13 AC, armor class" bounds="[9,310][99,400]" />
            </node></hierarchy>`;
        const nodes = parseNodes(xml);

        expect(nodes).toEqual([
            { text: "Couldn't load", label: '', top: -8, app: 'app' },
            { text: '', label: '13 AC, armor class', top: 310, app: 'app' },
        ]);

        expect(hasText(nodes[0], "Couldn't load")).toBe(true);

        expect(hasText(nodes[1], '13 AC, armor class')).toBe(true);

        expect(hasText(nodes[1], '13 AC')).toBe(false);
    });
});

describe('shotName', () => {
    it.each([
        ['/', null, 1, 'characters-1x.png'],
        ['/characters/brenna', null, 1.3, 'characters-brenna-1.3x.png'],
        ['/characters/brenna?tab=spells', null, 2, 'characters-brenna-tab-spells-2x.png'],
        ['/component-library', 'ArmorRing', 2, 'component-library-armorring-2x.png'],
    ])('names %s at %s', (route, target, fontScale, name) => {
        expect(shotName(route, target, fontScale, null)).toBe(name);
    });

    it('adds the window size, so a tablet does not replace the phone', () => {
        const window = { width: 720, height: 1100 };

        expect(shotName('/', null, 2, window)).toBe('characters-720x1100-2x.png');
    });
});
