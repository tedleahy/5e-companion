import { render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import type { Element } from '@/test-utils/sheet-queries';
import { setWindow } from '@/test-utils/window';
import { colors } from '@/theme';

import { PlateFrame } from './plate-frame';

beforeEach(() => setWindow({ width: 1920, fontScale: 1 }));

/** Renders a frame and returns its band and the row of contents inside it. */
async function renderFrame() {
    await render(
        <PlateFrame attached={false} testID="plate">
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
});
