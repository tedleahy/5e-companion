import { render, screen } from '@testing-library/react-native';

import { colors, contrast, onInk } from '@/theme';

import { CharacterToken } from './character-token';

describe('CharacterToken', () => {
    it('shows the initial without capping list font scaling and hides it from screen readers', async () => {
        await render(<CharacterToken name="Thorn Grimsby" />);
        const initialText = screen.getByText('T', { includeHiddenElements: true });

        expect(screen.queryByText('T')).toBeNull();

        expect(initialText).toBeOnTheScreen();

        expect(initialText.props.maxFontSizeMultiplier).toBeUndefined();
    });

    it('is empty for an unnamed draft', async () => {
        await render(<CharacterToken name={null} draft />);

        expect(screen.queryByText(/./, { includeHiddenElements: true })).toBeNull();
    });

    it('uses the stored ink with a contrast-targeted initial, pinned level badge, and plate ring', async () => {
        const ink = '#777777';
        await render(<CharacterToken name="Fenn Mosswright" ink={ink} level={8} onPlate />);
        const initialText = screen.getByText('F', { includeHiddenElements: true });
        const token = initialText.parent;
        const badgeText = screen.getByText('8', { includeHiddenElements: true });

        expect(token).toHaveStyle({
            backgroundColor: ink,
            boxShadow: `0 0 0 2px ${colors.card}, 4px 4px 0 ${colors.accent}`,
        });

        expect(initialText).toHaveStyle({ color: onInk(ink, colors.paper) });

        expect(contrast(onInk(ink, colors.paper), ink)).toBeGreaterThanOrEqual(4.5);

        expect(badgeText.parent).toHaveStyle({
            position: 'absolute',
            bottom: -7,
            right: -7,
            width: 23,
            height: 23,
        });
    });

    it('omits the level badge when total level is zero', async () => {
        await render(<CharacterToken name="Dorian Vale" level={0} />);

        expect(screen.queryByText('0', { includeHiddenElements: true })).toBeNull();
    });
});
