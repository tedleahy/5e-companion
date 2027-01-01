import { fireEvent, screen, within } from '@testing-library/react-native';
import { AccessibilityInfo, Platform, StyleSheet, View } from 'react-native';

import type { CharacterSheet, Item } from '@/api/character-sheet';
import { renderWithQuery } from '@/test-utils/render-with-query';
import { type Element, headings, texts } from '@/test-utils/sheet-queries';
import { loadSheetFixture } from '@/test-utils/sheet-fixtures';
import { setWindow } from '@/test-utils/window';

import { GearTab } from './index';

beforeEach(() => setWindow({ width: 390, fontScale: 1 }));

afterEach(() => jest.restoreAllMocks());

/** Each outermost piece of text inside `element`, with any text nested in it joined on. */
function lines(element: Element): string[] {
    if (element.type === 'Text') return [texts(element).join('')];
    return element.children.flatMap((child) => (typeof child === 'string' ? child : lines(child)));
}

/** How many containers `element` is nested inside. */
function depth(element: Element): number {
    let count = 0;
    for (let node = element.parent; node; node = node.parent) {
        if (node.props.testID === 'nest') count += 1;
    }
    return count;
}

/** The block whose heading is `title`. */
function block(title: string): Element {
    const found = screen.getAllByTestId('block').find((each) => texts(each)[0] === title);
    if (!found) throw new Error(`No ${title} block`);
    return found;
}

/**
 * Each item row in a block, as its text joined with " · ", indented two spaces for each container
 * it's inside.
 */
function rows(title: string): string[] {
    return within(block(title))
        .getAllByRole('button')
        .map((row) => '  '.repeat(depth(row)) + lines(row).join(' · '));
}

/** Whether each item row in a block has a rule above it, in order. */
function rules(title: string): boolean[] {
    return within(block(title))
        .getAllByRole('button')
        .map((row) => StyleSheet.flatten(row.props.style).borderTopWidth !== undefined);
}

function search(text: string) {
    return fireEvent.changeText(screen.getByLabelText('Find an item'), text);
}

/** Brenna with her ring tucked in the backpack, and the crystal attuned as well. */
function brennaWithTwoAttuned(): CharacterSheet {
    const sheet = loadSheetFixture('brenna');
    const update = (id: string, changes: Partial<Item>) => {
        const item = sheet.items.find((each) => each.id === id) as Item;
        Object.assign(item, changes);
    };
    update('brenna-item-ring', {
        equipped: false,
        equipped_slot: null,
        container_id: 'brenna-item-backpack',
    });
    update('brenna-item-crystal', { attuned: true });
    return sheet;
}

describe('GearTab', () => {
    it('starts with Money, its note and all five coins, zero included', async () => {
        await renderWithQuery(<GearTab sheet={loadSheetFixture('brenna')} />);

        expect(headings()[0]).toEqual(['Money', 2]);

        const expectedMoney = [
            'Money',
            'Tap to change',
            ...['5', 'Copper'],
            ...['30', 'Silver'],
            ...['0', 'Electrum'],
            ...['112', 'Gold'],
            ...['2', 'Platinum'],
        ];
        expect(texts(block('Money'))).toEqual(expectedMoney);
    });

    it('says Click on desktop and Tap below it, and keeps a search as the window resizes', async () => {
        await setWindow({ width: 1280 });
        await renderWithQuery(<GearTab sheet={loadSheetFixture('brenna')} />);
        await search('rope');

        expect(screen.getByText('Click to change')).toBeOnTheScreen();

        await setWindow({ width: 1279 });

        expect(screen.getByText('Tap to change')).toBeOnTheScreen();

        expect(screen.getByLabelText('Find an item').props.value).toBe('rope');
    });

    it("shows Brenna's items grouped as frame 14 does, with Attuned's count", async () => {
        await renderWithQuery(<GearTab sheet={loadSheetFixture('brenna')} />);

        const expectedHeadings = [
            ['Money', 2],
            ['Equipped', 2],
            ['Attuned', 2],
            ['Carried', 2],
        ];
        expect(headings()).toEqual(expectedHeadings);

        const expectedEquipped = [
            'Leather armor · Light armor, AC 11 + Dex · Worn',
            'Crystal · Arcane focus · In hand',
            'Dagger ×2 · 1d4 piercing, finesse, light, thrown 20/60 ft · Belt',
        ];
        expect(rows('Equipped')).toEqual(expectedEquipped);

        expect(texts(block('Attuned')).slice(0, 2)).toEqual(['Attuned', '1 of 3']);

        expect(rows('Attuned')).toEqual([
            'Ring of spell storing · Rare. 3 of 5 levels stored. · Attuned',
        ]);

        const expectedCarried = [
            'Potion of healing ×2 · Action, heals 2d4+2',
            'Backpack · 5 things inside',
            '  Bedroll · Sleeps one',
            '  Rations ×5 · Days of food',
            '  Hempen rope · 50 ft',
            '  Waterskin · Full',
            '  Tinderbox · Lights a torch as an action',
            'Prayer book · From the Acolyte background',
        ];
        expect(rows('Carried')).toEqual(expectedCarried);

        expect(rules('Equipped')).toEqual([false, true, true]);

        expect(rules('Carried')).toEqual([false, true, false, true, true, true, true, true]);
    });

    it("shows Alarra's items as d16 does, with no Attuned", async () => {
        await renderWithQuery(<GearTab sheet={loadSheetFixture('alarra')} />);

        expect(headings().map(([title]) => title)).toEqual(['Money', 'Equipped', 'Carried']);

        const expectedEquipped = [
            'Chain mail · Heavy armor, AC 16, Strength 13 · Worn',
            'Shield · +2 AC · In hand',
            'Mace · 1d6 bludgeoning · Belt',
            'Amulet · Holy symbol · Worn',
        ];
        expect(rows('Equipped')).toEqual(expectedEquipped);

        const expectedCarried = [
            'Potion of healing · Action, heals 2d4+2',
            "Healer's kit · 10 uses. Stabilize without a check.",
            'Backpack · 4 things inside',
            '  Blanket · Sleeps one',
            '  Rations ×4 · Days of food',
            '  Waterskin · Full',
            '  Tinderbox · Lights a torch as an action',
            '300 gp diamond · Material for Revivify',
        ];
        expect(rows('Carried')).toEqual(expectedCarried);
    });

    it("shows Thorn's items as d41 does, with the quantity after Handaxe", async () => {
        await renderWithQuery(<GearTab sheet={loadSheetFixture('thorn')} />);

        expect(headings().map(([title]) => title)).toEqual(['Money', 'Equipped', 'Carried']);

        const expectedEquipped = [
            'Chain mail · Heavy armor, AC 16, Strength 13 · Worn',
            'Shield · +2 AC · In hand',
            'Warhammer · 1d8 bludgeoning, versatile 1d10 · In hand',
        ];
        expect(rows('Equipped')).toEqual(expectedEquipped);

        const expectedCarried = [
            'Handaxe ×2 · 1d6 slashing, light, thrown 20/60 ft',
            "Explorer's pack · Bedroll, rations, rope and the rest",
            "Smith's tools · Mend and make metal",
        ];
        expect(rows('Carried')).toEqual(expectedCarried);
    });

    it('shows an attuned item only under Attuned, even when it is in a container', async () => {
        await renderWithQuery(<GearTab sheet={brennaWithTwoAttuned()} />);

        expect(texts(block('Attuned'))[1]).toBe('2 of 3');

        const expectedAttuned = [
            'Crystal · Arcane focus · Attuned',
            'Ring of spell storing · Rare. 3 of 5 levels stored. · Attuned',
        ];
        expect(rows('Attuned')).toEqual(expectedAttuned);

        expect(rows('Equipped')).toHaveLength(2);

        expect(rows('Carried')).not.toContain(expect.stringContaining('Ring of spell storing'));

        expect(screen.getAllByText('Ring of spell storing')).toHaveLength(1);
    });

    it('shows an equipped item that is in a container under the container', async () => {
        const sheet = loadSheetFixture('brenna');
        Object.assign(sheet.items.find(({ id }) => id === 'brenna-item-rope') as Item, {
            equipped: true,
            equipped_slot: 'belt',
        });
        await renderWithQuery(<GearTab sheet={sheet} />);

        expect(rows('Equipped')).toHaveLength(3);

        expect(rows('Carried')).toContain('  Hempen rope · 50 ft · Belt');
    });

    it('puts a find field between Money and the groups', async () => {
        await renderWithQuery(
            <View testID="tab">
                <GearTab sheet={loadSheetFixture('brenna')} />
            </View>,
        );

        expect(screen.getByLabelText('Find an item').props.placeholder).toBe('Find an item');

        const [money, findField, equipped] = screen.getByTestId('tab').children as Element[];

        expect(texts(money)[0]).toBe('Money');

        expect(within(findField).getByLabelText('Find an item')).toBeOnTheScreen();

        expect(texts(equipped)[0]).toBe('Equipped');
    });

    it('offers the find field to a character with a single item', async () => {
        const sheet = loadSheetFixture('thorn');
        await renderWithQuery(<GearTab sheet={{ ...sheet, items: sheet.items.slice(0, 1) }} />);

        await search('chain');

        expect(rows('Equipped')).toEqual(['Chain mail · Heavy armor, AC 16, Strength 13 · Worn']);

        await search('shield');

        expect(screen.getByText('No items match “shield”')).toBeOnTheScreen();
    });

    it('keeps only the items whose name has the text, ignoring case and spaces around it', async () => {
        await renderWithQuery(<GearTab sheet={loadSheetFixture('brenna')} />);

        await search('  POTION ');

        expect(headings().map(([title]) => title)).toEqual(['Money', 'Carried']);

        expect(rows('Carried')).toEqual(['Potion of healing ×2 · Action, heals 2d4+2']);

        expect(rules('Carried')).toEqual([false]);

        // Only Tinderbox's line mentions a torch, and the search reads names alone.
        await search('torch');

        expect(screen.getByText('No items match “torch”')).toBeOnTheScreen();

        await search('a');

        expect(rows('Equipped')).toEqual([
            'Leather armor · Light armor, AC 11 + Dex · Worn',
            'Crystal · Arcane focus · In hand',
            'Dagger ×2 · 1d4 piercing, finesse, light, thrown 20/60 ft · Belt',
        ]);
    });

    it('shows a match inside a container under it, without its other contents', async () => {
        await renderWithQuery(<GearTab sheet={loadSheetFixture('brenna')} />);

        await search('rope');

        expect(rows('Carried')).toEqual(['Backpack · 5 things inside', '  Hempen rope · 50 ft']);

        expect(rules('Carried')).toEqual([false, false]);
    });

    it('shows all of a container when its own name matches', async () => {
        await renderWithQuery(<GearTab sheet={loadSheetFixture('brenna')} />);

        await search('backpack');

        expect(rows('Carried')).toHaveLength(6);
    });

    it('keeps every container around a match in a container inside a container', async () => {
        const sheet = loadSheetFixture('brenna');
        const loose = { equipped: false, equipped_slot: null, attuned: false, quantity: 1 };
        sheet.items.push(
            {
                ...loose,
                id: 'pouch',
                name: 'Pouch',
                container_id: 'brenna-item-backpack',
                is_container: true,
                summary: '1 thing inside',
            },
            {
                ...loose,
                id: 'gem',
                name: 'Garnet',
                container_id: 'pouch',
                is_container: false,
                summary: null,
            },
        );
        await renderWithQuery(<GearTab sheet={sheet} />);

        await search('garnet');

        expect(rows('Carried')).toEqual([
            'Backpack · 5 things inside',
            '  Pouch · 1 thing inside',
            '    Garnet',
        ]);

        await search('pouch');

        expect(rows('Carried')).toEqual([
            'Backpack · 5 things inside',
            '  Pouch · 1 thing inside',
            '    Garnet',
        ]);
    });

    it("keeps Attuned's count at what the character has, whatever the search", async () => {
        await renderWithQuery(<GearTab sheet={brennaWithTwoAttuned()} />);

        await search('ring');

        expect(rows('Attuned')).toEqual([
            'Ring of spell storing · Rare. 3 of 5 levels stored. · Attuned',
        ]);

        expect(texts(block('Attuned'))[1]).toBe('2 of 3');
    });

    it('says when nothing matches, tells the screen reader, and brings the items back when cleared', async () => {
        const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
        await renderWithQuery(<GearTab sheet={loadSheetFixture('brenna')} />);

        await search('zzz');

        expect(headings().map(([title]) => title)).toEqual(['Money']);

        expect(screen.getByText('No items match “zzz”')).toBeOnTheScreen();

        expect(announce).toHaveBeenCalledWith('No items match “zzz”');

        await fireEvent.press(screen.getByRole('button', { name: 'Clear search' }));

        expect(screen.getByLabelText('Find an item').props.value).toBe('');

        expect(headings().map(([title]) => title)).toEqual([
            'Money',
            'Equipped',
            'Attuned',
            'Carried',
        ]);
    });

    it('keeps a live region mounted on the web, so the no-match message is read', async () => {
        jest.replaceProperty(Platform, 'OS', 'web');
        await renderWithQuery(<GearTab sheet={loadSheetFixture('brenna')} />);
        const region = screen.getByRole('status');

        await search('zzz');

        expect(screen.getByRole('status')).toBe(region);

        expect(region).toHaveTextContent('No items match “zzz”');
    });

    it("doesn't carry a search over to another character, or back to the first", async () => {
        await renderWithQuery(<GearTab sheet={loadSheetFixture('brenna')} />);

        await search('zzz');
        await screen.rerender(<GearTab sheet={loadSheetFixture('alarra')} />);

        expect(screen.getByLabelText('Find an item').props.value).toBe('');

        expect(rows('Carried')).toHaveLength(8);

        await screen.rerender(<GearTab sheet={loadSheetFixture('brenna')} />);

        expect(screen.getByLabelText('Find an item').props.value).toBe('');

        expect(screen.queryByText('No items match “zzz”')).toBeNull();
    });

    it('shows Money alone for a character with no items', async () => {
        await renderWithQuery(<GearTab sheet={{ ...loadSheetFixture('thorn'), items: [] }} />);

        expect(headings()).toEqual([['Money', 2]]);

        expect(screen.queryByLabelText('Find an item')).toBeNull();

        expect(screen.queryByRole('status')).toBeNull();
    });
});
