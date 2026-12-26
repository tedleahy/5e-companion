import { render, screen } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';

import type { Element } from '@/test-utils/sheet-queries';
import { setWindow } from '@/test-utils/window';
import { colors } from '@/theme';

import { PlateFrame } from './plate-frame';

beforeEach(() => setWindow({ width: 1920, fontScale: 1 }));

/** Renders a frame and returns its band and the row of contents inside it. */
async function renderFrame({ compact }: { compact?: boolean } = {}) {
    await render(
        <PlateFrame attached={false} compact={compact} testID="plate">
            <Text>Contents</Text>
        </PlateFrame>,
    );
    const band = screen.getByTestId('plate');
    return { band, contents: band.children[0] as Element };
}

describe('PlateFrame', () => {
    it('fills the window with its background, and centers its contents at up to 1440', async () => {
        const { band, contents } = await renderFrame();

        expect(band).toHaveStyle({ backgroundColor: colors.structural });

        for (const limit of ['width', 'maxWidth', 'alignSelf']) {
            expect(band).not.toHaveStyle({ [limit]: expect.anything() });
        }

        expect(contents).toHaveStyle({ width: '100%', maxWidth: 1440, alignSelf: 'center' });
    });

    it.each([
        [720, 18],
        [1024, 18],
        [1279, 18],
        [1280, 12],
        [1439, 12],
        [1440, 18],
    ])('at %i points wide, leaves %i between its parts', async (width, columnGap) => {
        await setWindow({ width });
        const { contents } = await renderFrame();

        expect(contents).toHaveStyle({ columnGap });
    });

    it.each([844, 1280, 1440])('keeps a compact plate to one tight row at %i', async (width) => {
        await setWindow({ width });
        const tall = await renderFrame();
        const { paddingLeft, paddingRight } = StyleSheet.flatten(tall.contents.props.style);
        await screen.unmount();
        const { contents } = await renderFrame({ compact: true });

        expect(contents).toHaveStyle({ flexWrap: 'nowrap', columnGap: 9 });

        expect(contents).toHaveStyle({ paddingTop: 6, paddingBottom: 6 });

        // The strip below keeps its sides, so the plate has to as well.
        expect(contents).toHaveStyle({ paddingLeft, paddingRight });
    });
});
