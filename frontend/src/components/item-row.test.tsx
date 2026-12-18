import { render, screen, within } from '@testing-library/react-native';

import type { Item } from '@/api/character-sheet';
import { loadSheetFixture } from '@/test-utils/sheet-fixtures';
import { colors } from '@/theme';

import { ItemRow } from './item-row';

const { items } = loadSheetFixture('brenna');
const named = (name: string) => items.find((item) => item.name === name) as Item;

describe('ItemRow', () => {
    it('shows the quantity above one, the summary and the mark', async () => {
        await render(<ItemRow item={named('Dagger')} items={items} />);
        const button = screen.getByRole('button');

        expect(within(button).getByText('Dagger ×2')).toBeOnTheScreen();

        expect(
            within(button).getByText('1d4 piercing, finesse, light, thrown 20/60 ft'),
        ).toBeOnTheScreen();

        expect(within(button).getByText('Belt')).toBeOnTheScreen();

        expect(button.props['aria-expanded']).toBeUndefined();
    });

    it('shows no quantity for one, and no mark for a carried item', async () => {
        await render(<ItemRow item={named('Prayer book')} items={items} />);

        expect(screen.getAllByText(/./)).toHaveLength(2);
    });

    it('opens a container in place with only its own contents, in order', async () => {
        await render(<ItemRow item={named('Backpack')} items={items} />);
        const [backpack, ...contents] = screen.getAllByRole('button');

        expect(backpack).toBeExpanded();

        expect(
            within(backpack).getByTestId('chevron-down', { includeHiddenElements: true }),
        ).toBeOnTheScreen();

        const nest = within(screen.getByTestId('nest'));

        expect(nest.getAllByRole('button')).toHaveLength(5);

        expect(
            ['Bedroll', 'Rations ×5', 'Hempen rope', 'Waterskin', 'Tinderbox'].map((name, index) =>
                within(contents[index]).queryByText(name),
            ),
        ).not.toContain(null);

        // Ruled between each other, but not under the container's own row.
        expect(contents[0]).not.toHaveStyle({ borderTopWidth: 1.5 });

        expect(contents[1]).toHaveStyle({ borderTopWidth: 1.5 });
    });

    it('nests a container inside a container', async () => {
        const pouch: Item = {
            ...named('Backpack'),
            id: 'pouch',
            name: 'Pouch',
            container_id: named('Backpack').id,
        };
        const gem: Item = {
            ...named('Prayer book'),
            id: 'gem',
            name: 'Gem',
            container_id: 'pouch',
        };
        await render(<ItemRow item={named('Backpack')} items={[...items, pouch, gem]} />);
        const [outer, ...others] = screen.getAllByTestId('nest');
        const inner = within(outer).getByTestId('nest');

        expect(others).toEqual([inner]);

        for (const nest of [outer, inner]) {
            expect(nest).toHaveStyle({
                marginLeft: 10,
                paddingLeft: 12,
                borderLeftWidth: 2,
                borderLeftColor: colors.rule,
            });
        }

        expect(within(inner).getByText('Gem')).toBeOnTheScreen();

        expect(within(inner).getAllByRole('button')).toHaveLength(1);
    });

    it('draws no nest for an empty container', async () => {
        const backpack = named('Backpack');
        await render(<ItemRow item={backpack} items={[backpack]} />);

        expect(screen.getByRole('button')).toBeExpanded();

        expect(screen.queryByTestId('nest')).toBeNull();
    });
});
