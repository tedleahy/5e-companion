import { render, screen } from '@testing-library/react-native';

import { colors, contrast, onInk } from '@/theme';

import { CharacterToken } from './character-token';

describe('CharacterToken', () => {
    it('shows the initial but hides it from screen readers', async () => {
        await render(<CharacterToken name="Thorn Grimsby" />);

        expect(screen.queryByText('T')).toBeNull();

        expect(screen.getByText('T', { includeHiddenElements: true })).toBeOnTheScreen();
    });

    it('is empty for an unnamed draft', async () => {
        await render(<CharacterToken name={null} draft />);

        expect(screen.queryByText(/./, { includeHiddenElements: true })).toBeNull();
    });

    it('uses the stored ink with a contrast-targeted initial, level badge, and plate ring', async () => {
        const ink = '#2f6a4a';
        await render(<CharacterToken name="Fenn Mosswright" ink={ink} level={8} onPlate />);
        const initialText = screen.getByText('F', { includeHiddenElements: true });
        const token = initialText.parent;
        const badge = screen.getByText('8', { includeHiddenElements: true });

        expect(token).toHaveStyle({
            backgroundColor: ink,
            boxShadow: `0 0 0 2px ${colors.card}, 4px 4px 0 ${colors.accent}`,
        });

        expect(initialText).toHaveStyle({ color: onInk(ink, colors.paper) });

        expect(contrast(onInk(ink, colors.paper), ink)).toBeGreaterThanOrEqual(4.5);

        expect(badge).toBeOnTheScreen();
    });

    it('omits the level badge when total level is zero', async () => {
        await render(<CharacterToken name="Dorian Vale" level={0} />);

        expect(screen.queryByText('0', { includeHiddenElements: true })).toBeNull();
    });
});
