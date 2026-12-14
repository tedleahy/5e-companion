import { render, screen, within } from '@testing-library/react-native';
import { Platform } from 'react-native';

import { SearchField } from './search-field';

function renderSearch() {
    return render(
        <SearchField
            value="Vesper"
            onChangeText={jest.fn()}
            onSubmit={jest.fn()}
            onClear={jest.fn()}
        />,
    );
}

afterEach(() => {
    jest.restoreAllMocks();
});

describe('Clear search hit area', () => {
    it('extends the native button by two points on every side', async () => {
        jest.replaceProperty(Platform, 'OS', 'ios');
        await renderSearch();

        expect(screen.getByRole('button', { name: 'Clear search' })).toHaveProp('hitSlop', {
            top: 2,
            right: 2,
            bottom: 2,
            left: 2,
        });
    });

    it('extends the web button by two points on every side', async () => {
        jest.replaceProperty(Platform, 'OS', 'web');
        await renderSearch();
        const button = screen.getByRole('button', { name: 'Clear search' });
        const hitArea = within(button).getByTestId('hit-area', { includeHiddenElements: true });

        expect(hitArea).toHaveStyle({
            position: 'absolute',
            top: -2,
            right: -2,
            bottom: -2,
            left: -2,
        });
    });
});
