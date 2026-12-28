import { fireEvent, render, screen } from '@testing-library/react-native';
import { Platform, StyleSheet } from 'react-native';

import { setWindow } from '@/test-utils/window';
import { colors } from '@/theme';

import { VitalsCutout } from './vitals-cutout';

afterEach(() => {
    jest.restoreAllMocks();
});

function segmentColors() {
    return screen
        .getAllByTestId('vitals-segment', { includeHiddenElements: true })
        .map((segment) => StyleSheet.flatten(segment.props.style).backgroundColor);
}

describe('VitalsCutout', () => {
    it('renders the healthy meter, overprint temporary block, and hit point line as a dialog button', async () => {
        await render(<VitalsCutout hitPoints={{ current: 31, maximum: 44, temporary: 5 }} />);
        const button = screen.getByRole('button', {
            name: '31/44 hit points, 5 temporary. Tap to heal or damage.',
        });

        expect(button).toHaveStyle({ backgroundColor: colors.card });

        expect(button).toHaveProp('aria-haspopup', 'dialog');

        expect(button).toHaveProp('accessibilityState', { expanded: false });

        expect(segmentColors()).toEqual([
            ...Array(7).fill(colors.structural),
            ...Array(3).fill(colors.track),
        ]);

        expect(screen.queryAllByTestId('vitals-segment')).toHaveLength(0);

        expect(screen.queryByTestId('vitals-temp')).toBeNull();

        const tempBlock = screen.getByTestId('vitals-temp', { includeHiddenElements: true });

        expect(tempBlock).toHaveStyle({
            width: 40,
            height: 13,
            backgroundColor: colors.overprint,
        });

        expect(tempBlock.parent).toHaveStyle({ gap: 13 });
    });

    it('switches to hurt ink and omits the temporary block when temporary is zero', async () => {
        await render(<VitalsCutout hitPoints={{ current: 12, maximum: 26, temporary: 0 }} />);

        expect(
            screen.getByRole('button', { name: '12/26 hit points. Tap to heal or damage.' }),
        ).toBeOnTheScreen();

        expect(segmentColors()).toEqual([
            ...Array(5).fill(colors.accent),
            ...Array(5).fill(colors.track),
        ]);

        expect(screen.getByText('12')).toHaveStyle({ color: colors.accentText });

        expect(screen.queryByTestId('vitals-temp', { includeHiddenElements: true })).toBeNull();
    });

    it('says Click on desktop and Tap below it', async () => {
        await setWindow({ width: 1280 });
        await render(<VitalsCutout hitPoints={{ current: 38, maximum: 52, temporary: 0 }} />);

        expect(
            screen.getByRole('button', { name: '38/52 hit points. Click to heal or damage.' }),
        ).toBeOnTheScreen();

        await setWindow({ width: 1279 });

        expect(
            screen.getByRole('button', { name: '38/52 hit points. Tap to heal or damage.' }),
        ).toBeOnTheScreen();
    });

    it('shows Hit points not set with no meter when unset', async () => {
        await render(<VitalsCutout hitPoints={{ current: null, maximum: null, temporary: 0 }} />);

        expect(screen.getByRole('button', { name: 'Hit points not set' })).toBeOnTheScreen();

        expect(
            screen.queryAllByTestId('vitals-segment', { includeHiddenElements: true }),
        ).toHaveLength(0);

        expect(screen.queryByTestId('vitals-temp', { includeHiddenElements: true })).toBeNull();
    });

    it('shows an inset structural ring while pressed', async () => {
        await render(<VitalsCutout hitPoints={{ current: 38, maximum: 52, temporary: 0 }} />);
        const button = screen.getByRole('button');

        await fireEvent(button, 'pressIn');

        expect(button).toHaveStyle({ boxShadow: `inset 0 0 0 2px ${colors.structural}` });

        await fireEvent(button, 'pressOut');

        expect(button).not.toHaveStyle({ boxShadow: `inset 0 0 0 2px ${colors.structural}` });
    });

    it('renders a keyboard focus ring with no onPress handler', async () => {
        jest.replaceProperty(Platform, 'OS', 'web');
        const { rerender } = await render(
            <VitalsCutout hitPoints={{ current: 38, maximum: 52, temporary: 0 }} />,
        );
        const button = screen.getByRole('button');

        await fireEvent(button, 'focus', { currentTarget: { matches: () => true } });

        expect(button).toHaveStyle({ outlineColor: colors.onStructural, outlineWidth: 2 });

        await rerender(
            <VitalsCutout hitPoints={{ current: 38, maximum: 52, temporary: 0 }} onPlate={false} />,
        );

        expect(button).toHaveStyle({ outlineColor: colors.structural, outlineWidth: 2 });

        await fireEvent(button, 'blur');

        expect(button).not.toHaveStyle({ outlineWidth: 2 });
    });
});
