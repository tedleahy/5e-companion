import type { CharacterSheet, Item } from '@/api/character-sheet';
import { Block } from '@/components/sheet-blocks/block';
import { CoinTiles } from '@/components/sheet-blocks/coin-tiles';
import { ItemRow } from '@/components/sheet-blocks/item-row';

/** How many items a character can be attuned to at once, under the 5e rules. */
const ATTUNEMENT_LIMIT = 3;

/**
 * The Gear tab: money, then the character's items grouped as Equipped, Attuned and Carried, with
 * containers open in place. Leaves out a group with no items.
 */
export function GearTab({ sheet }: { sheet: CharacterSheet }) {
    const { items } = sheet;
    // An attuned item shows only under Attuned, so it's left out of its container's contents.
    const nested = items.filter(({ attuned }) => !attuned);
    const loose = nested.filter(({ container_id }) => container_id === null);
    const groups = [
        { title: 'Equipped', items: loose.filter(({ equipped }) => equipped) },
        {
            title: 'Attuned',
            items: items.filter(({ attuned }) => attuned),
            note: `${items.filter(({ attuned }) => attuned).length} of ${ATTUNEMENT_LIMIT}`,
        },
        { title: 'Carried', items: loose.filter(({ equipped }) => !equipped) },
    ];

    return (
        <>
            <Block title="Money" note="Tap to change">
                <CoinTiles money={sheet.money} />
            </Block>
            {groups.map(
                (group) =>
                    group.items.length > 0 && (
                        <Block key={group.title} title={group.title} note={group.note}>
                            {group.items.map((item: Item, index) => (
                                <ItemRow
                                    key={item.id}
                                    item={item}
                                    items={nested}
                                    ruled={index > 0}
                                />
                            ))}
                        </Block>
                    ),
            )}
        </>
    );
}
