import { render, screen } from '@testing-library/react-native';
import { Platform, StyleSheet } from 'react-native';

import { HitArea } from './hit-area';

afterEach(() => {
    jest.restoreAllMocks();
});

describe('HitArea', () => {
    it('applies directional insets plus border width on web', async () => {
        jest.replaceProperty(Platform, 'OS', 'web');
        await render(<HitArea hitSlop={{ top: 10, bottom: 10, left: 4 }} borderWidth={1.5} />);

        expect(
            StyleSheet.flatten(
                screen.getByTestId('hit-area', { includeHiddenElements: true }).props.style,
            ),
        ).toMatchObject({ top: -11.5, right: -1.5, bottom: -11.5, left: -5.5 });
    });

    it('renders nothing on native', async () => {
        await render(<HitArea hitSlop={{ top: 10, bottom: 10 }} />);

        expect(screen.queryByTestId('hit-area', { includeHiddenElements: true })).toBeNull();
    });
});
