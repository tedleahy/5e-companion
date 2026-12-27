import { render, screen } from '@testing-library/react-native';
import { Platform, View } from 'react-native';

import { startSheetApi, stopSheetApi } from './sheet-api';
import { mockWebPage } from './web-page';

it('drops focus to the page when the focused element goes', async () => {
    const page = mockWebPage();
    try {
        await render(<View testID="field" />);
        page.focusOn('[data-testid="field"]');

        expect(page.focusedAttribute('data-testid')).toBe('field');

        await screen.rerender(<View />);

        expect(page.focusedAttribute('data-testid')).toBeNull();

        expect(() => page.focusOn('[data-testid="field"]')).toThrow('Nothing on the page matches');
    } finally {
        page.restore();
    }
});

it('puts back everything the fake page and API replace', () => {
    const { OS } = Platform;
    const { fetch } = globalThis;
    const { focus } = View.prototype;
    // One setting to put back and one to take away, whatever this machine has set.
    const before = { ...process.env };
    process.env.EXPO_PUBLIC_API_URL = 'http://before.test';
    delete process.env.EXPO_PUBLIC_API_TOKEN;
    try {
        startSheetApi();
        const page = mockWebPage();

        expect(Platform.OS).toBe('web');

        page.restore();

        expect(Platform.OS).toBe(OS);

        expect(globalThis.document).toBeUndefined();

        expect(View.prototype.focus).toBe(focus);

        expect(View.prototype).not.toHaveProperty('contains');

        stopSheetApi();

        expect(globalThis.fetch).toBe(fetch);

        expect(process.env.EXPO_PUBLIC_API_URL).toBe('http://before.test');

        expect(process.env).not.toHaveProperty('EXPO_PUBLIC_API_TOKEN');
    } finally {
        delete process.env.EXPO_PUBLIC_API_URL;
        Object.assign(process.env, before);
    }
});
