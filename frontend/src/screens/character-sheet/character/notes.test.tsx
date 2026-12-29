import { act, fireEvent, screen } from '@testing-library/react-native';
import { Profiler } from 'react';
import { AccessibilityInfo, AppState, Platform, View } from 'react-native';

import type { CharacterSheet } from '@/api/character-sheet';
import { characterSheetQueryKey } from '@/api/characters';
import { useCharacterSheet } from '@/hooks/use-character-sheet';
import { holdRequests, stopHoldingRequests, type HeldRequest } from '@/test-utils/held-requests';
import { createTestQueryClient, renderWithQuery } from '@/test-utils/render-with-query';
import { loadSheetFixture, type SheetFixtureName } from '@/test-utils/sheet-fixtures';
import { setFontScale, setWindow } from '@/test-utils/window';
import { colors } from '@/theme';

import { Notes } from './notes';

/** Every request the app has sent, for the test to answer. */
let requests: HeldRequest[];

beforeEach(async () => {
    requests = holdRequests();
    await setWindow({ width: 390, fontScale: 1 });
});

afterEach(() => {
    stopHoldingRequests();
    jest.restoreAllMocks();
});

/** The height of one line of a note at normal text size, and the space above and below them. */
const LINE = 19;
const PADDING = 10;
/** How long typing has to stop before a save, in milliseconds. */
const PAUSE = 900;

function LiveNotes({ id }: { id: string }) {
    const { data } = useCharacterSheet(id);
    return data ? <Notes sheet={data} /> : null;
}

/** A client that already has a fixture's sheet, with its notes replaced, and never fetches it again. */
function clientWith(name: SheetFixtureName, notes: string | null) {
    const client = createTestQueryClient();
    client.setQueryDefaults(characterSheetQueryKey(name), {
        staleTime: Infinity,
        gcTime: Infinity,
    });
    client.setQueryData(characterSheetQueryKey(name), sheetWith(name, notes));
    return client;
}

/** A fixture's sheet with other notes, as Rails would send it at a version. */
function sheetWith(name: SheetFixtureName, notes: string | null, lock_version = 0): CharacterSheet {
    return { ...loadSheetFixture(name), notes, lock_version };
}

/** Shows Thorn's notes, already loaded. */
async function openNotes(notes: string | null, client = clientWith('thorn', notes)) {
    return renderWithQuery(<LiveNotes id="thorn" />, client);
}

const field = () => screen.getByLabelText(/notes about/i);
const button = (name: string) => screen.getByRole('button', { name });
const type = (text: string) => fireEvent.changeText(field(), text);
const pause = (ms = PAUSE) => act(() => jest.advanceTimersByTimeAsync(ms));

/** Answers a save as Rails does, with the text it was sent. */
async function save(request: HeldRequest, lock_version: number) {
    const { notes } = request.body as { notes: string | null };
    await act(() => request.respond(200, sheetWith('thorn', notes, lock_version)));
}

/** Answers with one of the API's errors. */
async function refuse(request: HeldRequest, status: number, error: object) {
    await act(() => request.respond(status, { error }));
}

/** What each save so far asked for. */
const savedTexts = () =>
    requests
        .filter(({ method }) => method === 'PATCH')
        .map(({ body }) => (body as { notes: string | null }).notes);

/** Types a draft, then has Rails refuse it because the tablet saved `newer` first. */
async function clash(draft: string, newer: string | null) {
    await type(draft);
    await pause();
    await refuse(requests[0], 409, { code: 'stale_version' });
    await act(() => requests[1].respond(200, sheetWith('thorn', newer, 5)));
}

/** Reports how tall the note's text came out, as the device does once it has wrapped the lines. */
async function layOut(height: number) {
    await fireEvent(screen.getByTestId('note-text', { includeHiddenElements: true }), 'layout', {
        nativeEvent: { layout: { x: 0, y: 0, width: 300, height } },
    });
}

describe('the field', () => {
    it('holds the note, named for the character', async () => {
        await openNotes('Owes the forge a favor.');

        expect(screen.getByLabelText('Notes about Thorn')).toHaveProp(
            'value',
            'Owes the forge a favor.',
        );

        expect(field()).toHaveStyle({ minHeight: 44 });
    });

    it.each([
        ['Tap', 390],
        ['Tap', 1180],
        ['Click', 1440],
    ])('is empty without a note, and says to %s at %d wide', async (verb, width) => {
        await setWindow({ width, height: 900 });
        await openNotes(null);

        expect(field()).toHaveProp('value', '');

        expect(field()).toHaveProp('placeholder', `${verb} to add a note`);
    });

    it('shows six lines whole, with no button', async () => {
        await openNotes('Owes the forge a favor.');
        await layOut(6 * LINE);

        expect(screen.getByTestId('note')).toHaveStyle({
            height: 6 * LINE + 2 * PADDING,
            backgroundColor: colors.wash,
            boxShadow: `inset 0 0 0 1.5px ${colors.rule}`,
        });

        expect(screen.queryByRole('button')).toBeNull();
    });

    it('folds a seventh line away until Show all is pressed', async () => {
        await openNotes('Owes the forge a favor.');
        await layOut(7 * LINE);

        // No space under the last line, or the top of the seventh would show in it.
        expect(screen.getByTestId('note')).toHaveStyle({
            height: 6 * LINE + PADDING,
            overflow: 'hidden',
        });

        expect(button('Show all')).toBeCollapsed();

        await fireEvent.press(button('Show all'));

        expect(screen.getByTestId('note')).toHaveStyle({ height: 7 * LINE + 2 * PADDING });

        expect(button('Show less')).toBeExpanded();

        await fireEvent.press(button('Show less'));

        expect(screen.getByTestId('note')).toHaveStyle({ height: 6 * LINE + PADDING });
    });

    it('keeps typing on the sheet in landscape, where Android would cover it with its own editor', async () => {
        await openNotes(null);

        expect(field()).toHaveProp('disableFullscreenUI', true);
    });

    it('never folds the input itself, so a drag over it has nothing in it to scroll', async () => {
        await openNotes('Owes the forge a favor.');
        await layOut(7 * LINE);

        expect(field()).toHaveStyle({ minHeight: 7 * LINE + 2 * PADDING });

        expect(field()).toHaveProp('scrollEnabled', false);
    });

    it('opens with focus, draws its ring, and stays open once it loses it', async () => {
        await openNotes('Owes the forge a favor.');
        await layOut(7 * LINE);
        await fireEvent(field(), 'focus');

        expect(screen.getByTestId('note')).toHaveStyle({
            height: 7 * LINE + 2 * PADDING,
            boxShadow: `inset 0 0 0 2px ${colors.structural}`,
        });

        await fireEvent(field(), 'blur');

        expect(screen.getByTestId('note')).toHaveStyle({
            height: 7 * LINE + 2 * PADDING,
            boxShadow: `inset 0 0 0 1.5px ${colors.rule}`,
        });
    });

    it.each([
        ['an empty note', ''],
        ['a note that ends in a new line', 'Owes the forge a favor.\n'],
    ])('measures the last line of %s, where the player types next', async (_, notes) => {
        await openNotes(notes);

        // A browser leaves out a last line with nothing on it.
        expect(screen.getByTestId('note-text', { includeHiddenElements: true })).toHaveTextContent(
            `${notes}\u200b`,
            { normalizer: (text) => text },
        );
    });

    it('counts lines at the size the text is drawn', async () => {
        await setFontScale(2);
        await openNotes('Owes the forge a favor.');
        await layOut(6 * LINE * 2);

        expect(screen.queryByRole('button')).toBeNull();

        await layOut(7 * LINE * 2);

        expect(screen.getByTestId('note')).toHaveStyle({ height: 6 * LINE * 2 + PADDING });
    });

    it('folds at a whole line when the device rounds line heights up', async () => {
        await openNotes('Owes the forge a favor.');
        await layOut(6 * 19.5);

        expect(screen.queryByRole('button')).toBeNull();

        await layOut(8 * 19.5);

        expect(screen.getByTestId('note')).toHaveStyle({ height: 6 * 19.5 + PADDING });
    });

    it('makes Show all 44 points tall to press', async () => {
        await openNotes('Owes the forge a favor.');
        await layOut(7 * LINE);

        expect(button('Show all')).toHaveStyle({ minHeight: 20 });

        expect(button('Show all')).toHaveProp('hitSlop', { top: 6, bottom: 18 });
    });

    it.each([
        ['scrolls to the button when the keyboard is on it', {}, 1],
        ['leaves the scroll alone for a mouse', null, 0],
    ])('%s, as the note opens', async (_, focusVisible, scrolls) => {
        jest.replaceProperty(Platform, 'OS', 'web');
        const scrollIntoView = jest.fn();
        // Stand in for the DOM methods that a view's ref has in a browser.
        const dom = { scrollIntoView, querySelector: () => focusVisible };
        const viewProto = View.prototype as unknown as Record<string, unknown>;
        const { scrollIntoView: originalScroll, querySelector: originalQuery } = viewProto;
        Object.assign(viewProto, dom);

        try {
            await openNotes('Owes the forge a favor.');
            await layOut(7 * LINE);
            scrollIntoView.mockClear();
            await fireEvent.press(button('Show all'));

            expect(scrollIntoView).toHaveBeenCalledTimes(scrolls);

            if (scrolls) expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' });
        } finally {
            Object.assign(viewProto, {
                scrollIntoView: originalScroll,
                querySelector: originalQuery,
            });
        }
    });
});

describe('saving', () => {
    it('waits for typing to pause, then says Saving until Rails has the text', async () => {
        await openNotes(null);
        await type('The bell');
        await pause(PAUSE - 1);
        await type('The bell rang');
        await pause(PAUSE - 1);

        expect(requests).toHaveLength(0);

        expect(screen.getByText('Saving')).toBeOnTheScreen();

        await pause(1);

        expect(savedTexts()).toEqual(['The bell rang']);

        expect(screen.getByText('Saving')).toBeOnTheScreen();

        await save(requests[0], 1);

        expect(screen.getByRole('status')).toHaveTextContent('Saved');

        expect(field()).toHaveProp('value', 'The bell rang');
    });

    it('sends what is typed during a slow save next, and is saved only after that', async () => {
        await openNotes(null);
        await type('One');
        await pause();
        await type('One, two');
        await pause();
        await save(requests[0], 1);

        expect(screen.getByText('Saving')).toBeOnTheScreen();

        expect(field()).toHaveProp('value', 'One, two');

        expect(savedTexts()).toEqual(['One', 'One, two']);

        await save(requests[1], 2);

        expect(screen.getByText('Saved')).toBeOnTheScreen();
    });

    it('saves at once when the field loses focus, and only then', async () => {
        await openNotes(null);
        await type('The bell rang');
        await fireEvent(field(), 'blur');

        expect(savedTexts()).toEqual(['The bell rang']);

        await pause();
        await save(requests[0], 1);
        await fireEvent(field(), 'blur');

        expect(requests).toHaveLength(1);
    });

    it('saves at once when its tab closes, and shows the draft when it opens again', async () => {
        const { client, unmount } = await openNotes(null);
        await type('The bell rang');
        await unmount();

        expect(savedTexts()).toEqual(['The bell rang']);

        await act(() => requests[0].drop());
        await act(() => requests[1].drop());
        await openNotes(null, client);

        expect(field()).toHaveProp('value', 'The bell rang');

        expect(screen.getByText('Not saved. Your text is kept here.')).toBeOnTheScreen();
    });

    it.each(['inactive', 'background'] as const)('saves at once as the app goes %s', async (to) => {
        const listen = jest.spyOn(AppState, 'addEventListener');
        await openNotes(null);
        const changes = listen.mock.calls.filter(([event]) => event === 'change');
        await type('The bell rang');
        await act(async () => changes.forEach(([, listener]) => listener('active')));

        expect(requests).toHaveLength(0);

        await act(async () => changes.forEach(([, listener]) => listener(to)));

        expect(savedTexts()).toEqual(['The bell rang']);
    });

    it('clears the note when the field is emptied', async () => {
        await openNotes('Owes the forge a favor.');
        await type('');
        await pause();

        expect(savedTexts()).toEqual([null]);

        await save(requests[0], 1);

        expect(field()).toHaveProp('value', '');

        expect(screen.getByText('Saved')).toBeOnTheScreen();
    });

    it('never goes back to the old note while the saved sheet arrives', async () => {
        const client = clientWith('thorn', 'Old');
        const shown: string[] = [];
        let isOpen = false;
        await renderWithQuery(
            <Profiler id="notes" onRender={() => isOpen && shown.push(field().props.value)}>
                <LiveNotes id="thorn" />
            </Profiler>,
            client,
        );
        await type('New');
        await pause();
        isOpen = true;
        await save(requests[0], 1);

        expect(shown.length).toBeGreaterThan(0);

        expect(new Set(shown)).toEqual(new Set(['New']));
    });

    it('stops saying Saved once a refresh brings another note', async () => {
        const { client } = await openNotes(null);
        await type('Mine');
        await pause();
        await save(requests[0], 1);

        expect(screen.getByText('Saved')).toBeOnTheScreen();

        await act(async () => {
            client.setQueryData(
                characterSheetQueryKey('thorn'),
                sheetWith('thorn', 'From the tablet', 2),
            );
            await jest.advanceTimersByTimeAsync(0);
        });

        expect(field()).toHaveProp('value', 'From the tablet');

        expect(screen.queryByText('Saved')).toBeNull();
    });
});

describe('a save that fails', () => {
    it('keeps the text and tries again when asked', async () => {
        await openNotes(null);
        await type('The bell rang');
        await pause();
        await act(() => requests[0].drop());
        await act(() => requests[1].respond(200, sheetWith('thorn', null)));

        expect(screen.getByRole('alert')).toHaveTextContent('Not saved. Your text is kept here.');

        expect(screen.getByRole('alert')).toHaveStyle({ color: colors.accentText });

        expect(field()).toHaveProp('value', 'The bell rang');

        // Losing focus isn't more typing, and would take Try again from under the finger.
        await fireEvent(field(), 'blur');

        expect(savedTexts()).toHaveLength(1);

        await fireEvent.press(button('Try again'));

        expect(savedTexts()).toEqual(['The bell rang', 'The bell rang']);

        expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();

        await save(requests[2], 1);

        expect(screen.getByText('Saved')).toBeOnTheScreen();
    });

    it('sends more typing once when Try again comes before the pause', async () => {
        await openNotes(null);
        await type('The bell');
        await pause();
        await refuse(requests[0], 422, { code: 'invalid_input', message: 'No.' });
        await type('The bell rang');
        await fireEvent.press(button('Try again'));
        await refuse(requests[1], 422, { code: 'invalid_input', message: 'No.' });
        await pause();

        expect(savedTexts()).toEqual(['The bell', 'The bell rang']);
    });

    it('sends more typing once when Keep my draft comes before the pause', async () => {
        await openNotes(null);
        await clash('Mine', 'Theirs');
        await type('Mine again');
        await fireEvent.press(button('Keep my draft'));
        await refuse(requests[2], 422, { code: 'invalid_input', message: 'No.' });
        await pause();

        expect(savedTexts()).toEqual(['Mine', 'Mine again']);
    });

    it('tries again after more typing, and says it failed until then', async () => {
        await openNotes(null);
        await type('The bell');
        await pause();
        await refuse(requests[0], 422, { code: 'invalid_input' });
        await type('The bell rang');

        expect(screen.getByRole('alert')).toBeOnTheScreen();

        await pause();

        expect(savedTexts()).toEqual(['The bell', 'The bell rang']);
    });

    it.each([
        [
            "Rails' own reason",
            'The bell',
            422,
            { code: 'invalid_input', message: 'Paste these notes as plain text.' },
            'Not saved. Paste these notes as plain text.',
        ],
        [
            'what to do about half an emoji that Rails could not read',
            'The bell \ud83d',
            422,
            { code: 'invalid_input', message: "That change couldn't be read. Reload the sheet." },
            'Not saved. Part of an emoji or symbol is missing. Delete it and try again.',
        ],
        [
            'what to do about half an emoji that Rails refused without a reason',
            'The \udc09 bell',
            400,
            { status: 400, error: 'Bad Request' },
            'Not saved. Part of an emoji or symbol is missing. Delete it and try again.',
        ],
        [
            "Rails' own reason when every emoji is whole",
            'The bell \ud83d\udd14',
            422,
            { code: 'invalid_input', message: 'Paste these notes as plain text.' },
            'Not saved. Paste these notes as plain text.',
        ],
        [
            'that the player is signed out',
            'The bell',
            401,
            { code: 'unauthorized', message: 'Send a bearer token.' },
            "Not saved. You're not signed in. Your text is kept here.",
        ],
    ])('gives %s', async (_, typed, status, error, text) => {
        await openNotes(null);
        await type(typed);
        await pause();
        await refuse(requests[0], status, error);

        expect(screen.getByText(text)).toBeOnTheScreen();

        expect(field()).toHaveProp('value', typed);
    });

    it('makes Try again 44 points tall to press', async () => {
        await openNotes(null);
        await type('The bell rang');
        await pause();
        await refuse(requests[0], 422, { code: 'invalid_input' });

        expect(button('Try again')).toHaveStyle({ minHeight: 28 });

        expect(button('Try again')).toHaveProp('hitSlop', { top: 6, bottom: 13 });
    });
});

describe('a note changed on another device', () => {
    const SHARED = 'Session 12: the ring.\nSession 13: the map.';

    it('pauses saving and shows both notes', async () => {
        await openNotes(SHARED);
        await clash(`${SHARED}\nMine`, `${SHARED}\nTheirs\nAnd more`);

        expect(screen.getByText('Saving is paused')).toBeOnTheScreen();

        const strip = screen.getByTestId('warning-strip');

        expect(strip).toHaveTextContent(
            'This note changed on another device. Choose which one to keep. The other is deleted.',
        );

        expect(strip.parent).toHaveProp('role', 'alert');

        expect(screen.getByText('The newer note, from where it differs')).toBeOnTheScreen();

        expect(screen.getByText('Theirs\nAnd more')).toBeOnTheScreen();

        expect(screen.getByLabelText('Your draft of the notes about Thorn')).toHaveProp(
            'value',
            `${SHARED}\nMine`,
        );

        expect(screen.getByText('Kept on this device until you choose.')).toBeOnTheScreen();
    });

    it.each([
        ['is only the start of the draft', SHARED, `${SHARED}\nMine`, 'The newer note', SHARED],
        ['was cleared', null, 'Mine', 'The newer note', 'Blank'],
        ['has only spaces and lines', ' \n ', 'Mine', 'The newer note', 'Blank'],
    ])('shows a newer note that %s', async (_, newer, draft, label, shown) => {
        await openNotes('Old');
        await clash(draft, newer);

        expect(screen.getByText(label)).toBeOnTheScreen();

        expect(screen.getByTestId('newer-note')).toHaveTextContent(shown, {
            normalizer: (text) => text,
        });
    });

    it('saves nothing until the player chooses, however much they type or leave', async () => {
        const listen = jest.spyOn(AppState, 'addEventListener');
        const { client, unmount } = await openNotes('Old');
        await clash('Mine', 'Theirs');
        await type('Mine, and more');
        await pause();
        await type('Mine, and more still');
        await fireEvent(field(), 'blur');
        await type('Mine, at last');
        await act(async () => listen.mock.calls.forEach(([, listener]) => listener('background')));
        await unmount();
        await openNotes('Old', client);

        expect(savedTexts()).toEqual(['Mine']);

        expect(field()).toHaveProp('value', 'Mine, at last');

        expect(screen.getByText('Saving is paused')).toBeOnTheScreen();
    });

    it('shows the newer note when the player uses it', async () => {
        await openNotes('Old');
        await clash('Mine', 'Theirs');
        await fireEvent.press(button('Use the newer note'));

        expect(field()).toHaveProp('value', 'Theirs');

        expect(screen.getByText('Saves as you type')).toBeOnTheScreen();

        expect(savedTexts()).toEqual(['Mine']);
    });

    it('saves the draft over it when the player keeps theirs', async () => {
        await openNotes('Old');
        await clash('Mine', 'Theirs');
        await type('Mine, longer');
        await fireEvent.press(button('Keep my draft'));

        expect(requests.at(-1)).toMatchObject({
            method: 'PATCH',
            body: { notes: 'Mine, longer', lock_version: 5 },
        });

        await save(requests.at(-1)!, 6);

        expect(screen.getByText('Saved')).toBeOnTheScreen();
    });

    it('keeps the field itself, so typing is not interrupted', async () => {
        await openNotes('Old');
        const before = field();
        await clash('Mine', 'Theirs');

        expect(field()).toBe(before);
    });
});

it('starts open when it comes back with an unsaved draft', async () => {
    const { client, unmount } = await openNotes(null);
    await type('A long note');
    await pause();
    await refuse(requests[0], 422, { code: 'invalid_input' });
    await unmount();
    await openNotes(null, client);
    await layOut(9 * LINE);

    expect(button('Show less')).toBeExpanded();
});

it('tells native screen readers of what was saved, failed or clashed', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockReturnValue();
    await openNotes('Old');
    await type('One');
    await pause();
    await save(requests[0], 1);

    expect(announce).toHaveBeenLastCalledWith('Saved');

    await type('Two');
    await pause();
    await refuse(requests[1], 401, { code: 'unauthorized' });

    expect(announce).toHaveBeenLastCalledWith(
        "Not saved. You're not signed in. Your text is kept here.",
    );

    await fireEvent.press(button('Try again'));
    await refuse(requests[2], 409, { code: 'stale_version' });
    await act(() => requests[3].respond(200, sheetWith('thorn', 'Theirs', 5)));

    expect(announce).toHaveBeenLastCalledWith(
        'This note changed on another device. Choose which one to keep. The other is deleted.',
    );
});
